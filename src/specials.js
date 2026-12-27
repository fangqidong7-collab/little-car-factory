// 每种车的专属场景：路上会遇到只有它最拿手的事
import * as THREE from 'three';
import { PAL, cyl, prof, canvasTex } from './kit.js';
import { model, flat, storyCard, findSpot, PERIOD } from './road.js';
import { makeTrafficCar } from './traffic.js';

// kind: stop = 停下来点大按钮；river = 下水游过去；slalom = 花门弯道
// ahead: 道具离车头多远；turn: 掉头用车尾干活
export const SPECIALS = {
  dump: { kind: 'stop', prop: 'pit', ahead: 5, turn: true, label: '倒石头', prompt: '路上有个大坑！倒石头填平它！' },
  mixer: { kind: 'stop', prop: 'pit', ahead: 6, turn: true, label: '倒水泥', prompt: '路面破了个洞！倒水泥补好它！' },
  excavator: { kind: 'stop', prop: 'dirt', ahead: 2, label: '挖一挖', prompt: '土堆挡住路啦！快来挖一挖！' },
  loader: { kind: 'stop', prop: 'sandpile', ahead: 2, label: '铲起来', prompt: '好大一堆沙子！快把它铲走！' },
  dozer: { kind: 'stop', prop: 'rocks', ahead: 2.6, label: '用力推', prompt: '石头滚到路上啦！用力推开！' },
  crane: { kind: 'stop', prop: 'log', ahead: 4, label: '吊起来', prompt: '大木头倒在路上！把它吊起来！' },
  fire: { kind: 'stop', prop: 'cat', ahead: -0.4, label: '升云梯', prompt: '小猫下不来啦！升云梯救它！' },
  lowboy: { kind: 'stop', prop: 'cars', ahead: 7, label: '按喇叭', prompt: '大火箭来啦！请小车让一让！' },
  spmt: { kind: 'stop', prop: 'boulder', ahead: 5, label: '横着走', prompt: '大石头搬不动！我们横着走！' },
  amphibus: { kind: 'river', length: 150, prompt: '前面是大河！扑通，下水啦！' },
  car: { kind: 'slalom', length: 150, prompt: '花门弯弯路！左左右右钻过去！' },
  police: { kind: 'stop', prop: 'cars', ahead: 7, label: '指挥交通', prompt: '前面有点堵！警车来指挥大家让一让！' },
  ambulance: { kind: 'stop', prop: 'cars', ahead: 7, label: '响警笛', prompt: '救护车赶时间！请小车让出生命通道！' },
  schoolbus: { kind: 'slalom', length: 150, prompt: '送小朋友上学啦！稳稳钻过花门！' },
  icecream: { kind: 'slalom', length: 150, prompt: '冰淇淋车来啦！左左右右送甜筒！' },
  garbage: { kind: 'stop', prop: 'sandpile', ahead: 2.2, label: '收垃圾', prompt: '路上有杂物！垃圾车快把它们收走！' },
  sprinkler: { kind: 'stop', prop: 'dirt', ahead: 2.2, label: '冲干净', prompt: '路面脏兮兮的！洒水车来冲干净！' },
  roller: { kind: 'stop', prop: 'pit', ahead: 5, label: '压平平', prompt: '路面坑坑洼洼！压路机把它压平平！' },
  tow: { kind: 'stop', prop: 'cars', ahead: 7, label: '拖走坏车', prompt: '小车抛锚啦！清障车来帮忙拖走！' },
  doublebus: { kind: 'slalom', length: 150, prompt: '双层观光巴士！稳稳钻过彩虹花门！' },
};

const catModel = () => model((b) => {
  b.ball(0.55, PAL.orange, 0, 0.5, 0, { ink: 0.05 });
  b.ball(0.45, PAL.orange, -0.25, 1.2, 0, { ink: 0.05 });
  [-1, 1].forEach((s) => {
    b.add(cyl('y', 0.16, 0.02, 0.34, 8), PAL.orange, { at: [-0.25, 1.64, s * 0.26], ink: 0.035 });
    b.ball(0.08, PAL.black, -0.65, 1.28, s * 0.17, { ink: 0 });
  });
  b.ball(0.07, PAL.pink, -0.71, 1.12, 0, { ink: 0 });
  b.tube([[0.4, 0.4, 0], [0.9, 0.7, 0.1], [0.85, 1.3, 0.1]], 0.1, PAL.orange, { ink: 0.035 });
});

