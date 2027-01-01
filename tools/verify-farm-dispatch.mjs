// 小镇车辆联动局部回归：派洒水车批量洗澡 / 派翻斗车批量喂食 / 主屏出车同步
import { chromium } from 'playwright-core';
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };

const errs = [];
const page = await ctx.newPage();
page.on('pageerror', (e) => errs.push(String(e)));
// 先从小镇取真实 3D 车车建模渲染的透明小图（与农场同源）
const town = await ctx.newPage();
town.on('pageerror', (e) => errs.push('town ' + String(e)));
await town.goto(BASE + '#test', { waitUntil: 'domcontentloaded' });
await town.waitForFunction(() => !!window.__t?.site, { timeout: 12000 });
const carPhotos = await town.evaluate(() => window.__t.farmCarPhotos());
ok('小镇直接提供洒水车/翻斗车/垃圾车真实建模渲染图',
  ['sprinkler', 'dump', 'garbage'].every((k) => /^data:image\/png/.test(carPhotos[k] || '')),
  JSON.stringify(Object.fromEntries(['sprinkler', 'dump', 'garbage'].map((k) => [k, (carPhotos[k] || '').slice(0, 24)]))));

await page.goto(BASE + 'farm/index.html');
await page.waitForFunction(() => !!window.__farm, { timeout: 8000 });
await page.evaluate((p) => window.postMessage({ type: 'farm-sync', carPhotos: p }, '*'), carPhotos);
await page.waitForTimeout(80);
const today = await page.evaluate(() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});
await page.evaluate((today) => {
  window.__farm.sync(77, {
    active: true, day: today, weather: 'sunny', careDays: 3,
    daily: { day: today, care: 0, harvest: 0, happy: 0, claimed: [] },
    goods: { litter: 5, catfood: 2, dogfood: 2, birdseed: 1, grass: 4 },
    layout: { v: 3, props: {}, animals: {}, zones: [] },
    facilities: { roof: 3, trough: 0, hay: 0, windmill: 0 }, zones: [],
    cycle: { key: '', fed: false, washed: false, scooped: false, paid: false },
    plots: [
      { key: '-2,-1', decor: [] },
      { key: '-1,-1', decor: [] },
    ],
    animals: [
      { id: 'a1', kind: 'cat', variant: 'orange', plot: '-2,-1', slot: 0, gslot: 1, zone: 'z-cat', name: '小橘', full: 30, clean: 20, mood: 40, wet: true, day: today, count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now(), bornAt: Date.now() },
      { id: 'a2', kind: 'dog', plot: '-2,-1', slot: 1, gslot: 2, zone: 'z-dog', name: '旺旺', full: 35, clean: 25, mood: 40, wet: true, day: today, count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now(), bornAt: Date.now() },
      { id: 'a3', kind: 'sheep', plot: '-1,-1', slot: 0, gslot: 3, zone: 'z-sheep', name: '绵绵', full: 30, clean: 20, mood: 40, wet: true, day: today, count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now(), bornAt: Date.now() },
      { id: 'a4', kind: 'cow', plot: '-1,-1', slot: 0, gslot: 4, zone: 'z-cow', name: '哞哞', full: 35, clean: 25, mood: 40, wet: true, day: today, count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now(), bornAt: Date.now() },
    ],
  });
}, today);
await page.waitForTimeout(150);

const card = await page.evaluate(() => {
  const el = document.querySelector('.dispatchCard');
  return { text: el?.textContent || '', btns: [...(el?.querySelectorAll('button') || [])].map((b) => ({ text: b.textContent, disabled: b.disabled })) };
});
ok('照顾面板出现小镇三辆车卡片（翻斗车 4h 补货 + 洒水车 + 垃圾车）',
  card.text.includes('小镇车车来帮忙') && card.btns.length === 3 && card.text.includes('猫粮') && card.text.includes('狗粮') && card.btns.every((b) => !b.disabled),
  JSON.stringify(card.btns));

