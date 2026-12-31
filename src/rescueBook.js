// 救援总局的档案室：救援图鉴 + 勋章册，安在小镇自己盖的市政大楼里。
// 完成一次救援就把档案送回总局，点亮图鉴、颁发勋章。
import { account, persistAccount, CIVIC_TYPES } from './account.js';
import { CALLS } from './rescueData.js';
import { sfx } from './audio.js';

export const HQ_NAMES = {
  firehouse: '消防站', police: '警察局', clinic: '诊所', post: '邮局',
  library: '图书馆', bank: '银行', market: '超市', cafe: '咖啡馆',
};
export const HQ_ICONS = {
  firehouse: '🚒', police: '🚓', clinic: '🚑', post: '📮',
  library: '📚', bank: '🏦', market: '🛒', cafe: '☕',
};
// 来电按救援队伍分成六册
export const CATEGORIES = [
  { id: 'fire', name: '消防队', icon: '🔥', color: '#e4695f', games: ['fire', 'fire-picnic', 'ladder-cat'] },
  { id: 'amb', name: '救护队', icon: '🚑', color: '#e35b5b', games: ['ambulance', 'amb-pond', 'amb-bee', 'amb-ice', 'amb-heat'] },
  { id: 'police', name: '交警队', icon: '🚓', color: '#4a90d9', games: ['police-traffic', 'police-chase', 'find-bear', 'manhole', 'fog'] },
  { id: 'work', name: '工程队', icon: '🚜', color: '#f2a33c', games: ['tow', 'tow-tree', 'mud-elephant', 'rockslide', 'bridge', 'snow', 'parcel'] },
  { id: 'service', name: '服务队', icon: '🚌', color: '#6fbf73', games: ['school-bus', 'garbage', 'sprinkler'] },
  { id: 'special', name: '特勤队', icon: '🏗', color: '#8f7fd6', games: ['crane-lift', 'amphibus', 'duo-tree'] },
];
const CAT_OF = Object.fromEntries(CATEGORIES.flatMap((c) => c.games.map((g) => [g, c.id])));
const CALLS_BY_CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, CALLS.filter((x) => CAT_OF[x.game] === c.id)]));

export const RESCUE_BADGES = [
  { id: 'rb_first', icon: '⭐', color: '#f2a33c', name: '第一次出勤', desc: '完成 1 次救援', check: (r) => r.total >= 1 },
  { id: 'rb_fire3', icon: '🔥', color: '#e4695f', name: '灭火小队', desc: '消防队图鉴收集 3 种', check: (r) => catSeen(r, 'fire') >= 3 },
  { id: 'rb_amb3', icon: '✚', color: '#e35b5b', name: '急救小队', desc: '救护队图鉴收集 3 种', check: (r) => catSeen(r, 'amb') >= 3 },
  { id: 'rb_police3', icon: '🛡', color: '#4a90d9', name: '平安小队', desc: '交警队图鉴收集 3 种', check: (r) => catSeen(r, 'police') >= 3 },
  { id: 'rb_work3', icon: '🚜', color: '#f2a33c', name: '工程小队', desc: '工程队图鉴收集 3 种', check: (r) => catSeen(r, 'work') >= 3 },
  { id: 'rb_service3', icon: '🚌', color: '#6fbf73', name: '服务小队', desc: '服务队图鉴收集 3 种', check: (r) => catSeen(r, 'service') >= 3 },
  { id: 'rb_special3', icon: '🏗', color: '#8f7fd6', name: '特勤小队', desc: '特勤队图鉴收集 3 种', check: (r) => catSeen(r, 'special') >= 3 },
  { id: 'rb_10', icon: '🏅', color: '#35a7a0', name: '热心镇长', desc: '累计完成 10 次救援', check: (r) => r.total >= 10 },
  { id: 'rb_20', icon: '🏆', color: '#8f7fd6', name: '救援队长', desc: '累计完成 20 次救援', check: (r) => r.total >= 20 },
  { id: 'rb_allcat', icon: '🌈', color: '#6fbf73', name: '六面出动', desc: '六支队伍各完成至少 1 种', check: (r) => CATEGORIES.every((c) => catSeen(r, c.id) >= 1) },
  { id: 'rb_hq', icon: '🏛', color: '#c8861e', name: '有了总局', desc: '把救援档案室安在小镇大楼里', check: (r) => !!r.hq },
  { id: 'rb_all', icon: '👑', color: '#d98208', name: '救援大全', desc: `集齐全部 ${CALLS.length} 张救援图鉴`, check: (r) => CALLS.every((c) => (r.seen[c.id] || 0) > 0) },
];

