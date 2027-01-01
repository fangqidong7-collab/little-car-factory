// 阳光农场参数化配置：新增动物只需在此加一条 + 放一张同名透明底图，逻辑无需改动
export const FARM_ACTIVATE_STARS = 30; // 在知识小铺「徽章图鉴」激活畜牧站功能
export const FARM_PLOT_STARS = 100;    // 拓宽 / 圈一块房子位为农场用地（与 NEW_LOT_STARS 对齐）
export const FARM_MAX_PLOTS = 5;       // 地块上限：按 iPad 屏幕可显示动物数量封顶，5 块 = 60 点
export const FARM_CAP_PER_PLOT = 12;   // 每块地给「整个农场」+12 点容量，不再按地块割裂
export const FARM_UNITS_PER_PLOT = 3;  // 兼容旧格位计算
export const FARM_CAP_PER_UNIT = 4;    // 每单位格 4 点体型容量，小型动物可合住一格
export const FARM_INITIAL_PLOTS = 2;   // 首次申请圈 2 块相邻空地
export const FARM_ART_BASE = 320;      // 素材统一高度基准（px），实际显示高度 = 320 * scale

/* ---------- 经济模型：全部按体型点数计算 ---------- */
export const FARM_CYCLE_HOURS = 4;     // 一个完整照顾周期
export const FARM_OUTPUT_HOURS = 2;    // 每 2 小时结算一次产出
export const FARM_FEED_FULL = 30;      // 1 份饲料补 30 饱腹，售价 ★1
export const FARM_CARE_MIN_NET = 30;   // 单次完整照顾净收益下限（对标大冒险 42★）
export const FARM_CARE_MAX_NET = 50;   // 单次完整照顾净收益上限

// 补货批数：一次补够接下来 4 小时消耗 = ceil(0.2 × 总点数) 份
export const restockUnitsOf = (points) => Math.ceil(0.2 * Math.max(0, Number(points) || 0));
// 4 小时产出：每 2 小时每 4 点有效体型 1 份，两片合计
export const outputUnitsOf = (points) => Math.floor(Math.max(0, Number(points) || 0) / 4) * 2;
// 单次完整照顾目标净收益（含产出、已扣补货），锁定 30~50★
export const targetCareNetOf = (points) => {
  const p = Math.max(0, Number(points) || 0);
  return Math.max(FARM_CARE_MIN_NET, Math.min(FARM_CARE_MAX_NET, Math.round(1.97 * p)));
};
// 照顾报酬 = 目标净收益 − 本轮产出（★）+ 4h 补货（★）
// 产出★由调用方按「每只动物每 2h 产出 ceil(体型/4) 份 × 售价」汇总后传入，保证 pay + 产出 − 补货 = 目标净收益。
// 不传时退回按总点数的近似口径（仅用于配置层单测与向后兼容）。
export const carePayOf = (points, outputStars = outputUnitsOf(points)) => Math.max(0, Math.min(50,
  targetCareNetOf(points) - outputStars + restockUnitsOf(points)));

/* ---------- 耗材与产出 ---------- */
export const FARM_GOODS = {
  litter:     { id: 'litter',     name: '干净猫砂', icon: '砂', buy: 1, sell: 0, earn: 'scoop_litter' },
  catfood:    { id: 'catfood',    name: '猫粮',     icon: '粮', buy: 1, sell: 0, earn: 'deliver_food' },
  dogfood:    { id: 'dogfood',    name: '狗粮',     icon: '狗', buy: 1, sell: 0, earn: 'deliver_food' },
  birdseed:   { id: 'birdseed',   name: '鸟食',     icon: '籽', buy: 1, sell: 0, earn: 'deliver_food' },
  grass:      { id: 'grass',      name: '牧草',     icon: '草', buy: 1, sell: 0, earn: 'cut_grass' },
  fish:       { id: 'fish',       name: '小鱼干',   icon: '鱼', buy: 0, sell: 1 },
  meat:       { id: 'meat',       name: '肉干',     icon: '肉', buy: 0, sell: 1 },
  wool:       { id: 'wool',       name: '羊毛',     icon: '毛', buy: 0, sell: 1 },
  milk:       { id: 'milk',       name: '牛奶',     icon: '奶', buy: 0, sell: 2 },
  carrot:     { id: 'carrot',     name: '胡萝卜',   icon: '萝', buy: 0, sell: 1 },
  egg:        { id: 'egg',        name: '鸟蛋',     icon: '蛋', buy: 0, sell: 2 },
  turtle_egg: { id: 'turtle_egg', name: '龟蛋',     icon: '龟', buy: 0, sell: 2 },
  apple:      { id: 'apple',      name: '苹果',     icon: '苹', buy: 0, sell: 1 },
};

