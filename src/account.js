// 统一账户与存档管理：沿用 qiaqia_adventure_v1 向下兼容，绝不清空恰恰已攒的星星与徽章
const SAVE_KEY = 'qiaqia_adventure_v1';

// 原有 11 台车默认免费可用；新增 9 台车用星星逐步兑换（按每局 25~35 星，约 3 轮换 1 台）
export const BASE_CARS = [
  'dump', 'lowboy', 'spmt', 'excavator', 'crane', 'mixer',
  'loader', 'dozer', 'fire', 'amphibus', 'car',
];

export const CAR_PRICES = {
  police: 80,
  ambulance: 90,
  schoolbus: 100,
  icecream: 110,
  garbage: 120,
  sprinkler: 130,
  roller: 140,
  tow: 150,
  doublebus: 160,
};

// 会坏的零件：小件坏了还能跑，大件坏了只能趴窝
export const SMALL_PARTS = ['headlight', 'bumper', 'fender', 'grille', 'hood', 'exhaust', 'siren', 'spare', 'hose', 'lifebuoy', 'stopsign', 'routesign', 'bell'];
export const CORE_PARTS = ['engine', 'motor', 'powerpack', 'wheel'];
// 每辆车的车况：{ 车: { trips: 修好后出车几次, broken: [坏掉的零件] } }
const CAR_IDS = [...BASE_CARS, ...Object.keys(CAR_PRICES)];
// 水果大收集：每辆车玩满了几局（满 3 局算出车一次，再从 0 数）；不对的值当作 0
function readRuns(d) {
  const out = {};
  if (d && typeof d === 'object') for (const id of CAR_IDS) if (d[id] === 1 || d[id] === 2) out[id] = d[id];
  return out;
}
function readCare(d) {
  const out = {};
  if (!d || typeof d !== 'object') return out;
  for (const id of CAR_IDS) {
    const c = d[id];
    if (!c || typeof c !== 'object') continue;
    const broken = Array.isArray(c.broken) ? [...new Set(c.broken.filter((p) => SMALL_PARTS.includes(p) || CORE_PARTS.includes(p)))] : [];
    out[id] = { trips: Number.isInteger(c.trips) && c.trips >= 0 ? Math.min(c.trips, 99) : 0, broken };
  }
  return out;
}

// 工地里盖好的房子：种类和屋顶颜色
const HOUSE_TYPES = ['cabin', 'bakery', 'school', 'tower', 'castle'];
const ROOF_COLORS = ['red', 'blue', 'yellow'];
// 小镇一条街 6 块地，其中两块坑坑洼洼，要先用压路机压平
export const LOTS = 6;
const rough = (p) => [2, 4].includes(p % LOTS);
export const isBumpy = (p) => rough(p) && !account.flatLots.includes(p); // 压平过的地一直是平的
const MAX_LOT = 600;
// 每座房子记住自己的地块；旧存档没有地块编号，依次放到平地上
function readHouses(list) {
  const out = [];
  const used = new Set();
  for (const h of Array.isArray(list) ? list : []) {
    if (!h || !HOUSE_TYPES.includes(h.t) || !ROOF_COLORS.includes(h.c)) continue;
    let p = h.p;
    if (!Number.isInteger(p) || p < 0 || p >= MAX_LOT || used.has(p)) { p = 0; while (used.has(p) || rough(p)) p++; }
    used.add(p);
    out.push({ t: h.t, c: h.c, p });
  }
  return out;
}

function defaults() {
  return {
    driverName: '恰恰',
    named: false, // 给镇长取过名字了吗
    unlocked: 1,
    stars: {},
    badges: [],
    gears: [],
    muted: false,
    totalStars: 0,
    unlockedCars: [...BASE_CARS],
    wordMastery: {},
    mathLevel: 1,
    mathStreak: 0,
    builtHouses: [],
    flatLots: [],
    townStreets: 1,
    carCare: {},
    fruitRuns: {},
  };
}

