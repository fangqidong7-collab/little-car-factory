// 天气大冒险配置：配件图鉴、3 关主线、11 种车的小本领，以及 3D 配件装车
import * as THREE from 'three';
import { makeBelt, Builder, PAL, CHROME, cyl, rbox, wheelGeo } from './kit.js';
import { snapshot } from './snap.js';

export const GEARS = {
  rain_tire: {
    id: 'rain_tire',
    name: '深水雨胎',
    metaphor: '穿上抓水鞋',
    desc: '肚子上的水沟会把水甩出去，水坑不再滑溜溜。',
    weather: '台风 · 暴雨',
    wrongHint: '今天不用换雨胎，先收好吧！',
    wrongLine: 'adv_wrong_rain_tire',
    demoText: '雨胎装好啦！水坑不怕滑！',
  },
  wing: {
    id: 'wing',
    name: '抗风尾翼',
    metaphor: '插上小翅膀',
    desc: '像给车车插了一对稳稳的小翅膀，大风吹来也不歪。',
    weather: '台风 · 龙卷风',
    wrongHint: '今天风不大，小翅膀先休息！',
    wrongLine: 'adv_wrong_wing',
    demoText: '小翅膀张开，大风吹不歪！',
  },
  fog_lamp: {
    id: 'fog_lamp',
    name: '强光雾灯',
    metaphor: '两只小太阳',
    desc: '车头亮起两只小太阳，能照穿黄沙和大雾。',
    weather: '暴雨 · 沙尘暴',
    wrongHint: '现在路很亮，雾灯先休息！',
    wrongLine: 'adv_wrong_fog_lamp',
    demoText: '雾灯亮起来，前面的路好清楚！',
  },
  canopy: {
    id: 'canopy',
    name: '防雹缓冲棚',
    metaphor: '撑起硬雨伞',
    desc: '车顶撑起橙色缓冲棚，冰雹落下来像爆米花一样弹开。',
    weather: '冰雹',
    wrongHint: '今天不下冰雹，硬雨伞先收好！',
    wrongLine: 'adv_wrong_canopy',
    demoText: '硬雨伞撑好，冰雹叮咚弹开啦！',
  },
  strap: {
    id: 'strap',
    name: '加固绑带',
    metaphor: '系紧安全带',
    desc: '用明黄色绑带把种子箱牢牢系紧，颠簸也不晃动。',
    weather: '冰雹',
    wrongHint: '种子箱很稳，绑带先休息！',
    wrongLine: 'adv_wrong_strap',
    demoText: '安全带系紧啦，种子箱纹丝不动！',
  },
  snorkel: {
    id: 'snorkel',
    name: '高鼻梁空滤',
    metaphor: '戴上高鼻子',
    desc: '装一个高高的新鼻子，沙子就钻不进发动机里啦。',
    weather: '沙尘暴',
    wrongHint: '今天没有沙子，高鼻子先休息！',
    wrongLine: 'adv_wrong_snorkel',
    demoText: '高鼻子戴好，沙子呛不到！',
  },
  ballast: {
    id: 'ballast',
    name: '配重压舱块',
    metaphor: '穿上重背心',
    desc: '车身两边挂上厚厚的压舱块，龙卷风也推不动。',
    weather: '龙卷风',
    wrongHint: '现在不用加重，重背心先休息！',
    wrongLine: 'adv_wrong_ballast',
    demoText: '重背心穿好，车车稳如泰山！',
  },
  chain: {
    id: 'chain',
    name: '防滑链',
    metaphor: '金属小项链',
    desc: '给轮胎戴上银色小项链，雪地冰面也能牢牢抓住。',
    weather: '冻雨 · 暴雪 · 林海',
    wrongHint: '今天没有冰雪，防滑链先休息！',
    wrongLine: 'adv_wrong_chain',
    demoText: '咔哒！防滑链扣好，冰雪不打滑！',
  },
  defrost: {
    id: 'defrost',
    name: '暖风除霜器',
    metaphor: '车窗吹风机',
    desc: '呼呼吹出暖风，把车窗上的冰花融化成小水珠。',
    weather: '冻雨 · 林海',
    wrongHint: '车窗没起霜，吹风机先休息！',
    wrongLine: 'adv_wrong_defrost',
    demoText: '暖风吹起来，车窗亮晶晶的！',
  },
  tarp: {
    id: 'tarp',
    name: '保温篷布',
    metaphor: '给种子盖棉被',
    desc: '给种子箱盖上厚厚的棉被，种子宝宝暖呼呼的。',
    weather: '暴雪 · 林海',
    wrongHint: '现在不冷，小棉被先收好！',
    wrongLine: 'adv_wrong_tarp',
    demoText: '种子宝宝盖好棉被，暖呼呼的！',
  },
  plow: {
    id: 'plow',
    name: '铲雪保险杠',
    metaphor: '大推雪铲',
    desc: '车头多了一个黄色大推雪铲，把雪堆推成棉花糖。',
    weather: '暴雪 · 帮手道具',
    storyOnly: true,
    wrongHint: '',
    wrongLine: '',
    demoText: '大推雪铲装好，一起推雪吧！',
  },
};

export const GEAR_ORDER = [
  'rain_tire', 'wing', 'fog_lamp', 'canopy', 'strap', 'snorkel',
  'ballast', 'chain', 'defrost', 'tarp', 'plow',
];

// 11 种车的小本领（按 VEHICLES[i].id 对应）
export const VEHICLE_SKILLS = {
  dump: { id: 'steady', label: '稳稳的', desc: '横风推得更少' },
  lowboy: { id: 'steady', label: '稳稳的', desc: '横风推得更少' },
  spmt: { id: 'steady', label: '稳稳的', desc: '横风推得更少' },
  crane: { id: 'steady', label: '稳稳的', desc: '横风推得更少' },
  dozer: { id: 'strong', label: '力气大', desc: '用自己的铲子，推雪 1 下就够' },
  loader: { id: 'strong', label: '力气大', desc: '用自己的铲子，推雪 1 下就够' },
  excavator: { id: 'strong', label: '力气大', desc: '用自己的铲子，推雪 1 下就够' },
  fire: { id: 'clean', label: '会清洁', desc: '清沙 1 下就够' },
  mixer: { id: 'clean', label: '会清洁', desc: '清沙 1 下就够' },
  amphibus: { id: 'water', label: '不怕水', desc: '过水坑还会轻轻加速' },
  car: { id: 'agile', label: '很灵活', desc: '换道更快' },
  police: { id: 'agile', label: '很灵活', desc: '换道更快' },
  ambulance: { id: 'agile', label: '很灵活', desc: '换道更快' },
  schoolbus: { id: 'steady', label: '稳稳的', desc: '横风推得更少' },
  icecream: { id: 'agile', label: '很灵活', desc: '换道更快' },
  garbage: { id: 'strong', label: '力气大', desc: '推雪 1 下就够' },
  sprinkler: { id: 'clean', label: '会清洁', desc: '清沙 1 下就够' },
  roller: { id: 'strong', label: '力气大', desc: '推雪 1 下就够' },
  tow: { id: 'strong', label: '力气大', desc: '推雪 1 下就够' },
  doublebus: { id: 'steady', label: '稳稳的', desc: '横风推得更少' },
};

