// 阳光农场体验修复回归：入场归位 / 停留后活动 / 仓库补货 / 小围栏可移动 / 去地块锁定 / 3D 实体手势道具
import { chromium } from 'playwright-core';
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('main:' + String(e)));

await page.goto(BASE + '#test');
await page.waitForTimeout(1200);
await page.evaluate(() => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ named: true, driverName: '恰恰', totalStars: 500, muted: true })));
await page.reload();
await page.waitForTimeout(1200);
await page.evaluate(() => document.querySelector('#start').click());
await page.waitForTimeout(600);

// 注入一个已有 4 只动物、物资为空的农场存档，再从主屏真实进入（触发 farm-hello → farm-sync）
await page.evaluate(() => {
  const a = window.__t.account;
  const today = window.__t.farmTodaySync ? '' : '';
  a.totalStars = 500;
  a.farm = {
    active: true,
    plots: [{ key: '-2,-1', gx: -2, gz: -1, decor: [] }, { key: '-1,-1', gx: -1, gz: -1, decor: [] }],
    animals: [
      { id: 'c1', kind: 'cat', variant: 'orange', plot: '-2,-1', slot: 0, gslot: 1, zone: 'z-cat', name: '小橘', full: 80, clean: 80, mood: 80, wet: false, bond: 10, bornAt: Date.now() - 24 * 3600000, lastTick: Date.now() },
      { id: 'c2', kind: 'cat', variant: 'gray', plot: '-2,-1', slot: 1, gslot: 2, zone: 'z-cat', name: '团团', full: 80, clean: 80, mood: 80, wet: false, bond: 10, bornAt: Date.now() - 24 * 3600000, lastTick: Date.now() },
      { id: 's1', kind: 'sheep', variant: '', plot: '-2,-1', slot: 2, gslot: 3, zone: 'z-sheep', name: '绵绵', full: 80, clean: 80, mood: 80, wet: false, bond: 10, bornAt: Date.now() - 24 * 3600000, lastTick: Date.now() },
      { id: 'w1', kind: 'cow', variant: '', plot: '-1,-1', slot: 0, gslot: 4, zone: 'z-cow', name: '哞哞', full: 80, clean: 80, mood: 80, wet: false, bond: 10, bornAt: Date.now() - 24 * 3600000, lastTick: Date.now() },
    ],
    goods: {},
    layout: { v: 3, props: {}, animals: { c1: { x: 50, y: 80 }, c2: { x: 50, y: 80 } }, zones: [] },
    facilities: { roof: 1, trough: 1, hay: 1, windmill: 0 },
    zones: [
      { id: 'z-cat', kind: 'cat', x: 10, y: 44, w: 26, h: 28 },
      { id: 'z-sheep', kind: 'sheep', x: 38, y: 44, w: 26, h: 28 },
      { id: 'z-cow', kind: 'cow', x: 66, y: 44, w: 26, h: 28 },
    ],
    cycle: { key: '', fed: false, washed: false, scooped: false, paid: false },
    lastRestock: 0, lastOutput: 0, careDays: 0,
    daily: { day: '', care: 0, harvest: 0, happy: 0, claimed: [] },
  };
  a.farm.layout.zones = a.farm.zones.map((z) => ({ ...z }));
  window.__t.openFarm();
});
await page.waitForFunction(() => {
  const f = document.querySelector('#farmFrame');
  return !!f && f.contentDocument?.readyState === 'complete' && !!f.contentWindow?.__farm;
}, { timeout: 12000 });
const farm = page.frames().find((f) => f.url().includes('farm/index.html'));
farm.on('pageerror', (e) => errs.push('farm:' + String(e)));
await farm.waitForFunction(() => window.__farm.state().farm.animals.length === 4, { timeout: 8000 });

// 1) 入场：每只动物回到所属小围栏槽位，互不重叠
const entered = await farm.evaluate(() => window.__farm.yardState().animals);
const homeErr = Math.max(...entered.map((a) => Math.hypot(a.x - a.slot.x, a.y - a.slot.y)));
let minDist = 99;
for (let i = 0; i < entered.length; i++) for (let j = i + 1; j < entered.length; j++) {
  minDist = Math.min(minDist, Math.hypot(entered[i].x - entered[j].x, entered[i].y - entered[j].y));
}
ok('入场动物各回所属栏位且不重叠', homeErr < 0.3 && minDist > 2.2,
  JSON.stringify({ homeErr: +homeErr.toFixed(2), minDist: +minDist.toFixed(2) }));

// 2) 退出再进：即使存档里带着漂移/错误坐标，也重新归位
const reentered = await farm.evaluate(() => {
  const s = window.__farm.state();
  const bad = JSON.parse(JSON.stringify(s.farm));
  bad.layout.animals = { c1: { x: 50, y: 80 }, c2: { x: 50, y: 80 }, s1: { x: 50, y: 80 }, w1: { x: 50, y: 80 } };
  window.__farm.sync(s.stars, bad);
  return window.__farm.yardState().animals;
});
const reHomeErr = Math.max(...reentered.map((a) => Math.hypot(a.x - a.slot.x, a.y - a.slot.y)));
ok('退出再进重新归位，不再叠在一起', reHomeErr < 0.3, `maxErr=${reHomeErr.toFixed(2)}%`);

