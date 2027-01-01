// 主屏车车小镇农场动物立牌专项回归：地块归属 / 9 种动物素材 / 体型比例 / 状态图 / 退出农场刷新
import { chromium } from 'playwright-core';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const ok = (name, pass, detail = '') => {
  console.log((pass ? 'PASS ' : 'FAIL ') + name, detail);
  if (!pass) process.exitCode = 1;
};
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required',
    ...(BASE.startsWith('file:') ? ['--allow-file-access-from-files'] : [])],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const errs = [];
const page = await ctx.newPage();
page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 200)));
page.on('console', (m) => m.type() === 'error' && errs.push('console ' + m.text().slice(0, 200)));

// 找一对相邻的农场空地，并给两块地分配 9 种动物（含猫两色与不同状态）
const setup = await (async () => {
  await page.goto(BASE + '#test', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__t?.account, { timeout: 12000 });
  return page.evaluate(() => {
    const a = window.__t.account;
    a.named = true;
    a.driverName = '恰恰';
    a.muted = true;
    const keys = Object.keys(a.townGrid).filter((k) => a.townGrid[k] === 'l');
    let pair = null;
    for (const k of keys) {
      const [gx, gz] = k.split(',').map(Number);
      const n = `${gx + 1},${gz}`;
      if (a.townGrid[n] === 'l') { pair = [k, n]; break; }
    }
    if (!pair) return null;
    const [k0, k1] = pair;
    const day = new Date().toLocaleDateString('sv-SE');
    a.townGrid[k0] = 'a';
    a.townGrid[k1] = 'a';
    const base = { full: 80, clean: 80, mood: 70, day, count: 0, wet: false };
    const mk = (id, kind, plot, slot, extra = {}) => ({ ...base, id, kind, plot, slot, ...extra });
    a.farm = {
      active: true, day, weather: 'sunny', careDays: 1,
      daily: { day, care: 0, harvest: 0, happy: 0, claimed: [] },
      goods: { litter: 10, catfood: 10, grass: 10 },
      layout: { props: {}, animals: {} },
      plots: [
        { key: k0, gx: Number(k0.split(',')[0]), gz: Number(k0.split(',')[1]), decor: ['roof'] },
        { key: k1, gx: Number(k1.split(',')[0]), gz: Number(k1.split(',')[1]), decor: [] },
      ],
      animals: [
        mk('s1', 'cat', k0, 0, { variant: 'orange', name: '橘猫' }),
        mk('s2', 'cat', k0, 0, { variant: 'gray', name: '灰白猫', mood: 10, clean: 10 }),
        mk('s3', 'sheep', k0, 1, { full: 10 }),
        mk('s4', 'cow', k0, 2, { mood: 90, bond: 50 }),
        mk('s5', 'guinea-pig', k1, 0),
        mk('s6', 'parrot', k1, 0),
        mk('s7', 'rabbit', k1, 1),
        mk('s8', 'turtle', k1, 1),
        mk('s9', 'dog', k1, 2),
        mk('s10', 'horse', k1, 2),
      ],
    };
    localStorage.setItem('qiaqia_adventure_v1', JSON.stringify(a));
    return { k0, k1 };
  });
})();
ok('测试农场准备完成（2 块地 + 9 种动物）', !!setup, JSON.stringify(setup));

await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
await page.evaluate(() => document.querySelector('#start')?.click());
await page.waitForTimeout(600);
if (await page.locator('#nameBox').isVisible().catch(() => false)) await page.click('#nameBox button[type="submit"]');
await page.waitForTimeout(500);

const readCards = () => page.evaluate(() => {
  const out = [];
  for (const b of window.__t.site.blocks.values()) {
    if (b.kind !== 'farm') continue;
    const cards = [];
    b.g.traverse((o) => {
      if (o.userData?.farmAnimal) cards.push({
        ...o.userData.farmAnimal,
        h: Number(o.scale.y.toFixed(3)),
        w: Number(o.scale.x.toFixed(3)),
        loaded: !!o.material?.map?.image?.width,
        src: o.material?.map?.image?.src || '',
      });
    });
    out.push({ key: b.key, cards });
  }
  return out;
});

const blocks = await readCards();
const all = blocks.flatMap((b) => b.cards);
const byKey = Object.fromEntries(blocks.map((b) => [b.key, b.cards]));
ok('主屏两块农场草地都出现动物立牌',
  byKey[setup.k0]?.length === 4 && byKey[setup.k1]?.length === 6,
  JSON.stringify(Object.fromEntries(blocks.map((b) => [b.key, b.cards.length]))));
