// 離線快取：App 本體先存在手機裡，沒網路也能開。
// 改版時把 VERSION 加 1，手機下次開啟就會換成新版。
const VERSION = 'v11';
const CACHE = 'cogload-' + VERSION;
const MP_CACHE = 'mediapipe-0.10.21';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('cogload-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 頁面：先試網路（拿到最新版），失敗再用快取（離線）
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 手勢辨識的程式與模型（約 15 MB）：存在獨立的快取，App 改版時不用重新下載
  if (url.host === 'cdn.jsdelivr.net' && url.pathname.startsWith('/npm/@mediapipe/') ||
      url.host === 'storage.googleapis.com' && url.pathname.startsWith('/mediapipe-models/')) {
    e.respondWith(
      caches.open(MP_CACHE).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) c.put(req, res.clone());
        return res;
      })))
    );
    return;
  }

  // 字型與圖示：先用快取（快），沒有再上網抓並存起來
  if (url.origin === location.origin || url.host.endsWith('fonts.googleapis.com') || url.host.endsWith('fonts.gstatic.com')) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }))
    );
  }
});