function load() {
  const def = defaults();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return def;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return def;
    const cars = Array.isArray(d.unlockedCars) ? d.unlockedCars.filter((x) => typeof x === 'string') : [];
    const mergedCars = [...new Set([...BASE_CARS, ...cars])];
    return {
      driverName: typeof d.driverName === 'string' ? d.driverName.slice(0, 8) : def.driverName,
      named: d.named === true,
      unlocked: Number.isInteger(d.unlocked) && d.unlocked >= 1 && d.unlocked <= 8 ? d.unlocked : 1,
      stars: d.stars && typeof d.stars === 'object' ? d.stars : {},
      badges: Array.isArray(d.badges) ? d.badges.filter((x) => typeof x === 'string') : [],
      gears: Array.isArray(d.gears) ? d.gears.filter((x) => typeof x === 'string') : [],
      muted: !!d.muted,
      totalStars: Number.isFinite(d.totalStars) && d.totalStars >= 0 ? Math.floor(d.totalStars) : 0,
      unlockedCars: mergedCars,
      wordMastery: d.wordMastery && typeof d.wordMastery === 'object' ? d.wordMastery : {},
      mathLevel: [1, 2, 3].includes(d.mathLevel) ? d.mathLevel : 1,
      mathStreak: Number.isInteger(d.mathStreak) && d.mathStreak >= 0 ? d.mathStreak : 0,
      builtHouses: readHouses(d.builtHouses),
      flatLots: Array.isArray(d.flatLots) ? [...new Set(d.flatLots.filter((p) => Number.isInteger(p) && p >= 0 && p < MAX_LOT))] : [],
      townStreets: Number.isInteger(d.townStreets) && d.townStreets >= 1 ? Math.min(d.townStreets, MAX_LOT / LOTS) : 1,
      carCare: readCare(d.carCare),
      fruitRuns: readRuns(d.fruitRuns),
    };
  } catch {
    return def;
  }
}

export const account = load();
const listeners = new Set();

export function persistAccount() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(account)); } catch {}
  listeners.forEach((fn) => fn(account));
}

export function onAccountChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function addStars(n) {
  if (!Number.isFinite(n) || n <= 0) return;
  account.totalStars += Math.floor(n);
  persistAccount();
}

export function addHouse(t, c, p) {
  if (!HOUSE_TYPES.includes(t) || !ROOF_COLORS.includes(c) || account.builtHouses.some((h) => h.p === p)) return;
  account.builtHouses.push({ t, c, p });
  persistAccount();
}

// 搬房子：搬到空地，或者和另一座房子互换位置
export function moveHouse(from, to) {
  const a = account.builtHouses.find((h) => h.p === from);
  const b = account.builtHouses.find((h) => h.p === to);
  if (!a || from === to || (!b && isBumpy(to))) return false;
  a.p = to;
  if (b) b.p = from;
  persistAccount();
  return true;
}
export function flattenLot(p) {
  if (!isBumpy(p)) return;
  account.flatLots.push(p);
  persistAccount();
}
// 小镇有几段街区：至少能装下所有房子；平地都盖满了自动多一段
export function streetCount() {
  let n = Math.max(account.townStreets, ...account.builtHouses.map((h) => Math.floor(h.p / LOTS) + 1));
  const used = new Set(account.builtHouses.map((h) => h.p));
  let free = false;
  for (let p = 0; p < n * LOTS && !free; p++) free = !used.has(p) && !isBumpy(p);
  return Math.min(MAX_LOT / LOTS, free ? n : n + 1);
}
export function addStreet() {
  account.townStreets = Math.min(MAX_LOT / LOTS, streetCount() + 1);
  persistAccount();
}

export function carPrice(id) {
  return CAR_PRICES[id] || 0;
}

// 试车模式：家长测试用，临时打开全部车辆。单独存放，不花星星，也不改动孩子的存档
const TEST_KEY = 'qiaqia_test_all_cars';
let testAll = false;
try { testAll = localStorage.getItem(TEST_KEY) === '1'; } catch {}
export const isTestAll = () => testAll;
export function setTestAll(on) {
  testAll = !!on;
  try { if (testAll) localStorage.setItem(TEST_KEY, '1'); else localStorage.removeItem(TEST_KEY); } catch {}
  listeners.forEach((fn) => fn(account));
}

export function isCarUnlocked(id) {
  return testAll || carPrice(id) === 0 || account.unlockedCars.includes(id);
}

export function unlockCar(id) {
  if (isCarUnlocked(id)) return true;
  const price = carPrice(id);
  if (account.totalStars < price) return false;
  account.totalStars -= price;
  account.unlockedCars.push(id);
  persistAccount();
  return true;
}

export function recordWord(word) {
  account.wordMastery[word] = (account.wordMastery[word] || 0) + 1;
  persistAccount();
}

export function recordMath(ok) {
  if (ok) {
    account.mathStreak++;
    if (account.mathStreak >= 3 && account.mathLevel < 3) {
      account.mathLevel++;
      account.mathStreak = 0;
    }
  } else {
    account.mathStreak = 0;
  }
  persistAccount();
}

// 家长备份码：UTF-8 JSON -> Base64，方便换设备或换域名时恢复星星和车辆
export function exportBackupCode() {
  const bytes = new TextEncoder().encode(JSON.stringify(account));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return 'QIA1-' + btoa(bin);
}

export function importBackupCode(code) {
  try {
    const clean = String(code || '').trim().replace(/^QIA1-/, '');
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const d = JSON.parse(new TextDecoder().decode(bytes));
    if (!d || typeof d !== 'object') return false;
    localStorage.setItem(SAVE_KEY, JSON.stringify(d));
    Object.assign(account, load());
    persistAccount();
    return true;
  } catch {
    return false;
  }
}
