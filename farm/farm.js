// 阳光农场独立玩法页：动物、耗材、装饰全由 config.js 驱动；新增动物只需加配置与透明底素材
import {
  FARM_GOODS, FARM_ACTIONS, FARM_ANIMALS, FARM_DECOR, FARM_UNITS_PER_PLOT, FARM_CAP_PER_UNIT, capLabel, farmCapUsed,
  FARM_CARE_DECAY, FARM_DAILY_BOND_CAP, FARM_DAILY_GOALS,
  animalDef, animalArt, animalStateArt, animalStateOf, goodDef, actionDef, farmSlotsOf, farmCanPlace, todayKey, hasRoof,
  clamp100, bondOf, bondLevel, animalMood,
} from './config.js';

const $ = (s) => document.querySelector(s);
const artPath = (p) => (p || '').replace(/^farm\//, '');
const send = (msg) => { try { window.parent?.postMessage(msg, '*'); } catch {} };
const clamp = (v) => Math.max(0, Math.min(100, Number(v) || 0));
const blankFarm = () => ({ active: true, plots: [], animals: [], goods: {}, layout: { props: {}, animals: {} }, day: todayKey(), weather: 'sunny', careDays: 0, daily: { day: todayKey(), care: 0, harvest: 0, happy: 0, claimed: [] } });

let stars = 0;
let farm = blankFarm();
let weather = 'sunny';
let tab = 'care';
let sel = null;     // { type: 'animal', id } | { type: 'plot', key }
let adopt = null;   // { kind, variant, plot, slot }
let sideCollapsed = false;
let layoutMode = false;
const runtime = new Map(); // 每只动物的临时行为态与位置（不写进存档的数值字段）
let reqId = 0;
const pending = new Map();
let toastTimer = null;
let timeTimer = null;

function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

// 星星变动走「请求-回执」：主程序是唯一账本，扣星失败不会白给动物/装饰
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
      const ok = delta >= 0 || stars >= -delta;
      if (ok) stars = Math.max(0, stars + delta);
      resolve(ok);
    }, 1500);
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
    farm.daily = { day, care: 0, harvest: 0, happy: 0, claimed: [] };
  }
  farm.daily.happy = (farm.animals || []).filter((a) => clamp100(a.mood) >= 80).length;
  return farm.daily;
}

// 按真实时间温和衰减：饱腹/清洁/心情慢慢降，状态都好时亲密度慢慢涨；单次最多结算 48 小时
function timeSync() {
  const now = Date.now();
  for (const a of farm.animals || []) {
    const last = Number.isFinite(a.lastTick) && a.lastTick > 0 ? a.lastTick : now;
    a.lastTick = now;
    const hours = Math.min(FARM_CARE_DECAY.maxGapHours, Math.max(0, (now - last) / 3600000));
    if (hours <= 0) continue;
    a.full = clamp100(a.full - hours * FARM_CARE_DECAY.full);
    a.clean = clamp100(a.clean - hours * FARM_CARE_DECAY.clean);
    const trough = (farm.plots || []).find((p) => p.key === a.plot)?.decor?.includes('trough');
    let moodDrop = FARM_CARE_DECAY.mood
      + (a.full < 25 ? FARM_CARE_DECAY.hungryExtra : 0)
      + (a.clean < 25 ? FARM_CARE_DECAY.dirtyExtra : 0);
    if (trough) moodDrop *= FARM_CARE_DECAY.troughMoodFactor;
    a.mood = clamp100(a.mood - hours * moodDrop);
    if (a.full >= 60 && a.clean >= 60 && a.mood >= 60) a.bond = clamp100(bondOf(a) + hours * FARM_CARE_DECAY.bondPerHour);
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
}
const goodsOf = (id) => Math.max(0, Number(farm.goods?.[id]) || 0);
function addGood(id, n) { farm.goods ||= {}; farm.goods[id] = Math.max(0, goodsOf(id) + n); }
function snapshot() {
  return {
    animals: (farm.animals || []).map((a) => ({ ...a })),
    goods: { ...(farm.goods || {}) },
    layout: { props: { ...(farm.layout?.props || {}) }, animals: { ...(farm.layout?.animals || {}) } },
    plots: (farm.plots || []).map((p) => ({ key: p.key, decor: [...(p.decor || [])] })),
    careDays: Number(farm.careDays) || 0,
    daily: farm.daily ? { ...farm.daily, claimed: [...(farm.daily.claimed || [])] } : null,
  };
}
function syncData() { todaySync(); send({ type: 'farm-save', data: snapshot() }); }
const animalById = (id) => (farm.animals || []).find((a) => a.id === id) || null;
const plotByKey = (key) => (farm.plots || []).find((p) => p.key === key) || null;
const readyOutput = (a) => {
  const h = animalDef(a?.kind)?.harvest;
  return h ? Math.max(0, h.daily - (Number(a.count) || 0)) : 0;
};

/* ---------------- 渲染 ---------------- */
function render() {
  todaySync();
  timeSync();
  dailySync();
  if (adopt && sideCollapsed) setSideCollapsed(false);
  renderTop();
  renderYard();
  renderPanel();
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
  if (!r) { r = { state: '', until: 0 }; runtime.set(a.id, r); }
  return r;
}
function visualState(a, wet = false) {
  const r = rtOf(a);
  if (r.state && Date.now() < r.until) return r.state;
  return animalStateOf(a, wet);
}
function setVisualState(a, state, ms = 2200) {
  const r = rtOf(a);
  r.state = state;
  r.until = Date.now() + ms;
  renderYard();
}
function animalPos(a, idx) {
  const saved = layout().animals[a.id];
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) return { x: saved.x, y: saved.y };
  const total = Math.max(1, (farm.animals || []).length);
  return { x: 14 + (idx + 0.5) * (72 / total), y: 76 + (idx % 2) * 5 };
}
const wetOf = (a) => !!(a.wet || (weather === 'rain' && !hasRoof(farm.plots, a.plot)));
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
  const decor = (farm.plots || []).flatMap((p) => p.decor || []);
  const ids = ['bowl', 'litterBox', 'bed'];
  for (const id of ['trough', 'hay', 'windmill']) if (decor.includes(id)) ids.push(id);
  ids.push('tree');
  return ids.map(propPos);
}