const heap = (color, n = 9) => model((b) => {
  b.ball(1.9, color, 0, 0.35, 0, { ink: 0.07 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    b.ball(0.8 + (i % 3) * 0.2, color, Math.cos(a) * 1.3, 0.35, Math.sin(a) * 3.2, { ink: 0.06 });
  }
});

export function makeSpecialProp(type) {
  const g = new THREE.Group();
  const parts = [];
  const part = (m) => { parts.push(m); g.add(m); return m; };
  if (type === 'pit') {
    const hole = model((b) => {
      b.cyl('y', 2.5, 0.04, 0x3a2f2a, 0, 0.03, 0, { ink: 0.09, shade: 0 });
      b.cyl('y', 1.9, 0.04, 0x241d1a, 0, 0.05, 0, { ink: 0, shade: 0 });
    });
    g.add(hole);
    [[-0.9, -0.8], [0.7, 0.9], [0.4, -1.0]].forEach(([x, z], k) => {
      const m = part(model((b) => {
        for (let i = 0; i < 5; i++) b.add(new THREE.IcosahedronGeometry(0.55 + (i % 2) * 0.15, 0), i % 2 ? PAL.steel : 0xb98a5b, { at: [x + Math.cos(i * 1.9 + k) * 0.7, 0.12, z + Math.sin(i * 1.9 + k) * 0.7], rot: [i, k, 0] });
      }));
      m.visible = false;
    });
  } else if (type === 'dirt') g.add(heap(PAL.brown));
  else if (type === 'sandpile') g.add(heap(0xe6be6c));
  else if (type === 'rocks') {
    g.add(model((b) => {
      for (let i = 0; i < 12; i++) b.add(new THREE.IcosahedronGeometry(0.75 + (i % 3) * 0.25, 0), i % 2 ? PAL.steel : 0xb0a08c, { at: [Math.cos(i * 2.4) * 1.0, 0.55 + (i % 4 === 0 ? 0.9 : 0), (i - 5.5) * 0.65], rot: [i, i * 2, 0], ink: 0.05 });
    }));
  } else if (type === 'log') {
    part(model((b) => {
      b.cyl('z', 0.75, 9, PAL.brown, 0, 0.8, 0, { ink: 0.07 });
      [-1, 1].forEach((s) => b.cyl('z', 0.55, 0.1, 0xe2bd8a, 0, 0.8, s * 4.5, { ink: 0.03 }));
      b.cyl('z', 0.79, 0.35, PAL.red, 0, 0.8, 0, { ink: 0.03 });
    }));
  } else if (type === 'cat') {
    g.add(model((b) => {
      b.box(0.6, 8, 0.6, PAL.steel, 0, 4, -8, { ink: 0.07 });
      b.box(0.5, 0.6, 10, PAL.steel, 0, 8, -3.2, { ink: 0.07 });
      b.box(0.3, 1.5, 4, PAL.blue, 0, 7.9, -4.6, { ink: 0.06 });
    }));
    const c = part(catModel());
    c.position.y = 8.3;
  } else if (type === 'cars') {
    [[-1, PAL.teal], [0, PAL.yellow], [1, PAL.pink]].forEach(([l, color], i) => {
      const m = part(model((b) => {
        b.prof([[-1.7, 0.4], [-1.7, 1.1, 0.3], [1.7, 1.1, 0.3], [1.7, 0.4]], 1.9, color, 0, { bevel: 0.14 });
        b.prof([[-1.1, 1.0], [-0.8, 1.85, 0.3], [0.6, 1.85, 0.3], [1.0, 1.0]], 1.6, PAL.white, 0, { bevel: 0.12 });
        [-1, 1].forEach((s) => {
          [-1.05, 1.05].forEach((x) => b.cyl('z', 0.42, 0.3, PAL.tire, x, 0.42, s * 0.9, { ink: 0.03 }));
          b.box(0.08, 0.2, 0.4, PAL.red, -1.76, 0.85, s * 0.6, { ink: 0.02 });
        });
      }));
      m.position.set(i % 2 ? 2.5 : 0, 0, l * 4.2);
    });
  } else if (type === 'boulder') {
    g.add(model((b) => {
      b.add(new THREE.IcosahedronGeometry(2.0, 1), 0x9aa1ad, { at: [0, 1.4, 0], ink: 0.09 });
      b.add(new THREE.IcosahedronGeometry(1.0, 0), 0x868e9c, { at: [-0.6, 0.6, 1.5], ink: 0.06 });
    }));
  } else if (type === 'gate') {
    g.add(model((b) => {
      const pts = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [0, 0.4 + Math.sin(a) * 4.2, Math.cos(a) * 2.2]; });
      b.tube(pts, 0.14, PAL.green, { ink: 0.05 });
      pts.forEach((p, i) => b.ball(0.34, [PAL.pink, PAL.yellow, PAL.white, PAL.orange][i % 4], ...p, { ink: 0.04, shade: 0 }));
    }));
  }
  g.userData.parts = parts;
  return g;
}