/* ---------- 照顾动作：gesture 决定手势交互，cost 是每次消耗的耗材 ---------- */
export const FARM_ACTIONS = {
  feed_cat:    { id: 'feed_cat',    name: '喂猫粮',   gesture: 'drag_to_bowl', cost: { catfood: 1 },  care: { full: 30, mood: 5 }, bond: 5 },
  feed_dog:    { id: 'feed_dog',    name: '喂狗粮',   gesture: 'drag_to_bowl', cost: { dogfood: 1 },  care: { full: 30, mood: 5 }, bond: 5 },
  feed_bird:   { id: 'feed_bird',   name: '喂鸟食',   gesture: 'drag_to_bowl', cost: { birdseed: 1 }, care: { full: 30, mood: 5 }, bond: 5 },
  feed_grass:  { id: 'feed_grass',  name: '喂牧草',   gesture: 'drag_to_bowl', cost: { grass: 1 },    care: { full: 30, mood: 5 }, bond: 5 },
  scoop:       { id: 'scoop',       name: '铲屎清圈', gesture: 'drag_clumps',  cost: {},             care: { clean: 35, mood: 3 }, bond: 5 },
  litter:      { id: 'litter',      name: '清猫砂盆', gesture: 'drag_clumps',  cost: {},             care: { clean: 35, mood: 3 }, earn: { litter: 1 }, bond: 5 },
  pet:         { id: 'pet',         name: '摸摸',     gesture: 'stroke',       cost: {},             care: { mood: 20 }, bond: 6 },
  wash:        { id: 'wash',        name: '洗澡',     gesture: 'scrub_bubbles', cost: {},            care: { clean: 50, mood: 5 }, bond: 6,
    steps: [
      { name: '打泡泡', gesture: 'scrub_bubbles', icon: '泡', toolKind: 'sponge', hint: '拿海绵在小动物身上来回擦，搓出软软的泡泡', fx: 'bubble' },
      { name: '冲水',   gesture: 'drag_to_bowl',  icon: '冲', toolKind: 'shower', hint: '把花洒拖到小动物身上，把泡泡冲干净', fx: 'water' },
      { name: '擦干',   gesture: 'stroke',        icon: '擦', toolKind: 'dry',    hint: '用毛巾顺着毛轻轻擦干，别着凉啦', fx: 'sparkle' },
    ] },
  play:        { id: 'play',        name: '陪它玩',   gesture: 'stroke',       cost: {},             care: { mood: 22 }, bond: 6 },
  shear:       { id: 'shear',       name: '剪羊毛',   gesture: 'drag_shears',  cost: {},             care: { clean: 5 },  harvest: true, bond: 3 },
  milk:        { id: 'milk',        name: '挤牛奶',   gesture: 'squeeze',      cost: {},             care: { mood: 3 },   harvest: true, bond: 3 },
  dry:         { id: 'dry',         name: '擦干',     gesture: 'scrub_bubbles', cost: {},            care: { clean: 15, mood: 5 }, bond: 5 },
};

/* ---------- 设施：每类仅一座，扩建变大，按体型点数覆盖 ---------- */
export const FARM_FACILITIES = {
  roof: {
    id: 'roof', name: '遮雨顶棚', icon: '棚',
    desc: '下雨时覆盖范围内的小动物不会淋湿，淋湿会停产',
    tiers: [{ cover: 8, price: 35 }, { cover: 16, price: 30 }, { cover: 24, price: 40 }, { cover: 32, price: 50 }],
  },
  trough: {
    id: 'trough', name: '饮水槽', icon: '槽',
    desc: '覆盖范围内的小动物心情掉得慢一半',
    tiers: [{ cover: 8, price: 12 }, { cover: 16, price: 18 }, { cover: 24, price: 26 }],
  },
  hay: {
    id: 'hay', name: '草垛', icon: '垛',
    desc: '覆盖范围内更容易打盹休息，亲密度涨得快',
    tiers: [{ cover: 8, price: 15 }, { cover: 16, price: 20 }, { cover: 24, price: 28 }],
  },
  windmill: {
    id: 'windmill', name: '小风车', icon: '车',
    desc: '覆盖范围内亲密度加成，让农场更有生气',
    tiers: [{ cover: 12, price: 40 }, { cover: 24, price: 45 }, { cover: 36, price: 55 }],
  },
};
// 兼容旧调用：装饰首档价格表
export const FARM_DECOR = Object.fromEntries(Object.values(FARM_FACILITIES).map((f) => [f.id, {
  id: f.id, name: f.name, icon: f.icon, price: f.tiers[0].price, roof: f.id === 'roof', desc: f.desc,
}]));
export const facilityLevel = (facilities, id) => Math.max(0, Math.min(FARM_FACILITIES[id]?.tiers.length || 0, Math.floor((Number(facilities?.[id]) || 0))));
export const facilityCover = (facilities, id) => {
  const lv = facilityLevel(facilities, id);
  return lv > 0 ? (FARM_FACILITIES[id]?.tiers[lv - 1]?.cover || 0) : 0;
};
export const facilityNextTier = (facilities, id) => {
  const f = FARM_FACILITIES[id];
  if (!f) return null;
  const lv = facilityLevel(facilities, id);
  return lv >= f.tiers.length ? null : { level: lv + 1, ...f.tiers[lv] };
};

