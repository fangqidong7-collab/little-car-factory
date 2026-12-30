// 镇长供货委托：镇民来电求助 → 接下供货单 → 自己选路弄货 → 装车核对 → 开回店铺卸货上架
// 和「出一道算数/英文题」不同：认英文、数数量都发生在搬货与装车动作里。
import { say, sfx } from './audio.js';
import { account, persistAccount, addStars, recordWord, logLearn, CELL } from './account.js';

const $ = (s) => document.querySelector(s);

export const SHOPS = {
  fruit: { id: 'fruit', name: '水果店', who: '小熊', icon: '🍎', line: 'ord_call_fruit', text: '镇长！水果卖光啦，能帮我抓些水果送回来吗？', pos: [2 * CELL, 2 * CELL] },
  bakery: { id: 'bakery', name: '面包店', who: '小猪', icon: '🥖', line: 'ord_call_bakery', text: '镇长！要做面包啦，材料不够了，能帮我运些回来吗？', pos: [2 * CELL, -2 * CELL] },
  depot: { id: 'depot', name: '镇上货站', who: '货站叔叔', icon: '🏪', text: '原料都在这儿啦，照着供货单搬上车吧！', pos: [-2 * CELL, 2 * CELL] },
};

export const GOODS = {
  apple: { zh: '苹果', en: 'Apple', icon: '🍎', kind: 'fruit', line: 'en_word_apple' },
  banana: { zh: '香蕉', en: 'Banana', icon: '🍌', kind: 'fruit', line: 'en_word_banana' },
  orange: { zh: '橙子', en: 'Orange', icon: '🍊', kind: 'fruit', line: 'en_word_orange' },
  grape: { zh: '葡萄', en: 'Grape', icon: '🍇', kind: 'fruit', line: 'en_word_grape' },
  pear: { zh: '梨', en: 'Pear', icon: '🍐', kind: 'fruit', line: 'en_word_pear' },
  peach: { zh: '桃子', en: 'Peach', icon: '🍑', kind: 'fruit', line: 'en_word_peach' },
  flour: { zh: '面粉', en: 'Flour', icon: '🌾', kind: 'supply', line: 'en_word_flour' },
  milk: { zh: '牛奶', en: 'Milk', icon: '🥛', kind: 'supply', line: 'en_word_milk' },
  sugar: { zh: '白糖', en: 'Sugar', icon: '🍯', kind: 'supply', line: 'en_word_sugar' },
  egg: { zh: '鸡蛋', en: 'Egg', icon: '🥚', kind: 'supply', line: 'en_word_egg' },
};
export const FRUIT_GOODS = Object.keys(GOODS).filter((k) => GOODS[k].kind === 'fruit');
export const SUPPLY_GOODS = Object.keys(GOODS).filter((k) => GOODS[k].kind === 'supply');