export const WATER_Y = 0.2;
export function makeRiver(length) {
  const g = new THREE.Group();
  const strip = (w, color, x, y) => { const m = flat(w, 420, color, y); m.position.x = x; g.add(m); return m; };
  strip(9, 0xe8d19a, -3, 0.012);
  strip(9, 0xe8d19a, length + 3, 0.012);
  const water = strip(length, 0x4fb3e0, length / 2, WATER_Y);
  // 水面要写深度，车身下半截才会真的泡在水里
  water.material = new THREE.MeshBasicMaterial({ color: 0x4fb3e0 });
  water.renderOrder = 0;
  strip(1.2, 0xffffff, 0.4, WATER_Y + 0.02);
  strip(1.2, 0xffffff, length - 0.4, WATER_Y + 0.02);
  // 波纹
  const waves = new THREE.Group();
  const geo = new THREE.PlaneGeometry(0.22, 2.6).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0xc4ebfb });
  for (let i = 0; i < 90; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(3 + ((i * 37) % (length - 6)), WATER_Y + 0.015, ((i * 53) % 70) - 35);
    waves.add(m);
  }
  g.add(waves);
  // 小鸭子、荷叶和芦苇都在航道两边，不挡路
  const duck = model((b) => {
    b.ball(0.7, PAL.yellow, 0, 0.45, 0, { ink: 0.05 });
    b.ball(0.45, PAL.yellow, 0.5, 1.2, 0, { ink: 0.05 });
    b.box(0.35, 0.14, 0.3, PAL.orange, 1.0, 1.15, 0, { r: 0.05, ink: 0.03 });
    [-1, 1].forEach((s) => b.ball(0.07, PAL.black, 0.82, 1.35, s * 0.2, { ink: 0 }));
  });
  const lily = model((b) => {
    b.cyl('y', 1.1, 0.08, PAL.green, 0, 0.05, 0, { ink: 0.05 });
    b.ball(0.32, PAL.pink, 0.2, 0.3, 0.1, { ink: 0.04 });
  });
  const reed = model((b) => {
    for (let i = 0; i < 5; i++) { b.cyl('y', 0.06, 2.4, PAL.green, (i % 3) * 0.35, 1.2, i * 0.3, { ink: 0.025 }); b.cyl('y', 0.14, 0.6, PAL.brown, (i % 3) * 0.35, 2.4, i * 0.3, { ink: 0.03 }); }
  });
  const ducks = [];
  for (let i = 0; i < 14; i++) {
    const s = i % 2 ? 1 : -1;
    const m = [duck, lily, reed][i % 3].clone();
    m.position.set(8 + (i / 14) * (length - 14), WATER_Y, s * (9 + (i % 4) * 2.2));
    if (i % 3 === 0) ducks.push(m);
    g.add(m);
  }
  g.userData = { waves, ducks };
  return g;
}

/* ---------- 沿途地标和小动物，让每一段路都有新东西看 ---------- */
const animal = (body, head, spots) => model((b) => {
  b.box(1.9, 1.05, 0.95, body, 0, 1.25, 0, { r: 0.4, ink: 0.06 });
  b.ball(0.5, head, 1.15, 1.85, 0, { ink: 0.05 });
  [-1, 1].forEach((s) => {
    [-0.6, 0.6].forEach((x) => b.cyl('y', 0.13, 0.9, PAL.dark, x, 0.45, s * 0.28, { ink: 0.035 }));
    b.ball(0.07, PAL.black, 1.55, 1.98, s * 0.2, { ink: 0 });
    b.ball(0.17, head, 1.0, 2.35, s * 0.35, { ink: 0.035 });
    if (spots) b.ball(0.3, spots, -0.3, 1.45, s * 0.36, { ink: 0 });
  });
});
const LAND = {
  south: () => [
    model((b) => { // 小蛮腰一样的高塔
      b.add(cyl('y', 2.4, 1.1, 11), 0xf08aa0, { at: [0, 5.5, 0], ink: 0.12 });
      b.add(cyl('y', 1.1, 1.9, 9), 0x9560b5, { at: [0, 15.5, 0], ink: 0.12 });
      b.cyl('y', 0.2, 6, PAL.white, 0, 23, 0, { ink: 0.07 });
    }),
    model((b) => { // 骑楼
      for (let i = 0; i < 3; i++) {
        b.box(4, 7 + (i % 2), 4.2, [PAL.cream, 0xf6c9a8, 0xbfe0d8][i], 0, 4 + (i % 2) / 2, (i - 1) * 4.3, { ink: 0.1 });
        for (let j = 0; j < 2; j++) b.box(4.2, 1.3, 1.3, 0x7fc4dc, 0, 4.2 + j * 2.1, (i - 1) * 4.3, { ink: 0.05 });
      }
    }),
    animal(PAL.white, PAL.white, PAL.dark),
  ],
  north: () => [
    model((b) => { // 宝塔
      for (let i = 0; i < 5; i++) {
        const k = 1 - i * 0.14;
        b.box(4 * k, 2.1, 4 * k, PAL.cream, 0, 1.2 + i * 2.7, 0, { ink: 0.08 });
        b.add(cyl('y', 3.6 * k, 2.0 * k, 0.8, 8), PAL.red, { at: [0, 2.6 + i * 2.7, 0], ink: 0.09 });
      }
      b.ball(0.5, PAL.yellow, 0, 14.4, 0, { ink: 0.06 });
    }),
    model((b) => { // 向日葵
      for (let i = 0; i < 8; i++) {
        const [x, z] = [(i % 4) * 1.7 - 2.5, (i >> 2) * 2 - 1];
        b.cyl('y', 0.12, 2.8, PAL.green, x, 1.4, z, { ink: 0.04 });
        b.cyl('x', 0.85, 0.2, PAL.yellow, x, 3, z, { ink: 0.05 });
        b.cyl('x', 0.42, 0.28, PAL.brown, x, 3, z, { ink: 0.03 });
      }
    }),
    animal(PAL.brown, 0xb98a5b, null),
  ],
  snow: () => [
    model((b) => { // 冰雪城堡
      b.box(5, 5, 6, 0xbfe6f7, 0, 2.5, 0, { ink: 0.1 });
      [-1, 1].forEach((s) => { b.cyl('y', 1.4, 8, 0xd8f1fb, 0, 4, s * 3.6, { ink: 0.1 }); b.add(cyl('y', 1.8, 0.05, 3), 0x7fb8e6, { at: [0, 9.5, s * 3.6], ink: 0.09 }); });
    }),
    model((b) => { // 小木屋
      b.box(5, 3, 6, PAL.brown, 0, 1.5, 0, { ink: 0.1 });
      b.add(prof([[-3.4, 2.8], [0, 5.6], [3.4, 2.8]], 7), PAL.white, { ink: 0.1 });
      b.box(0.9, 2.4, 0.9, PAL.red, 1.2, 5.2, 1.8, { ink: 0.07 });
      [-1.6, 1.6].forEach((z) => b.box(5.2, 1, 1, 0xffd75e, 0, 1.7, z, { ink: 0.05, shade: 0 }));
    }),
    animal(0xb98a5b, 0xc99a68, PAL.white),
  ],
};

