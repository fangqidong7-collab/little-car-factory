// 阳光农场参数化配置：新增动物只需在此加一条 + 放一张同名透明底图，逻辑无需改动
export const FARM_ACTIVATE_STARS = 30; // 在知识小铺「徽章图鉴」激活畜牧站功能
export const FARM_PLOT_STARS = 100;    // 拓宽 / 圈一块房子位为农场用地（与 NEW_LOT_STARS 对齐）
export const FARM_UNITS_PER_PLOT = 3;  // 每个房子位容纳 3 个单位格
export const FARM_CAP_PER_UNIT = 4;    // 每单位格 4 点体型容量，小型动物可合住一格
export const FARM_INITIAL_PLOTS = 2;   // 首次申请圈 2 块相邻空地
export const FARM_ART_BASE = 320;      // 素材统一高度基准（px），实际显示高度 = 320 * scale

// 耗材与产出：buy = 星星补货价，sell = 兑换星星数，earn = 农场内劳动来源
export const FARM_GOODS = {
  litter:   { id: 'litter',   name: '干净猫砂', icon: '砂', buy: 1, sell: 0, earn: 'scoop_litter' },
  catfood:  { id: 'catfood',  name: '猫粮',     icon: '粮', buy: 2, sell: 0, earn: 'deliver_food' },
  grass:    { id: 'grass',    name: '牧草',     icon: '草', buy: 1, sell: 0, earn: 'cut_grass' },
  fish:     { id: 'fish',     name: '小鱼干',   icon: '鱼', buy: 0, sell: 1 },
  wool:     { id: 'wool',     name: '羊毛',     icon: '毛', buy: 0, sell: 1 },
  milk:     { id: 'milk',     name: '牛奶',     icon: '奶', buy: 0, sell: 2 },
  carrot:   { id: 'carrot',   name: '胡萝卜',   icon: '萝', buy: 0, sell: 1 },
  egg:      { id: 'egg',      name: '鸟蛋',     icon: '蛋', buy: 0, sell: 2 },
  apple:    { id: 'apple',    name: '苹果',     icon: '苹', buy: 0, sell: 1 },
};

// 照顾动作：gesture 决定手势交互，cost 是每次消耗的耗材
export const FARM_ACTIONS = {
  feed_cat:    { id: 'feed_cat',    name: '喂猫粮',   gesture: 'drag_to_bowl', cost: { catfood: 1 }, care: { full: 30, mood: 5 }, bond: 5 },
  litter:      { id: 'litter',      name: '清猫砂盆', gesture: 'drag_clumps',   cost: {},            care: { clean: 35, mood: 3 }, earn: { litter: 1 }, bond: 5 },
  pet:         { id: 'pet',         name: '摸摸',     gesture: 'stroke',        cost: {},            care: { mood: 20 }, bond: 6 },
  feed_grass:  { id: 'feed_grass',  name: '喂牧草',   gesture: 'drag_to_bowl', cost: { grass: 1 },   care: { full: 35, mood: 5 }, bond: 5 },
  wash:        { id: 'wash',        name: '洗澡',     gesture: 'scrub_bubbles', cost: {},            care: { clean: 45, mood: 5 }, bond: 6 },
  shear:       { id: 'shear',       name: '剪羊毛',   gesture: 'drag_shears',   cost: {},            care: { clean: 5 },  harvest: true, bond: 3 },
  milk:        { id: 'milk',        name: '挤牛奶',   gesture: 'squeeze',       cost: {},            care: { mood: 3 },   harvest: true, bond: 3 },
  dry:         { id: 'dry',         name: '擦干',     gesture: 'scrub_bubbles', cost: {},            care: { clean: 15, mood: 5 }, bond: 5 },
};

// 动物表：cap=体型容量点（每单位格 4 点，小型动物可合住一格）；scale=显示体型比例；care=可用动作；harvest=产出限次（按自然日重置，不累积）
const statesOf = (name) => ({
  eat:   `farm/art/states/${name}-eat.png`,
  sleep: `farm/art/states/${name}-sleep.png`,
  happy: `farm/art/states/${name}-happy.png`,
  sad:   `farm/art/states/${name}-sad.png`,
});
export const FARM_ANIMALS = {
  cat: {
    id: 'cat', name: '小猫', size: 1, cap: 4, scale: 0.62, price: 10,
    care: ['feed_cat', 'litter', 'wash', 'pet'],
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
    care: ['feed_grass', 'wash', 'shear'],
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
    care: ['feed_grass', 'wash', 'milk'],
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
    care: ['feed_grass', 'wash', 'pet'],
    harvest: { good: 'carrot', daily: 2, growMin: 15, action: 'pet' },
    art: 'farm/art/guinea-pig.png',
    states: statesOf('guinea-pig'),
  },
  parrot: {
    id: 'parrot', name: '鹦鹉', size: 1, cap: 1, scale: 0.44, price: 6,
    care: ['feed_cat', 'wash', 'pet'],
    harvest: { good: 'egg', daily: 2, growMin: 20, action: 'pet' },
    art: 'farm/art/parrot.png',
    states: statesOf('parrot'),
  },
  rabbit: {
    id: 'rabbit', name: '小兔', size: 1, cap: 2, scale: 0.52, price: 12,
    care: ['feed_grass', 'wash', 'pet'],
    harvest: { good: 'carrot', daily: 2, growMin: 20, action: 'pet' },
    art: 'farm/art/rabbit.png',
    states: statesOf('rabbit'),
  },
  turtle: {
    id: 'turtle', name: '小乌龟', size: 1, cap: 2, scale: 0.50, price: 12,
    care: ['feed_grass', 'wash', 'pet'],
    harvest: { good: 'egg', daily: 1, growMin: 30, action: 'pet' },
    art: 'farm/art/turtle.png',
    states: statesOf('turtle'),
  },
  dog: {
    id: 'dog', name: '小狗', size: 1, cap: 4, scale: 0.64, price: 20,
    care: ['feed_cat', 'litter', 'wash', 'pet'],
    harvest: { good: 'fish', daily: 2, growMin: 20, action: 'pet' },
    art: 'farm/art/dog.png',
    states: statesOf('dog'),
  },
  horse: {
    id: 'horse', name: '小马', size: 2, cap: 8, scale: 1.0, price: 90,
    care: ['feed_grass', 'wash', 'pet'],
    harvest: { good: 'apple', daily: 2, growMin: 20, action: 'pet' },
    art: 'farm/art/horse.png',
    states: statesOf('horse'),
  },
};

