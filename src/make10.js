// 凑十乐：点牌凑成 10 就消掉。给孩子的版本：不限时、不惩罚、可退出续玩，关卡从 8 张牌慢慢加到 25 张
import { account, addStars, persistAccount, checkBadges, onAccountChange } from './account.js';
import { say, hush, sfx } from './audio.js';

const $ = (s) => document.querySelector(s);
const rand = Math.random;

/* ---------- 关卡表 ---------- */
// 两数凑十的「好朋友」：5+5、4+6、3+7、2+8、1+9
export const PAIRS = [[5, 5], [4, 6], [3, 7], [2, 8], [1, 9]];
// 三数凑十的组合（从小到大，不重复枚举）
export const TRIPLES = [[1, 1, 8], [1, 2, 7], [1, 3, 6], [1, 4, 5], [2, 2, 6], [2, 3, 5], [2, 4, 4], [3, 3, 4]];
// pool：可用两数对；coverAll：先把 pool 里每种好朋友各出一对，够数后再随机补
export const LEVELS = [
  { id: 'l1', n: 1, name: '第 1 关', sub: '九宫格里找朋友', cols: 3, rows: 3, pairs: 4, triples: 0, pool: [0, 1, 2, 3], coverAll: true, tip: '点两张牌，加起来是 10 就消掉！' },
  { id: 'l2', n: 2, name: '第 2 关', sub: '1 和 9 也来啦', cols: 3, rows: 4, pairs: 6, triples: 0, pool: [0, 1, 2, 3, 4], coverAll: true, tip: '五对好朋友都到齐啦！' },
  { id: 'l3', n: 3, name: '第 3 关', sub: '数字变多了', cols: 4, rows: 4, pairs: 8, triples: 0, pool: [0, 1, 2, 3, 4], coverAll: true, tip: '1 到 9 全都出现啦！' },
  { id: 'l4', n: 4, name: '第 4 关', sub: '三张也能凑十', cols: 4, rows: 4, pairs: 5, triples: 2, pool: [0, 1, 2, 3, 4], coverAll: false, tip: '新玩法：三张牌也能凑成 10 哦！' },
  { id: 'l5', n: 5, name: '第 5 关', sub: '三张牌变多啦', cols: 4, rows: 5, pairs: 4, triples: 4, pool: [0, 1, 2, 3, 4], coverAll: false, tip: '点 2 张或 3 张，凑成 10 就能消！' },
  { id: 'l6', n: 6, name: '第 6 关', sub: '最后的挑战', cols: 5, rows: 5, pairs: 5, triples: 5, pool: [0, 1, 2, 3, 4], coverAll: false, tip: '最后一关，25 张牌！' },
];
export const FREE = { id: 'free', n: 0, name: '自由练习', sub: '随便玩', cols: 5, rows: 5, pairs: 5, triples: 5, pool: [0, 1, 2, 3, 4], coverAll: false, tip: '自由练习，想怎么凑就怎么凑！' };
export const ALL_LEVELS = [...LEVELS, FREE];
export const lvById = (id) => ALL_LEVELS.find((l) => l.id === id) || null;
export const allowTripleOf = (lv) => !!lv && (lv.triples || 0) > 0;
export const isFreeOpen = (m = account.make10) => (m?.passed || []).length >= 6;

/* ---------- 纯逻辑（可单独测试） ---------- */
function shuffle(a, rng = rand) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pickOne = (arr, rng = rand) => arr[Math.floor(rng() * arr.length)];

function pairValues(lv, rng = rand) {
  const out = [];
  const pool = lv.pool || [0, 1, 2, 3, 4];
  if (lv.coverAll) for (const k of pool) out.push([...PAIRS[k]]);
  while (out.length < lv.pairs) out.push([...PAIRS[pickOne(pool, rng)]]);
  return out.slice(0, lv.pairs);
}

function tripleValues(n, rng = rand) {
  const order = shuffle([...TRIPLES.keys()], rng);
  const out = [];
  for (let i = 0; i < n; i++) out.push([...TRIPLES[order[i % order.length]]]);
  return out;
}

