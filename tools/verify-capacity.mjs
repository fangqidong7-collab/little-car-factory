// 阳光农场体型点数专项回归：1 猫=2 兔=4 荷兰猪/鹦鹉，统一容量池与 4h 补货 / 2h 产出 / 30~50★ 净收益
import { chromium } from 'playwright-core';
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };

await page.goto(BASE + 'farm/index.html');
await page.waitForFunction(() => !!window.__farm, { timeout: 8000 });

// 1) 配置层体型点数换算与经济模型
const cap = await page.evaluate(async () => {
  const m = await import('./config.js');
  const caps = Object.fromEntries(Object.entries(m.FARM_ANIMALS).map(([k, v]) => [k, v.cap]));
  const total = (n) => m.farmCapTotal(Array.from({ length: n }, (_, i) => ({ key: `${i},0` })));
  const used = (list) => m.farmCapUsedTotal(list);
  return {
    caps, perPlot: m.FARM_CAP_PER_PLOT, maxPlots: m.FARM_MAX_PLOTS,
    onePlot: total(1), fivePlots: total(5),
    catTwoRabbits: caps.cat === 2 * caps.rabbit,
    rabbitTwoGuinea: caps.rabbit === 2 * caps['guinea-pig'],
    rabbitTwoParrot: caps.rabbit === 2 * caps.parrot,
    dogCat: caps.dog === caps.cat, horseCow: caps.horse === caps.cow,
    twelveGuinea: used(Array.from({ length: 12 }, () => ({ kind: 'guinea-pig' }))),
    restock24: m.restockUnitsOf(24), output24: m.outputUnitsOf(24), pay24: m.carePayOf(24),
    net24: m.targetCareNetOf(24), net60: m.targetCareNetOf(60),
  };
});
ok('体型点数配置正确',
  cap.perPlot === 12 && cap.maxPlots === 5 && cap.onePlot === 12 && cap.fivePlots === 60 &&
  cap.caps['guinea-pig'] === 1 && cap.caps.parrot === 1 && cap.caps.rabbit === 2 && cap.caps.turtle === 2 &&
  cap.caps.cat === 4 && cap.caps.dog === 4 && cap.caps.sheep === 4 && cap.caps.cow === 8 && cap.caps.horse === 8,
  JSON.stringify(cap.caps));
ok('1 猫 = 2 兔 = 4 荷兰猪 = 4 鹦鹉，1 狗 = 1 猫，1 马 = 1 牛',
  cap.catTwoRabbits && cap.rabbitTwoGuinea && cap.rabbitTwoParrot && cap.dogCat && cap.horseCow);
ok('12 点可塞 12 只荷兰猪，一次补 4h 货、每 2h 产出、单次净收益 30~50★',
  cap.twelveGuinea === 12 && cap.restock24 === 5 && cap.output24 === 12 && cap.pay24 === 40 &&
  cap.net24 >= 30 && cap.net24 <= 50 && cap.net60 >= 30 && cap.net60 <= 50,
  JSON.stringify({ restock24: cap.restock24, output24: cap.output24, pay24: cap.pay24, net24: cap.net24, net60: cap.net60 }));

// 2) 页面领养端到端：统一容量池 + 新文案
const today = await page.evaluate(() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});
await page.evaluate((today) => {
  window.__farm.sync(500, {
    active: true, day: today, weather: 'sunny', careDays: 1,
    daily: { day: today, care: 0, harvest: 0, happy: 0, claimed: [] },
    goods: { litter: 10, catfood: 10, grass: 10 },
    layout: { v: 3, props: {}, animals: {}, zones: [] },
    facilities: { roof: 0, trough: 0, hay: 0, windmill: 0 },
    zones: [], cycle: { key: '', fed: false, washed: false, scooped: false, paid: false }, lastRestock: 0, lastOutput: 0,
    plots: [{ key: '0,0', decor: [] }],
    animals: [],
  });
}, today);
await page.waitForTimeout(150);
const addText = await page.textContent('#yardAnimals .yardAdd');
ok('领养入口显示全农场容量池 0/12 点', addText.includes('0/12 点'), addText);

await page.click('#yardAnimals .yardAdd');
const opts = await page.evaluate(() => ({
  count: document.querySelectorAll('#panel .animalOpt').length,
  labels: [...document.querySelectorAll('#panel .animalOpt small')].map((n) => n.textContent),
}));
ok('领养面板列出 9 种动物及按体型点数/2h 产出的文案',
  opts.count === 9 && opts.labels.some((x) => x.includes('占 1 点')) && opts.labels.some((x) => x.includes('占 8 点')) &&
  opts.labels.every((x) => x.includes('每 2 小时产出')),
  JSON.stringify(opts.labels.slice(0, 3)));

const adoptOne = async (name) => {
  if (await page.locator('#yardAnimals .yardAdd').count()) await page.click('#yardAnimals .yardAdd');
  await page.evaluate((n) => {
    const opt = [...document.querySelectorAll('#panel .animalOpt')].find((x) => x.textContent.includes(n));
    opt?.click();
  }, name);
  await page.waitForTimeout(40);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('#panel button.green')].find((x) => x.textContent.includes('领养 荷兰猪'));
    b?.click();
  });
  await page.waitForTimeout(60);
};

await adoptOne('荷兰猪');
const st1 = await page.evaluate(() => window.__farm.state());
ok('领养荷兰猪扣 5★ 且渲染', st1.stars === 495 && st1.farm.animals.length === 1 && st1.farm.animals[0].kind === 'guinea-pig',
  JSON.stringify({ stars: st1.stars, kinds: st1.farm.animals.map((a) => a.kind) }));
const gpImg = await page.getAttribute('#yardAnimals .yardAnimal img', 'src');
ok('荷兰猪使用新状态/站立素材', gpImg.includes('guinea-pig'), gpImg);

for (let i = 0; i < 11; i++) await adoptOne('荷兰猪');
const full = await page.evaluate(() => ({
  used: window.__farm.state().usedPoints,
  total: window.__farm.state().totalPoints,
  animals: window.__farm.state().farm.animals.length,
  stars: window.__farm.state().stars,
  canMore: window.__farm.canAdopt('guinea-pig'),
}));
ok('一块地 12 点塞满 12 只荷兰猪后不可再领养',
  full.used === 12 && full.total === 12 && full.animals === 12 && full.stars === 500 - 12 * 5 && !full.canMore,
  JSON.stringify(full));

// 3) 新动物全部 5 态素材可访问（站立 + 4 态）
const names = ['guinea-pig', 'parrot', 'rabbit', 'turtle', 'dog', 'horse'];
const states = ['eat', 'sleep', 'happy', 'sad'];
const urls = [...names.map((n) => `farm/art/${n}.png`), ...names.flatMap((n) => states.map((s) => `farm/art/states/${n}-${s}.png`))];
const bad = [];
for (const u of urls) {
  const r = await fetch(BASE + u);
  if (!r.ok) bad.push(`${u}:${r.status}`);
}
ok('30 张新动物素材全部可访问', bad.length === 0, bad.join(' | '));
ok('无页面脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