// 农场装饰：按房子位购买；roof=true 的位在无顶棚下雨时保护动物不淋湿
export const FARM_DECOR = {
  roof:   { id: 'roof',   name: '遮雨顶棚', icon: '棚', price: 35, roof: true,  desc: '下雨时这一位的小动物不会淋湿' },
  trough: { id: 'trough', name: '饮水槽',   icon: '槽', price: 12, roof: false, desc: '小动物喝水更开心，心情掉得慢一点' },
  hay:    { id: 'hay',    name: '草垛',     icon: '垛', price: 15, roof: false, desc: '农场里多一处暖暖的休息角' },
  windmill: { id: 'windmill', name: '小风车', icon: '车', price: 40, roof: false, desc: '转啊转，给农场添点风景' },
};

/* ---------- 养成深化：真实时间衰减、亲密度、每日照顾目标 ---------- */
export const FARM_BOND_LEVELS = [
  { level: 1, name: '初认识', min: 0 },
  { level: 2, name: '有点熟', min: 20 },
  { level: 3, name: '好朋友', min: 45 },
  { level: 4, name: '很信赖', min: 75 },
  { level: 5, name: '最佳伙伴', min: 100 },
];
export const FARM_CARE_DECAY = {
  full: 6,           // 每小时饱腹下降
  clean: 4,          // 每小时清洁下降
  mood: 3,           // 每小时心情下降
  hungryExtra: 3,    // 饱腹 < 25 时心情额外下降
  dirtyExtra: 3,     // 清洁 < 25 时心情额外下降
  bondPerHour: 1,    // 三项都 ≥ 60 时亲密度缓慢增长
  troughMoodFactor: 0.5, // 饮水槽让心情下降减半
  maxGapHours: 48,   // 单次结算最多按 48 小时算，隔久回来不会全归零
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
  if (wet) return { tag: '湿', line: '淋雨啦，给它擦干或加个顶棚吧' };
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
// 状态素材：eat 吃东西 / sleep 睡觉 / happy 开心 / sad 难过；无对应状态时回退默认站立图
export const animalStateArt = (id, variant, state) => {
  const d = FARM_ANIMALS[id];
  if (!d || !state) return '';
  const v = d.variants?.find((x) => x.id === variant);
  return (v?.states || d.states)?.[state] || '';
};
// 由真实照顾状态推导显示哪张状态图；行为态（a.state）优先，其次淋雨/脏/饿/心情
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

// 体型容量：每单位格 4 点；1 猫/狗/羊 = 2 兔/乌龟 = 4 荷兰猪/鹦鹉，1 牛 = 1 马
export const capOf = (kind) => animalDef(kind)?.cap || FARM_CAP_PER_UNIT;
export const capLabel = (cap) => (cap === 1 ? '1/4 格' : cap === 2 ? '半格' : `${cap / FARM_CAP_PER_UNIT} 格`);
// 各格已用容量（按动物 slot 顺序依次填充，不跨房子位）
export function farmCapUsed(plotKey, animals) {
  const used = Array(FARM_UNITS_PER_PLOT).fill(0);
  for (const a of animals || []) {
    if (a.plot !== plotKey) continue;
    let left = capOf(a.kind);
    for (let s = Math.max(0, Number(a.slot) || 0); s < FARM_UNITS_PER_PLOT && left > 0; s++) {
      const take = Math.min(left, FARM_CAP_PER_UNIT - used[s]);
      used[s] += take;
      left -= take;
    }
  }
  return used;
}
// 兼容旧接口：按容量返回实际跨到的格位
export const farmSlotsOf = (a) => {
  const out = [];
  let left = capOf(a?.kind);
  for (let s = Math.max(0, Number(a?.slot) || 0); s < FARM_UNITS_PER_PLOT && left > 0; s++) {
    out.push(s);
    left -= FARM_CAP_PER_UNIT;
  }
  return out;
};
// 从 slot 起能否放下：小型动物fill进单格剩余容量，牛/马需连续 2 个空位（不跨房子位）
export function farmCanPlace(kind, plotKey, slot, animals) {
  const cap = capOf(kind);
  if (!cap || slot < 0 || slot >= FARM_UNITS_PER_PLOT) return false;
  const used = farmCapUsed(plotKey, animals);
  if (cap <= FARM_CAP_PER_UNIT) return cap <= FARM_CAP_PER_UNIT - used[slot];
  const need = Math.ceil(cap / FARM_CAP_PER_UNIT);
  if (slot + need > FARM_UNITS_PER_PLOT) return false;
  return used.slice(slot, slot + need).every((v) => v === 0);
}