function catSeen(r, cat) {
  return CALLS_BY_CAT[cat].filter((c) => (r.seen[c.id] || 0) > 0).length;
}
export const rescueProgress = () => ({
  got: CALLS.filter((c) => (account.rescue?.seen?.[c.id] || 0) > 0).length,
  total: CALLS.length,
  badges: (account.rescue?.badges || []).length,
  badgeTotal: RESCUE_BADGES.length,
  totalRuns: account.rescue?.total || 0,
});

export const hqHouses = () => account.builtHouses.filter((h) => HQ_NAMES[h.t]);
export const hqHouse = () => hqHouses().find((h) => h.t === account.rescue?.hq) || null;

// 盖了市政大楼就自动把总局安在最合适的那栋；孩子随时可以换
export function ensureHQ() {
  const r = account.rescue || (account.rescue = { hq: '', picked: false, seen: {}, badges: [], total: 0, last: '' });
  const built = hqHouses();
  if (!built.length) { r.hq = ''; return ''; }
  if (r.hq && built.some((h) => h.t === r.hq)) return r.hq;
  const pick = ['firehouse', 'police', 'clinic'].find((t) => built.some((h) => h.t === t)) || built[0].t;
  r.hq = pick;
  r.picked = false;
  persistAccount();
  grantBadges(); // 第一次把档案室安进大楼，发「有了总局」勋章
  return pick;
}

export function setHQ(type) {
  if (!HQ_NAMES[type] || !hqHouses().some((h) => h.t === type)) return false;
  account.rescue ||= { hq: '', picked: false, seen: {}, badges: [], total: 0, last: '' };
  account.rescue.hq = type;
  account.rescue.picked = true;
  persistAccount();
  return grantBadges();
}

// 完成一次救援：档案入册，并检查有没有新勋章
export function grantBadges() {
  const r = account.rescue;
  const fresh = RESCUE_BADGES.filter((b) => !r.badges.includes(b.id) && b.check(r));
  if (fresh.length) {
    r.badges.push(...fresh.map((b) => b.id));
    persistAccount();
  }
  return fresh;
}

export function recordRescue(call) {
  if (!call || !call.id) return [];
  const r = account.rescue || (account.rescue = { hq: '', picked: false, seen: {}, badges: [], total: 0, last: '' });
  r.seen[call.id] = (r.seen[call.id] || 0) + 1;
  r.total = (r.total || 0) + 1;
  r.last = call.id;
  if (call.comboKey) {
    r.combos ||= {};
    r.combos[call.comboKey] = (r.combos[call.comboKey] || 0) + 1;
    r.lastCombo = call.comboKey;
  }
  ensureHQ();
  const fresh = grantBadges();
  persistAccount(); // 就算没有新勋章，图鉴和次数也要立刻落盘
  return fresh;
}

/* ---------- 档案室界面 ---------- */
const HTML = `
<div id="rescueBook" hidden>
  <div class="rbBox">
    <div class="rbHead">
      <div><h2 id="rbTitle">救援总局 · 档案室</h2><p id="rbSub"></p></div>
      <button id="rbClose" class="advMini" type="button" aria-label="回小镇">×</button>
    </div>
    <div id="rbHqRow" class="rbHqRow"></div>
    <div id="rbTabs" class="rbTabs">
      <button data-tab="dex" type="button">📖 救援图鉴</button>
      <button data-tab="badge" type="button">🏅 勋章册</button>
    </div>
    <div id="rbBody" class="rbBody"></div>
    <div class="rbFoot">
      <button id="rbDress" type="button" class="rbDress">🎨 装扮这栋楼</button>
      <button id="rbBack" type="button" class="rbBack">🏠 回小镇</button>
    </div>
  </div>
</div>
<div id="rbToast" hidden></div>`;

let ui = null;
let tab = 'dex';
let onCloseHook = null;
let onDressHook = null;
let onHQChangeHook = null;
let toastTimer = 0;

function ensureUI() {
  if (ui) return ui;
  document.body.insertAdjacentHTML('beforeend', HTML);
  ui = document.querySelector('#rescueBook');
  const $ = (s) => ui.querySelector(s);
  $('#rbClose').onclick = () => closeRescueBook();
  $('#rbBack').onclick = () => closeRescueBook();
  $('#rbDress').onclick = () => {
    const fn = onDressHook;
    closeRescueBook(true);
    fn?.();
  };
  $('#rbTabs').querySelectorAll('button').forEach((b) => {
    b.onclick = () => { tab = b.dataset.tab; sfx.click(); render(); };
  });
  return ui;
}