/* ---------- 动物表：cap=体型点数；care=可用动作；harvest=每 2h 产出 ---------- */
const statesOf = (name) => ({
  eat:   `farm/art/states/${name}-eat.png`,
  sleep: `farm/art/states/${name}-sleep.png`,
  happy: `farm/art/states/${name}-happy.png`,
  sad:   `farm/art/states/${name}-sad.png`,
});
export const FARM_ANIMALS = {
  cat: {
    id: 'cat', name: '小猫', size: 1, cap: 4, scale: 0.62, price: 10,
    care: ['feed_cat', 'litter', 'wash', 'play', 'pet'],
    harvest: { good: 'fish', daily: 2, growMin: 20, action: 'pet' },
    art: 'farm/art/cat-orange.png',
    states: {
      eat: 'farm/art/states/cat-orange-eat.png',
      sleep: 'farm/art/states/cat-orange-sleep.png',
      happy: 'farm/art/states/cat-orange-happy.png',
      sad: 'farm/art/states/cat-orange-sad.png',
    },
    variants: [
      { id: 'orange', name: '橘猫',   art: 'farm/art/cat-orange.png',
        states: {
          eat: 'farm/art/states/cat-orange-eat.png',
          sleep: 'farm/art/states/cat-orange-sleep.png',
          happy: 'farm/art/states/cat-orange-happy.png',
          sad: 'farm/art/states/cat-orange-sad.png',
        } },
      { id: 'gray',   name: '灰白猫', art: 'farm/art/cat-gray.png',
        states: {
          eat: 'farm/art/states/cat-gray-eat.png',
          sleep: 'farm/art/states/cat-gray-sleep.png',
          happy: 'farm/art/states/cat-gray-happy.png',
          sad: 'farm/art/states/cat-gray-sad.png',
        } },
    ],
  },
  sheep: {
    id: 'sheep', name: '小羊', size: 1, cap: 4, scale: 0.86, price: 40,
    care: ['feed_grass', 'scoop', 'wash', 'play', 'shear'],
    harvest: { good: 'wool', daily: 2, growMin: 25, action: 'shear' },
    art: 'farm/art/sheep.png',
    states: {
      eat: 'farm/art/states/sheep-eat.png',
      sleep: 'farm/art/states/sheep-sleep.png',
      happy: 'farm/art/states/sheep-happy.png',
      sad: 'farm/art/states/sheep-sad.png',
    },
    optionalArt: { woolly: 'farm/art/sheep-woolly.png' },
  },
  cow: {
    id: 'cow', name: '小牛', size: 2, cap: 8, scale: 1.0, price: 80,
    care: ['feed_grass', 'scoop', 'wash', 'play', 'milk'],
    harvest: { good: 'milk', daily: 2, growMin: 20, action: 'milk' },
    art: 'farm/art/cow.png',
    states: {
      eat: 'farm/art/states/cow-eat.png',
      sleep: 'farm/art/states/cow-sleep.png',
      happy: 'farm/art/states/cow-happy.png',
      sad: 'farm/art/states/cow-sad.png',
    },
  },
  'guinea-pig': {
    id: 'guinea-pig', name: '荷兰猪', size: 1, cap: 1, scale: 0.42, price: 5,
    care: ['feed_grass', 'scoop', 'wash', 'play', 'pet'],
    harvest: { good: 'carrot', daily: 2, growMin: 15, action: 'pet' },
    art: 'farm/art/guinea-pig.png',
    states: statesOf('guinea-pig'),
  },
  parrot: {
    id: 'parrot', name: '鹦鹉', size: 1, cap: 1, scale: 0.44, price: 6,
    care: ['feed_bird', 'scoop', 'wash', 'play', 'pet'],
    harvest: { good: 'egg', daily: 2, growMin: 20, action: 'pet' },
    art: 'farm/art/parrot.png',
    states: statesOf('parrot'),
  },
  rabbit: {
    id: 'rabbit', name: '小兔', size: 1, cap: 2, scale: 0.52, price: 12,
    care: ['feed_grass', 'scoop', 'wash', 'play', 'pet'],
    harvest: { good: 'carrot', daily: 2, growMin: 20, action: 'pet' },
    art: 'farm/art/rabbit.png',
    states: statesOf('rabbit'),
  },
  turtle: {
    id: 'turtle', name: '小乌龟', size: 1, cap: 2, scale: 0.50, price: 12,
    care: ['feed_grass', 'scoop', 'wash', 'play', 'pet'],
    harvest: { good: 'turtle_egg', daily: 1, growMin: 30, action: 'pet' },
    art: 'farm/art/turtle.png',
    states: statesOf('turtle'),
  },
  dog: {
    id: 'dog', name: '小狗', size: 1, cap: 4, scale: 0.64, price: 20,
    care: ['feed_dog', 'scoop', 'wash', 'play', 'pet'],
    harvest: { good: 'meat', daily: 2, growMin: 20, action: 'pet' },
    art: 'farm/art/dog.png',
    states: statesOf('dog'),
  },
  horse: {
    id: 'horse', name: '小马', size: 2, cap: 8, scale: 1.0, price: 90,
    care: ['feed_grass', 'scoop', 'wash', 'play', 'pet'],
    harvest: { good: 'apple', daily: 2, growMin: 20, action: 'pet' },
    art: 'farm/art/horse.png',
    states: statesOf('horse'),
  },
};

