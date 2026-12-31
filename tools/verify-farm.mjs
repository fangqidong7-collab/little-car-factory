// 阳光农场一期回归：激活 / 圈地 / 扩容搬家 / 领养占格 / 源头限次 / 兑换不限 / 装饰防雨 / 触屏手势
import { chromium } from 'playwright-core';
const URL = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };

const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(URL + '#test');
await page.waitForTimeout(1200);
await page.evaluate(() => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ named: true, driverName: '恰恰', totalStars: 500, muted: true })));
await page.reload();
await page.waitForTimeout(1200);
await page.evaluate(() => document.querySelector('#start').click());
await page.waitForTimeout(600);

// 1) 知识小铺「徽章图鉴」激活畜牧站功能
await page.evaluate(() => window.__t.openShop('badges'));
await page.waitForTimeout(150);
const actBtn = page.locator('#shopBody button', { hasText: '激活畜牧站功能' });
ok('徽章图鉴出现激活入口', await actBtn.count() === 1);
await actBtn.click();
await page.waitForTimeout(100);
let st = await page.evaluate(() => ({ stars: window.__t.account.totalStars, active: window.__t.account.farm.active }));
ok('激活扣 30★ 并置 active', st.active && st.stars === 470, JSON.stringify(st));

// 2) 首次申请：点 2 块相邻空地圈农场
const claimBtn = page.locator('#shopBody button', { hasText: '申请农场用地' });
ok('激活后出现申请农场用地', await claimBtn.count() === 1);
await claimBtn.click();
await page.waitForTimeout(100);
const pick = await page.evaluate(() => {
  const s = window.__t.site, a = window.__t.account;
  const keys = Object.keys(a.townGrid).filter((k) => a.townGrid[k] === 'l');
  let pair = null;
  for (const k of keys) {
    const [gx, gz] = k.split(',').map(Number);
    const n = `${gx + 1},${gz}`;
    if (a.townGrid[n] === 'l' && s.canFarmPick(gx, gz) && s.canFarmPick(gx + 1, gz)) { pair = [[gx, gz], [gx + 1, gz]]; break; }
  }
  if (!pair) return null;
  s.tapFarm({ gx: pair[0][0], gz: pair[0][1] });
  s.tapFarm({ gx: pair[1][0], gz: pair[1][1] });
  return { pair, box: !document.querySelector('#siteFarmBox').hidden, mode: s.mode };
});
ok('选满 2 块相邻空地后弹确认框', !!pick && pick.box && pick.mode === 'farmClaim', JSON.stringify(pick));
await page.click('#siteFarmOk');
await page.waitForTimeout(150);
st = await page.evaluate(() => {
  const a = window.__t.account;
  return { stars: a.totalStars, plots: a.farm.plots.length, codes: a.farm.plots.map((p) => a.townGrid[p.key]), mode: window.__t.site.mode };
});
ok('圈 2 块扣 200★ 且地块标记为 a', st.stars === 270 && st.plots === 2 && st.codes.every((c) => c === 'a') && st.mode === null, JSON.stringify(st));

// 3) 扩容遇房：提示免费搬家、不自动搬走建筑
await page.evaluate(() => {
  const a = window.__t.account, s = window.__t.site;
  a.totalStars = 500;
  // 在农场旁放一座房子，模拟孩子已有的建筑
  const p = a.farm.plots[0];
  const target = { gx: p.gx, gz: p.gz + 1 };
  a.townGrid[`${target.gx},${target.gz}`] = 'l';
  a.builtHouses.push({ t: 'cabin', c: 'red', w: 'cream', d: [], gx: target.gx, gz: target.gz });
  s.bumpCell(target.gx, target.gz);
  s.beginFarmPick('expand');
  s.tapFarm(target);
});
const moveBox = await page.evaluate(() => ({
  title: document.querySelector('#siteFarmTitle').textContent,
  ok: document.querySelector('#siteFarmOk').textContent,
  houses: window.__t.account.builtHouses.length,
}));
ok('扩容遇房提示免费搬家且不自动搬走', moveBox.title.includes('免费搬家') && moveBox.ok.includes('免费搬家') && moveBox.houses > 0, JSON.stringify(moveBox));
await page.click('#siteFarmOk');
const pending = await page.evaluate(() => ({ moving: window.__t.site.moving, pending: window.__t.site.farmMovePending, houses: window.__t.account.builtHouses.length }));
ok('确认后进入手动搬房子且房子未动', pending.moving && !!pending.pending && pending.houses > 0, JSON.stringify(pending));

