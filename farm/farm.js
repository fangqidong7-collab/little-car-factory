// 阳光农场独立玩法页：动物、耗材、设施全由 config.js 驱动；新增动物只需加配置与透明底素材
import {
  FARM_GOODS, FARM_ACTIONS, FARM_ANIMALS, FARM_DECOR, FARM_UNITS_PER_PLOT, FARM_CAP_PER_UNIT,
  FARM_MAX_PLOTS, FARM_CAP_PER_PLOT, FARM_FACILITIES, FARM_CYCLE_HOURS, FARM_OUTPUT_HOURS, FARM_FEED_FULL,
  FARM_CARE_DECAY, FARM_DAILY_BOND_CAP, FARM_DAILY_GOALS, capLabel, farmCapUsed,
  restockUnitsOf, outputUnitsOf, targetCareNetOf, carePayOf, facilityCover, facilityNextTier, facilityLevel,
  feedIdOfKind, scoopActionOfKind, sellPriceOf, capOf, farmCapTotal, farmCapUsedTotal,
  animalDef, animalArt, animalStateArt, animalStateOf, goodDef, actionDef, farmSlotsOf, farmCanPlace, farmSlotFor, todayKey, hasRoof,
  clamp100, bondOf, bondLevel, animalMood,
} from './config.js';

