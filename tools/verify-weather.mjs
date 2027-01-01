// 小镇天气二期回归：晴雨切换 / 3D 雨丝 / 农场同步 / 顶棚防雨 / 雨停恢复 / 双向一致
import { chromium } from 'playwright-core';
const URL = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };
const near = (v, t, e = 0.2) => Math.abs(Number(v) - t) <= e;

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

// 准备一块有顶棚、一块没顶棚的农场（复用真实地块网格，不破坏原有建筑）
const setup = await page.evaluate(() => {
  const a = window.__t.account;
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
  a.farm = {
    active: true, day, weather: 'sunny',
    layout: { v: 3, props: { roof: { x: 20, y: 38 } }, animals: {}, zones: [
      { id: 'z-cat', kind: 'cat', x: 10, y: 44, w: 34, h: 34 },
      { id: 'z-cow', kind: 'cow', x: 50, y: 44, w: 34, h: 34 },
    ] },
    facilities: { roof: 1, trough: 0, hay: 0, windmill: 0 }, zones: [], cycle: { key: '', fed: false, washed: false, scooped: false, paid: false },
    plots: [
      { key: k0, gx: Number(k0.split(',')[0]), gz: Number(k0.split(',')[1]), decor: [] },
      { key: k1, gx: Number(k1.split(',')[0]), gz: Number(k1.split(',')[1]), decor: [] },
    ],
    animals: [
      { id: 'w1', kind: 'cat', variant: 'orange', plot: k0, slot: 0, gslot: 0, zone: 'z-cat', name: '小猫', full: 80, clean: 80, mood: 80, day, count: 0, wet: false, bornAt: Date.now() },
      { id: 'w2', kind: 'cow', plot: k1, slot: 0, gslot: 4, zone: 'z-cow', name: '小牛', full: 80, clean: 80, mood: 80, day, count: 0, wet: false, bornAt: Date.now() },
    ],
    goods: {},
  };
  localStorage.setItem('qiaqia_adventure_v1', JSON.stringify(a));
  return { k0, k1 };
});
ok('测试农场准备完成（唯一顶棚 Lv.1 覆盖 8 点）', !!setup, JSON.stringify(setup));

await page.reload();
await page.waitForTimeout(1200);
await page.evaluate(() => document.querySelector('#start').click());
await page.waitForTimeout(600);

const sceneState = () => page.evaluate(() => {
  const s = window.__t.site;
  const rain = s.map.children.find((c) => c.type === 'LineSegments');
  return {
    weather: window.__t.weather,
    btn: document.querySelector('#siteWeather').textContent,
    rainVisible: !!rain?.visible,
    bg: '#' + s.map.background.getHexString(),
    saved: JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).weather,
  };
});

let s = await sceneState();
ok('初始为晴天、按钮晴天、无雨丝', s.weather === 'sunny' && s.btn === '晴天' && !s.rainVisible && s.bg === '#f3ead6', JSON.stringify(s));

// 1) 点小镇天气按钮切雨
await page.click('#siteWeather');
await page.waitForTimeout(200);
s = await sceneState();
ok('点按钮切到下雨：存档 + 按钮 + 3D 雨丝 + 灰蓝背景同步',
  s.weather === 'rain' && s.saved === 'rain' && s.btn === '下雨' && s.rainVisible && s.bg === '#9fb2c0', JSON.stringify(s));

// 2) 进入农场，天气自动同步；只有无顶棚地块的动物淋湿
await page.evaluate(() => window.__t.openFarm());
await page.waitForFunction(() => !!document.querySelector('#farmFrame')?.contentWindow?.__farm, { timeout: 12000 });
const farmFrame = page.frames().find((f) => f.url().includes('farm/index.html'));
await farmFrame.waitForFunction(() => window.__farm.state().weather === 'rain' && window.__farm.state().farm.plots.length === 2, { timeout: 8000 });
let fs = await farmFrame.evaluate(() => window.__farm.state());
const byId = (id) => fs.farm.animals.find((a) => a.id === id);
const rainUi = await farmFrame.evaluate(() => {
  const cv = document.querySelector('#yardRain');
  const ctx = cv?.getContext('2d');
  const d = ctx && cv.width ? ctx.getImageData(0, 0, cv.width, cv.height).data : [];
  let painted = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) painted++;
  return {
    field: document.querySelector('#yard').classList.contains('rain'),
    wrap: !!document.querySelector('#yard'),
    weather: document.querySelector('#weather').textContent,
    rainCanvas: cv?.tagName === 'CANVAS',
    painted,
    roof: window.__farm.state().facilities.roof,
  };
});
ok('农场同步雨天且显示稀疏斜雨丝与天气标签', fs.weather === 'rain' && rainUi.field && rainUi.wrap && rainUi.weather === '下雨' && rainUi.rainCanvas && rainUi.painted > 0, JSON.stringify(rainUi));
ok('唯一顶棚覆盖 8 点：猫不淋湿、8 点牛在棚外淋湿且干净度-8/心情-4',
  byId('w1').wet === false && near(byId('w1').clean, 80) && near(byId('w1').mood, 80) &&
  byId('w2').wet === true && near(byId('w2').clean, 72) && near(byId('w2').mood, 76),
  JSON.stringify({ w1: byId('w1'), w2: byId('w2'), roof: rainUi.roof }));

