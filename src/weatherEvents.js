// 城市 × 突发天气/事故映射表：每个城市只可能遇到地理上合理的事件，进关时按权重随机抽
// 台词按事件 id 复用（wx_<id> / wx_<id>_ok），不按城市重复录制

export const EVENTS = {
  gust_hold: {
    id: 'gust_hold', type: 'hold', label: '稳住', taps: 3, icon: '🌬️', particle: 'sand', region: '沿海 · 平原',
    buff: 'wind', gears: ['wing'], warn: '呼——风一下子变大了，车身开始晃！',
    prompt: '突然刮起一阵大风！快按住“稳住”把车把稳！',
    line: 'wx_gust_hold', doneLine: 'wx_gust_hold_ok',
  },
  rain_slow: {
    id: 'rain_slow', type: 'slow', label: '慢行', taps: 2, icon: '🌧️', particle: 'rain', region: '南方 · 山区',
    buff: 'rain', gears: ['rain_tire'], warn: '咦？天忽然暗下来，哗啦啦下起雨啦！',
    prompt: '哗啦啦下起暴雨，路面滑滑的！点“慢行”慢慢开！',
    line: 'wx_rain_slow', doneLine: 'wx_rain_slow_ok',
  },
  fog_slow: {
    id: 'fog_slow', type: 'slow', label: '慢行', taps: 2, icon: '🌫️', particle: 'rain', region: '南方 · 山区',
    buff: 'fog', gears: ['fog_lamp'], warn: '前面白茫茫一片，起大雾啦！',
    prompt: '白茫茫的雾挡住视线啦！点“慢行”小心往前开！',
    line: 'wx_fog_slow', doneLine: 'wx_fog_slow_ok',
  },
  puddle_hold: {
    id: 'puddle_hold', type: 'hold', label: '稳住', taps: 3, icon: '💧', particle: 'rain', region: '沿海南方',
    buff: 'rain', gears: ['rain_tire'], warn: '嘀嗒、嘀嗒……雨越来越大，前面全是水坑！',
    prompt: '车轮压进水坑打滑啦！按住“稳住”别让车歪了！',
    line: 'wx_puddle_hold', doneLine: 'wx_puddle_hold_ok',
  },
  mud_slow: {
    id: 'mud_slow', type: 'slow', label: '慢行', taps: 3, icon: '🟤', particle: 'rain', region: '山区',
    buff: 'rain', gears: ['rain_tire', 'chain'], stuck: true, warn: '轰隆隆！大雨把山路冲成泥浆啦！',
    prompt: '大雨把山路冲成泥巴啦！点“慢行”稳稳通过！',
    line: 'wx_mud_slow', doneLine: 'wx_mud_slow_ok',
  },
  rock_tighten: {
    id: 'rock_tighten', type: 'tighten', label: '加固', taps: 3, icon: '🪨', particle: 'rain', region: '山区',
    buff: 'rain', gears: ['strap'], warn: '哗啦！山坡上有小石头滚下来啦！',
    prompt: '山坡上滚下小石头！点“加固”护好车上的货！',
    line: 'wx_rock_tighten', doneLine: 'wx_rock_tighten_ok',
  },
  hail_tighten: {
    id: 'hail_tighten', type: 'tighten', label: '加固', taps: 3, icon: '🧊', particle: 'hail', region: '长江以北',
    buff: 'hail', gears: ['canopy', 'strap'], warn: '叮叮咚咚！天上掉下冰雹啦！',
    prompt: '噼里啪啦下冰雹啦！点“加固”护好车上的货！',
    line: 'wx_hail_tighten', doneLine: 'wx_hail_tighten_ok',
  },
  sand_blow: {
    id: 'sand_blow', type: 'blow', label: '吹一吹', taps: 3, icon: '🏜️', particle: 'sand', region: '北方干旱',
    buff: 'sand', gears: ['snorkel'], warn: '呼呼——黄沙铺天盖地卷过来啦！',
    prompt: '黄沙钻进进气口啦！点“吹一吹”把沙子清掉！',
    line: 'wx_sand_blow', doneLine: 'wx_sand_blow_ok',
  },
  ice_warm: {
    id: 'ice_warm', type: 'warm', label: '暖风', taps: 2, icon: '❄️', particle: 'rain', region: '高寒',
    buff: 'ice', gears: ['defrost'], warn: '好冷呀！车窗一下子蒙上冰花了！',
    prompt: '车窗结了冰花看不清啦！点“暖风”吹化它！',
    line: 'wx_ice_warm', doneLine: 'wx_ice_warm_ok',
  },
  snow_plow: {
    id: 'snow_plow', type: 'plow', label: '推雪', taps: 3, icon: '⛄', particle: 'snow', region: '高寒',
    buff: 'snow', gears: ['chain', 'tarp', 'plow'], warn: '大片雪花飘下来，路面积起雪啦！',
    prompt: '积雪堆在路上啦！点“推雪”把雪推开！',
    line: 'wx_snow_plow', doneLine: 'wx_snow_plow_ok',
  },
  blizzard_hold: {
    id: 'blizzard_hold', type: 'hold', label: '稳住', taps: 3, icon: '🌨️', particle: 'snow', region: '高寒',
    buff: 'wind', gears: ['ballast', 'tarp'], warn: '风雪呼呼地刮，车车快要站不稳啦！',
    prompt: '风雪太大车身直晃！按住“稳住”稳稳开！',
    line: 'wx_blizzard_hold', doneLine: 'wx_blizzard_hold_ok',
  },
  deer_slow: {
    id: 'deer_slow', type: 'slow', label: '慢行让行', taps: 2, icon: '🦌', particle: 'snow', region: '林区',
    buff: 'snow', gears: ['chain'], warn: '前面雪地里有个小影子在动……',
    prompt: '小狍子过马路啦！点“慢行让行”等它过去！',
    line: 'wx_deer_slow', doneLine: 'wx_deer_slow_ok',
  },
};