const HTML = `
<div id="ordCall" class="ordMask" hidden><div class="ordBox ordCallBox">
  <div class="ordHead"><span class="ordIcon" id="ordCallIcon">🍎</span><div class="ordTitle"><b id="ordCallShop">水果店来电话啦</b><small id="ordCallWho">小熊镇民</small></div><button id="ordCallX" type="button" class="ordX" aria-label="先不接">×</button></div>
  <p class="ordLine" id="ordCallLine"></p>
  <div class="ordSlip"><div class="ordSlipTitle">📋 供货单</div><div class="ordSlipItems" id="ordCallItems"></div></div>
  <div class="ordRow"><button id="ordCallNo" type="button" class="ordSec">先等一下</button><button id="ordCallYes" type="button" class="ordPri">接下这单</button></div>
</div></div>
<div id="ordSheet" class="ordMask" hidden><div class="ordBox">
  <div class="ordHead"><span class="ordIcon" id="ordSheetIcon">📋</span><div class="ordTitle"><b id="ordSheetTitle">镇长的供货单</b><small id="ordSheetSub"></small></div><button id="ordSheetX" type="button" class="ordX" aria-label="关闭">×</button></div>
  <div class="ordSlip"><div class="ordSlipTitle" id="ordSlipTitle">📋 水果店要这些</div><div class="ordSlipItems" id="ordSheetItems"></div></div>
  <p class="ordProgress" id="ordSheetProgress"></p>
  <div class="ordWays" id="ordSheetWays"></div>
</div></div>
<div id="ordLoad" class="ordMask" hidden><div class="ordBox ordLoadBox">
  <div class="ordHead"><span class="ordIcon">🚚</span><div class="ordTitle"><b>装车前，先核对物品</b><small id="ordLoadSub">照着供货单，一件件搬上车</small></div><button id="ordLoadX" type="button" class="ordX" aria-label="关上车厢">×</button></div>
  <div class="ordSlip"><div class="ordSlipTitle">📋 供货单</div><div class="ordSlipItems" id="ordLoadItems"></div></div>
  <div class="ordTruck" id="ordTruck"></div>
  <div class="ordGoods" id="ordGoods"></div>
</div></div>
<div id="ordDone" class="ordMask" hidden><div class="ordBox ordDoneBox">
  <div class="ordIconBig" id="ordDoneIcon">🍎</div>
  <h2 id="ordDoneTitle">送好啦！</h2>
  <p id="ordDoneText"></p>
  <div class="ordGift"><i class="star on"></i><b>+4</b></div>
  <div class="ordRow"><button id="ordDoneOk" type="button" class="ordPri">好啦，回小镇</button></div>
</div></div>`;

const listeners = new Set();
let pendingCall = null;
let loadMode = 'crate'; // 'pack' 散果分装封箱 | 'crate' 成箱搬上车

export const onOrderChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = (ev = 'change') => listeners.forEach((fn) => { try { fn(ev, account.orders.active); } catch {} });
const save = (ev = 'change') => { persistAccount(); emit(ev); };
export const active = () => account.orders?.active || null;

const mix = (list) => [...list].sort(() => Math.random() - 0.5);
const keyOf = (o) => (o.shop === 'fruit' ? 'f' : 'b') + o.items.map((i) => `${i.id}${i.n}`).join('-');

// 供货单按模板随机生成：水果店 2 种水果各 3~5 个，面包店 2 种原料各 2~3 箱
export function makeOrder(shop) {
  const lastKey = account.orders?.lastKey || '';
  let order = null;
  for (let k = 0; k < 8; k++) {
    if (shop === 'fruit') {
      const [a, b] = mix(FRUIT_GOODS);
      const n1 = 3 + Math.floor(Math.random() * 3), n2 = 3 + Math.floor(Math.random() * 3);
      order = { shop: 'fruit', items: [{ id: a, n: n1 }, { id: b, n: n2 }] };
    } else {
      const [a, b] = mix(SUPPLY_GOODS);
      const n1 = 2 + Math.floor(Math.random() * 2), n2 = 2 + Math.floor(Math.random() * 2);
      order = { shop: 'bakery', items: [{ id: a, n: n1 }, { id: b, n: n2 }] };
    }
    if (keyOf(order) !== lastKey) break;
  }
  return {
    id: `o${Date.now()}${Math.floor(Math.random() * 999)}`,
    shop, items: order.items,
    gathered: Object.fromEntries(order.items.map((i) => [i.id, 0])),
    loaded: Object.fromEntries(order.items.map((i) => [i.id, 0])),
    stage: 'gather',
  };
}

// 在货站把供货单上的原料一次领齐（领完还要照单装车核对）
export function collectAll() {
  const o = active();
  if (!o || o.shop !== 'bakery' || o.stage !== 'gather') return false;
  o.items.forEach((i) => { o.gathered[i.id] = i.n; });
  save('gather');
  return true;
}