export const LEVELS = [
  {
    id: 'typhoon',
    num: 1,
    city: 'gz',
    cityName: '广州',
    scene: '广州塔·珠江新城',
    place: '广州',
    title: '台风呼呼来送行',
    weather: '台风',
    weatherIcon: '🗼',
    weathers: [['typhoon', 5], ['rainstorm', 3], ['fog', 2]],
    badge: '风雨启程',
    task: {
      name: '接大家回家', desc: '台风来之前，接大家回家',
      who: '校车接小朋友、双层巴士接乘客、小轿车接家人',
      cars: ['schoolbus', 'doublebus', 'car'],
    },
    tip: '台风天不在大树、广告牌下躲雨，出门先看天气预报。',
    introLine: 'adv_l1_intro',
    tipLine: 'adv_l1_tip',
    rounds: [
      { prompt: '地上有水坑，穿什么鞋？', line: 'adv_l1_q1', correct: 'rain_tire', choices: ['rain_tire', 'chain', 'tarp'] },
      { prompt: '风好大，怎么站稳？', line: 'adv_l1_q2', correct: 'wing', choices: ['wing', 'chain', 'tarp'] },
    ],
    road: {
      goal: 2400, speed: 17.5, reaction: 2.4, stars: 36, wind: true,
      hazardTypes: ['puddle', 'log'],
      event: { at: 1150, type: 'hold', label: '稳住', prompt: '一阵大风来啦！快点“稳住”！', line: 'adv_l1_ev', taps: 3, doneLine: 'adv_l1_ev_ok' },
    },
    theme: {
      region: 'gz', skyArt: 'sunny',
      roadProfile: { highwayChance: 0.55, localEvents: ['trafficLight', 'accident', 'math', 'robot', 'hospital', 'sign', 'color'], highwayEvents: ['accident', 'math', 'hospital', 'sign'], scenery: ['overpass', 'gantry'] },
      sceneryType: 'south', sky: 0x8fd0f8, skyTop: '#4aa3e8', skyBot: '#d9f2ff', sunColor: '#fff6c2', fogNear: 80, fogFar: 210,
      ground: 0x76cc66, shoulder: 0xf4dfa6, road: 0x626b78, line: 0xf8fbff,
      hillA: 0x8ebad4, hillB: 0xa6cde3, leafA: 0x66c466, leafB: 0x86d973, pine: 0x4fb37c,
      curbA: 0xe6ecf2, curbB: 0xd5dfe8, archText: '广 州 站',
      landmarkSpec: { gap: 52, kinds: [['landmark', 26], ['arcade', 9.5], ['cow', 2.5]] },
    },
    particle: 'rain',
  },
  {
    id: 'gz_arcade',
    num: 2,
    city: 'gz',
    cityName: '广州',
    scene: '西关骑楼·早茶街',
    place: '广州',
    title: '骑楼街的早茶香',
    weather: '暴雨',
    weatherIcon: '🥟',
    weathers: [['rainstorm', 4], ['fog', 3], ['typhoon', 2]],
    badge: '骑楼探秘',
    task: {
      name: '送早茶点心', desc: '骑楼街的茶楼点心不够啦，把热腾腾的点心送去',
      who: '小轿车、双层巴士、校车，都能穿过骑楼街',
      cars: ['car', 'doublebus', 'schoolbus'],
    },
    tip: '下雨天骑楼能挡雨，路滑要慢慢走，不踩水坑、不追跑。',
    introLine: 'adv_gz2_intro',
    tipLine: 'adv_gz2_tip',
    road: {
      goal: 2300, speed: 16.6, reaction: 2.4, stars: 36,
      hazardTypes: ['puddle', 'sand'],
    },
    theme: {
      region: 'gz_arcade', skyArt: 'xiguan',
      roadProfile: { highwayChance: 0.15, localEvents: ['trafficLight', 'robot', 'accident', 'math', 'sign', 'color'], highwayEvents: ['accident', 'math', 'sign'], scenery: ['gantry'] },
      sceneryType: 'south', sky: 0xbfd6c6, skyTop: '#7fb1a0', skyBot: '#e7f2e2', sunColor: '#fff1c8', fogNear: 60, fogFar: 185,
      ground: 0xd6c38f, shoulder: 0xefdcb4, road: 0x6b635c, line: 0xfff6df,
      hillA: 0x9bb8a9, hillB: 0xb3cbbb, leafA: 0x6fb56f, leafB: 0x8fcf88, pine: 0x4f9c73,
      curbA: 0xefe2c8, curbB: 0xdccdae, archText: '西 关 街',
      landmarkSpec: { gap: 38, kinds: [['teahouse', 8.4], ['arcade', 9.4]] },
    },
    particle: 'rain',
  },
  {
    id: 'gz_baiyun',
    num: 3,
    city: 'gz',
    cityName: '广州',
    scene: '白云山·云顶索道',
    place: '广州',
    title: '云山索道穿雾行',
    weather: '大雾',
    weatherIcon: '⛰️',
    weathers: [['fog', 4], ['rainstorm', 3], ['typhoon', 2]],
    badge: '云山小向导',
    task: {
      name: '接登山客下山', desc: '白云山起大雾啦，把登山客安全接下山',
      who: '消防车、警车、救护车，都能上山接人',
      cars: ['fire', 'police', 'ambulance'],
    },
    tip: '山上起雾要跟紧路标、慢慢开；看不清就开雾灯，别独自钻进林子。',
    introLine: 'adv_gz3_intro',
    tipLine: 'adv_gz3_tip',
    road: {
      goal: 2500, speed: 17.2, reaction: 2.35, stars: 38,
      hazardTypes: ['puddle', 'log'],
    },
    theme: {
      region: 'gz_baiyun', skyArt: 'baiyun',
      roadProfile: { highwayChance: 0, localEvents: ['robot', 'accident', 'math', 'hospital', 'sign', 'color'], highwayEvents: [], scenery: ['tunnel'] },
      sceneryType: 'south', sky: 0xa7c9c0, skyTop: '#5f9c8c', skyBot: '#dff0e6', sunColor: '#fff7d2', fogNear: 44, fogFar: 150,
      ground: 0x7dbb7a, shoulder: 0xdfe3c4, road: 0x5f686f, line: 0xfff8e0,
      hillA: 0x7fae9b, hillB: 0x9cc4ae, leafA: 0x55a96c, leafB: 0x7bc488, pine: 0x3f8f6a,
      curbA: 0xe3ebe5, curbB: 0xd2ded6, archText: '白 云 山',
      landmarkSpec: { gap: 66, kinds: [['baiyun', 15], ['pine', 7], ['deer', 2.6]] },
    },
    particle: 'rain',
  },
  {
    id: 'rainstorm',
    num: 2,
    place: '南岭',
    title: '暴雨和团雾',
    weather: '暴雨团雾',
    weatherIcon: '🌧️',
    badge: '穿云破雾',
    task: {
      name: '送树苗', desc: '暴雨里把树苗送到山上',
      who: '自卸车、大件运输车、超多轮平板车，都能装货',
      cars: ['dump', 'lowboy', 'spmt'],
    },
    tip: '暴雨天路滑，雾天开雾灯、慢一点；看不清就跟着反光路标走。',
    introLine: 'adv_rain_intro',
    tipLine: 'adv_rain_tip',
    rounds: [
      { prompt: '大雾白茫茫，开什么照路？', line: 'adv_rain_q1', correct: 'fog_lamp', choices: ['fog_lamp', 'canopy', 'ballast'] },
      { prompt: '山路水坑多，穿什么鞋？', line: 'adv_rain_q2', correct: 'rain_tire', choices: ['rain_tire', 'canopy', 'ballast'] },
    ],
    road: {
      goal: 2450, speed: 17.8, reaction: 2.3, stars: 36,
      hazardTypes: ['puddle', 'log'],
      event: { at: 1180, type: 'slow', label: '慢行', prompt: '前面是盘山发卡弯！点“慢行”慢慢转！', line: 'adv_rain_ev', taps: 2, doneLine: 'adv_rain_ev_ok' },
    },
    theme: {
      region: 'nanling', skyArt: 'hills',
      roadProfile: { highwayChance: 0.5, localEvents: ['robot', 'accident', 'math', 'hospital', 'sign', 'color'], highwayEvents: ['accident', 'math', 'hospital', 'sign'], scenery: ['tunnel', 'gantry'] },
      sceneryType: 'south', sky: 0xb7d8eb, skyTop: '#6cb2db', skyBot: '#e8f5fc', sunColor: '#fff9d6', fogNear: 42, fogFar: 135,
      ground: 0x75c77e, shoulder: 0xe3e8d3, road: 0x5e6975, line: 0xfff6cf,
      hillA: 0x8ab8bf, hillB: 0xa3cbd1, leafA: 0x58bd76, leafB: 0x77d18c, pine: 0x46a67c,
      curbA: 0xe8eff5, curbB: 0xd6e1eb, archText: '南 岭 站',
    },
    particle: 'rain',
  },
  {
    id: 'hail',
    num: 3,
    place: '长江边',
    title: '冰雹咚咚敲车窗',
    weather: '冰雹',
    weatherIcon: '🧊',
    badge: '铁头护盾',
    task: {
      name: '江边救援', desc: '冰雹砸下来，去江边救人',
      who: '救护车送伤员、消防车救被困的人、警车指挥交通、水陆两栖巴士过江接人',
      cars: ['ambulance', 'fire', 'police', 'amphibus'],
    },
    tip: '冰雹天躲进坚固的室内或车库；不要站在大树和广告牌下面。',
    introLine: 'adv_hail_intro',
    tipLine: 'adv_hail_tip',
    rounds: [
      { prompt: '天上掉冰雹，车顶撑什么？', line: 'adv_hail_q1', correct: 'canopy', choices: ['canopy', 'chain', 'snorkel'] },
      { prompt: '种子箱在晃，用什么系紧？', line: 'adv_hail_q2', correct: 'strap', choices: ['strap', 'chain', 'snorkel'] },
    ],
    road: {
      goal: 2500, speed: 18.2, reaction: 2.2, stars: 38,
      hazardTypes: ['hail', 'puddle'],
      event: { at: 1200, type: 'tighten', label: '加固', prompt: '冰雹敲得种子箱晃啦！快点“加固”！', line: 'adv_hail_ev', taps: 3, doneLine: 'adv_hail_ev_ok' },
    },
    theme: {
      region: 'yangtze', skyArt: 'hills',
      roadProfile: { highwayChance: 0.55, localEvents: ['trafficLight', 'robot', 'accident', 'math', 'hospital', 'sign', 'color'], highwayEvents: ['accident', 'math', 'hospital', 'sign'], scenery: ['overpass', 'gantry'] },
      sceneryType: 'south', sky: 0xa3c7e6, skyTop: '#619bd1', skyBot: '#e0f0fc', sunColor: '#fff7d1', fogNear: 68, fogFar: 185,
      ground: 0x7ec97a, shoulder: 0xe8e4cf, road: 0x626c7a, line: 0xf8fbff,
      hillA: 0x89a9cc, hillB: 0xa2bddb, leafA: 0x63bf72, leafB: 0x82d487, pine: 0x4da67b,
      curbA: 0xe8eef5, curbB: 0xd6e0eb, archText: '长 江 站',
    },
    particle: 'hail',
  },
  {
    id: 'sandstorm',
    num: 4,
    place: '华北平原',
    title: '沙尘暴里的红灯笼',
    weather: '沙尘暴',
    weatherIcon: '🌪️',
    badge: '黄沙小卫士',
    task: {
      name: '弄干净马路', desc: '沙尘暴过后，把马路弄干净',
      who: '洒水车压灰尘冲路面、铲车铲沙堆、垃圾车收走刮落的垃圾',
      cars: ['sprinkler', 'loader', 'garbage'],
    },
    tip: '沙尘天关好车窗、开雾灯慢行，回家记得洗脸漱口。',
    introLine: 'adv_l2_intro',
    tipLine: 'adv_l2_tip',
    rounds: [
      { prompt: '沙子钻鼻子，怎么办？', line: 'adv_l2_q1', correct: 'snorkel', choices: ['snorkel', 'chain', 'tarp'] },
      { prompt: '前面看不清，开什么？', line: 'adv_l2_q2', correct: 'fog_lamp', choices: ['fog_lamp', 'rain_tire', 'tarp'] },
    ],
    road: {
      goal: 2600, speed: 18.5, reaction: 2.2, stars: 38, lanterns: true,
      hazardTypes: ['sand'],
      event: { at: 1250, type: 'blow', label: '吹一吹', prompt: '鼻子堵住啦！快点“吹一吹”！', line: 'adv_l2_ev', taps: 3, doneLine: 'adv_l2_ev_ok' },
    },
    theme: {
      region: 'huabei', skyArt: 'sand',
      roadProfile: { highwayChance: 0.6, localEvents: ['robot', 'accident', 'math', 'trafficLight', 'hospital', 'sign', 'color'], highwayEvents: ['accident', 'math', 'hospital', 'sign'], scenery: ['gantry', 'overpass'] },
      sceneryType: 'north', sky: 0xf5d493, skyTop: '#e6ae5c', skyBot: '#fff0c9', sunColor: '#fff7c4', fogNear: 52, fogFar: 155,
      ground: 0xe8c97b, shoulder: 0xf5e0a8, road: 0x7c7468, line: 0xfff7df,
      hillA: 0xdcb472, hillB: 0xe8c487, leafA: 0xbac25b, leafB: 0xcfd470, pine: 0x8ead63,
      curbA: 0xf5ead5, curbB: 0xe6d6b8, archText: '华 北 站',
    },
    particle: 'sand',
  },
  {
    id: 'tornado',
    num: 5,
    place: '黄淮平原',
    title: '龙卷风转转',
    weather: '龙卷风',
    weatherIcon: '🌀',
    badge: '定风小陀螺',
    task: {
      name: '修路修房子', desc: '龙卷风停了，修路修房子',
      who: '挖掘机清理碎石、自卸车运砖、搅拌车送水泥、起重机吊房梁、压路机压路面',
      cars: ['excavator', 'dump', 'mixer', 'crane', 'roller'],
    },
    tip: '龙卷风来时要进坚固的建筑里，远离窗户和大树，不躲在桥下。',
    introLine: 'adv_tornado_intro',
    tipLine: 'adv_tornado_tip',
    rounds: [
      { prompt: '龙卷风力气大，怎么让车身变重？', line: 'adv_tornado_q1', correct: 'ballast', choices: ['ballast', 'rain_tire', 'canopy'] },
      { prompt: '还要装什么帮车车稳住？', line: 'adv_tornado_q2', correct: 'wing', choices: ['wing', 'rain_tire', 'canopy'] },
    ],
    road: {
      goal: 2650, speed: 18.8, reaction: 2.1, stars: 40, wind: true,
      hazardTypes: ['hay', 'log'],
      event: { at: 1280, type: 'hold', label: '稳住', prompt: '转转在远处跳舞！停在安全港湾点“稳住”！', line: 'adv_tornado_ev', taps: 3, doneLine: 'adv_tornado_ev_ok' },
    },
    theme: {
      region: 'huanghuai', skyArt: 'sand',
      roadProfile: { highwayChance: 0.55, localEvents: ['robot', 'accident', 'math', 'hospital', 'sign', 'color'], highwayEvents: ['accident', 'math', 'hospital', 'sign'], scenery: ['gantry', 'overpass'] },
      sceneryType: 'north', sky: 0xc9bce3, skyTop: '#8f82c4', skyBot: '#f0ebfc', sunColor: '#fff6cc', fogNear: 64, fogFar: 175,
      ground: 0xe3cf86, shoulder: 0xf5e4b0, road: 0x6f6c7a, line: 0xfff9e6,
      hillA: 0xb2a5cc, hillB: 0xc6badb, leafA: 0xc2b859, leafB: 0xd6cb72, pine: 0x8aa36b,
      curbA: 0xf0ebf5, curbB: 0xdfd8eb, archText: '黄 淮 站',
    },
    particle: 'sand',
  },
  {
    id: 'freezing_rain',
    num: 6,
    place: '山海关',
    title: '冻雨玻璃路',
    weather: '冻雨',
    weatherIcon: '❄️',
    badge: '冰上小勇士',
    task: {
      name: '救抛锚小车', desc: '冻雨天，救抛锚的小车',
      who: '清障车拖车、警车提醒后车慢行、救护车看看有没有人受伤',
      cars: ['tow', 'police', 'ambulance'],
    },
    tip: '结冰路面不急刹车、不猛打方向；慢一点，最安全。',
    introLine: 'adv_ice_intro',
    tipLine: 'adv_ice_tip',
    rounds: [
      { prompt: '路面结冰像玻璃，轮胎戴什么？', line: 'adv_ice_q1', correct: 'chain', choices: ['chain', 'rain_tire', 'snorkel'] },
      { prompt: '车窗结冰花啦，开什么吹化它？', line: 'adv_ice_q2', correct: 'defrost', choices: ['defrost', 'rain_tire', 'snorkel'] },
    ],
    road: {
      goal: 2700, speed: 19.0, reaction: 2.1, stars: 40, lanterns: true,
      hazardTypes: ['ice', 'snowball'],
      event: { at: 1300, type: 'warm', label: '暖风', prompt: '车窗起冰花啦！快点“暖风”吹一吹！', line: 'adv_ice_ev', taps: 2, doneLine: 'adv_ice_ev_ok' },
    },
    theme: {
      region: 'shanhaiguan', skyArt: 'snow',
      roadProfile: { highwayChance: 0.45, localEvents: ['robot', 'accident', 'math', 'trafficLight', 'hospital', 'sign', 'color'], highwayEvents: ['accident', 'math', 'hospital', 'sign'], scenery: ['tunnel', 'overpass'] },
      sceneryType: 'snow', sky: 0xc7e6fa, skyTop: '#7cc2ed', skyBot: '#eef8ff', sunColor: '#fffbe0', fogNear: 68, fogFar: 185,
      ground: 0xe6f3fc, shoulder: 0xd0e7f7, road: 0x7d9eb8, line: 0xffffff,
      hillA: 0xa9cde6, hillB: 0xc0ddf0, leafA: 0xe8f6ff, leafB: 0xd9efff, pine: 0x5bb098,
      curbA: 0xf2f8fc, curbB: 0xdeebf5, archText: '山 海 关',
    },
    particle: 'rain',
  },
  {
    id: 'blizzard',
    num: 7,
    place: '东北平原',
    title: '暴雪棉花糖被子',
    weather: '暴雪',
    weatherIcon: '❄️',
    badge: '雪地大力士',
    task: {
      name: '清雪开路', desc: '暴雪把路埋了，清雪开路',
      who: '推土机推雪、铲车铲雪、自卸车把雪运走',
      cars: ['dozer', 'loader', 'dump'],
    },
    tip: '大雪天穿暖和、慢慢走，不在雪堆里玩躲猫猫哦。',
    introLine: 'adv_l3_intro',
    tipLine: 'adv_l3_tip',
    rounds: [
      { prompt: '雪地滑，轮胎戴什么？', line: 'adv_l3_q1', correct: 'chain', choices: ['chain', 'rain_tire', 'snorkel'] },
      { prompt: '种子怕冷，盖什么？', line: 'adv_l3_q2', correct: 'tarp', choices: ['tarp', 'rain_tire', 'wing'] },
    ],
    road: {
      goal: 2800, speed: 19.5, reaction: 2.0, stars: 40, lanterns: true,
      hazardTypes: ['snowball', 'snowpile'],
      event: { at: 1350, type: 'plow', label: '推雪', prompt: '大雪堆挡路啦！快点“推雪”！', line: 'adv_l3_ev', taps: 3, doneLine: 'adv_l3_ev_ok' },
    },
    theme: {
      region: 'dongbei', skyArt: 'snow',
      roadProfile: { highwayChance: 0.4, localEvents: ['robot', 'accident', 'math', 'hospital', 'sign', 'color'], highwayEvents: ['accident', 'math', 'hospital', 'sign'], scenery: ['gantry', 'tunnel'] },
      sceneryType: 'snow', sky: 0xd6ebfa, skyTop: '#8ec8f0', skyBot: '#f5fbff', sunColor: '#fffbe0', fogNear: 72, fogFar: 195,
      ground: 0xf0f7fc, shoulder: 0xddebf5, road: 0x8e9eb0, line: 0xffffff,
      hillA: 0xbcd4e8, hillB: 0xcfe1f0, leafA: 0xf2f9ff, leafB: 0xe3f1fc, pine: 0x5cb38c,
      curbA: 0xf5f9fc, curbB: 0xe2ecf5, archText: '东 北 站',
    },
    particle: 'snow',
  },
  {
    id: 'forest',
    num: 8,
    place: '大兴安岭',
    title: '林海终点的灯',
    weather: '林海雪原',
    weatherIcon: '🌲',
    badge: '大兴安岭小勇士',
    task: {
      name: '送春天种子', desc: '把春天种子送进林海',
      who: '所有车都能去，每辆带一小袋春天种子',
      cars: null, // 这一关不限制车辆，想开哪辆开哪辆
    },
    tip: '林区遇到小动物要减速让行；冬天去北方要把自己穿得暖暖的。',
    introLine: 'adv_forest_intro',
    tipLine: 'adv_forest_tip',
    rounds: [
      { prompt: '毕业考第一件：雪路轮胎戴什么？', line: 'adv_forest_q1', correct: 'chain', choices: ['chain', 'canopy', 'snorkel'] },
      { prompt: '毕业考第二件：种子怕冷盖什么？', line: 'adv_forest_q2', correct: 'tarp', choices: ['tarp', 'canopy', 'snorkel'] },
      { prompt: '毕业考第三件：车窗起霜开什么？', line: 'adv_forest_q3', correct: 'defrost', choices: ['defrost', 'canopy', 'snorkel'] },
    ],
    road: {
      goal: 2900, speed: 19.5, reaction: 2.0, stars: 42, lanterns: true,
      hazardTypes: ['snowpile', 'ice'],
      event: { at: 1400, type: 'slow', label: '慢行让行', prompt: '小狍子过马路啦！点“慢行让行”等它过去！', line: 'adv_forest_ev', taps: 2, doneLine: 'adv_forest_ev_ok' },
    },
    theme: {
      region: 'forest', skyArt: 'snow',
      roadProfile: { highwayChance: 0, localEvents: ['robot', 'accident', 'math', 'trafficLight', 'hospital', 'sign', 'color'], highwayEvents: [], scenery: ['tunnel', 'overpass'] },
      sceneryType: 'snow', sky: 0x94bae0, skyTop: '#5386c4', skyBot: '#ffe7c4', sunColor: '#ffe89e', fogNear: 70, fogFar: 195,
      ground: 0xebf3fa, shoulder: 0xdae8f5, road: 0x7c8ca1, line: 0xfff0bd,
      hillA: 0x8da9c9, hillB: 0xa4bdd9, leafA: 0xedf5fc, leafB: 0xdcebf7, pine: 0x4b997d,
      curbA: 0xf7f2e6, curbB: 0xe6decb, archText: '大 兴 安 岭',
    },
    particle: 'snow',
  },
];

