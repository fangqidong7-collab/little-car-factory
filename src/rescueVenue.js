// 按小镇建设进度生成救援事发地点：已盖的房子、修好的路、自然场所都会成为新的救援现场。
// 动作脚本（小游戏）和故事外壳（谁、在哪、什么背景）在这里解耦，老场景也能反复变新。
import * as THREE from 'three';
import { account, persistAccount } from './account.js';
import { CIVIC_TYPES } from './account.js';
import { HOUSES, HOUSE_ORDER, fullHouse } from './siteProps.js';
import { CALLS, MISSIONS } from './rescueData.js';
import { ART_SKY } from './art.js';
import { model, storyCard } from './road.js';
import { flat, tree, slide } from './rescueProps.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)] || null;
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

export const ANIMAL_NAME = {
  bunny: '小兔子', bear: '小熊', cat: '小猫', deer: '小鹿', pony: '小马',
  cow: '小牛', dog: '小狗', pig: '小猪', duck: '鸭妈妈', duckling: '小鸭子', sheep: '小羊',
};

// 地点类别 → 通用求助语音（屏幕文字会显示完整的「谁 + 在哪 + 怎么了」）
const VOICE = {
  home: 'resc_v_home', bakery: 'resc_v_bakery', school: 'resc_v_school', civic: 'resc_v_civic',
  pond: 'resc_v_pond', meadow: 'resc_v_meadow', playground: 'resc_v_playground',
  road: 'resc_v_road', park: 'resc_v_park', track: 'resc_v_track',
  construction: 'resc_v_construction', bridge: 'resc_v_bridge',
};
const HOUSE_CAT = {
  cabin: 'home', tower: 'home', castle: 'home',
  bakery: 'bakery', school: 'school',
};
const SKY_OF = {
  home: 'sunny', bakery: 'sunny', school: 'sunny', civic: 'sunny',
  pond: 'baiyun', meadow: 'sunny', playground: 'sunny', road: 'hills',
  park: 'baiyun', track: 'sunny', construction: 'sand', bridge: 'baiyun',
};

// 随小镇建设逐步解锁的自然/道路场所
const NATURE = [
  { id: 'meadow', name: '草地上', cat: 'meadow' },
  { id: 'pond', name: '池塘边', cat: 'pond' },
  { id: 'road', name: '大马路上', cat: 'road', minRoads: 2 },
  { id: 'playground', name: '游乐场', cat: 'playground', minHouses: 1 },
  { id: 'park', name: '小公园', cat: 'park', minHouses: 2 },
  { id: 'track', name: '运动场', cat: 'track', minHouses: 3 },
  { id: 'construction', name: '工地旁', cat: 'construction', minRoads: 5 },
  { id: 'bridge', name: '小桥边', cat: 'bridge', minRoads: 8 },
];

// 从小镇存档里读出当前可用的全部事发地点
export function townVenues() {
  const houses = account.builtHouses || [];
  const roads = Object.values(account.townGrid || {}).filter((c) => c === 'r').length;
  const built = houses.filter((h) => HOUSES[h.t]).map((h) => {
    const cat = HOUSE_CAT[h.t] || (CIVIC_TYPES.includes(h.t) ? 'civic' : 'home');
    return {
      id: `built:${h.gx},${h.gz}`, name: HOUSES[h.t].name, cat,
      house: h.t, roof: h.c, who: HOUSES[h.t].animal,
      built: true, gx: h.gx, gz: h.gz, sky: SKY_OF[cat],
    };
  });
  const nature = NATURE
    .filter((v) => (v.minRoads === undefined || roads >= v.minRoads) && (v.minHouses === undefined || houses.length >= v.minHouses))
    .map((v) => ({ ...v, built: false, sky: SKY_OF[v.cat] }));
  return { built, nature, all: [...built, ...nature], roads, houses: houses.length };
}

const BASE_ANIMALS = ['bunny', 'bear', 'cat', 'deer', 'pony', 'cow'];

// 「小桥边那边」读起来别扭，地点自带方位词时直接接逗号
const joinWhere = (name, action) => `${name}${/(边|上|里|旁)$/.test(name) ? '' : '那边'}，${action}！`;

