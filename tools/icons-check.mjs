// 局部自检：模拟 Windows/安卓 ANGLE 软件渲染，验证 web/ 里全部 3D 拍图与任务封面不空白，
// 并核对大冒险已去掉感叹号标识、8 个城市全车可出且保留「拿手」推荐
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path'; import os from 'node:os';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const web = path.join(root, 'web');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(web, u === '/' ? 'index.html' : u);
  if (!f.startsWith(web) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html#test`;

// SwiftShader 软件渲染，接近 Windows 浏览器 / 安卓学习机 WebView 的 ANGLE 行为
const browser = await chromium.launch({
  executablePath: exe,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message.slice(0, 220)));
page.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text().slice(0, 220)));
page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText || '')) errors.push('reqfail ' + r.url().split('/').pop()); });
const wait = (ms) => page.waitForTimeout(ms);
const ok = (n, v, more = '') => { console.log(n, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };
const ins = (s, o = {}) => page.evaluate(async ({ src, opt }) => {
  const img = new Image();
  img.src = src;
  await img.decode().catch(() => {});
  if (!img.naturalWidth) return { w: 0, opaque: 0 };
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let opaque = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 24) opaque++;
  return { w: img.naturalWidth, opaque, min: opt.min || 200 };
}, { src: s, opt: o });

await page.goto(base);
await wait(1600);
await page.evaluate(() => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ named: true, driverName: '恰恰', totalStars: 300, starPeak: 300, muted: true })));
await page.reload(); await wait(1500);
await page.click('#start'); await wait(900);
// 等分批拍照全部补完
await page.waitForFunction(() => document.querySelectorAll('.garage button[data-car] img').length === 20
  && [...document.querySelectorAll('.garage button[data-car] img')].every((i) => i.src.startsWith('data:image/png')), null, { timeout: 15000 });

const garage = await page.evaluate(() => [...document.querySelectorAll('.garage button[data-car] img')].map((i) => i.src));
const gRes = [];
for (const src of garage) gRes.push(await ins(src, { min: 200 }));
console.log('车库样本', JSON.stringify(gRes.slice(0, 3)));
ok('车库 20 张车辆小照全部非空', gRes.length === 20 && gRes.every((r) => r.w > 0 && r.opaque >= 200),
  `最少不透明像素 ${Math.min(...gRes.map((r) => r.opaque))}`);

await page.evaluate(() => document.querySelector('#siteTask').click()); await wait(300);
const covers = await page.evaluate(() => [...document.querySelectorAll('#taskPick .taskArt')].map((i) => ({ id: i.parentElement.id, src: i.src })));
const cRes = [];
for (const c of covers) cRes.push({ id: c.id, inline: c.src.startsWith('data:image/'), ...await ins(c.src, { min: 10000 }) });
ok('出任务 6 张图片封面内嵌且可见', cRes.length === 6 && cRes.every((r) => r.inline && r.w > 0 && r.opaque >= 10000),
  cRes.map((r) => `${r.id}:${r.opaque}`).join(' '));

const hTest = await page.evaluate(() => {
  const s = window.__t.site;
  return ['cabin', 'police', 'market', 'bank', 'firehouse', 'clinic', 'post', 'library', 'cafe'].map((t) => s.houseIcon(t));
});
const hRes = [];
for (const src of hTest) hRes.push(await ins(src, { min: 1000 }));
ok('住宅与 8 栋新楼图标全部非空', hRes.length === 9 && hRes.every((r) => r.w > 0 && r.opaque >= 1000),
  `最少 ${Math.min(...hRes.map((r) => r.opaque))}`);

// 进入大冒险：验证没有感叹号徽章、8 城全车可选
await page.evaluate(() => document.querySelector('#taskAdv').click()); await wait(900);
const noBadge = await page.evaluate(() => ({
  badgeTex: window.__t.adventure.props.badgeTex,
  bob: (() => { let n = 0; window.__t.adventure.road.scene.traverse((o) => { if (o.userData?.bob) n++; }); return n; })(),
}));
ok('路上的感叹号与浮动徽章已移除', !noBadge.badgeTex && noBadge.bob === 0, JSON.stringify(noBadge));

const gear = await page.evaluate(() => Object.values(window.__t.adventure.gearIcons || {}));
const gearRes = [];
for (const src of gear) gearRes.push(await ins(src, { min: 100 }));
ok('配件图标全部非空', gearRes.length >= 8 && gearRes.every((r) => r.w > 0 && r.opaque >= 100),
  `${gearRes.length} 张，最少 ${Math.min(...gearRes.map((r) => r.opaque || 0))}`);

// 8 座城市随机探索场景，不再写死固定关卡顺序；校验城市可切换、20 辆车全可出、拿手推荐不越界
const total = await page.evaluate(() => document.querySelectorAll('#advCarGrid button').length);
const cityKeys = await page.evaluate(() => [...document.querySelectorAll('#advLevels .advCityCard')].map((b) => b.dataset.city));
let allOk = cityKeys.length === 8;
const detail = [];
for (let i = 0; i < cityKeys.length; i++) {
  await page.evaluate((j) => document.querySelectorAll('#advLevels .advCityCard')[j].click(), i);
  await wait(120);
  const got = await page.evaluate(() => ({
    cars: document.querySelectorAll('#advCarGrid button').length,
    fit: document.querySelectorAll('#advCarGrid button.fit').length,
    hint: document.querySelector('#advCarHint').textContent.trim(),
    bar: document.querySelector('#advRouteBar').textContent.trim(),
    picked: document.querySelector('#advLevels .advCityCard.on')?.dataset.city,
  }));
  const good = got.picked === cityKeys[i] && got.cars === total && got.fit <= total
    && got.hint.includes('所有车车') && got.bar.length > 0;
  if (!good) { allOk = false; console.log('  城市差异', cityKeys[i], JSON.stringify(got)); }
  detail.push(`${cityKeys[i]}:${got.cars}/${total} 拿手${got.fit}`);
}
ok('8 座城市全部车辆可出 + 拿手推荐正常', allOk, detail.join(' '));

await page.evaluate(() => document.querySelectorAll('#advLevels .advCityCard')[1].click());
await wait(120);
ok('lastCity 已存档', await page.evaluate(() => {
  const v = JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).lastCity;
  return Number.isInteger(v) && v >= 0 && v < 100;
}));

await page.evaluate(() => document.querySelector('#advExit').click()); await wait(600);
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('qiaqia_adventure_v1')); d.carCare = { car: { trips: 7, broken: ['engine'] } }; localStorage.setItem('qiaqia_adventure_v1', JSON.stringify(d)); });
await page.reload(); await wait(1300); await page.click('#start'); await wait(700);
await page.evaluate(() => document.querySelector('#siteTask').click()); await wait(250);
await page.evaluate(() => document.querySelector('#taskAdv').click()); await wait(800);
await page.evaluate(() => document.querySelector('#advCarGrid button.broken')?.click()); await wait(1000);
const fix = await page.evaluate(() => ({ fixing: document.body.classList.contains('fixing'), ui: !document.querySelector('#fixUI').hidden }));
ok('坏核心件仍拦到车车工厂修车', fix.fixing && fix.ui, JSON.stringify(fix));
ok('无报错', errors.length === 0, errors.slice(0, 6).join(' | '));

await browser.close();
server.close();