/* ---------- 配件装车：先探测车身真实表面，再把支架接上去 ---------- */
// 坐标都在车辆自己的坐标系里；高度和前后表面由射线探测，不用手填
// seed 种子箱 [x, z, 缩放]；wing 尾翼 [x, 中心z, 半宽, 离车顶高度]；snorkel 进气管 [x, 下端y, 上端y]；lamp 雾灯 [x, 中心z, 左右间距]；plow 保险杠高度
const nose = (X0) => ({ wing: [X0 - 1.1, 0, 0.85, 0.5], snorkel: [X0 - 1.32, 1.9, 3.75], lamp: [X0 + 1.98, 0, 0.62], plow: 0.82 });
const MOUNTS = {
  dump: { ...nose(1.3), seed: [-2.6, 0, 1] },
  lowboy: { ...nose(5.2), seed: [1.6, 0, 1.1] },
  mixer: { ...nose(1.3), seed: [0.3, 0, 0.75], wing: [0.2, 0, 0.9, 0.85] },
  spmt: { seed: [3.65, 0.95, 0.9], wing: [4.9, 0, 0.8, 0.5], snorkel: [4.6, 2.0, 3.75], lamp: [5.8, 0, 0.55], plow: 1.42 },
  excavator: { seed: [-1.05, 0.25, 0.9], wing: [0.5, 0.62, 0.72, 0.5], snorkel: [-0.28, 2.0, 3.8], lamp: [0.98, 0.62, 0.45], plow: 0.8 },
  crane: { seed: [0.5, 0.75, 1], wing: [3.35, 0, 1.0, 0.5], snorkel: [3.08, 1.8, 3.6], lamp: [4.45, 0, 1.08], plow: 0.92 },
  loader: { seed: [-2.2, 0, 1], wing: [-0.62, 0, 0.85, 0.5], snorkel: [-0.86, 2.0, 4.1], lamp: [0.62, 0, 0.93], plow: 1.0 },
  dozer: { seed: [-1.36, 0, 0.72], wing: [-1.3, 0, 0.9, 0.85], snorkel: [-1.5, 2.0, 4.1], lamp: [-0.12, 0, 0.93], plow: 0.8 },
  fire: { seed: [-0.4, 0.98, 0.72], wing: [1.75, 0, 1.05, 0.85], snorkel: [1.36, 1.8, 3.65], lamp: [2.95, 0, 0.6], plow: 0.84 },
  amphibus: { seed: [-0.4, 0, 1], wing: [-2.4, 0, 0.9, 0.5], snorkel: [2.38, 2.0, 3.75], lamp: [3.4, 0, 0.6], plow: 1.02 },
  car: { seed: [-0.4, 0, 0.65], wing: [-2.02, 0, 0.8, 0.5], snorkel: [0.42, 1.15, 2.7], lamp: [1.95, 0, 0.42], plow: 0.6 },
  police: { seed: [-1.5, 0, 0.7], wing: [-1.6, 0, 0.8, 0.5], snorkel: [0.9, 1.6, 3.0], lamp: [2.2, 0, 0.5], plow: 0.66 },
  ambulance: { seed: [-0.8, 0, 0.8], wing: [-2.4, 0, 0.9, 0.5], snorkel: [1.6, 1.6, 3.2], lamp: [2.75, 0, 0.5], plow: 0.68 },
  schoolbus: { seed: [-1.2, 0, 0.85], wing: [-3.0, 0, 0.95, 0.5], snorkel: [2.0, 1.9, 3.8], lamp: [3.6, 0, 0.5], plow: 0.78 },
  icecream: { seed: [0.9, 0, 0.7], wing: [-2.0, 0, 0.85, 0.5], snorkel: [2.0, 1.8, 3.4], lamp: [2.7, 0, 0.5], plow: 0.66 },
  garbage: { seed: [-0.4, 0, 0.85], wing: [-2.0, 0, 0.95, 0.5], snorkel: [1.45, 1.8, 3.65], lamp: [3.05, 0, 0.6], plow: 0.84 },
  sprinkler: { seed: [-0.3, 0, 0.6], wing: [-2.6, 0, 0.9, 0.5], snorkel: [1.45, 1.8, 3.65], lamp: [3.05, 0, 0.6], plow: 0.84 },
  roller: { seed: [-2.1, 0, 0.7], wing: [-0.8, 0, 0.85, 0.5], snorkel: [-1.05, 2.0, 3.9], lamp: [0.25, 0, 0.93], plow: 1.12 },
  tow: { ...nose(1.3), seed: [-0.75, 0.9, 0.55] },
  doublebus: { seed: [-0.8, 0, 0.85], wing: [-2.6, 0, 0.95, 0.5], snorkel: [3.0, 2.4, 4.7], lamp: [3.2, 0, 0.6], plow: 0.74 },
};