// 生成一盘：按「组」出牌，保证开局一定能解；多出来的格子（第 1 关 9 格 8 张）留空
export function makeBoard(lv, rng = rand) {
  const vals = [];
  for (const [a, b] of pairValues(lv, rng)) vals.push(a, b);
  for (const t of tripleValues(lv.triples || 0, rng)) vals.push(...t);
  const total = lv.cols * lv.rows;
  while (vals.length > total) vals.pop();
  while (vals.length < total) vals.push(0);
  shuffle(vals, rng);
  return { lv: lv.id, cols: lv.cols, rows: lv.rows, cells: vals };
}

// 盘面上还在的牌里，找一组能凑成 10 的（先找两张，三数关再找三张）
export function findCombo(cells, allowTriple) {
  const ids = [];
  for (let i = 0; i < cells.length; i++) if (cells[i] > 0) ids.push(i);
  for (let a = 0; a < ids.length; a++) {
    for (let b = a + 1; b < ids.length; b++) {
      if (cells[ids[a]] + cells[ids[b]] === 10) return [ids[a], ids[b]];
    }
  }
  if (allowTriple) {
    for (let a = 0; a < ids.length; a++) {
      for (let b = a + 1; b < ids.length; b++) {
        for (let c = b + 1; c < ids.length; c++) {
          if (cells[ids[a]] + cells[ids[b]] + cells[ids[c]] === 10) return [ids[a], ids[b], ids[c]];
        }
      }
    }
  }
  return null;
}

// 选了这些牌以后怎么判：first=刚选第一张；clear=凑成十；over=超过十；short=不够十/二数关没凑成；
// third=三数关还差一张且盘上有；nomore=三数关还差一张但盘上没有
export function judge(cells, picked, allowTriple) {
  const sum = picked.reduce((s, i) => s + cells[i], 0);
  const n = picked.length;
  if (n === 1) return { kind: 'first', need: 10 - sum };
  if (sum === 10) return { kind: 'clear' };
  if (sum > 10) return { kind: 'over', sum };
  const need = 10 - sum;
  if (n === 2 && allowTriple) {
    const hasNeed = cells.some((v, i) => v === need && !picked.includes(i));
    return { kind: hasNeed ? 'third' : 'nomore', need, hasNeed };
  }
  return { kind: 'short', need };
}

// 整盘无解时「变魔法」：空位不动，把还在的牌重新变成一个能解的牌面；只剩 1 张就收走它
export function rearrange(cells, allowTriple, rng = rand) {
  const slots = [];
  for (let i = 0; i < cells.length; i++) if (cells[i] > 0) slots.push(i);
  const n = slots.length;
  const out = [...cells];
  if (n === 0) return { cells: out, magic: false, removed: [] };
  if (n === 1) {
    out[slots[0]] = 0;
    return { cells: out, magic: true, removed: [slots[0]] };
  }
  const values = [];
  let rest = n;
  if (rest % 2 === 1) {
    if (!allowTriple) {
      // 二数关每次消 2 张，正常不会剩奇数张；万一出现，把最后一张当小星星收走
      const drop = slots[slots.length - 1];
      const keep = slots.slice(0, -1);
      for (let i = 0; i < keep.length; i += 2) values.push(...pickOne(PAIRS, rng));
      shuffle(values, rng);
      const pos = shuffle([...keep], rng);
      pos.forEach((idx, k) => { out[idx] = values[k]; });
      out[drop] = 0;
      return { cells: out, magic: true, removed: [drop] };
    }
    values.push(...pickOne(TRIPLES, rng));
    rest -= 3;
  }
  for (let i = 0; i < rest; i += 2) values.push(...pickOne(PAIRS, rng));
  shuffle(values, rng);
  const pos = shuffle([...slots], rng);
  pos.forEach((idx, k) => { out[idx] = values[k]; });
  return { cells: out, magic: true, removed: [] };
}

export function validBoardBody(b, m = account.make10) {
  if (!b || typeof b !== 'object') return false;
  const lv = lvById(b.lv);
  if (!lv) return false;
  if (lv.id === 'free' ? !isFreeOpen(m) : lv.n > (m.unlocked || 1)) return false;
  if (!Array.isArray(b.cells) || b.cells.length !== lv.cols * lv.rows) return false;
  if (!b.cells.every((v) => Number.isInteger(v) && v >= 0 && v <= 9)) return false;
  return b.cells.filter((v) => v > 0).length >= 2;
}