const $ = (s) => document.querySelector(s);
const artPath = (p) => (p || '').replace(/^farm\//, '');
const send = (msg) => { try { window.parent?.postMessage(msg, '*'); } catch {} };
const clamp = (v) => Math.max(0, Math.min(100, Number(v) || 0));
const newCycle = () => ({ key: '', fed: false, washed: false, scooped: false, paid: false });
const blankFarm = () => ({
  active: true, plots: [], animals: [], goods: {},
  layout: { v: 3, props: {}, animals: {}, zones: [] },
  facilities: { roof: 0, trough: 0, hay: 0, windmill: 0 },
  zones: [], cycle: newCycle(), lastRestock: 0, lastOutput: 0,
  day: todayKey(), weather: 'sunny', careDays: 0,
  daily: { day: todayKey(), care: 0, harvest: 0, happy: 0, claimed: [], earn: {} },
});

let stars = 0;
let farm = blankFarm();
let weather = 'sunny';
let tab = 'care';
let sel = null;     // { type: 'animal', id } | { type: 'plot', key }
let adopt = null;   // { kind, variant, plot, slot }
let swapFrom = null; // 以旧换新时待转让的动物 id
let sideCollapsed = false;
let layoutMode = false;
const runtime = new Map(); // 每只动物的临时行为态与位置（不写进存档的数值字段）
let sessionStart = Date.now(); // 本次进入农场的时间：刚进来先各回栏位，停留久了才自然走动
let reqId = 0;
const pending = new Map();
let toastTimer = null;
let timeTimer = null;
let carPhotos = {};   // 小镇传来的翻斗车 / 洒水车 / 垃圾车真实照片
let toolPhotos = {};  // 小镇同源 3D 建模拍出的照顾道具实体图
let dispatching = null; // 当前正在作业的小镇派车

/* ---------- 全局容量池 / 设施 / 照顾周期 ---------- */
const cycleKey = () => String(Math.floor(Date.now() / (FARM_CYCLE_HOURS * 3600000)));
const facilities = () => (farm.facilities ||= { roof: 0, trough: 0, hay: 0, windmill: 0 });
const zones = () => {
  const L = layout();
  if (!Array.isArray(L.zones)) L.zones = Array.isArray(farm.zones) ? farm.zones : [];
  farm.zones = L.zones;
  return L.zones;
};
const zoneOf = (a) => zones().find((z) => z.id === (a?.zone || `z-${a?.kind}`)) || zones().find((z) => z.kind === a?.kind) || null;
const totalPoints = () => farmCapTotal(farm.plots);
const usedPoints = () => farmCapUsedTotal(farm.animals);
const roofCover = () => facilityCover(facilities(), 'roof');
const imgHeightFor = (W) => (W > 900 ? 96 : 80);
// 按当前视口和真实贴图尺寸估算屏幕可容纳的中型动物只数（双上限之一）
function maxAnimals() {
  const yard = $('#yard');
  const W = Math.max(320, yard?.clientWidth || 900);
  const H = Math.max(320, yard?.clientHeight || 700);
  const imgH = imgHeightFor(W);
  const availW = W * 0.82, availH = H * 0.43, gapX = W * 0.025, gapY = H * 0.06;
  const w = imgH * 0.62 * 1.65, h = imgH * 0.62;
  const perRow = Math.max(1, Math.floor((availW + gapX) / (w + gapX)));
  const rows = Math.max(1, Math.floor((availH + gapY) / (h + gapY)));
  return Math.max(4, Math.round(perRow * rows * 0.85));
}
const canAdopt = (kind, excludeId = null) => {
  const old = excludeId ? animalById(excludeId) : null;
  const p = usedPoints() - (old ? capOf(old.kind) : 0);
  const n = (farm.animals || []).length - (old ? 1 : 0);
  return p + capOf(kind) <= totalPoints() && n < maxAnimals();
};
// 老存档兜底迁移：独立打开农场页时也把地块装饰合并为唯一设施、旧格位展开为全局槽位
function migrateFarm() {
  const wasV3 = farm.layout?.v === 3;
  farm.layout ||= { v: 3, props: {}, animals: {}, zones: [] };
  farm.layout.props ||= {};
  farm.layout.animals ||= {};
  farm.layout.zones ||= [];
  farm.facilities ||= { roof: 0, trough: 0, hay: 0, windmill: 0 };
  const tierMax = { roof: 4, trough: 3, hay: 3, windmill: 3 };
  for (const id of Object.keys(tierMax)) {
    const n = (farm.plots || []).reduce((s, p) => s + ((p.decor || []).includes(id) ? 1 : 0), 0);
    farm.facilities[id] = Math.max(facilityLevel(farm.facilities, id), Math.min(tierMax[id], n));
  }
  (farm.animals || []).forEach((a) => {
    if (!a.gslot) a.gslot = Math.min(14, Math.max(0, (farm.plots || []).findIndex((p) => p.key === a.plot)) * 3 + (Number(a.slot) || 0));
    if (!a.zone) a.zone = `z-${a.kind}`;
  });
  // v3 之后允许把围栏全部移除，不再每次渲染都自动复活
  const L = layout();
  if (!wasV3 && !zones().length) {
    const kinds = [...new Set((farm.animals || []).map((a) => a.kind))];
    kinds.forEach((kind, i) => zones().push({
      id: `z-${kind}`, kind,
      x: Math.round(9 + (82 / kinds.length) * i + 1), y: 42,
      w: Math.round(82 / kinds.length - 2), h: 34,
    }));
  }
  L.v = 3;
  farm.cycle ||= newCycle();
  farm.lastRestock ||= 0;
  farm.lastOutput ||= 0;
}

function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

// 星星变动走「请求-回执」：主程序是唯一账本，超时不乐观扣星，避免账本漂移
let starBusy = false;
async function withStarLock(fn) {
  if (starBusy) return false;
  starBusy = true;
  try { return await fn(); } finally { starBusy = false; }
}
function askStars(delta) {
  return new Promise((resolve) => {
    if (window.parent === window) { // 单独打开预览时本地模拟
      if (delta < 0 && stars < -delta) { resolve(false); return; }
      stars = Math.max(0, stars + delta);
      resolve(true);
      return;
    }
    const id = ++reqId;
    pending.set(id, resolve);
    send({ type: 'farm-delta', id, delta });
    setTimeout(() => {
      if (!pending.has(id)) return;
      pending.delete(id);
      resolve(false);
    }, 2500);
  });
}

function todaySync() {
  const day = todayKey();
  if (farm.day === day) return;
  farm.day = day;
  for (const a of farm.animals || []) { a.day = day; a.count = 0; }
}

// 今日照顾目标：跨天时结算前一天，至少领过一项奖励才算完成一天日常
function dailySync() {
  const day = todayKey();
  if (!farm.daily || farm.daily.day !== day) {
    if (farm.daily?.day && (farm.daily.claimed || []).length > 0) farm.careDays = (Number(farm.careDays) || 0) + 1;
    farm.daily = { day, care: 0, harvest: 0, happy: 0, claimed: [], earn: {} };
  }
  farm.daily.earn ||= {};
  farm.daily.happy = (farm.animals || []).filter((a) => clamp100(a.mood) >= 80).length;
  return farm.daily;
}

// 设施按体型点数覆盖：按动物顺序累计点数，落在覆盖范围内的动物享受该设施效果
function inCoverage(a, id) {
  const cover = facilityCover(facilities(), id);
  if (cover <= 0) return false;
  let used = 0;
  for (const x of farm.animals || []) {
    const c = capOf(x.kind);
    if (used + c > cover) break;
    used += c;
    if (x.id === a.id) return true;
  }
  return false;
}
// 按真实时间温和衰减：饱腹/清洁按体型点数计算，设施只覆盖覆盖范围内的动物；单次最多结算 48 小时
function timeSync() {
  const now = Date.now();
  for (const a of farm.animals || []) {
    const last = Number.isFinite(a.lastTick) && a.lastTick > 0 ? a.lastTick : now;
    a.lastTick = now;
    const hours = Math.min(FARM_CARE_DECAY.maxGapHours, Math.max(0, (now - last) / 3600000));
    if (hours <= 0) continue;
    const cap = capOf(a.kind);
    a.full = clamp100(a.full - hours * FARM_CARE_DECAY.fullPerCap * cap);
    a.clean = clamp100(a.clean - hours * FARM_CARE_DECAY.cleanPerCap * cap);
    let moodDrop = FARM_CARE_DECAY.mood
      + (a.full < 25 ? FARM_CARE_DECAY.hungryExtra : 0)
      + (a.clean < 25 ? FARM_CARE_DECAY.dirtyExtra : 0);
    if (inCoverage(a, 'trough')) moodDrop *= FARM_CARE_DECAY.troughMoodFactor;
    a.mood = clamp100(a.mood - hours * moodDrop);
    if (a.full >= 60 && a.clean >= 60 && a.mood >= 60) {
      const bonus = inCoverage(a, 'hay') ? 1.5 : 1;
      const windmill = inCoverage(a, 'windmill') ? 0.5 : 0;
      a.bond = clamp100(bondOf(a) + hours * (FARM_CARE_DECAY.bondPerHour * bonus + windmill));
    }
  }
  clearTimeout(timeTimer);
  timeTimer = setTimeout(() => { timeSync(); render(); }, 30000);
}

// 照顾涨亲密度，每天每只有上限，避免一直刷
function addBond(a, n) {
  const day = todayKey();
  if (a.bondGainDay !== day) { a.bondGainDay = day; a.bondGain = 0; }
  const before = bondLevel(a.bond).level;
  const delta = Math.min(n, Math.max(0, FARM_DAILY_BOND_CAP - (Number(a.bondGain) || 0)));
  if (delta > 0) {
    a.bond = clamp100(bondOf(a) + delta);
    a.bondGain = (Number(a.bondGain) || 0) + delta;
  }
  return bondLevel(a.bond).level > before ? bondLevel(a.bond).level : 0;
}

const goalProgress = (d, id) => {
  if (id === 'care3') return Math.min(3, Number(d?.care) || 0);
  if (id === 'harvest2') return Math.min(2, Number(d?.harvest) || 0);
  if (id === 'happy2') return Math.min(2, Number(d?.happy) || 0);
  return 0;
};
async function claimGoal(id) {
  return withStarLock(async () => {
  const g = FARM_DAILY_GOALS.find((x) => x.id === id);
  const d = dailySync();
  if (!g || (d.claimed || []).includes(id) || goalProgress(d, id) < g.target) return;
  d.claimed = [...(d.claimed || []), id]; // 先占位，避免连点重复领奖
  render();
  const ok = await askStars(g.reward);
  if (!ok) {
    d.claimed = (d.claimed || []).filter((x) => x !== id);
    toast('星星没领到，稍后再试');
    render();
    return;
  }
  syncData();
  render();
  toast(`今日目标完成，领到 ${g.reward} 颗星！`);
  });
}
const goodsOf = (id) => Math.max(0, Number(farm.goods?.[id]) || 0);
function addGood(id, n) { farm.goods ||= {}; farm.goods[id] = Math.max(0, goodsOf(id) + n); }
function snapshot() {
  return {
    animals: (farm.animals || []).map((a) => ({ ...a })),
    goods: { ...(farm.goods || {}) },
    layout: {
      v: 3,
      props: { ...(farm.layout?.props || {}) },
      animals: { ...(farm.layout?.animals || {}) },
      zones: (farm.layout?.zones || []).map((z) => ({ ...z })),
    },
    facilities: { ...facilities() },
    zones: zones().map((z) => ({ ...z })),
    cycle: { ...(farm.cycle || newCycle()) },
    lastRestock: Number(farm.lastRestock) || 0,
    lastOutput: Number(farm.lastOutput) || 0,
    plots: (farm.plots || []).map((p) => ({ key: p.key, decor: [...(p.decor || [])] })),
    careDays: Number(farm.careDays) || 0,
    daily: farm.daily ? { ...farm.daily, claimed: [...(farm.daily.claimed || [])], earn: { ...(farm.daily.earn || {}) } } : null,
  };
}
function syncData() { todaySync(); send({ type: 'farm-save', data: snapshot() }); }
const animalById = (id) => (farm.animals || []).find((a) => a.id === id) || null;
const plotByKey = (key) => (farm.plots || []).find((p) => p.key === key) || null;
// 每 2 小时结算一次产出，单次上线最多补 2 片，避免离线回来领爆
const outputSlots = () => {
  const now = Date.now();
  const cur = Math.floor(now / (FARM_OUTPUT_HOURS * 3600000));
  const last = Number(farm.lastOutput) || 0;
  return last ? Math.min(2, Math.max(0, cur - last)) : 1;
};
const readyOutput = (a) => {
  if (!a || !animalDef(a.kind)?.harvest) return 0;
  if (clamp100(a.full) < 60 || clamp100(a.clean) < 40 || wetOf(a)) return 0;
  return Math.max(1, Math.ceil(capOf(a.kind) / 4)) * outputSlots();
};

/* ---------------- 渲染 ---------------- */
let enteredOnce = false;
function render() {
  todaySync();
  migrateFarm();
  timeSync();
  dailySync();
  normalizeLayout();
  if (!enteredOnce && (farm.animals || []).length) { enteredOnce = true; homeAnimals(); enterStateSync(); }
  if (adopt && sideCollapsed) setSideCollapsed(false);
  renderTop();
  renderYard();
  renderPanel();
  syncQuickTools();
}

function renderTop() {
  $('#stars').textContent = String(stars);
  $('#weather').textContent = weather === 'rain' ? '下雨' : '晴天';
  $('#weather').classList.toggle('rain', weather === 'rain');
  $('#yard').classList.toggle('rain', weather === 'rain');
  const bar = $('#goodsBar');
  bar.replaceChildren(...Object.values(FARM_GOODS).map((g) => {
    const n = document.createElement('div');
    n.className = 'goodChip';
    const ico = el('i', 'chipIco', g.icon);
    const label = document.createTextNode(` ${g.name} `);
    const b = el('b', '', String(goodsOf(g.id)));
    n.append(ico, label, b);
    return n;
  }));
}

/* ---------------- 院子场景：自由活动 + 可直接互动 + 可拖动布置 ---------------- */
/* 场景统一使用水彩描边插画素材（farm/art/scene/），不再用内联 SVG 或 CSS 渐变画道具 */
const SCENE = 'art/scene/';
const DEFAULT_PROPS = {
  bowl:      { x: 14, y: 87, w: 72, h: 58, label: '猫粮碗 · 喂食', act: 'feed', img: SCENE + 'prop-bowl.webp' },
  litterBox: { x: 43, y: 87, w: 70, h: 54, label: '猫砂盆 · 铲屎', act: 'litter', img: SCENE + 'prop-litter-box.webp' },
  bed:       { x: 29, y: 79, w: 92, h: 66, label: '软窝 · 睡觉', act: 'bed', img: SCENE + 'prop-bed.webp' },
  trough:    { x: 80, y: 87, w: 80, h: 54, label: '饮水槽 · 心情慢掉', act: 'trough', img: SCENE + 'prop-trough.webp' },
  hay:       { x: 62, y: 85, w: 74, h: 54, label: '草垛 · 休息角', act: 'hay', img: SCENE + 'prop-hay.webp' },
  windmill:  { x: 14, y: 62, w: 74, h: 112, label: '小风车', act: 'windmill', img: SCENE + 'windmill.webp' },
  tree:      { x: 89, y: 56, w: 88, h: 132, label: '苹果树', act: 'tree', img: SCENE + 'apple-tree.webp' },
};
/* 纯氛围小花小草（同套素材，不参与交互、不写存档） */
const SCATTER = [
  { art: 'flower-white',      x: 7,  y: 45, h: 34 },
  { art: 'tuft-a',            x: 20, y: 39, h: 24 },
  { art: 'flower-pink',       x: 34, y: 36, h: 30 },
  { art: 'tuft-b',            x: 50, y: 43, h: 22 },
  { art: 'flower-pink-grass', x: 70, y: 38, h: 34 },
  { art: 'tuft-big',          x: 84, y: 70, h: 34 },
  { art: 'mushroom',          x: 95, y: 64, h: 22 },
  { art: 'flower-white',      x: 57, y: 68, h: 26 },
];

const clampPos = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
function layout() {
  if (!farm.layout || typeof farm.layout !== 'object') farm.layout = { props: {}, animals: {} };
  farm.layout.props ||= {};
  farm.layout.animals ||= {};
  return farm.layout;
}
function propPos(id) {
  const def = DEFAULT_PROPS[id];
  const saved = layout().props[id];
  return {
    id,
    ...def,
    x: clampPos(saved?.x ?? def.x, 6, 94),
    y: clampPos(saved?.y ?? def.y, 38, 90),
  };
}
function rtOf(a) {
  let r = runtime.get(a.id);
  if (!r) { r = { state: '', until: 0, say: '', sayUntil: 0, pos: null }; runtime.set(a.id, r); }
  return r;
}
function visualState(a, wet = false) {
  const r = rtOf(a);
  if (r.state && Date.now() < r.until) return r.state;
  return animalStateOf(a, wet);
}
function setVisualState(a, state, ms = 2200, say = '') {
  const r = rtOf(a);
  r.state = state;
  r.until = Date.now() + ms;
  if (say) { r.say = say; r.sayUntil = Date.now() + Math.max(ms, 2000); }
  renderYard();
}
/* 地块分区：与 #yardPlotBar 严格对齐（左右各留 9% 给侧视栏杆），每块地内部再给每只动物分独立槽位 */
const YARD_PAD = 9;
function plotBounds(key) {
  const plots = farm.plots || [];
  const n = Math.max(1, plots.length);
  const idx = Math.max(0, plots.findIndex((p) => p.key === key));
  const span = (100 - YARD_PAD * 2) / n;
  return { idx, n, span, x0: YARD_PAD + idx * span, x1: YARD_PAD + (idx + 1) * span };
}
// 同种类聚在所属小围栏区域内，按真实贴图宽高分行装箱；雨天躲进顶棚覆盖区，始终防重叠
function animalSlots() {
  const yard = $('#yard');
  const W = Math.max(320, yard?.clientWidth || 900);
  const H = Math.max(320, yard?.clientHeight || 700);
  const imgH = imgHeightFor(W);
  // CSS 与排布计算共用同一个贴图高度，避免窄屏少算宽度导致动物重叠
  yard.style.setProperty('--imgH', `${imgH}px`);
  yard.style.setProperty('--roofH', `${Math.round(imgH * 1.375)}px`);
  const out = new Map();
  const gapX = 2.5, gapY = 6;
  const sizeOf = (a) => {
    const def = animalDef(a.kind);
    const sc = def?.scale || 0.6;
    const ratio = def?.size === 2 ? 1.75 : 1.65;
    return { w: (imgH * sc * ratio) / W * 100, h: (imgH * sc) / H * 100 };
  };
  const pack = (list, x0, y0, x1, y1) => {
    if (!list.length || x1 - x0 < 4) return;
    // 围栏很小时改用紧凑网格，仍按个数错开，不把多只动物叠到同一坐标
    if (y1 - y0 < 16 || x1 - x0 < 14) {
      const cols = Math.max(1, Math.min(list.length, Math.floor((x1 - x0) / 4)));
      const rows = Math.max(1, Math.ceil(list.length / cols));
      list.forEach((a, i) => {
        out.set(a.id, {
          x: x0 + 1 + ((i % cols) + 0.5) * ((x1 - x0 - 2) / cols),
          y: y1 - 1 - (Math.floor(i / cols) + 0.5) * ((y1 - y0 - 2) / rows),
        });
      });
      return;
    }
    const usableW = x1 - x0 - 2;
    let bottom = y1 - 2;
    let i = 0;
    while (i < list.length) {
      const row = [];
      let used = 0;
      while (i < list.length) {
        const a = list[i], s = sizeOf(a), need = s.w + (row.length ? gapX : 0);
        if (row.length && used + need > usableW) break;
        row.push(a); used += need; i++;
      }
      const rowH = Math.max(...row.map((a) => sizeOf(a).h)) + gapY;
      // 围栏被缩得很小时也不把动物甩到全局兜底网格：贴在围栏底边排，脚不越界
      if (bottom - rowH < y0) bottom = Math.max(y0 + 2, y1 - 1);
      let cur = x0 + 1 + (usableW - used) / 2;
      for (const a of row) {
        const s = sizeOf(a);
        out.set(a.id, { x: cur + s.w / 2, y: bottom });
        cur += s.w + gapX;
      }
      bottom -= rowH;
    }
  };
  const zs = zones();
  const groups = zs.map((z) => ({
    z, list: (farm.animals || []).filter((a) => (a.zone || `z-${a.kind}`) === z.id || (!a.zone && z.kind === a.kind)),
  }));
  const assigned = new Set(groups.flatMap((g) => g.list.map((a) => a.id)));
  const rest = (farm.animals || []).filter((a) => !assigned.has(a.id));
  if (rest.length) groups.push({ z: { x: 9, y: 42, w: 82, h: 34 }, list: rest });
  for (const g of groups) {
    const z = g.z;
    const x0 = Math.max(9, z.x), y0 = Math.max(42, z.y), x1 = Math.min(91, z.x + z.w), y1 = Math.min(76, z.y + z.h);
    if (weather === 'rain' && roofCover() > 0) {
      const cover = g.list.filter((a) => inCoverage(a, 'roof'));
      const wet = g.list.filter((a) => !inCoverage(a, 'roof'));
      const coverW = Math.max(12, Math.min(82, roofCover() / Math.max(1, totalPoints()) * 82));
      const cx = 50 - coverW / 2;
      pack(cover, cx, y0, cx + coverW, y1);
      if ((cx + coverW - x0) >= (x1 - cx)) pack(wet, x0, y0, cx, y1);
      else pack(wet, cx + coverW, y0, x1, y1);
    } else {
      pack(g.list, x0, y0, x1, y1);
    }
  }
  return out;
}
function animalSlot(a) {
  const s = animalSlots().get(a.id);
  if (s) return s;
  // 围栏装不下时的兜底网格：留在所属围栏内，绝不把动物甩到别处
  const z = zoneOf(a) || { x: 9, y: 42, w: 82, h: 34 };
  const key = a.zone || `z-${a.kind}`;
  const mates = (farm.animals || []).filter((x) => (x.zone || `z-${x.kind}`) === key);
  const i = Math.max(0, mates.indexOf(a));
  return {
    x: clampPos(z.x + 6 + (i % 5) * 12, 10, 90),
    y: clampPos(z.y + z.h - 4 - Math.floor(i / 5) * 8, 44, 74),
  };
}
// 每次进场先按当前小围栏把所有动物归位到各自槽位，退出再进不会叠在一起
function homeAnimals() {
  const L = layout();
  L.animals = {};
  for (const a of farm.animals || []) {
    const s = animalSlot(a);
    L.animals[a.id] = { x: Math.round(s.x * 10) / 10, y: Math.round(s.y * 10) / 10 };
    rtOf(a).pos = null;
  }
  syncData();
}
// 老存档里动物按地块/区域重新归位，升级到 v3 布局
function normalizeLayout() {
  const L = layout();
  if (L.v === 3) return;
  L.v = 3;
  L.animals = {};
  (farm.animals || []).forEach((a) => {
    const s = animalSlot(a);
    L.animals[a.id] = { x: Math.round(s.x * 10) / 10, y: Math.round(s.y * 10) / 10 };
  });
}
function animalPos(a, idx) {
  normalizeLayout();
  const slot = animalSlot(a);
  const r = rtOf(a);
  // 活动坐标只存在本次会话的内存里，不写回存档；退出再进一律回到所属栏位槽位
  if (r.pos && Number.isFinite(r.pos.x) && Number.isFinite(r.pos.y)
    && Math.hypot(r.pos.x - slot.x, r.pos.y - slot.y) < 6) return r.pos;
  return slot;
}
const wetOf = (a) => !!(a.wet || (weather === 'rain' && !inCoverage(a, 'roof')));
function nearestAnimal(id) {
  const p = propPos(id);
  const list = farm.animals || [];
  if (!list.length) return null;
  return list.reduce((best, a, idx) => {
    const q = animalPos(a, idx);
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    return !best || d < best.d ? { a, d } : best;
  }, null)?.a || null;
}

function renderScatter() {
  $('#yardScatter')?.replaceChildren(...SCATTER.map((s) => {
    const im = el('img');
    im.src = SCENE + s.art + '.webp';
    im.alt = '';
    im.style.left = `${s.x}%`;
    im.style.top = `${s.y}%`;
    im.style.setProperty('--sh', `${s.h}px`);
    return im;
  }));
}
/* 左右侧视栏杆：同一根栏杆立柱按「近大远小」沿纵深排布，配两道透视横木 */
const SIDE_POSTS = [
  { top: 0,  s: .46, left: 4.5 },
  { top: 18, s: .58, left: 3.4 },
  { top: 38, s: .72, left: 2.2 },
  { top: 60, s: .86, left: 1.0 },
  { top: 82, s: 1,   left: 0 },
];
const SIDE_RAILS = '<svg class="sideRails" viewBox="0 0 100 1000" preserveAspectRatio="none">' +
  '<polygon points="0,1000 14,1000 20,0 11,0" fill="#e8c68e" stroke="#4b2b1e" stroke-width="2"/>' +
  '<polygon points="28,1000 42,1000 38,0 28,0" fill="#f0d4a2" stroke="#4b2b1e" stroke-width="2"/></svg>';
function renderSideFences() {
  for (const id of ['#yardSideL', '#yardSideR']) {
    const box = $(id);
    if (!box) continue;
    box.innerHTML = SIDE_RAILS;
    for (const p of SIDE_POSTS) {
      const im = el('img', 'sidePost');
      im.src = SCENE + 'fence-post.webp';
      im.alt = '';
      im.style.top = `${p.top}%`;
      im.style.left = `${p.left}%`;
      im.style.setProperty('--s', String(p.s));
      box.append(im);
    }
  }
}
function propEl(p) {
  const d = el('div', `yardProp${p.act === 'feed' || p.act === 'litter' ? ' badge' : ''}`);
  d.dataset.prop = p.id;
  d.style.left = `${p.x}%`;
  d.style.top = `${p.y}%`;
  d.style.setProperty('--pw', `${p.w}px`);
  d.style.setProperty('--ph', `${p.h}px`);
  const im = el('img', 'propImg');
  im.src = p.img || SCENE + 'prop-hay.webp';
  im.alt = '';
  d.append(im);
  d.append(el('span', 'propLabel', p.label));
  return d;
}
function yardProps() {
  const ids = ['bowl', 'litterBox', 'bed'];
  for (const id of ['trough', 'hay', 'windmill']) if (facilityLevel(facilities(), id) > 0) ids.push(id);
  ids.push('tree');
  return ids.map((id) => {
    const p = propPos(id);
    const lv = facilityLevel(facilities(), id);
    if (lv > 0) {
      const scale = 1 + lv * 0.22; // 设施扩建只把同一座变大，不新增第二座
      p.w = Math.round(p.w * scale);
      p.h = Math.round(p.h * scale);
      p.label = `${p.label.split(' · ')[0]} · Lv.${lv} / 覆盖 ${facilityCover(facilities(), id)} 点`;
    }
    return p;
  });
}

function animalYardEl(a, idx) {
  const def = animalDef(a.kind);
  const wetNow = wetOf(a);
  const state = visualState(a, wetNow);
  const pos = animalPos(a, idx);
  const wrap = el('div', `yardAnimal${sel?.type === 'animal' && sel.id === a.id ? ' sel' : ''}`);
  wrap.dataset.id = a.id;
  wrap.style.left = `${pos.x}%`;
  wrap.style.top = `${pos.y}%`;
  wrap.style.setProperty('--scale', String(def?.scale || 1));
  wrap.style.setProperty('--aw', `${Math.round(52 * (def?.scale || 1))}px`);
  wrap.append(el('span', 'aura'));
  const img = el('img');
  img.src = artPath(animalStateArt(a.kind, a.variant, state) || animalArt(a.kind, a.variant));
  img.alt = a.name || def?.name || a.kind;
  const mood = animalMood(a, wetNow);
  const moodSuffix = ['安', '乐'].includes(mood.tag) ? '' : ` · ${mood.tag}`;
  const tag = el('div', 'nameTag', `${a.name || def?.name || a.kind}${wetNow ? ' · 湿' : ''}${moodSuffix}`);
  wrap.append(img, tag);
  const r = rtOf(a);
  if (r.say && Date.now() < r.sayUntil) wrap.append(el('div', 'moodBubble', r.say));
  const left = readyOutput(a);
  if (left > 0) wrap.append(el('span', 'ready', `可产出 ×${left}`));
  wrap.addEventListener('click', (e) => {
    e.stopPropagation();
    if (layoutMode) return;
    petAnimal(a);
    showPop(a);
  });
  return wrap;
}

function renderZones() {
  const layer = $('#yardZones');
  if (!layer) return;
  layer.replaceChildren(...zones().map((z) => {
    const d = el('div', 'yardZone');
    d.dataset.zone = z.id;
    d.style.left = `${z.x}%`;
    d.style.top = `${z.y}%`;
    d.style.width = `${z.w}%`;
    d.style.height = `${z.h}%`;
    d.append(el('span', 'zoneTag', z.kind ? `${animalDef(z.kind)?.name || z.kind}的小围栏` : '小动物区域'));
    const handle = el('span', 'zoneResize', '↘');
    handle.dataset.zoneResize = z.id;
    d.append(handle);
    return d;
  }));
}
function renderRoof() {
  const node = $('#yardRoof');
  if (!node) return;
  const lv = facilityLevel(facilities(), 'roof');
  if (!lv) { node.hidden = true; return; }
  node.hidden = false;
  const cover = roofCover();
  const w = Math.max(12, Math.min(82, cover / Math.max(1, totalPoints()) * 82));
  const x = clampPos(layout().props.roof?.x ?? 50, 9 + w / 2, 91 - w / 2);
  node.style.setProperty('--roofW', `${w}%`);
  node.style.left = `${x}%`;
  node.replaceChildren(el('span', 'roofTag', `☂ 遮雨顶棚 · 覆盖 ${cover} 点`));
}
function renderYard() {
  // 全农场已是一个统一的大院子：点空白不再锁定第几块地，也不再给地块画虚线框
  $('#yardPlotBar')?.replaceChildren();
  renderZones();
  renderRoof();
  $('#yardProps').replaceChildren(...yardProps().map(propEl));
  const animals = farm.animals || [];
  const nodes = animals.map(animalYardEl);
  const add = el('div', 'yardAdd', `＋ 领养 · ${usedPoints()}/${totalPoints()} 点 · ${animals.length}/${maxAnimals()} 只`);
  add.style.left = '50%';
  add.style.top = '90%';
  add.style.transform = 'translate(-50%, -100%)';
  add.addEventListener('click', (e) => {
    e.stopPropagation();
    tab = 'adopt';
    setSideCollapsed(false);
    render();
  });
  nodes.push(add);
  $('#yardAnimals').replaceChildren(...nodes);
  document.body.classList.toggle('layoutMode', layoutMode);
  $('#layoutBtn').classList.toggle('on', layoutMode);
  $('#layoutBtn').textContent = layoutMode ? '完成布置' : '布置院子';
  $('#resetLayoutBtn').hidden = !layoutMode;
}

function updateYardPositions() {
  const animals = farm.animals || [];
  for (const node of document.querySelectorAll('#yardAnimals .yardAnimal')) {
    const a = animals.find((x) => x.id === node.dataset.id);
    if (!a) continue;
    const idx = animals.indexOf(a);
    const pos = animalPos(a, idx);
    node.style.left = `${pos.x}%`;
    node.style.top = `${pos.y}%`;
    const wet = wetOf(a);
    const state = visualState(a, wet);
    const img = node.querySelector('img');
    const want = artPath(animalStateArt(a.kind, a.variant, state) || animalArt(a.kind, a.variant));
    if (img && img.getAttribute('src') !== want) img.src = want;
    const r = rtOf(a);
    const say = r.say && Date.now() < r.sayUntil ? r.say : '';
    const old = node.querySelector('.moodBubble');
    if (say && !old) node.append(el('div', 'moodBubble', say));
    else if (say && old) old.textContent = say;
    else if (!say && old) old.remove();
  }
}

// 院子主界面直接互动：碰到小动物直接摸摸变开心，不弹手势窗、不打断视线
const petCooldown = new Map();
function petHeart(a) {
  const fx = $('#yardFx');
  if (!fx) return;
  const pos = animalPos(a, (farm.animals || []).indexOf(a));
  for (let i = 0; i < 2; i++) {
    const h = el('span', 'petHeart', i ? '♡' : '♥');
    h.style.left = `${pos.x + (i ? 5 : -5)}%`;
    h.style.top = `${pos.y - 12 + i * 3}%`;
    h.style.animationDelay = `${i * 120}ms`;
    fx.append(h);
    setTimeout(() => h.remove(), 1100);
  }
}
function petAnimal(a) {
  if (!a || !animalById(a.id)) return;
  const now = Date.now();
  if (now - (petCooldown.get(a.id) || 0) < 900) return;
  petCooldown.set(a.id, now);
  finishAction(a, 'pet', true);
  setVisualState(a, 'happy', 2200, '嘿嘿，好开心');
  petHeart(a);
  setTimeout(updateYardPositions, 2300);
}
function hidePop() {
  const p = $('#yardPop');
  if (p) { p.hidden = true; p.replaceChildren(); }
}
// 点小动物：默认已经摸过了，再浮出贴身的小动作条（喂 / 铲屎 / 陪它玩 / 洗澡 …）
function showPop(a) {
  const p = $('#yardPop');
  if (!p || !a) return;
  const def = animalDef(a.kind);
  const ids = [...(def?.care || [])].sort((x, y) => {
    const order = ['pet', 'feed_cat', 'feed_grass', 'litter', 'play', 'wash'];
    return order.indexOf(x) - order.indexOf(y);
  }).slice(0, 5);
  p.replaceChildren(el('span', 'popName', `${a.name || def?.name || a.kind}：`));
  for (const id of ids) {
    const d = actionDef(id);
    if (!d) continue;
    const lack = Object.entries(d.cost || {}).some(([g, n]) => goodsOf(g) < n);
    const cls = id === 'pet' ? 'primary' : id === 'play' || id === 'wash' ? 'green' : '';
    const b = btn(lack ? `${d.name}·缺` : d.name, cls, () => {
      hidePop();
      if (lack) { toast('耗材不够啦，去仓库赚一点或补货吧！'); return; }
      if (id === 'pet') petAnimal(a); else doAction(a, id);
    });
    p.append(b);
  }
  const pos = animalPos(a, (farm.animals || []).indexOf(a));
  const H = $('#yard').clientHeight || 700;
  p.style.left = `${clampPos(pos.x, 26, 74)}%`;
  p.style.top = `${Math.max(6, pos.y - (H > 500 ? 30 : 38))}%`;
  p.hidden = false;
}
function bindPetTouch() {
  const yard = $('#yard');
  let touching = false;
  const hit = (e) => {
    if (layoutMode) return;
    if (e.target.closest?.('#yardTools, #yardPlotBar, #yardPop, #yardProps')) return;
    const node = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.yardAnimal');
    if (!node) return;
    const a = (farm.animals || []).find((x) => x.id === node.dataset.id);
    if (a) petAnimal(a);
  };
  yard.addEventListener('pointerdown', (e) => {
    touching = true;
    if (e.target.closest?.('#yardPop, #yardTools, #yardPlotBar, #yardProps')) return;
    const node = e.target.closest?.('.yardAnimal');
    if (!node) { hidePop(); return; }
    const a = (farm.animals || []).find((x) => x.id === node.dataset.id);
    if (a) { petAnimal(a); showPop(a); }
  });
  yard.addEventListener('pointermove', (e) => { if (touching) hit(e); });
  window.addEventListener('pointerup', () => { touching = false; });
  window.addEventListener('pointercancel', () => { touching = false; });
}
const feedActionOfKind = (kind) => (animalDef(kind)?.care || []).find((x) => x.startsWith('feed_')) || 'feed_grass';
function propInteract(id) {
  const chosen = sel?.type === 'animal' ? animalById(sel.id) : null;
  const target = chosen || nearestAnimal(id) || (farm.animals || [])[0];
  if (id === 'bowl') {
    if (!target) { toast('先领养一只小动物吧～'); return; }
    sel = { type: 'animal', id: target.id }; adopt = null; tab = 'care'; renderPanel();
    doAction(target, feedActionOfKind(target.kind));
  } else if (id === 'litterBox') {
    // 猫砂盆只给猫用并产干净猫砂；其他动物走各自的铲屎动作，不会白产猫砂
    const cat = (farm.animals || []).find((a) => a.kind === 'cat');
    const who = cat || target;
    if (!who) { toast('还没有小动物需要铲屎哦～'); return; }
    const act = cat ? 'litter' : scoopActionOfKind(who.kind);
    sel = { type: 'animal', id: who.id }; adopt = null; tab = 'care'; renderPanel();
    doAction(who, act);
  } else if (id === 'bed') {
    if (!target) { toast('先领养一只小动物吧～'); return; }
    setVisualState(target, 'sleep', 5000);
    toast(`${target.name || animalDef(target.kind)?.name}钻进软窝打盹啦～ Zzz`);
  } else if (id === 'hay') {
    if (!target) { toast('先领养一只小动物吧～'); return; }
    setVisualState(target, 'eat', 2600);
    toast(`${target.name || animalDef(target.kind)?.name}在草垛边吃得好香～`);
  } else if (id === 'trough') {
    toast('饮水槽让小动物心情掉得慢一点，可以在「布置院子」里挪位置');
  } else {
    toast('这处风景可以在「布置院子」里拖动摆放');
  }
}

// 布置模式：20px（≈1%）吸附，越界或压住动物回弹；顶棚可挪到另一块地
function hitsAnimal(x, y) {
  return (farm.animals || []).some((a, idx) => {
    const q = animalPos(a, idx);
    return Math.hypot(q.x - x, (q.y - 10) - y) < 9;
  });
}
function propIndexAt(x) {
  const n = Math.max(1, (farm.plots || []).length);
  return Math.min(n - 1, Math.max(0, Math.floor((x - 3) / (94 / n))));
}
function migrateTrough(x) {
  // 饮水槽不再绑定地块：全农场只有一座，覆盖能力由设施档位决定，只保存自身位置
  layout().props.trough = { ...propPos('trough'), x: clampPos(x, 6, 94) };
}
function moveRoofTo(keyOrX) {
  // 兼容旧测试传地块 key；新玩法按顶棚中心百分比移动唯一一座顶棚
  let x = Number(keyOrX);
  if (!Number.isFinite(x)) {
    const b = plotBounds(keyOrX);
    x = (b.x0 + b.x1) / 2;
  }
  const w = Math.max(12, Math.min(82, roofCover() / Math.max(1, totalPoints()) * 82));
  layout().props.roof = { x: Math.round(clampPos(x, 9 + w / 2, 91 - w / 2)) };
  if (weather === 'rain') for (const a of farm.animals || []) a.wet = !inCoverage(a, 'roof');
  syncData();
  render();
  toast('顶棚挪过去啦，现在保护那一处的小动物～');
}
function bindLayout() {
  const props = $('#yardProps');
  let drag = null;
  props.addEventListener('pointerdown', (e) => {
    if (!layoutMode) return;
    const node = e.target.closest('.yardProp');
    if (!node) return;
    e.preventDefault();
    const id = node.dataset.prop;
    const rect = $('#yard').getBoundingClientRect();
    drag = { id, node, rect, sx: e.clientX, sy: e.clientY, orig: propPos(id), x: 0, y: 0, bad: false };
    drag.x = drag.orig.x; drag.y = drag.orig.y;
    node.classList.add('dragging');
    try { props.setPointerCapture(e.pointerId); } catch {}
  });
  props.addEventListener('pointermove', (e) => {
    if (!drag) return;
    e.preventDefault();
    const x = drag.orig.x + (e.clientX - drag.sx) / drag.rect.width * 100;
    const y = drag.orig.y + (e.clientY - drag.sy) / drag.rect.height * 100;
    drag.x = Math.round(clampPos(x, 6, 94));
    drag.y = Math.round(clampPos(y, 38, 90));
    drag.bad = hitsAnimal(drag.x, drag.y);
    drag.node.style.left = `${drag.x}%`;
    drag.node.style.top = `${drag.y}%`;
    drag.node.classList.toggle('invalid', drag.bad);
  });
  const end = () => {
    if (!drag) return;
    const { id, node, x, y, bad, orig } = drag;
    drag = null;
    node.classList.remove('dragging', 'invalid');
    if (bad) {
      node.style.left = `${orig.x}%`; node.style.top = `${orig.y}%`;
      toast('这里压到小动物了，换一处吧');
      return;
    }
    layout().props[id] = { x, y };
    if (id === 'trough') migrateTrough(x);
    syncData();
    renderYard();
    toast('位置已保存 ✓');
  };
  props.addEventListener('pointerup', end);
  props.addEventListener('pointercancel', end);
  props.addEventListener('click', (e) => {
    if (layoutMode) return;
    const node = e.target.closest('.yardProp');
    if (node) propInteract(node.dataset.prop);
  });
  // 布局模式：拖动/缩放小围栏区域，拖动单座顶棚
  const zLayer = $('#yardZones');
  let zDrag = null;
  zLayer.addEventListener('pointerdown', (e) => {
    if (!layoutMode) return;
    const node = e.target.closest('.yardZone');
    if (!node) return;
    e.preventDefault();
    const z = zones().find((x) => x.id === node.dataset.zone);
    if (!z) return;
    const rect = $('#yard').getBoundingClientRect();
    zDrag = { node, z, rect, sx: e.clientX, sy: e.clientY, orig: { ...z }, resize: !!e.target.closest('.zoneResize') };
    try { zLayer.setPointerCapture(e.pointerId); } catch {}
  });
  zLayer.addEventListener('pointermove', (e) => {
    if (!zDrag) return;
    e.preventDefault();
    const dx = (e.clientX - zDrag.sx) / zDrag.rect.width * 100;
    const dy = (e.clientY - zDrag.sy) / zDrag.rect.height * 100;
    const o = zDrag.orig;
    if (zDrag.resize) {
      zDrag.z.w = Math.round(Math.max(20, Math.min(91 - o.x, o.w + dx)));
      zDrag.z.h = Math.round(Math.max(18, Math.min(76 - o.y, o.h + dy)));
    } else {
      zDrag.z.x = Math.round(Math.max(9, Math.min(91 - o.w, o.x + dx)));
      zDrag.z.y = Math.round(Math.max(42, Math.min(76 - o.h, o.y + dy)));
    }
    zDrag.node.style.left = `${zDrag.z.x}%`;
    zDrag.node.style.top = `${zDrag.z.y}%`;
    zDrag.node.style.width = `${zDrag.z.w}%`;
    zDrag.node.style.height = `${zDrag.z.h}%`;
  });
  const zEnd = () => {
    if (!zDrag) return;
    zDrag = null;
    syncData();
    renderYard();
    toast('小围栏位置已保存 ✓');
  };
  zLayer.addEventListener('pointerup', zEnd);
  zLayer.addEventListener('pointercancel', zEnd);
  const roof = $('#yardRoof');
  let rDrag = null;
  roof.addEventListener('pointerdown', (e) => {
    if (!layoutMode) return;
    e.preventDefault();
    const rect = $('#yard').getBoundingClientRect();
    const w = Math.max(12, Math.min(82, roofCover() / Math.max(1, totalPoints()) * 82));
    rDrag = { rect, w, sx: e.clientX, orig: clampPos(layout().props.roof?.x ?? 50, 9 + w / 2, 91 - w / 2) };
    try { roof.setPointerCapture(e.pointerId); } catch {}
  });
  roof.addEventListener('pointermove', (e) => {
    if (!rDrag) return;
    e.preventDefault();
    const x = clampPos(rDrag.orig + (e.clientX - rDrag.sx) / rDrag.rect.width * 100, 9 + rDrag.w / 2, 91 - rDrag.w / 2);
    roof.style.left = `${x}%`;
    rDrag.x = Math.round(x);
  });
  const rEnd = () => {
    if (!rDrag) return;
    if (Number.isFinite(rDrag.x)) layout().props.roof = { x: rDrag.x };
    rDrag = null;
    syncData();
    renderYard();
    toast('顶棚位置已保存 ✓');
  };
  roof.addEventListener('pointerup', rEnd);
  roof.addEventListener('pointercancel', rEnd);
}

function setSideCollapsed(v) {
  sideCollapsed = !!v;
  $('#main').classList.toggle('side-collapsed', sideCollapsed);
  $('#sideToggle').textContent = sideCollapsed ? '展开照顾栏' : '收起照顾栏';
}
function toggleLayout(v) {
  layoutMode = v === undefined ? !layoutMode : !!v;
  renderYard();
}

// 小动物自主行为：只在自己地块的槽位附近漫步，下雨时自动走进本块地的雨棚下躲避
let stepCount = 0;
const hashNum = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
};
const phaseOf = () => Math.floor(Date.now() / (5 * 60000)); // 5 分钟一个状态相位片
const familiarHours = (a) => (Date.now() - (a.bornAt || a.lastTick || Date.now())) / 3600000;
// 进入农场立刻编排一次状态：真实需求优先，其余按相位错开，保证同时能看到吃、睡、开心、站立
function enterStateSync() {
  const now = Date.now();
  const ph = phaseOf();
  (farm.animals || []).forEach((a, idx) => {
    const r = rtOf(a);
    const wet = wetOf(a);
    let state = '';
    const pool = ['eat', 'sleep', 'happy', '', 'sleep', ''];
    if (wet || clamp100(a.clean) < 25) state = 'sad';
    else if (clamp100(a.full) < 40) state = 'eat';
    else if (clamp100(a.mood) < 30) state = 'sleep';
    else state = pool[(idx + Math.floor(hashNum(`${a.id}:${ph}`) * pool.length)) % pool.length];
    r.state = state;
    r.phase = ph;
    r.until = now + 7000 + Math.round(hashNum(`${a.id}:u:${ph}`) * 8000);
  });
  updateYardPositions();
}
function stepAnimals() {
  if (!farm.animals?.length) return;
  normalizeLayout();
  const now = Date.now();
  const ph = phaseOf();
  farm.animals.forEach((a, idx) => {
    const r = rtOf(a);
    const pos = animalPos(a, idx);
    const slot = animalSlot(a);
    const wet = wetOf(a);
    const sheltered = weather === 'rain' && roofCover() > 0 && inCoverage(a, 'roof');
    // 临时行为态（点食盆 / 洗澡 / 抚摸 / 打盹）到期后必须清零计时器，否则状态机从此卡死
    const temp = !!(r.state && now < r.until);
    if (r.state && now >= r.until) { r.state = ''; r.until = 0; }
    // 熟悉度 + 本次停留时长：刚进场各回栏位站定，停留一会儿才在所属栏位内小幅活动，始终不重叠
    const fam = familiarHours(a);
    const stayMin = (now - sessionStart) / 60000;
    const settled = stayMin < 1 ? 0 : Math.min(1, (stayMin - 1) / 2);
    const roam = settled * (fam < 2 ? 0 : fam < 12 ? 0.6 : 1.0);
    const beat = `${Math.floor(now / 16000)}:${stepCount % 10}`;
    let tx = slot.x + (hashNum(`${a.id}:x:${beat}`) - .5) * roam;
    let ty = slot.y + (hashNum(`${a.id}:y:${beat}`) - .5) * roam * 0.8;
    if (!temp) {
      const pool = ['eat', 'sleep', 'happy', '', 'sleep', ''];
      const pick = pool[(idx + Math.floor(hashNum(`${a.id}:${ph}:${Math.floor(now / 12000)}`) * pool.length)) % pool.length];
      if (wet || clamp100(a.clean) < 25) { r.state = 'sad'; r.until = now + 10000; }
      else if (clamp100(a.full) < 40) {
        const p = propPos('bowl');
        tx = clampPos(slot.x + (p.x - slot.x) * .12, 12, 88);
        r.state = 'eat'; r.until = now + 8000;
      } else if (clamp100(a.mood) < 30) { r.state = 'sleep'; r.until = now + 9000; }
      else if (sheltered && pick === 'eat') { r.state = 'sleep'; r.until = now + 8000; }
      else { r.state = pick; r.until = now + 8000 + Math.round(hashNum(`${a.id}:d:${ph}`) * 6000); }
      r.phase = ph;
    }
    const nx = clampPos(pos.x + (tx - pos.x) * .18, slot.x - 1.0, slot.x + 1.0);
    const ny = clampPos(pos.y + (ty - pos.y) * .18, slot.y - 1.0, slot.y + 1.0);
    r.pos = { x: Math.round(nx * 10) / 10, y: Math.round(ny * 10) / 10 };
  });
  stepCount++;
  if (stepCount % 6 === 0) syncData();
  updateYardPositions();
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
function btn(text, cls, fn, disabled = false) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.disabled = disabled;
  b.onclick = fn;
  return b;
}

