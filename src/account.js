// 统一账户与存档管理：沿用 qiaqia_adventure_v1 向下兼容，绝不清空恰恰已攒的星星与徽章
const SAVE_KEY = 'qiaqia_adventure_v1';
export const GRID_V = 2;

// 原有 11 台车默认免费可用；新增 9 台车用星星逐步兑换
export const BASE_CARS = [
  'dump', 'lowboy', 'spmt', 'excavator', 'crane', 'mixer',
  'loader', 'dozer', 'fire', 'amphibus', 'car',
];

export const CAR_PRICES = {
  police: 120,
  ambulance: 130,
  schoolbus: 140,
  icecream: 150,
  garbage: 160,
  sprinkler: 170,
  roller: 180,
  tow: 190,
  doublebus: 200,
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

/* ---------- 小镇网格：一格 10 米见方，路和地都放在格子里 ---------- */
export const CELL = 10; // 一格 10×10 米
export const ROAD_COST = 50; // 修一格 10 米的路要 50 颗星
export const cellKey = (gx, gz) => `${gx},${gz}`;
const parseKey = (k) => { const m = /^(-?\d+),(-?\d+)$/.exec(k); return m ? [Number(m[1]), Number(m[2])] : null; };
export const inGrid = (gx, gz) => Number.isInteger(gx) && Number.isInteger(gz) && Math.abs(gx) <= 70 && Math.abs(gz) <= 40;
export const townRoadPrice = (cells = 1) => cells * ROAD_COST;

// 开局十字路口：东西主街 + 南北小路，交在 (0,0)
const BASE_ROADS = (() => {
  const r = [];
  for (let gx = -4; gx <= 4; gx++) r.push([gx, 0]);
  for (let gz = -3; gz <= 3; gz++) if (gz) r.push([0, gz]);
  return r;
})();
// 停车楼（车车工厂）占的位置：不能盖房子，也不长树
export const FACTORY_CELLS = [[-4, -1], [-3, -1], [-4, -2], [-3, -2]];
// 供货委托的固定店铺（水果店/面包店/镇上货站），占住格子不让盖房压到
export const ORDER_SHOP_CELLS = [[2, 2], [2, -2], [-2, 2]];
export const isOrderShopCell = (gx, gz) => ORDER_SHOP_CELLS.some(([x, z]) => x === gx && z === gz);
const isFactoryCell = (gx, gz) => FACTORY_CELLS.some(([x, z]) => x === gx && z === gz);
// 路口四周默认的空地：以后孩子自己选新地块往外扩
const BASE_LOTS = [
  [-2, -1], [-1, -1], [1, -1], [2, -1], [-1, -2], [1, -2],
  [-3, 1], [-2, 1], [-1, 1], [1, 1], [2, 1], [3, 1], [-1, 2], [1, 2],
];
const BASE_BUMPY = [[1, -1], [-1, 1]]; // 两块坑洼地，要先压平

function freshGrid() {
  const g = {};
  BASE_ROADS.forEach(([gx, gz]) => { g[cellKey(gx, gz)] = 'r'; });
  BASE_LOTS.forEach(([gx, gz]) => {
    if (isFactoryCell(gx, gz)) return;
    g[cellKey(gx, gz)] = BASE_BUMPY.some(([x, z]) => x === gx && z === gz) ? 'b' : 'l';
  });
  return g;
}

// 旧存档（一条直街、每段 6 块地）→ 新网格，房子和块数都不丢
function oldCell(no, i) { return [no * 4 + [-2, -1, 1][i % 3], i < 3 ? -1 : 1]; }
function legacyGrid(d) {
  const g = {};
  BASE_ROADS.forEach(([gx, gz]) => { g[cellKey(gx, gz)] = 'r'; });
  const oldHouses = Array.isArray(d.builtHouses) ? d.builtHouses : [];
  const flats = new Set(Array.isArray(d.flatLots) ? d.flatLots.filter(Number.isInteger) : []);
  let blocks = Number.isInteger(d.townStreets) && d.townStreets > 0 ? d.townStreets : 1;
  oldHouses.forEach((h) => { if (Number.isInteger(h?.p) && h.p >= 0) blocks = Math.max(blocks, Math.floor(h.p / 6) + 1); });
  blocks = Math.min(blocks, 40); // 搬到网格最多保留 40 段（240 块地），小地图够大
  for (let no = 0; no < blocks; no++) for (let i = 0; i < 6; i++) {
    const [gx, gz] = oldCell(no, i);
    const k = cellKey(gx, gz);
    if (!inGrid(gx, gz) || isFactoryCell(gx, gz) || g[k]) continue;
    const p = no * 6 + i;
    const hasHouse = oldHouses.some((h) => h && h.p === p);
    g[k] = hasHouse ? 'l' : flats.has(p) ? 'f' : [2, 4].includes(i) ? 'b' : 'l';
  }
  return g;
}

function cleanGrid(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of Object.keys(raw)) {
    const p = parseKey(k);
    if (!p || !inGrid(p[0], p[1]) || isOrderShopCell(p[0], p[1])) continue;
    const v = raw[k];
    if (v === 'r' || v === 'l' || v === 'b' || v === 'f' || v === 'a') out[k] = v;
  }
  return out;
}