// 小游戏动作短语：用来把「谁 + 在哪 + 怎么了」拼成一句全新的求助
const ACTION = {
  ambulance: (c) => (c.place === 'tree' ? '从树上掉下来，脚好疼' : '摔了一跤，脚好疼'),
  'amb-ice': () => '跑步时扭到脚',
  'amb-bee': () => '被蜜蜂蜇到啦',
  'amb-heat': () => '在太阳下中暑晕倒啦',
  'amb-pond': () => '腿抽筋啦',
  'fire-picnic': () => '野餐的帐篷着火啦',
  'ladder-cat': () => '被困在高高的窗台上，下不来',
  'tow-tree': () => '大树倒在路中间',
  'mud-elephant': () => '小象陷进泥坑里',
  'rockslide': () => '山上的石头滚下来堵住路',
  bridge: () => '小桥破了一个大洞',
  snow: () => '马路被大雪埋住啦',
  parcel: () => '快递车翻倒，包裹撒了一地',
  manhole: () => '路上的井盖不见啦',
  fog: () => '起大雾，路口什么都看不清',
  'find-bear': () => '和妈妈走散啦',
  'police-traffic': () => '车太多，小朋友过不去马路',
  'police-chase': () => '有辆车开得太快啦',
  tow: () => '有辆车开不动啦',
  fire: () => '着火啦',
  'school-bus': () => '小朋友们在路边等校车',
  garbage: () => '垃圾混在一起啦，要分分类',
  sprinkler: () => '马路又热又灰，需要洒水降温',
  'crane-lift': () => '大货柜挡住马路啦，需要吊开',
  amphibus: () => '小岛上困着小动物，需要水陆巴士接它们',
  'duo-tree': () => '大树压住小汽车啦，要清障车和挖掘机一起帮忙',
};

// 每种玩法适合在哪些地点发生
function candidates(base, v) {
  let out = candidatesOf(base, v);
  // 小镇还没建起来时也要有现场可去，不能出现空候选
  return out.length ? out : v.all;
}

function candidatesOf(base, v) {
  const g = base.game;
  if (g === 'fire') {
    // 着火房子的样子必须能被 Fire 场景画出来，所以限定 5 种住宅/店铺
    const own = v.built.filter((x) => HOUSE_ORDER.includes(x.house));
    return own.length ? own : [{ id: 'legacy:' + base.house, name: HOUSES[base.house]?.name || '小木屋', cat: HOUSE_CAT[base.house] || 'home', house: base.house, roof: base.roof, who: base.who, built: false, sky: 'sunny' }];
  }
  if (g === 'ladder-cat') {
    const tall = v.built.filter((x) => ['tower', 'castle'].includes(x.house));
    return tall.length ? [...tall, ...v.nature] : v.all;
  }
  if (g === 'amb-pond') return v.all.filter((x) => x.cat === 'pond' || x.cat === 'park' || x.built);
  if (g === 'fire-picnic') return v.all.filter((x) => ['meadow', 'park', 'playground'].includes(x.cat));
  if (g === 'amb-ice') return v.all.filter((x) => ['track', 'playground', 'park', 'school', 'bakery'].includes(x.cat) || x.built);
  if (g === 'amb-bee' || g === 'amb-heat') return v.all.filter((x) => x.cat !== 'pond');
  if (g === 'bridge') return v.all.filter((x) => ['bridge', 'pond', 'road'].includes(x.cat) || x.built);
  if (g === 'snow' || g === 'rockslide') return v.all.filter((x) => ['road', 'construction', 'meadow'].includes(x.cat) || x.built);
  if (g === 'school-bus') return v.all.filter((x) => ['school', 'road', 'park', 'playground', 'civic', 'home', 'bakery'].includes(x.cat) || x.built);
  if (g === 'garbage') return v.all.filter((x) => x.cat !== 'pond' && x.cat !== 'bridge');
  if (g === 'sprinkler') return v.all.filter((x) => ['road', 'park', 'track', 'construction', 'meadow', 'playground', 'school', 'civic'].includes(x.cat) || x.built);
  if (g === 'crane-lift') return v.all.filter((x) => ['road', 'construction', 'bridge', 'civic'].includes(x.cat) || x.built);
  if (g === 'amphibus') return v.all.filter((x) => ['pond', 'bridge', 'park', 'meadow'].includes(x.cat) || x.built);
  if (g === 'duo-tree') return v.all.filter((x) => x.cat !== 'pond' && x.cat !== 'bridge');
  return v.all;
}

function comboKey(game, venue) { return `${game}@${venue.id}`; }

