// PCI Virtual Office — service worker
// Bump APP_VERSION on every release: phones and PCs then show "มีเวอร์ชันใหม่" and update in one tap.
const APP_VERSION = '2026.12.12-1';
const SHELL_CACHE = `pci-shell-${APP_VERSION}`;
const CDN_CACHE = 'pci-cdn-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))));
  // wait for the user to press "อัปเดต" (see SKIP_WAITING below)
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('pci-shell-') && k !== SHELL_CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'GET_VERSION' && event.source) event.source.postMessage({ type: 'VERSION', version: APP_VERSION });
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return; // LINE / Apps Script posts go straight to the network
  const url = new URL(req.url);

  // App page & files: serve this version's copy (works offline); the new version arrives via the update banner
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const hit = await cache.match(req, { ignoreSearch: true }) ||
        (req.mode === 'navigate' ? await cache.match('./index.html') : null);
      if (hit) return hit;
      try {
        return await fetch(req);
      } catch (_) {
        return cache.match('./index.html');
      }
    })());
    return;
  }

  // Libraries & fonts from CDNs (Three.js, ExcelJS, icons, Google Fonts): keep a copy for offline use
  if (/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com/.test(url.host)) {
    event.respondWith((async () => {
      const cache = await caches.open(CDN_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
      return res;
    })());
  }
});
