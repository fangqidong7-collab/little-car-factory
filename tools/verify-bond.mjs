// 养成深化回归：时间衰减 / 饮水槽减缓 / 亲密度等级与每日上限 / 每日目标领奖 / 跨天日常 / 徽章联动
import { chromium } from 'playwright-core';
const URL = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };
const near = (v, t, e = 1) => Math.abs(Number(v) - t) <= e;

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

const setup = await page.evaluate(() => {
  const a = window.__t.account;
  const k0 = '-2,-1', k1 = '-1,-1';
  const day = new Date().toLocaleDateString('sv-SE');
  const now = Date.now();
  a.townGrid[k0] = 'a';
  a.townGrid[k1] = 'a';
  a.farm = {
    active: true, day, weather: 'sunny', careDays: 0,
    daily: { day, care: 0, harvest: 0, happy: 0, claimed: [] },
    plots: [
      { key: k0, gx: -2, gz: -1, decor: ['roof', 'trough'] },
      { key: k1, gx: -1, gz: -1, decor: ['roof'] },
    ],
    animals: [
      { id: 'b1', kind: 'cat', variant: 'orange', plot: k0, slot: 0, name: '小猫', full: 80, clean: 80, mood: 80, day, count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: now },
      { id: 'b2', kind: 'cat', variant: 'gray', plot: k1, slot: 0, name: '小猫', full: 80, clean: 80, mood: 80, day, count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: now },
      { id: 'b3', kind: 'cow', plot: k1, slot: 1, name: '小牛', full: 80, clean: 80, mood: 80, day, count: 0, bond: 0, bondGain: 0, bondGainDay: '', lastTick: now },
    ],
    goods: { catfood: 3, grass: 3 },
  };
  localStorage.setItem('qiaqia_adventure_v1', JSON.stringify(a));
  return { k0, k1 };
});
ok('养成测试农场准备完成', !!setup, JSON.stringify(setup));

await page.reload();
await page.waitForTimeout(1200);
await page.evaluate(() => document.querySelector('#start').click());
await page.waitForTimeout(600);
await page.evaluate(() => window.__t.openFarm());
await page.waitForFunction(() => !!document.querySelector('#farmFrame')?.contentWindow?.__farm, { timeout: 12000 });
const ff = page.frames().find((f) => f.url().includes('farm/index.html'));
await ff.waitForFunction(() => window.__farm.state().farm.animals.length === 3, { timeout: 8000 });

// 1) 真实时间衰减 10 小时：有饮水槽的地块心情掉得慢
await ff.evaluate(() => {
  const f = window.__farm.state().farm;
  for (const a of f.animals) a.lastTick = Date.now() - 10 * 3600000;
  window.__farm.sync(window.__farm.state().stars, f);
  window.__farm.timeSync();
});
let fs = await ff.evaluate(() => window.__farm.state());
const a1 = fs.farm.animals.find((a) => a.id === 'b1');
const a2 = fs.farm.animals.find((a) => a.id === 'b2');
ok('10 小时衰减：饱腹 20 / 清洁 40 / 心情按低状态额外下降',
  near(a1.full, 20) && near(a1.clean, 40) && near(a1.mood, 50) && near(a1.bond, 0), JSON.stringify(a1));
ok('饮水槽让心情下降减半', near(a2.mood, 20) && a2.mood < a1.mood && near(a2.full, 20) && near(a2.clean, 40), JSON.stringify(a2));