const build = (id, fn) => {
  const g = new THREE.Group();
  const b = new Builder(`gear_${id}`, g);
  fn(b);
  b.finish();
  return g;
};

const seedBox = (x, y, z, k) => build('seedbox', (b) => {
  b.box(0.95 * k, 0.62 * k, 0.85 * k, 0x8bc34a, x, y + 0.25 * k, z, { r: 0.08 * k, ink: 0.03 });
  b.box(1.02 * k, 0.14 * k, 0.92 * k, PAL.yellow, x, y + 0.58 * k, z, { r: 0.04, ink: 0.02 });
  b.ball(0.13 * k, PAL.green, x, y + 0.7 * k, z, { ink: 0.02 });
});

const strap = (x, y, z, k) => build('strap', (b) => {
  // 明黄色十字加固绑带 + 金属卡扣，贴在种子箱外沿
  b.box(1.04 * k, 0.7 * k, 0.14 * k, PAL.yellow, x, y + 0.34 * k, z, { r: 0.03 * k, ink: 0.02 });
  b.box(0.14 * k, 0.7 * k, 0.94 * k, PAL.yellow, x, y + 0.34 * k, z, { r: 0.03 * k, ink: 0.02 });
  b.box(0.24 * k, 0.18 * k, 0.24 * k, CHROME, x, y + 0.7 * k, z, { r: 0.03 * k, ink: 0.018 });
});