/* ---------- 牌面配色：每个数字固定一个颜色，孩子看颜色也认得出 ---------- */
const CARD_COLOR = {
  1: { bg: '#ffe1d8', ln: '#e0705a' },
  2: { bg: '#fff0cc', ln: '#dfa22f' },
  3: { bg: '#e7dffa', ln: '#8b76cf' },
  4: { bg: '#daeefb', ln: '#4f8fcd' },
  5: { bg: '#dbf4e3', ln: '#43a160' },
  6: { bg: '#fcdeea', ln: '#d96a94' },
  7: { bg: '#d6f3ef', ln: '#2f9e93' },
  8: { bg: '#f4e3d4', ln: '#b67a4a' },
  9: { bg: '#fcddd9', ln: '#cf5b4e' },
};
const dayNo = () => Math.floor(Date.now() / 86400000);
const nextLevelOf = (lv) => {
  if (!lv || lv.id === 'free') return null;
  if (lv.n < 6) return LEVELS[lv.n];
  return isFreeOpen() ? FREE : null;
};

/* ---------- 游戏本体（DOM 全屏图层） ---------- */
export class Make10 {
  constructor({ onExit } = {}) {
    this.onExit = onExit;
    this.active = false;
    this.board = null;
    this.picked = [];
    this.busy = false;
    this.timers = [];
    $('#m10Exit').onclick = () => this.exit();
    $('#m10Hint').onclick = () => this.hint();
    $('#m10Retry').onclick = () => this.retry();
    $('#m10Again').onclick = () => this.again();
    $('#m10Next').onclick = () => this.next();
    $('#m10Back').onclick = () => { sfx.click(); this.showPick(); };
    $('#m10Board').addEventListener('click', (e) => {
      const el = e.target.closest('.m10Card');
      if (el && el.dataset.i != null) this.tap(Number(el.dataset.i));
    });
    onAccountChange(() => { if (this.active) this.refreshStars(); });
  }