// 小镇电话：救援与供货交替，不让任何一边被挤掉
export function pickCallType() {
  const o = account.orders;
  if (o?.lastCall === 'rescue') return Math.random() < 0.72 ? (Math.random() < 0.5 ? 'fruit' : 'bakery') : 'rescue';
  return Math.random() < 0.5 ? 'rescue' : (o?.lastCall === 'fruit' ? 'bakery' : 'fruit');
}

export const needOf = (id) => active()?.items?.find((i) => i.id === id)?.n || 0;
export const gatheredOf = (id) => Math.min(needOf(id), active()?.gathered?.[id] || 0);
export const loadedOf = (id) => active()?.loaded?.[id] || 0;
export const progress = () => {
  const o = active();
  if (!o) return { got: 0, total: 0, done: false };
  const total = o.items.reduce((s, i) => s + i.n, 0);
  const got = o.items.reduce((s, i) => s + Math.min(i.n, o.gathered[i.id] || 0), 0);
  return { got, total, done: got >= total };
};

// 抓水果 / 大冒险拾货时调用：只记供货单上要的东西，进度自动共享
export function collectGood(id, n = 1) {
  const o = active();
  if (!o || o.stage !== 'gather' || !needOf(id)) return false;
  const before = o.gathered[id] || 0;
  const after = Math.min(needOf(id), before + n);
  if (after === before) return false;
  o.gathered[id] = after;
  save('gather');
  return true;
}

function slipHTML(items, extra = '') {
  return items.map((i) => {
    const g = GOODS[i.id] || { icon: '📦', en: i.id, zh: i.id };
    return `<span class="ordSlipItem"><i>${g.icon}</i><b>${g.en}</b><small>${g.zh} ×${i.n}</small></span>`;
  }).join('') + extra;
}

function ensureUI() {
  if ($('#ordCall')) return;
  document.body.insertAdjacentHTML('beforeend', HTML);
  $('#ordCallX').onclick = $('#ordCallNo').onclick = () => decline();
  $('#ordCallYes').onclick = () => accept();
  $('#ordSheetX').onclick = () => { sfx.pop(); hide('ordSheet'); };
  $('#ordLoadX').onclick = () => { sfx.pop(); hide('ordLoad'); };
  $('#ordDoneOk').onclick = () => { sfx.pop(); hide('ordDone'); };
  $('#ordGoods').onclick = (e) => {
    const b = e.target.closest('button[data-id]');
    if (b && !b.disabled) loadOne(b.dataset.id, b);
  };
  $('#ordSheetWays').onclick = (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    sfx.pop();
    if (act === 'fruit' || act === 'adventure') { hide('ordSheet'); window.__ordGo?.(act); }
    else if (act === 'depot') { hide('ordSheet'); window.__ordGo?.('depot'); }
    else if (act === 'load') openLoad();
    else if (act === 'deliver') { hide('ordSheet'); window.__ordDeliver?.(); }
    else if (act === 'new') { hide('ordSheet'); startCall(Math.random() < 0.5 ? 'fruit' : 'bakery'); }
  };
  window.__ordGo = window.__ordGo || (() => {});
  window.__ordDeliver = window.__ordDeliver || (() => {});
}

const show = (id) => { ensureUI(); $(`#${id}`).hidden = false; };
const hide = (id) => { const el = $(`#${id}`); if (el) el.hidden = true; };
const hideAll = () => ['ordCall', 'ordSheet', 'ordLoad', 'ordDone'].forEach(hide);

export function startCall(shop) {
  if (active()) { openSheet(); return; }
  ensureUI();
  pendingCall = SHOPS[shop] ? shop : 'fruit';
  const s = SHOPS[pendingCall];
  const preview = makeOrder(pendingCall);
  $('#ordCallIcon').textContent = s.icon;
  $('#ordCallShop').textContent = `${s.name}来电话啦`;
  $('#ordCallWho').textContent = `${s.who}镇民`;
  $('#ordCallLine').textContent = `「${s.text}」`;
  $('#ordCallItems').innerHTML = slipHTML(preview.items);
  show('ordCall');
  say(s.line);
}

