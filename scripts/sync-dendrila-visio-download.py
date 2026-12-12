#!/usr/bin/env python3
"""Mirror the latest published generic Dendrila Visio installer to the catalogue.
Run as catalogue owner, outside the webroot, hourly. Never use the instance repo.
Python 3.6+; keeps the last validated archive when a remote check fails.
"""
import hashlib
import json
import os
import re
import stat
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = "https://api.github.com/repos/jasmin-abernathy/dendrila-visio/releases?per_page=30"
BASE = "https://github.com/jasmin-abernathy/dendrila-visio/releases/download/"
NAME = "dendrila-visio-install.zip"
SUM = "SHA256SUMS.txt"
DEST = Path.home() / "public_html/app/app.lepotager.org/downloads/dendrila-visio"
MAX = 20 * 1024 * 1024

def fetch(url, limit):
    req = urllib.request.Request(url, headers={"User-Agent": "LePotager-DendrilaVisio-Mirror/1.0"})
    with urllib.request.urlopen(req, timeout=25) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Remote file exceeds size limit")
    return data

def atomic(path, data):
    # Same filesystem, never publish a partially downloaded file.
    fd, temp = tempfile.mkstemp(dir=str(DEST), prefix=".visio-")
    try:
        with os.fdopen(fd, "wb") as out:
            out.write(data)
            out.flush()
            os.fsync(out.fileno())
        os.chmod(temp, 0o644)
        os.replace(temp, str(path))
    finally:
        if os.path.exists(temp):
            os.unlink(temp)

def main():
    releases = json.loads(fetch(ROOT, 2 * 1024 * 1024).decode("utf-8"))
    candidates = []
    for r in releases:
        if r.get("draft") or not r.get("published_at"):
            continue
        tag = r.get("tag_name", "")
        if not re.fullmatch(r"v?[0-9]+\.[0-9]+\.[0-9]+(?:[-+][0-9A-Za-z.-]+)?", tag):
            continue
        assets = {a["name"]: a for a in r["assets"]}
        if NAME in assets and SUM in assets:
            candidates.append((r, assets))
    if not candidates:
        raise RuntimeError("No published installation archive")
    r, assets = max(candidates, key=lambda x: x[0]["published_at"])
    tag = r["tag_name"]
    def asset_url(name):
        url = BASE + tag + "/" + name
        if assets[name]["browser_download_url"] != url:
            raise ValueError("Unexpected release asset URL")
        return url
    if DEST.parent.is_symlink() or DEST.is_symlink():
        raise ValueError("Unexpected symbolic link")
    DEST.mkdir(mode=0o755, exist_ok=True)
    for name in (NAME, SUM, "release.json", ".htaccess"):
        if (DEST / name).is_symlink():
            raise ValueError("Unexpected symbolic link: " + name)
    checksum = fetch(asset_url(SUM), 16384).decode("ascii")
    matches = re.findall(r"(?m)^([0-9a-fA-F]{64})[ \t]+\*?" + re.escape(NAME) + r"\s*$", checksum)
    if len(matches) != 1:
        raise ValueError("Missing or ambiguous SHA-256")
    expected = matches[0].lower()
    current = DEST / NAME
    if current.is_file() and hashlib.sha256(current.read_bytes()).hexdigest() == expected:
        print("Archive already current:", tag)
    else:
        data = fetch(asset_url(NAME), MAX)
        if len(data) != assets[NAME]["size"] or hashlib.sha256(data).hexdigest() != expected:
            raise ValueError("Installation archive integrity check failed")
        import io
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            names = z.namelist()
            if len(names) > 3000 or sum(i.file_size for i in z.infolist()) > 100 * 1024 * 1024:
                raise ValueError("Unexpected ZIP size")
            for entry in z.infolist():
                parts = entry.filename.replace("\\", "/").split("/")
                if entry.filename.startswith("/") or ".." in parts or ".git" in parts or stat.S_ISLNK(entry.external_attr >> 16):
                    raise ValueError("Unexpected archive entry")
                if any(p in (".env", "config.php", "cloudflare-turn.json", "organizer-bootstrap.txt") or p.endswith((".sqlite", ".sqlite3", ".db", ".pem", ".key", ".p12")) for p in parts):
                    raise ValueError("Private runtime material in installation archive")
            if z.testzip() or not any(n.endswith("public/index.html") for n in names):
                raise ValueError("Invalid installation ZIP")
        atomic(current, data)
        print("Published:", tag, expected)
    atomic(DEST / SUM, (expected + "  " + NAME + "\n").encode("ascii"))
    manifest = {"version": tag, "sha256": expected, "prerelease": r["prerelease"], "bytes": assets[NAME]["size"], "published_at": r["published_at"]}
    atomic(DEST / "release.json", (json.dumps(manifest, indent=2) + "\n").encode())
    atomic(DEST / ".htaccess", b'Options -Indexes\nAddType application/zip .zip\n<IfModule mod_headers.c>\n  Header set Cache-Control "no-cache"\n  <Files "dendrila-visio-install.zip">\n    Header set Content-Disposition "attachment; filename=dendrila-visio-install.zip"\n  </Files>\n</IfModule>\n')

if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("Dendrila Visio mirror failed:", error, file=sys.stderr)
        sys.exit(1)
