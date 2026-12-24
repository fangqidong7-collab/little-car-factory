// 离线缓存：有网时页面总是取最新版，断网时用上次的版本。由 tools/build-web.mjs 填入版本和清单
const CACHE = 'car-factory-' + __VERSION__;
const CORE = __CORE__;
const VOICES = __VOICES__; // 语音路径 → 内容指纹
const VOICE_CACHE = 'car-voice'; // 语音单独存：更新游戏时，没改过的录音不用重新下载
const voiceKey = (path) => `${path}?h=${VOICES[path]}`;
const voicePath = (url) => { const u = new URL(url); return './' + u.pathname.slice(new URL('./', self.location).pathname.length); };

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 带版本号的文件页面刚下载过，直接复用，不下第二遍
    await cache.addAll(CORE.map((u) => new Request(u, { cache: u.includes('?') ? 'default' : 'reload' })));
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

// 页面打开后再慢慢存语音，不耽误开始玩；中断了下次接着存
let saving = false;
self.addEventListener('message', (e) => {
  if (e.data !== 'save-voices' || saving) return;
  saving = true;
  e.waitUntil((async () => {
    try {
      const cache = await caches.open(VOICE_CACHE);
      const want = new Map(Object.keys(VOICES).map((p) => [new URL(voiceKey(p), self.location).href, p]));
      for (const k of await cache.keys()) if (!want.delete(k.url)) await cache.delete(k);
      const todo = [...want.keys()];
      const worker = async () => { while (todo.length) await cache.add(todo.shift()).catch(() => {}); };
      await Promise.all([worker(), worker(), worker(), worker()]);
    } finally { saving = false; }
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
    const p = voicePath(req.url);
    const hit = VOICES[p] ? await (await caches.open(VOICE_CACHE)).match(voiceKey(p)) : await cache.match(req.url);
    return hit ? slice(hit, req.headers.get('range')) : fetch(req);
  })());
});
