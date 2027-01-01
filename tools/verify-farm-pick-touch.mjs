// iOS Safari 真实触屏选农场用地专项：拓宽农场 / 首次圈地都走真实点地链路
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080';
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));

// 1) 先造一份已有 2 块农场用地的存档，走真实「申请拓宽地块」入口
await page.goto(BASE + '/#test');
await page.waitForTimeout(800);
await page.evaluate(() => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ named: true, driverName: '恰恰', totalStars: 500, muted: true })));
await page.reload();
await page.waitForTimeout(1000);
await page.locator('#start').tap();
await page.waitForTimeout(600);
await page.evaluate(() => {
  const a = window.__t.account;
  const s = window.__t.site;
  let pair = null;
  const keys = Object.keys(a.townGrid).filter((k) => a.townGrid[k] === 'l');
  for (const k of keys) {
    const [gx, gz] = k.split(',').map(Number);
    if (a.townGrid[`${gx + 1},${gz}`] === 'l') { pair = [[gx, gz], [gx + 1, gz]]; break; }
  }
  a.farm.active = true;
  a.farm.plots = pair.map(([gx, gz]) => ({ key: `${gx},${gz}`, gx, gz, decor: [] }));
  for (const [gx, gz] of pair) a.townGrid[`${gx},${gz}`] = 'a';
  // 旁边留一块可拓宽的空地（模拟已开发到农场边的地块）
  a.townGrid[`${pair[0][0]},${pair[0][1] + 1}`] = 'l';
  a.totalStars = 500;
  s.bumpCell(pair[0][0], pair[0][1]);
  s.bumpCell(pair[1][0], pair[1][1]);
  s.bumpCell(pair[0][0], pair[0][1] + 1);
});
await page.waitForTimeout(300);

// 进徽章图鉴，点「申请拓宽地块」
await page.evaluate(() => window.__t.openShop('badges'));
await page.waitForTimeout(150);
const expandBtn = page.locator('#shopBody button', { hasText: '申请拓宽地块' });
ok('徽章图鉴出现申请拓宽地块入口', await expandBtn.count() === 1);
await expandBtn.tap();
await page.waitForTimeout(600);
let st = await page.evaluate(() => ({ mode: window.__t.site.mode, bar: !document.querySelector('#siteFarmBar').hidden, tip: document.querySelector('#siteFarmTip').textContent }));
ok('真实进入拓宽模式且顶部提示条显示', st.mode === 'farmExpand' && st.bar && st.tip.includes('拓宽'), JSON.stringify(st));

// 找一块挨着农场、可拓宽的真实地块，算屏幕坐标后用手指点它
const target = await page.evaluate(() => {
  const s = window.__t.site;
  const grid = window.__t.account.townGrid;
  const cands = window.__t.account.farm.plots.flatMap((p) => [[p.gx + 1, p.gz], [p.gx - 1, p.gz], [p.gx, p.gz + 1], [p.gx, p.gz - 1]]);
  const hit = cands.find(([gx, gz]) => grid[`${gx},${gz}`] === 'l' && s.canFarmPick(gx, gz));
  if (!hit) return null;
  const [gx, gz] = hit;
  const p = s.camera.position.clone().set(gx * 10, 0, gz * 10);
  const [x, y] = s.screen(p);
  return { gx, gz, x, y, w: window.innerWidth, h: window.innerHeight };
});
ok('存在可拓宽的相邻地块且在视口内', !!target && target.x > 0 && target.x < target.w && target.y > 0 && target.y < target.h, JSON.stringify(target));
await page.touchscreen.tap(target.x, target.y);
await page.waitForTimeout(250);
st = await page.evaluate(() => ({
  box: !document.querySelector('#siteFarmBox').hidden,
  title: document.querySelector('#siteFarmTitle').textContent,
  okText: document.querySelector('#siteFarmOk').textContent,
}));
ok('iOS 触屏点地能弹出拓宽确认框', st.box && st.title.includes('拓宽') && st.okText.includes('拓宽'), JSON.stringify(st));
await page.locator('#siteFarmOk').tap();
await page.waitForTimeout(250);
st = await page.evaluate(() => ({ plots: window.__t.account.farm.plots.length, stars: window.__t.account.totalStars, mode: window.__t.site.mode, bar: !document.querySelector('#siteFarmBar').hidden }));
ok('确认后地块 +1、扣 100★、退出选地模式', st.plots === 3 && st.stars === 400 && st.mode === null && !st.bar, JSON.stringify(st));