// 权重表：[事件 id, 权重]。城市只列本地区可能发生的事件。
export const CITY_EVENTS = {
  typhoon: [['gust_hold', 4], ['rain_slow', 3], ['fog_slow', 2], ['puddle_hold', 1]], // 广州：无冰雹、无雪、无沙
  rainstorm: [['rain_slow', 4], ['mud_slow', 3], ['fog_slow', 2], ['gust_hold', 1]],
  fog: [['fog_slow', 4], ['puddle_hold', 3], ['gust_hold', 1]], // 回南天/大雾：看不清、路面返潮
  hail: [['hail_tighten', 4], ['gust_hold', 2], ['rain_slow', 2], ['rock_tighten', 1], ['fog_slow', 1]],
  sandstorm: [['sand_blow', 5], ['gust_hold', 3], ['hail_tighten', 1], ['rain_slow', 1]],
  tornado: [['gust_hold', 4], ['sand_blow', 3], ['hail_tighten', 2], ['rain_slow', 1]],
  freezing_rain: [['ice_warm', 4], ['gust_hold', 2], ['hail_tighten', 2], ['snow_plow', 1], ['fog_slow', 1]],
  blizzard: [['snow_plow', 4], ['blizzard_hold', 3], ['ice_warm', 2], ['hail_tighten', 1]],
  forest: [['deer_slow', 4], ['snow_plow', 3], ['ice_warm', 2], ['blizzard_hold', 1]],
};