const canopy = (x, zc, half, y, feet) => build('canopy', (b) => {
  // 橙色防雹缓冲棚，四根立柱落到车顶表面
  b.box(1.55, 0.14, half * 2.15, PAL.orange, x, y, zc, { r: 0.06, ink: 0.03 });
  b.box(1.38, 0.08, half * 1.9, PAL.yellow, x, y + 0.08, zc, { r: 0.04, ink: 0.02 });
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz, i) => {
    const z = zc + sz * half * 0.78;
    const h = y - feet[i] + 0.08;
    b.box(0.1, h, 0.1, PAL.dark, x + sx * 0.56, feet[i] - 0.04 + h / 2, z, { r: 0.02, ink: 0.018 });
  }));
});

const ballast = (x, y, z) => build('ballast', (b) => {
  // 车身两侧挂上深蓝配重压舱块
  [-1, 1].forEach((s) => {
    b.box(1.05, 0.52, 0.32, PAL.blue, x, y, s * (z + 0.14), { r: 0.06, ink: 0.028 });
    b.box(0.75, 0.12, 0.36, CHROME, x, y + 0.1, s * (z + 0.14), { r: 0.03, ink: 0.016 });
  });
});

const defrost = (x, y, zc) => build('defrost', (b) => {
  // 车头引擎盖/前窗下的暖风除霜器
  b.box(0.32, 0.28, 0.92, PAL.orange, x, y + 0.14, zc, { r: 0.06, ink: 0.024 });
  b.box(0.36, 0.14, 0.74, 0xffe45e, x + 0.02, y + 0.16, zc, { r: 0.03, ink: 0.016, shade: 0 });
});

