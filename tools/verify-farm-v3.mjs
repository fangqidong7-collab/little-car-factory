// 新农场玩法专项回归：统一容量池 / 唯一设施扩建 / 小围栏聚群 / 动物交易 / 食性补货 / 2h 产出 / 完整照顾奖励 / 状态多样 / 存档迁移
import { chromium } from 'playwright-core';

const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };

await page.goto(BASE + 'farm/index.html');
await page.waitForFunction(() => !!window.__farm, { timeout: 8000 });

const today = await page.evaluate(() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});
const mkSrc = `(id, kind, extra = {}) => ({
  id, kind, variant: kind === 'cat' ? 'orange' : '', plot: '-2,-1', slot: 0,
  gslot: 0, zone: 'z-' + kind, bornAt: Date.now() - 24 * 3600000,
  name: id, full: 80, clean: 80, mood: 80, wet: false,
  day: '${today}', count: 0, bond: 10, bondGain: 0, bondGainDay: '', lastTick: Date.now(), ...extra,
})`;

await page.evaluate(({ today, mkSrc }) => {
  const mk = new Function('return ' + mkSrc)();
  window.__farm.sync(500, {
    active: true, day: today, weather: 'sunny', careDays: 3,
    daily: { day: today, care: 0, harvest: 0, happy: 0, claimed: [] },
    goods: { catfood: 20, dogfood: 20, birdseed: 20, grass: 20, litter: 5 },
    layout: { v: 3, props: {}, animals: {}, zones: [
      { id: 'z-cat', kind: 'cat', x: 10, y: 42, w: 15, h: 34 },
      { id: 'z-dog', kind: 'dog', x: 27, y: 42, w: 15, h: 34 },
      { id: 'z-parrot', kind: 'parrot', x: 44, y: 42, w: 15, h: 34 },
      { id: 'z-sheep', kind: 'sheep', x: 61, y: 42, w: 15, h: 34 },
      { id: 'z-cow', kind: 'cow', x: 78, y: 42, w: 13, h: 34 },
    ] },
    facilities: { roof: 2, trough: 1, hay: 1, windmill: 0 },
    zones: [
      { id: 'z-cat', kind: 'cat', x: 10, y: 42, w: 15, h: 34 },
      { id: 'z-dog', kind: 'dog', x: 27, y: 42, w: 15, h: 34 },
      { id: 'z-parrot', kind: 'parrot', x: 44, y: 42, w: 15, h: 34 },
      { id: 'z-sheep', kind: 'sheep', x: 61, y: 42, w: 15, h: 34 },
      { id: 'z-cow', kind: 'cow', x: 78, y: 42, w: 13, h: 34 },
    ],
    cycle: { key: '', fed: false, washed: false, scooped: false, paid: false }, lastRestock: 0, lastOutput: 0,
    plots: [{ key: '-2,-1', decor: [] }, { key: '-1,-1', decor: [] }, { key: '0,-1', decor: [] }],
    animals: [
      mk('c1', 'cat', { gslot: 1 }), mk('c2', 'cat', { gslot: 2, variant: 'gray' }),
      mk('d1', 'dog', { gslot: 3 }),
      mk('p1', 'parrot', { gslot: 4 }), mk('p2', 'parrot', { gslot: 5 }),
      mk('s1', 'sheep', { gslot: 6 }),
      mk('b1', 'cow', { gslot: 7 }),
    ],
  });
}, { today, mkSrc });
await page.waitForTimeout(150);

// 1) 全农场统一容量池：3 块地 = 36 点，不按地块割裂
const cap = await page.evaluate(() => ({
  total: window.__farm.state().totalPoints,
  used: window.__farm.state().usedPoints,
  max: window.__farm.state().maxAnimals,
  entry: document.querySelector('.yardAdd')?.textContent || '',
}));
ok('地块解锁的是全农场统一容量池（3 块 = 36 点）', cap.total === 36 && cap.used === 26 && cap.entry.includes('26/36 点'), JSON.stringify(cap));
ok('屏幕只数动态上限生效', cap.max >= 6 && cap.max <= 22 && cap.entry.includes(`7/${cap.max} 只`), JSON.stringify(cap));