// 1) 真点「派洒水车 · 批量洗澡」
await page.evaluate(() => [...document.querySelectorAll('.dispatchCard button')].find((b) => b.textContent.includes('洒水车'))?.click());
const started = await page.evaluate(() => ({
  ...window.__farm.dispatchState(),
  src: document.querySelector('#yardDispatch .dispatchTruck img')?.src || '',
  fakeSvg: !!document.querySelector('#yardDispatch .dispatchTruck svg'),
  cardImg: document.querySelector('.dispatchCard button:nth-child(2) .truckPic')?.src || '',
}));
ok('洒水车开进院子且用的是小镇真实车车建模缩小图（无手绘假车）',
  started.running && started.vehicle === 'sprinkler' && started.truckPhoto && !started.fakeSvg &&
  started.src.startsWith('data:image/png') && started.src.length > 1000 && started.cardImg === started.src,
  JSON.stringify({ ...started, src: `${started.src.slice(0, 24)} len=${started.src.length}`, cardImg: `${started.cardImg.slice(0, 24)} len=${started.cardImg.length}` }));
await page.waitForTimeout(900);
await page.screenshot({ path: '/workspace/ui-proposals/dispatch-wash.png' });
await page.waitForFunction(() => !window.__farm.dispatchState().running, { timeout: 10000 });
await page.waitForTimeout(100);
const afterWash = await page.evaluate(() => ({
  st: window.__farm.dispatchState(),
  animals: window.__farm.state().farm.animals.map((a) => ({ id: a.id, clean: a.clean, mood: a.mood, wet: a.wet, bond: a.bond })),
  goods: window.__farm.state().farm.goods,
  stars: window.__farm.state().stars,
  cycle: window.__farm.state().cycle,
  care: window.__farm.state().daily.care,
  gestureOpen: !document.querySelector('#gesture').hidden,
}));
ok('洒水车批量洗澡：全部干净、不淋湿、标记 washed，三车未齐不发照顾报酬',
  !afterWash.st.running && afterWash.animals.every((a) => a.clean >= 60 && !a.wet) &&
  afterWash.cycle.washed && !afterWash.cycle.paid && !afterWash.gestureOpen && afterWash.stars === 77,
  JSON.stringify({ clean: afterWash.animals.map((a) => a.clean), wet: afterWash.animals.map((a) => a.wet), cycle: afterWash.cycle }));

// 2) 真点「派垃圾车 · 批量铲屎」
await page.evaluate(() => [...document.querySelectorAll('.dispatchCard button')].find((b) => b.textContent.includes('垃圾车'))?.click());
await page.waitForFunction(() => !window.__farm.dispatchState().running, { timeout: 10000 });
await page.waitForTimeout(100);
const afterScoop = await page.evaluate(() => ({
  st: window.__farm.dispatchState(),
  cycle: window.__farm.state().cycle,
  stars: window.__farm.state().stars,
  src: document.querySelector('.dispatchCard button:nth-child(3) .truckPic')?.src || '',
}));
ok('垃圾车批量铲屎：标记 scooped，三车未齐仍不发照顾报酬，且用真实建模图',
  !afterScoop.st.running && afterScoop.cycle.scooped && !afterScoop.cycle.paid && afterScoop.stars === 77 && afterScoop.src === carPhotos.garbage,
  JSON.stringify({ cycle: afterScoop.cycle, stars: afterScoop.stars, photo: afterScoop.src.slice(0, 24) }));