export const feedIdOfKind = (kind) => {
  const care = FARM_ANIMALS[kind]?.care || [];
  if (care.includes('feed_cat')) return 'catfood';
  if (care.includes('feed_dog')) return 'dogfood';
  if (care.includes('feed_bird')) return 'birdseed';
  return 'grass';
};
export const scoopActionOfKind = (kind) =>
  ((FARM_ANIMALS[kind]?.care || []).includes('litter') ? 'litter' : 'scoop');
export const sellPriceOf = (kind) => Math.round((FARM_ANIMALS[kind]?.price || 0) * 0.6);

/* ---------- 养成深化：真实时间衰减、亲密度、每日照顾目标 ---------- */
export const FARM_BOND_LEVELS = [
  { level: 1, name: '初认识', min: 0 },
  { level: 2, name: '有点熟', min: 20 },
  { level: 3, name: '好朋友', min: 45 },
  { level: 4, name: '很信赖', min: 75 },
  { level: 5, name: '最佳伙伴', min: 100 },
];
export const FARM_CARE_DECAY = {
  fullPerCap: 1.5,       // 每小时每点体型下降 1.5 饱腹
  cleanPerCap: 0.75,     // 每小时每点体型下降 0.75 清洁
  mood: 1.2,             // 每小时心情基础下降
  hungryExtra: 3,        // 饱腹 < 25 时心情额外下降
  dirtyExtra: 3,         // 清洁 < 25 时心情额外下降
  bondPerHour: 1,        // 三项都 ≥ 60 时亲密度缓慢增长
  troughMoodFactor: 0.5, // 饮水槽覆盖让心情下降减半
  maxGapHours: 48,       // 单次结算最多按 48 小时算，隔久回来不会全归零
};
export const FARM_DAILY_BOND_CAP = 24; // 每只动物每天靠照顾最多涨 24 点亲密度
export const FARM_DAILY_GOALS = [
  { id: 'care3',    name: '照顾小动物 3 次',       target: 3, reward: 3 },
  { id: 'harvest2', name: '收获 2 次产出',         target: 2, reward: 3 },
  { id: 'happy2',   name: '让 2 只小动物心情达到 80', target: 2, reward: 4 },
];