// 2) 设施每类仅一座，扩建变大并按体型点数覆盖
const fac = await page.evaluate(() => ({
  roof: document.querySelector('#yardRoof')?.style.getPropertyValue('--roofW'),
  roofTag: document.querySelector('#yardRoof .roofTag')?.textContent || '',
  troughCount: document.querySelectorAll('#yardProps [data-prop="trough"]').length,
  hayCount: document.querySelectorAll('#yardProps [data-prop="hay"]').length,
  cover: window.__farm.state().facilities,
}));
ok('遮雨顶棚 Lv.2 覆盖 16 点且只有一座', fac.roofTag.includes('16 点') && parseFloat(fac.roof) > 0, JSON.stringify(fac));
ok('饮水槽/草垛全农场各仅一座', fac.troughCount === 1 && fac.hayCount === 1, JSON.stringify(fac));
const roofGrow = await page.evaluate(async () => {
  const before = parseFloat(document.querySelector('#yardRoof').style.getPropertyValue('--roofW'));
  await window.__farm.upgradeFacility('roof');
  return { before, after: parseFloat(document.querySelector('#yardRoof').style.getPropertyValue('--roofW')), lv: window.__farm.state().facilities.roof };
});
ok('顶棚扩建只变宽不新增第二座', roofGrow.lv === 3 && roofGrow.after > roofGrow.before, JSON.stringify(roofGrow));

// 3) 小围栏区域：默认按种类生成，同类聚群、防重叠，拖动缩放可保存
const zones = await page.evaluate(() => window.__farm.state().zones.map((z) => ({ ...z })));
ok('按动物种类生成默认小围栏', zones.length >= 5 && zones.every((z) => z.kind && z.w > 0 && z.h > 0), JSON.stringify(zones.map((z) => z.kind)));
const pos = await page.evaluate(() => window.__farm.yardState().animals);
let minDist = 99;
for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
  minDist = Math.min(minDist, Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y));
}
ok('同类聚群且动物之间不重叠', minDist >= 2.2, `minDist=${minDist.toFixed(2)}%`);
const zSaved = await page.evaluate(() => {
  const z = window.__farm.state().zones[0];
  z.x = 20; z.y = 45; z.w = 28; z.h = 22;
  window.__farm.sync(window.__farm.state().stars, window.__farm.state().farm);
  return window.__farm.state().farm.layout.zones[0];
});
ok('小围栏拖动/缩放写入 layout 并保存', zSaved.x === 20 && zSaved.w === 28 && zSaved.h === 22, JSON.stringify(zSaved));

// 4) 入场即看到不同状态图，且使用状态素材
const states = await page.evaluate(() => {
  window.__farm.enterStateSync();
  return {
    states: window.__farm.yardState().animals.map((a) => a.state),
    art: [...document.querySelectorAll('#yardAnimals img')].filter((n) => n.src.includes('/states/')).length,
  };
});
ok('每次进场呈现吃/睡/开心/站立等不同状态', new Set(states.states).size >= 3 && states.art >= 3, JSON.stringify(states));

// 5) 食性修正与 4 小时补货：按食性分组一次补够
const feed = await page.evaluate(() => window.__farm.state().feedNeed);
ok('猫/狗/鹦鹉分别吃猫粮/狗粮/鸟食，草食吃牧草',
  feed.catfood > 0 && feed.dogfood > 0 && feed.birdseed > 0 && feed.grass > 0,
  JSON.stringify(feed));
ok('补货批数按 4 小时体型消耗一次算够',
  feed.catfood === Math.ceil(0.2 * 8) && feed.dogfood === Math.ceil(0.2 * 4) && feed.birdseed === Math.ceil(0.2 * 2) && feed.grass === Math.ceil(0.2 * 12),
  JSON.stringify(feed));

// 6) 只收产物不发照顾报酬
const outOnly = await page.evaluate(() => {
  const s0 = window.__farm.state().stars;
  const r = window.__farm.collectAll();
  return { s0, s1: window.__farm.state().stars, r, cycle: window.__farm.state().cycle };
});
ok('每 2 小时按有效体型产出，只收产物不发照顾报酬',
  outOnly.r && outOnly.r.total > 0 && outOnly.s0 === outOnly.s1 && !outOnly.cycle.paid,
  JSON.stringify({ s0: outOnly.s0, s1: outOnly.s1, total: outOnly.r?.total }));

// 7) 三车全做完才发 30~50★ 完整照顾报酬
const dispatchOne = async (v) => {
  await page.evaluate((vehicle) => window.__farm.dispatch(vehicle), v);
  await page.waitForFunction(() => !window.__farm.dispatchState().running, { timeout: 10000 });
  return page.evaluate(() => ({ stars: window.__farm.state().stars, cycle: window.__farm.state().cycle }));
};
const sBefore = await page.evaluate(() => window.__farm.state().stars);
const afterFeed = await dispatchOne('dump');
ok('只派翻斗车喂饱不发照顾报酬', afterFeed.stars === sBefore && afterFeed.cycle.fed && !afterFeed.cycle.paid, JSON.stringify(afterFeed.cycle));
const afterWash = await dispatchOne('sprinkler');
ok('只派翻斗车+洒水车仍不发照顾报酬', afterWash.stars === sBefore && afterWash.cycle.washed && !afterWash.cycle.paid, JSON.stringify(afterWash.cycle));
const afterScoop = await dispatchOne('garbage');
const paid = afterScoop.stars - sBefore;
ok('喂洗铲三车全做完才发 30~50★ 照顾报酬',
  afterScoop.cycle.scooped && afterScoop.cycle.paid && paid >= 30 && paid <= 50,
  JSON.stringify({ paid, cycle: afterScoop.cycle }));