const MOOD_BUBBLE = {
  eat:   { text: '嚼嚼~ 真好吃', cls: 'eat' },
  sleep: { text: 'Zzz… 睡得香', cls: 'sleep' },
  sad:   { text: '有点难过…', cls: 'sad' },
  happy: { text: '嘿嘿，好开心', cls: '' },
};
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
  wrap.style.setProperty('--aw', `${Math.round(76 * (def?.scale || 1))}px`);
  wrap.append(el('span', 'aura'));
  const img = el('img');
  img.src = artPath(animalStateArt(a.kind, a.variant, state) || animalArt(a.kind, a.variant));
  img.alt = a.name || def?.name || a.kind;
  const mood = animalMood(a, wetNow);
  const moodSuffix = ['安', '乐'].includes(mood.tag) ? '' : ` · ${mood.tag}`;
  const tag = el('div', 'nameTag', `${a.name || def?.name || a.kind}${wetNow ? ' · 湿' : ''}${moodSuffix}`);
  wrap.append(img, tag);
  const bubCfg = MOOD_BUBBLE[state];
  if (bubCfg) wrap.append(el('div', `moodBubble ${bubCfg.cls}`, bubCfg.text));
  const left = readyOutput(a);
  if (left > 0) wrap.append(el('span', 'ready', `可产出 ×${left}`));
  wrap.addEventListener('click', (e) => {
    e.stopPropagation();
    if (layoutMode) return;
    petAnimal(a);
  });
  return wrap;
}