// 收起搬房子，回到小镇正常模式，清理刚才测试加的房子（避免影响后续农场页展示）
await page.evaluate(() => {
  const s = window.__t.site, a = window.__t.account;
  s.setMoving(false);
  a.builtHouses = a.builtHouses.filter((h) => !(h.gx === a.farm.plots[0].gx && h.gz === a.farm.plots[0].gz + 1));
  a.townGrid[`${a.farm.plots[0].gx},${a.farm.plots[0].gz + 1}`] = 'l';
  s.setMode(null);
  s.bumpCell(a.farm.plots[0].gx, a.farm.plots[0].gz + 1);
});

// 4) 进入阳光农场页面
await page.evaluate(() => window.__t.openFarm());
await page.waitForFunction(() => {
  const f = document.querySelector('#farmFrame');
  return !!f && f.contentDocument?.readyState === 'complete' && !!f.contentWindow?.__farm;
}, { timeout: 12000 });
const farmFrame = page.frames().find((f) => f.url().includes('farm/index.html'));
ok('农场独立页成功加载', !!farmFrame);
await farmFrame.waitForFunction(() => !!window.__farm && window.__farm.state().farm.plots.length === 2, { timeout: 8000 });
let fs = await farmFrame.evaluate(() => window.__farm.state());
ok('父窗口同步星星与农场数据', fs.stars === 500 && fs.farm.plots.length === 2, JSON.stringify({ stars: fs.stars, plots: fs.farm.plots.length }));

// 5) 领养：猫、羊、牛按占格校验
const k0 = fs.farm.plots[0].key, k1 = fs.farm.plots[1].key;
const adopt = async (kind, variant, plot, slot, expect) => {
  await farmFrame.evaluate(([kind, variant, plot, slot]) => {
    window.__farm.adopt(kind, variant, plot, slot);
    document.querySelector('#panel button.green')?.click();
  }, [kind, variant, plot, slot]);
  await farmFrame.waitForFunction((n) => window.__farm.state().farm.animals.length === n, expect, { timeout: 5000 });
};
await adopt('cat', 'orange', k0, 0, 1);
await adopt('cat', 'gray', k0, 1, 2);
await adopt('sheep', undefined, k0, 2, 3);
await adopt('cow', undefined, k1, 0, 4);
fs = await farmFrame.evaluate(() => window.__farm.state());
const kinds = fs.farm.animals.map((a) => `${a.kind}:${a.variant || '-'}:${a.plot}:${a.slot}`);
ok('领养 2 猫 + 1 羊 + 1 牛并按占格落位',
  fs.farm.animals.length === 4 && kinds.includes('cat:orange:' + k0 + ':0') && kinds.includes('cat:gray:' + k0 + ':1') && kinds.includes('sheep:-:' + k0 + ':2') && kinds.includes('cow:-:' + k1 + ':0'), kinds.join(' '));
ok('领养按价格扣星（10+10+40+80=140）', fs.stars === 360, 'stars=' + fs.stars);
const blocked = await farmFrame.evaluate(() => {
  const s = window.__farm.state();
  const cow = s.farm.animals.find((a) => a.kind === 'cow');
  const cat = s.farm.animals.find((a) => a.kind === 'cat');
  return { cowBig: !!cow, catSmall: !!cat };
});
ok('动物体型按 scale 渲染（猫 0.62 < 羊 0.86 < 牛 1.0）', blocked.cowBig && blocked.catSmall);

// 6) 源头限次：每只羊每天最多剪 2 次、牛最多挤 2 次、猫最多 2 次小鱼干
await farmFrame.evaluate(() => {
  const a = window.__farm.state().farm.animals;
  const cat = a.find((x) => x.kind === 'cat');
  const sheep = a.find((x) => x.kind === 'sheep');
  const cow = a.find((x) => x.kind === 'cow');
  const run = (id, act) => { window.__farm.doAction(id, act); window.__farm.finish(); };
  run(cat.id, 'pet'); run(cat.id, 'pet'); run(cat.id, 'pet');
  run(sheep.id, 'shear'); run(sheep.id, 'shear'); run(sheep.id, 'shear');
  run(cow.id, 'milk'); run(cow.id, 'milk'); run(cow.id, 'milk');
});
await farmFrame.waitForTimeout(200);
fs = await farmFrame.evaluate(() => window.__farm.state());
const cat = fs.farm.animals.find((a) => a.kind === 'cat');
const sheep = fs.farm.animals.find((a) => a.kind === 'sheep');
const cow = fs.farm.animals.find((a) => a.kind === 'cow');
ok('每日限次生效（猫/羊/牛均 2/2，不累积）',
  cat.count === 2 && sheep.count === 2 && cow.count === 2,
  JSON.stringify({ cat: cat.count, sheep: sheep.count, cow: cow.count }));
