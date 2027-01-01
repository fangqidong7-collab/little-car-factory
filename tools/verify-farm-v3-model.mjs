// 主屏存档层 Node 回归（不依赖 WebGL）：5 块地上限 / 设施扩建 / layout 保存 / 老档迁移
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const TMP = '/root/.codebuddy/artifact/2f8a7d30-9c21-4f0b-1dad-bb96779a6000';
const entry = path.join(TMP, 'farm-v3-entry.mjs');
const out = path.join(TMP, 'farm-v3-bundle.mjs');
writeFileSync(entry, `
export * from '${ROOT}/src/farmData.js';
export { account } from '${ROOT}/src/account.js';
export { FARM_CAP_PER_PLOT, FARM_MAX_PLOTS } from '${ROOT}/farm/config.js';
`);
execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [entry, '--bundle', '--format=esm', '--outfile=' + out], { stdio: 'pipe' });
const m = await import(pathToFileURL(out).href + '?t=' + Date.now());
const { account, farmClaim, farmExpand, farmBuyDecor, farmSave, farmNeighbors } = m;

const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };

// 准备一个激活的农场，2 块初始地 + 足够星星
account.totalStars = 5000;
account.farm = {
  active: true, plots: [{ key: '-2,-1', gx: -2, gz: -1, decor: [] }, { key: '-1,-1', gx: -1, gz: -1, decor: [] }],
  animals: [], goods: {}, day: '', weather: 'sunny', careDays: 0,
  layout: { v: 3, props: {}, animals: {}, zones: [] },
  facilities: { roof: 0, trough: 0, hay: 0, windmill: 0 },
  zones: [], cycle: { key: '', fed: false, washed: false, scooped: false, paid: false },
  lastRestock: 0, lastOutput: 0, daily: { day: '', care: 0, harvest: 0, happy: 0, claimed: [] },
};
account.townGrid['-2,-1'] = 'a';
account.townGrid['-1,-1'] = 'a';
ok('初始 2 块地 = 全农场 24 点容量', account.farm.plots.length === 2 && m.FARM_CAP_PER_PLOT * 2 === 24);

// 扩到 5 块地封顶
const extra = ['0,-1', '1,-1', '2,-1'];
let expanded = 0;
for (const k of extra) {
  account.townGrid[k] = 'l';
  if (farmExpand(k)) expanded++;
}
ok('最多扩到 5 块地（60 点）', expanded === 3 && account.farm.plots.length === 5 && m.FARM_MAX_PLOTS === 5,
  JSON.stringify({ expanded, plots: account.farm.plots.length }));
account.townGrid['3,-1'] = 'l';
const over = farmExpand('3,-1');
ok('第 6 块地被拒绝', over === false && account.farm.plots.length === 5);

// 设施每类仅一座，按档位扩建
const s0 = account.totalStars;
const b1 = farmBuyDecor('-2,-1', 'roof');
const b2 = farmBuyDecor('-1,-1', 'roof');
ok('遮雨顶棚按档位扩建且扣星正确',
  b1 && b2 && account.farm.facilities.roof === 2 && s0 - account.totalStars === 35 + 30
  && account.farm.plots.every((p) => !(p.decor || []).includes('roof')),
  JSON.stringify({ roof: account.farm.facilities.roof, spent: s0 - account.totalStars }));

// 布局 / 设施 / 小围栏 / 照顾周期写入存档
const saved = farmSave({
  animals: [{ id: 'a1', kind: 'cat', plot: '-2,-1', slot: 0, gslot: 1, zone: 'z-cat', full: 80, clean: 80, mood: 80, bond: 0 }],
  goods: { catfood: 3 },
  facilities: { roof: 3, trough: 2, hay: 1, windmill: 0 },
  layout: { v: 3, props: { roof: { x: 42, y: 38 } }, animals: { a1: { x: 30, y: 60 } }, zones: [{ id: 'z-cat', kind: 'cat', x: 20, y: 42, w: 30, h: 34 }] },
  zones: [{ id: 'z-cat', kind: 'cat', x: 20, y: 42, w: 30, h: 34 }],
  cycle: { key: '123', fed: true, washed: true, scooped: true, paid: true },
  lastRestock: 100, lastOutput: 200, careDays: 4,
});
ok('布局/设施/小围栏/照顾周期全部保存下来',
  saved && account.farm.layout.v === 3
  && account.farm.layout.zones[0].x === 20
  && account.farm.facilities.roof === 3
  && account.farm.cycle.paid === true
  && account.farm.lastOutput === 200
  && account.farm.animals[0].gslot === 1,
  JSON.stringify({ layout: account.farm.layout, facilities: account.farm.facilities, cycle: account.farm.cycle }));

// 老存档迁移：用原始 JSON 模拟旧版存档重新读取
const rawOld = {
  active: true, totalStars: 300,
  farm: {
    active: true, day: '2026-01-01', weather: 'sunny', careDays: 2,
    plots: [{ key: '-2,-1', decor: ['roof', 'trough'] }, { key: '-1,-1', decor: ['roof'] }],
    animals: [{ id: 'old1', kind: 'cat', plot: '-1,-1', slot: 1, full: 70, clean: 80, mood: 80, bond: 20 }],
    goods: { catfood: 2 }, daily: { day: '2026-01-01', care: 1, harvest: 0, happy: 0, claimed: [] },
  },
};
globalThis.localStorage = { getItem: (k) => (k === 'qiaqia_adventure_v1' ? JSON.stringify(rawOld) : null), setItem: () => {}, removeItem: () => {} };
const freshEntry = path.join(TMP, 'farm-v3-migrate.mjs');
writeFileSync(freshEntry, `export { account } from '${ROOT}/src/account.js';`);
execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [freshEntry, '--bundle', '--format=esm', '--outfile=' + out], { stdio: 'pipe' });
const fresh = await import(pathToFileURL(out).href + '?m=' + Date.now());
const f = fresh.account.farm;
ok('老存档迁移：各块地装饰合并为唯一设施档位',
  f.facilities.roof === 2 && f.facilities.trough === 1, JSON.stringify(f.facilities));
ok('老存档迁移：plot+slot 展开为全局槽位并补小围栏',
  f.animals[0].gslot === 4 && f.animals[0].zone === 'z-cat' && f.zones.length === 1 && f.layout.v === 3,
  JSON.stringify({ animal: f.animals[0], zones: f.zones, v: f.layout.v }));