function dailyCard() {
  const d = dailySync();
  const card = el('div', 'card dailyCard');
  const head = el('div', 'dailyHead');
  head.append(el('b', '', '今日照顾目标'));
  head.append(el('small', '', `已认真照顾 ${Number(farm.careDays) || 0} 天`));
  card.append(head);
  for (const g of FARM_DAILY_GOALS) {
    const got = (d.claimed || []).includes(g.id);
    const prog = goalProgress(d, g.id);
    const row = el('div', 'goalRow');
    const txt = el('div', 'txt');
    txt.append(el('b', '', g.name));
    txt.append(el('small', '', `${Math.min(prog, g.target)}/${g.target}`));
    row.append(txt);
    row.append(btn(got ? '已领 ✓' : prog >= g.target ? `领 ★${g.reward}` : '进行中',
      got ? 'soft' : prog >= g.target ? 'green' : 'soft',
      () => claimGoal(g.id), got || prog < g.target));
    card.append(row);
  }
  return card;
}

function renderPanel() {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  const p = $('#panel');
  p.replaceChildren();
  if (tab === 'overview') renderOverview(p);
  else if (tab === 'care') renderCare(p);
  else if (tab === 'facilities') renderFacilities(p);
  else if (tab === 'adopt') renderAdopt(p);
  else if (tab === 'store') renderStore(p);
}
function cycleState() {
  const c = farm.cycle || newCycle();
  if (c.key !== cycleKey()) return { key: cycleKey(), fed: false, washed: false, scooped: false, paid: false };
  return c;
}
function markCycle(kind) {
  const c = { ...cycleState() };
  c.key = cycleKey();
  c[kind] = true;
  farm.cycle = c;
}
function renderOverview(p) {
  const P = usedPoints(), T = totalPoints(), N = (farm.animals || []).length, M = maxAnimals();
  const c = cycleState();
  const card = el('div', 'card');
  card.append(el('h3', '', '农场总览'));
  const grid = el('div', 'statGrid');
  const stat = (b, s) => { const d = el('div', 'statBox'); d.append(el('b', '', b), el('small', '', s)); return d; };
  grid.append(
    stat(`${P}/${T} 点`, `容量池 · ${(farm.plots || []).length}/${FARM_MAX_PLOTS} 块地`),
    stat(`${N}/${M} 只`, `屏幕可显示 · 超出需转让`),
  );
  card.append(grid);
  card.append(el('p', '', '每块地给整个农场 +12 点，喂/洗/铲屎全部完成才算一次完整照顾。'));
  const steps = el('div', 'careSteps');
  [['fed', '🚚 喂'], ['washed', '🚿 洗'], ['scooped', '🗑 铲屎']].forEach(([k, t]) => {
    const s = el('span', c[k] ? 'done' : '', `${c[k] ? '✓ ' : ''}${t}`);
    steps.append(s);
  });
  card.append(steps);
  const out = theoreticalOutput(), pay = carePayOf(P, out), restock = restockUnitsOf(P);
  const line = el('div', 'payLine', P
    ? `本轮完整照顾：报酬 ★${pay} + 产出 ★${out} − 补货 ★${restock} = 净 ★${targetCareNetOf(P)}（只收产物仅 ★${out}）`
    : '领养小动物后解锁每轮 30~50★ 完整照顾收益');
  card.append(line);
  p.append(card);
  const cov = el('div', 'card');
  cov.append(el('h3', '', '设施覆盖 · 按体型点数'));
  for (const def of Object.values(FARM_FACILITIES)) {
    const cover = facilityCover(facilities(), def.id);
    const row = el('div', 'coverBar');
    row.append(el('span', '', `${def.icon} ${def.name}`));
    const bar = el('i');
    const fill = el('b', cover < P ? 'short' : '');
    fill.style.width = `${Math.min(100, T ? Math.round(cover / T * 100) : 0)}%`;
    bar.append(fill);
    row.append(bar, el('em', '', cover < P ? `${cover}/${P} 点` : `${cover} 点 ✓`));
    cov.append(row);
  }
  cov.append(btn('去扩建设施 ›', 'soft', () => { tab = 'facilities'; render(); }));
  p.append(cov);
  p.append(dispatchCard());
  p.append(collectCard());
}
function renderFacilities(p) {
  const card = el('div', 'card');
  card.append(el('h3', '', '农场设施'));
  card.append(el('p', '', `每类设施全农场只有一座，扩建会让它变大、覆盖更多体型点数。当前饲养 ${usedPoints()} 点 / 容量 ${totalPoints()} 点。`));
  for (const def of Object.values(FARM_FACILITIES)) {
    const lv = facilityLevel(facilities(), def.id);
    const cover = facilityCover(facilities(), def.id);
    const next = facilityNextTier(facilities(), def.id);
    const row = el('div', 'item');
    row.append(el('div', 'ico', def.icon));
    const t = el('div', 'txt');
    t.append(el('b', '', `${def.name}${lv ? ` · Lv.${lv}` : ' · 未建'}`));
    t.append(el('small', '', `${def.desc} 当前覆盖 ${cover} 点${cover < usedPoints() ? `，还差 ${usedPoints() - cover} 点` : ''}`));
    row.append(t);
    row.append(btn(next ? `扩至 ${next.cover} 点 · ★${next.price}` : '已满级', next ? 'primary' : 'soft',
      () => upgradeFacility(def.id), !next || stars < next.price));
    card.append(row);
  }
  p.append(card);
  const zc = el('div', 'card');
  zc.append(el('h3', '', '小围栏区域'));
  zc.append(el('p', '', '同类动物默认聚在自己的小围栏里。点「布置院子」可拖动区域、拖右下角调整大小，位置会自动保存。'));
  for (const z of zones()) {
    const n = (farm.animals || []).filter((a) => (a.zone || `z-${a.kind}`) === z.id).length;
    const row = el('div', 'item');
    row.append(el('div', 'ico', animalDef(z.kind)?.name?.slice(-1) || '栏'));
    const t = el('div', 'txt');
    t.append(el('b', '', z.kind ? `${animalDef(z.kind)?.name || z.kind}的小围栏` : '小动物区域'));
    t.append(el('small', '', `${n} 只小动物 · 宽 ${z.w}% × 高 ${z.h}%`));
    row.append(t);
    row.append(btn('移除', 'sellBtn', () => {
      const idx = zones().findIndex((x) => x.id === z.id);
      if (idx >= 0) zones().splice(idx, 1);
      for (const a of farm.animals || []) if (a.zone === z.id) a.zone = '';
      syncData(); render();
    }));
    zc.append(row);
  }
  const kinds = [...new Set((farm.animals || []).map((a) => a.kind))];
  const addable = Object.keys(FARM_ANIMALS).filter((k) => !zones().some((z) => z.kind === k));
  if (addable.length) {
    const row = el('div', 'row');
    for (const k of addable.slice(0, 4)) {
      row.append(btn(`＋ ${FARM_ANIMALS[k].name}围栏`, 'green', () => {
        const i = zones().length;
        zones().push({ id: `z-${k}`, kind: k, x: Math.round(9 + (82 / (i + 1)) * i + 1), y: 42, w: Math.round(82 / (i + 1) - 2), h: 34 });
        for (const a of farm.animals || []) if (a.kind === k && !a.zone) a.zone = `z-${k}`;
        syncData(); render();
      }));
    }
    zc.append(row);
  }
  p.append(zc);
}