  get curLv() { return lvById(this.board?.lv); }
  get allowTriple() { return allowTripleOf(this.curLv); }
  later(fn, ms) { const id = setTimeout(fn, ms); this.timers.push(id); return id; }
  clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }
  cardEl(i) { return $('#m10Board').querySelector(`.m10Card[data-i="${i}"]`); }
  refreshStars() { const el = $('#m10StarText'); if (el) el.textContent = account.totalStars; }

  open() {
    this.active = true;
    $('#m10UI').hidden = false;
    this.refreshStars();
    const m = account.make10;
    if (validBoardBody(m.board, m)) {
      this.loadSaved(m.board);
      return;
    }
    if (m.board) { m.board = null; persistAccount(); }
    this.showPick();
    say('m10_pick');
  }

  exit() {
    hush();
    sfx.pop();
    this.close();
    this.onExit?.();
  }

  close() {
    this.clearTimers();
    this.active = false;
    this.board = null;
    this.picked = [];
    this.busy = false;
    $('#m10Win').hidden = true;
    $('#m10UI').hidden = true;
  }

  /* ---------- 选关 ---------- */
  showPick() {
    this.clearTimers();
    this.board = null;
    this.picked = [];
    this.busy = false;
    $('#m10Win').hidden = true;
    $('#m10Play').hidden = true;
    $('#m10Pick').hidden = false;
    this.renderLevels();
    this.renderPick();
  }

  renderPick() {
    const m = account.make10;
    const box = $('#m10GridPick');
    box.replaceChildren(...ALL_LEVELS.map((lv) => {
      const unlocked = lv.id === 'free' ? isFreeOpen(m) : lv.n <= (m.unlocked || 1);
      const passed = m.passed.includes(lv.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'm10PickCard' + (unlocked ? '' : ' lock') + (lv.id === 'free' ? ' free' : '');
      b.dataset.lv = lv.id;
      const cards = lv.pairs * 2 + lv.triples * 3;
      b.innerHTML = `<span class="m10PickNo">${lv.id === 'free' ? '∞' : lv.n}</span>`
        + `<b class="m10PickName">${lv.name}</b>`
        + `<span class="m10PickSub">${lv.sub}</span>`
        + `<span class="m10PickMeta">${lv.cols}×${lv.rows} · ${cards} 张牌</span>`
        + `<span class="m10PickMark">${unlocked ? (passed ? '★ 已通关' : '▶ 开始') : '🔒 还没解锁'}</span>`;
      b.onclick = () => {
        if (!unlocked) { sfx.nope(); return; }
        sfx.ding();
        this.startLevel(lv.id);
      };
      return b;
    }));
  }

  renderLevels() {
    const m = account.make10;
    const cur = this.board?.lv;
    const box = $('#m10Levels');
    box.replaceChildren(...ALL_LEVELS.map((lv) => {
      const unlocked = lv.id === 'free' ? isFreeOpen(m) : lv.n <= (m.unlocked || 1);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'm10Lv' + (cur === lv.id ? ' on' : '') + (unlocked ? '' : ' lock') + (lv.id === 'free' ? ' free' : '') + (m.passed.includes(lv.id) ? ' pass' : '');
      b.dataset.lv = lv.id;
      b.innerHTML = !unlocked ? '🔒' : lv.id === 'free' ? '∞<i>★</i>' : `${lv.n}${m.passed.includes(lv.id) ? '<i>★</i>' : ''}`;
      b.onclick = () => {
        if (!unlocked) {
          sfx.nope();
          b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope');
          return;
        }
        if (this.board && this.board.lv === lv.id && $('#m10Win').hidden) return;
        sfx.click();
        this.startLevel(lv.id);
      };
      return b;
    }));
  }

  /* ---------- 开一盘 / 读回上一盘 ---------- */
  startLevel(id, quiet = false) {
    const lv = lvById(id);
    if (!lv) return;
    this.clearTimers();
    this.board = makeBoard(lv);
    this.picked = [];
    this.busy = false;
    $('#m10Win').hidden = true;
    this.saveBoard();
    this.showPlay();
    this.renderBoard();
    if (!quiet) {
      if (lv.id === 'free') say('m10_free');
      else if (allowTripleOf(lv)) say('m10_triple');
      else if (lv.id === 'l1') say('m10_intro');
    }
  }

  loadSaved(b) {
    const lv = lvById(b.lv);
    this.clearTimers();
    this.board = { lv: lv.id, cols: lv.cols, rows: lv.rows, cells: [...b.cells] };
    this.picked = [];
    this.busy = false;
    $('#m10Win').hidden = true;
    this.showPlay();
    this.renderBoard();
    say('m10_resume');
  }

  showPlay() {
    $('#m10Pick').hidden = true;
    $('#m10Win').hidden = true;
    $('#m10Play').hidden = false;
  }

  saveBoard() {
    const m = account.make10;
    m.board = this.board ? { lv: this.board.lv, cols: this.board.cols, rows: this.board.rows, cells: [...this.board.cells] } : null;
    persistAccount();
  }

  /* ---------- 画棋盘 ---------- */
  renderBoard() {
    const b = this.board;
    if (!b) return;
    const board = $('#m10Board');
    board.style.setProperty('--cols', b.cols);
    board.style.setProperty('--rows', b.rows);
    board.replaceChildren(...b.cells.map((v, i) => {
      const el = document.createElement(v ? 'button' : 'div');
      if (v) {
        el.type = 'button';
        const c = CARD_COLOR[v];
        el.className = 'm10Card' + (this.picked.includes(i) ? ' on' : '');
        el.dataset.i = i;
        el.dataset.v = v;
        el.textContent = v;
        el.style.background = c.bg;
        el.style.borderColor = c.ln;
        el.style.color = c.ln;
      } else {
        el.className = 'm10Card empty';
      }
      return el;
    }));
    this.renderExpr();
    this.renderLevels();
  }

  renderExpr(html) {
    const box = $('#m10Expr');
    if (html != null) { box.innerHTML = html; return; }
    const b = this.board;
    if (!b) return;
    const vals = this.picked.map((i) => b.cells[i]);
    if (!vals.length) {
      box.innerHTML = `<span class="m10Tip">${this.curLv?.tip || '点两张牌，凑成 10！'}</span>`;
      return;
    }
    if (vals.length === 1) {
      box.innerHTML = `<b>${vals[0]}</b> + <b>?</b> = 10<span class="m10Need">还差 ${10 - vals[0]}</span>`;
      return;
    }
    if (vals.length === 2 && this.allowTriple) {
      const need = 10 - vals[0] - vals[1];
      const has = b.cells.some((v, i) => v === need && !this.picked.includes(i));
      box.innerHTML = `<b>${vals[0]}</b> + <b>${vals[1]}</b> + <b>?</b> = 10<span class="m10Need">还差 ${need}${has ? '' : `（盘上没有 ${need} 了）`}</span>`;
      return;
    }
    box.innerHTML = `<b>${vals.join('</b> + <b>')}</b>`;
  }

  /* ---------- 点牌 ---------- */
  tap(i) {
    if (!this.active || this.busy || !this.board || !$('#m10Win').hidden) return;
    const b = this.board;
    const v = b.cells[i];
    if (!v) return;
    const k = this.picked.indexOf(i);
    if (k >= 0) {
      this.picked.splice(k, 1);
      sfx.click();
      this.renderBoard();
      return;
    }
    const allow = this.allowTriple;
    const max = allow ? 3 : 2;
    if (this.picked.length >= max) return;
    this.picked.push(i);
    sfx.pop();
    const j = judge(b.cells, this.picked, allow);
    this.renderBoard();
    if (j.kind === 'first') {
      say(`m10_need_${j.need}`);
    } else if (j.kind === 'clear') {
      this.clearPicked();
    } else if (j.kind === 'over') {
      say('m10_over');
      const vals = this.picked.map((p) => b.cells[p]);
      this.failPicked(`${vals.join(' + ')} = ${j.sum}，超过 10 啦！`);
    } else if (j.kind === 'short') {
      say(`m10_need_${j.need}`);
      const vals = this.picked.map((p) => b.cells[p]);
      const sum = vals.reduce((a, c) => a + c, 0);
      this.failPicked(`${vals.join(' + ')} = ${sum}，还差 ${j.need} 才到 10`);
    } else if (j.kind === 'third') {
      say(`m10_need_${j.need}`);
    } else if (j.kind === 'nomore') {
      say('m10_nomore');
      this.shakePicked();
    }
  }

  // 选错不惩罚：牌轻抖、弹回，提示一下，不扣星
  failPicked(text) {
    this.busy = true;
    this.renderExpr(text);
    this.shakePicked();
    this.later(() => {
      if (!this.active || !this.board) return;
      this.picked = [];
      this.busy = false;
      this.renderBoard();
    }, 720);
  }

  shakePicked() {
    this.picked.forEach((i) => {
      const el = this.cardEl(i);
      if (!el) return;
      el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    });
  }

  clearPicked() {
    const b = this.board;
    const idxs = [...this.picked];
    idxs.forEach((i) => { b.cells[i] = 0; });
    this.picked = [];
    this.busy = true;
    sfx.ding();
    idxs.forEach((i) => this.cardEl(i)?.classList.add('pop'));
    this.burst(idxs);
    // 奖励：每消一组 +1 星，记到当天，给家长周报用
    const m = account.make10;
    m.pairsTotal = (m.pairsTotal || 0) + 1;
    const day = String(dayNo());
    m.daily = m.daily && typeof m.daily === 'object' ? m.daily : {};
    m.daily[day] = (m.daily[day] || 0) + 1;
    m.daily = Object.fromEntries(Object.keys(m.daily).sort().slice(-14).map((k) => [k, m.daily[k]]));
    addStars(1);
    this.saveBoard();
    this.refreshStars();
    if (checkBadges()) { sfx.badge(); say('shop_badge'); }
    this.later(() => {
      if (!this.active || !this.board) return;
      this.busy = false;
      this.afterClear();
    }, 430);
  }

  afterClear() {
    const b = this.board;
    if (!b) return;
    if (!b.cells.some((v) => v > 0)) {
      this.renderBoard();
      this.win();
      return;
    }
    if (!findCombo(b.cells, this.allowTriple)) {
      this.magic();
      return;
    }
    this.renderBoard();
  }

  // 变魔法：重排剩余的牌（无解时自动触发）
  magic() {
    const b = this.board;
    if (!b) return;
    this.busy = true;
    const res = rearrange(b.cells, this.allowTriple);
    b.cells = res.cells;
    this.picked = [];
    sfx.whoosh();
    say('m10_shuffle');
    this.saveBoard();
    this.renderBoard();
    $('#m10Board').querySelectorAll('.m10Card:not(.empty)').forEach((el) => el.classList.add('magic'));
    this.later(() => {
      if (!this.active || !this.board) return;
      this.busy = false;
      if (res.removed.length && !this.board.cells.some((v) => v > 0)) {
        this.renderBoard();
        this.win();
        return;
      }
      this.renderBoard();
    }, 460);
  }

  /* ---------- 提示 / 重来 ---------- */
  hint() {
    if (this.busy || !this.board || !$('#m10Win').hidden) return;
    const combo = findCombo(this.board.cells, this.allowTriple);
    if (!combo) { this.magic(); return; }
    if (this.picked.length) { this.picked = []; this.renderBoard(); }
    sfx.wind();
    say('m10_hint');
    combo.forEach((i) => this.cardEl(i)?.classList.add('hint'));
    this.later(() => { if (this.active && this.board) this.renderBoard(); }, 2400);
  }

  retry() {
    if (!this.board || !$('#m10Win').hidden) return;
    sfx.click();
    const id = this.board.lv;
    this.startLevel(id, true);
    say('m10_retry');
  }

  again() {
    const id = this.curLv?.id || this.lastId || 'l1';
    this.startLevel(id);
  }

  next() {
    const lv = this.curLv;
    const nx = nextLevelOf(lv);
    if (nx) this.startLevel(nx.id);
    else this.showPick();
  }

  /* ---------- 过关 ---------- */
  win() {
    const lv = this.curLv;
    if (!lv) return;
    this.busy = true;
    this.lastId = lv.id;
    const m = account.make10;
    let first = false;
    if (lv.id !== 'free' && !m.passed.includes(lv.id)) {
      first = true;
      m.passed = [...m.passed, lv.id];
      m.unlocked = Math.min(6, Math.max(m.unlocked || 1, lv.n + 1));
      addStars(5);
      if (checkBadges()) { sfx.badge(); }
    }
    m.board = null;
    persistAccount();
    this.refreshStars();
    const all = first && lv.id === 'l6';
    const nx = nextLevelOf(lv);
    $('#m10WinTitle').textContent = lv.id === 'free' ? '自由练习完成！' : first ? `${lv.name} 过关啦！` : `${lv.name} 又完成一次！`;
    $('#m10WinStars').textContent = first ? '首次通关奖励：★ +5' : '又凑成了好多十，真棒！';
    const star = $('#m10WinAll');
    star.hidden = !all;
    star.textContent = all ? '六关全部通关，自由练习开放啦！' : '';
    const nextBtn = $('#m10Next');
    if (nx) { nextBtn.hidden = false; nextBtn.textContent = nx.id === 'free' ? '去自由练习' : '下一关'; }
    else nextBtn.hidden = true;
    $('#m10Again').textContent = lv.id === 'free' ? '再玩一盘' : '再玩一次';
    $('#m10Win').hidden = false;
    this.renderLevels();
    say(all ? 'm10_all' : first ? 'm10_pass' : 'm10_pass');
  }

  /* ---------- 消除时冒的小星星 ---------- */
  burst(idxs) {
    const ui = $('#m10UI');
    for (const i of idxs) {
      const el = this.cardEl(i);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      for (let k = 0; k < 4; k++) {
        const s = document.createElement('span');
        s.className = 'm10Fx';
        s.textContent = '★';
        s.style.left = `${r.left + r.width / 2}px`;
        s.style.top = `${r.top + r.height / 2}px`;
        s.style.setProperty('--dx', `${(Math.random() - 0.5) * 110}px`);
        s.style.setProperty('--dy', `${-40 - Math.random() * 70}px`);
        ui.append(s);
        setTimeout(() => s.remove(), 900);
      }
    }
  }
}