ok('9 种动物全部渲染（含橘猫与灰白猫两种花色）',
  new Set(all.map((c) => c.kind)).size === 9 && all.some((c) => c.variant === 'orange') && all.some((c) => c.variant === 'gray'),
  all.map((c) => c.kind + (c.variant ? ':' + c.variant : '')).join('、'));
ok('动物图片纹理全部加载成功', all.length === 10 && all.every((c) => c.loaded),
  all.filter((c) => !c.loaded).map((c) => c.art).join(','));
ok('按真实照顾状态选图（难过 / 吃东西 / 开心）',
  all.find((c) => c.variant === 'gray')?.art.includes('cat-gray-sad.png') &&
  all.find((c) => c.kind === 'sheep')?.art.includes('sheep-eat.png') &&
  all.find((c) => c.kind === 'cow')?.art.includes('cow-happy.png'),
  all.filter((c) => c.art.includes('states/')).map((c) => c.art).join(' | '));
const hOf = (kind, variant) => (all.find((c) => c.kind === kind && (!variant || c.variant === variant))?.h) || 0;
ok('体型差异直观（牛/马 > 猫/狗 > 兔 > 荷兰猪/鹦鹉）',
  hOf('cow') > hOf('cat', 'orange') && hOf('horse') > hOf('dog') &&
  hOf('cat', 'orange') > hOf('rabbit') && hOf('rabbit') > hOf('guinea-pig') && hOf('guinea-pig') < hOf('cow'),
  JSON.stringify({ 牛: hOf('cow'), 马: hOf('horse'), 猫: hOf('cat', 'orange'), 狗: hOf('dog'), 兔: hOf('rabbit'), 荷兰猪: hOf('guinea-pig') }));
ok('宽幅素材按图片比例自适应（狗/马明显宽于高）',
  all.find((c) => c.kind === 'dog')?.w > all.find((c) => c.kind === 'dog')?.h,
  `dog w=${all.find((c) => c.kind === 'dog')?.w} h=${all.find((c) => c.kind === 'dog')?.h}`);

// 截图留档，方便核对实际观感
await page.screenshot({ path: path.join(ROOT, '..', 'ui-proposals', 'landed-site-animals.png') });

// 进入农场领养一只新动物再退出，主屏应立刻刷新
await page.evaluate(() => window.__t.openFarm());
await page.waitForFunction(() => document.querySelector('#farmFrame')?.contentWindow?.__farm?.state().farm.animals.length === 10, { timeout: 12000 });
await page.evaluate((k1) => {
  const a = JSON.parse(localStorage.getItem('qiaqia_adventure_v1'));
  a.farm.animals.push({ ...a.farm.animals[0], id: 's11', kind: 'horse', plot: k1, slot: 0, name: '新小马' });
  window.postMessage({ type: 'farm-exit', data: a.farm }, '*');
}, setup.k1);
await page.waitForFunction(() => {
  let n = 0;
  for (const b of window.__t.site.blocks.values()) if (b.kind === 'farm') b.g.traverse((o) => { if (o.userData?.farmAnimal) n++; });
  return n === 11;
}, { timeout: 8000 }).catch(() => {});
const after = await readCards();
ok('退出农场后主屏立牌同步刷新',
  after.flatMap((b) => b.cards).length === 11 && after.flatMap((b) => b.cards).some((c) => c.name === '新小马'),
  JSON.stringify(Object.fromEntries(after.map((b) => [b.key, b.cards.length]))));

// 9 种动物站立图 + 所有状态图 URL 可达
const urls = await page.evaluate(async () => {
  const m = await import('./farm/config.js');
  const list = new Set();
  for (const d of Object.values(m.FARM_ANIMALS)) {
    list.add(d.art);
    for (const v of d.variants || []) list.add(v.art);
    for (const s of Object.values(d.states || {})) list.add(s);
    for (const v of d.variants || []) for (const s of Object.values(v.states || {})) list.add(s);
  }
  const bad = [];
  for (const u of list) {
    const r = await fetch(u, { method: 'HEAD' });
    if (!r.ok) bad.push(`${u}:${r.status}`);
  }
  return { total: list.size, bad };
});
ok('全部动物素材可访问', urls.bad.length === 0, `${urls.total} 张，失败 ${urls.bad.join(',')}`);
ok('无页面脚本报错', errs.length === 0, errs.join(' | '));

await browser.close();