export function addLandmarks(scene, type, goal, edge, avoid, storybook = false, region = null, spots = [], spec = null) {
  // 冒险模式：按地理位置/场景配专属水彩地标与小动物；spec 可自定义本场景的画片种类、高度与间距（数量）
  // 地标都是绘本画片，需要始终正对镜头（billboard），不然侧面看就是一张纸片
  const card = (key, h) => storyCard(key, h, { billboard: true });
  const REGION_LAND = {
    gz: () => [card('landmark', 26), card('arcade', 9.5), card('cow', 2.5)],
    nanling: () => [card('tulou', 10.5), card('bamboo', 10.0), card('cow', 2.5)],
    yangtze: () => [card('bridgeTower', 22), card('jiangnan', 8.8), card('cow', 2.5)],
    huabei: () => [card('pagoda', 15.5), card('courtyard', 8.6), card('pony', 2.6)],
    huanghuai: () => [card('silo', 10.5), card('sunflower', 3.8), card('pony', 2.6)],
    shanhaiguan: () => [card('passGate', 13.5), card('castle', 12.0), card('deer', 2.7)],
    dongbei: () => [card('castle', 13.0), card('snowHouse', 7.4), card('deer', 2.7)],
    forest: () => [card('station', 8.8), card('birch', 10.5), card('deer', 2.7)],
  };
  const custom = storybook && spec && Array.isArray(spec.kinds) && spec.kinds.length
    ? { kinds: spec.kinds.map(([key, h]) => card(key, h)), gap: spec.gap || 52 }
    : null;
  const kinds = custom ? custom.kinds : storybook
    ? (REGION_LAND[region] || (type === 'snow' ? REGION_LAND.dongbei : type === 'north' ? REGION_LAND.huabei : REGION_LAND.gz))()
    : LAND[type]();
  const gap = custom ? custom.gap : 52;
  const out = [];
  const taken = spots.slice();
  for (let i = 0, x = 50; x < goal; i++, x += gap) {
    if (avoid(x)) continue;
    const kind = i % kinds.length;
    const s = i % 2 ? 1 : -1;
    const n = kind === 2 ? 3 : 1;
    if (storybook) {
      // 前后挪一挪，挑一个离路最近又不压到别的画片的位置
      const want = edge + (kind === 0 ? 27 : kind === 1 ? 11 : 4.5);
      for (let k = 0; k < n; k++) {
        const { hw } = kinds[kind].userData;
        let best = null;
        for (let dx = -12; dx <= 12; dx += 3) {
          const at = x + k * 5 + dx;
          if (avoid(at)) continue;
          const spot = findSpot(taken, at, s * want, hw, { inner: edge - 0.9, period: PERIOD, max: want + 26 });
          if (spot && (!best || spot.a < best.a)) best = spot;
        }
        if (!best) continue;
        taken.push(best);
        const m = kinds[kind].clone();
        m.position.set(best.x, 0, best.a * best.side);
        if (kind === 2 && k % 2) m.rotation.y = Math.PI;
        scene.add(m);
        out.push(m);
      }
      continue;
    }
    for (let k = 0; k < n; k++) {
      const m = kinds[kind].clone();
      m.position.set(x + k * 3.4, 0, s * (edge + (kind === 0 ? 27 : kind === 1 ? 11 : 4.5 + k * 1.4)));
      if (kind === 2) m.rotation.y = s * (0.6 + k * 0.5);
      scene.add(m);
      out.push(m);
    }
  }
  return out;
}