export function decline() {
  sfx.pop();
  pendingCall = null;
  hide('ordCall');
}

export function accept() {
  if (!pendingCall) return;
  const shop = pendingCall;
  pendingCall = null;
  hide('ordCall');
  takeOrder(shop);
}

// 主动接单（点小镇店铺或「店里有事」按钮）；3D 供货模式用 silent 避免再弹静态供货单
export function takeOrder(shop, silent = false) {
  if (active()) { if (!silent) openSheet(); return; }
  const o = makeOrder(SHOPS[shop] ? shop : 'fruit');
  account.orders.active = o;
  account.orders.lastCall = o.shop;
  save();
  emit('accepted');
  if (!silent) { say('ord_accept'); openSheet(); }
}

export function openSheet() {
  const o = active();
  if (!o) { startCall(Math.random() < 0.5 ? 'fruit' : 'bakery'); return; }
  ensureUI();
  hide('ordCall'); hide('ordLoad'); hide('ordDone');
  const s = SHOPS[o.shop];
  const p = progress();
  $('#ordSheetIcon').textContent = s.icon;
  $('#ordSheetTitle').textContent = `${s.name}的供货单`;
  $('#ordSheetSub').textContent = `${s.who}拜托镇长帮忙`;
  $('#ordSlipTitle').textContent = `📋 ${s.name}要这些`;
  $('#ordSheetItems').innerHTML = slipHTML(o.items);
  const done = p.done;
  $('#ordSheetProgress').textContent = done
    ? (o.stage === 'deliver' ? '🚚 货装好啦，快送到店里去！' : '✅ 货都弄齐啦，可以装车了！')
    : `手上已有 ${p.got} / ${p.total} 件`;
  const ways = [];
  if (!done && o.shop === 'fruit') {
    ways.push(`<button type="button" data-act="fruit">🌳 去抓水果</button>`);
    ways.push(`<button type="button" data-act="adventure">🚗 大冒险顺路抓</button>`);
  } else if (!done && o.shop === 'bakery') {
    ways.push(`<button type="button" data-act="depot">🏪 去货站取料</button>`);
    ways.push(`<button type="button" data-act="adventure">🚗 大冒险顺路装</button>`);
  }
  if (done && o.stage !== 'deliver') ways.push(`<button type="button" class="ordPri" data-act="load">🚚 装车核对</button>`);
  if (o.stage === 'deliver') ways.push(`<button type="button" class="ordPri" data-act="deliver">📍 开去${s.name}卸货</button>`);
  $('#ordSheetWays').innerHTML = ways.join('');
  show('ordSheet');
}

// 装车：水果是散果分装封箱，面包是成箱搬上车；两者都是「点一件装一件、错了弹回」
export function openLoad() {
  const o = active();
  if (!o || !progress().done) return;
  ensureUI();
  hide('ordSheet'); hide('ordCall'); hide('ordDone');
  loadMode = o.shop === 'fruit' ? 'pack' : 'crate';
  $('#ordLoadSub').textContent = loadMode === 'pack'
    ? '把散果分装进贴着英文的箱子，装满就封箱上车'
    : '照着供货单，把对的货箱一件件搬上车';
  $('#ordLoadItems').innerHTML = slipHTML(o.items);
  renderLoad();
  show('ordLoad');
  say(loadMode === 'pack' ? 'ord_pack_tip' : 'ord_load_tip');
}