// 3) 扩建唯一顶棚 Lv.2（覆盖 16 点）→ 牛也进覆盖区，立刻干爽，再切晴→雨也不再淋湿
await farmFrame.evaluate(() => {
  document.querySelector('#tabs button[data-tab="facilities"]').click();
  const b = [...document.querySelectorAll('#panel button')].find((x) => x.textContent.includes('扩至 16 点'));
  b?.click();
});
await farmFrame.waitForFunction(() => window.__farm.state().facilities.roof >= 2, { timeout: 6000 });
fs = await farmFrame.evaluate(() => window.__farm.state());
ok('扩建唯一顶棚覆盖 16 点后牛立刻不再淋湿（仍是单座顶棚）',
  fs.facilities.roof === 2 && !fs.farm.animals.find((a) => a.id === 'w2').wet,
  JSON.stringify({ roof: fs.facilities.roof, w2: fs.farm.animals.find((a) => a.id === 'w2') }));

await farmFrame.evaluate(() => { window.__farm.setWeather('sunny'); window.__farm.setWeather('rain'); });
await farmFrame.waitForTimeout(120);
fs = await farmFrame.evaluate(() => window.__farm.state());
ok('顶棚覆盖 16 点后，晴→雨都不淋湿、干净度不再扣',
  fs.farm.animals.every((a) => !a.wet && near(a.clean, a.id === 'w1' ? 80 : 72)),
  JSON.stringify(fs.farm.animals.map((a) => [a.id, a.wet, a.clean])));

// 4) 退出农场回小镇，天气一致且雨丝仍在
await farmFrame.evaluate(() => window.__farm.exit());
await page.waitForTimeout(400);
s = await sceneState();
ok('退出农场回小镇天气仍为下雨且存档回写一致', s.weather === 'rain' && s.saved === 'rain' && s.rainVisible && s.btn === '下雨', JSON.stringify(s));

// 5) 小镇切回晴天 → 雨丝隐藏、氛围恢复、动物 wet 清除
await page.click('#siteWeather');
await page.waitForTimeout(200);
s = await sceneState();
const savedAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('qiaqia_adventure_v1')));
ok('切回晴天：雨丝隐藏、背景恢复、存档动物 wet 清除',
  s.weather === 'sunny' && s.saved === 'sunny' && !s.rainVisible && s.bg === '#f3ead6' && s.btn === '晴天' && savedAfter.farm.animals.every((a) => !a.wet),
  JSON.stringify({ ...s, wets: savedAfter.farm.animals.map((a) => a.wet) }));

// 6) 再次进农场确认晴天状态同步，无重复扣减
await page.evaluate(() => window.__t.openFarm());
await page.waitForFunction(() => !!document.querySelector('#farmFrame')?.contentWindow?.__farm, { timeout: 12000 });
const farmFrame2 = page.frames().find((f) => f.url().includes('farm/index.html'));
await farmFrame2.waitForFunction(() => window.__farm.state().weather === 'sunny', { timeout: 8000 });
fs = await farmFrame2.evaluate(() => window.__farm.state());
ok('再次进农场天气为晴天且动物干净度未被重复扣减',
  fs.weather === 'sunny' && fs.farm.animals.every((a) => !a.wet) && near(fs.farm.animals.find((a) => a.id === 'w1').clean, 80) && near(fs.farm.animals.find((a) => a.id === 'w2').clean, 72),
  JSON.stringify(fs.farm.animals.map((a) => [a.id, a.wet, a.clean])));

ok('全程无脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