function renderCare(p) {
  if (adopt) { renderAdopt(p); return; }
  p.append(dispatchCard());
  p.append(collectCard());
  p.append(dailyCard());
  const a = sel?.type === 'animal' ? animalById(sel.id) : null;
  if (!a) {
    const card = el('div', 'card');
    card.append(el('h3', '', '照顾小动物'));
    card.append(el('p', '', '院子里可直接摸摸小动物、点食盆喂食、点猫砂盆铲屎；这里能看到饱腹/清洁/心情/亲密度数值和全部照顾动作。'));
    const list = el('div');
    for (const x of farm.animals || []) {
      const def = animalDef(x.kind);
      const r = el('div', 'item');
      r.append(el('div', 'ico', def?.name?.slice(-1) || '宠'));
      const t = el('div', 'txt');
      t.append(el('b', '', x.name || def?.name || x.kind));
      t.append(el('small', '', `每 2 小时产出 · 当前可收 ${readyOutput(x)} 份`));
      r.append(t, btn('照顾', 'green', () => { sel = { type: 'animal', id: x.id }; render(); }));
      list.append(r);
    }
    card.append(list);
    p.append(card);
    return;
  }
  const def = animalDef(a.kind);
  const card = el('div', 'card');
  const head = el('div', 'row');
  head.style.cssText = 'align-items:center;flex-wrap:nowrap;';
  const img = el('img');
  const wetHead = wetOf(a);
  img.src = artPath(animalStateArt(a.kind, a.variant, animalStateOf(a, wetHead)) || animalArt(a.kind, a.variant));
  img.style.cssText = 'height:72px;width:auto;max-width:80px;object-fit:contain;flex:none;';
  const title = el('div', 'txt');
  title.style.cssText = 'flex:1;';
  title.append(el('b', '', a.name || def?.name || a.kind));
  const vname = def?.variants?.find((v) => v.id === a.variant)?.name;
  const z = zoneOf(a);
  title.append(el('small', '', `${vname ? vname + ' · ' : ''}占 ${capLabel(def?.cap)} · ${z?.kind ? `${animalDef(z.kind)?.name || z.kind}的小围栏` : '公共区域'}`));
  head.append(img, title);
  card.append(head);
  const bars = el('div', 'bars');
  [['饱腹', a.full], ['清洁', a.clean], ['心情', a.mood]].forEach(([label, v]) => {
    const row = el('div', 'bar');
    row.append(el('span', '', label));
    const track = el('i');
    const fill = el('b');
    fill.style.width = `${clamp(v)}%`;
    if (clamp(v) < 30) fill.className = 'low';
    track.append(fill);
    row.append(track);
    bars.append(row);
  });
  const lv = bondLevel(a.bond);
  const moodNow = animalMood(a, wetOf(a));
  const bRow = el('div', 'bar');
  bRow.append(el('span', '', '亲密'));
  const bTrack = el('i');
  const bFill = el('b');
  bFill.style.width = `${Math.round(bondOf(a))}%`;
  bTrack.append(bFill);
  bRow.append(bTrack);
  bars.append(bRow);
  card.append(bars);
  const bondLine = el('div', 'bondLine');
  bondLine.append(el('b', '', `Lv.${lv.level} ${lv.name}`));
  bondLine.append(el('span', '', `${Math.round(bondOf(a))}/100 · ${moodNow.line}`));
  card.append(bondLine);
  const h = def?.harvest;
  if (h) {
    const gd = goodDef(h.good);
    card.append(el('span', 'badgeLine', `每 2 小时产出 ${gd?.name || h.good} · 饱腹 ≥ 60、清洁 ≥ 40 且未淋雨才产出`));
  }
  p.append(card);

  const actCard = el('div', 'card');
  actCard.append(el('h3', '', '今天想做什么？'));
  const actions = [...(def?.care || [])];
  if (a.wet && !actions.includes('dry')) actions.push('dry');
  for (const id of actions) {
    const d = actionDef(id);
    if (!d) continue;
    const costText = Object.entries(d.cost || {}).map(([g, n]) => `${goodDef(g)?.icon || ''}${goodDef(g)?.name || g}×${n}`).join(' ');
    const earnText = Object.entries(d.earn || {}).map(([g, n]) => `赚 ${goodDef(g)?.icon || ''}${goodDef(g)?.name || g}×${n}`).join(' ');
    const note = [costText ? `用 ${costText}` : '', earnText, h ? '产出每 2 小时统一结算' : ''].filter(Boolean).join(' · ');
    const row = el('div', 'item');
    const t = el('div', 'txt');
    t.append(el('b', '', d.name));
    t.append(el('small', '', note || '轻柔照顾一下'));
    row.append(t);
    const lack = Object.entries(d.cost || {}).some(([g, n]) => goodsOf(g) < n);
    row.append(btn(lack ? '缺耗材' : '开始', lack ? 'soft' : 'primary', () => {
      if (lack) { tab = 'store'; render(); toast('耗材不够啦，去仓库赚一点或补货吧！'); return; }
      if (id === 'pet') { petAnimal(a); return; }
      doAction(a, id);
    }, lack));
    actCard.append(row);
  }
  actCard.append(el('p', 'hint', '照着提示拖一拖、划一划、按一按就能完成；实在不方便也可以点「直接完成」。'));
  p.append(actCard);
}