const tarp = (x, y, z, k) => build('tarp', (b) => {
  b.box(1.14 * k, 0.72 * k, 1.04 * k, PAL.red, x, y + 0.36 * k, z, { r: 0.14 * k, ink: 0.03 });
  b.box(1.17 * k, 0.72 * k, 0.26 * k, PAL.blue, x, y + 0.37 * k, z, { r: 0.1 * k, ink: 0.015 });
  b.box(1.2 * k, 0.12 * k, 1.1 * k, PAL.white, x, y + 0.05 * k, z, { r: 0.05 * k, ink: 0.018 });
});

// feet：左右支架落点的高度，支架一直接到车身里
const wing = (x, zc, half, y, feet) => build('wing', (b) => {
  b.box(0.56, 0.1, half * 2, PAL.orange, x, y, zc, { r: 0.04, ink: 0.028, rot: [0, 0, 0.12] });
  [-1, 1].forEach((s, i) => {
    const z = zc + s * half * 0.72;
    const h = y - feet[i] + 0.1;
    b.box(0.2, h, 0.09, PAL.dark, x, feet[i] - 0.06 + h / 2, z, { r: 0.03, ink: 0.02 });
    b.box(0.34, 0.08, 0.22, PAL.steel, x, feet[i] + 0.02, z, { r: 0.03, ink: 0.018 });
    b.box(0.68, 0.36, 0.09, PAL.yellow, x, y + 0.04, zc + s * half, { r: 0.04, ink: 0.025 });
  });
});

