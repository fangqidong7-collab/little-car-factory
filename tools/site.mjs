// 建筑工地自检：用真实手势走完 7 步，检查星星、房子存档、中途退出和旧存档。
// 用法：node tools/site.mjs [宽] [高]
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const [W, H] = [Number(process.argv[2]) || 1024, Number(process.argv[3]) || 640];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'site-shots');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack.slice(0, 400)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: path.join(out, `${W}-${n}.png`) });
const ok = (name, v, more = '') => { console.log(name, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };
const url = 'file://' + path.join(root, 'index.html') + '#test';
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('qiaqia_adventure_v1') || '{}'));


// 旧存档：没有房子字段，升级后原来的东西一样不能少
await page.goto(url);
await page.evaluate(() => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ driverName: '恰恰', totalStars: 47, badges: ['typhoon'], gears: ['wing'], stars: { typhoon: 3 }, unlockedCars: ['police'], mathLevel: 2 })));
await page.reload();
await wait(1200);
await page.click('#start');
const T = () => page.evaluate(() => { const s = window.__t.site; return { key: s.step?.key, car: s.step?.car, phase: s.phase, at: s.at }; });
const until = async (fn, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await wait(70); } return false; };
const pos = (js) => page.evaluate((c) => { const s = window.__t.site; return s.screen(new Function('s', 'T', 'return ' + c)(s, window.__t.THREE)); }, js);
const drag = async (a, b, n = 14) => { await page.mouse.move(...a); await page.mouse.down(); for (let i = 1; i <= n; i++) { await page.mouse.move(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n); await wait(30); } await page.mouse.up(); };
const hold = async () => { const b = await page.locator('#siteHold').boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); };
const lot = async (i) => page.mouse.click(...await pos(`new T.Vector3(s.lots[${i}].x,0.6,s.lots[${i}].z)`));

// 每一帧量一量：车身底盘有没有压进沙堆、土堆、没推平的石头和没压平的土包
const watch = () => page.evaluate(() => {
  window.__clip = {};
  const V = window.__t.THREE;
  const tick = () => {
    const s = window.__t.site;
    if (s?.active && s.round && ['enter', 'play', 'leave'].includes(s.phase)) for (const c of Object.values(s.cars)) {
      const b = c.rig.boxClosed; const k = c.k;
      const mark = (what, d) => { const n = `${s.step.key}/${c.id}/${what}`; window.__clip[n] = Math.max(window.__clip[n] || 0, d); };
      const hit = (x, z, r, x0 = b.min.x, x1 = b.max.x) => {
        const p = new V.Vector3(x - c.x, 0, z - c.z).applyAxisAngle(new V.Vector3(0, 1, 0), -c.yaw);
        const hw = 1.6 * k;
        const dx = Math.max(x0 * k - p.x, 0, p.x - x1 * k); const dz = Math.max(Math.abs(p.z) - hw, 0);
        return r - Math.hypot(dx, dz);
      };
      const nose = c.id === 'loader' ? 2.6 : b.max.x; // 铲斗本来就要伸进沙堆
      for (const [n, g, r] of [['沙堆', s.sand, 2.7], ['土堆', s.spoil, 2.7]]) if (g.scale.x > 0.05) { const d = hit(g.position.x, g.position.z, r * g.scale.x, b.min.x, nose); if (d > 0.1) mark(n, d); }
      if (s.step.key === 'doze') for (const m of s.gravel.children) if (m.userData.flat === 0) { const d = hit(m.position.x, m.position.z, 0.3, b.min.x, b.max.x - 0.5); if (d > 0.1) mark('石头', d); }
      if (s.step.key === 'roll') for (const q of s.path.userData.cells) if (!q.done) { const d = hit(q.x, 0, 0.2, b.min.x, 2.05); if (d > 0.1) mark('土包', d); }
    }
    requestAnimationFrame(tick);
  };
  tick();
});
await watch();

let first = true;
async function choose(tag, key, car, s) {
  ok(`${tag} ${key} 先问再选`, await until(async () => { const t = await T(); return t.key === key && t.phase === 'ask'; }));
  await wait(1500);
  const ids = await page.locator('#sitePick button').evaluateAll((b) => b.map((x) => x.dataset.id));
  ok(`${tag} ${key} 三辆车可选`, ids.length === 3 && ids.includes(car), ids.join(' '));
  await s(`ask-${key}`);
  if (first) {
    first = false;
    const bad = ids.find((id) => id !== car);
    await page.click(`#sitePick [data-id=${bad}]`); await wait(500); await s('ask-wrong');
    ok('选错不上场', (await T()).phase === 'ask');
  }
  await page.click(`#sitePick [data-id=${car}]`);
  await wait(900); await s(`in-${key}`);
  await until(async () => (await T()).phase === 'play');
}
const busy = async (key) => { const t = await T(); return t.key === key && t.phase === 'play'; };
const gone = (key) => until(async () => !(await busy(key)));