function renderLoad() {
  const o = active();
  if (!o) return;
  $('#ordTruck').innerHTML = o.items.map((i) => {
    const g = GOODS[i.id];
    const n = o.loaded[i.id] || 0;
    return `<div class="ordSlot${n >= i.n ? ' full' : ''}"><span>${g.icon} ${g.en}</span><b>${n}/${i.n}</b></div>`;
  }).join('');
  const decoys = (o.shop === 'fruit' ? FRUIT_GOODS : SUPPLY_GOODS).filter((id) => !needOf(id));
  const list = mix([...o.items.map((i) => i.id), ...mix(decoys).slice(0, 2)]);
  $('#ordGoods').innerHTML = list.map((id) => {
    const g = GOODS[id];
    const left = Math.max(0, (o.gathered[id] || 0) - (o.loaded[id] || 0));
    const need = needOf(id);
    return `<button type="button" data-id="${id}" class="ordGood${need ? ' want' : ''}"><i>${g.icon}</i><b>${g.en}</b><small>${loadMode === 'pack' ? '分装' : '搬箱'} · 手上 ${left}</small></button>`;
  }).join('');
}

function loadOne(id, btn) {
  const o = active();
  if (!o) return;
  if (!needOf(id)) {
    btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump', 'no');
    sfx.nope();
    say('ord_load_wrong');
    return;
  }
  const left = (o.gathered[id] || 0) - (o.loaded[id] || 0);
  if (left <= 0 || (o.loaded[id] || 0) >= needOf(id)) {
    sfx.nope();
    say('ord_load_wrong');
    return;
  }
  o.loaded[id] = (o.loaded[id] || 0) + 1;
  recordWord(GOODS[id].en);
  sfx.pop();
  btn.classList.add('ok');
  const slot = $('#ordTruck').children[[...o.items].findIndex((i) => i.id === id)];
  slot?.classList.remove('beat'); void slot?.offsetWidth; slot?.classList.add('beat');
  save();
  const all = o.items.every((i) => (o.loaded[i.id] || 0) >= i.n);
  if (all) {
    o.stage = 'deliver';
    save();
    emit('loaded');
    sfx.ding();
    say('ord_loaded');
    setTimeout(() => {
      if (active()?.id === o.id && active().stage === 'deliver') { hide('ordLoad'); openSheet(); }
    }, 1500);
  } else {
    say(GOODS[id].line);
    renderLoad();
  }
}

// 由小镇的送货小车到达店门口时调用：卸货上架，店铺变亮，结算星星
// silent 给 3D 供货模式用：星星、词卡和存档照常，结算画面与台词交给 3D 现场
export function markDelivered(silent = false) {
  const o = active();
  if (!o || o.stage !== 'deliver') return false;
  const s = SHOPS[o.shop];
  account.orders.active = null;
  account.orders.lastKey = keyOf(o);
  account.orders.done[o.shop] = (account.orders.done[o.shop] || 0) + 1;
  o.items.forEach((i) => recordWord(GOODS[i.id].en));
  logLearn('d', `order_${o.shop}`);
  addStars(4);
  save();
  emit('delivered', o.shop);
  if (!silent) {
    hideAll();
    show('ordDone');
    $('#ordDoneIcon').textContent = s.icon;
    $('#ordDoneTitle').textContent = `${s.name}收到货啦！`;
    $('#ordDoneText').textContent = `${s.who}把货一箱箱摆上货架，${s.name}亮起灯，开门营业啦！`;
    sfx.badge();
    say(`ord_thanks_${o.shop}`);
  }
  return true;
}

// 小镇顶栏按钮的简短状态
export function statusText() {
  const o = active();
  if (!o) return '📋 店里有事';
  const s = SHOPS[o.shop];
  if (o.stage === 'deliver') return `🚚 送到${s.name}`;
  const p = progress();
  if (p.done && o.stage === 'gather') return '📦 货齐啦，去装车！';
  return `${s.icon} ${p.got}/${p.total}`;
}

export function onGo(fn) { window.__ordGo = fn; }
export function onDeliver(fn) { window.__ordDeliver = fn; }

// 进度变化时，若供货单正开着就跟着刷新，让孩子马上看到「装车核对」按钮
onOrderChange(() => { const el = $('#ordSheet'); if (el && !el.hidden) openSheet(); });