// clips：每个固定夹 [高度, 车身侧面 z]
const snorkel = (x, y0, y1, z, clips) => build('snorkel', (b) => {
  b.cyl('y', 0.09, y1 - y0, PAL.dark, x, (y0 + y1) / 2, z, { ink: 0.022 });
  b.ball(0.12, PAL.dark, x, y0, z, { ink: 0.022 });
  clips.forEach(([y, zs]) => b.box(0.24, 0.1, z - zs + 0.18, PAL.steel, x, y, (z + zs) / 2, { r: 0.03, ink: 0.018 }));
  b.box(0.36, 0.24, 0.28, PAL.orange, x + 0.06, y1 + 0.06, z, { r: 0.08, ink: 0.026 });
  b.box(0.06, 0.15, 0.2, PAL.yellow, x + 0.25, y1 + 0.06, z, { r: 0.02, ink: 0.014 });
});

const fogLamps = (spots, beams) => {
  const g = build('fog_lamp', (b) => spots.forEach(([x, y, z]) => {
    b.box(0.14, 0.14, 0.14, PAL.steel, x, y + 0.03, z, { r: 0.03, ink: 0.018 });
    b.cyl('x', 0.18, 0.2, PAL.dark, x, y + 0.24, z, { ink: 0.024 });
    b.cyl('x', 0.15, 0.06, 0xffe45e, x + 0.12, y + 0.24, z, { ink: 0.016, shade: 0 });
  }));
  if (beams) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe67a, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
    for (const [x, y, z] of spots) {
      const len = 9;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5, len, 18, 1, true).translate(0, -len / 2, 0).rotateZ(Math.PI / 2), mat);
      cone.position.set(x + 0.14, y + 0.24, z);
      cone.rotation.z = -Math.min(0.32, y * 0.08);
      cone.renderOrder = 4;
      g.add(cone);
    }
  }
  return g;
};

// contacts：两根推杆顶住保险杠的 x
const plow = (y, contacts, half) => build('plow', (b) => {
  const x = Math.max(...contacts) + 0.55;
  const h = Math.max(0.95, y + 0.25);
  [-1, 1].forEach((s, i) => {
    b.add(rbox(0.14, h, half * 1.06, 0.06), PAL.yellow, { at: [x - 0.12, h / 2 + 0.05, s * half * 0.5], rot: [0, -s * 0.24, 0], ink: 0.03 });
    b.box(x - contacts[i] + 0.1, 0.14, 0.14, PAL.dark, (x + contacts[i]) / 2 - 0.08, y, s * 0.55, { r: 0.03, ink: 0.02 });
  });
});

// 雨胎花纹 / 防滑链：以轮心为原点，挂在轮子上一起转
const treadCache = new Map();
function tread(id, R, w) {
  const key = `${id}|${R}|${w}`;
  if (!treadCache.has(key)) {
    treadCache.set(key, build(id, (b) => {
      if (id === 'rain_tire') {
        [-0.33, 0, 0.33].forEach((z) => b.add(cyl('z', R * 1.025, R * 1.025, w * 0.23, 36), PAL.blue, { at: [0, 0, z * w], ink: 0.012, shade: 0 }));
        [-1, 1].forEach((s) => b.add(new THREE.TorusGeometry(R * 0.93, R * 0.05, 8, 36), 0x87d4ff, { at: [0, 0, s * w * 0.47], ink: 0.01, shade: 0 }));
      } else {
        [-1, 1].forEach((s) => b.add(new THREE.TorusGeometry(R * 0.94, R * 0.045, 8, 32), CHROME, { at: [0, 0, s * w * 0.5], ink: 0.014 }));
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          b.add(rbox(R * 0.09, R * 0.09, w * 1.02, 0.02), CHROME, { at: [Math.cos(a) * R * 1.01, Math.sin(a) * R * 1.01, 0], rot: [0, i % 2 ? 0.3 : -0.3, a], ink: 0.012 });
        }
      }
    }));
  }
  return treadCache.get(key).clone();
}

