(() => {
  const en = document.documentElement.lang === 'en';
  const targets = [...document.querySelectorAll('[data-apk-version]')];
  const groups = new Map();
  for (const target of targets) {
    const app = target.dataset.apkVersion;
    if (!/^[a-z0-9-]+$/.test(app)) continue;
    if (!groups.has(app)) groups.set(app, []);
    groups.get(app).push(target);
  }
  for (const [app, fields] of groups) {
    fetch('/apk-release.php?app=' + encodeURIComponent(app), {cache:'no-store', credentials:'same-origin'})
      .then(response => { if (!response.ok) throw new Error('release unavailable'); return response.json(); })
      .then(data => {
        if (!data.available || typeof data.version !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/.test(data.version)) throw new Error('invalid version');
        for (const field of fields) field.textContent = data.version + (data.stale ? (en ? ' (last verified)' : ' (dernière vérification)') : '');
        if (typeof data.url === 'string') {
          const url = new URL(data.url, location.origin);
          const safe = url.origin === location.origin && url.pathname.startsWith('/downloads/') ||
            url.origin === 'https://github.com' && url.pathname.startsWith('/jasmin-abernathy/') && url.pathname.includes('/releases/download/') && url.pathname.endsWith('.apk');
          if (safe) for (const link of document.querySelectorAll('[data-apk-link]')) if (link.dataset.apkLink === app) link.href=url.href;
        }
      })
      .catch(() => {
        for (const field of fields) {
          const v=field.dataset.apkFallback;
          field.textContent = v ? v + (en ? ' (last verified)' : ' (dernière vérification)') : (en ? 'Temporarily unavailable' : 'Temporairement indisponible');
        }
      });
  }
})();