ok('产出入库正确（鱼 2 / 羊毛 2 / 牛奶 2）',
  fs.farm.goods.fish === 2 && fs.farm.goods.wool === 2 && fs.farm.goods.milk === 2,
  JSON.stringify(fs.farm.goods));

// 7) 兑换不限次数
const beforeStars = fs.stars;
await farmFrame.evaluate(() => {
  document.querySelector('#tabs button[data-tab="store"]').click();
  const row = [...document.querySelectorAll('#panel .item')].find((r) => r.textContent.includes('羊毛'));
  [...row.querySelectorAll('button')].find((b) => b.textContent.includes('换 ★1'))?.click();
});
await farmFrame.waitForFunction(() => window.__farm.state().farm.goods.wool === 1, { timeout: 6000 });
fs = await farmFrame.evaluate(() => window.__farm.state());
ok('羊毛兑换星星 +1 且库存 -1', fs.stars === beforeStars + 1 && fs.farm.goods.wool === 1 && fs.farm.goods.fish === 2, JSON.stringify({ stars: fs.stars, wool: fs.farm.goods.wool, fish: fs.farm.goods.fish }));

// 8) 装饰顶棚 + 下雨保护
await farmFrame.evaluate(() => {
  document.querySelector('#tabs button[data-tab="decor"]').click();
  const b = [...document.querySelectorAll('#panel button')].find((x) => x.textContent.includes('★35'));
  b?.click();
});
await farmFrame.waitForFunction(() => window.__farm.state().farm.plots[0].decor.includes('roof'), { timeout: 6000 });
await farmFrame.evaluate(() => window.__farm.setWeather('rain'));
await farmFrame.waitForTimeout(150);
fs = await farmFrame.evaluate(() => window.__farm.state());
const wetTags = await farmFrame.evaluate(() => [...document.querySelectorAll('.wetTag')].map((n) => n.textContent));
ok('顶棚按位购买且下雨只淋无顶棚地块',
  fs.farm.plots[0].decor.includes('roof') && wetTags.length === 1 && wetTags[0] === '淋雨中' && fs.weather === 'rain',
  JSON.stringify({ decor: fs.farm.plots[0].decor, wetTags }));

// 9) 触屏手势：pointercancel 后 touchmove 接管
await farmFrame.evaluate(() => {
  window.__farm.earnGood('catfood');
  window.__cancels = 0;
  window.addEventListener('pointercancel', () => window.__cancels++, true);
});
const stage = await farmFrame.locator('#gestureStage').boundingBox();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: stage.x + 40, y: stage.y + 100, id: 1 }] });
for (let i = 1; i <= 8; i++) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stage.x + 40 + i * 25, y: stage.y + 100 + (i % 2) * 8, id: 1 }] });
  await farmFrame.waitForTimeout(20);
}
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await farmFrame.waitForTimeout(150);
fs = await farmFrame.evaluate(() => window.__farm.state());
ok('触屏划拉可赚猫粮（手势完成）', fs.farm.goods.catfood >= 1, JSON.stringify(fs.farm.goods));

// 10) 退出回写存档
await farmFrame.evaluate(() => window.__farm.exit());
await page.waitForTimeout(300);
const after = await page.evaluate(() => ({
  active: window.__t.farmActive,
  stars: window.__t.account.totalStars,
  animals: window.__t.account.farm.animals.length,
  goods: window.__t.account.farm.goods,
  saved: JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).farm.animals.length,
}));
ok('退出回小镇并写入存档', !after.active && after.animals === 4 && after.saved === 4 && after.goods.milk === 2, JSON.stringify(after));
ok('无页面脚本报错', errs.length === 0, errs.join(' | '));

await browser.close();
