/* 근력앱: 인터넷이 없어도 열리게 앱 파일을 휴대폰에 둔다. 판이 바뀌면 V를 올린다(app/main.js의 V와 같게).
   이 주소(happysmin06-web.github.io)는 오르다와 함께 쓰므로, 지울 때는 이름이 gym-이나 jase-로 시작하는 것만 지운다 */
const V = 'gym-2.1.0', BIG = 'gym-model-1', LIB = 'gym-lib-0.10.32';
const FILES = ['./', './app.css', './manifest.webmanifest', './data/moves.json', './fonts/title.woff2', './icons/g-32.png', './icons/g-180.png', './icons/g-192.png', ...['main', 'map', 'figure', 'fb', 'store', 'link', 'seal', 'scan'].map(n => `./app/${n}.js`),
  './src/cv.wasm', ...['analyze', 'cv', 'demux', 'fit', 'lines', 'motion', 'num', 'plate', 'play', 'pose', 'run', 'scene', 'video', 'words'].map(n => `./src/${n}.js`)];

self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^(gym|jase)-/.test(k) && ![V, BIG, LIB].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())));

const first = (name, req, from) => caches.open(name).then(c => c.match(from).then(m => m || fetch(req).then(r => { if (r.ok) { const k = r.clone(); c.put(from, k).catch(() => {}); } return r; })));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.pathname.endsWith('/sw.js')) return;
  if (u.origin === location.origin) {
    if (/\/(inbox|demo)\/|\/check/.test(u.pathname)) return;                                        // 우편은 늘 새로 받는다
    if (r.mode === 'navigate') { if (!/\/(index\.html)?$/.test(u.pathname)) return; e.respondWith(caches.open(V).then(c => c.match('./')).then(m => m || fetch(r))); return; }
    if (u.pathname.includes('/model/')) return e.respondWith(first(BIG, r, u.pathname));
    e.respondWith(caches.open(V).then(c => c.match(r, { ignoreSearch: true })).then(m => m || fetch(r)));
  } else if (u.hostname === 'cdn.jsdelivr.net') { const l = u.origin + u.pathname; e.respondWith(first(LIB, new Request(l, { mode: 'cors', credentials: 'omit' }), l)); }      // 관절 라이브러리: 정해진 판만 쓰므로 한 번 받으면 다시 받지 않는다
});