// 3) 停留一段时间后允许栏位内小幅活动，且位置不写回存档
const roamRes = await farm.evaluate(() => {
  window.__farm.setStayMinutes(8);
  window.__farm.ageAnimals(24);
  const before = window.__farm.yardState().animals;
  for (let i = 0; i < 14; i++) window.__farm.stepAnimals();
  const after = window.__farm.yardState().animals;
  const moved = after.some((a, i) => Math.hypot(a.x - before[i].x, a.y - before[i].y) > 0.05);
  const nearSlot = after.every((a) => Math.hypot(a.x - a.slot.x, a.y - a.slot.y) <= 1.5);
  const savedStillHome = Object.entries(window.__farm.state().farm.layout.animals || {})
    .every(([id, p]) => Math.hypot(p.x - after.find((a) => a.id === id).slot.x, p.y - after.find((a) => a.id === id).slot.y) < 0.3);
  return { moved, nearSlot, savedStillHome };
});
ok('停留久了在栏位内小幅活动，运动不污染存档', roamRes.moved && roamRes.nearSlot && roamRes.savedStillHome, JSON.stringify(roamRes));

// 4) 仓库可直接补饲料，补完可派翻斗车
const storeBefore = await farm.evaluate(() => {
  document.querySelector('#tabs button[data-tab="store"]').click();
  return {
    stars: window.__farm.state().stars,
    catfood: window.__farm.state().farm.goods.catfood || 0,
    dumpDisabled: [...document.querySelectorAll('#panel button')].find((b) => b.textContent.includes('派翻斗车送粮'))?.disabled,
    buyBtns: [...document.querySelectorAll('#panel button')].filter((b) => b.textContent.includes('买 1 份')).length,
  };
});
ok('仓库有购买补货入口且无货时翻斗车禁用', storeBefore.buyBtns >= 5 && storeBefore.dumpDisabled === true, JSON.stringify(storeBefore));
await farm.evaluate(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 6; i++) {
    const b = [...document.querySelectorAll('#panel button')].find((x) => x.textContent.startsWith('补够'));
    if (b && !b.disabled) { b.click(); await sleep(300); }
  }
});
await farm.waitForFunction(() => window.__farm.state().stars < 500, { timeout: 6000 });
const storeAfter = await farm.evaluate(() => {
  const st = window.__farm.state();
  const dump = [...document.querySelectorAll('#panel button')].find((b) => b.textContent.includes('派翻斗车送粮'));
  return { stars: st.stars, food: Object.values(st.farm.goods).reduce((s, n) => s + n, 0), canDump: dump && !dump.disabled };
});
ok('仓库购买后扣星入账，物资足够即可派翻斗车',
  storeAfter.stars < storeBefore.stars && storeAfter.food > 0 && storeAfter.canDump === true,
  JSON.stringify(storeAfter));

// 5) 布置模式下小围栏可拖动移动（不再被地块层挡住）
const zoneBefore = await farm.evaluate(() => {
  window.__farm.setLayoutMode(true);
  return window.__farm.state().zones[0];
});
const zoneBox = await farm.locator('.yardZone').first().boundingBox();
await page.mouse.move(zoneBox.x + zoneBox.width / 2, zoneBox.y + zoneBox.height / 2);
await page.mouse.down();
await page.mouse.move(zoneBox.x + zoneBox.width / 2 + 60, zoneBox.y + zoneBox.height / 2 + 20, { steps: 6 });
await page.mouse.up();
const zoneAfter = await farm.evaluate(() => window.__farm.state().zones[0]);
ok('小围栏可拖动移动并保存新位置', zoneAfter.x > zoneBefore.x && zoneAfter.y > zoneBefore.y,
  JSON.stringify({ before: { x: zoneBefore.x, y: zoneBefore.y }, after: { x: zoneAfter.x, y: zoneAfter.y } }));

// 6) 点院子空白不再锁定第几块地
const blank = await farm.evaluate(() => {
  window.__farm.setLayoutMode(false);
  document.querySelector('#yard').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 120 }));
  return {
    selected: document.querySelectorAll('#yardPlotBar .yardPlot.selected').length,
    plots: document.querySelectorAll('#yardPlotBar .yardPlot').length,
    sel: window.__farm.state().sel,
    tab: window.__farm.state().tab,
  };
});
ok('点空白不再锁定/高亮任何地块', blank.selected === 0 && blank.plots === 0 && blank.sel?.type !== 'plot', JSON.stringify(blank));

// 7) 手势弹窗工具是主屏同源 3D 实体图，不再是一个汉字
const gesture = await farm.evaluate(() => {
  const keys = window.__farm.toolPhotoKeys();
  window.__farm.doAction('c1', 'feed_cat');
  const tool = document.querySelector('#gestureTool');
  const img = tool.querySelector('img');
  return {
    photoCount: keys.length,
    hasPhoto: !!img && img.src.startsWith('data:image/png;base64,'),
    text: tool.textContent.trim(),
    targetImg: !!document.querySelector('#gestureTarget img'),
  };
});
ok('手势工具使用主屏 3D 实体道具图', gesture.photoCount >= 10 && gesture.hasPhoto && !gesture.text, JSON.stringify(gesture));

ok('全程无页面脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