// 工地里盖好的房子：种类、屋顶颜色、外墙颜色、装饰和格子坐标
export const HOME_TYPES = ['cabin', 'bakery', 'school', 'tower', 'castle'];
export const CIVIC_TYPES = ['police', 'market', 'bank', 'firehouse', 'clinic', 'post', 'library', 'cafe'];
export const HOUSE_TYPES = [...HOME_TYPES, ...CIVIC_TYPES];
export const ROOF_COLORS = ['red', 'blue', 'yellow'];
export const WALL_COLORS = ['cream', 'mint', 'pink', 'sky', 'peach'];
export const DECOR_IDS = ['flowers', 'fence', 'lamp', 'tree', 'sign'];
export const NEW_HOUSE_STARS = 50; // 历史最高攒够 50 颗星，永久解锁 8 栋小镇设施
export const NEW_LOT_STARS = 100; // 开一块新地块要 100 颗星
export const HOUSE_BUILD_STARS = 50; // 盖一栋房子要 50 颗星（工程车接力与直接盖好同价）
export const PAINT_STARS = 8; // 换一次屋顶或外墙颜色，花 8 颗星
export const DECOR_STARS = 12; // 给房子加一件装饰，花 12 颗星；拆装饰和转向免费
function readHouses(list, legacy) {
  const out = [];
  const used = new Set();
  for (const h of Array.isArray(list) ? list : []) {
    if (!h || !HOUSE_TYPES.includes(h.t) || !ROOF_COLORS.includes(h.c)) continue;
    let gx, gz;
    if (legacy) {
      const p = h.p;
      if (!Number.isInteger(p) || p < 0 || p >= 600) continue;
      [gx, gz] = oldCell(Math.floor(p / 6), p % 6);
    } else {
      gx = h.gx;
      gz = h.gz;
      if (!inGrid(gx, gz) && Number.isInteger(h.p) && h.p >= 0) [gx, gz] = oldCell(Math.floor(h.p / 6), h.p % 6);
    }
    if (!inGrid(gx, gz) || isFactoryCell(gx, gz)) continue;
    const k = cellKey(gx, gz);
    if (used.has(k)) continue;
    used.add(k);
    const rec = { t: h.t, c: h.c, gx, gz };
    if (Number.isInteger(h.r)) rec.r = ((h.r % 4) + 4) % 4; // 玩家手动调过的朝向（0/1/2/3 = 每档 90°）
    if (WALL_COLORS.includes(h.w)) rec.w = h.w;
    if (Array.isArray(h.d)) {
      const d = [...new Set(h.d.filter((x) => DECOR_IDS.includes(x)))];
      if (d.length) rec.d = d;
    }
    out.push(rec);
  }
  return out;
}

// 知识小铺：用星星布置，布置好后小镇里的小铺会真的变样
export const SHOP_DECOR = [
  { id: 'shelf', icon: '书', color: '#e98a6b', name: '绘本架', price: 10, desc: '把学会的词卡摆得整整齐齐' },
  { id: 'plant', icon: '绿', color: '#6fbf73', name: '小盆栽', price: 8, desc: '给小铺添一点绿色' },
  { id: 'board', icon: '板', color: '#4f7f70', name: '小黑板', price: 14, desc: '写下今天学会的单词' },
  { id: 'toy', icon: '熊', color: '#c78d5e', name: '小熊玩偶', price: 18, desc: '陪孩子一起认词' },
  { id: 'lamp', icon: '灯', color: '#f2b53c', name: '彩色吊灯', price: 24, desc: '小铺亮堂堂' },
  { id: 'flag', icon: '旗', color: '#7aa7e9', name: '开门彩旗', price: 30, desc: '欢迎来知识小铺' },
];

// 数学与英语技能徽章：条件达成自动解锁，家长和小铺都能回看
export const BADGE_DEFS = [
  { id: 'word3', icon: '词', color: '#e98a6b', name: '认词小达人', desc: '学会 3 个英文单词', check: (a) => learnedWordCount(a) >= 3 },
  { id: 'word10', icon: '博', color: '#d4695c', name: '单词小博士', desc: '学会 10 个英文单词', check: (a) => learnedWordCount(a) >= 10 },
  { id: 'math5', icon: '数', color: '#5d9bd6', name: '算数小司机', desc: '算对 5 道数学题', check: (a) => (a.mathStats?.right || 0) >= 5 },
  { id: 'combo3', icon: '连', color: '#f2a33c', name: '连对小闪电', desc: '连续算对 3 道题', check: (a) => (a.mathStats?.best || 0) >= 3 },
  { id: 'heart', icon: '心', color: '#8f7fd6', name: '心算小司机', desc: '升到「纯心算」等级', check: (a) => a.mathLevel >= 3 },
  { id: 'make10', icon: '凑', color: '#35a7a0', name: '凑十小能手', desc: '凑十来连对 2 道题', check: (a) => !!a.mathSkill?.make10?.mastered },
  { id: 'compare', icon: '比', color: '#d98a3d', name: '比大小能手', desc: '比大小连对 2 道题', check: (a) => !!a.mathSkill?.compare?.mastered },
  { id: 'story', icon: '用', color: '#b06bbd', name: '应用题小达人', desc: '场景应用题连对 2 道', check: (a) => !!a.mathSkill?.word?.mastered },
  { id: 'gear5', icon: '装', color: '#6fbf73', name: '装备收藏家', desc: '收集 5 件天气装备', check: (a) => (a.gears || []).length >= 5 },
  { id: 'gear11', icon: '全', color: '#3f9f8f', name: '全能装备师', desc: '集齐 11 件天气装备', check: (a) => (a.gears || []).length >= 11 },
  { id: 'amb1', icon: '救', color: '#e35b5b', name: '急救小帮手', desc: '在救援中心救过 1 次伤员', check: (a) => (a.ambDone || 0) >= 1 },
  { id: 'm10ten', icon: '十', color: '#f2a33c', name: '凑十小玩家', desc: '在凑十乐里消掉 10 组牌', check: (a) => (a.make10?.pairsTotal || 0) >= 10 },
  { id: 'm10all', icon: '满', color: '#e96b5b', name: '凑十大满贯', desc: '通关凑十乐全部 6 关', check: (a) => (a.make10?.passed || []).length >= 6 },
  { id: 'farm_first', icon: '宠', color: '#68b86b', name: '小小牧场主', desc: '在阳光农场领养第 1 只小动物', check: (a) => (a.farm?.animals || []).length >= 1 },
  { id: 'farm_care3', icon: '护', color: '#59a98e', name: '细心饲养员', desc: '一天内照顾小动物 3 次', check: (a) => (a.farm?.daily?.care || 0) >= 3 },
  { id: 'farm_bond', icon: '伴', color: '#e88a6b', name: '动物好朋友', desc: '有 1 只小动物亲密度达到「好朋友」', check: (a) => (a.farm?.animals || []).some((x) => Number(x.bond || 0) >= 45) },
  { id: 'farm_days3', icon: '牧', color: '#7ab84d', name: '阳光牧场主', desc: '累计完成 3 天农场日常', check: (a) => (a.farm?.careDays || 0) >= 3 },
];