// 2) 首次圈农场同样走真实触屏点 2 块相邻空地
await page.evaluate(() => {
  const a = window.__t.account, s = window.__t.site;
  a.totalStars = 500;
  a.farm.plots = [];
  a.farm.active = false;
  for (const k of Object.keys(a.townGrid)) if (a.townGrid[k] === 'a') a.townGrid[k] = 'l';
  s.setMode(null);
  for (const k of Object.keys(a.townGrid)) s.bumpCell(...k.split(',').map(Number));
  s.lookAtCell(0, 0, 1.15);
});
await page.waitForTimeout(500);
await page.evaluate(() => window.__t.openShop('badges'));
await page.waitForTimeout(150);
const actBtn = page.locator('#shopBody button', { hasText: '激活畜牧站功能' });
if (await actBtn.count()) await actBtn.tap();
await page.waitForTimeout(150);
const claimBtn = page.locator('#shopBody button', { hasText: '申请农场用地' });
await claimBtn.tap();
await page.waitForTimeout(600);
const pair = await page.evaluate(() => {
  const s = window.__t.site;
  const grid = window.__t.account.townGrid;
  const keys = Object.keys(grid).filter((k) => grid[k] === 'l');
  for (const k of keys) {
    const [gx, gz] = k.split(',').map(Number);
    if (grid[`${gx + 1},${gz}`] === 'l' && s.canFarmPick(gx, gz) && s.canFarmPick(gx + 1, gz)) {
      const pt = ([x, z]) => { const v = s.camera.position.clone().set(x * 10, 0, z * 10); return s.screen(v); };
      return { a: pt([gx, gz]), b: pt([gx + 1, gz]), w: window.innerWidth, h: window.innerHeight };
    }
  }
  return null;
});
ok('首次圈地找到两块相邻可选空地', !!pair && [pair.a, pair.b].every((p) => p[0] > 0 && p[0] < pair.w && p[1] > 0 && p[1] < pair.h), JSON.stringify(pair));
await page.touchscreen.tap(pair.a[0], pair.a[1]);
await page.waitForTimeout(200);
let picked = await page.evaluate(() => window.__t.site.farmPickKeys.length);
await page.touchscreen.tap(pair.b[0], pair.b[1]);
await page.waitForTimeout(200);
st = await page.evaluate(() => ({ picked: window.__t.site.farmPickKeys.length, box: !document.querySelector('#siteFarmBox').hidden, title: document.querySelector('#siteFarmTitle').textContent }));
ok('真实触屏依次点两块地弹出圈地确认框', picked === 1 && st.picked === 2 && st.box && st.title.includes('圈'), JSON.stringify(st));
await page.locator('#siteFarmOk').tap();
await page.waitForTimeout(250);
st = await page.evaluate(() => ({ plots: window.__t.account.farm.plots.length, stars: window.__t.account.totalStars, mode: window.__t.site.mode }));
ok('圈地成功扣 30★激活 + 200★圈地并得到 2 块地', st.plots === 2 && st.stars === 270 && st.mode === null, JSON.stringify(st));

// 3) 小镇边缘还没开发的空地也能圈（和「开新地块」一个规矩），不用先买地
await page.evaluate(() => {
  const a = window.__t.account, s = window.__t.site;
  a.farm.plots = [];
  a.farm.active = false;
  for (const k of Object.keys(a.townGrid)) if (a.townGrid[k] === 'a') delete a.townGrid[k];
  a.totalStars = 500;
  s.setMode(null);
  for (const k of Object.keys(a.townGrid)) s.bumpCell(...k.split(',').map(Number));
});
await page.waitForTimeout(400);
await page.evaluate(() => window.__t.openShop('badges'));
await page.waitForTimeout(150);
const act2 = page.locator('#shopBody button', { hasText: '激活畜牧站功能' });
if (await act2.count()) await act2.tap();
await page.waitForTimeout(150);
await page.locator('#shopBody button', { hasText: '申请农场用地' }).tap();
await page.waitForTimeout(500);
const frontier = await page.evaluate(() => {
  const a = window.__t.account, s = window.__t.site;
  for (let gz = -14; gz <= 14; gz++) for (let gx = -14; gx <= 14; gx++) {
    if (a.townGrid[gx + ',' + gz] !== undefined) continue; // 只能是还没开发的空地
    if (a.townGrid[(gx + 1) + ',' + gz] !== undefined) continue;
    if (!s.canFarmPick(gx, gz) || !s.canFarmPick(gx + 1, gz)) continue;
    s.lookAtCell(gx, gz, 1.15);
    return { gx, gz };
  }
  return null;
});
ok('小镇边缘没开发的空地也能被选作农场用地', !!frontier, JSON.stringify(frontier));
// 等镜头停稳再换算屏幕坐标（镜头有缓动），连两次坐标一致才点
async function stablePair(f) {
  let prev = null;
  for (let i = 0; i < 40; i++) {
    const cur = await page.evaluate((f) => {
      const s = window.__t.site;
      const pt = (x, z) => { const v = s.camera.position.clone().set(x * 10, 0, z * 10); return s.screen(v); };
      return { a: pt(f.gx, f.gz), b: pt(f.gx + 1, f.gz), w: window.innerWidth, h: window.innerHeight };
    }, f);
    if (prev && Math.abs(cur.a[0] - prev.a[0]) < 1 && Math.abs(cur.a[1] - prev.a[1]) < 1) return cur;
    prev = cur;
    await page.waitForTimeout(120);
  }
  return prev;
}
const fpts = await stablePair(frontier);
ok('边缘空地在视口内可点', [fpts.a, fpts.b].every((p) => p[0] > 0 && p[0] < fpts.w && p[1] > 0 && p[1] < fpts.h), JSON.stringify(fpts));
await page.touchscreen.tap(fpts.a[0], fpts.a[1]);
await page.waitForTimeout(200);
await page.touchscreen.tap(fpts.b[0], fpts.b[1]);
await page.waitForTimeout(200);
st = await page.evaluate(() => ({ picked: window.__t.site.farmPickKeys.length, box: !document.querySelector('#siteFarmBox').hidden }));
ok('真实触屏在边缘空地圈地会弹确认框', st.picked === 2 && st.box, JSON.stringify(st));
await page.locator('#siteFarmOk').tap();
await page.waitForTimeout(400);
st = await page.evaluate((f) => {
  const a = window.__t.account;
  return { plots: a.farm.plots.length, cells: [a.townGrid[f.gx + ',' + f.gz], a.townGrid[(f.gx + 1) + ',' + f.gz]], stars: a.totalStars };
}, frontier);
ok('边缘空地成功圈成农场并扣星', st.plots === 2 && st.cells.every((c) => c === 'a') && st.stars === 270, JSON.stringify(st));

