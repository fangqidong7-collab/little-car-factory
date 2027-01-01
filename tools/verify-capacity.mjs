// 阳光农场体型容量专项回归：1 猫=2 兔=4 荷兰猪/鹦鹉，1 兔=2 荷兰猪=2 鹦鹉，狗=猫，马=牛
import { chromium } from 'playwright-core';
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };

await page.goto(BASE + 'farm/index.html');
await page.waitForFunction(() => !!window.__farm, { timeout: 8000 });

// 1) 配置层换算校验
const cap = await page.evaluate(async () => {
  const m = await import('./config.js');
  const K = '0,0';
  const mk = (kind, slot) => ({ kind, plot: K, slot });
  const fits = (kind, list, slot = 0) => m.farmCanPlace(kind, K, slot, list);
  const used = (list) => m.farmCapUsed(K, list);
  return {
    caps: Object.fromEntries(Object.entries(m.FARM_ANIMALS).map(([k, v]) => [k, v.cap])),
    perUnit: m.FARM_CAP_PER_UNIT,
    units: m.FARM_UNITS_PER_PLOT,
    names: Object.fromEntries(Object.entries(m.FARM_ANIMALS).map(([k, v]) => [k, v.name])),
    catBlocksRabbit: !fits('rabbit', [mk('cat', 0)], 0),
    twoRabbitsFillUnit: used([mk('rabbit', 0), mk('rabbit', 0)])[0] === 4,
    twoRabbitsBlockCat: !fits('cat', [mk('rabbit', 0), mk('rabbit', 0)], 0),
    twoGuineaHalfUnit: used([mk('guinea-pig', 0), mk('guinea-pig', 0)])[0] === 2,
    twoParrotHalfUnit: used([mk('parrot', 0), mk('parrot', 0)])[0] === 2,
    rabbitPlusTwoGuineaFull: used([mk('rabbit', 0), mk('guinea-pig', 0), mk('guinea-pig', 0)])[0] === 4,
    rabbitPlusTwoParrotFull: used([mk('rabbit', 0), mk('parrot', 0), mk('parrot', 0)])[0] === 4,
    threeCatsFull: used([mk('cat', 0), mk('cat', 1), mk('cat', 2)]).every((v) => v === 4),
    fourCatsFit: fits('cat', [mk('cat', 0), mk('cat', 1), mk('cat', 2), mk('cat', 0)], 0),
    twelveGuineaFull: used(Array.from({ length: 12 }, (_, i) => mk('guinea-pig', Math.floor(i / 4)))),
    cowBlocksHorse: !fits('horse', [mk('cow', 0)], 0),
    horseBlocksCow: !fits('cow', [mk('horse', 0)], 0),
  };
});
ok('体型容量点配置正确',
  cap.perUnit === 4 && cap.caps['guinea-pig'] === 1 && cap.caps.parrot === 1 &&
  cap.caps.rabbit === 2 && cap.caps.turtle === 2 && cap.caps.cat === 4 &&
  cap.caps.dog === 4 && cap.caps.sheep === 4 && cap.caps.cow === 8 && cap.caps.horse === 8,
  JSON.stringify(cap.caps));
ok('1 猫 = 2 兔（双向等价）', cap.catBlocksRabbit && cap.twoRabbitsFillUnit && cap.twoRabbitsBlockCat);
ok('1 兔 = 2 荷兰猪 = 2 鹦鹉', cap.twoGuineaHalfUnit && cap.twoParrotHalfUnit && cap.rabbitPlusTwoGuineaFull && cap.rabbitPlusTwoParrotFull);
ok('1 狗 = 1 猫，1 马 = 1 牛', cap.caps.dog === cap.caps.cat && cap.cowBlocksHorse && cap.horseBlocksCow);
ok('一块地 12 点可塞 12 只荷兰猪', cap.twelveGuineaFull.every((v) => v === 4), JSON.stringify(cap.twelveGuineaFull));

// 2) 页面领养端到端：点入口 -> 选荷兰猪 -> 领养 -> 扣星与渲染
const today = await page.evaluate(() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});
await page.evaluate((today) => {
  window.__farm.sync(500, {
    active: true, day: today, weather: 'sunny', careDays: 1,
    daily: { day: today, care: 0, harvest: 0, happy: 0, claimed: [] },
    goods: { litter: 10, catfood: 10, grass: 10, fish: 0, wool: 0, milk: 0, carrot: 0, egg: 0, apple: 0 },
    layout: { props: {}, animals: {} },
    plots: [{ key: '0,0', decor: [] }],
    animals: [],
  });
}, today);
await page.waitForTimeout(150);
const addText = await page.textContent('#yardAnimals .yardAdd');
ok('领养入口显示剩余容量', addText.includes('12/12'), addText);

await page.click('#yardAnimals .yardAdd');
const opts = await page.evaluate(() => ({
  count: document.querySelectorAll('#panel .animalOpt').length,
  labels: [...document.querySelectorAll('#panel .animalOpt small')].map((n) => n.textContent),
}));
ok('领养面板列出 9 种动物及容量文案',
  opts.count === 9 && opts.labels.some((x) => x.includes('1/4 格')) && opts.labels.some((x) => x.includes('半格')) && opts.labels.some((x) => x.includes('2 格')),
  JSON.stringify(opts));

const adoptOne = async (name) => {
  if (await page.locator('#yardAnimals .yardAdd').count()) await page.click('#yardAnimals .yardAdd');
  await page.evaluate((n) => {
    const opt = [...document.querySelectorAll('#panel .animalOpt')].find((x) => x.textContent.includes(n));
    opt?.click();
  }, name);
  await page.waitForTimeout(50);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('#panel button.green')].find((x) => x.textContent.includes('颗星领养'));
    b?.click();
  });
  await page.waitForTimeout(80);
};

await adoptOne('荷兰猪');
const st1 = await page.evaluate(() => window.__farm.state());
ok('领养荷兰猪扣 5★ 且渲染', st1.stars === 495 && st1.farm.animals.length === 1 && st1.farm.animals[0].kind === 'guinea-pig',
  JSON.stringify({ stars: st1.stars, kinds: st1.farm.animals.map((a) => a.kind) }));
const gpImg = await page.getAttribute('#yardAnimals .yardAnimal img', 'src');
ok('荷兰猪使用新状态/站立素材', gpImg.includes('guinea-pig'), gpImg);

// 再领 11 只荷兰猪，把整块地 12 点塞满；第 13 只应被阻止
for (let i = 0; i < 11; i++) await adoptOne('荷兰猪');
const full = await page.evaluate(() => ({
  animals: window.__farm.state().farm.animals.length,
  stars: window.__farm.state().stars,
  add: document.querySelectorAll('#yardAnimals .yardAdd').length,
}));
ok('一块地塞满 12 只荷兰猪后 closing 入口消失',
  full.animals === 12 && full.stars === 500 - 12 * 5 && full.add === 0,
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