// 组装一条来电：保留小游戏需要的全部字段，外壳（地点、动物、台词、语音、背景）重新组合
export function pickRescueCall(base, lastId = '') {
  if (!base) return null;
  const v = townVenues();
  const r = account.rescue || (account.rescue = { combos: {} });
  r.combos ||= {};
  const pool = candidates(base, v);
  const notRepeat = pool.filter((x) => comboKey(base.game, x) !== r.lastCombo);
  const fresh = (notRepeat.length ? notRepeat : pool).filter((x) => !r.combos[comboKey(base.game, x)]);
  const venue = pick(fresh.length ? fresh : (notRepeat.length ? notRepeat : pool));
  const call = { ...base, venue, where: venue.name, comboKey: comboKey(base.game, venue) };
  call.callVoice = VOICE[venue.cat] || 'resc_v_home';

  const g = base.game;
  if (g === 'fire') {
    call.house = venue.house;
    call.roof = venue.roof;
    call.who = venue.who || base.who;
    call.text = `${venue.name}着火啦！`;
    // 正好撞上原有 5 条来电时，用原本那条专属录音
    const orig = CALLS.find((c) => c.id === `fire_${call.house}`);
    if (orig && orig.roof === call.roof) call.callVoice = `resc_call_${orig.id}`;
  } else if (g === 'ambulance' || g === 'amb-ice') {
    const hurt = pick(BASE_ANIMALS.filter((a) => a !== base.who));
    call.hurt = hurt;
    call.who = pick(BASE_ANIMALS.filter((a) => a !== hurt));
    call.text = `${ANIMAL_NAME[hurt]}在${venue.name}${ACTION[g](base)}啦！`;
  } else if (g === 'amb-bee' || g === 'amb-heat' || g === 'amb-pond') {
    const hurt = g === 'amb-bee' ? 'sheep' : g === 'amb-heat' ? 'dog' : 'duckling';
    call.text = `${ANIMAL_NAME[hurt]}在${venue.name}${ACTION[g](base)}`;
  } else if (g === 'fire-picnic') {
    call.text = `${venue.name}${ACTION[g](base)}`;
  } else if (['school-bus', 'garbage', 'sprinkler', 'crane-lift', 'amphibus', 'duo-tree'].includes(g)) {
    call.text = joinWhere(venue.name, ACTION[g](base));
  } else if (g === 'ladder-cat') {
    call.text = `${venue.name}的高楼上，小猫${ACTION[g](base)}！`;
  } else {
    const act = ACTION[g] ? ACTION[g](base) : base.text.replace(/[！。]$/, '');
    const loc = venue.name.endsWith('上') || venue.name.endsWith('边') ? venue.name : `${venue.name}里`;
    call.text = `${loc}，${act}！`;
  }
  return call;
}

// 抽来电：优先没玩过的玩法 + 没玩过的地点组合，不连着出同一个
export function chooseDynamicCall(mission, house, lastId) {
  const r = account.rescue || (account.rescue = { combos: {} });
  r.combos ||= {};
  const v = townVenues();
  const before = CALLS.find((c) => c.id === lastId)?.game;
  let pool = CALLS;
  if (MISSIONS.includes(mission)) pool = CALLS.filter((c) => c.game === mission);
  else {
    const seenGames = new Set(Object.keys(r.combos).map((k) => k.split('@')[0]));
    const unseen = MISSIONS.filter((m) => !seenGames.has(m) && m !== before);
    const game = unseen.length ? pick(unseen) : pick(MISSIONS.filter((m) => m !== before));
    pool = CALLS.filter((c) => c.game === game);
  }

  // 从小镇里点着某栋楼出警时，优先把那栋楼当现场
  if (house && HOUSES[house.t]) {
    const built = v.built.find((x) => x.gx === house.gx && x.gz === house.gz);
    if (built) {
      const fit = shuffle(pool).find((c) => candidates(c, v).some((x) => x.id === built.id));
      if (fit) return callAt(pickRescueCall(fit, lastId), built, fit);
    }
  }

  // 优先挑还没玩过的来电，再按地点去重
  const unseenCalls = pool.filter((c) => !(r.seen?.[c.id] > 0) && c.id !== lastId);
  const base = pick(unseenCalls.length ? unseenCalls : (pool.filter((c) => c.id !== lastId).length ? pool.filter((c) => c.id !== lastId) : pool));
  return pickRescueCall(base, lastId);
}