const afterRepeat = await dispatchOne('garbage');
ok('同一照顾周期不重复发报酬', afterRepeat.stars === afterScoop.stars, JSON.stringify({ stars: afterRepeat.stars }));

// 8) 动物交易：满容量也能以旧换新，出售返还 60% 领养价
const trade = await page.evaluate(() => {
  const s = window.__farm.state();
  const full = {
    ...s.farm,
    plots: Array.from({ length: 5 }, (_, i) => ({ key: `${i},-1`, decor: [] })),
    animals: s.farm.animals.concat([
      { id: 'x1', kind: 'cow', variant: '', plot: '0,-1', slot: 0, gslot: 8, zone: 'z-cow', bornAt: Date.now(), name: '大牛1', full: 80, clean: 80, mood: 80, wet: false, day: '${today}', count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
      { id: 'x2', kind: 'cow', variant: '', plot: '0,-1', slot: 0, gslot: 9, zone: 'z-cow', bornAt: Date.now(), name: '大牛2', full: 80, clean: 80, mood: 80, wet: false, day: '${today}', count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
      { id: 'x3', kind: 'cow', variant: '', plot: '0,-1', slot: 0, gslot: 10, zone: 'z-cow', bornAt: Date.now(), name: '大牛3', full: 80, clean: 80, mood: 80, wet: false, day: '${today}', count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
      { id: 'x4', kind: 'cow', variant: '', plot: '0,-1', slot: 0, gslot: 11, zone: 'z-cow', bornAt: Date.now(), name: '大牛4', full: 80, clean: 80, mood: 80, wet: false, day: '${today}', count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
    ]),
  };
  window.__farm.sync(500, full);
  return { total: window.__farm.state().totalPoints, used: window.__farm.state().usedPoints, count: full.animals.length };
});
ok('5 块地封顶 60 点容量池', trade.total === 60 && trade.used === 58, JSON.stringify(trade));
const swap = await page.evaluate(async () => {
  const before = window.__farm.state().stars;
  window.__farm.swapFrom('x1');
  const canNew = window.__farm.canAdopt('cat', 'x1');
  const opt = [...document.querySelectorAll('#panel .animalOpt')].find((x) => x.textContent.includes('小猫'));
  opt?.click();
  const b = [...document.querySelectorAll('#panel button')].find((x) => x.textContent.includes('领养 小猫'));
  const text = b?.textContent || '';
  b?.click();
  await new Promise((r) => setTimeout(r, 50));
  const s = window.__farm.state();
  return { before, after: s.stars, canNew, text, hasCow: s.farm.animals.some((a) => a.id === 'x1'), count: s.farm.animals.length };
});
ok('满容量时以旧换新仍可用，卖牛抵 60% 领养价补差价',
  swap.canNew && swap.text.includes('已抵 ★48') && swap.before === swap.after && !swap.hasCow && swap.count === trade.count,
  JSON.stringify(swap));
const sold = await page.evaluate(async () => {
  const before = window.__farm.state().stars;
  await window.__farm.sellAnimal('x2');
  return { before, after: window.__farm.state().stars, has: window.__farm.state().farm.animals.some((a) => a.id === 'x2') };
});
ok('出售动物返还 60% 领养价（牛 ★80 → ★48）', sold.after - sold.before === 48 && !sold.has, JSON.stringify(sold));

// 9) 老存档迁移：无 layout/facilities/新字段时自动补齐
const migrated = await page.evaluate(({ today, mkSrc }) => {
  const mk = new Function('return ' + mkSrc)();
  const a = mk('old1', 'cat', { gslot: undefined, zone: undefined });
  delete a.gslot; delete a.zone; delete a.bornAt;
  window.__farm.sync(100, {
    active: true, day: today, weather: 'sunny', careDays: 1,
    daily: { day: today, care: 0, harvest: 0, happy: 0, claimed: [] },
    goods: {},
    plots: [{ key: '-2,-1', decor: ['roof', 'trough'] }, { key: '-1,-1', decor: [] }],
    animals: [a],
  });
  const s = window.__farm.state();
  return { v: s.farm.layout.v, facilities: s.facilities, zones: s.zones.length, gslot: s.farm.animals[0].gslot, zone: s.farm.animals[0].zone };
}, { today, mkSrc });
ok('老存档迁移补齐 layout v3 / 设施档位 / 全局槽位 / 小围栏',
  migrated.v === 3 && migrated.facilities.roof >= 1 && migrated.facilities.trough >= 1 && migrated.zones >= 1 && migrated.gslot >= 0 && !!migrated.zone,
  JSON.stringify(migrated));

ok('无页面脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
