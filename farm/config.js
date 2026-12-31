// 阳光农场参数化配置：新增动物只需在此加一条 + 放一张同名透明底图，逻辑无需改动
export const FARM_ACTIVATE_STARS = 30; // 在知识小铺「徽章图鉴」激活畜牧站功能
export const FARM_PLOT_STARS = 100;    // 拓宽 / 圈一块房子位为农场用地（与 NEW_LOT_STARS 对齐）
export const FARM_UNITS_PER_PLOT = 3;  // 每个房子位容纳 3 个单位格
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
};

// 照顾动作：gesture 决定手势交互，cost 是每次消耗的耗材
export const FARM_ACTIONS = {
  feed_cat:    { id: 'feed_cat',    name: '喂猫粮',   gesture: 'drag_to_bowl', cost: { catfood: 1 }, care: { full: 30, mood: 5 } },
  litter:      { id: 'litter',      name: '清猫砂盆', gesture: 'drag_clumps',   cost: {},            care: { clean: 35, mood: 3 }, earn: { litter: 1 } },
  pet:         { id: 'pet',         name: '撸猫',     gesture: 'stroke',        cost: {},            care: { mood: 20 } },
  feed_grass:  { id: 'feed_grass',  name: '喂牧草',   gesture: 'drag_to_bowl', cost: { grass: 1 },   care: { full: 35, mood: 5 } },
  wash:        { id: 'wash',        name: '洗澡',     gesture: 'scrub_bubbles', cost: {},            care: { clean: 45, mood: 5 } },
  shear:       { id: 'shear',       name: '剪羊毛',   gesture: 'drag_shears',   cost: {},            care: { clean: 5 },  harvest: true },
  milk:        { id: 'milk',        name: '挤牛奶',   gesture: 'squeeze',       cost: {},            care: { mood: 3 },   harvest: true },
  dry:         { id: 'dry',         name: '擦干',     gesture: 'scrub_bubbles', cost: {},            care: { clean: 15, mood: 5 } },
};

// 动物表：size=单位格数；scale=显示体型比例（猫<羊<牛，卡通化不夸张）；care=可用动作；harvest=产出限次（按自然日重置，不累积）
export const FARM_ANIMALS = {
  cat: {
    id: 'cat', name: '小猫', size: 1, scale: 0.62, price: 10,
    care: ['feed_cat', 'litter', 'wash', 'pet'],
    harvest: { good: 'fish', daily: 2, growMin: 20, action: 'pet' },
    art: 'farm/art/cat-orange.png',
    variants: [
      { id: 'orange', name: '橘猫',   art: 'farm/art/cat-orange.png' },
      { id: 'gray',   name: '灰白猫', art: 'farm/art/cat-gray.png' },
    ],
  },
  sheep: {
    id: 'sheep', name: '小羊', size: 1, scale: 0.86, price: 40,
    care: ['feed_grass', 'wash', 'shear'],
    harvest: { good: 'wool', daily: 2, growMin: 25, action: 'shear' },
    art: 'farm/art/sheep.png',
    optionalArt: { woolly: 'farm/art/sheep-woolly.png' },
  },
  cow: {
    id: 'cow', name: '小牛', size: 2, scale: 1.0, price: 80,
    care: ['feed_grass', 'wash', 'milk'],
    harvest: { good: 'milk', daily: 2, growMin: 20, action: 'milk' },
    art: 'farm/art/cow.png',
  },
};

// 农场装饰：按房子位购买；roof=true 的位在无顶棚下雨时保护动物不淋湿
export const FARM_DECOR = {
  roof:   { id: 'roof',   name: '遮雨顶棚', icon: '棚', price: 35, roof: true,  desc: '下雨时这一位的小动物不会淋湿' },
  trough: { id: 'trough', name: '饮水槽',   icon: '槽', price: 12, roof: false, desc: '小动物喝水更开心，心情掉得慢一点' },
  hay:    { id: 'hay',    name: '草垛',     icon: '垛', price: 15, roof: false, desc: '农场里多一处暖暖的休息角' },
  windmill: { id: 'windmill', name: '小风车', icon: '车', price: 40, roof: false, desc: '转啊转，给农场添点风景' },
};

export const animalDef = (id) => FARM_ANIMALS[id] || null;
export const animalArt = (id, variant) => {
  const d = FARM_ANIMALS[id];
  if (!d) return '';
  return d.variants?.find((v) => v.id === variant)?.art || d.art;
};
export const goodDef = (id) => FARM_GOODS[id] || null;
export const actionDef = (id) => FARM_ACTIONS[id] || null;
export const hasRoof = (plots, key) => !!plots?.find((p) => p.key === key)?.decor?.includes('roof');

export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// 占格校验：size=1 占 1 个 slot，size=2 占同块地内连续 2 个 slot（不跨房子位）
export const farmSlotsOf = (a) => {
  const size = animalDef(a?.kind)?.size || 1;
  return size > 1 ? [a.slot, a.slot + 1] : [a.slot];
};
export function farmCanPlace(kind, plotKey, slot, animals) {
  const size = animalDef(kind)?.size || 1;
  if (!size || slot < 0 || slot + size > FARM_UNITS_PER_PLOT) return false;
  const occupied = new Set();
  for (const a of animals || []) if (a.plot === plotKey) farmSlotsOf(a).forEach((s) => occupied.add(s));
  for (let s = slot; s < slot + size; s++) if (occupied.has(s)) return false;
  return true;
}
