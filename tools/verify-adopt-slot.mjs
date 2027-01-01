// 领养容量池与屏幕位回归：修「空 6/12 且有 77 星却领养不了灰白猫」，并兼容新的全农场容量池与转让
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
await page.evaluate((today) => {
  window.__farm.sync(77, {
    active: true, day: today, weather: 'sunny', careDays: 3,
    daily: { day: today, care: 0, harvest: 0, happy: 0, claimed: [] },
    goods: { litter: 5, catfood: 6, grass: 4 },
    layout: { v: 3, props: {}, animals: {}, zones: [] },
    facilities: { roof: 0, trough: 0, hay: 0, windmill: 0 },
    zones: [], cycle: { key: '', fed: false, washed: false, scooped: false, paid: false }, lastRestock: 0, lastOutput: 0,
    plots: [{ key: '-2,-1', decor: [] }, { key: '-1,-1', decor: [] }],
    animals: [
      { id: 'a1', kind: 'cat', variant: 'orange', plot: '-2,-1', slot: 0, gslot: 1, zone: 'z-cat', bornAt: Date.now(), name: '小橘', full: 80, clean: 80, mood: 80, wet: false, day: today, count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
      { id: 'a2', kind: 'rabbit', plot: '-2,-1', slot: 1, gslot: 2, zone: 'z-rabbit', bornAt: Date.now(), name: '小兔', full: 80, clean: 80, mood: 80, wet: false, day: today, count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
    ],
  });
}, today);
await page.waitForTimeout(150);

const cap = await page.evaluate(() => ({
  total: window.__farm.state().totalPoints,
  used: window.__farm.state().usedPoints,
  max: window.__farm.state().maxAnimals,
  canCat: window.__farm.canAdopt('cat'),
}));
ok('全农场统一容量池按点数计算，不按地块割裂', cap.total === 24 && cap.used === 6 && cap.canCat === true, JSON.stringify(cap));

const addLabel = await page.evaluate(() => document.querySelector('.yardAdd')?.textContent || '');
ok('院子入口显示 6/24 点与屏幕只数', addLabel.includes('6/24 点') && addLabel.includes(`2/${cap.max} 只`), addLabel);

await page.click('.yardAdd');
const adoptUI = await page.evaluate(() => {
  const opts = [...document.querySelectorAll('#panel .animalOpt')];
  const cat = opts.find((b) => b.textContent.includes('小猫'));
  cat?.click();
  const gray = [...document.querySelectorAll('#panel .variants button')].find((b) => b.textContent.includes('灰白猫'));
  return {
    head: document.querySelector('#panel h3')?.textContent || '',
    catDisabled: cat?.disabled,
    grayDisabled: gray?.disabled,
  };
});
ok('领养面板小猫/灰白猫均可用', adoptUI.head.includes('领养与转让') && adoptUI.catDisabled === false && adoptUI.grayDisabled === false, JSON.stringify(adoptUI));

await page.evaluate(async () => {
  [...document.querySelectorAll('#panel .variants button')].find((b) => b.textContent.includes('灰白猫'))?.click();
  const b = [...document.querySelectorAll('#panel button.green')].find((x) => x.textContent.includes('领养 小猫'));
  b?.click();
  await new Promise((r) => setTimeout(r, 50));
});
const after = await page.evaluate(() => ({
  stars: window.__farm.state().stars,
  used: window.__farm.state().usedPoints,
  animals: window.__farm.state().farm.animals.map((a) => ({ kind: a.kind, variant: a.variant })),
}));
ok('77 星可花 10 星领养灰白猫并占用 4 点',
  after.stars === 67 && after.used === 10 && after.animals.length === 3 &&
  after.animals[2].kind === 'cat' && after.animals[2].variant === 'gray',
  JSON.stringify(after));

const full = await page.evaluate(() => {
  const s = window.__farm.state();
  const f = {
    ...s.farm,
    animals: [
      ...s.farm.animals,
      { id: 'b1', kind: 'cow', variant: '', plot: '-1,-1', slot: 0, gslot: 3, zone: 'z-cow', bornAt: Date.now(), name: '大牛', full: 80, clean: 80, mood: 80, wet: false, day: s.farm.day, count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
      { id: 'b2', kind: 'cow', variant: '', plot: '-1,-1', slot: 0, gslot: 4, zone: 'z-cow', bornAt: Date.now(), name: '二牛', full: 80, clean: 80, mood: 80, wet: false, day: s.farm.day, count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
    ],
  };
  window.__farm.sync(50, f);
  return { used: window.__farm.state().usedPoints, total: window.__farm.state().totalPoints, canCat: window.__farm.canAdopt('cat'), canSwap: window.__farm.canAdopt('cat', 'b1') };
});
ok('点数满时新领养被拦住，但转让旧牛后可直接换养小猫',
  full.used === 26 && full.total === 24 && !full.canCat && full.canSwap, JSON.stringify(full));

ok('无页面脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