function callAt(call, venue, base) {
  const g = base.game;
  call.venue = venue;
  call.where = venue.name;
  call.comboKey = comboKey(g, venue);
  call.callVoice = VOICE[venue.cat] || 'resc_v_home';
  if (g === 'fire') {
    call.house = venue.house;
    call.roof = venue.roof;
    call.who = venue.who || base.who;
    call.text = `${venue.name}着火啦！`;
    const orig = CALLS.find((c) => c.id === `fire_${call.house}`);
    if (orig && orig.roof === call.roof) call.callVoice = `resc_call_${orig.id}`;
  } else if (['school-bus', 'garbage', 'sprinkler', 'crane-lift', 'amphibus', 'duo-tree'].includes(g)) {
    call.text = joinWhere(venue.name, ACTION[g](base));
  } else {
    const act = ACTION[g] ? ACTION[g](base) : base.text.replace(/[！。]$/, '');
    call.text = `${venue.name}，${act}！`;
  }
  return call;
}

/* ---------- 把小镇建设进度真正画进救援现场 ---------- */
// 远景跟着镜头走：不管追车开多远，地平线永远有孩子自己盖的小镇，地点标志物也跟着换
export function decorateVenue(scene, call) {
  if (!scene || !call?.venue) return;
  const venue = call.venue;
  const v = townVenues();
  const bg = new THREE.Group();
  bg.userData.venueBg = true;
  scene.add(bg);

  // 天空按地点换
  const skyKey = venue.sky || 'sunny';
  const skyMat = scene.children.find((m) => m.geometry?.type === 'CylinderGeometry')?.material;
  if (skyMat && ART_SKY[skyKey]) {
    const tex = new THREE.TextureLoader().load(ART_SKY[skyKey]);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.MirroredRepeatWrapping;
    tex.repeat.set(4, 1);
    skyMat.map?.dispose();
    skyMat.map = tex;
    skyMat.needsUpdate = true;
  }

  // 地平线上排开小镇里已经盖好的房子（按建设进度自动变多）
  const skyline = v.built.slice(0, 7);
  skyline.forEach((h, i) => {
    const home = fullHouse(h.house, h.roof);
    const spread = skyline.length === 1 ? 0 : (i / (skyline.length - 1) - 0.5) * 46;
    home.position.set(spread, 0, -27 - (i % 2) * 3);
    home.scale.setScalar(0.72);
    home.userData.skyline = true;
    bg.add(home);
  });
  // 还没盖房子时，给一两棵远远的树，不让地平线空着
  if (!skyline.length) {
    bg.add(tree('tree', 8, -14, -26), tree('poplar', 9, 12, -28));
  }

  // 事发地点标志物：放在镜头左侧偏后，一眼认得出「这次是在哪儿」
  const mark = venueMark(venue.cat);
  mark.position.set(-22, 0, -12);
  bg.add(mark);

  const follow = scene.userData.follow || (() => {});
  scene.userData.follow = (x, z) => {
    follow(x, z);
    bg.position.set(x, 0, z);
  };
  scene.userData.venue = venue;
}