// 履带车：一圈横条贴着履带外沿
function trackTread(id, box) {
  const R = (box.max.y - box.min.y) / 2;
  const w = box.max.z - box.min.z;
  const rain = id === 'rain_tire';
  const { g } = makeBelt((b) => b.add(rbox(rain ? 0.2 : 0.09, 0.09, w + 0.05, 0.02), rain ? PAL.blue : CHROME, { ink: 0.014, shade: 0 }), 18, box.min.x + R, box.max.x - R, R);
  g.position.set(0, box.min.y, (box.min.z + box.max.z) / 2);
  return g;
}

export function clearGear(rig) {
  for (const g of rig._advGear || []) g.removeFromParent();
  rig._advGear = null;
}

export function mountGear(rig, carId, ids) {
  clearGear(rig);
  const put = [];
  const add = (parent, g) => { g.traverse((o) => { o.raycast = () => {}; }); parent.add(g); put.push(g); };
  const M = MOUNTS[carId];

  // 探测时先摆正，测完放回原来的姿态
  const root = rig.root;
  const keep = [root.position.clone(), root.rotation.clone(), root.scale.clone()];
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.setScalar(1);
  root.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const probe = (from, dir, axis, fallback) => {
    ray.set(new THREE.Vector3(...from), new THREE.Vector3(...dir));
    const hit = ray.intersectObject(root, true).find((h) => !h.object.material.transparent);
    if (!hit) console.warn(`配件没有找到安装面: ${carId}`);
    return hit ? hit.point[axis] : fallback;
  };
  const top = (x, z) => probe([x, 20, z], [0, -1, 0], 'y', 1);
  const side = (x, y) => probe([x, y, 20], [0, 0, -1], 'z', 1);
  const front = (y, z) => probe([40, y, z], [-1, 0, 0], 'x', 2);

  const [sx, sz, sk] = M.seed;
  const sy = top(sx, sz);
  if (ids.includes('tarp')) add(root, tarp(sx, sy, sz, sk));
  else add(root, seedBox(sx, sy, sz, sk));

  if (ids.includes('strap')) add(root, strap(sx, sy, sz, sk));
  if (ids.includes('canopy')) {
    const [x, zc, half, h] = M.wing;
    const feet = [-1, 1].map((s) => top(x + 0.25, zc + s * half * 0.78));
    add(root, canopy(x + 0.25, zc, half, Math.max(...feet) + h + 0.25, feet));
  }
  if (ids.includes('ballast')) {
    const [x, y0] = M.snorkel;
    const zs = side(x, Math.max(0.85, y0 - 0.8));
    add(root, ballast(x, Math.max(0.85, y0 - 0.8), zs));
  }
  if (ids.includes('defrost')) {
    const [x, zc] = M.lamp;
    const y = top(x - 0.25, zc);
    add(root, defrost(x - 0.25, y, zc));
  }
  if (ids.includes('wing')) {
    const [x, zc, half, h] = M.wing;
    const feet = [-1, 1].map((s) => top(x, zc + s * half * 0.72));
    add(root, wing(x, zc, half, Math.max(...feet) + h, feet));
  }
  if (ids.includes('snorkel')) {
    const [x, y0, y1] = M.snorkel;
    const clips = [0.12, 0.62].map((k) => { const y = y0 + (y1 - y0) * k; return [y, side(x, y)]; });
    add(root, snorkel(x, y0, y1, Math.max(...clips.map((c) => c[1])) + 0.1, clips));
  }
  if (ids.includes('fog_lamp')) {
    const [x, zc, gap] = M.lamp;
    add(root, fogLamps([-1, 1].map((s) => [x, top(x, zc + s * gap), zc + s * gap]), true));
  }
  if (ids.includes('plow')) {
    add(root, plow(M.plow, [-1, 1].map((s) => front(M.plow, s * 0.55)), carId === 'car' ? 1.25 : 1.6));
  }
  for (const id of ['rain_tire', 'chain']) {
    if (!ids.includes(id)) continue;
    // 并排双胎只装外侧那只
    const outer = rig.wheels.filter((w) => !rig.wheels.some((o) => o !== w && o.x === w.x && o.side === w.side && o.z > w.z));
    for (const w of outer) add(w.spin, tread(id, w.R, w.w));
    for (const n of rig.nodes.filter((q) => q.userData.id === 'tracks')) {
      const g = trackTread(id, new THREE.Box3().setFromObject(n));
      add(root, g);
    }
  }
  rig._advGear = put;
  root.position.copy(keep[0]);
  root.rotation.copy(keep[1]);
  root.scale.copy(keep[2]);
}

const ICONS = {
  rain_tire: () => { const g = wheelIcon(); g.add(tread('rain_tire', 0.7, 0.55)); return g; },
  chain: () => { const g = wheelIcon(); g.add(tread('chain', 0.7, 0.55)); return g; },
  wing: () => wing(0, 0, 0.9, 0.55, [0, 0]),
  snorkel: () => snorkel(0, 0, 1.3, 0, [[0.2, -0.2], [0.8, -0.2]]),
  fog_lamp: () => fogLamps([[0, 0, -0.27], [0, 0, 0.27]], false),
  tarp: () => tarp(0, 0, 0, 1),
  canopy: () => canopy(0, 0, 0.85, 0.75, [0, 0]),
  strap: () => { const g = seedBox(0, 0, 0, 1); g.add(strap(0, 0, 0, 1)); return g; },
  ballast: () => ballast(0, 0, 0.35),
  defrost: () => defrost(0, 0, 0),
  plow: () => plow(0.6, [0, 0], 1.1),
};
function wheelIcon() {
  const g = new THREE.Group();
  const { geo, ink } = wheelGeo(0.7, 0.55, PAL.yellow);
  new Builder('icon', g).attach(geo, ink);
  return g;
}

// 为道具图鉴与配件卡生成 3D 图标
export function renderGearIcons(renderer) {
  const icons = {};
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 1.8));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
  sun.position.set(4, 10, 6);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(32, 1, 0.2, 50);
  for (const id of GEAR_ORDER) {
    const g = ICONS[id]();
    scene.add(g);
    const ball = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere());
    cam.position.copy(ball.center).add(new THREE.Vector3(1, 0.5, 0.9).normalize().multiplyScalar(ball.radius * 3.5));
    cam.lookAt(ball.center);
    icons[id] = snapshot(renderer, scene, cam, 220, 220);
    scene.remove(g);
  }
  return icons;
}