async function build(tag, shots) {
  const t0 = Date.now();
  const s = async (n) => { if (shots) await shot(`${tag}-${n}`); };
  const steps = await page.evaluate(() => window.__t.site.steps.map((x) => [x.key, x.car]));
  for (const [key, car] of steps) {
    const before = (await save()).totalStars;
    await choose(tag, key, car, s);
    if (key === 'roll') {
      for (let k = 0; k < 6 && await busy(key); k++) { await drag([W * 0.2, H * 0.6], [W * 0.62, H * 0.6], 20); await wait(500); if (k === 0) await s('roll'); }
    } else if (key === 'dig' || key === 'load') {
      const n = key === 'dig' ? 3 : await page.evaluate(() => window.__t.site.need);
      for (let k = 0; k < n; k++) {
        await until(() => page.evaluate((w) => window.__t.site[w] <= 0, key === 'dig' ? 'scoop' : 'cycle'));
        await wait(100);
        await page.mouse.click(...await pos(key === 'dig' ? 's.ring.position' : 'new T.Vector3(-18,1,-6.8)'));
        await wait(key === 'dig' ? 800 : 1000); if (k === 1) await s(`${key}-a`);
        await wait(950); if (k === 1) await s(`${key}-b`);
      }
    } else if (key === 'dump' || key === 'pour') {
      await hold(); await wait(1900); await s(key); await page.mouse.up();
      const a = await page.evaluate(() => window.__t.site.amount); await wait(400);
      ok(`${tag} ${key} 松手就停`, a > 0 && a < 1 && a === await page.evaluate(() => window.__t.site.amount), a.toFixed(2));
      await hold(); await gone(key); await page.mouse.up();
    } else if (key === 'doze') {
      let n = 0;
      for (; n < 8 && await busy(key); n++) { await drag([W * 0.25, H * 0.55], [W * 0.75, H * 0.55], 22); await wait(400); if (n < 2) await s(`doze-${n}`); if (await busy(key)) await drag([W * 0.75, H * 0.55], [W * 0.25, H * 0.55]); await wait(300); }
      console.log('  推了', n, '遍');
    } else {
      await wait(900); await s('lift-a');
      for (let k = 0; k < 12 && await busy(key); k++) {
        if (await page.locator('#siteColors').isVisible()) { await wait(1500); await page.locator('#siteColors .robotCard').nth(1).click(); await wait(1000); continue; }
        const j = await page.evaluate(() => window.__t.site.pieces.findIndex((p) => !p.done));
        if (j < 0) { await wait(400); continue; }
        if (j === 1) await s('lift-b');
        await drag(await pos(`s.pieces[${j}].m.position`), await pos(`s.pieces.find((q)=>q.id===s.pieces[${j}].id&&!q.used).goal`));
        await wait(1300);
      }
    }
    ok(`${tag} ${key} 完成并得 2 星`, await gone(key) && (await save()).totalStars >= before + 2, (await save()).totalStars - before);
  }
  ok(`${tag} 完工`, await until(async () => (await T()).phase === 'done'));
  await wait(2200); await s('house'); await wait(3000); await s('done');
  console.log(`${tag} 用时`, Math.round((Date.now() - t0) / 1000), '秒');
}

await page.click('[data-act=site]');
await wait(1500); await shot('map-0');
await lot(2); await wait(500); await shot('lock');
ok('坑洼地上锁', await page.locator('#siteLock').isVisible() && !(await page.locator('#siteLockYes').isVisible()), await page.textContent('#siteLockTip'));
await page.click('#siteLockNo');
await lot(0); await wait(700); await shot('shape');
await page.click('#sitePick [data-id=cabin]');
await build('木屋', true);
let d = await save();
ok('一座房子共 18 星', d.totalStars === 65, d.totalStars);
ok('房子存在自己的地上', JSON.stringify(d.builtHouses) === '[{"t":"cabin","c":"blue","p":0}]', JSON.stringify(d.builtHouses));
ok('旧存档没丢', d.badges[0] === 'typhoon' && d.gears[0] === 'wing' && d.stars.typhoon === 3 && d.unlockedCars.includes('police') && !d.unlockedCars.includes('roller') && d.mathLevel === 2);
await page.click('#siteMore'); await wait(1200); await shot('map-1');

// 中途退出：回小镇，不多出房子
await lot(1); await wait(500); await page.click('#sitePick [data-id=tower]');
await until(async () => (await T()).phase === 'ask');
await page.click('#siteExit'); await wait(500);
ok('中途退出回小镇', (await T()).phase === 'map' && (await save()).builtHouses.length === 1);
await page.click('#siteExit'); await wait(500);
ok('再退回工厂', await page.evaluate(() => !document.body.classList.contains('building') && !Object.keys(window.__t.site.cars).length));