function renderAdopt(p) {
  const P = usedPoints(), T = totalPoints(), N = (farm.animals || []).length, M = maxAnimals();
  if (swapFrom && !animalById(swapFrom)) swapFrom = null;
  const swap = swapFrom ? animalById(swapFrom) : null;
  const card = el('div', 'card');
  card.append(el('h3', '', '领养与转让'));
  card.append(el('p', '', `全农场容量池 ${P}/${T} 点（${(farm.plots || []).length}/${FARM_MAX_PLOTS} 块地），屏幕可显示 ${N}/${M} 只。屏幕放不下时可转让旧动物换养新动物，转让返还 60% 星星。`));
  if (swap) {
    const credit = sellPriceOf(swap.kind);
    const sc = el('div', 'payLine', `正在以旧换新：转让 ${swap.name || animalDef(swap.kind)?.name} 抵 ★${credit}，选下面的新动物直接补差价。`);
    card.append(sc);
    card.append(btn('取消以旧换新', 'soft', () => { swapFrom = null; render(); }));
  }
  const list = el('div');
  for (const d of Object.values(FARM_ANIMALS)) {
    const credit = swap ? sellPriceOf(swap.kind) : 0;
    const need = Math.max(0, d.price - credit);
    const ok = canAdopt(d.id, swapFrom) && stars >= need;
    const opt = el('button', `animalOpt${adopt?.kind === d.id ? ' primary' : ''}`);
    opt.type = 'button';
    opt.disabled = !ok;
    const img = el('img');
    img.src = artPath(animalArt(d.id, adopt?.kind === d.id ? adopt.variant : d.variants?.[0]?.id));
    const t = el('div', 'txt');
    const note = !canAdopt(d.id, swapFrom) ? ' · 容量或屏幕位不够，先转让一只' : stars < need ? ' · 星星不够' : credit ? ` · 抵 ★${credit} 后补 ★${need}` : '';
    t.append(el('b', '', `${d.name} · ★${d.price}`));
    t.append(el('small', '', `占 ${d.cap} 点 · 每 2 小时产出 · 转让返 ★${sellPriceOf(d.id)}${note}`));
    opt.append(img, t);
    opt.onclick = () => { adopt = { kind: d.id, variant: d.variants?.[0]?.id, plot: farm.plots?.[0]?.key || '', slot: 0 }; render(); };
    list.append(opt);
  }
  card.append(list);
  const def = adopt ? animalDef(adopt.kind) : null;
  if (def?.variants?.length) {
    const vs = el('div', 'variants');
    for (const v of def.variants) vs.append(btn(v.name, v.id === adopt.variant ? 'primary' : 'soft', () => { adopt.variant = v.id; render(); }));
    card.append(vs);
  }
  if (adopt) {
    const credit = swap ? sellPriceOf(swap.kind) : 0;
    const need = Math.max(0, def.price - credit);
    card.append(btn(`领养 ${def.name} · ★${need}${credit ? `（已抵 ★${credit}）` : ''}`, 'green', () => adoptAnimal(), !canAdopt(def.id, swapFrom) || stars < need));
    card.append(btn('先不领了', 'soft', () => { adopt = null; render(); }));
  }
  p.append(card);
  const mine = el('div', 'card');
  mine.append(el('h3', '', '转让小动物'));
  mine.append(el('p', '', '不想养了就转让回小镇，释放点数与屏幕位；也可以点「换养」直接挑新动物。'));
  for (const a of farm.animals || []) {
    const d = animalDef(a.kind);
    const row = el('div', 'item');
    row.append(el('div', 'ico', d?.name?.slice(-1) || '宠'));
    const t = el('div', 'txt');
    t.append(el('b', '', a.name || d?.name || a.kind));
    t.append(el('small', '', `${d?.name || a.kind} · 占 ${d?.cap || 4} 点 · 转让返 ★${sellPriceOf(a.kind)}`));
    row.append(t);
    row.append(btn('换养', 'soft', () => { swapFrom = a.id; adopt = null; tab = 'adopt'; render(); }));
    row.append(btn(`卖 ★${sellPriceOf(a.kind)}`, 'sellBtn', () => sellAnimal(a.id)));
    mine.append(row);
  }
  p.append(mine);
}

function renderStore(p) {
  const card = el('div', 'card');
  card.append(el('h3', '', '农场仓库 · 补货与兑换'));
  const need = feedNeed();
  const feedTxt = Object.entries(need).map(([g, n]) => `${goodDef(g)?.name || g} ×${n}`).join('、') || '无需饲料';
  card.append(el('p', '', `先在这里用星星补饲料（★1/份），再派翻斗车把 4 小时的量（${feedTxt}）一次送进院子；也可以做小任务赚物资（每种每天最多 3 次），产出可随时折星。`));
  const dispatchCardEl = el('div', 'storeDispatch');
  dispatchCardEl.append(btn('派翻斗车送粮 · 补 4h + 喂', 'primary', () => dispatchNow('dump'),
    !!dispatching || !farm.animals?.length || dispatchMissing(dispatchPlan('dump')).length > 0));
  card.append(dispatchCardEl);
  for (const g of Object.values(FARM_GOODS)) {
    const row = el('div', 'item');
    row.append(el('div', 'ico', g.icon));
    const t = el('div', 'txt');
    t.append(el('b', '', `${g.name} × ${goodsOf(g.id)}`));
    t.append(el('small', '', g.sell > 0 ? `产出 · 可兑换 ★${g.sell}/个` : `饲料 · ★${g.buy}/份 · 4h 需 ${need[g.id] || 0} 份`));
    row.append(t);
    if (g.buy > 0) {
      const lack = Math.max(0, (need[g.id] || 0) - goodsOf(g.id));
      if (lack > 0) row.append(btn(`补够 ×${lack} · ★${lack * g.buy}`, 'primary', () => buyGood(g.id, lack), stars < lack * g.buy));
      row.append(btn(`买 1 份 · ★${g.buy}`, 'soft', () => buyGood(g.id, 1), stars < g.buy));
      const earned = Number(farm.daily?.earn?.[g.id]) || 0;
      row.append(btn(earned >= 3 ? '今日已满' : '赚一点', '', () => earnGood(g.id), earned >= 3));
    } else if (g.sell > 0) {
      row.append(btn(`兑换 ★${g.sell}`, 'green', () => exchange(g.id), goodsOf(g.id) < 1));
    }
    card.append(row);
  }
  const totalSell = Object.values(FARM_GOODS).reduce((s, g) => s + (g.sell > 0 ? goodsOf(g.id) * g.sell : 0), 0);
  card.append(btn(`一键兑换全部产出 · ★${totalSell}`, 'green', () => exchangeAll(), !totalSell));
  p.replaceChildren(card);
}
function renderDecor(p) { renderFacilities(p); }

