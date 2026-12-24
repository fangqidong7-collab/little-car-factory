// 离线缓存：有网时页面总是取最新版，断网时用上次的版本。由 tools/build-web.mjs 填入版本和清单
const CACHE = 'car-factory-' + __VERSION__;
const CORE = __CORE__;
const VOICES = __VOICES__;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })));
    // 语音逐条存，个别失败不影响安装
    for (const u of VOICES) await cache.add(new Request(u, { cache: 'reload' })).catch(() => {});
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('car-factory-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// <audio> 会发 Range 请求，要从缓存里切出对应片段
async function slice(res, range) {
  const m = /^bytes=(\d+)-(\d*)$/.exec(range || '');
  if (!m) return res;
  const buf = await res.arrayBuffer();
  const start = Number(m[1]);
  const end = m[2] ? Math.min(Number(m[2]), buf.byteLength - 1) : buf.byteLength - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${buf.byteLength}` } });
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      try { return await fetch(req, { cache: 'no-cache' }); } catch (err) {
        return (await cache.match('./index.html')) || Response.error();
      }
    }
    const hit = await cache.match(req.url);
    return hit ? slice(hit, req.headers.get('range')) : fetch(req);
  })());
});
