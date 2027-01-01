// 上线前审计修复专项回归：拖道具手势 / 食性 / 猫砂盆 / 围栏删除与溢出 / 产出一致 / 派车原子结算 / 下雨重进 / 限额与异步锁
import { chromium } from 'playwright-core';
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1024, height: 700 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));

const mk = (weather, animals, goods = {}, extra = {}) => ({
  active: true, plots: [{ key: '0,0', decor: [] }, { key: '1,0', decor: [] }],
  animals, goods,
  layout: { v: 3, props: {}, animals: {}, zones: [] },
  facilities: { roof: 0, trough: 0, hay: 0, windmill: 0 },
  zones: [], cycle: { key: '', fed: false, washed: false, scooped: false, paid: false },
  lastRestock: 0, lastOutput: 0, day: '', weather, careDays: 0,
  daily: { day: '', care: 0, harvest: 0, happy: 0, claimed: [], earn: {} },
  ...extra,
});
const animal = (id, kind) => ({
  id, kind, variant: '', plot: '0,0', slot: 0, gslot: 0, zone: `z-${kind}`,
  bornAt: Date.now() - 20 * 3600000, name: kind, full: 90, clean: 90, mood: 90,
  wet: false, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now(),
});
const reload = async () => { await page.goto(BASE + 'farm/index.html'); await page.waitForFunction(() => !!window.__farm); };
const put = (f) => page.evaluate((x) => window.__farm.sync(500, x), f);

// 1) 点食盆按动物食性喂：狗吃狗粮、不吃牧草
await reload();
await put(mk('sunny', [animal('d1', 'dog')], { dogfood: 5, grass: 5 }));
const bowl = await page.evaluate(() => {
  window.__farm.propInteract('bowl');
  const title = document.querySelector('#gestureTitle').textContent;
  window.__farm.finish();
  const st = window.__farm.state();
  return { title, full: st.farm.animals[0].full, goods: st.farm.goods };
});
ok('点食盆喂狗走狗粮且饱腹上升', bowl.title.includes('喂狗粮') && bowl.full > 100 - 1 && bowl.goods.dogfood === 4 && bowl.goods.grass === 5, JSON.stringify(bowl));

// 2) 无猫时点猫砂盆：走普通铲屎，不白产干净猫砂
await reload();
await put(mk('sunny', [animal('d1', 'dog')], {}));
const litter = await page.evaluate(() => {
  window.__farm.propInteract('litterBox');
  const title = document.querySelector('#gestureTitle').textContent;
  window.__farm.finish();
  const st = window.__farm.state();
  return { title, litter: st.farm.goods.litter || 0, scooped: st.cycle.scooped };
});
ok('无猫点猫砂盆不白产猫砂且计入铲屎', litter.title.includes('铲屎清圈') && litter.litter === 0 && litter.scooped, JSON.stringify(litter));

// 3) drag_to_bowl 真实从右侧道具拖到中心圈可完成
await reload();
await put(mk('sunny', [animal('c1', 'cat')], { catfood: 5 }));
await page.evaluate(() => window.__farm.doAction('c1', 'feed_cat'));
const geo = await page.evaluate(() => {
  const r = document.querySelector('#gestureStage').getBoundingClientRect();
  const t = document.querySelector('#gestureTool').getBoundingClientRect();
  return { sx: t.left + t.width / 2, sy: t.top + t.height / 2, tx: r.left + r.width / 2, ty: r.top + r.height * 0.48 };
});
await page.mouse.move(geo.sx, geo.sy);
await page.mouse.down();
await page.mouse.move(geo.tx, geo.ty, { steps: 18 });
await page.mouse.up();
const drag = await page.evaluate(() => ({ hidden: document.querySelector('#gesture').hidden, bar: document.querySelector('#gestureBar').style.width,
  full: window.__farm.state().farm.animals[0].full, catfood: window.__farm.state().farm.goods.catfood }));
ok('右侧 3D 道具拖到中心圈可完成喂食', drag.hidden && drag.bar === '100%' && drag.full > 99 && drag.catfood === 4, JSON.stringify(drag));

// 4) 清空围栏后不再自动复活
await reload();
await put(mk('sunny', [animal('d1', 'dog')], {}, { zones: [] }));
const zones = await page.evaluate(() => window.__farm.state().zones.length);
ok('主动删光围栏后不再复活', zones === 0, 'zones=' + zones);