export const learnedWordCount = (a = account) => Object.values(a.wordMastery || {}).filter((n) => Number(n) > 0).length;

// 学习轨迹：紧凑记录 [天数, 类型, 标识]，类型 w=单词 m=算对 b=徽章 g=装备 d=布置 a=救护车
const LOG_LIMIT = 120;
export function logLearn(kind, id) {
  const day = Math.floor(Date.now() / 86400000);
  const log = Array.isArray(account.learnLog) ? account.learnLog.filter((x) => Array.isArray(x) && x.length === 3) : [];
  const entry = [day, kind, String(id)];
  // 同一天同一个单词/徽章只记一次；数学每次答对都记，方便家长看「本周算对几次」
  if (kind !== 'm' && log.some((x) => x[0] === day && x[1] === kind && x[2] === entry[2])) return;
  log.push(entry);
  account.learnLog = log.slice(-LOG_LIMIT);
}

export function checkBadges() {
  const got = new Set(Array.isArray(account.badges) ? account.badges : []);
  let fresh = false;
  for (const b of BADGE_DEFS) {
    if (!got.has(b.id) && b.check(account)) {
      got.add(b.id);
      logLearn('b', b.id);
      fresh = true;
    }
  }
  if (fresh) {
    account.badges = [...got];
    persistAccount();
  }
  return fresh;
}

export function buyShopDecor(id) {
  const d = SHOP_DECOR.find((x) => x.id === id);
  if (!d || (account.shopDecor || []).includes(id)) return false;
  if (!spendStars(d.price)) return false;
  account.shopDecor = [...(account.shopDecor || []), id];
  logLearn('d', id);
  persistAccount();
  return true;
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
    starPeak: 0, // 历史最高星数：攒够 50 星就永久解锁新建筑，花掉星星也不会再锁回去
    unlockedCars: [...BASE_CARS],
    wordMastery: {},
    mathLevel: 2, // 默认「数字为主」：会 10 以内加减、认识数字，不用再靠数图标
    mathStreak: 0,
    mathWrongStreak: 0,
    mathStartLevel: 0, // 0 = 自动；1/2/3 = 家长指定的起始难度
    builtHouses: [],
    townGrid: freshGrid(),
    gridV: GRID_V,
    carCare: {},
    fruitRuns: {},
    lastCity: -1, // 天气大冒险上次去的场景（LEVELS 索引）
    lastWeatherEvent: '', // 上次遇到的突发事故，同城连续两局不重复
    lastWeather: '', // 上次抽到的主天气，下一局尽量换一个
    advV: 3, // 大冒险场景结构版本：3 = 8 个地点各 3 个场景（共 24 个）
    ambDone: 0, // 在救援中心完成过几次救护车救援（与大冒险急救送医互相认得）
    shopDecor: [], // 知识小铺里已经用星星买好的布置
    learnLog: [], // 学习轨迹 [天数, 类型, 标识]，给知识小铺与家长周报回看
    mathStats: { right: 0, wrong: 0, best: 0 }, // 算数累计答对/答错/最佳连对
    mathCombo: 0, // 当前连续答对次数（升级不清零，答错才清零）
    mathSkill: { add: emptySkill(), sub: emptySkill(), make10: emptySkill(), compare: emptySkill(), word: emptySkill() }, // 各知识点掌握度（连对 2 道才算掌握）
    mathWrongLog: [], // 错题记录：最近 30 道答错过的题 { k, e, d }
    mathReview: false, // 连错降档后，下一道先做熟题恢复信心
    wordWrong: {}, // 每个单词答错过几次，用于掌握度出题
    wordStreak: {}, // 每个单词当前连对几次，连对 2 次才算掌握
    orders: { active: null, done: { fruit: 0, bakery: 0 }, lastCall: '', lastKey: '' }, // 镇长供货委托
    make10: { unlocked: 1, passed: [], board: null, pairsTotal: 0, daily: {} }, // 凑十乐：解锁到第几关/已通关/进行中的盘/累计消除组数/每天消除数
    rescue: readRescue(undefined), // 救援总局：选定的总局建筑、图鉴、救援勋章
    farm: readFarm(undefined), // 阳光农场：激活/地块/动物/耗材/产出限次
    weather: 'sunny', // 小镇天气：sunny | rain，与农场顶棚联动
    weatherAt: 0, // 上次天气切换时间，用于自然轮换
  };
}