function renderYard() {
  const bar = $('#yardPlotBar');
  bar.replaceChildren(...(farm.plots || []).map((pl, idx) => {
    const roofed = (pl.decor || []).includes('roof');
    const wet = weather === 'rain' && !roofed;
    const selected = sel?.type === 'plot' && sel.key === pl.key;
    const d = el('div', `yardPlot${roofed ? ' roofed' : ''}${wet ? ' wet' : ''}${selected ? ' selected' : ''}`);
    d.dataset.plot = pl.key;
    d.append(el('span', 'plotTag', `第 ${idx + 1} 块地 · ${FARM_UNITS_PER_PLOT} 格`));
    if (roofed) d.append(el('span', 'roofTag', '☂ 有顶棚 · 下雨不淋湿'));
    if (wet) d.append(el('span', 'wetTag', '淋雨中'));
    d.append(el('span', 'plotLegs'));
    d.title = layoutMode && roofed ? '点顶棚再点另一块地，即可把顶棚挪过去' : `点选第 ${idx + 1} 块地，给它添装饰`;
    d.addEventListener('click', (e) => {
      e.stopPropagation();
      if (layoutMode && roofed) { moveRoofTo(pl.key); return; }
      sel = { type: 'plot', key: pl.key };
      adopt = null;
      tab = 'decor';
      setSideCollapsed(false);
      render();
      toast(`已选中第 ${idx + 1} 块地，可以给这块地添装饰啦`);
    });
    return d;
  }));
  $('#yardProps').replaceChildren(...yardProps().map(propEl));
  const animals = farm.animals || [];
  const nodes = animals.map(animalYardEl);
  // 每块地给一个领养入口（找第一个能放下的格）
  (farm.plots || []).forEach((pl, plotIdx) => {
    for (let s = 0; s < FARM_UNITS_PER_PLOT; s++) {
      if (!Object.values(FARM_ANIMALS).some((d) => farmCanPlace(d.id, pl.key, s, animals))) continue;
      const used = farmCapUsed(pl.key, animals);
      const total = FARM_UNITS_PER_PLOT * FARM_CAP_PER_UNIT;
      const left = total - used.reduce((x, y) => x + y, 0);
      const add = el('div', 'yardAdd', `＋ 领养 · 空 ${left}/${total}`);
      add.style.left = `${Math.min(86, 22 + plotIdx * 44)}%`;
      add.style.top = '42%';
      add.addEventListener('click', (e) => {
        e.stopPropagation();
        sel = { type: 'plot', key: pl.key };
        adopt = { kind: 'cat', variant: FARM_ANIMALS.cat.variants?.[0]?.id, plot: pl.key, slot: s };
        tab = 'care';
        setSideCollapsed(false);
        render();
      });
      nodes.push(add);
      break;
    }
  });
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
    const bubCfg = MOOD_BUBBLE[state];
    const old = node.querySelector('.moodBubble');
    if (bubCfg && !old) node.append(el('div', `moodBubble ${bubCfg.cls}`, bubCfg.text));
    else if (bubCfg && old) { old.className = `moodBubble ${bubCfg.cls}`; old.textContent = bubCfg.text; }
    else if (!bubCfg && old) old.remove();
  }
}