function venueMark(cat) {
  const g = new THREE.Group();
  const add = (m) => { g.add(m); return m; };
  if (cat === 'bakery') {
    add(flat(8, 5, 0xf7e3bd, 0, 0.01, 0));
    const awning = model((b) => {
      b.box(7.4, 0.3, 3.2, 0xe4695f, 0, 3.2, 0.3, { r: 0.08, ink: 0.04 });
      for (let i = -3; i <= 3; i++) b.box(0.9, 0.32, 3.2, 0xfff6e0, i * 1.05, 3.2, 0.3, { r: 0.02, ink: 0 });
      b.box(0.22, 3.2, 0.22, 0x8d6240, -3.4, 1.6, 1.7);
      b.box(0.22, 3.2, 0.22, 0x8d6240, 3.4, 1.6, 1.7);
    });
    add(awning);
  } else if (cat === 'school') {
    add(flat(8, 5, 0xd9efdf, 0, 0.01, 0));
    const flag = model((b) => {
      b.cyl('y', 0.09, 5.6, 0x8d6240, 0, 2.8, 0, { ink: 0.03 });
      b.box(1.9, 1.1, 0.08, 0xe4695f, 1, 4.9, 0, { r: 0.04, ink: 0.03 });
      b.ball(0.22, 0xffd23c, 0, 5.65, 0, { ink: 0.02 });
    });
    add(flag);
  } else if (cat === 'pond') {
    add(flat(9, 6, 0x9ad5e8, 0, 0.01, 0));
    add(flat(8.2, 5.2, 0x6eb9df, 0, 0.02, 0));
    add(tree('willow', 7, 3, -1.6));
  } else if (cat === 'playground') {
    const s = slide();
    add(s);
    add(tree('tree', 7, 2.5, -1.5));
  } else if (cat === 'park') {
    const bench = model((b) => {
      b.box(3.2, 0.24, 1.1, 0xc69463, 0, 0.75, 0, { r: 0.05, ink: 0.04 });
      b.box(3.2, 0.9, 0.2, 0xc69463, 0, 1.25, -0.5, { r: 0.05, ink: 0.04 });
      [-1.2, 1.2].forEach((x) => b.box(0.2, 0.75, 0.9, 0x8d6240, x, 0.38, 0, { ink: 0.03 }));
    });
    add(bench);
    add(tree('tree', 8, 2.8, -1.6));
  } else if (cat === 'track') {
    add(flat(10, 6, 0xe8a97f, 0, 0.01, 0));
    [-1.6, 0, 1.6].forEach((z) => add(flat(9.6, 0.1, 0xffffff, 0, 0.02, z)));
    add(model((b) => { b.cyl('y', 0.07, 3.2, 0xffffff, -4.4, 1.6, 0, { ink: 0.02 }); b.box(1.2, 0.7, 0.06, 0xf9c74f, -3.8, 2.8, 0, { ink: 0.02 }); }));
  } else if (cat === 'construction') {
    add(flat(8, 5, 0xd9cdb4, 0, 0.01, 0));
    const fence = model((b) => {
      [-3.2, -1.1, 1.1, 3.2].forEach((x) => b.box(0.2, 1.5, 0.2, 0xf2a33c, x, 0.75, 0, { ink: 0.03 }));
      b.box(7.2, 0.35, 0.14, 0xf9c74f, 0, 1.1, 0, { ink: 0.03 });
      b.box(7.2, 0.35, 0.14, 0xf9c74f, 0, 0.55, 0, { ink: 0.03 });
    });
    add(fence);
  } else if (cat === 'bridge') {
    add(flat(9, 4.5, 0x9ad5e8, 0, 0.01, 0));
    add(model((b) => {
      b.box(8, 0.35, 4.5, 0xc69463, 0, 0.6, 0, { r: 0.06, ink: 0.04 });
      [-2, 2].forEach((z) => b.box(8, 0.5, 0.22, 0xfff6e0, 0, 1.05, z, { ink: 0.03 }));
    }));
  } else if (cat === 'road') {
    add(flat(10, 4, 0x9ea3a8, 0, 0.01, 0));
    add(flat(9.6, 0.15, 0xfff6e0, 0, 0.02, 0));
    add(model((b) => {
      b.cyl('y', 0.08, 3.4, 0x8d6240, 0, 1.7, 0, { ink: 0.03 });
      b.box(0.85, 2.1, 0.5, 0x3b3942, 0, 2.4, 0, { r: 0.08, ink: 0.04 });
      [0.5, 0, -0.5].forEach((y, i) => b.ball(0.19, [0xe4695f, 0xf9c74f, 0x6fbf73][i], 0, 2.4 + y, 0.28, { ink: 0.02, shade: 0 }));
    }));
  } else if (cat === 'meadow') {
    add(flat(9, 6, 0xcfe6b4, 0, 0.01, 0));
    add(model((b) => {
      b.box(3.2, 0.18, 1.9, 0xc69463, 0, 1.1, 0, { r: 0.05, ink: 0.04 });
      [-1.2, -0.4, 0.4, 1.2].forEach((x) => b.box(0.18, 1.1, 1.7, 0x8d6240, x, 0.55, 0, { ink: 0.03 }));
    }));
    add(tree('tree', 7, 3, -1.8));
  } else if (cat === 'civic') {
    add(flat(8, 5, 0xeadfc4, 0, 0.01, 0));
    add(storyCard('lamp', 6, { billboard: true }));
    g.children[g.children.length - 1].position.set(0, 0, 0);
  } else {
    add(flat(8, 5, 0xf7e3bd, 0, 0.01, 0));
    add(model((b) => {
      b.box(5, 3.4, 0.5, 0xf7e3bd, 0, 1.7, 0, { r: 0.1, ink: 0.04 });
      b.box(5.8, 0.6, 3, 0xe4695f, 0, 3.6, 0, { r: 0.1, ink: 0.04 });
    }));
  }
  return g;
}

export function recordCombo(call) {
  const r = account.rescue;
  if (!r || !call?.comboKey) return;
  r.combos ||= {};
  r.combos[call.comboKey] = (r.combos[call.comboKey] || 0) + 1;
  r.lastCombo = call.comboKey;
  persistAccount();
}