// 阳光农场存档：只收结构干净的数据，坏档不让孩子卡住；旧存档自动初始化
function readFarm(raw) {
  const def = {
    active: false, plots: [], animals: [], goods: {}, day: '', weather: 'sunny', careDays: 0,
    layout: { v: 3, props: {}, animals: {}, zones: [] },
    facilities: { roof: 0, trough: 0, hay: 0, windmill: 0 },
    zones: [], cycle: { key: '', fed: false, washed: false, scooped: false, paid: false },
    lastRestock: 0, lastOutput: 0,
    daily: { day: '', care: 0, harvest: 0, happy: 0, claimed: [], earn: {} },
  };
  if (!raw || typeof raw !== 'object') return def;
  const keyRe = /^-?\d+,-?\d+$/;
  const plots = Array.isArray(raw.plots) ? raw.plots.filter((p) => p && typeof p.key === 'string' && keyRe.test(p.key) && inGrid(...p.key.split(',').map(Number))).slice(0, 5).map((p) => ({
    key: p.key,
    gx: Number(p.key.split(',')[0]),
    gz: Number(p.key.split(',')[1]),
    decor: Array.isArray(p.decor) ? [...new Set(p.decor.filter((x) => typeof x === 'string' && x.length <= 24))].slice(0, 12) : [],
  })) : [];
  const animals = Array.isArray(raw.animals) ? raw.animals.filter((a) => a && typeof a.id === 'string' && typeof a.kind === 'string' && typeof a.plot === 'string' && keyRe.test(a.plot)).slice(0, 48).map((a) => ({
    id: a.id.slice(0, 32),
    kind: a.kind.slice(0, 24),
    variant: typeof a.variant === 'string' ? a.variant.slice(0, 24) : '',
    plot: a.plot,
    slot: clampInt(a.slot, 0, 2),
    full: clampInt(a.full, 0, 100),
    clean: clampInt(a.clean, 0, 100),
    mood: clampInt(a.mood, 0, 100),
    day: typeof a.day === 'string' ? a.day.slice(0, 10) : '',
    count: clampInt(a.count, 0, 99),
    readyAt: Number.isFinite(a.readyAt) ? a.readyAt : 0,
    wet: a.wet === true,
    bond: clampInt(a.bond, 0, 100),
    bondGain: clampInt(a.bondGain, 0, 99),
    bondGainDay: typeof a.bondGainDay === 'string' ? a.bondGainDay.slice(0, 10) : '',
    lastTick: Number.isFinite(a.lastTick) ? Math.max(0, Math.floor(a.lastTick)) : 0,
    gslot: clampInt(a.gslot, 0, 14),
    zone: typeof a.zone === 'string' ? a.zone.slice(0, 24) : '',
    stateUntil: Number.isFinite(a.stateUntil) ? Math.max(0, Math.floor(a.stateUntil)) : 0,
    bornAt: Number.isFinite(a.bornAt) ? Math.max(0, Math.floor(a.bornAt)) : 0,
  })) : [];
  // 老存档迁移：旧 plot+slot 展开为全局槽位
  for (const a of animals) {
    if (!a.gslot) {
      const idx = Math.max(0, plots.findIndex((p) => p.key === a.plot));
      a.gslot = Math.min(14, idx * 3 + a.slot);
    }
  }
  // 老存档迁移：各块地的同类装饰合并为全农场唯一一座设施，按出现次数定档（不返还星星）
  const tierMax = { roof: 4, trough: 3, hay: 3, windmill: 3 };
  const facilities = { roof: 0, trough: 0, hay: 0, windmill: 0 };
  for (const id of Object.keys(facilities)) {
    const n = plots.reduce((s, p) => s + (p.decor?.includes(id) ? 1 : 0), 0);
    facilities[id] = Math.min(tierMax[id], n);
  }
  const rawFac = raw.facilities && typeof raw.facilities === 'object' ? raw.facilities : null;
  if (rawFac) {
    for (const id of Object.keys(facilities)) facilities[id] = Math.min(tierMax[id], clampInt(rawFac[id], 0, tierMax[id]));
  }
  // 小围栏区域：老存档按动物种类自动生成，v3 存档沿用保存值（空数组代表用户主动删光，不再复活）
  const kinds = [...new Set(animals.map((a) => a.kind))];
  const zones = kinds.map((kind, i) => ({
    id: `z-${kind}`, kind,
    x: Math.round(9 + (82 / kinds.length) * i + 1),
    y: 42,
    w: Math.round(82 / kinds.length - 2),
    h: 34,
  }));
  if (Array.isArray(raw.zones)) {
    const clean = raw.zones.filter((z) => z && typeof z.id === 'string' && /^z-[a-z-]{1,24}$/.test(z.id))
      .slice(0, 9).map((z) => ({
        id: z.id.slice(0, 24), kind: typeof z.kind === 'string' ? z.kind.slice(0, 24) : '',
        x: clampInt(z.x, 5, 90), y: clampInt(z.y, 30, 80),
        w: clampInt(z.w, 10, 90), h: clampInt(z.h, 10, 55),
      }));
    zones.splice(0, zones.length, ...clean);
  }
  for (const a of animals) if (!a.zone) a.zone = `z-${a.kind}`;
  const rawLayout = raw.layout && typeof raw.layout === 'object' ? raw.layout : {};
  const layout = {
    v: 3,
    props: rawLayout.props && typeof rawLayout.props === 'object' ? rawLayout.props : {},
    animals: rawLayout.animals && typeof rawLayout.animals === 'object' ? rawLayout.animals : {},
    zones: Array.isArray(rawLayout.zones) ? rawLayout.zones.slice(0, 9) : [],
  };
  const rawCycle = raw.cycle && typeof raw.cycle === 'object' ? raw.cycle : {};
  const cycle = {
    key: typeof rawCycle.key === 'string' ? rawCycle.key.slice(0, 24) : '',
    fed: rawCycle.fed === true,
    washed: rawCycle.washed === true,
    scooped: rawCycle.scooped === true,
    paid: rawCycle.paid === true,
  };
  const goods = {};
  if (raw.goods && typeof raw.goods === 'object') {
    for (const k of Object.keys(raw.goods).filter((x) => /^[a-z]{2,20}$/.test(x)).slice(0, 24)) {
      goods[k] = clampInt(raw.goods[k], 0, 9999);
    }
  }
  const dailyRaw = raw.daily && typeof raw.daily === 'object' ? raw.daily : {};
  const claimed = Array.isArray(dailyRaw.claimed)
    ? [...new Set(dailyRaw.claimed.filter((x) => typeof x === 'string' && x.length <= 24))].slice(0, 8)
    : [];
  const earn = {};
  if (dailyRaw.earn && typeof dailyRaw.earn === 'object') {
    for (const [k, v] of Object.entries(dailyRaw.earn).filter(([x]) => /^[a-z]{2,20}$/.test(x)).slice(0, 12)) {
      earn[k] = clampInt(v, 0, 3);
    }
  }
  const daily = {
    day: typeof dailyRaw.day === 'string' ? dailyRaw.day.slice(0, 10) : '',
    care: clampInt(dailyRaw.care, 0, 99),
    harvest: clampInt(dailyRaw.harvest, 0, 99),
    happy: clampInt(dailyRaw.happy, 0, 99),
    claimed,
    earn,
  };
  return {
    active: raw.active === true,
    plots,
    animals,
    goods,
    day: typeof raw.day === 'string' ? raw.day.slice(0, 10) : '',
    weather: ['sunny', 'rain'].includes(raw.weather) ? raw.weather : 'sunny',
    careDays: clampInt(raw.careDays, 0, 9999),
    layout,
    facilities,
    zones,
    cycle,
    lastRestock: Number.isFinite(raw.lastRestock) ? Math.max(0, Math.floor(raw.lastRestock)) : 0,
    lastOutput: Number.isFinite(raw.lastOutput) ? Math.max(0, Math.floor(raw.lastOutput)) : 0,
    daily,
  };
}