// 2) 照顾涨亲密度 + 每日上限 + 情绪反馈
await ff.evaluate(() => {
  const run = (id, act, n) => { for (let i = 0; i < n; i++) window.__farm.applyAction(id, act); };
  run('b1', 'pet', 3);      // 心情 +60，亲密度 +18
  run('b1', 'feed_cat', 1); // 饱腹 +30，亲密度 +6 → 24（到当日上限）
  run('b1', 'pet', 1);      // 当日上限后不再涨
  run('b3', 'milk', 2);     // 产出牛奶 ×2，收获目标 2/2
});
fs = await ff.evaluate(() => window.__farm.state());
const c1 = fs.farm.animals.find((a) => a.id === 'b1');
ok('亲密度按照顾增长且每天每只限涨 24', near(c1.bond, 24, 0.1) && c1.bondGain === 24 && near(c1.full, 50) && c1.mood >= 80, JSON.stringify({ bond: c1.bond, bondGain: c1.bondGain, full: c1.full, mood: c1.mood }));
ok('照顾与收获计入今日目标', fs.daily.care === 7 && fs.daily.harvest === 4 && fs.farm.goods.milk === 2,
  JSON.stringify({ care: fs.daily.care, harvest: fs.daily.harvest, milk: fs.farm.goods.milk }));
await ff.evaluate(() => window.__farm.select('b1'));
const bondText = await ff.evaluate(() => document.querySelector('.bondLine')?.textContent || '');
ok('选中面板显示亲密度等级与情绪一句话', bondText.includes('Lv.2') && bondText.includes('有点熟') && bondText.includes('24/100') && bondText.includes('安安静静'), bondText);

// 3) 让 2 只动物心情 ≥80，达成第 3 个目标
await ff.evaluate(() => {
  const f = window.__farm.state().farm;
  for (const a of f.animals) if (a.id === 'b1' || a.id === 'b3') a.mood = 90;
  window.__farm.sync(window.__farm.state().stars, f);
  window.__farm.timeSync();
});
fs = await ff.evaluate(() => window.__farm.state());
ok('心情达标的动物数计入今日目标', fs.daily.happy >= 2, JSON.stringify(fs.daily));

// 4) 领取 3 个今日目标奖励
const beforeStars = fs.stars;
for (let i = 0; i < 3; i++) {
  const before = await ff.evaluate(() => window.__farm.state().daily.claimed.length);
  await ff.evaluate(() => {
    const b = [...document.querySelectorAll('.goalRow button')].find((x) => x.textContent.includes('领 ★'));
    b?.click();
  });
  await ff.waitForFunction((n) => window.__farm.state().daily.claimed.length > n, before, { timeout: 4000 });
  await ff.waitForTimeout(100);
}
fs = await ff.evaluate(() => window.__farm.state());
const allClaimed = await ff.evaluate(() => [...document.querySelectorAll('.goalRow button')].every((b) => b.textContent.includes('已领')));
ok('三个目标各领一次，共得 3+3+4=10 星且标记已领',
  fs.stars === beforeStars + 10 && fs.daily.claimed.length === 3 && allClaimed,
  JSON.stringify({ beforeStars, stars: fs.stars, claimed: fs.daily.claimed, allClaimed }));

// 5) 跨天结算 careDays
await ff.evaluate(() => {
  const f = window.__farm.state().farm;
  f.daily.day = '2020-01-01';
  window.__farm.sync(window.__farm.state().stars, f);
  window.__farm.timeSync();
});
fs = await ff.evaluate(() => window.__farm.state());
ok('跨天结算累计日常天数 +1', fs.careDays === 1, 'careDays=' + fs.careDays);

// 6) 退出农场，父窗口自动检查徽章
await ff.evaluate(() => {
  const f = window.__farm.state().farm;
  f.animals.find((a) => a.id === 'b1').bond = 50; // 达到「好朋友」等级
  window.__farm.sync(window.__farm.state().stars, f);
  window.__farm.exit();
});
await page.waitForFunction(() => window.__t.account.badges.includes('farm_bond'), { timeout: 4000 }).catch(() => {});
const badges = await page.evaluate(() => window.__t.account.badges);
ok('农场徽章自动解锁并写入图鉴',
  ['farm_first', 'farm_care3', 'farm_bond'].every((id) => badges.includes(id)),
  badges.filter((x) => x.startsWith('farm_')).join(','));

ok('全程无脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