export const clamp100 = (v) => Math.max(0, Math.min(100, Number(v) || 0));
export const bondOf = (a) => clamp100(a?.bond);
export const bondLevel = (b) => {
  const v = typeof b === 'number' ? clamp100(b) : bondOf(b);
  let cur = FARM_BOND_LEVELS[0];
  for (const l of FARM_BOND_LEVELS) if (v >= l.min) cur = l;
  return cur;
};
export const animalMood = (a, wet = false) => {
  if (wet) return { tag: '湿', line: '淋雨啦，给它擦干或扩建顶棚吧' };
  if (clamp100(a?.full) < 25) return { tag: '饿', line: '肚子咕咕叫，想吃点东西' };
  if (clamp100(a?.clean) < 25) return { tag: '脏', line: '身上脏兮兮，想洗个澡' };
  if (clamp100(a?.mood) < 30) return { tag: '闷', line: '有点无聊，陪它玩一会儿吧' };
  if (clamp100(a?.mood) >= 85 && bondOf(a) >= 45) return { tag: '亲', line: '它好喜欢你，蹭蹭你的手' };
  if (clamp100(a?.full) >= 60 && clamp100(a?.clean) >= 60) return { tag: '乐', line: '吃饱饱又干爽，今天很开心' };
  return { tag: '安', line: '安安静静地陪着你' };
};

export const animalDef = (id) => FARM_ANIMALS[id] || null;
export const animalArt = (id, variant) => {
  const d = FARM_ANIMALS[id];
  if (!d) return '';
  return d.variants?.find((v) => v.id === variant)?.art || d.art;
};
export const animalStateArt = (id, variant, state) => {
  const d = FARM_ANIMALS[id];
  if (!d || !state) return '';
  const v = d.variants?.find((x) => x.id === variant);
  return (v?.states || d.states)?.[state] || '';
};
export const animalStateOf = (a, wet = false) => {
  if (!a) return '';
  if (['eat', 'sleep', 'happy', 'sad'].includes(a.state)) return a.state;
  if (wet || clamp100(a.clean) < 25 || clamp100(a.mood) < 25) return 'sad';
  if (clamp100(a.full) < 25) return 'eat';
  if (clamp100(a.mood) >= 80) return 'happy';
  return '';
};
export const goodDef = (id) => FARM_GOODS[id] || null;
export const actionDef = (id) => FARM_ACTIONS[id] || null;
export const hasRoof = (plots, key) => !!plots?.find((p) => p.key === key)?.decor?.includes('roof');

export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* ---------- 体型容量：全局点数池 + 旧格位兼容 ---------- */
export const capOf = (kind) => animalDef(kind)?.cap || FARM_CAP_PER_UNIT;
export const capLabel = (cap) => (cap === 1 ? '1/4 格' : cap === 2 ? '半格' : `${cap / FARM_CAP_PER_UNIT} 格`);
export const farmCapTotal = (plots) => Math.min(FARM_MAX_PLOTS, (plots || []).length) * FARM_CAP_PER_PLOT;
export const farmCapUsedTotal = (animals) => (animals || []).reduce((s, a) => s + capOf(a?.kind), 0);

export const farmSlotsOf = (a) => {
  const out = [];
  let left = capOf(a?.kind);
  for (let s = Math.max(0, Number(a?.slot) || 0); s < FARM_UNITS_PER_PLOT && left > 0; s++) {
    out.push(s);
    left -= FARM_CAP_PER_UNIT;
  }
  return out;
};
export function farmCapUsed(plotKey, animals) {
  const used = Array(FARM_UNITS_PER_PLOT).fill(0);
  for (const a of animals || []) {
    if (a.plot !== plotKey) continue;
    const slots = farmSlotsOf(a);
    if (!slots.length) continue;
    const per = Math.ceil(capOf(a.kind) / slots.length);
    for (const s of slots) used[s] = Math.min(FARM_CAP_PER_UNIT, used[s] + per);
  }
  return used;
}
export const farmSlotFor = (kind, plotKey, animals, from = 0) => {
  for (let s = Math.max(0, from); s < FARM_UNITS_PER_PLOT; s++) {
    if (farmCanPlace(kind, plotKey, s, animals)) return s;
  }
  return -1;
};
export function farmCanPlace(kind, plotKey, slot, animals) {
  const cap = capOf(kind);
  if (!cap || slot < 0 || slot >= FARM_UNITS_PER_PLOT) return false;
  const used = farmCapUsed(plotKey, animals);
  if (cap <= FARM_CAP_PER_UNIT) return cap <= FARM_CAP_PER_UNIT - used[slot];
  const need = Math.ceil(cap / FARM_CAP_PER_UNIT);
  if (slot + need > FARM_UNITS_PER_PLOT) return false;
  return used.slice(slot, slot + need).every((v) => v === 0);
}