// 救援档案室：只留下干净的总局、图鉴与勋章，坏档不让孩子卡住
export function readRescue(raw) {
  const seen = {};
  if (raw && typeof raw.seen === 'object') {
    for (const k of Object.keys(raw.seen)) {
      if (typeof k === 'string' && k.length > 0 && k.length <= 48) seen[k] = clampInt(raw.seen[k], 0, 9999);
    }
  }
  const combos = {};
  if (raw && typeof raw.combos === 'object') {
    for (const k of Object.keys(raw.combos)) {
      if (typeof k === 'string' && k.length > 0 && k.length <= 96) combos[k] = clampInt(raw.combos[k], 0, 9999);
    }
  }
  return {
    hq: CIVIC_TYPES.includes(raw?.hq) ? raw.hq : '',
    picked: raw?.picked === true,
    seen,
    combos, // 参数化重组后玩过的「玩法@地点」组合，优先出没玩过的
    badges: Array.isArray(raw?.badges) ? [...new Set(raw.badges.filter((x) => typeof x === 'string' && x.startsWith('rb_')))] : [],
    total: clampInt(raw?.total, 0, 99999),
    last: typeof raw?.last === 'string' ? raw.last.slice(0, 48) : '',
    lastCombo: typeof raw?.lastCombo === 'string' ? raw.lastCombo.slice(0, 96) : '',
  };
}

// 镇长供货委托：当前委托 + 各店完成次数 + 上次来电类型（和救援电话交替，不互相挤掉）
const ORDER_GOODS = ['apple', 'banana', 'orange', 'grape', 'pear', 'peach', 'flour', 'milk', 'sugar', 'egg'];
const clampInt = (v, lo, hi) => Number.isInteger(v) ? Math.max(lo, Math.min(hi, v)) : lo;
function readOrders(raw) {
  const def = { active: null, done: { fruit: 0, bakery: 0 }, lastCall: '', lastKey: '' };
  if (!raw || typeof raw !== 'object') return def;
  const done = {
    fruit: clampInt(raw.done?.fruit, 0, 9999),
    bakery: clampInt(raw.done?.bakery, 0, 9999),
  };
  let active = null;
  const a = raw.active;
  if (a && typeof a === 'object' && ['fruit', 'bakery'].includes(a.shop) && Array.isArray(a.items)) {
    const items = a.items.filter((it) => it && ORDER_GOODS.includes(it.id) && Number.isInteger(it.n) && it.n > 0 && it.n <= 12).slice(0, 2);
    if (items.length === 2) {
      const gathered = {}, loaded = {};
      for (const it of items) {
        gathered[it.id] = clampInt(a.gathered?.[it.id], 0, 20);
        loaded[it.id] = clampInt(a.loaded?.[it.id], 0, it.n);
      }
      active = {
        id: typeof a.id === 'string' ? a.id : String(Date.now()),
        shop: a.shop, items, gathered, loaded,
        stage: ['gather', 'load', 'deliver'].includes(a.stage) ? a.stage : 'gather',
      };
    }
  }
  return {
    active,
    done,
    lastCall: ['rescue', 'fruit', 'bakery', 'depot'].includes(raw.lastCall) ? raw.lastCall : '',
    lastKey: typeof raw.lastKey === 'string' ? raw.lastKey : '',
  };
}

// 凑十乐：只留下格式正确的进度，坏数据不让孩子卡死
const M10_LVS = ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'free'];
function readMake10(raw) {
  const def = { unlocked: 1, passed: [], board: null, pairsTotal: 0, daily: {} };
  if (!raw || typeof raw !== 'object') return def;
  const passed = Array.isArray(raw.passed) ? [...new Set(raw.passed.filter((x) => typeof x === 'string' && /^l[1-6]$/.test(x)))] : [];
  let unlocked = clampInt(raw.unlocked, 1, 6);
  for (const id of passed) unlocked = Math.max(unlocked, Math.min(6, Number(id.slice(1)) + 1));
  let board = null;
  const b = raw.board;
  if (b && typeof b === 'object' && M10_LVS.includes(b.lv) && Array.isArray(b.cells) && b.cells.length >= 6 && b.cells.length <= 25
    && b.cells.every((v) => Number.isInteger(v) && v >= 0 && v <= 9)
    && Number.isInteger(b.cols) && Number.isInteger(b.rows) && b.cols >= 3 && b.cols <= 5 && b.rows >= 3 && b.rows <= 5 && b.cols * b.rows === b.cells.length) {
    board = { lv: b.lv, cols: b.cols, rows: b.rows, cells: [...b.cells] };
  }
  const daily = {};
  if (raw.daily && typeof raw.daily === 'object') {
    for (const k of Object.keys(raw.daily).filter((x) => /^\d{1,6}$/.test(x)).sort().slice(-14)) daily[k] = clampInt(raw.daily[k], 0, 9999);
  }
  return { unlocked, passed, board, pairsTotal: clampInt(raw.pairsTotal, 0, 999999), daily };
}

