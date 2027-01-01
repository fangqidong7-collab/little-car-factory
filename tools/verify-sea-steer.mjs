// 赶海操控对齐抓水果专项：匀速前进 / 手指只管方向 / 转向限速柔和 / 近身死区 / 顺边拐弯 / 撞后减速恢复
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const ROOT = process.cwd();
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080';
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));

// 1) 参数与抓水果 TUNE 同源
const fruit = fs.readFileSync(ROOT + '/src/fruit.js', 'utf8');
const sea = fs.readFileSync(ROOT + '/sea/index.html', 'utf8');
const grab = (s, k) => Number(new RegExp(`${k}:\\s*([\\d.]+)`).exec(s)?.[1]);
const same = ['speed', 'turn', 'turnSoft', 'near'].every((k) => grab(fruit, k) === grab(sea, k));
ok('赶海操控参数与抓水果 TUNE 完全一致', same && grab(fruit, 'speed') === 6.2 && grab(fruit, 'turn') === 2.3,
  JSON.stringify({ speed: grab(sea, 'speed'), turn: grab(sea, 'turn'), turnSoft: grab(sea, 'turnSoft'), near: grab(sea, 'near') }));

await page.goto(`${BASE}/sea/index.html`);
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelector('#pkGo')?.click());
const st = () => page.evaluate(() => window.__mock.state());
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const landLayout = (await st()).layout;
const landCount = await page.evaluate(() => window.__mock.count());

// 2) 松手也匀速慢慢往前开，不停住，方向不变
await page.evaluate(() => { window.__mock.reset(); window.__mock.stop(); });
let a = await st();
await page.waitForTimeout(260);
let b = await st();
ok('松手保持当前方向匀速前进（与抓水果一样不停）',
  b.heroX - a.heroX > 30 && b.speed === a.maxSpeed && Math.abs(b.angle - a.angle) < 0.02 && b.speed <= 200,
  `dx=${(b.heroX - a.heroX).toFixed(1)} speed=${b.speed} max=${a.maxSpeed}`);

// 2b) 手指在车前方引导：车朝手指方向匀速走，手指往前带就跟着转，松手保持方向
const guide = await page.evaluate(async () => {
  window.__mock.reset();
  window.__mock.place(400, 366, 0);
  const s0 = window.__mock.state();
  const cx = s0.heroX + 130 * 0.9;
  window.__mock.pointer(cx + 90 - s0.camX, s0.heroY);
  await new Promise((r) => setTimeout(r, 260));
  const s1 = window.__mock.state();
  window.__mock.pointer(cx + 90 - s1.camX, s1.heroY - 70);
  await new Promise((r) => setTimeout(r, 220));
  const s2 = window.__mock.state();
  window.__mock.stop();
  await new Promise((r) => setTimeout(r, 220));
  const s3 = window.__mock.state();
  return { dx: s1.heroX - s0.heroX, a1: s1.angle, a2: s2.angle, a3: s3.angle, spin2: s2.spin, spin3: s3.spin, speed: s3.speed, max: s3.maxSpeed };
});
ok('手指在车前方引导走向（与抓水果一致）',
  guide.dx > 25 && Math.abs(guide.a1) < 0.05 && guide.a2 < -0.15 && Math.abs(guide.spin2) <= 2.35
  && Math.abs(guide.a3 - guide.a2) < 0.35 && Math.abs(guide.spin3) < 0.3 && guide.speed === guide.max,
  JSON.stringify(guide));

// 3) 手指指向下方：转向受限、柔和，不能瞬转
await page.evaluate(() => { window.__mock.aim(0); window.__mock.moveTo(600, 999); });
let maxSpin = 0;
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(20);
  maxSpin = Math.max(maxSpin, Math.abs((await st()).spin));
}
b = await st();
ok('手指指方向时角速度受限且柔和（不超过 2.3 rad/s）',
  maxSpin > 0.3 && maxSpin <= 2.35 && b.angle > 0.25,
  `maxSpin=${maxSpin.toFixed(2)} angle=${b.angle.toFixed(2)}`);

// 4) 近身死区：手指贴身时保持方向，不左右乱抖
await page.evaluate(() => window.__mock.aim(0));
const beforeNear = await st();
await page.evaluate((s) => window.__mock.moveTo(s.heroX + 130 * 0.9 + 6, s.heroY + 3), beforeNear);
await page.waitForTimeout(180);
b = await st();
ok('手指贴近车头时保持方向不乱转', Math.abs(b.angle - beforeNear.angle) < 0.03,
  `angle=${b.angle.toFixed(3)} spin=${b.spin.toFixed(3)}`);