// 院子主界面直接互动：摸摸 / 喂食 / 铲屎 / 软窝睡觉 / 草垛休息
function petAnimal(a) {
  sel = { type: 'animal', id: a.id };
  adopt = null;
  tab = 'care';
  renderPanel();
  doAction(a, 'pet');
}
function propInteract(id) {
  const target = nearestAnimal(id) || (sel?.type === 'animal' ? animalById(sel.id) : null) || (farm.animals || [])[0];
  if (id === 'bowl') {
    if (!target) { toast('先领养一只小动物吧～'); return; }
    sel = { type: 'animal', id: target.id }; adopt = null; tab = 'care'; renderPanel();
    doAction(target, target.kind === 'cat' ? 'feed_cat' : 'feed_grass');
  } else if (id === 'litterBox') {
    const cat = (farm.animals || []).find((a) => a.kind === 'cat') || target;
    if (!cat) { toast('还没有小猫需要铲屎哦～'); return; }
    sel = { type: 'animal', id: cat.id }; adopt = null; tab = 'care'; renderPanel();
    doAction(cat, 'litter');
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
  const plots = farm.plots || [];
  if (!plots.length) return;
  const idx = propIndexAt(x);
  for (let i = 0; i < plots.length; i++) {
    plots[i].decor = (plots[i].decor || []).filter((d) => d !== 'trough');
    if (i === idx) plots[i].decor.push('trough');
  }
}
function moveRoofTo(key) {
  const plots = farm.plots || [];
  const from = plots.find((p) => (p.decor || []).includes('roof'));
  const to = plots.find((p) => p.key === key);
  if (!from || !to || from.key === key) return;
  from.decor = (from.decor || []).filter((d) => d !== 'roof');
  to.decor = [...(to.decor || []), 'roof'];
  if (weather === 'rain') {
    for (const a of farm.animals || []) {
      if (a.plot === from.key) a.wet = true;
      if (a.plot === to.key) a.wet = false;
    }
  }
  syncData();
  render();
  toast('顶棚挪过去啦，现在保护那一块地的小动物～');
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

// 小动物自主行为：觅食 / 打盹 / 漫步，定时平滑更新位置与状态图
let stepCount = 0;
function stepAnimals() {
  if (!farm.animals?.length) return;
  const now = Date.now();
  farm.animals.forEach((a, idx) => {
    const r = rtOf(a);
    const pos = animalPos(a, idx);
    const wet = wetOf(a);
    if (r.state && now >= r.until) r.state = '';
    let state = r.state || '';
    let tx = pos.x, ty = pos.y;
    if (wet || clamp100(a.clean) < 25) {
      state = 'sad';
    } else if (clamp100(a.full) < 40) {
      const p = propPos('bowl'); tx = p.x + (Math.random() - .5) * 5; ty = p.y - 8;
      state = 'eat';
    } else if (clamp100(a.mood) < 30) {
      const p = propPos('bed'); tx = p.x + (Math.random() - .5) * 6; ty = p.y - 6;
      state = 'sleep';
    } else {
      if (Math.random() < .45) { tx = 12 + Math.random() * 76; ty = 68 + Math.random() * 16; }
      if (!state && clamp100(a.mood) >= 80 && Math.random() < .25) state = 'happy';
    }
    const nx = clampPos(pos.x + (tx - pos.x) * .18, 8, 92);
    const ny = clampPos(pos.y + (ty - pos.y) * .18, 60, 90);
    layout().animals[a.id] = { x: Math.round(nx * 10) / 10, y: Math.round(ny * 10) / 10 };
    r.state = state;
    if (state && !r.until) r.until = now + 2200;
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
  if (tab === 'care') renderCare(p);
  else if (tab === 'store') renderStore(p);
  else renderDecor(p);
}

function renderCare(p) {
  if (adopt) { renderAdopt(p); return; }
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
      t.append(el('small', '', `今日还可产出 ${readyOutput(x)}/${def?.harvest?.daily || 0} 次`));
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
  const wetHead = a.wet || (weather === 'rain' && !hasRoof(farm.plots, a.plot));
  img.src = artPath(animalStateArt(a.kind, a.variant, animalStateOf(a, wetHead)) || animalArt(a.kind, a.variant));
  img.style.cssText = 'height:72px;width:auto;max-width:80px;object-fit:contain;flex:none;';
  const title = el('div', 'txt');
  title.style.cssText = 'flex:1;';
  title.append(el('b', '', a.name || def?.name || a.kind));
  const vname = def?.variants?.find((v) => v.id === a.variant)?.name;
  title.append(el('small', '', `${vname ? vname + ' · ' : ''}占 ${capLabel(def?.cap)} · 第 ${(farm.plots || []).findIndex((pl) => pl.key === a.plot) + 1} 块地`));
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
  const moodNow = animalMood(a, a.wet || (weather === 'rain' && !hasRoof(farm.plots, a.plot)));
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
    card.append(el('span', 'badgeLine', `今日${gd?.name || h.good}：${a.count || 0}/${h.daily} 次（没领不累积）`));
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
    const isHarvest = !!(d.harvest || h?.action === id);
    const note = [costText ? `用 ${costText}` : '', earnText, isHarvest ? `产出 ${goodDef(h.good)?.icon || ''}${goodDef(h.good)?.name || ''}（今日剩 ${readyOutput(a)} 次）` : ''].filter(Boolean).join(' · ');
    const row = el('div', 'item');
    const t = el('div', 'txt');
    t.append(el('b', '', `${d.name}${isHarvest ? ' · 产出' : ''}`));
    t.append(el('small', '', note || '轻柔照顾一下'));
    row.append(t);
    const lack = Object.entries(d.cost || {}).some(([g, n]) => goodsOf(g) < n);
    row.append(btn(lack ? '缺耗材' : '开始', lack ? 'soft' : 'primary', () => {
      if (lack) { tab = 'store'; render(); toast('耗材不够啦，去仓库赚一点或补货吧！'); return; }
      doAction(a, id);
    }, lack));
    actCard.append(row);
  }
  actCard.append(el('p', 'hint', '照着提示拖一拖、划一划、按一按就能完成；实在不方便也可以点「直接完成」。'));
  p.append(actCard);
}

function renderAdopt(p) {
  const def = animalDef(adopt.kind);
  const card = el('div', 'card');
  card.append(el('h3', '', `领养 · 第 ${(farm.plots || []).findIndex((pl) => pl.key === adopt.plot) + 1} 块地第 ${adopt.slot + 1} 格`));
  card.append(el('p', '', `每块地有 ${FARM_UNITS_PER_PLOT} 个单位格，每格可容纳 ${FARM_CAP_PER_UNIT} 点体型：荷兰猪/鹦鹉占 1/4 格，小兔/乌龟占半格，小猫/小狗/小羊占 1 格，小牛/小马占 2 格。`));
  const list = el('div');
  for (const d of Object.values(FARM_ANIMALS)) {
    const can = farmCanPlace(d.id, adopt.plot, adopt.slot, farm.animals);
    const opt = el('button', `animalOpt${d.id === adopt.kind ? ' primary' : ''}`);
    opt.type = 'button';
    opt.disabled = !can || stars < d.price;
    const img = el('img');
    img.src = artPath(animalArt(d.id, d.id === adopt.kind ? adopt.variant : d.variants?.[0]?.id));
    const t = el('div', 'txt');
    t.append(el('b', '', `${d.name} · ★${d.price}`));
    t.append(el('small', '', `占 ${capLabel(d.cap)} · 每天可产出 ${d.harvest?.daily || 0} 次${can ? '' : ' · 这里放不下'}`));
    opt.append(img, t);
    opt.onclick = () => { adopt.kind = d.id; adopt.variant = d.variants?.[0]?.id; render(); };
    list.append(opt);
  }
  card.append(list);
  if (def?.variants?.length) {
    card.append(el('p', 'hint', '选花色：'));
    const vs = el('div', 'variants');
    for (const v of def.variants) {
      vs.append(btn(v.name, v.id === adopt.variant ? 'primary' : 'soft', () => { adopt.variant = v.id; render(); }));
    }
    card.append(vs);
  }
  card.append(btn(`花 ${def?.price || 0} 颗星领养`, 'green', () => adoptAnimal(), stars < (def?.price || 0) || !farmCanPlace(adopt.kind, adopt.plot, adopt.slot, farm.animals)));
  card.append(btn('先不领了', 'soft', () => { adopt = null; render(); }));
  p.replaceChildren(card);
}

function renderStore(p) {
  const card = el('div', 'card');
  card.append(el('h3', '', '农场仓库'));
  card.append(el('p', '', '产出只按「每只动物每天最多 2 次」控制，当天没领不累积；兑换成星星不限次数。'));
  for (const g of Object.values(FARM_GOODS)) {
    const row = el('div', 'item');
    row.append(el('div', 'ico', g.icon));
    const t = el('div', 'txt');
    t.append(el('b', '', `${g.name} × ${goodsOf(g.id)}`));
    t.append(el('small', '', g.sell > 0 ? `兑换 ${g.sell} 颗星/个（不限次数）` : `花 ${g.buy} 颗星补货，或去农场劳动赚取`));
    row.append(t);
    if (g.sell > 0) {
      row.append(btn(`换 ★${g.sell}`, 'green', () => exchange(g.id), goodsOf(g.id) < 1));
    } else {
      row.append(btn('去赚', 'primary', () => earnGood(g.id)));
      row.append(btn(`补 ★${g.buy}`, 'soft', () => buyGood(g.id), stars < g.buy));
    }
    card.append(row);
  }
  p.replaceChildren(card);
}

function renderDecor(p) {
  const card = el('div', 'card');
  card.append(el('h3', '', '给农场添装饰'));
  card.append(el('p', '', '点院子里的地块标签，或点下面的按钮选中地块后添装饰。下雨时，有遮雨顶棚的那一块地不会淋湿小动物；点「布置院子」可拖动摆放，顶棚也能挪到别的地块。'));
  const pick = el('div', 'row');
  if (!sel || sel.type !== 'plot' || !plotByKey(sel.key)) sel = { type: 'plot', key: farm.plots?.[0]?.key };
  for (let i = 0; i < (farm.plots || []).length; i++) {
    const pl = farm.plots[i];
    pick.append(btn(`第 ${i + 1} 块地`, sel.key === pl.key ? 'primary' : 'soft', () => { sel = { type: 'plot', key: pl.key }; render(); }));
  }
  card.append(pick);
  p.append(card);
  const pl = plotByKey(sel?.key);
  if (!pl) return;
  const list = el('div', 'card');
  list.append(el('h3', '', `第 ${(farm.plots || []).findIndex((x) => x.key === pl.key) + 1} 块地的装饰`));
  for (const d of Object.values(FARM_DECOR)) {
    const has = (pl.decor || []).includes(d.id);
    const row = el('div', 'item');
    row.append(el('div', 'ico', d.icon));
    const t = el('div', 'txt');
    t.append(el('b', '', `${d.name}${d.roof ? ' · 防雨' : ''}`));
    t.append(el('small', '', d.desc));
    row.append(t);
    row.append(btn(has ? '已摆好 ✓' : `★${d.price}`, has ? 'soft' : 'primary', () => buyDecor(pl, d.id), has || stars < d.price));
    list.append(row);
  }
  p.append(list);
}

/* ---------------- 业务动作 ---------------- */
async function adoptAnimal() {
  if (!adopt) return;
  const req = { ...adopt }; // 先快照，避免等星星回执期间被下一次选择覆盖
  const d = animalDef(req.kind);
  if (!d || !farmCanPlace(req.kind, req.plot, req.slot, farm.animals)) { toast('这里放不下这只小动物哦'); return; }
  const ok = await askStars(-d.price);
  if (!ok) { toast('星星不够啦，先去兑换一点吧！'); render(); return; }
  const a = {
    id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    kind: d.id, variant: req.variant, plot: req.plot, slot: req.slot,
    name: d.name, full: 60, clean: 80, mood: 70, wet: false,
    day: todayKey(), count: 0,
    bond: 0, bondGain: 0, bondGainDay: '', lastTick: Date.now(),
  };
  farm.animals ||= [];
  farm.animals.push(a);
  syncData();
  if (adopt && adopt.plot === req.plot && adopt.slot === req.slot) adopt = null;
  sel = { type: 'animal', id: a.id };
  render();
  toast(`${d.name}来农场啦！`);
}

async function exchange(id) {
  const g = goodDef(id);
  if (!g || goodsOf(id) < 1) return;
  const ok = await askStars(g.sell);
  if (!ok) return;
  addGood(id, -1);
  syncData();
  render();
  toast(`换到 ★${g.sell} 颗星！`);
}

async function buyGood(id) {
  const g = goodDef(id);
  if (!g || stars < g.buy) return;
  const ok = await askStars(-g.buy);
  if (!ok) { toast('星星不够啦！'); render(); return; }
  addGood(id, 1);
  syncData();
  render();
  toast(`补货 ${g.name} ×1`);
}

async function buyDecor(pl, id) {
  const d = FARM_DECOR[id];
  if (!d || !pl || (pl.decor || []).includes(id) || stars < d.price) return;
  const ok = await askStars(-d.price);
  if (!ok) { toast('星星不够啦！'); render(); return; }
  pl.decor ||= [];
  pl.decor.push(id);
  if (d.roof) {
    for (const a of farm.animals || []) if (a.plot === pl.key) a.wet = false;
  }
  syncData();
  render();
  toast(d.roof ? '遮雨顶棚摆好啦！这块地的小动物不会淋湿了～' : `${d.name}摆好啦！`);
}

function finishAction(a, actionId) {
  const d = actionDef(actionId);
  if (!d || !animalById(a.id)) return;
  const lack = Object.entries(d.cost || {}).some(([g, n]) => goodsOf(g) < n);
  if (lack) { toast('耗材不够啦！'); return; }
  for (const [g, n] of Object.entries(d.cost || {})) addGood(g, -n);
  for (const [k, v] of Object.entries(d.care || {})) a[k] = clamp((a[k] ?? 60) + v);
  if (actionId === 'wash' || actionId === 'dry') a.wet = false;
  for (const [g, n] of Object.entries(d.earn || {})) addGood(g, n);
  const day = dailySync();
  day.care = (Number(day.care) || 0) + 1;
  const h = animalDef(a.kind)?.harvest;
  const isHarvest = !!(d.harvest || h?.action === actionId);
  let msg = `${d.name}完成啦！`;
  if (isHarvest) {
    if (a.day !== todayKey()) { a.day = todayKey(); a.count = 0; }
    if (a.count < h.daily) {
      a.count += 1;
      addGood(h.good, 1);
      day.harvest = (Number(day.harvest) || 0) + 1;
      msg = `得到 ${goodDef(h.good)?.icon || ''}${goodDef(h.good)?.name || h.good} ×1！今日 ${a.count}/${h.daily} 次`;
    } else {
      msg = `${d.name}完成啦，不过今天已经产出 ${h.daily} 次，明天再来哦！`;
    }
  } else if (Object.keys(d.earn || {}).length) {
    const e = Object.entries(d.earn)[0];
    msg = `赚到 ${goodDef(e[0])?.icon || ''}${goodDef(e[0])?.name || e[0]} ×${e[1]}！`;
  }
  const levelUp = addBond(a, d.bond ?? (isHarvest ? 3 : 5));
  if (levelUp) msg += ` 亲密度升到「${bondLevel(a.bond).name}」啦！`;
  if (weather === 'rain' && !hasRoof(farm.plots, a.plot)) msg += ' 下雨没顶棚，小心淋湿哦！';
  syncData();
  render();
  toast(msg);
}

function doAction(a, actionId) {
  const d = actionDef(actionId);
  if (!d) return;
  const def = animalDef(a.kind);
  openGesture({
    title: `${a.name || def?.name} · ${d.name}`,
    hint: gestureHint(d.gesture),
    gesture: d.gesture,
    toolIcon: gestureIcon(d.gesture),
    targetImg: artPath(animalArt(a.kind, a.variant)),
    done: () => finishAction(a, actionId),
  });
}

const gestureHint = (g) => ({
  drag_to_bowl: '把左边的道具拖到小动物跟前的圈里',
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
  const cfg = {
    litter: { gesture: 'drag_clumps', icon: '铲', count: 1, hint: '在猫砂盆里来回划拉，铲出干净猫砂' },
    catfood: { gesture: 'drag_to_bowl', icon: '拖', count: 1, hint: '把粮袋拖到食盆，整理好猫粮' },
    grass: { gesture: 'scrub_bubbles', icon: '割', count: 2, hint: '在草地上来回割草，捆成牧草' },
  }[id];
  if (!cfg) return;
  openGesture({
    title: `去赚 ${g.name}`,
    hint: cfg.hint,
    gesture: cfg.gesture,
    toolIcon: cfg.icon,
    targetHtml: id === 'grass' ? '草地' : id === 'catfood' ? '食盆' : '猫砂盆',
    done: () => { addGood(id, cfg.count); syncData(); render(); toast(`赚到 ${g.name} ×${cfg.count}！`); },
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

function localPt(e) {
  const r = $('#gestureStage').getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
}
function setBar(pct) { $('#gestureBar').style.width = `${Math.min(100, Math.round(pct))}%`; }
function bubble(x, y) {
  const d = document.createElement('span');
  d.className = 'fxDot';
  d.style.left = `${x - 8}px`;
  d.style.top = `${y - 8}px`;
  $('#gestureFx').append(d);
  setTimeout(() => d.remove(), 820);
}
function openGesture(cfg) {
  gestureCfg = cfg;
  gId = null; gLast = null; gDist = 0; gDone = false; gTouchRescue = false;
  $('#gestureTitle').textContent = cfg.title;
  $('#gestureHint').textContent = cfg.hint;
  const target = $('#gestureTarget');
  target.replaceChildren();
  if (cfg.targetImg) { const img = document.createElement('img'); img.src = cfg.targetImg; img.alt = ''; target.append(img); }
  else target.textContent = cfg.targetHtml || '小动物';
  const tool = $('#gestureTool');
  tool.textContent = cfg.toolIcon || '动';
  tool.style.transform = '';
  tool.dataset.dx = '0'; tool.dataset.dy = '0';
  tool.classList.toggle('drop', cfg.gesture === 'drag_to_bowl');
  $('#gestureFx').replaceChildren();
  setBar(0);
  $('#gesture').hidden = false;
}
function closeGesture() {
  if (gHold) { clearInterval(gHold); gHold = null; }
  gestureCfg = null;
  gId = null; gLast = null; gDist = 0; gDone = false; gTouchRescue = false;
  $('#gesture').hidden = true;
}
function completeGesture() {
  if (gDone || !gestureCfg) return;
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
    const tool = $('#gestureTool');
    tool.style.transform = `translate(${dx + (tool.dataset.dx ? Number(tool.dataset.dx) : 0)}px, ${dy + (tool.dataset.dy ? Number(tool.dataset.dy) : 0)}px)`;
    tool.dataset.dx = String((tool.dataset.dx ? Number(tool.dataset.dx) : 0) + dx);
    tool.dataset.dy = String((tool.dataset.dy ? Number(tool.dataset.dy) : 0) + dy);
    const r = $('#gestureStage').getBoundingClientRect();
    const cx = r.left + 24 + 32 + (Number(tool.dataset.dx) || 0);
    const cy = r.top + r.height / 2 + (Number(tool.dataset.dy) || 0);
    const tx = r.left + r.width / 2, ty = r.top + r.height * 0.48;
    setBar(Math.max(0, 100 - Math.hypot(cx - tx, cy - ty) / 2.2));
    if (Math.hypot(cx - tx, cy - ty) < 78) completeGesture();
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
  $('#gestureSkip').onclick = () => completeGesture();
}

/* ---------------- 与主程序同步 ---------------- */
window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || typeof d !== 'object') return;
  if (d.type === 'farm-sync') {
    if (d.id && pending.has(d.id)) {
      const fn = pending.get(d.id);
      pending.delete(d.id);
      if (Number.isFinite(d.stars)) stars = d.stars;
      fn(!!d.ok);
      render();
      return;
    }
    if (Number.isFinite(d.stars)) stars = d.stars;
    if (d.farm) { farm = d.farm; todaySync(); }
    setWeather(d.weather || farm.weather);
    render();
  } else if (d.type === 'farm-weather') {
    setWeather(d.weather);
  }
});
function setWeather(w) {
  const next = w === 'rain' ? 'rain' : 'sunny';
  const changed = weather !== next;
  weather = next;
  farm.weather = weather;
  if (changed) {
    if (weather === 'rain') {
      for (const a of farm.animals || []) {
        if (!hasRoof(farm.plots, a.plot)) {
          a.wet = true;
          a.clean = Math.max(0, clamp(a.clean) - 8);
          a.mood = Math.max(0, clamp(a.mood) - 4);
        }
      }
      syncData();
      toast('下雨啦！没顶棚的小动物淋湿了，去「装饰」加个顶棚吧！');
    } else {
      for (const a of farm.animals || []) a.wet = false;
      syncData();
      toast('雨停啦，太阳出来咯！小动物都干爽了～');
    }
    if (window.parent !== window) send({ type: 'farm-weather-report', weather });
  }
  render();
}
window.setWeather = setWeather; // 天气系统接口

document.querySelectorAll('#tabs button').forEach((b) => {
  b.onclick = () => { tab = b.dataset.tab; adopt = null; render(); };
});
$('#sideCollapse').addEventListener('click', () => setSideCollapsed(true));
$('#sideToggle').addEventListener('click', () => setSideCollapsed(!sideCollapsed));
$('#layoutBtn').addEventListener('click', () => toggleLayout());
$('#resetLayoutBtn').addEventListener('click', () => {
  layout().props = {};
  layout().animals = {};
  syncData();
  renderYard();
  toast('已恢复默认布局');
});
$('#exit').addEventListener('click', () => {
  todaySync();
  syncData();
  send({ type: 'farm-exit', data: snapshot() });
});
bindGesture();
bindLayout();
renderScatter();
renderSideFences();
setSideCollapsed(window.innerWidth <= 900);
setInterval(stepAnimals, 1600);

// 测试钩子（供自动化回归）
window.__farm = {
  state: () => ({ stars, weather, tab, sel, daily: dailySync(), careDays: Number(farm.careDays) || 0, farm: JSON.parse(JSON.stringify(farm)) }),
  sync: (s, f) => { stars = s; if (f) farm = f; render(); },
  adopt: (kind, variant, plot, slot) => { adopt = { kind, variant, plot, slot }; tab = 'care'; render(); },
  doAction: (id, actionId) => doAction(animalById(id), actionId),
  applyAction: (id, actionId) => finishAction(animalById(id), actionId),
  finish: () => completeGesture(),
  earnGood,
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
  yardState: () => ({ sideCollapsed, layoutMode, props: yardProps(), animals: (farm.animals || []).map((a, i) => ({ id: a.id, ...animalPos(a, i), state: visualState(a, wetOf(a)) })) }),
  exit: () => $('#exit').click(),
};

send({ type: 'farm-hello' });
if (window.parent === window) render(); // 单独打开时直接显示空农场