function emptySkill() { return { right: 0, wrong: 0, streak: 0, mastered: false }; }
const SKILL_KINDS = ['add', 'sub', 'make10', 'compare', 'word'];
function readMathSkill(raw) {
  const out = {};
  for (const k of SKILL_KINDS) {
    const s = raw && typeof raw === 'object' ? raw[k] : null;
    out[k] = {
      right: Number.isInteger(s?.right) && s.right >= 0 ? s.right : 0,
      wrong: Number.isInteger(s?.wrong) && s.wrong >= 0 ? s.wrong : 0,
      streak: Number.isInteger(s?.streak) && s.streak >= 0 ? s.streak : 0,
      mastered: s?.mastered === true,
    };
  }
  return out;
}

function load() {
  const def = defaults();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return def;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return def;
    const legacy = d.gridV !== GRID_V || !d.townGrid || typeof d.townGrid !== 'object';
    // 大冒险旧档：v1（8 城各 1 景）、v2（广州 3 景 + 其余 7 城各 1 景）→ v3（8 城各 3 景，24 个场景）
    const advV = Number.isInteger(d.advV) ? d.advV : 0;
    const legacyAdv = advV < 3;
    const rawUnlocked = Number.isInteger(d.unlocked) && d.unlocked >= 1 ? d.unlocked : 1;
    const advUnlocked = legacyAdv ? Math.min(24, rawUnlocked <= 1 ? 3 : Math.min(24, rawUnlocked + 2)) : Math.min(24, rawUnlocked);
    const rawCity = Number.isInteger(d.lastCity) && d.lastCity >= 0 ? d.lastCity : -1;
    // v1 城市索引（广州/南岭/长江边/华北/黄淮/山海关/东北/大兴安岭）→ 新 24 场景里各城首景索引
    const v1Map = [0, 3, 6, 9, 12, 15, 18, 21];
    // v2 场景索引（广州 3 + 其余 7 城各 1，共 10 个）→ 新 24 场景里对应首景索引
    const v2Map = [0, 1, 2, 3, 6, 9, 12, 15, 18, 21];
    const map = advV === 0 ? v1Map : legacyAdv ? v2Map : null;
    let lastCity = rawCity;
    if (legacyAdv) lastCity = rawCity >= 0 && rawCity < map.length ? map[rawCity] : -1;
    // 旧档星级按场景 id 存，不变；只是同一个 id 现在归属到对应城市
    const grid = legacy ? legacyGrid(d) : cleanGrid(d.townGrid);
    // 盖好的房子脚下一定要有一块地；旧档按 p 换到新格子
    const houses = readHouses(d.builtHouses, legacy).filter((h) => {
      const k = cellKey(h.gx, h.gz);
      if (grid[k] === 'r' || isOrderShopCell(h.gx, h.gz)) return false;
      if (!grid[k] || grid[k] === 'b' || grid[k] === 'f') grid[k] = 'l';
      return true;
    });
    ORDER_SHOP_CELLS.forEach(([gx, gz]) => { delete grid[cellKey(gx, gz)]; });
    const cars = Array.isArray(d.unlockedCars) ? d.unlockedCars.filter((x) => typeof x === 'string') : [];
    const mergedCars = [...new Set([...BASE_CARS, ...cars])];
    return {
      driverName: typeof d.driverName === 'string' ? d.driverName.slice(0, 8) : def.driverName,
      named: d.named === true,
      unlocked: advUnlocked,
      stars: d.stars && typeof d.stars === 'object' ? d.stars : {},
      badges: Array.isArray(d.badges) ? d.badges.filter((x) => typeof x === 'string') : [],
      gears: Array.isArray(d.gears) ? d.gears.filter((x) => typeof x === 'string') : [],
      muted: !!d.muted,
      totalStars: Number.isFinite(d.totalStars) && d.totalStars >= 0 ? Math.floor(d.totalStars) : 0,
      starPeak: Math.max(Number.isFinite(d.starPeak) && d.starPeak >= 0 ? Math.floor(d.starPeak) : 0, Number.isFinite(d.totalStars) && d.totalStars >= 0 ? Math.floor(d.totalStars) : 0),
      unlockedCars: mergedCars,
      wordMastery: d.wordMastery && typeof d.wordMastery === 'object' ? d.wordMastery : {},
      mathLevel: [1, 2, 3].includes(d.mathLevel) ? d.mathLevel : 1,
      mathStreak: Number.isInteger(d.mathStreak) && d.mathStreak >= 0 ? d.mathStreak : 0,
      mathWrongStreak: Number.isInteger(d.mathWrongStreak) && d.mathWrongStreak >= 0 ? d.mathWrongStreak : 0,
      mathStartLevel: [0, 1, 2, 3].includes(d.mathStartLevel) ? d.mathStartLevel : 0,
      builtHouses: houses,
      townGrid: grid,
      gridV: GRID_V,
      carCare: readCare(d.carCare),
      fruitRuns: readRuns(d.fruitRuns),
      lastCity,
      lastWeatherEvent: typeof d.lastWeatherEvent === 'string' ? d.lastWeatherEvent : '',
      lastWeather: typeof d.lastWeather === 'string' ? d.lastWeather : '',
      advV: 3,
      ambDone: Number.isInteger(d.ambDone) && d.ambDone >= 0 ? d.ambDone : 0,
      shopDecor: Array.isArray(d.shopDecor) ? [...new Set(d.shopDecor.filter((x) => SHOP_DECOR.some((s) => s.id === x)))] : [],
      learnLog: Array.isArray(d.learnLog) ? d.learnLog.filter((x) => Array.isArray(x) && x.length === 3 && Number.isFinite(x[0]) && typeof x[1] === 'string' && typeof x[2] === 'string').slice(-LOG_LIMIT) : [],
      mathStats: {
        right: Number.isInteger(d.mathStats?.right) && d.mathStats.right >= 0 ? d.mathStats.right : 0,
        wrong: Number.isInteger(d.mathStats?.wrong) && d.mathStats.wrong >= 0 ? d.mathStats.wrong : 0,
        best: Number.isInteger(d.mathStats?.best) && d.mathStats.best >= 0 ? d.mathStats.best : 0,
      },
      mathCombo: Number.isInteger(d.mathCombo) && d.mathCombo >= 0 ? d.mathCombo : 0,
      mathSkill: readMathSkill(d.mathSkill),
      mathWrongLog: Array.isArray(d.mathWrongLog) ? d.mathWrongLog.filter((x) => x && typeof x === 'object').slice(-30) : [],
      mathReview: d.mathReview === true,
      wordWrong: d.wordWrong && typeof d.wordWrong === 'object' ? d.wordWrong : {},
      wordStreak: d.wordStreak && typeof d.wordStreak === 'object' ? d.wordStreak : {},
      orders: readOrders(d.orders),
      make10: readMake10(d.make10),
      rescue: readRescue(d.rescue),
      farm: readFarm(d.farm),
      weather: ['sunny', 'rain'].includes(d.weather) ? d.weather : 'sunny',
      weatherAt: Number.isFinite(d.weatherAt) ? Math.max(0, Math.floor(d.weatherAt)) : 0,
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
  account.starPeak = Math.max(account.starPeak || 0, account.totalStars);
  persistAccount();
}

// 花星星：不够就不扣，返回 false
export function spendStars(n) {
  if (!Number.isFinite(n) || n <= 0 || account.totalStars < n) return false;
  account.totalStars -= Math.floor(n);
  persistAccount();
  return true;
}

/* ---------- 网格读写 ---------- */
export const gridCode = (gx, gz) => account.townGrid[cellKey(gx, gz)] || '';
export const isRoad = (gx, gz) => gridCode(gx, gz) === 'r';
export const isLot = (gx, gz) => { const c = gridCode(gx, gz); return c === 'l' || c === 'b' || c === 'f'; };
export const isFarmCell = (gx, gz) => gridCode(gx, gz) === 'a';
export const isBumpy = (gx, gz) => gridCode(gx, gz) === 'b';
export const isFactoryGround = (gx, gz) => isFactoryCell(gx, gz);
export const houseAt = (gx, gz) => account.builtHouses.find((h) => h.gx === gx && h.gz === gz) || null;

// 房子默认朝向最近的马路：r=0 门朝南(+z)、1 朝东、2 朝北、3 朝西；等距时优先朝南，默认视角能看到门面
export function autoHouseFacing(gx, gz) {
  for (let r = 1; r <= 4; r++) {
    const found = [];
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) === r && isRoad(gx + dx, gz + dz)) found.push([dx, dz]);
    }
    if (found.length) {
      const yaw = ([dx, dz]) => ((Math.round(Math.atan2(dx, dz) / (Math.PI / 2)) % 4) + 4) % 4;
      const order = [0, 2, 1, 3];
      found.sort((a, b) => order.indexOf(yaw(a)) - order.indexOf(yaw(b)));
      return yaw(found[0]);
    }
  }
  return 0;
}
// 最终朝向：玩家调过就用玩家的，否则按马路自动摆正
export const houseFacing = (h) => Number.isInteger(h?.r) ? ((h.r % 4) + 4) % 4 : autoHouseFacing(h.gx, h.gz);