// 4 小时饲料需求：按每种食性分组的体型点数计算
function feedNeed() {
  const need = {};
  for (const a of farm.animals || []) {
    const g = feedIdOfKind(a.kind);
    need[g] = (need[g] || 0) + capOf(a.kind);
  }
  for (const g of Object.keys(need)) need[g] = restockUnitsOf(need[g]);
  return need;
}

/* ---------------- 业务动作 ---------------- */
async function adoptAnimal() {
  return withStarLock(async () => {
  if (!adopt) return;
  const req = { ...adopt }; // 先快照，避免等星星回执期间被下一次选择覆盖
  const d = animalDef(req.kind);
  if (!d || !canAdopt(req.kind, swapFrom)) { toast('容量或屏幕位不够，先转让一只小动物吧'); return; }
  const old = swapFrom ? animalById(swapFrom) : null;
  const credit = old ? sellPriceOf(old.kind) : 0;
  const cost = Math.max(0, d.price - credit);
  const ok = await askStars(-cost);
  if (!ok) { toast('星星不够啦，先去兑换一点吧！'); render(); return; }
  if (old) {
    delete layout().animals[old.id];
    runtime.delete(old.id);
    farm.animals = farm.animals.filter((x) => x.id !== old.id);
    swapFrom = null;
  }
  const a = {
    id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    kind: d.id, variant: req.variant, plot: farm.plots?.[0]?.key || '', slot: 0,
    gslot: Math.max(0, ...(farm.animals || []).map((x) => Number(x.gslot) || 0)) + 1,
    zone: `z-${d.id}`, bornAt: Date.now(),
    name: d.name, full: 70, clean: 80, mood: 70, wet: false,
    day: todayKey(), count: 0,
    bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now(),
  };
  farm.animals ||= [];
  farm.animals.push(a);
  if (!zones().some((z) => z.id === a.zone)) {
    const i = zones().length;
    zones().push({ id: a.zone, kind: d.id, x: Math.round(9 + (82 / (i + 1)) * i + 1), y: 42, w: Math.round(82 / (i + 1) - 2), h: 34 });
  }
  syncData();
  adopt = null;
  sel = { type: 'animal', id: a.id };
  render();
  toast(`${d.name}来农场啦！`);
  });
}

async function sellAnimal(id) {
  return withStarLock(async () => {
  const a = animalById(id);
  if (!a) return;
  const refund = sellPriceOf(a.kind);
  const ok = await askStars(refund);
  if (!ok) { toast('星星没到账，稍后再试'); return; }
  delete layout().animals[a.id];
  runtime.delete(a.id);
  farm.animals = farm.animals.filter((x) => x.id !== id);
  if (swapFrom === id) swapFrom = null;
  if (sel?.id === id) sel = null;
  syncData();
  render();
  toast(`${a.name || animalDef(a.kind)?.name}回小镇啦，收到 ★${refund}`);
  });
}

async function exchangeAll() {
  return withStarLock(async () => {
  const list = Object.values(FARM_GOODS).filter((g) => g.sell > 0 && goodsOf(g.id) > 0);
  const total = list.reduce((s, g) => s + goodsOf(g.id) * g.sell, 0);
  if (!total) return;
  const ok = await askStars(total);
  if (!ok) { toast('星星没领到，稍后再试'); return; }
  for (const g of list) addGood(g.id, -goodsOf(g.id));
  syncData();
  render();
  toast(`收货车把产出换成 ★${total} 啦！`);
  });
}

async function exchange(id) {
  return withStarLock(async () => {
  const g = goodDef(id);
  if (!g || goodsOf(id) < 1) return;
  const ok = await askStars(g.sell);
  if (!ok) return;
  addGood(id, -1);
  syncData();
  render();
  toast(`换到 ★${g.sell} 颗星！`);
  });
}

async function buyGood(id, n = 1) {
  return withStarLock(async () => {
  const g = goodDef(id);
  const count = Math.max(1, Math.floor(Number(n) || 1));
  if (!g || !g.buy || stars < g.buy * count) return;
  const ok = await askStars(-g.buy * count);
  if (!ok) { toast('星星不够啦！'); render(); return; }
  addGood(id, count);
  syncData();
  render();
  toast(`补货 ${g.name} ×${count}`);
  });
}

async function upgradeFacility(id) {
  return withStarLock(async () => {
  const next = facilityNextTier(facilities(), id);
  if (!next || stars < next.price) return;
  const ok = await askStars(-next.price);
  if (!ok) { toast('星星不够啦！'); render(); return; }
  facilities()[id] = next.level;
  if (id === 'roof') for (const a of farm.animals || []) a.wet = false;
  syncData();
  render();
  toast(`${FARM_FACILITIES[id].name}扩建到覆盖 ${next.cover} 点啦！`);
  });
}
async function buyDecor(pl, id) { return upgradeFacility(id); }

// 喂 + 洗 + 铲屎全部完成，才发这一轮照顾报酬；只收产物不触发
async function maybePayCare() {
  return withStarLock(async () => {
  const c = cycleState();
  const P = usedPoints();
  if (P <= 0 || !(c.fed && c.washed && c.scooped) || c.paid) return false;
  const pay = carePayOf(P, theoreticalOutput());
  farm.cycle = { ...c, key: cycleKey(), paid: true };
  const ok = await askStars(pay);
  if (!ok) { farm.cycle = { ...c, paid: false }; toast('照顾报酬没到账，稍后再试'); return false; }
  syncData();
  render();
  toast(`喂、洗、铲屎全做完！照顾报酬 ★${pay}，本轮净收益约 ★${targetCareNetOf(P)}`);
  return true;
  });
}

function finishAction(a, actionId, quiet = false) {
  const d = actionDef(actionId);
  if (!d || !animalById(a.id)) return false;
  const lack = Object.entries(d.cost || {}).some(([g, n]) => goodsOf(g) < n);
  if (lack) { toast('耗材不够啦！'); return false; }
  for (const [g, n] of Object.entries(d.cost || {})) addGood(g, -n);
  for (const [k, v] of Object.entries(d.care || {})) a[k] = clamp((a[k] ?? 60) + v);
  if (actionId === 'wash' || actionId === 'dry') a.wet = false;
  for (const [g, n] of Object.entries(d.earn || {})) addGood(g, n);
  const day = dailySync();
  day.care = (Number(day.care) || 0) + 1;
  // 产出统一按 2 小时结算，单次照顾动作不再直接掉产物
  let msg = `${d.name}完成啦！`;
  if (Object.keys(d.earn || {}).length) {
    const e = Object.entries(d.earn)[0];
    msg = `赚到 ${goodDef(e[0])?.icon || ''}${goodDef(e[0])?.name || e[0]} ×${e[1]}！`;
  }
  const levelUp = addBond(a, d.bond ?? 5);
  if (levelUp) msg += ` 亲密度升到「${bondLevel(a.bond).name}」啦！`;
  if (weather === 'rain' && !inCoverage(a, 'roof')) msg += ' 下雨顶棚没覆盖到，小心淋湿哦！';
  if (actionId.startsWith('feed_')) markCycle('fed');
  else if (actionId === 'wash' || actionId === 'dry') markCycle('washed');
  else if (actionId === 'scoop' || actionId === 'litter') markCycle('scooped');
  syncData();
  render();
  // 喂食 / 洗澡后立刻切到「吃东西 / 开心」状态图，让照顾有看得见的反馈
  if (actionId.startsWith('feed_')) setVisualState(a, 'eat', 2600);
  else if (actionId === 'wash' || actionId === 'dry') setVisualState(a, 'happy', 2200);
  if (!quiet) toast(msg);
  if (!quiet) maybePayCare();
  return true;
}

function doAction(a, actionId) {
  const d = actionDef(actionId);
  if (!d) return;
  const def = animalDef(a.kind);
  openGesture({
    title: `${a.name || def?.name} · ${d.name}`,
    hint: gestureHint(d.gesture),
    steps: d.steps,
    gesture: d.gesture,
    toolIcon: gestureIcon(d.gesture),
    toolKind: actionId,
    targetImg: artPath(animalArt(a.kind, a.variant)),
    done: () => finishAction(a, actionId),
  });
}

/* ---------------- 小镇车辆联动：洒水车批量洗澡 / 翻斗车批量送粮 ---------------- */
// 派车动画直接用小镇同一套 3D 车车建模渲染的透明小图，不再画假车
function truckImg(vehicle, alt) {
  if (!carPhotos[vehicle]) return null;
  const img = el('img');
  img.src = carPhotos[vehicle];
  img.alt = alt;
  return img;
}
function truckEl(vehicle, tag) {
  const truck = el('div', 'dispatchTruck');
  truck.dataset.car = vehicle;
  const img = truckImg(vehicle, tag);
  if (img) truck.append(img);
  else truck.append(el('span', 'truckWait', '小镇车车赶来中'));
  truck.append(el('span', 'truckTag', tag));
  return truck;
}
function truckPic(vehicle) {
  const img = truckImg(vehicle, VEHICLE_TAG[vehicle] || '小镇车车');
  if (img) { img.className = 'truckPic'; return img; }
  const s = el('span', 'truckPic truckWait');
  s.textContent = '车车赶来中';
  return s;
}
const VEHICLE_TAG = { dump: '小镇翻斗车', sprinkler: '小镇洒水车', garbage: '小镇垃圾车' };
function dispatchPlan(vehicle) {
  const animals = [...(farm.animals || [])];
  const need = vehicle === 'dump' ? feedNeed() : {};
  return { vehicle, animals, need };
}
function dispatchMissing(plan) {
  return Object.entries(plan.need || {}).filter(([g, n]) => goodsOf(g) < n)
    .map(([g, n]) => `${goodDef(g)?.name || g} ×${n - goodsOf(g)}`);
}
function dispatchCard() {
  const card = el('div', 'card dispatchCard');
  card.append(el('h3', '', '小镇车车来帮忙'));
  card.append(el('p', '', '三辆车一次照顾全院子：翻斗车补 4 小时货并喂饱、洒水车洗澡、垃圾车铲屎清圈。三项全做完才发本轮照顾报酬。'));
  const row = el('div', 'dispatchRow');
  const n = (farm.animals || []).length;
  const plan = dispatchPlan('dump');
  const missing = dispatchMissing(plan);
  const needTxt = Object.entries(plan.need).map(([g, c]) => `${goodDef(g)?.name || g} ×${c}`).join('、') || '无需耗材';
  const items = [
    ['dump', 'primary', '派翻斗车 · 补货 4h + 喂', missing.length ? `还缺 ${missing.join('、')}` : `${n} 只一次喂饱 · ${needTxt}`],
    ['sprinkler', 'green', '派洒水车 · 批量洗澡', n ? `${n} 只小动物一次洗香香 · 免费` : '先领养小动物吧'],
    ['garbage', 'soft', '派垃圾车 · 批量铲屎', n ? `${n} 只小动物一次清圈 · 免费` : '先领养小动物吧'],
  ];
  for (const [v, cls, title, sub] of items) {
    const b = el('button', cls);
    b.type = 'button';
    b.disabled = !n || !!dispatching || (v === 'dump' && missing.length > 0);
    b.append(truckPic(v));
    const t = el('span', 'truckTxt');
    t.append(el('b', '', title), el('small', '', sub));
    b.append(t);
    b.onclick = () => dispatchNow(v);
    row.append(b);
  }
  card.append(row);
  return card;
}
function burstDispatchFx(kind, x, y, count = 5) {
  const layer = $('#yardDispatch');
  if (!layer) return;
  for (let i = 0; i < count; i++) {
    const d = el('span', `dispatchFx ${kind}`);
    d.style.left = `${x + (Math.random() - .5) * 6}%`;
    d.style.top = `${y - Math.random() * 4}%`;
    d.style.animationDelay = `${i * 70}ms`;
    layer.append(d);
    setTimeout(() => d.remove(), 1200);
  }
}
// 数值一次性原子结算：扣货与动物状态、照顾周期同批写入存档，中途关页也不会白扣饲料
function applyDispatch(plan) {
  for (const a of plan.animals) {
    if (plan.vehicle === 'sprinkler') {
      a.clean = 100;
      a.wet = false;
      markCycle('washed');
      setVisualState(a, 'happy', 2200, '洗香香啦');
    } else if (plan.vehicle === 'garbage') {
      a.clean = clamp(a.clean + 50);
      markCycle('scooped');
      setVisualState(a, 'happy', 2200, '圈圈干净啦');
    } else {
      a.full = 100;
      markCycle('fed');
      setVisualState(a, 'eat', 2200, '吃饱饱啦');
    }
  }
}
// 动画帧只负责按进度放特效，不再改动数值
function serveSome(plan, q) {
  const target = Math.floor(plan.animals.length * q);
  while (plan.served < target) {
    const a = plan.animals[plan.served];
    const pos = animalPos(a, plan.served);
    const fx = plan.vehicle === 'sprinkler' ? (Math.random() < .5 ? 'bubble' : 'water')
      : plan.vehicle === 'garbage' ? 'sparkle' : 'food';
    burstDispatchFx(fx, pos.x, pos.y);
    plan.served++;
  }
}
function dispatchNow(vehicle) {
  if (dispatching) return false;
  const plan = dispatchPlan(vehicle);
  if (!plan.animals.length) { toast('先领养小动物，再请小镇车车来帮忙吧～'); return false; }
  const missing = dispatchMissing(plan);
  if (missing.length) { toast(`还缺 ${missing.join('、')}，去「仓库」赚一点或补货吧！`); return false; }
  plan.served = 0;
  for (const [g, n] of Object.entries(plan.need)) addGood(g, -n);
  applyDispatch(plan);
  syncData();
  hidePop();
  toast(`叮咚～${VEHICLE_TAG[vehicle] || '小镇车车'}正往农场开过来！`);
  send({ type: 'farm-dispatch', vehicle: plan.vehicle, count: plan.animals.length });
  const layer = $('#yardDispatch');
  const yard = $('#yard');
  if (!layer || !yard) return false;
  dispatching = plan;
  const truck = truckEl(plan.vehicle, VEHICLE_TAG[plan.vehicle] || '小镇车车');
  layer.replaceChildren(truck);
  render();
  const W = Math.max(320, yard.clientWidth || 900);
  const H = Math.max(320, yard.clientHeight || 700);
  const startX = -W * .12, endX = W * 1.12, roadY = H * .90;
  const duration = 2400;
  let t0 = 0;
  const frame = (now) => {
    if (!t0) t0 = now;
    const q = Math.min(1, (now - t0) / duration);
    truck.style.left = `${startX + (endX - startX) * q}px`;
    truck.style.top = `${roadY}px`;
    serveSome(plan, q);
    if (q < 1) requestAnimationFrame(frame);
    else {
      layer.replaceChildren();
      dispatching = null;
      render();
      const msg = plan.vehicle === 'sprinkler'
        ? `小镇洒水车帮 ${plan.served} 只小动物洗得香香软软～`
        : plan.vehicle === 'garbage'
          ? `小镇垃圾车帮 ${plan.served} 只小动物铲屎清圈啦～`
          : `小镇翻斗车补够 4 小时货，${plan.served} 只小动物吃饱啦`;
      toast(msg);
      maybePayCare();
    }
  };
  requestAnimationFrame(frame);
  return true;
}