// 拓宽时，挨着农场的未开发空地也能直接选（不用先买地）
st = await page.evaluate((f) => {
  const a = window.__t.account, s = window.__t.site;
  s.beginFarmPick('expand');
  const key = (x, z) => x + ',' + z;
  const n = [[f.gx, f.gz - 1], [f.gx + 1, f.gz - 1], [f.gx - 1, f.gz], [f.gx + 2, f.gz]]
    .find(([x, z]) => a.townGrid[key(x, z)] === undefined && s.canFarmPick(x, z));
  const res = { n, mode: s.mode };
  s.setMode(null);
  return res;
}, frontier);
ok('拓宽时挨着农场的未开发空地也可选', !!st.n && st.mode === 'farmExpand', JSON.stringify(st));

// 4) 点已经圈好的农场用地：直接进农场（不用绕去「出任务」）
let farmPt = null;
for (let i = 0; i < 30; i++) {
  const cur = await page.evaluate((f) => {
    const s = window.__t.site;
    const v = s.camera.position.clone().set(f.gx * 10, 0, f.gz * 10);
    const [x, y] = s.screen(v);
    return { x, y, w: window.innerWidth, h: window.innerHeight };
  }, frontier);
  if (farmPt && Math.abs(cur.x - farmPt.x) < 1 && Math.abs(cur.y - farmPt.y) < 1) { farmPt = cur; break; }
  farmPt = cur;
  await page.waitForTimeout(120);
}
await page.touchscreen.tap(farmPt.x, farmPt.y);
await page.waitForTimeout(900);
st = await page.evaluate(() => ({ active: window.__t.farmActive, ui: !document.querySelector('#farmUI').hidden, frame: !!document.querySelector('#farmFrame') }));
ok('点小镇上的农场用地直接进入阳光农场', st.active && st.ui && st.frame, JSON.stringify(st));
await page.evaluate(() => window.postMessage({ type: 'farm-exit' }, '*'));
await page.waitForTimeout(700);
st = await page.evaluate(() => ({ active: window.__t.farmActive, ui: !document.querySelector('#farmUI').hidden, body: document.body.className }));
ok('退出农场回到小镇', !st.active && !st.ui && st.body.includes('building'), JSON.stringify(st));

// 5) 提示条显示期间，地图拖动依然可用（提示条不是模态弹窗）
await page.waitForTimeout(400);
await page.evaluate(() => window.__t.site.beginFarmPick('expand'));
await page.waitForTimeout(200);
const beforePan = await page.evaluate(() => [window.__t.site.pxTo, window.__t.site.pzTo]);
await page.mouse.move(195, 700);
await page.mouse.down();
await page.mouse.move(240, 640, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(150);
const afterPan = await page.evaluate(() => [window.__t.site.pxTo, window.__t.site.pzTo]);
ok('提示条显示期间地图仍可拖动查看周边', Math.hypot(afterPan[0] - beforePan[0], afterPan[1] - beforePan[1]) > 1, JSON.stringify({ beforePan, afterPan }));

ok('全程无脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