// 主天气：每局进场景时从该场景的天气池（level.weathers）抽 1 个，决定天色雾气与途中事故池。
// 场景没有配置 weathers 时不抽主天气，沿用原来的固定池，旧城玩法不受影响。
export const WEATHERS = {
  typhoon: { id: 'typhoon', name: '台风', icon: '🌀', tint: { sky: 0x8aa5ad, fogNear: 58, fogFar: 170 } },
  rainstorm: { id: 'rainstorm', name: '暴雨', icon: '🌧️', tint: { sky: 0x9cb2c3, fogNear: 46, fogFar: 140 } },
  fog: { id: 'fog', name: '大雾', icon: '🌫️', tint: { sky: 0xc9d6da, fogNear: 24, fogFar: 88 } },
  hail: { id: 'hail', name: '冰雹', icon: '🧊', tint: { sky: 0xa9bccb, fogNear: 50, fogFar: 150 } },
  sandstorm: { id: 'sandstorm', name: '沙尘暴', icon: '🏜️', tint: { sky: 0xd8c08a, fogNear: 40, fogFar: 120 } },
  tornado: { id: 'tornado', name: '龙卷风', icon: '🌪️', tint: { sky: 0x99aeac, fogNear: 52, fogFar: 160 } },
  freezing_rain: { id: 'freezing_rain', name: '冻雨', icon: '❄️', tint: { sky: 0xb9cbd8, fogNear: 38, fogFar: 120 } },
  blizzard: { id: 'blizzard', name: '暴雪', icon: '🌨️', tint: { sky: 0xc8d5df, fogNear: 34, fogFar: 110 } },
  forest: { id: 'forest', name: '林海雪原', icon: '🌲', tint: { sky: 0xbfd1de, fogNear: 42, fogFar: 130 } },
};

// 从场景天气池里抽本局主天气，优先不和上一局重复
export function pickSceneWeather(weathers, last = '') {
  if (!Array.isArray(weathers) || !weathers.length) return null;
  const pool = weathers.filter(([id]) => WEATHERS[id]);
  if (!pool.length) return null;
  const fresh = pool.filter(([id]) => id !== last);
  const from = fresh.length ? fresh : pool;
  const total = from.reduce((s, [, w]) => s + (w || 1), 0);
  let r = Math.random() * total;
  for (const [id, w] of from) {
    r -= (w || 1);
    if (r <= 0) return id;
  }
  return from[from.length - 1][0];
}

// 把主天气的雾气/天色调进场景主题，背景随天气变化
export function weatherTheme(theme, weatherId) {
  const tint = WEATHERS[weatherId]?.tint;
  if (!tint) return theme;
  const out = { ...theme };
  for (const k of ['sky', 'skyArt', 'skyTop', 'skyBot', 'fogNear', 'fogFar', 'ground', 'sunColor']) {
    if (tint[k] != null) out[k] = tint[k];
  }
  return out;
}

// 通用加权抽取：exclude 避免同城连续两局相同，pity 提高未解锁装备对应事件的权重
export function weightedPick(items, exclude = [], pity = []) {
  let pool = items.filter(([id]) => !exclude.includes(id));
  if (!pool.length) pool = items;
  const score = ([id, w]) => w * (pity.includes(id) ? 3 : 1);
  const total = pool.reduce((s, it) => s + score(it), 0);
  let r = Math.random() * total;
  for (const it of pool) {
    r -= score(it);
    if (r <= 0) return it[0];
  }
  return pool[pool.length - 1][0];
}

// 进关时抽本次的突发事故，并随机挑一个不与固定关卡设施冲突的位置
export function pickCityEvent(cityId, lastId = '', goal = 2400, blocked = [], unlockedGears = []) {
  const pool = CITY_EVENTS[cityId] || CITY_EVENTS.typhoon;
  const candidates = pool.filter(([id]) => id !== lastId);
  const usable = candidates.length ? candidates : pool;
  const pity = usable
    .filter(([id]) => (EVENTS[id].gears || []).some((g) => !unlockedGears.includes(g)))
    .map(([id]) => id);
  const id = weightedPick(usable, [], pity);
  const lo = Math.round(goal * 0.32), hi = Math.round(goal * 0.68);
  let at = Math.round((lo + Math.random() * (hi - lo)) / 10) * 10;
  for (let k = 0; k < 24; k++) {
    if (!blocked.some((b) => Math.abs(b - at) < 48)) break;
    at = Math.round((lo + Math.random() * (hi - lo)) / 10) * 10;
  }
  return { ...EVENTS[id], id, at };
}

// 从事件对应的装备里挑一件，优先还没解锁的，保证图鉴能集齐
export function pickEventGear(ev, unlockedGears = []) {
  const list = ev?.gears || [];
  if (!list.length) return null;
  const fresh = list.filter((g) => !unlockedGears.includes(g));
  const from = fresh.length ? fresh : list;
  return from[Math.floor(Math.random() * from.length)];
}