// 每 2 小时按每只动物可产出份数汇总（与头顶「可产出 ×N」严格一致），只收产物不发照顾报酬。
// 本轮理论产出折成星星：每只动物两片产出 × 该产物售价，保证「报酬 + 产出 − 补货 = 目标净收益」严格成立。
const outputStarsOf = (a) => {
  const h = animalDef(a.kind)?.harvest;
  if (!h) return 0;
  return Math.max(1, Math.ceil(capOf(a.kind) / 4)) * 2 * (goodDef(h.good)?.sell || 1);
};
const theoreticalOutput = () => (farm.animals || []).reduce((s, a) => s + outputStarsOf(a), 0);
function collectable() {
  if (!outputSlots()) return [];
  const byGood = {};
  for (const a of farm.animals || []) {
    const n = readyOutput(a);
    if (n <= 0) continue;
    const g = animalDef(a.kind)?.harvest?.good;
    if (g) byGood[g] = (byGood[g] || 0) + n;
  }
  return Object.entries(byGood).filter(([, n]) => n > 0).map(([g, n]) => ({ id: g, good: g, n }));
}
function collectCard() {
  const list = collectable();
  const total = list.reduce((s, x) => s + x.n, 0);
  const detail = list.map(({ good, n }) => `${goodDef(good)?.icon || ''}${goodDef(good)?.name || good} ×${n}`).join('、');
  const card = el('div', 'card');
  card.append(el('h3', '', '批量收取产物'));
  card.append(el('p', '', total ? `每 2 小时结算一次，现在有 ${total} 份产出待收：${detail}。只收产物不会发照顾报酬，记得派齐三辆车哦。` : '暂无可收产出：每 2 小时结算一次，饱腹 ≥ 60、清洁 ≥ 40 且没淋雨才会产出～'));
  const b = btn(total ? `一键收取全部 · ${total} 份（仅产物）` : '暂无可收产出', 'green', () => collectAll(), !total);
  b.style.width = '100%';
  card.append(b);
  return card;
}
function runCollectTruck() {
  const layer = $('#yardDispatch');
  const yard = $('#yard');
  if (!layer || !yard || dispatching) return;
  const truck = truckEl('dump', '小镇收货车');
  layer.replaceChildren(truck);
  const W = Math.max(320, yard.clientWidth || 900), H = Math.max(320, yard.clientHeight || 700);
  let t0 = 0;
  const frame = (now) => {
    if (!t0) t0 = now;
    const q = Math.min(1, (now - t0) / 2200);
    truck.style.left = `${-W * .12 + W * 1.24 * q}px`;
    truck.style.top = `${H * .90}px`;
    if (q < 1) requestAnimationFrame(frame);
    else layer.replaceChildren();
  };
  requestAnimationFrame(frame);
}
function collectAll() {
  todaySync();
  const list = collectable();
  if (!list.length) { toast('暂无可收产出，照顾好小动物等 2 小时吧～'); return null; }
  const got = {};
  let total = 0;
  for (const { good, n } of list) {
    addGood(good, n);
    got[good] = n;
    total += n;
  }
  for (const a of farm.animals || []) if (readyOutput(a) > 0) addBond(a, 2);
  farm.lastOutput = Math.floor(Date.now() / (FARM_OUTPUT_HOURS * 3600000));
  const day = dailySync();
  day.harvest = (Number(day.harvest) || 0) + total;
  hidePop();
  syncData();
  render();
  const txt = Object.entries(got).map(([g, n]) => `${goodDef(g)?.icon || ''}${goodDef(g)?.name || g} ×${n}`).join('、');
  toast(`收好啦！${txt}（共 ${total} 份产物，未发照顾报酬）`);
  runCollectTruck();
  return { got, total };
}
function syncQuickTools() {
  const n = (farm.animals || []).length;
  const w = $('#dispatchWashBtn'), f = $('#dispatchFeedBtn'), s = $('#dispatchScoopBtn'), c = $('#collectAllBtn');
  if (w) w.disabled = !n || !!dispatching;
  if (f) f.disabled = !n || !!dispatching || dispatchMissing(dispatchPlan('dump')).length > 0;
  if (s) s.disabled = !n || !!dispatching;
  if (c) c.disabled = !collectable().length;
}

const gestureHint = (g) => ({
  drag_to_bowl: '把道具拖到小动物跟前的圈里',
  drag_clumps: '在猫砂盆里来回划拉，把结块铲干净',
  stroke: '顺着小动物来回轻轻抚摸',
  scrub_bubbles: '在小动物身上来回擦洗，搓出泡泡',
  drag_shears: '拿剪刀在羊毛上轻轻划过',
  squeeze: '按住不放，给它挤一挤',
}[g] || '照着提示动一动手指');

const gestureIcon = (g) => ({
  drag_to_bowl: '拖', drag_clumps: '铲', stroke: '抚', scrub_bubbles: '洗', drag_shears: '剪', squeeze: '挤',
}[g] || '动');

function earnGood(id) {
  const g = goodDef(id);
  if (!g) return;
  const d = dailySync();
  const used = Number(d.earn?.[id]) || 0;
  if (used >= 3) { toast('今天这份赚够啦，去仓库用星星补货吧～'); return; }
  const cfg = {
    litter: { gesture: 'drag_clumps', icon: '铲', count: 1, hint: '在猫砂盆里来回划拉，铲出干净猫砂' },
    catfood: { gesture: 'drag_to_bowl', icon: '拖', count: 1, hint: '把粮袋拖到食盆，整理好猫粮' },
    dogfood: { gesture: 'drag_to_bowl', icon: '拖', count: 1, hint: '把狗粮袋拖到食盆，整理好狗粮' },
    birdseed: { gesture: 'drag_to_bowl', icon: '拖', count: 1, hint: '把鸟食罐拖到食盆，添满鸟食' },
    grass: { gesture: 'scrub_bubbles', icon: '割', count: 2, hint: '在草地上来回割草，捆成牧草' },
  }[id];
  if (!cfg) return;
  openGesture({
    title: `去赚 ${g.name}`,
    hint: cfg.hint,
    gesture: cfg.gesture,
    toolIcon: cfg.icon,
    toolKind: id,
    targetImg: SCENE + (id === 'grass' ? 'grass.webp' : id === 'litter' ? 'prop-litter-box.webp' : 'prop-bowl.webp'),
    done: () => {
      const cur = dailySync();
      cur.earn ||= {};
      cur.earn[id] = (Number(cur.earn[id]) || 0) + 1;
      addGood(id, cfg.count); syncData(); render();
      toast(`赚到 ${g.name} ×${cfg.count}！（今日 ${cur.earn[id]}/3）`);
    },
  });
}

/* ---------------- 手势舞台：pointer + touch 双轨，兼容安卓平板 ---------------- */
let gestureCfg = null;
let gId = null;
let gLast = null;
let gDist = 0;
let gDone = false;
let gTouchRescue = false;
let gHold = null;
let gHoldStart = 0;
let gStep = 0;
let gFxTimer = null;

function localPt(e) {
  const r = $('#gestureStage').getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
}
function setBar(pct) { $('#gestureBar').style.width = `${Math.min(100, Math.round(pct))}%`; }
function bubble(x, y, kind = '') {
  const d = document.createElement('span');
  d.className = `fxDot${kind ? ' ' + kind : ''}`;
  d.style.left = `${x - 8}px`;
  d.style.top = `${y - 8}px`;
  if (kind === 'sparkle') d.textContent = '✦';
  $('#gestureFx').append(d);
  setTimeout(() => d.remove(), 820);
}
function resetGestureInput() {
  gId = null; gLast = null; gDist = 0; gDone = false; gTouchRescue = false;
  if (gHold) { clearInterval(gHold); gHold = null; }
}
function showGestureStep() {
  const cfg = gestureCfg;
  if (!cfg) return;
  const steps = cfg.steps || [];
  const cur = steps.length ? steps[gStep] : cfg;
  cfg.gesture = cur.gesture || cfg.baseGesture || cfg.gesture;
  $('#gestureTitle').textContent = steps.length
    ? `${cfg.title} · 第 ${gStep + 1}/${steps.length} 步：${cur.name}` : cfg.title;
  $('#gestureHint').textContent = cur.hint || cfg.hint || '照着提示动一动手指';
  const target = $('#gestureTarget');
  target.replaceChildren();
  if (cfg.targetImg) { const img = document.createElement('img'); img.src = cfg.targetImg; img.alt = ''; target.append(img); }
  else target.textContent = cfg.targetHtml || '小动物';
  const tool = $('#gestureTool');
  const photo = toolPhotos[cur.toolKind || cfg.toolKind] || '';
  tool.replaceChildren();
  if (photo) {
    const img = el('img');
    img.src = photo;
    img.alt = '';
    tool.append(img);
  } else tool.textContent = cur.icon || cfg.toolIcon || '动';
  tool.classList.toggle('photo', !!photo);
  tool.style.transform = '';
  tool.dataset.dx = '0'; tool.dataset.dy = '0';
  tool.classList.toggle('drop', cfg.gesture === 'drag_to_bowl');
  if (gFxTimer) { clearInterval(gFxTimer); gFxTimer = null; }
  $('#gestureFx').replaceChildren();
  if (cur.fx) {
    gFxTimer = setInterval(() => {
      const r = $('#gestureStage').getBoundingClientRect();
      bubble(r.width * (.35 + Math.random() * .3), r.height * (.3 + Math.random() * .35), cur.fx);
    }, 260);
  }
  setBar(0);
  $('#gesture').hidden = false;
}
function openGesture(cfg) {
  gestureCfg = { ...cfg, baseGesture: cfg.gesture };
  gStep = 0;
  resetGestureInput();
  showGestureStep();
}
function closeGesture() {
  if (gHold) { clearInterval(gHold); gHold = null; }
  if (gFxTimer) { clearInterval(gFxTimer); gFxTimer = null; }
  gestureCfg = null;
  gId = null; gLast = null; gDist = 0; gDone = false; gTouchRescue = false;
  $('#gesture').hidden = true;
}
function completeGesture(all = false) {
  if (gDone || !gestureCfg) return;
  const steps = gestureCfg.steps || [];
  if (!all && gStep < steps.length - 1) {
    gStep++;
    resetGestureInput();
    showGestureStep();
    return;
  }
  gDone = true;
  const done = gestureCfg.done;
  setBar(100);
  closeGesture();
  done?.();
}
function startHold() {
  if (gHold) return;
  gHoldStart = performance.now();
  gHold = setInterval(() => {
    if (!gestureCfg || !gId) return;
    const pct = (performance.now() - gHoldStart) / 1100 * 100;
    setBar(pct);
    if (pct >= 100) completeGesture();
  }, 40);
}
function moveGesture(pt) {
  if (!gestureCfg || !gLast) return;
  const dx = pt.x - gLast.x, dy = pt.y - gLast.y;
  const step = Math.hypot(dx, dy);
  gLast = pt;
  const g = gestureCfg.gesture;
  if (g === 'drag_to_bowl') {
    // 用道具真实渲染位置算距离：工具可能在左侧，也可能在右侧（.drop），绝不写死 left:24px
    const tool = $('#gestureTool');
    const dxTotal = (Number(tool.dataset.dx) || 0) + dx;
    const dyTotal = (Number(tool.dataset.dy) || 0) + dy;
    tool.dataset.dx = String(dxTotal); tool.dataset.dy = String(dyTotal);
    tool.style.transform = `translateY(-50%) translate(${dxTotal}px, ${dyTotal}px)`;
    const r = $('#gestureStage').getBoundingClientRect();
    const tr = tool.getBoundingClientRect();
    const cx = tr.left + tr.width / 2 - r.left;
    const cy = tr.top + tr.height / 2 - r.top;
    const tx = r.width / 2, ty = r.height * 0.48;
    const dist = Math.hypot(cx - tx, cy - ty);
    setBar(Math.max(0, 100 - dist / 2.2));
    if (dist < 78) completeGesture();
    return;
  }
  gDist += step;
  setBar(gDist / 1.6);
  if (gDist > 14 && Math.random() < 0.25) bubble(pt.x, pt.y);
  const need = g === 'squeeze' ? 120 : g === 'stroke' ? 140 : 160;
  if (gDist >= need) completeGesture();
}
function stopGesture() {
  if (gHold) { clearInterval(gHold); gHold = null; }
  if (gestureCfg?.gesture === 'drag_to_bowl' && !gDone) {
    const tool = $('#gestureTool');
    tool.dataset.dx = '0'; tool.dataset.dy = '0';
    tool.style.transform = '';
    setBar(0);
  } else if (gestureCfg?.gesture === 'squeeze' && !gDone) setBar(0);
  gId = null; gLast = null; gDist = 0;
}
function bindGesture() {
  const stage = $('#gestureStage');
  stage.addEventListener('pointerdown', (e) => {
    if (!gestureCfg || gId) return;
    e.preventDefault();
    gId = 'p' + e.pointerId;
    gLast = localPt(e);
    if (gestureCfg.gesture === 'squeeze') startHold();
    try { stage.setPointerCapture(e.pointerId); } catch {}
  });
  window.addEventListener('pointermove', (e) => {
    if (gTouchRescue || gId !== 'p' + e.pointerId || !gLast) return;
    e.preventDefault();
    moveGesture(localPt(e));
  }, { capture: true, passive: false });
  window.addEventListener('pointerup', (e) => {
    if (!gTouchRescue && gId === 'p' + e.pointerId) stopGesture();
  }, true);
  window.addEventListener('pointercancel', (e) => {
    // 安卓平板可能把拖动判成滚动而取消 pointer：交给 touchmove 接管，不中断手势
    if (e.pointerType === 'touch') { gTouchRescue = true; gLast = null; return; }
    if (gId === 'p' + e.pointerId) stopGesture();
  }, true);
  stage.addEventListener('touchstart', (e) => {
    if (!gestureCfg || gId) return;
    e.preventDefault();
    gTouchRescue = true;
    const t = e.changedTouches[0];
    gId = 't' + t.identifier;
    gLast = localPt(t);
    if (gestureCfg.gesture === 'squeeze') startHold();
  }, { passive: false });
  window.addEventListener('touchmove', (e) => {
    if (!gTouchRescue || !gestureCfg) return;
    const t = e.changedTouches[0];
    if (!t) return;
    if (!gLast) { gId = 't' + t.identifier; gLast = localPt(t); if (gestureCfg.gesture === 'squeeze') startHold(); return; }
    if (gId !== 't' + t.identifier) return;
    e.preventDefault();
    moveGesture(localPt(t));
  }, { capture: true, passive: false });
  const endTouch = (e) => {
    if (!gTouchRescue) return;
    for (const t of e.changedTouches) if (gId === 't' + t.identifier) { stopGesture(); gTouchRescue = false; break; }
  };
  window.addEventListener('touchend', endTouch, true);
  window.addEventListener('touchcancel', endTouch, true);
  $('#gestureClose').onclick = () => closeGesture();
  $('#gestureSkip').onclick = () => completeGesture(true);
}