function render() {
  const $ = (s) => ui.querySelector(s);
  const hq = ensureHQ();
  const p = rescueProgress();
  const hqText = hq ? `${HQ_ICONS[hq]} ${HQ_NAMES[hq]}` : '🏕 临时指挥点';
  $('#rbTitle').textContent = `${hqText} · 救援档案室`;
  $('#rbSub').textContent = `救援图鉴 ${p.got}/${p.total} · 勋章 ${p.badges}/${p.badgeTotal} · 出勤 ${p.totalRuns} 次`;
  $('#rbTabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  const row = $('#rbHqRow');
  row.innerHTML = '';
  if (!hq) {
    const tip = document.createElement('p');
    tip.className = 'rbEmpty';
    tip.textContent = '先盖一座消防站、警察局或诊所，就能把救援总局安进去，收藏图鉴和勋章啦！';
    row.append(tip);
    $('#rbDress').hidden = true;
  } else {
    $('#rbDress').hidden = !onDressHook;
    const label = document.createElement('span');
    label.className = 'rbHqLabel';
    label.textContent = '总局设在这栋楼：';
    row.append(label);
    for (const h of hqHouses()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rbHqBtn' + (h.t === hq ? ' on' : '');
      b.textContent = `${HQ_ICONS[h.t] || '🏛'} ${HQ_NAMES[h.t]}`;
      b.onclick = () => {
        if (h.t === hq) return;
        sfx.ding();
        setHQ(h.t);
        onHQChangeHook?.();
        render();
      };
      row.append(b);
    }
  }
  const body = $('#rbBody');
  body.innerHTML = '';
  if (tab === 'dex') renderDex(body);
  else renderBadges(body);
}

function renderDex(body) {
  const seen = account.rescue?.seen || {};
  for (const cat of CATEGORIES) {
    const list = CALLS_BY_CAT[cat.id];
    const got = list.filter((c) => (seen[c.id] || 0) > 0).length;
    const box = document.createElement('section');
    box.className = 'rbSec';
    const head = document.createElement('h3');
    head.innerHTML = `<span class="rbCatDot" style="background:${cat.color}"></span>${cat.icon} ${cat.name}<small>${got}/${list.length}</small>`;
    box.append(head);
    const grid = document.createElement('div');
    grid.className = 'rbGrid';
    for (const c of list) {
      const n = seen[c.id] || 0;
      const cell = document.createElement('div');
      cell.className = 'rbCard' + (n ? ' on' : '');
      cell.style.setProperty('--rbColor', cat.color);
      const icon = document.createElement('b');
      icon.className = 'rbCardIcon';
      icon.textContent = n ? cat.icon : '?';
      const name = document.createElement('span');
      name.textContent = n ? c.text.replace(/！$/, '') : '还没遇到的求助';
      const foot = document.createElement('small');
      foot.textContent = n ? `已帮 ${n} 次` : '等电话响';
      cell.append(icon, name, foot);
      grid.append(cell);
    }
    box.append(grid);
    body.append(box);
  }
}

function renderBadges(body) {
  const owned = new Set(account.rescue?.badges || []);
  const grid = document.createElement('div');
  grid.className = 'rbBadgeGrid';
  for (const b of RESCUE_BADGES) {
    const got = owned.has(b.id);
    const cell = document.createElement('div');
    cell.className = 'rbBadge' + (got ? ' on' : '');
    cell.style.setProperty('--rbColor', b.color);
    const icon = document.createElement('b');
    icon.textContent = got ? b.icon : '🔒';
    const name = document.createElement('span');
    name.textContent = b.name;
    const desc = document.createElement('small');
    desc.textContent = b.desc;
    cell.append(icon, name, desc);
    grid.append(cell);
  }
  body.append(grid);
}

export function openRescueBook({ onDress = null, onClose = null, onHQChange = null } = {}) {
  ensureUI();
  onDressHook = onDress;
  onCloseHook = onClose;
  onHQChangeHook = onHQChange;
  tab = 'dex';
  render();
  ui.hidden = false;
  sfx.ding();
}

export function closeRescueBook(silent = false) {
  if (!ui || ui.hidden) return;
  ui.hidden = true;
  if (!silent) sfx.pop();
  const fn = onCloseHook;
  onCloseHook = null;
  fn?.();
}

export const rescueBookOpen = () => !!ui && !ui.hidden;

export function toastRescueBadges(fresh) {
  if (!fresh || !fresh.length) return;
  ensureUI();
  const el = document.querySelector('#rbToast');
  el.textContent = `🏅 新勋章：${fresh.map((b) => `${b.icon} ${b.name}`).join('、')}，已收进总局！`;
  el.hidden = false;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4200);
}