// 星星够了：当场带压路机回家，在坑洼地上盖圆塔
await page.evaluate(() => { const k = 'qiaqia_adventure_v1'; const s = JSON.parse(localStorage.getItem(k)); s.totalStars = 150; s.builtHouses.push({ t: 'x', c: 'red' }, null, { t: 'bakery', c: 'red' }); localStorage.setItem(k, JSON.stringify(s)); });
const clip1 = await page.evaluate(() => window.__clip);
await page.reload(); await wait(1200); await page.click('#start'); await watch(); await page.click('[data-act=site]'); await wait(1000);
ok('重开后房子还在', await page.evaluate(() => window.__t.site.lots.filter((l) => l.h).length === 2));
await lot(2); await wait(400); await shot('buy');
await page.click('#siteLockYes'); await wait(600);
d = await save();
ok('解锁压路机', d.unlockedCars.includes('roller') && d.totalStars === 10, d.totalStars);
await page.click('#sitePick [data-id=castle]');
await build('圆塔', true);
ok('坑洼地共 20 星', (await save()).totalStars === 30);
await page.click('#siteMore'); await wait(400);
await lot(3); await wait(500); await page.click('#sitePick [data-id=tower]');
await build('高楼', true);
await page.click('#siteMore'); await wait(1200); await shot('map-3');

const clip2 = await page.evaluate(() => window.__clip);

// 搬房子：搬到空地、和邻居互换、坑洼地不让放
const put = async (a, b) => drag(await pos(`new T.Vector3(s.lots[${a}].x,0.6,s.lots[${a}].z)`), await pos(`new T.Vector3(s.lots[${b}].x,0.6,s.lots[${b}].z)`));
const at = async () => Object.fromEntries((await save()).builtHouses.map((h) => [h.p, h.t]));
await page.click('#siteMove'); await wait(300);
let was = await at();
const spot5 = await pos('new T.Vector3(s.lots[5].x,0.6,s.lots[5].z)');
await page.mouse.move(...await pos('new T.Vector3(s.lots[0].x,0.6,s.lots[0].z)')); await page.mouse.down(); await page.mouse.move(W * 0.6, H * 0.5, { steps: 8 }); await wait(200); await shot('move'); await page.mouse.move(...spot5, { steps: 8 }); await page.mouse.up(); await wait(400);
let now = await at();
ok('搬到空地', now[5] === was[0] && !now[0], JSON.stringify(now));
await put(1, 3); await wait(400);
let sw = await at();
ok('两座房子互换', sw[3] === now[1] && sw[1] === now[3], JSON.stringify(sw));
await put(1, 4); await wait(400);
ok('坑洼地不能放', JSON.stringify(await at()) === JSON.stringify(sw));
ok('压平过的地一直是平的', JSON.stringify((await save()).flatLots) === '[2]');
await page.click('#siteMove');
// 新地块、左右拖动、看全景
await page.click('#siteAdd'); await wait(1500); await shot('add');
ok('新地块马上出现', await page.evaluate(() => window.__t.site.no === 1 && window.__t.site.lots.every((l) => !l.h)));
await page.click('#siteAdd'); await wait(300);
ok('空地块不重复加', (await save()).townStreets === 2, (await save()).townStreets);
await drag([W * 0.2, H * 0.75], [W * 0.85, H * 0.75]); await wait(500);
ok('拖一拖回到第一段', await page.evaluate(() => window.__t.site.no === 0 && window.__t.site.phase === 'map' && document.querySelector('#sitePick').hidden));
const seen = new Set();
await until(async () => { (await page.evaluate(() => window.__t.site.traffic.map((c) => c.i))).forEach((i) => seen.add(i)); return seen.size >= 5; }, 60000);
ok('自己的车轮流上路', seen.size >= 5, [...seen].join(' '));
// 几十座房子也留得住，平地盖满自动多一段
await page.evaluate(() => { const k = 'qiaqia_adventure_v1'; const s = JSON.parse(localStorage.getItem(k)); s.townStreets = 1; s.builtHouses = Array.from({ length: 66 }, (_, p) => ({ t: ['cabin', 'bakery', 'school', 'tower', 'castle'][p % 5], c: ['red', 'blue', 'yellow'][p % 3], p })); localStorage.setItem(k, JSON.stringify(s)); });
await page.reload(); await wait(1200); await page.click('#start'); await page.click('[data-act=site]'); await wait(1000);
ok('盖满自动多一段', await page.evaluate(() => window.__t.site.no === 11 && window.__t.site.lots.every((l) => !l.h)));
await page.click('#sitePrev'); await wait(1500); await page.click('#sitePrev'); await wait(1500); await shot('map-full');
await page.click('#siteZoom'); await wait(1800); await shot('zoom');
ok('全景只摆附近街区', await page.evaluate(() => window.__t.site.blocks.size <= 7), await page.evaluate(() => window.__t.site.blocks.size));
ok('66 座都在', (await save()).builtHouses.length === 66);
ok('车身没有穿过土堆石头', !Object.keys({ ...clip1, ...clip2 }).length, JSON.stringify({ ...clip1, ...clip2 }));
ok('没有报错', !errors.length, errors.length ? [...new Set(errors)].join('\n') : '');
await browser.close();
