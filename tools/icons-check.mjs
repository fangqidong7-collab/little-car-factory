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
page.on('requestfailed', (r) => errors.push('reqfail ' + r.url().split('/').pop()));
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
for (const c of covers) cRes.push({ id: c.id, inline: c.src.startsWith('data:image/jpeg;base64,'), ...await ins(c.src, { min: 10000 }) });
ok('出任务三张封面内嵌且可见', cRes.length === 3 && cRes.every((r) => r.inline && r.w > 0 && r.opaque >= 10000),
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

const EXPECT = [
  ['typhoon', '接大家回家', ['校车', '双层巴士', '小轿车']],
  ['rainstorm', '送树苗', ['自卸车', '大件运输车', '超多轮平板车']],
  ['hail', '江边救援', ['救护车', '消防车', '警车', '水陆两栖巴士']],
  ['sandstorm', '弄干净马路', ['洒水车', '铲车', '垃圾车']],
  ['tornado', '修路修房子', ['挖掘机', '自卸车', '搅拌车', '起重机', '压路机']],
  ['freezing_rain', '救抛锚小车', ['清障车', '警车', '救护车']],
  ['blizzard', '清雪开路', ['推土机', '铲车', '自卸车']],
  ['forest', '送春天种子', null],
];
const total = await page.evaluate(() => window.__t.adventure.photos.length);
let allOk = true;
const detail = [];
for (let i = 0; i < 8; i++) {
  const [id, name, want] = EXPECT[i];
  await page.evaluate((j) => document.querySelectorAll('#advLevels .advLv')[j].click(), i);
  await wait(120);
  const got = await page.evaluate(() => ({
    cars: [...document.querySelectorAll('#advCarGrid button')].map((b) => b.querySelector('span').textContent),
    fit: [...document.querySelectorAll('#advCarGrid button.fit')].map((b) => b.querySelector('span').textContent),
    hint: document.querySelector('#advCarHint').textContent.trim(),
    bar: document.querySelector('#advRouteBar').textContent.trim(),
    picked: document.querySelector('#advLevels .advLv.on')?.dataset.id,
  }));
  const fitOk = want === null ? got.fit.length === 0
    : want.every((w) => got.fit.some((f) => f.includes(w.slice(0, 2)))) && got.fit.length === want.length;
  const good = got.picked === id && got.cars.length === total && got.bar.includes(name)
    && got.hint.includes('所有车车') && fitOk;
  if (!good) allOk = false;
  detail.push(`${id}:${got.cars.length}/${total} 拿手${got.fit.length}`);
}
ok('8 个城市全部车辆可出 + 拿手推荐正确', allOk, detail.join(' '));

await page.evaluate(() => [...document.querySelectorAll('#advLevels .advLv')].find((b) => b.dataset.id === 'rainstorm').click());
await wait(120);
ok('lastCity 已存档', await page.evaluate(() => JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).lastCity === 1));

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