/* ---------- 公路设施：高速龙门架、红绿灯、收费站、立交桥、隧道 ---------- */
function buildDynamicStructures(lv) {
  const profile = lv.theme.roadProfile;
  if (!profile) return lv.theme.structures || [];
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
  const sceneryPool = profile.scenery && profile.scenery.length ? profile.scenery : ['gantry'];
  const localPool = profile.localEvents && profile.localEvents.length ? profile.localEvents : ['robot', 'accident', 'math'];
  const hwyPool = profile.highwayEvents && profile.highwayEvents.length ? profile.highwayEvents : ['accident', 'math'];

  const hasHighway = Math.random() < (profile.highwayChance || 0);
  const list = [];

  if (hasHighway) {
    // 拟实高速片段：可选前段普通路事件 → tollIn → 高速景观 + 1个高速事件 → tollOut → 可选后段普通路事件
    const beforeLocal = Math.random() < 0.55;
    const localPick = shuffle(localPool);
    const hwyPick = shuffle(hwyPool);
    if (beforeLocal && localPick.length) list.push(localPick.shift());
    list.push('tollIn');
    list.push(pick(sceneryPool));
    if (hwyPick.length && Math.random() < 0.75) list.push(hwyPick[0]);
    list.push('tollOut');
    if (!beforeLocal && localPick.length && Math.random() < 0.75) list.push(localPick.shift());
  } else {
    // 非高速路线：从地貌事件池随机抽 3~4 个互动节点 + 1~2 个不停车景观
    const count = Math.min(localPool.length, 3 + (Math.random() < 0.5 ? 1 : 0));
    const events = shuffle(localPool).slice(0, count);
    const extraScenery = shuffle(sceneryPool).slice(0, 1 + (Math.random() < 0.5 ? 1 : 0));
    list.push(...events);
    for (const sc of extraScenery) {
      const pos = Math.floor(Math.random() * (list.length + 1));
      list.splice(pos, 0, sc);
    }
  }
  return list;
}