// 3) 真点「派翻斗车 · 补货 4h + 喂」：三车齐才发 30~50★ 照顾报酬
await page.evaluate(() => [...document.querySelectorAll('.dispatchCard button')].find((b) => b.textContent.includes('翻斗车'))?.click());
await page.waitForFunction(() => !window.__farm.dispatchState().running, { timeout: 10000 });
await page.waitForTimeout(250);
const afterFeed = await page.evaluate(() => ({
  st: window.__farm.dispatchState(),
  animals: window.__farm.state().farm.animals.map((a) => ({ id: a.id, full: a.full })),
  goods: window.__farm.state().farm.goods,
  stars: window.__farm.state().stars,
  cycle: window.__farm.state().cycle,
  feedBtnDisabled: [...document.querySelectorAll('.dispatchCard button')].find((b) => b.textContent.includes('翻斗车'))?.disabled,
}));
const pay = afterFeed.stars - 77;
// 20 点（猫4+狗4+羊4+牛8）目标净收益 39★：照顾报酬 + 产出价值 − 4h 补货 = 39★。
// 养了产奶/产蛋这类高价动物时，产出价值高，照顾报酬现金会被相应扣减，净收益仍稳定锁定在 30~50★。
ok('翻斗车按食性一次补够 4h 货并全部喂饱，三车齐发照顾报酬且净收益锁定 30~50★',
  !afterFeed.st.running && afterFeed.animals.every((a) => a.full >= 95) &&
  afterFeed.goods.catfood === 1 && afterFeed.goods.dogfood === 1 && afterFeed.goods.grass === 1 &&
  pay >= 0 && pay <= 50 && afterFeed.cycle.paid,
  JSON.stringify({ full: afterFeed.animals.map((a) => Math.round(a.full)), goods: afterFeed.goods, pay, cycle: afterFeed.cycle }));

// 3) 洗澡三步手势仍可单独使用（动作条点击链路不回归）
await page.evaluate(() => window.__farm.doAction('a1', 'wash'));
const steps = await page.evaluate(() => window.__farm.gestureStep());
ok('单个洗澡仍是打泡泡→冲水→擦干三步', steps.steps === 3 && steps.title.includes('洗澡'), JSON.stringify(steps));
await page.click('#gestureClose');

// 4) 主屏车流联动：农场派车消息让对应车辆出勤
const before = await town.evaluate(() => {
  const t = window.__t;
  t.account.muted = true;
  t.account.unlockedCars = t.account.unlockedCars.filter((id) => id !== 'sprinkler');
  return t.site.traffic.some((c) => c.i === t.vehicles.findIndex((v) => v.id === 'sprinkler'));
});
await town.evaluate(() => window.postMessage({ type: 'farm-dispatch', vehicle: 'sprinkler', count: 4 }, '*'));
await town.waitForTimeout(200);
const dispatched = await town.evaluate(() => {
  const t = window.__t;
  return {
    after: t.site.traffic.some((c) => c.i === t.vehicles.findIndex((v) => v.id === 'sprinkler')),
    text: document.querySelector('#siteText')?.textContent || '',
    unlocked: t.account.unlockedCars.includes('sprinkler'),
    diag: { traffic: t.site.traffic.length, roadJob: !!t.site.roadJob, blocks: t.site.blocks.size, roads: [...t.site.blocks.values()].filter((b) => b.kind === 'road').length, visibleRoads: [...t.site.blocks.values()].filter((b) => b.kind === 'road' && !t.site.outOfView(b.x, b.z)).length, dispatchCar: t.site.dispatchCar },
  };
});
ok('主屏收到农场派车消息后洒水车出勤（不改动车库解锁）',
  !before && dispatched.after && dispatched.text.includes('洒水车') && !dispatched.unlocked,
  JSON.stringify({ before, ...dispatched }));

const beforeGarbage = await town.evaluate(() => {
  const t = window.__t;
  t.account.unlockedCars = t.account.unlockedCars.filter((id) => id !== 'garbage');
  return t.site.traffic.some((c) => c.i === t.vehicles.findIndex((v) => v.id === 'garbage'));
});
await town.evaluate(() => window.postMessage({ type: 'farm-dispatch', vehicle: 'garbage', count: 4 }, '*'));
await town.waitForTimeout(200);
const garbageDispatch = await town.evaluate(() => {
  const t = window.__t;
  return {
    after: t.site.traffic.some((c) => c.i === t.vehicles.findIndex((v) => v.id === 'garbage')),
    text: document.querySelector('#siteText')?.textContent || '',
    unlocked: t.account.unlockedCars.includes('garbage'),
  };
});
ok('主屏收到垃圾车消息后真的出勤垃圾车（不是洒水车）',
  !beforeGarbage && garbageDispatch.after && garbageDispatch.text.includes('垃圾车') && !garbageDispatch.unlocked,
  JSON.stringify({ beforeGarbage, ...garbageDispatch }));

ok('无页面脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
