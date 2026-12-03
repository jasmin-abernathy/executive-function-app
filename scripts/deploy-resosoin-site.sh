#!/usr/bin/env bash
set -euo pipefail
umask 077
REPO="$HOME/repositories/executive-function-app"
LIVE="$HOME/public_html/resosoin.lepotager.org"
SOURCE=web/resosoin.lepotager.org
[[ -d "$REPO/.git" && -d "$LIVE" && ! -L "$LIVE" ]]
[[ "$(realpath "$LIVE")" == "$(realpath "$HOME")/public_html/resosoin.lepotager.org" ]]
[[ "$(git -C "$REPO" remote get-url origin)" == *jasmin-abernathy/executive-function-app* ]]
exec 9>"$HOME/.app-lepotager-deploy.lock"
flock -n 9 || exit 0
git -C "$REPO" fetch -q origin main
SHA=$(git -C "$REPO" rev-parse origin/main)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
FILES=(demonstration.php assets/demo-form.js assets/site.css index.html professionnels/index.html patients/index.html hebergement-hds/index.html assets/accessibility.js assets/logo.png robots.txt sitemap.xml googlee9c2402d1261c69c.html .htaccess)
for f in "${FILES[@]}"; do
  mkdir -p "$TMP/$(dirname "$f")"
  git -C "$REPO" show "$SHA:$SOURCE/$f" > "$TMP/$f"
  test -s "$TMP/$f"
  [[ "$(realpath -m "$LIVE/$f")" == "$LIVE/"* && ! -L "$LIVE/$f" ]]
done
python3 - "$TMP" <<'PY'
import os,sys,xml.etree.ElementTree as ET
from html.parser import HTMLParser
root=sys.argv[1]
urls=['/','/professionnels/','/patients/','/hebergement-hds/']
titles=set()
for url in urls:
    path=os.path.join(root,url.strip('/'),'index.html')
    txt=open(path,encoding='utf-8').read()
    assert '<html lang="fr">' in txt and txt.count('<h1>')==1
    assert 'rel="canonical" href="https://resosoin.lepotager.org'+url+'"' in txt
    assert '<meta name="description"' in txt
    assert 'noindex' not in txt
    assert 'Aucun' in txt or 'aucun' in txt
    title=txt.split('<title>',1)[1].split('</title>',1)[0]
    assert title not in titles
    titles.add(title)
ns={'s':'http://www.sitemaps.org/schemas/sitemap/0.9'}
tree=ET.parse(os.path.join(root,'sitemap.xml'))
assert {x.text for x in tree.findall('s:url/s:loc',ns)}=={'https://resosoin.lepotager.org'+x for x in urls}
assert open(os.path.join(root,'assets/logo.png'),'rb').read(8)==b'\x89PNG\r\n\x1a\n'
for path in ['index.html','professionnels/index.html']:
    html=open(os.path.join(root,path),encoding='utf-8').read()
    assert '<dialog id="demo-dialog"' in html
    assert 'action="/demonstration.php" method="post"' in html
    assert 'data-demo-open' in html and '/assets/demo-form.js?v=20261204-contact1' in html
    assert 'name="token"' in html and 'name="email"' in html
    assert 'mailto:contact@lepotager.org?subject=R%C3%A9soSoin%20-%20Cabinet%20pilote' not in html
home=open(os.path.join(root,'index.html'),encoding='utf-8').read()
for intent in ['collecte','relais']:
    assert 'href="/demonstration.php?interest='+intent+'" data-demo-open data-demo-interest="'+intent+'"' in home
    assert '<option value="'+intent+'">' in home
assert 'Ces liens ouvrent votre messagerie' not in home
assert 'mailto:contact@lepotager.org?subject=' not in home
assert "form-action 'self'" in open(os.path.join(root,'.htaccess'),encoding='utf-8').read()
print('Validation HTML/SEO/XML/PNG/formulaire OK')
PY
php -l "$TMP/demonstration.php"
git -C "$REPO" show "$SHA:scripts/test-resosoin-demo.php" > "$TMP/test-demo.php"
php "$TMP/test-demo.php" "$TMP/demonstration.php"
CHANGED=0
for f in "${FILES[@]}"; do cmp -s "$TMP/$f" "$LIVE/$f" || CHANGED=1; done
if [[ "$CHANGED" == 1 ]]; then
  BACKUP="$HOME/private/resosoin-site-backups/$(date -u +%Y%m%dT%H%M%SZ)-${SHA:0:8}"
  mkdir -p "$BACKUP"
  for f in "${FILES[@]}"; do
    if [[ -f "$LIVE/$f" ]]; then mkdir -p "$BACKUP/$(dirname "$f")"; cp -p "$LIVE/$f" "$BACKUP/$f"; fi
    if [[ "$(dirname "$f")" != "." && ! -d "$LIVE/$(dirname "$f")" ]]; then
      install -d -m 0755 "$LIVE/$(dirname "$f")"
    fi
    install -m 0644 "$TMP/$f" "$LIVE/$f.new"
    mv -f "$LIVE/$f.new" "$LIVE/$f"
  done
fi
for f in "${FILES[@]}"; do cmp -s "$TMP/$f" "$LIVE/$f"; done
for path in / /professionnels/ /patients/ /hebergement-hds/ /robots.txt /sitemap.xml /assets/site.css /assets/logo.png /assets/accessibility.js /assets/demo-form.js /googlee9c2402d1261c69c.html; do
  curl -fsS --max-time 15 "https://resosoin.lepotager.org$path" > "$TMP/live"
  case "$path" in
    */) cmp -s "$TMP${path}index.html" "$TMP/live";;
    /robots.txt) cmp -s "$TMP/robots.txt" "$TMP/live";;
    /sitemap.xml) cmp -s "$TMP/sitemap.xml" "$TMP/live";;
    /googlee9c2402d1261c69c.html) cmp -s "$TMP/googlee9c2402d1261c69c.html" "$TMP/live";;
    /assets/*) cmp -s "$TMP$path" "$TMP/live";;
  esac
done
# HEAD checks the public PHP route without opening a session or submitting anything.
curl -fsSI --max-time 15 'https://resosoin.lepotager.org/demonstration.php' > "$TMP/demo-headers"
grep -qi '^X-Robots-Tag: noindex, nofollow' "$TMP/demo-headers"
mkdir -p "$HOME/private/github-deploy/status"
printf '{"sha":"%s","status":"verified","date":"%s"}\n' "$SHA" "$(date -u +%FT%TZ)" > "$HOME/private/github-deploy/status/resosoin-site.json.tmp"
mv "$HOME/private/github-deploy/status/resosoin-site.json.tmp" "$HOME/private/github-deploy/status/resosoin-site.json"
echo "RésoSoin verified $SHA"