// 5) 小体型动物头顶提示与一键收取严格一致
await reload();
await put(mk('sunny', [animal('g1', 'guinea-pig'), animal('g2', 'guinea-pig'), animal('g3', 'guinea-pig')]));
const small = await page.evaluate(() => ({ collectable: window.__farm.collectable(),
  ready: document.querySelectorAll('.yardAnimal .ready').length,
  btn: [...document.querySelectorAll('#panel button')].find((b) => b.textContent.includes('一键收取'))?.disabled }));
ok('3 只荷兰猪显示 3 份且可一键收取', small.collectable.length === 1 && small.collectable[0].n === 3 && small.ready === 3 && small.btn === false, JSON.stringify(small));

// 6) 派车中途关页：数值与周期已原子结算
await reload();
await put(mk('sunny', [animal('d1', 'dog'), animal('g1', 'guinea-pig')], { dogfood: 5, grass: 5 }));
const mid = await page.evaluate(async () => {
  window.__farm.dispatch('dump');
  await new Promise((r) => setTimeout(r, 500));
  const st = window.__farm.state();
  return { fulls: st.farm.animals.map((a) => a.full), cycle: st.cycle.fed, goods: st.farm.goods };
});
ok('派车中途饲料与喂食状态已一致落盘', mid.fulls.every((v) => v > 99) && mid.cycle && mid.goods.dogfood === 4 && mid.goods.grass === 4, JSON.stringify(mid));

// 7) 下雨天重进农场不重复扣清洁/心情
await reload();
const rain1 = await page.evaluate((f) => {
  window.postMessage({ type: 'farm-sync', stars: 500, farm: f, weather: 'rain', carPhotos: {}, toolPhotos: {} }, '*');
  return new Promise((r) => setTimeout(() => r(window.__farm.state().farm.animals[0].clean), 150));
}, mk('rain', [animal('d1', 'dog')]));
await reload();
const rainBase = mk('rain', [animal('d1', 'dog')]);
rainBase.animals[0].wet = true; // 存档已记录这次雨淋过
const rain2 = await page.evaluate(([f, clean]) => {
  f.animals[0].clean = clean;
  window.postMessage({ type: 'farm-sync', stars: 500, farm: f, weather: 'rain', carPhotos: {}, toolPhotos: {} }, '*');
  return new Promise((r) => setTimeout(() => r(window.__farm.state().farm.animals[0].clean), 150));
}, [rainBase, rain1]);
ok('下雨首次扣一次且重进不重复扣清洁', Math.abs(rain1 - 82) < 0.1 && Math.abs(rain2 - rain1) < 0.1, JSON.stringify({ rain1, rain2 }));

// 8) 小围栏缩到最小时动物留在围栏内且不重叠坐标
await reload();
const tightFarm = mk('sunny', [animal('d1', 'dog'), animal('p1', 'parrot'), animal('c1', 'cat')], {}, {
  zones: [{ id: 'z-dog', kind: 'dog', x: 9, y: 60, w: 10, h: 10 }],
});
tightFarm.animals.forEach((a) => { a.zone = 'z-dog'; });
tightFarm.layout.zones = tightFarm.zones.map((z) => ({ ...z }));
await put(tightFarm);
const tight = await page.evaluate(() => window.__farm.yardState().animals.map((a) => ({ x: a.x, y: a.y })));
ok('极小围栏内动物不重叠且不跑出围栏',
  tight.every((p) => p.x >= 9 && p.x <= 19 && p.y >= 60 && p.y <= 70)
  && new Set(tight.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)).size === tight.length, JSON.stringify(tight));

// 9) 仓库赚物资每日限额 3 次 + 星星并发锁
await reload();
await put(mk('sunny', [animal('d1', 'dog')], {}));
const limit = await page.evaluate(async () => {
  for (let i = 0; i < 4; i++) { window.__farm.earnGood('catfood'); window.__farm.finish(); }
  const st = window.__farm.state();
  const before = st.stars;
  await Promise.all([window.__farm.buyGood('catfood', 1), window.__farm.buyGood('catfood', 1)]);
  return { earn: st.farm.daily.earn.catfood, after: window.__farm.state().stars, spent: before - window.__farm.state().stars };
});
ok('赚物资限额 3 次/天且并发扣星只扣一次', limit.earn === 3 && limit.spent === 1, JSON.stringify(limit));

ok('全程无页面脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