// 5) 目标在正后方：认准一边转，不来回摆
const behind = await page.evaluate(() => {
  window.__mock.stop();
  window.__mock.aim(0);
  const s = window.__mock.state();
  window.__mock.moveTo(s.heroX - 300, s.heroY);
  return s;
});
const signs = new Set();
for (let i = 0; i < 8; i++) {
  await page.waitForTimeout(20);
  signs.add(Math.sign((await st()).spin));
}
ok('目标在正后方时认准一边转，不来回摆', signs.size === 1 && !signs.has(0), [...signs].join(','));

// 6) 四边顺边拐弯：贴边朝外时自动拐进场地，不卡死、不越界
const walls = [
  { name: '左边', x: 5, y: landLayout.lanes[1], angle: Math.PI },
  { name: '右边', x: 2850, y: landLayout.lanes[1], angle: 0 },
  { name: '上边', x: 900, y: landLayout.lanes[0] - 12, angle: -Math.PI / 2 },
  { name: '下边', x: 900, y: landLayout.lanes[2] + 14, angle: Math.PI / 2 },
];
for (const w of walls) {
  await page.evaluate((w) => { window.__mock.reset(); window.__mock.place(w.x, w.y, w.angle); }, w);
  await page.waitForTimeout(260);
  const afterWall = await st();
  const turned = Math.abs(wrap(afterWall.angle - w.angle)) > 0.15;
  ok(`${w.name}顺边转向不卡住`, turned && afterWall.speed > 0 && afterWall.speed <= afterWall.maxSpeed && afterWall.heroX > 0 && afterWall.heroY > 100,
    `x=${afterWall.heroX.toFixed(0)} y=${afterWall.heroY.toFixed(0)} angle=${afterWall.angle.toFixed(2)} speed=${afterWall.speed}/${afterWall.maxSpeed}`);
}

// 7) 撞障碍后短暂减速，随后柔和恢复匀速
const crashed = await page.evaluate(async () => {
  window.__mock.reset();
  const b = window.__mock.bads().find((o) => o.x > 320 && o.x < 900);
  if (!b) return null;
  const k = 0.9;
  window.__mock.place(b.x - 240 * k - 40, b.y, 0);
  const max = window.__mock.state().maxSpeed;
  let slow = max;
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 40));
    slow = Math.min(slow, window.__mock.state().speed);
    if (slow < max) break;
  }
  await new Promise((r) => setTimeout(r, 1300));
  const back = window.__mock.state().speed;
  return { slow, back, max };
});
ok('撞障碍后短暂减速且能恢复匀速', crashed && crashed.slow < crashed.max && crashed.back === crashed.max, JSON.stringify(crashed));

// 8) 竖屏布局也是同一套匀速与转向参数
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(350);
await page.evaluate(() => document.querySelector('#pkGo')?.click());
const port = await st();
ok('竖屏同样按场地比例换算匀速（比横屏更慢）', port.maxSpeed < 100 && port.maxSpeed > 50,
  `portMax=${port.maxSpeed} near=${port.near}`);
ok('竖屏沙滩也占到半个屏幕高', Math.abs(port.layout.wetTop / port.layout.H - 0.5) < 0.02,
  `wetTop=${port.layout.wetTop}/${port.layout.H}`);

ok('横屏沙滩占到半个屏幕高（约 50%）', Math.abs(landLayout.wetTop / landLayout.H - 0.5) < 0.02,
  `wetTop=${landLayout.wetTop}/${landLayout.H}`);

// 9) 沙滩变宽后海产铺开到约 2/3 屏幕，总数与改前一致（不靠加量堆密度）
for (const [name, lay, total, expected] of [['横屏', landLayout, landCount, 60], ['竖屏', port.layout, await page.evaluate(() => window.__mock.count()), 18]]) {
  const span = lay.lanes[2] - lay.lanes[0];
  const beach = lay.H - lay.seaB;
  ok(`${name}海产从上浅水铺到下干沙（覆盖沙滩带约 2/3）、总数不变`,
    span / beach >= 0.6 && Math.abs(total - expected) <= 2,
    `span=${span} beach=${beach} pct=${(span / beach * 100).toFixed(0)}% total=${total}`);
}

ok('全程无脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
