// 农场状态与批量收取回归：打盹/吃饭可见、状态计时器不卡死、一键收取全部产物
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
const mk = (id, kind, extra = {}) => ({
  id, kind, variant: '', plot: '-2,-1', slot: 0, gslot: 1, zone: `z-${kind}`, bornAt: Date.now(),
  name: id, full: 80, clean: 80, mood: 80, wet: false,
  day: new Date().toLocaleDateString('sv-SE'), count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now(), ...extra,
});
await page.evaluate(({ today, mkSrc }) => {
  const f = new Function('return ' + mkSrc)();
  window.__farm.sync(77, {
    active: true, day: today, weather: 'sunny', careDays: 3,
    daily: { day: today, care: 0, harvest: 0, happy: 0, claimed: [] },
    goods: { litter: 5, catfood: 4, grass: 4 },
    layout: { v: 3, props: {}, animals: {}, zones: [] },
    facilities: { roof: 0, trough: 0, hay: 0, windmill: 0 },
    zones: [], cycle: { key: '', fed: false, washed: false, scooped: false, paid: false }, lastRestock: 0, lastOutput: 0,
    plots: [{ key: '-2,-1', decor: [] }],
    animals: [
      f('t1', 'turtle', { mood: 20, clean: 80, full: 80 }),
      f('c1', 'cat', { count: 0, variant: 'orange' }),
      f('s1', 'sheep', { count: 1 }),
      f('m1', 'cow', { count: 0 }),
      f('p1', 'parrot', { count: 2 }),
    ],
  });
}, { today, mkSrc: mk.toString() });
await page.waitForTimeout(150);

// 1) 心情低时自主打盹，且到期后计时器清零恢复正常
await page.evaluate(() => window.__farm.stepAnimals());
const slept = await page.evaluate(() => window.__farm.yardState().animals.find((a) => a.id === 't1')?.state);
ok('心情低时小动物会自己打盹', slept === 'sleep', `state=${slept}`);
await page.evaluate(() => {
  const s = window.__farm.state();
  const a = s.farm.animals.find((x) => x.id === 't1');
  a.mood = 85;
  a.clean = 20; // 打盹到期后应立刻切到「难过」，若计时器未清零会一直卡在睡觉
  window.__farm.sync(s.stars, s.farm);
});
await page.waitForTimeout(5300);
await page.evaluate(() => window.__farm.stepAnimals());
const woke = await page.evaluate(() => window.__farm.yardState().animals.find((a) => a.id === 't1')?.state);
ok('打盹结束后计时器清零，状态能切换', woke === 'sad', `state=${woke}`);

// 2) 喂食显示「吃」，洗澡显示「开心」，乌龟不会在洗澡时吃饭
await page.evaluate(() => window.__farm.applyAction('t1', 'wash'));
const afterWash = await page.evaluate(() => ({
  state: window.__farm.yardState().animals.find((a) => a.id === 't1')?.state,
  clean: window.__farm.state().farm.animals.find((a) => a.id === 't1').clean,
}));
ok('洗澡后显示开心状态且不是吃饭', afterWash.state === 'happy' && afterWash.clean >= 60, JSON.stringify(afterWash));
await page.evaluate(() => window.__farm.applyAction('t1', 'feed_grass'));
const afterFeed = await page.evaluate(() => ({
  state: window.__farm.yardState().animals.find((a) => a.id === 't1')?.state,
  full: window.__farm.state().farm.animals.find((a) => a.id === 't1').full,
}));
ok('喂食后立刻显示吃东西状态', afterFeed.state === 'eat' && afterFeed.full >= 90, JSON.stringify(afterFeed));

// 3) 批量收取：按有效体型点数 2 小时结算一次，一次收走全部产物且不发照顾报酬
const before = await page.evaluate(() => ({
  collectable: window.__farm.collectable(),
  goods: window.__farm.state().farm.goods,
  stars: window.__farm.state().stars,
  text: [...document.querySelectorAll('#panel button')].find((b) => b.textContent.includes('一键收取全部'))?.textContent || '',
}));
// 每只动物按 ceil(体型点数/4) 产出，2 点/4 点/8 点/1 点分别为 1/1/2/1 份
const expectOut = 1 + 1 + 1 + 2 + 1;
ok(`面板提示 2 小时可收 ${expectOut} 份产物`,
  before.collectable.reduce((s, x) => s + x.n, 0) === expectOut && before.text.includes(`${expectOut} 份`),
  JSON.stringify({ list: before.collectable, btn: before.text }));
await page.evaluate(() => [...document.querySelectorAll('#panel button')].find((b) => b.textContent.includes('一键收取全部'))?.click());
await page.waitForTimeout(150);
const after = await page.evaluate(() => ({
  goods: window.__farm.state().farm.goods,
  stars: window.__farm.state().stars,
  lastOutput: window.__farm.state().farm.lastOutput,
  btnDisabled: [...document.querySelectorAll('#panel button')].find((b) => b.textContent.includes('暂无可收产出'))?.disabled,
  quickDisabled: document.querySelector('#collectAllBtn')?.disabled,
  truck: !!document.querySelector('#yardDispatch .dispatchTruck'),
  toast: document.querySelector('#toast')?.textContent || '',
}));
ok('一键收取把鱼干/羊毛/牛奶等产物一次收进仓库',
  after.goods.fish === 1 && after.goods.wool === 1 && after.goods.milk === 2,
  JSON.stringify(after.goods));
ok('只收产物不发照顾报酬',
  after.stars === before.stars && after.lastOutput > 0 && after.toast.includes('未发照顾报酬'),
  JSON.stringify({ stars: [before.stars, after.stars], lastOutput: after.lastOutput }));
ok('收完后按钮禁用且小镇收货车出勤',
  after.btnDisabled && after.quickDisabled && after.truck && after.toast.includes('收好啦'),
  JSON.stringify({ btnDisabled: after.btnDisabled, quickDisabled: after.quickDisabled, truck: after.truck, toast: after.toast }));

// 4) 收起侧栏时快捷派车/收产物按钮仍可见
await page.evaluate(() => window.__farm.toggleSide(true));
const quick = await page.evaluate(() => ({
  hidden: getComputedStyle(document.querySelector('#side')).display === 'none',
  wash: !!document.querySelector('#dispatchWashBtn'),
  feed: !!document.querySelector('#dispatchFeedBtn'),
  scoop: !!document.querySelector('#dispatchScoopBtn'),
  collect: !!document.querySelector('#collectAllBtn'),
}));
ok('收起照顾栏后仍有洒水车/翻斗车/垃圾车/收产物快捷按钮', quick.hidden && quick.wash && quick.feed && quick.scoop && quick.collect, JSON.stringify(quick));

ok('无页面脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