/* ---------------- 与主程序同步 ---------------- */
function applyCarPhotos(p) {
  if (!p || typeof p !== 'object') return;
  carPhotos = p;
  // 补发照片时，正在院子里跑的车也立刻换成真实建模图
  const cur = $('#yardDispatch .dispatchTruck');
  if (!cur || !cur.dataset.car || !carPhotos[cur.dataset.car]) return;
  let img = cur.querySelector('img');
  if (!img) { img = el('img'); cur.prepend(img); }
  img.src = carPhotos[cur.dataset.car];
  cur.querySelector('.truckWait')?.remove();
}
function applyToolPhotos(p) {
  if (!p || typeof p !== 'object') return;
  toolPhotos = { ...toolPhotos, ...p };
}
window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || typeof d !== 'object') return;
  if (d.type === 'farm-sync') {
    if (d.id && pending.has(d.id)) {
      const fn = pending.get(d.id);
      pending.delete(d.id);
      if (Number.isFinite(d.stars)) stars = d.stars;
      applyCarPhotos(d.carPhotos);
      applyToolPhotos(d.toolPhotos);
      fn(!!d.ok);
      render();
      return;
    }
    if (Number.isFinite(d.stars)) stars = d.stars;
    applyCarPhotos(d.carPhotos);
    applyToolPhotos(d.toolPhotos);
    if (d.farm) { farm = d.farm; todaySync(); }
    setWeather(d.weather || farm.weather);
    render();
  } else if (d.type === 'farm-weather') {
    setWeather(d.weather);
  }
});
/* 与主屏车车小镇同源的稀疏斜雨丝：雨棚下不落雨，棚外斜向飘落 */
let rainRaf = null;
let rainDrops = [];
let lastRainT = 0;
function tickYardRain(t = 0) {
  const cv = $('#yardRain');
  if (!cv) return;
  if (weather !== 'rain') {
    if (rainRaf) { cancelAnimationFrame(rainRaf); rainRaf = null; }
    rainDrops = [];
    lastRainT = 0;
    if (cv.width) { cv.width = 0; cv.height = 0; }
    return;
  }
  const rect = cv.getBoundingClientRect();
  const W = Math.max(1, Math.round(rect.width)), H = Math.max(1, Math.round(rect.height));
  if (cv.width !== W || cv.height !== H) {
    cv.width = W; cv.height = H;
    const n = Math.round(Math.min(260, Math.max(120, W * H / 2600)));
    rainDrops = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      len: 12 + Math.random() * 10,
      speed: H * (0.55 + Math.random() * 0.35),
    }));
  }
  const dt = lastRainT ? Math.min(.05, (t - lastRainT) / 1000) : 1 / 60;
  lastRainT = t;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);
  // 雨效与唯一一座顶棚的实时宽度/位置对齐，顶棚下不画雨线
  const roofNode = $('#yardRoof');
  const zones = [];
  if (roofNode && !roofNode.hidden) {
    const wPct = parseFloat(getComputedStyle(roofNode).getPropertyValue('--roofW')) || 0;
    const xPct = parseFloat(roofNode.style.left) || 50;
    const rr = roofNode.getBoundingClientRect();
    zones.push({
      x0: (xPct - wPct / 2) / 100 * W,
      x1: (xPct + wPct / 2) / 100 * W,
      y0: rr.top - rect.top,
      y1: rr.bottom - rect.top + 160,
    });
  }
  ctx.strokeStyle = 'rgba(216,237,248,.72)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const d of rainDrops) {
    d.y += d.speed * dt;
    d.x -= d.speed * dt * .2;
    if (d.y > H + d.len || d.x < -d.len) { d.y = -d.len; d.x = Math.random() * (W + 60); }
    if (zones.some((z) => d.x >= z.x0 && d.x <= z.x1 && d.y >= z.y0 && d.y <= z.y1)) continue;
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - d.len * .2, d.y + d.len);
  }
  ctx.stroke();
  rainRaf = requestAnimationFrame(tickYardRain);
}
function setWeather(w) {
  const next = w === 'rain' ? 'rain' : 'sunny';
  const wasRain = weather === 'rain';
  weather = next;
  farm.weather = weather;
  // 按每只动物的 wet 标记做幂等结算：首次淋雨扣一次，退出重进或重复同步都不再扣
  let newlyWet = 0, changed = 0;
  if (weather === 'rain') {
    for (const a of farm.animals || []) {
      if (inCoverage(a, 'roof')) {
        if (a.wet) { a.wet = false; changed++; }
      } else if (!a.wet) {
        a.wet = true;
        a.clean = Math.max(0, clamp(a.clean) - 8);
        a.mood = Math.max(0, clamp(a.mood) - 4);
        newlyWet++; changed++;
      }
    }
    if (changed) syncData();
    if (newlyWet) toast('下雨啦！没顶棚覆盖的小动物淋湿了，去「设施」扩建顶棚吧！');
  } else {
    for (const a of farm.animals || []) if (a.wet) { a.wet = false; changed++; }
    if (changed) { syncData(); toast('雨停啦，太阳出来咯！小动物都干爽了～'); }
  }
  if (wasRain !== (weather === 'rain') && window.parent !== window) send({ type: 'farm-weather-report', weather });
  render();
  tickYardRain();
}
window.setWeather = setWeather; // 天气系统接口

document.querySelectorAll('#tabs button').forEach((b) => {
  b.onclick = () => { tab = b.dataset.tab; adopt = null; render(); };
});
$('#sideCollapse').addEventListener('click', () => setSideCollapsed(true));
$('#sideToggle').addEventListener('click', () => setSideCollapsed(!sideCollapsed));
$('#dispatchWashBtn').addEventListener('click', () => dispatchNow('sprinkler'));
$('#dispatchFeedBtn').addEventListener('click', () => dispatchNow('dump'));
$('#dispatchScoopBtn').addEventListener('click', () => dispatchNow('garbage'));
$('#collectAllBtn').addEventListener('click', () => collectAll());
$('#layoutBtn').addEventListener('click', () => toggleLayout());
$('#resetLayoutBtn').addEventListener('click', () => {
  layout().props = {};
  layout().animals = {};
  zones().length = 0;
  const kinds = [...new Set((farm.animals || []).map((a) => a.kind))];
  kinds.forEach((kind, i) => zones().push({
    id: `z-${kind}`, kind,
    x: Math.round(9 + (82 / kinds.length) * i + 1), y: 44,
    w: Math.round(82 / kinds.length - 2), h: 40,
  }));
  for (const a of farm.animals || []) a.zone = `z-${a.kind}`;
  syncData();
  render();
  toast('已恢复默认布局');
});
$('#exit').addEventListener('click', () => {
  todaySync();
  syncData();
  send({ type: 'farm-exit', data: snapshot() });
});
bindGesture();
bindLayout();
bindPetTouch();
renderScatter();
renderSideFences();
setSideCollapsed(window.innerWidth <= 900);
setInterval(stepAnimals, 1600);

// 测试钩子（供自动化回归）
window.__farm = {
  state: () => ({
    stars, weather, tab, sel, daily: dailySync(), careDays: Number(farm.careDays) || 0,
    cycle: cycleState(), maxAnimals: maxAnimals(), totalPoints: totalPoints(), usedPoints: usedPoints(),
    facilities: facilities(), zones: zones(), feedNeed: feedNeed(),
    farm: JSON.parse(JSON.stringify(farm)),
  }),
  sync: (s, f) => { stars = s; if (f) farm = f; enteredOnce = false; render(); },
  adopt: (kind, variant) => {
    adopt = { kind, variant: variant || FARM_ANIMALS[kind]?.variants?.[0]?.id, plot: farm.plots?.[0]?.key || '', slot: 0 };
    tab = 'adopt'; render();
  },
  swapFrom: (id) => { swapFrom = id; adopt = null; tab = 'adopt'; render(); },
  sellAnimal,
  upgradeFacility,
  maybePayCare,
  enterStateSync,
  homeAnimals,
  ageAnimals: (hours) => { for (const a of farm.animals || []) a.bornAt = Date.now() - hours * 3600000; sessionStart -= hours * 3600000; render(); },
  setStayMinutes: (min) => { sessionStart = Date.now() - min * 60000; },
  canAdopt: (kind, excludeId) => canAdopt(kind, excludeId),
  setCycle: (c) => { farm.cycle = { ...newCycle(), ...c, key: cycleKey() }; syncData(); render(); },
  doAction: (id, actionId) => doAction(animalById(id), actionId),
  applyAction: (id, actionId) => finishAction(animalById(id), actionId),
  finish: () => completeGesture(),
  earnGood,
  buyGood,
  setWeather,
  timeSync: () => { timeSync(); render(); },
  claimGoal,
  select: (id) => { sel = { type: 'animal', id }; tab = 'care'; adopt = null; render(); },
  toggleSide: (v) => { setSideCollapsed(v === undefined ? !sideCollapsed : v); return sideCollapsed; },
  setLayoutMode: (v) => toggleLayout(v),
  propInteract,
  petAnimal,
  moveProp: (id, x, y) => { layout().props[id] = { x: clampPos(x, 6, 94), y: clampPos(y, 38, 90) }; if (id === 'trough') migrateTrough(layout().props[id].x); syncData(); renderYard(); },
  moveRoofTo,
  stepAnimals,
  yardState: () => ({ sideCollapsed, layoutMode, props: yardProps(), plots: (farm.plots || []).map((p) => ({ key: p.key, ...plotBounds(p.key), roofed: (p.decor || []).includes('roof') })),
    animals: (farm.animals || []).map((a, i) => ({ id: a.id, plot: a.plot, ...animalPos(a, i), slot: animalSlot(a), state: visualState(a, wetOf(a)) })) }),
  popState: () => ({ hidden: $('#yardPop').hidden, text: $('#yardPop').textContent }),
  dispatch: (vehicle) => dispatchNow(vehicle),
  dispatchState: () => ({ running: !!dispatching, vehicle: dispatching?.vehicle || '', truck: !!document.querySelector('#yardDispatch .dispatchTruck'), truckPhoto: !!document.querySelector('#yardDispatch .dispatchTruck img'), hasPhotos: Object.keys(carPhotos).length > 0 }),
  dispatchPlan: (vehicle) => dispatchPlan(vehicle),
  toolPhotos: (p) => applyToolPhotos(p),
  toolPhotoKeys: () => Object.keys(toolPhotos),
  collectAll,
  collectable: () => collectable().map(({ id, good, n }) => ({ id, good, n })),
  gestureStep: () => ({ steps: gestureCfg?.steps?.length || 0, step: gStep, title: $('#gestureTitle').textContent, hint: $('#gestureHint').textContent }),
  exit: () => $('#exit').click(),
};

send({ type: 'farm-hello' });
if (window.parent === window) { render(); tickYardRain(); } // 单独打开时直接显示空农场