// 开一块新地（空白格）：要花 100 颗星，星星不够就不开
export function addLot(gx, gz) {
  if (!inGrid(gx, gz) || isFactoryCell(gx, gz) || isOrderShopCell(gx, gz) || gridCode(gx, gz)) return false;
  if (!spendStars(NEW_LOT_STARS)) return false;
  account.townGrid[cellKey(gx, gz)] = 'l';
  persistAccount();
  return true;
}
// 修好一格马路：花 50 颗星，星星不够就不修
export function addRoad(gx, gz) {
  if (!inGrid(gx, gz) || isFactoryCell(gx, gz) || isOrderShopCell(gx, gz)) return false;
  const c = gridCode(gx, gz);
  if (c === 'r') return true;
  if (c) return false;
  if (!spendStars(ROAD_COST)) return false;
  account.townGrid[cellKey(gx, gz)] = 'r';
  persistAccount();
  return true;
}
export function flattenLot(gx, gz) {
  if (gridCode(gx, gz) !== 'b') return;
  account.townGrid[cellKey(gx, gz)] = 'f';
  persistAccount();
}
export const isHouseUnlocked = (t) => !CIVIC_TYPES.includes(t) || (account.starPeak || account.totalStars || 0) >= NEW_HOUSE_STARS;

export function addHouse(t, c, gx, gz) {
  if (!HOUSE_TYPES.includes(t) || !isHouseUnlocked(t) || !ROOF_COLORS.includes(c) || !isLot(gx, gz) || houseAt(gx, gz)) return false;
  if (!spendStars(HOUSE_BUILD_STARS)) return false;
  account.builtHouses.push({ t, c, gx, gz });
  persistAccount();
  return true;
}

// 装扮已盖好的房子：换屋顶/外墙颜色花 8 颗星、加一件装饰花 12 颗星；拆装饰和转向免费
export function paintHouse(gx, gz, patch) {
  const h = houseAt(gx, gz);
  if (!h || !patch) return false;
  let cost = 0;
  let nextDecor;
  if (patch.c !== undefined) {
    if (!ROOF_COLORS.includes(patch.c) || patch.c === h.c) return false;
    cost = PAINT_STARS;
  } else if (patch.w !== undefined) {
    const w = patch.w || undefined;
    if (w && !WALL_COLORS.includes(w)) return false;
    if (w === h.w) return false;
    cost = PAINT_STARS;
  } else if (patch.decor !== undefined) {
    if (!DECOR_IDS.includes(patch.decor)) return false;
    const list = h.d ? [...h.d] : [];
    const i = list.indexOf(patch.decor);
    if (i >= 0) list.splice(i, 1);
    else { list.push(patch.decor); cost = DECOR_STARS; }
    nextDecor = list.length ? list : undefined;
  } else if (patch.r !== undefined) {
    if (!Number.isInteger(patch.r)) return false;
    const r = ((patch.r % 4) + 4) % 4;
    if (r === houseFacing(h)) return false; // 转向免费，和搬房子一样属于摆放调整
    h.r = r;
  } else return false;
  if (cost && !spendStars(cost)) return false;
  if (patch.c !== undefined) h.c = patch.c;
  if (patch.w !== undefined) h.w = patch.w || undefined;
  if (patch.decor !== undefined) h.d = nextDecor;
  persistAccount();
  return true;
}
// 搬房子：搬到空地，或者和另一座房子互换位置；坑洼地不能搬进去
export function moveHouse(from, to) {
  const a = houseAt(from.gx, from.gz);
  const b = houseAt(to.gx, to.gz);
  if (!a || (from.gx === to.gx && from.gz === to.gz) || !isLot(to.gx, to.gz)) return false;
  if (!b && isBumpy(to.gx, to.gz)) return false;
  a.gx = to.gx; a.gz = to.gz;
  if (b) { b.gx = from.gx; b.gz = from.gz; }
  persistAccount();
  return true;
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
  account.wordStreak ||= {};
  account.wordStreak[word] = (account.wordStreak[word] || 0) + 1;
  logLearn('w', word);
  persistAccount();
  checkBadges();
}

