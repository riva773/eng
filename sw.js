// アプリの画面をスマホに保存して、電波がなくても起動できるようにする
const CACHE = 'js-review-v5';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

// iPhone は「転送された（redirected）」レスポンスをそのまま画面に使うと真っ白になるため、作り直して保存する
async function clean(res) {
  if (!res || !res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const f of FILES) {
      try { const res = await fetch(f, { cache: 'reload' }); if (res.ok) await c.put(f, await clean(res)); } catch (err) {}
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (r.mode === 'navigate') {
      // 画面: 電波があれば最新版、なければ（または3秒で返事がなければ）保存済みの版
      try {
        const raw = await Promise.race([fetch(r.url, { cache: 'no-cache' }), new Promise(res => setTimeout(() => res(null), 3000))]);
        const res = await clean(raw);
        if (res && res.ok) { await c.put('index.html', res.clone()); return res; }
      } catch (err) {}
      return (await c.match('index.html')) || (await c.match('./')) || fetch(r);
    }
    // アイコンなど: 保存済みを優先
    const hit = await c.match(r, { ignoreSearch: true });
    if (hit) return hit;
    try { const res = await clean(await fetch(r)); if (res.ok) await c.put(r, res.clone()); return res; }
    catch (err) { return new Response('', { status: 504 }); }
  })());
});