export function addRoadStructures(scene, lv, edge, avoid) {
  const list = buildDynamicStructures(lv);
  const gates = []; // 要停下来答题的地方：红绿灯、收费站
  const W = edge - 0.8;
  const anims = [];
  const blocks = []; // 建筑占住的路段，树和房子要让开

  const signFace = (text, bg = '#2e8b57', fg = '#ffffff') => {
    const tex = canvasTex(768, 160, (c) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, 768, 160);
      c.strokeStyle = fg;
      c.lineWidth = 10;
      c.strokeRect(10, 10, 748, 140);
      c.fillStyle = fg;
      c.font = '900 72px "Yuanti SC", "PingFang SC", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 384, 84);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.3), new THREE.MeshBasicMaterial({ map: tex }));
    m.rotation.y = -Math.PI / 2;
    return m;
  };

  // 按本局生成的结构数量动态分段，并在每段内随机浮动位置（避开专属场景和中段事件）
  const startX = lv.road.goal * 0.1;
  const endX = lv.road.goal * 0.88;
  const span = (endX - startX) / Math.max(1, list.length);
  let lastX = 0;
  list.forEach((kind, idx) => {
    if (!kind) return;
    const segCenter = startX + span * (idx + 0.5);
    const jitter = (Math.random() - 0.5) * span * 0.45;
    let x = Math.round(Math.max(lastX + 95, segCenter + jitter));
    if (avoid(x)) x += 48;
    if (avoid(x)) x -= 96;
    if (avoid(x) || x <= lastX + 70 || x >= lv.road.goal - 50) return;
    lastX = x;
    const room = { tunnel: 22, overpass: 9, tollIn: 5, tollOut: 5, math: 4, hospital: 6, sign: 4, color: 5 }[kind] || 2.5;
    blocks.push([x - room, x + room]);

    if (kind === 'gantry') {
      // 高速龙门架 + 绿色高速指路牌
      const g = model((b) => {
        [-1, 1].forEach((s) => b.cyl('y', 0.28, 8.6, 0xd8dee6, 0, 4.3, s * W, { ink: 0.04 }));
        b.box(0.45, 0.45, W * 2 + 0.6, 0xd8dee6, 0, 8.3, 0, { ink: 0.04 });
      });
      const board = signFace(`${lv.place}高速  ↑`);
      board.position.set(-0.26, 7.9, 0);
      g.add(board);
      g.position.x = x;
      scene.add(g);
    } else if (kind === 'trafficLight') {
      // 红绿灯路口 + 斑马线（答对了才由红变绿）
      const g = new THREE.Group();
      for (let i = -3; i <= 3; i++) {
        const stripe = flat(2.6, 0.9, 0xfffaf0, 0.01);
        stripe.position.set(0, 0.01, i * 1.9);
        g.add(stripe);
      }
      g.add(model((b) => {
        b.cyl('y', 0.22, 8.2, 0x7b8694, 0, 4.1, W, { ink: 0.04 });
        b.box(0.32, 0.32, W * 1.6, 0x7b8694, 0, 7.8, W * 0.22, { ink: 0.04 });
        b.box(0.55, 1.4, 3.0, 0x3b3d47, 0, 7.6, 0, { r: 0.12, ink: 0.04 });
      }));
      const redMat = new THREE.MeshBasicMaterial({ color: 0xff5a5f });
      const grnMat = new THREE.MeshBasicMaterial({ color: 0x2f5e42 });
      const mkBulb = (mat, z) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), mat);
        m.position.set(-0.32, 7.6, z);
        g.add(m);
      };
      mkBulb(redMat, -0.85);
      mkBulb(new THREE.MeshBasicMaterial({ color: 0x6e5f28 }), 0);
      mkBulb(grnMat, 0.85);
      g.position.x = x;
      scene.add(g);
      // 停止线
      const stopLine = flat(0.5, W * 2 - 2, 0xfffaf0, 0.01);
      stopLine.position.x = -3.4;
      g.add(stopLine);
      const gate = { kind, x, open: false, light: 'red' };
      gates.push(gate);
      anims.push(() => {
        const green = gate.light === 'green';
        redMat.color.setHex(green ? 0x662e30 : 0xff5a5f);
        grnMat.color.setHex(green ? 0x52e07c : 0x2f5e42);
      });
    } else if (kind === 'tollIn' || kind === 'tollOut') {
      // 高速收费站：入口拿卡，出口还卡交费，做对了才抬杆
      const g = model((b) => {
        [-1, 1].forEach((s) => {
          b.box(2.4, 4.2, 1.6, 0xfff4dd, 0, 2.1, s * (W - 0.3), { r: 0.15, ink: 0.05 });
          b.box(1.5, 1.2, 1.7, 0xb8e0f5, 0, 2.5, s * (W - 0.3), { r: 0.06, ink: 0.03, shade: 0 });
          b.cyl('y', 0.28, 7.6, 0xdbe3ec, 0, 3.8, s * (W + 0.6), { ink: 0.04 });
        });
        b.box(4.2, 1.5, W * 2 + 3.2, 0x4d9de0, 0, 7.8, 0, { r: 0.2, ink: 0.06 });
        b.box(4.35, 0.32, W * 2 + 3.3, 0xffd166, 0, 7.25, 0, { ink: 0.03, shade: 0 });
      });
      const board = signFace(kind === 'tollIn' ? '高速入口 · 取卡' : '高速出口 · 交费', '#2b6cb0', '#fff8e7');
      board.position.set(-2.16, 7.85, 0);
      g.add(board);
      // 抬杆（挂在右侧柱子上）
      const pivot = new THREE.Group();
      pivot.position.set(-0.6, 1.25, W - 1.2);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, W * 1.6), new THREE.MeshBasicMaterial({ color: 0xff6b6b }));
      bar.position.z = -W * 0.8;
      pivot.add(bar);
      g.add(pivot);
      g.position.x = x;
      scene.add(g);
      const gate = { kind, x, open: false };
      gates.push(gate);
      anims.push((dt) => {
        const target = gate.open ? 1.35 : 0;
        pivot.rotation.x += (target - pivot.rotation.x) * Math.min(1, dt * 6);
      });
    } else if (kind === 'overpass') {
      // 跨线立交桥（上方桥面有小车缓缓开过）
      const g = model((b) => {
        [-1, 1].forEach((s) => {
          b.box(2.2, 9.2, 1.8, 0xd8cfc2, 0, 4.6, s * (W + 1.6), { r: 0.14, ink: 0.05 });
        });
        b.box(7.6, 1.2, 74, 0xe8dfd1, 0, 9.2, 0, { r: 0.12, ink: 0.06 });
        [-1, 1].forEach((s) => b.box(0.45, 1.1, 74, 0xf7efe0, s * 3.6, 10.2, 0, { r: 0.06, ink: 0.04 }));
      });
      const bridgeCar = makeTrafficCar(idx + 1);
      bridgeCar.rotation.y = -Math.PI / 2; // 车头朝 +z，顺着行驶方向开
      bridgeCar.position.set(0, 9.8, -28);
      g.add(bridgeCar);
      g.position.x = x;
      scene.add(g);
      anims.push((dt) => {
        bridgeCar.position.z += dt * 11;
        if (bridgeCar.position.z > 34) bridgeCar.position.z = -34;
      });
    } else if (kind === 'tunnel') {
      // 山体隧道（拱形洞口 + 洞内暖黄顶灯 + 两侧青山岩壁）
      const len = 34;
      const g = model((b) => {
        // 两侧山坡岩壁
        [-1, 1].forEach((s) => {
          b.box(len, 10.5, 11, 0x8ea885, 0, 5.2, s * (W + 5.2), { r: 0.8, ink: 0.06 });
          b.box(len + 1.2, 7.6, 1.2, 0x7d746b, 0, 3.8, s * (W - 0.1), { ink: 0.05 });
        });
        // 顶部山丘与拱顶
        b.box(len + 1.4, 4.2, W * 2 + 12, 0x7f9c78, 0, 10.2, 0, { r: 1.0, ink: 0.06 });
        b.box(len + 1.6, 1.1, W * 2 + 1.2, 0x6b635b, 0, 7.8, 0, { ink: 0.05 });
        // 洞内暖黄顶灯
        for (let lx = -12; lx <= 12; lx += 8) {
          b.box(1.8, 0.2, 0.8, 0xffe89e, lx, 7.15, 0, { ink: 0, shade: 0 });
        }
      });
      g.position.x = x;
      scene.add(g);
      // 进隧道前需要减速、开车灯
      gates.push({ kind: 'tunnel', x: x - len / 2 - 2, end: x + len / 2, open: false });
    } else if (kind === 'hospital') {
      // 急救送医岔路口：一边红十字/医院，一边树林/池塘/冰面干扰牌
      const g = new THREE.Group();
      g.add(model((b) => {
        [-1, 1].forEach((s) => b.cyl('y', 0.26, 8.4, 0xd8dee6, 0, 4.2, s * W, { ink: 0.04 }));
        b.box(0.45, 0.45, W * 2 + 0.6, 0xd8dee6, 0, 8.2, 0, { ink: 0.04 });
      }));
      const goodLeft = Math.random() < 0.5;
      const good = signFace('✚ Hospital 医院', '#e35b5b', '#ffffff');
      good.position.set(-0.28, 7.4, (goodLeft ? -1 : 1) * W * 0.48);
      good.rotation.y = -Math.PI / 2 + (goodLeft ? 0.22 : -0.22);
      const decoy = ['🌳 树林', '🐟 池塘', '🧊 冰面'][Math.floor(Math.random() * 3)];
      const other = signFace(decoy, '#4f8b57', '#ffffff');
      other.position.set(-0.28, 7.4, (goodLeft ? 1 : -1) * W * 0.48);
      other.rotation.y = -Math.PI / 2 + (goodLeft ? -0.22 : 0.22);
      g.add(good, other);
      g.position.x = x;
      scene.add(g);
      gates.push({ kind: 'hospital', x, open: false, goodLeft });
    } else if (kind === 'sign') {
      // 门牌号/限速路牌：路口写「N 号路口」，旁边「限速 M」，认对数字才放行
      const g = new THREE.Group();
      g.add(model((b) => {
        [-1, 1].forEach((s) => b.cyl('y', 0.28, 8.8, 0xd8dee6, 0, 4.4, s * W, { ink: 0.04 }));
        b.box(0.45, 0.45, W * 2 + 0.6, 0xd8dee6, 0, 8.4, 0, { ink: 0.04 });
      }));
      const road = 3 + Math.floor(Math.random() * 6); // 3~8 号路口
      const speed = 2 + Math.floor(Math.random() * 7); // 限速 2~8
      const left = signFace(`${road} 号路口`, '#2f6fc0', '#ffffff');
      left.position.set(-0.28, 7.3, -W * 0.42);
      left.rotation.y = -Math.PI / 2 + 0.14;
      const right = signFace(`限速 ${speed}`, '#ffffff', '#c0392b');
      right.position.set(-0.28, 7.3, W * 0.42);
      right.rotation.y = -Math.PI / 2 - 0.14;
      g.add(left, right);
      g.position.x = x;
      scene.add(g);
      gates.push({ kind: 'sign', x, open: false, road, speed, ask: Math.random() < 0.5 ? 'road' : 'speed' });
    } else if (kind === 'color') {
      // 彩虹门：红色/绿色两道拱门并排，读单词 Red / Green 选对颜色才通过
      const g = new THREE.Group();
      const arch = (color, xOff, r) => model((b) => {
        const pts = Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI; return [xOff, 0.4 + Math.sin(a) * r, Math.cos(a) * (W - 0.6)]; });
        b.tube(pts, 0.3, color, { ink: 0.05 });
      });
      g.add(arch(0xef5350, 0, 7.2), arch(0x58c96b, 2.6, 6.4), arch(0x5b9df0, 5.2, 5.6));
      g.position.x = x;
      scene.add(g);
      gates.push({ kind: 'color', x, open: false, color: Math.random() < 0.5 ? 'red' : 'green' });
    } else if (kind === 'accident') {
      // 车祸堵车现场：两辆碰在一起的小车 + 警示三角牌 + 来救援的黄色清障车
      const g = new THREE.Group();
      const wreck = new THREE.Group();
      const c1 = makeTrafficCar(0);
      c1.position.set(1.2, 0, -1.6);
      c1.rotation.y = 0.48;
      const c2 = makeTrafficCar(3);
      c2.position.set(-1.5, 0, 1.5);
      c2.rotation.y = -0.55;
      wreck.add(c1, c2);
      // 红色三角警示牌
      const tri = model((b) => {
        b.box(0.15, 0.14, 1.2, PAL.red, 0, 0.1, 0, { ink: 0.03 });
        b.box(0.15, 1.0, 0.14, PAL.red, 0, 0.56, -0.28, { rot: [0.46, 0, 0], ink: 0.03 });
        b.box(0.15, 1.0, 0.14, PAL.red, 0, 0.56, 0.28, { rot: [-0.46, 0, 0], ink: 0.03 });
      });
      tri.position.set(-5.8, 0, 0);
      g.add(wreck, tri);

      // 黄色清障车（带旋转警示灯和平板拖架）
      const tow = model((b) => {
        b.box(5.6, 0.3, 2.0, PAL.dark, 0, 0.65, 0, { r: 0.05, ink: 0.03 });
        b.box(1.7, 1.75, 2.05, PAL.yellow, 1.9, 1.55, 0, { r: 0.24, ink: 0.05 });
        b.box(0.12, 0.72, 1.6, 0x8fc1d6, 2.75, 1.85, 0, { r: 0.04, ink: 0.02, shade: 0 });
        b.box(3.7, 0.24, 2.1, PAL.orange, -0.85, 0.96, 0, { r: 0.05, ink: 0.04 });
        b.box(0.35, 0.28, 1.1, PAL.amber, 1.8, 2.56, 0, { r: 0.08, ink: 0.03, shade: 0 });
        [-1, 1].forEach((s) => [-1.8, 1.8].forEach((wx) => b.cyl('z', 0.5, 0.34, PAL.tire, wx, 0.5, s * 0.98, { ink: 0.03 })));
      });
      const police = makeTrafficCar(2);
      tow.visible = police.visible = false;
      g.add(tow, police);

      g.position.x = x;
      scene.add(g);
      const gate = { kind: 'accident', x: x - 4, open: false, tow: false, towT: 0 };
      gates.push(gate);
      anims.push((dt) => {
        if (!gate.tow) return;
        gate.towT += dt;
        const t = gate.towT;
        const ease = (a, b) => THREE.MathUtils.smoothstep(t, a, b);
        const side = W - 0.9; // 右边的应急车道
        // 警车先从后面沿应急车道赶来，停在旁边
        police.visible = true;
        police.position.set(-52 + 49 * ease(0, 2.4), 0, side);
        // 清障车跟着来，绕到事故车前面，再把两辆车拖走
        const go = Math.max(0, t - 4.6);
        const pull = 7 * go * go;
        tow.visible = wreck.visible = go < 3.5;
        const turn = ease(3.1, 4.3);
        tow.position.set(-60 + 68 * ease(1, 4.3) + pull, 0, side * (1 - turn));
        tow.rotation.y = Math.sin(turn * Math.PI) * 0.35;
        wreck.position.x = pull;
        tri.visible = t < 4.6;
      });
    } else if (kind === 'robot') {
      // 小机器人英语帮手路障（只听得懂英语）
      const words = ['rock', 'wood', 'snow', 'water'];
      const wordId = words[(idx + lv.road.goal) % words.length];
      const g = new THREE.Group();
      const obs = model((b) => {
        if (wordId === 'wood') b.cyl('z', 0.7, 9, PAL.brown, 0, 0.75, 0, { ink: 0.06 });
        else if (wordId === 'snow') [-3, 0, 3].forEach((z) => b.ball(1.5, PAL.white, 0, 1.0, z, { ink: 0.06 }));
        else if (wordId === 'water') b.cyl('y', 4.8, 0.08, 0x4ba3e3, 0, 0.05, 0, { ink: 0.03, shade: 0 });
        else [-3, 0, 3].forEach((z) => b.add(new THREE.IcosahedronGeometry(1.3, 0), 0x8e95a3, { at: [0, 1.0, z], ink: 0.06 }));
      });
      const bot = model((b) => {
        b.box(1.1, 1.1, 1.1, 0x5fb8ff, 0, 2.2, 0, { r: 0.2, ink: 0.04 });
        b.box(0.85, 0.75, 0.85, 0xffffff, 0, 3.25, 0, { r: 0.16, ink: 0.04 });
        [-0.22, 0.22].forEach((z) => b.ball(0.12, 0x22d3ee, -0.46, 3.3, z, { ink: 0, shade: 0 }));
        b.cyl('y', 0.06, 0.45, PAL.yellow, 0, 3.85, 0, { ink: 0.02 });
        b.ball(0.16, PAL.red, 0, 4.12, 0, { ink: 0.02, shade: 0 });
      });
      bot.position.set(0, 0.4, 3.8);
      g.add(obs, bot);
      g.position.x = x;
      scene.add(g);
      const gate = { kind: 'robot', wordId, x: x - 4, open: false, clearT: 0 };
      gates.push(gate);
      anims.push((dt) => {
        bot.position.y = 0.4 + Math.sin(performance.now() / 320) * 0.25;
        if (gate.open && gate.clearT < 1.2) {
          gate.clearT += dt;
          const k = Math.max(0.01, 1 - gate.clearT / 1.0);
          obs.scale.setScalar(k);
          obs.visible = k > 0.05;
        }
      });
    } else if (kind === 'math') {
      // 20 以内趣味加减法能量补给站
      const g = model((b) => {
        [-1, 1].forEach((s) => b.cyl('y', 0.26, 6.4, 0xffd166, 0, 3.2, s * (W - 0.5), { ink: 0.04 }));
        b.box(1.6, 1.4, W * 2, 0x4ecdc4, 0, 6.5, 0, { r: 0.2, ink: 0.05 });
        b.box(1.4, 1.2, 1.4, 0xffb703, 0, 0.7, 0, { r: 0.16, ink: 0.05 });
      });
      g.position.x = x;
      scene.add(g);
      const gate = { kind: 'math', x: x - 4, open: false };
      gates.push(gate);
    }
  });

  return { gates, blocked: (x) => blocks.some(([a, b]) => x > a && x < b), update: (dt) => { for (const fn of anims) fn(dt); } };
}