// 认错过的词单独记下来：后面出题时更容易再遇到它，连对 2 次才慢慢放回掌握
export function recordWordWrong(word) {
  if (!word) return;
  account.wordWrong ||= {};
  account.wordWrong[word] = (account.wordWrong[word] || 0) + 1;
  account.wordStreak ||= {};
  account.wordStreak[word] = 0;
  persistAccount();
}

// 救援中心完成一次救护车任务：大冒险的急救送医会认得这个经历
export function markAmbulanceHelp() {
  account.ambDone = (account.ambDone || 0) + 1;
  logLearn('a', 'amb');
  persistAccount();
  checkBadges();
}

// kind = add/sub/make10(凑十)/compare(比大小)/word(应用题)；q 是这道题，答错时存进错题记录
export function recordMath(ok, kind = 'add', q = null) {
  if (!account.mathStats) account.mathStats = { right: 0, wrong: 0, best: 0 };
  if (!SKILL_KINDS.includes(kind)) kind = 'add';
  account.mathSkill ||= {};
  if (!account.mathSkill[kind]) account.mathSkill[kind] = emptySkill();
  const skill = account.mathSkill[kind];
  if (ok) {
    account.mathStreak++;
    account.mathWrongStreak = 0;
    account.mathStats.right++;
    account.mathCombo = (account.mathCombo || 0) + 1;
    account.mathStats.best = Math.max(account.mathStats.best || 0, account.mathCombo);
    skill.right++;
    skill.streak++;
    if (skill.streak >= 2) skill.mastered = true; // 同一知识点连对 2 道才算掌握
    logLearn('m', kind);
    if (account.mathStreak >= 2 && account.mathLevel < 3) {
      account.mathLevel++;
      account.mathStreak = 0;
    }
  } else {
    account.mathStreak = 0;
    account.mathWrongStreak++;
    account.mathStats.wrong++;
    account.mathCombo = 0;
    skill.wrong++;
    skill.streak = 0;
    const day = Math.floor(Date.now() / 86400000);
    account.mathWrongLog = [...(account.mathWrongLog || []), { k: kind, e: q?.equation || '', d: day }].slice(-30); // 错题记录
    const floor = account.mathStartLevel || 1;
    if (account.mathWrongStreak >= 2 && account.mathLevel > floor) {
      account.mathLevel--;
      account.mathWrongStreak = 0;
      account.mathReview = true; // 降档后先插一道熟题恢复信心
    }
  }
  persistAccount();
  checkBadges();
}

// 家长在存档面板里指定算数起始难度（0 = 自动按表现升降）
export function setMathStartLevel(lv) {
  const n = [0, 1, 2, 3].includes(lv) ? lv : 0;
  account.mathStartLevel = n;
  account.mathLevel = n || 2; // 会 10 以内加减的孩子默认从「数字为主」起步
  account.mathStreak = 0;
  account.mathWrongStreak = 0;
  persistAccount();
}

// 家长备份码：UTF-8 JSON -> Base64，方便换设备或换域名时恢复星星和车辆
export function exportBackupCode() {
  const bytes = new TextEncoder().encode(JSON.stringify(account));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return 'QIA1-' + btoa(bin);
}

// 备份码在设备/输入法之间复制时，常会带进换行、空格、零宽字符，有的还会把 "+" 变成空格。
// 这里把常见的“脏粘贴”都试一遍再解码，别让好好的存档被误判成格式不对
function readBackup(raw) {
  let s = String(raw || '').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '');
  const i = s.indexOf('QIA1-');
  if (i >= 0) s = s.slice(i + 5);
  const j = s.indexOf('QIA1-');
  if (j >= 0) s = s.slice(0, j); // 不小心粘贴了两遍，只取第一段
  const flat = s.replace(/[\r\n\t]+/g, '');
  const fix = (t) => {
    t = t.replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/=]/g, '');
    t = t.replace(/=+$/, '');
    while (t.length % 4) t += '=';
    return t;
  };
  const tries = [
    fix(flat.replace(/[\s\u00A0\u3000]/g, '')), // 普通换行、缩进或全角空格
    fix(flat.replace(/[\s\u00A0\u3000]/g, '+')), // 空格其实是被改写掉的 +
  ];
  for (const clean of tries) {
    if (!clean) continue;
    try {
      const bin = atob(clean);
      const bytes = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      const d = JSON.parse(new TextDecoder().decode(bytes));
      if (d && typeof d === 'object' && !Array.isArray(d)) return d;
    } catch { /* 换下一种清洗方式再试 */ }
  }
  return null;
}

export function importBackupCode(code) {
  try {
    const d = readBackup(code);
    if (!d) return false;
    localStorage.setItem(SAVE_KEY, JSON.stringify(d));
    Object.assign(account, load());
    persistAccount();
    return true;
  } catch {
    return false;
  }
}
