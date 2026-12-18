/* 오프라인 캐시. 앱 파일은 캐시를 먼저 보여 주고 뒤에서 새 버전을 받아 다음 실행 때 적용한다. */
const CACHE = 'pilgi-v1';
const APP = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/';
const LIBS = [
  CDN + 'pdf.js/3.11.174/pdf.min.js',
  CDN + 'pdf.js/3.11.174/pdf.worker.min.js',
  CDN + 'jspdf/2.5.1/jspdf.umd.min.js',
];
const HOSTS = ['cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(APP.map(u => new Request(u, { cache: 'reload' })));
  await Promise.allSettled(LIBS.map(u => c.add(u)));  // 실패해도 설치는 하고, 처음 쓸 때 다시 받는다
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('pilgi-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const own = url.origin === location.origin;
  if (!own && !HOSTS.includes(url.hostname)) return;
  const root = new URL('./', location).pathname;
  const key = own && (url.pathname === root || url.pathname === root + 'index.html') ? './' : req;  // 앱 화면 주소만 './'로 모은다
  const cached = caches.open(CACHE).then(c => c.match(key));
  const fresh = async () => {
    const res = await (own ? fetch(req, { cache: 'no-cache' }) : fetch(req));  // 앱 파일은 늘 새 버전인지 서버에 확인
    if (res.ok) { const copy = res.clone(); await (await caches.open(CACHE)).put(key, copy); }
    return res;
  };
  if (own && url.searchParams.has('chk')) { e.respondWith(fresh()); return; }  // 새 버전 확인(index.html의 updCheck): 늘 서버에서 받고 캐시도 바꾼다
  if (own) {
    const net = fresh();
    e.waitUntil(net.catch(() => {}));
    e.respondWith(cached.then(r => r || net));
  } else {
    e.respondWith(cached.then(r => r || fresh()));  // 버전이 고정된 주소라 한 번 받으면 그대로 쓴다
  }
});
