// 公共 3D 道路、风景与基础道具：供赛跑和天气大冒险共用
import * as THREE from 'three';
import { Builder, PAL, cyl, prof, canvasTex } from './kit.js';
import { ART_SKY, ART_PROPS } from './art.js';

export const PERIOD = 128;

export function model(fn) {
  const g = new THREE.Group();
  const b = new Builder('prop', g);
  fn(b);
  b.finish();
  return g;
}

export const flat = (w, d, color, y) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
};

const starPts = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
  const r = i % 2 ? 0.46 : 1;
  return [Math.cos(a) * r, Math.sin(a) * r, 0.1];
});

// 水彩卡片道具：宽度按图片真实宽高比计算，永远不会被拉伸变形
// 脚下的柔和阴影：让立着的画片贴在地上，不会看起来像飘在空中
let blobShadowTex = null;
function getBlobShadowTex() {
  if (!blobShadowTex) {
    blobShadowTex = canvasTex(64, 64, (c) => {
      const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(60,50,40,0.42)');
      gr.addColorStop(1, 'rgba(60,50,40,0)');
      c.fillStyle = gr;
      c.fillRect(0, 0, 64, 64);
    });
  }
  return blobShadowTex;
}

// 绘本画片卡片。billboard=true 时会在每帧转向镜头（见 faceCamera），
// 从路的任何一侧看过去都是正面，不再变成一张侧面的纸片
export function storyCard(key, h, { billboard = false } = {}) {
  const info = ART_PROPS[key];
  const w = h * info.aspect;
  const tex = new THREE.TextureLoader().load(info.url);
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.15, side: THREE.DoubleSide }),
  );
  m.position.y = h / 2 - 0.05;
  if (!billboard) m.rotation.y = -Math.PI / 2;
  g.add(m);
  if (billboard) {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.95, 1.2),
      new THREE.MeshBasicMaterial({ map: getBlobShadowTex(), transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    g.add(shadow);
    g.userData.billboard = true;
  }
  g.userData.hw = w / 2; // 半宽：摆放时用来避免互相重叠
  g.userData.key = key; // 记录画片种类，方便统计与测试
  return g;
}

// 让所有 billboard 卡片的画面始终正对镜头（只绕竖直轴转，不歪、不飘）。
// 卡片组的 rotation.y 可能被摆放时设置过（比如镜像），所以要减掉父级的朝向
const _bbPos = new THREE.Vector3();
export function faceCamera(groups, camera) {
  const cx = camera.position.x;
  const cz = camera.position.z;
  for (const g of groups) {
    const plane = g.children[0];
    if (!plane || !g.userData.billboard) continue;
    g.updateWorldMatrix(true, false);
    g.getWorldPosition(_bbPos);
    const worldYaw = Math.atan2(cx - _bbPos.x, cz - _bbPos.z);
    plane.rotation.y = worldYaw - g.rotation.y;
  }
}

// 整个场景里所有 billboard 画片一起转向镜头（救援中心、修路工地等共用）
export function faceScene(scene, camera) {
  let cards = scene.userData.cards;
  if (!cards) {
    cards = [];
    scene.traverse((o) => { if (o.userData && o.userData.billboard) cards.push(o); });
    scene.userData.cards = cards;
  }
  faceCamera(cards, camera);
}

// 路边找空位：前后 near 米以内的画片左右不能重叠，也不能伸到马路上。
// used 里记着已经占的位置；period 表示这段风景会循环，首尾也要错开
export function findSpot(used, x, z, hw, { inner, near = 11, gap = 0.5, period = 0, max = 60 } = {}) {
  const side = Math.sign(z);
  let a = Math.max(Math.abs(z), inner + hw);
  for (let again = true; again;) {
    again = false;
    for (const u of used) {
      if (u.side !== side) continue;
      let dx = Math.abs(u.x - x);
      if (period) { dx %= period; dx = Math.min(dx, period - dx); }
      if (dx < near && Math.abs(u.a - a) < u.hw + hw + gap - 0.001) { a = u.a + u.hw + hw + gap; again = true; }
    }
    if (a > max) return null;
  }
  return { x, a, hw, side };
}

export function makeBaseProps() {
  return {
    star: model((b) => b.add(prof(starPts, 0.42, { bevel: 0.1 }).rotateY(Math.PI / 2), 0xffc928, { at: [0, 1.5, 0], ink: 0.07 })),
    cone: model((b) => [-1, 0, 1].forEach((i) => {
      b.box(0.95, 0.12, 0.95, PAL.orange, 0, 0.07, i * 1.05, { ink: 0.05 });
      b.add(cyl('y', 0.36, 0.08, 1.2), PAL.orange, { at: [0, 0.7, i * 1.05], ink: 0.05 });
      b.add(cyl('y', 0.29, 0.2, 0.32), PAL.white, { at: [0, 0.74, i * 1.05], ink: 0.02 });
    })),
    barrier: model((b) => {
      [-1.2, 1.2].forEach((z) => {
        b.box(0.16, 1.5, 0.16, PAL.steel, 0, 0.75, z, { ink: 0.04 });
        b.box(1.0, 0.12, 0.2, PAL.dark, 0, 0.06, z, { ink: 0.04 });
      });
      [0.62, 1.2].forEach((y) => {
        b.box(0.16, 0.42, 3.2, PAL.white, 0, y, 0, { ink: 0.05 });
        for (let i = -1; i <= 1; i++) b.box(0.18, 0.4, 0.46, PAL.red, 0, y, i * 1.08, { ink: 0 });
      });
      [-1.2, 1.2].forEach((z) => b.ball(0.17, PAL.amber, 0, 1.66, z, { ink: 0.04, shade: 0 }));
    }),
  };
}

export const DEFAULT_THEME = {
  sceneryType: 'south',
  sky: 0x8fd0f8,
  skyTop: '#4aa3e8',
  skyBot: '#d9f2ff',
  sunColor: '#fff5b8',
  fogNear: 75,
  fogFar: 210,
  ground: 0x76cc66,
  shoulder: 0xf4dfa6,
  road: 0x626b78,
  line: 0xf8fbff,
  hillA: 0x8ebad4,
  hillB: 0xa6cde3,
  leafA: 0x66c466,
  leafB: 0x86d973,
  pine: 0x4fb37c,
  curbA: 0xe6ecf2,
  curbB: 0xd5dfe8,
  archText: '终  点',
};

export function buildRoadScene({
  lanes = 4,
  laneWidth = 4.6,
  goal = 820,
  theme = DEFAULT_THEME,
  showStartLine = true,
  lanterns = false,
  storybook = false,
} = {}) {
  const th = { ...DEFAULT_THEME, ...theme };
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(th.sky);
  scene.fog = new THREE.Fog(th.sky, th.fogNear, th.fogFar);

  const camera = new THREE.PerspectiveCamera(56, 1, 0.5, 400);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 1.7));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 70 });
  scene.add(sun, sun.target);

  const follow = new THREE.Group();
  const roadW = laneWidth * lanes + 1.4;
  const half = (lanes * laneWidth) / 2;
  const imgTex = (url) => {
    const t = new THREE.TextureLoader().load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  if (storybook) {
    // 柔和干净的水彩底面：无高频重复条纹，跑起来不晃眼、不头晕
    const paperGround = canvasTex(512, 512, (c) => {
      const g = c.createLinearGradient(0, 0, 512, 0);
      // 南方主题取效果图里的鼠尾草黄绿草地色，不再用饱和深绿
      const base = new THREE.Color(th.sceneryType === 'south' ? 0xe4e3b8 : th.ground);
      const soft = base.clone().lerp(new THREE.Color(0xfff9ee), 0.14);
      g.addColorStop(0, '#' + base.getHexString());
      g.addColorStop(0.5, '#' + soft.getHexString());
      g.addColorStop(1, '#' + base.getHexString());
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 512);
    });
    const paperRoad = canvasTex(256, 256, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 256);
      // 路面取效果图里的暖米灰色，和水彩画风统一
      const base = new THREE.Color(0xd9cbb4);
      const mid = base.clone().lerp(new THREE.Color(0xfff6e8), 0.08);
      g.addColorStop(0, '#' + base.getHexString());
      g.addColorStop(0.5, '#' + mid.getHexString());
      g.addColorStop(1, '#' + base.getHexString());
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 256);
    });
    const mk = (w, d, map, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map }));
      m.rotation.x = -Math.PI / 2; m.position.y = y; return m;
    };
    follow.add(
      mk(520, 420, paperGround, -0.06),
      flat(520, roadW + 1.8, th.shoulder, -0.04),
      mk(520, roadW, paperRoad, -0.02),
    );
  } else {
    follow.add(
      flat(520, 420, th.ground, -0.06),
      flat(520, roadW + 1.8, th.shoulder, -0.04),
      flat(520, roadW, th.road, -0.02),
    );
  }
  [-1, 1].forEach((k) => {
    const m = flat(520, 0.24, th.line, -0.008);
    m.position.z = k * (half + 0.2);
    follow.add(m);
  });
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 60),
    new THREE.ShadowMaterial({ color: 0x141a28, opacity: 0.4, depthWrite: false }),
  );
  shade.rotation.x = -Math.PI / 2;
  shade.renderOrder = 1;
  shade.receiveShadow = true;
  follow.add(shade);

  if (storybook) {
    const skyKey = th.skyArt || (th.sceneryType === 'snow' ? 'snow' : th.sceneryType === 'north' ? 'sand' : 'hills');
    scene.userData.skyArt = skyKey; // 记录本场景用的天空画，方便调试与测试
    const skyPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 210),
      new THREE.MeshBasicMaterial({ map: imgTex(ART_SKY[skyKey]), fog: false, depthWrite: false }),
    );
    skyPlane.position.set(245, 58, 0);
    skyPlane.rotation.y = -Math.PI / 2;
    skyPlane.renderOrder = -2;
    follow.add(skyPlane);
  } else {
  // 渐变天空背板 + 柔和发光太阳（简约明媚绘本风）
  const skyTex = canvasTex(64, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, th.skyTop);
    g.addColorStop(0.62, th.skyBot);
    g.addColorStop(1, th.skyBot);
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 256);
  });
  const skyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(540, 220),
    new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false }),
  );
  skyPlane.position.set(250, 72, 0);
  skyPlane.rotation.y = -Math.PI / 2;
  skyPlane.renderOrder = -2;
  follow.add(skyPlane);

  const sunTex = canvasTex(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 22, 128, 128, 124);
    g.addColorStop(0, th.sunColor);
    g.addColorStop(0.32, th.sunColor);
    g.addColorStop(0.45, 'rgba(255,248,200,0.45)');
    g.addColorStop(1, 'rgba(255,248,200,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
  const sunDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(58, 58),
    new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, fog: false, depthWrite: false }),
  );
  sunDisc.position.set(240, 62, 52);
  sunDisc.rotation.y = -Math.PI / 2;
  sunDisc.renderOrder = -1;
  follow.add(sunDisc);

  // 柔和低缓的远山剪影
  [[225, -95, 58, 0.34, th.hillA], [232, -18, 46, 0.3, th.hillB], [222, 58, 64, 0.36, th.hillA], [235, 130, 50, 0.32, th.hillB], [228, -165, 54, 0.32, th.hillB]].forEach(([x, z, r, sy, c]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), new THREE.MeshBasicMaterial({ color: c, fog: false }));
    m.scale.set(0.45, sy, 1.35);
    m.position.set(x, -r * sy * 0.32, z);
    follow.add(m);
  });

  // 简约扁平卡通白云（平底圆顶，轻盈干净）
  const cloudTex = canvasTex(256, 128, (c) => {
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.roundRect(26, 66, 204, 42, 21);
    c.fill();
    [[74, 68, 30], [126, 52, 42], [176, 66, 28]].forEach(([cx, cy, r]) => {
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
    });
  });
  const cloudMat = new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.94, fog: false, depthWrite: false });
  [[185, 36, -64, 24], [205, 48, 12, 30], [175, 32, 72, 22], [215, 52, -118, 32], [195, 40, 125, 26]].forEach(([x, y, z, w]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.5), cloudMat);
    m.position.set(x, y, z);
    m.rotation.y = -Math.PI / 2;
    follow.add(m);
  });
  }
  scene.add(follow);

  // 车道虚线
  const N = 60;
  const dividers = lanes - 1;
  const dash = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(3.4, 0.24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: th.line }),
    N * dividers,
  );
  const mt = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    for (let l = 0; l < dividers; l++) {
      const z = (l - (dividers - 1) / 2) * laneWidth;
      dash.setMatrixAt(i * dividers + l, mt.makeTranslation((i - 8) * 8, -0.008, z));
    }
  }
  dash.frustumCulled = false;
  scene.add(dash);

  // 绘本路边画片：和 storyCard 一样转向镜头、带脚下阴影
  const card = (key, h) => {
    const info = ART_PROPS[key];
    const w = h * info.aspect;
    const g = new THREE.Group();
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: imgTex(info.url), transparent: true, alphaTest: 0.15, side: THREE.DoubleSide }),
    );
    m.position.y = h / 2 - 0.05;
    g.add(m);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.95, 1.2),
      new THREE.MeshBasicMaterial({ map: getBlobShadowTex(), transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    g.add(shadow);
    g.userData.billboard = true;
    g.userData.key = key; // 记录画片种类，方便统计与测试
    g.userData.hw = w / 2;
    return g;
  };
  let tree, pine, windmill, decor, houses, lamp;
  if (storybook) {
    // 8 关因地制宜：每一站的路边树、房子和小景都贴合当地风貌
    const REGION_PROPS = {
      gz: { tree: ['banyan', 8.4], pine: ['palm', 7.6], decor: ['busStop', 3.4], houses: [['cbdTower', 9.4], ['modernShop', 6.6], ['apartment', 8.0]], lamp: ['lampCity', 6.2], far: ['cbdTower', 12.0] },
      nanling: { tree: ['bamboo', 8.0], pine: ['pine', 7.8], decor: ['postbox', 3.2], houses: [['tulou', 7.8], ['house', 6.8], ['tulou', 7.2]] },
      yangtze: { tree: ['willow', 7.6], pine: ['tree', 7.0], decor: ['postbox', 3.3], houses: [['jiangnan', 7.4], ['bakery', 6.2], ['jiangnan', 7.0]] },
      huabei: { tree: ['poplar', 9.2], pine: ['tree', 6.8], decor: ['sunflower', 3.2], houses: [['courtyard', 7.2], ['house', 6.6], ['courtyard', 6.8]] },
      huanghuai: { tree: ['poplar', 8.6], pine: ['tree', 7.0], decor: ['sunflower', 3.5], houses: [['silo', 7.4], ['house', 6.6], ['bakery', 6.2]] },
      shanhaiguan: { tree: ['snowPine', 7.6], pine: ['birch', 8.0], decor: ['snowman', 3.4], houses: [['snowHouse', 6.8], ['courtyard', 6.8], ['snowHouse', 6.4]] },
      dongbei: { tree: ['snowPine', 7.8], pine: ['snowPine', 8.4], decor: ['snowman', 3.6], houses: [['snowHouse', 7.2], ['snowHouse', 6.5], ['snowHouse', 7.0]] },
      forest: { tree: ['birch', 8.6], pine: ['snowPine', 8.4], decor: ['snowman', 3.2], houses: [['station', 6.8], ['snowHouse', 6.4], ['station', 7.0]] },
      // 广州三景各自一套全新的路边风物（房屋 / 路灯 / 树木 / 小装饰 / 远景都按场景换）
      // 广州塔：现代 CBD——玻璃高楼、公寓、街边小店；大榕树+棕榈；带花篮的现代路灯；公交站牌
      // 西关：西关大屋、茶楼、骑楼；大榕树+竹子；宫灯街灯；大茶壶；远处花塔
      // 白云山：索道站房、山间木屋、山顶凉亭；迎客松；石灯笼；登山路标
      gz_arcade: { tree: ['banyan', 8.8], pine: ['bamboo', 7.4], decor: ['teapot', 2.8], houses: [['teahouse', 7.2], ['xiguan', 7.4], ['arcade', 8.6]], lamp: ['lampLantern', 5.8], far: ['pagoda', 9.0] },
      gz_baiyun: { tree: ['cloudPine', 8.8], pine: ['pine', 7.8], decor: ['signpost', 3.4], houses: [['cableStation', 8.4], ['mountainHut', 7.2], ['hillPavilion', 7.4]], lamp: ['lampStone', 5.8], far: ['cloudPine', 11.5] },
      // 其余 7 城各自补到 3 个场景，每个场景一套房屋 / 路灯 / 树 / 小装饰 / 远景
      nanling_terrace: { tree: ['bamboo', 8.2], pine: ['cloudPine', 7.4], decor: ['teabasket', 3.0], houses: [['terraceHouse', 7.6], ['tulou', 7.6], ['house', 6.6]], lamp: ['lampLantern', 5.6], far: ['cloudPine', 11] },
      nanling_gully: { tree: ['cloudPine', 8.4], pine: ['pine', 7.8], decor: ['signpost', 3.2], houses: [['stiltHouse', 7.6], ['mountainHut', 7.0], ['tulou', 7.4]], lamp: ['lampWood', 6.0], far: ['baiyun', 10.5] },
      yangtze_bridge: { tree: ['willow', 7.8], pine: ['palm', 7.4], decor: ['busStop', 3.2], houses: [['dockHouse', 7.2], ['jiangnan', 7.2], ['modernShop', 6.4]], lamp: ['lampCity', 6.0], far: ['bridgePylon', 14] },
      yangtze_water: { tree: ['willow', 8.2], pine: ['bamboo', 7.4], decor: ['teapot', 2.8], houses: [['boatHouse', 7.2], ['jiangnan', 7.2], ['teahouse', 7.0]], lamp: ['lampLantern', 5.8], far: ['stoneBridge', 11.5] },
      huabei_wheat: { tree: ['poplar', 8.6], pine: ['tree', 6.8], decor: ['sunflower', 3.2], houses: [['barn', 7.4], ['farmHouse', 7.0], ['silo', 7.4]], lamp: ['lampFarm', 6.0], far: ['windmill', 11.5] },
      huabei_wall: { tree: ['poplar', 8.8], pine: ['tree', 7.0], decor: ['postbox', 3.2], houses: [['hutongGate', 7.2], ['courtyard', 7.2], ['house', 6.6]], lamp: ['lampPalace', 5.8], far: ['cityWall', 12] },
      huanghuai_peony: { tree: ['poplar', 8.4], pine: ['tree', 6.8], decor: ['peonyBed', 2.6], houses: [['flowerShop', 7.0], ['bakery', 6.4], ['courtyard', 6.8]], lamp: ['lampFlower', 5.8], far: ['pagoda', 10.5] },
      huanghuai_orchard: { tree: ['fruitTree', 8.4], pine: ['poplar', 8.4], decor: ['sunflower', 3.0], houses: [['orchardHouse', 7.2], ['house', 6.8], ['silo', 7.4]], lamp: ['lampOrchard', 5.8], far: ['windmill', 11.5] },
      shanhaiguan_sea: { tree: ['snowPine', 7.8], pine: ['birch', 8.0], decor: ['snowman', 3.4], houses: [['fisherHut', 7.0], ['snowHouse', 6.8], ['courtyard', 6.8]], lamp: ['lampHarbor', 6.0], far: ['lighthouse', 13] },
      shanhaiguan_town: { tree: ['snowPine', 7.8], pine: ['birch', 7.8], decor: ['postbox', 3.2], houses: [['oldShop', 7.0], ['snowHouse', 6.8], ['courtyard', 6.8]], lamp: ['lampRed', 6.0], far: ['passGate', 11] },
      dongbei_snow: { tree: ['snowPine', 7.6], pine: ['birch', 7.8], decor: ['snowman', 3.5], houses: [['snowMushroom', 7.2], ['woodCabin', 7.0], ['snowHouse', 6.8]], lamp: ['lampRed', 5.8], far: ['snowMushroom', 11] },
      dongbei_ice: { tree: ['snowPine', 7.8], pine: ['birch', 7.6], decor: ['snowman', 3.4], houses: [['snowHouse', 7.2], ['woodCabin', 7.0], ['railCabin', 7.0]], lamp: ['iceLamp', 5.8], far: ['iceCastle', 13] },
      forest_train: { tree: ['birch', 8.6], pine: ['snowPine', 8.4], decor: ['postbox', 3.2], houses: [['railCabin', 7.0], ['station', 6.8], ['snowHouse', 6.6]], lamp: ['lampWood', 6.0], far: ['steamLoco', 10.5] },
      forest_deer: { tree: ['birch', 8.6], pine: ['snowPine', 8.2], decor: ['deer', 3.0], houses: [['lavvu', 7.4], ['railCabin', 7.0], ['snowHouse', 6.6]], lamp: ['lampStone', 5.8], far: ['totem', 9] },
    };
    const rp = REGION_PROPS[th.region] || (th.sceneryType === 'snow' ? REGION_PROPS.dongbei : REGION_PROPS.gz);
    tree = card(...rp.tree);
    pine = card(...rp.pine);
    decor = card(...rp.decor);
    houses = rp.houses.map(([k, h]) => card(k, h));
    windmill = card(...(rp.far || ['windmill', 11.5])); // 远景（广州各景换成高楼/花塔/高山松）
    lamp = card(...(rp.lamp || ['lamp', 5.8])); // 每个场景自己的路灯
  } else {
  // 路边风景（简约明媚插画风：柔和配色 + 极轻描边，不脏不笨重）
  const trunkColor = th.sceneryType === 'snow' ? 0xf2f6fa : 0xb5845a;
  tree = model((b) => {
    b.cyl('y', 0.24, 2.2, trunkColor, 0, 1.1, 0, { ink: 0.02, shade: 0.06 });
    b.ball(1.55, th.leafA, 0, 3.2, 0, { ink: 0.025, shade: 0.06 });
    b.ball(1.15, th.leafB, 0.45, 4.1, 0.3, { ink: 0.02, shade: 0.04 });
    b.ball(0.95, th.leafB, -0.55, 3.8, -0.25, { ink: 0.02, shade: 0.04 });
  });
  pine = model((b) => {
    b.cyl('y', 0.22, 1.4, 0xb5845a, 0, 0.7, 0, { ink: 0.02, shade: 0.06 });
    [[1.65, 2.1, 2.1], [1.28, 1.9, 3.45], [0.85, 1.7, 4.65]].forEach(([r, h, y]) =>
      b.add(cyl('y', r, 0.08, h), th.pine, { at: [0, y, 0], ink: 0.022, shade: 0.06 }));
  });
  windmill = model((b) => {
    b.add(cyl('y', 0.45, 0.18, 11.5), 0xf8fbff, { at: [0, 5.75, 0], ink: 0.025, shade: 0.05 });
    b.ball(0.36, 0xff8a65, 0, 11.5, 0.22, { ink: 0.02, shade: 0 });
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + 0.3;
      b.box(0.28, 3.5, 0.1, 0xffffff, Math.cos(a) * 1.85, 11.5 + Math.sin(a) * 1.85, 0.4, { r: 0.04, rot: [0, 0, a - Math.PI / 2], ink: 0.02, shade: 0 });
    }
  });
  decor = th.sceneryType === 'snow'
    ? model((b) => { // 简约小雪人
      b.ball(0.85, 0xffffff, 0, 0.8, 0, { ink: 0.025, shade: 0.05 });
      b.ball(0.58, 0xffffff, 0, 1.95, 0, { ink: 0.025, shade: 0.05 });
      b.box(0.95, 0.18, 0.95, 0xff7b7b, 0, 1.48, 0, { r: 0.07, ink: 0.015, shade: 0 });
      b.add(cyl('y', 0.42, 0.3, 0.48), 0x6ec6f5, { at: [0, 2.52, 0], ink: 0.018, shade: 0 });
    })
    : th.sceneryType === 'north'
      ? model((b) => { // 明亮麦草垛
        b.cyl('x', 0.9, 1.75, 0xf2c85b, 0, 0.9, 0, { ink: 0.025, shade: 0.06 });
        b.cyl('x', 0.75, 1.45, 0xf7d87c, 0, 1.95, 0.15, { ink: 0.02, shade: 0.05 });
      })
      : model((b) => { // 清新草丛与小花
        b.ball(0.65, 0x5ec45e, 0, 0.38, 0, { ink: 0.018, shade: 0.04 });
        b.ball(0.45, 0x76d66b, 0.45, 0.28, 0.22, { ink: 0.015, shade: 0.04 });
        b.ball(0.18, 0xffffff, -0.35, 0.72, 0.25, { ink: 0, shade: 0 });
        b.ball(0.18, 0xffe46b, 0.28, 0.76, -0.1, { ink: 0, shade: 0 });
        b.ball(0.16, 0xffa6b8, 0.05, 0.86, 0.3, { ink: 0, shade: 0 });
      });
  const house = (c, roof) => model((b) => {
    b.box(4.8, 3.3, 4.8, c, 0, 1.65, 0, { r: 0.12, ink: 0.028, shade: 0.05 });
    b.add(prof([[-2.9, 3.2], [0, 5.4], [2.9, 3.2]], 5.4), roof, { ink: 0.028, shade: 0.06 });
    b.box(0.16, 1.65, 0.95, 0xc99363, -2.42, 0.82, 0, { r: 0.04, ink: 0.018, shade: 0 });
    [-1.45, 1.45].forEach((z) => b.box(0.16, 0.9, 0.9, 0xc7eeff, -2.42, 1.95, z, { r: 0.04, ink: 0.018, shade: 0 }));
  });
  lamp = model((b) => {
    b.cyl('y', 0.09, 5.6, 0x8594a6, 0, 2.8, 0, { ink: 0.018, shade: 0.05 });
    b.box(0.2, 0.14, 1.4, 0x8594a6, 0, 5.6, 0.65, { r: 0.04, ink: 0.016, shade: 0.05 });
    b.ball(lanterns ? 0.42 : 0.26, lanterns ? 0xff6b6b : 0xfff0a8, 0, lanterns ? 5.22 : 5.46, 1.25, { ink: 0.018, shade: 0 });
  });
  houses = [house(0xfff9ee, 0xff8a65), house(0xf2fbff, 0x6ec6f5), house(0xfff4e6, 0x6fd39b)];
  }
  const edge = half + 2.2;
  // 绘本模式：先算好一整段的摆放位置，两段循环共用
  const spots = [];
  const plan = [];
  if (storybook) {
    const inner = edge - 0.9;
    const want = (m, x, z, k = 1, ry = 0) => {
      const s = findSpot(spots, x, z, m.userData.hw * k, { inner, period: PERIOD, max: 46 });
      if (!s) return;
      spots.push(s);
      plan.push([m, x, s.a * s.side, k, ry]);
    };
    // 先放靠路边的小东西，再放房子，最后用树填空
    for (let i = 0; i < 4; i++) { want(lamp, i * 32 + 4, -edge); want(lamp, i * 32 + 20, edge, 1, Math.PI); }
    [-1, 1].forEach((k) => {
      const o = k > 0 ? 16 : 0;
      for (let i = 0; i < 4; i++) want(decor, i * 32 + 18 + o, k * edge, 0.9);
      for (let i = 0; i < 4; i++) want(houses[(i + (k > 0 ? 1 : 0)) % 3], i * 32 + 11 + o, k * (edge + 6));
      for (let i = 0; i < 4; i++) { want(tree, i * 32 + 26 + o, k * (edge + 3), 0.95 + (i % 3) * 0.1); want(i % 2 ? tree : pine, i * 32 + 2 + o, k * (edge + 5), 0.9 + (i % 2) * 0.14); }
      for (let i = 0; i < 2; i++) want(windmill, i * 64 + 34 + o, k * (edge + 20));
      for (let i = 0; i < 4; i++) want(i % 2 ? pine : tree, i * 32 + 20 + o, k * (edge + 17), 1.15);
    });
  }
  const scenery = [0, 1].map(() => {
    const g = new THREE.Group();
    const put = (m, x, z, k = 1, ry = 0) => {
      const c = m.clone();
      c.position.set(x, 0, z);
      c.scale.setScalar(k);
      c.rotation.y = ry;
      g.add(c);
    };
    plan.forEach((p) => put(...p));
    if (!storybook) for (let i = 0; i < 8; i++) {
      [-1, 1].forEach((k) => {
        const x = i * 16 + (k > 0 ? 6 : 0);
        const kind = (i * 2 + (k > 0 ? 1 : 0)) % 5;
        if (kind === 3) put(houses[(i + (k > 0 ? 1 : 0)) % 3], x, k * (edge + 7.2));
        else put(kind % 2 ? pine : tree, x, k * (edge + 3.4 + ((i * 7) % 5)), 0.85 + ((i * 3) % 4) * 0.12);
        if (i % 2 === 0) put(decor, x + 5, k * (edge + 2.0), 0.9);
        if (i % 4 === 1) put(windmill, x + 10, k * (edge + 20), 1.0, (k > 0 ? Math.PI * 0.85 : 0.25));
        else put(tree, x + 8, k * (edge + 14 + ((i * 5) % 7)), 1.15);
      });
    }
    if (!storybook) for (let i = 0; i < 4; i++) {
      put(lamp, i * 32 + 4, -edge, 1, 0);
      put(lamp, i * 32 + 20, edge, 1, Math.PI);
    }
    // 简洁浅灰白路沿石
    const curb = new THREE.InstancedMesh(new THREE.BoxGeometry(1.94, 0.2, 0.48), new THREE.MeshBasicMaterial(), PERIOD);
    for (let i = 0; i < PERIOD; i++) {
      curb.setMatrixAt(i, mt.makeTranslation((i >> 1) * 2 + 1, 0.04, (i & 1 ? 1 : -1) * (half + 0.95)));
      curb.setColorAt(i, new THREE.Color((i >> 1) % 2 ? th.curbA : th.curbB));
    }
    g.add(curb);
    scene.add(g);
    return g;
  });

  // 起点线、终点拱门
  const checker = canvasTex(512, 64, (x) => {
    for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) {
      x.fillStyle = (i + j) % 2 ? '#fff' : '#17161d';
      x.fillRect(i * 16, j * 16, 16, 16);
    }
  });
  const line = (x) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(laneWidth * lanes, 2.2), new THREE.MeshBasicMaterial({ map: checker }));
    m.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    m.position.set(x, -0.004, 0);
    scene.add(m);
  };
  if (showStartLine) line(1.6);
  line(goal);

  const W = half + 1.6;
  const arch = model((b) => {
    [-1, 1].forEach((k) => {
      b.box(1, 9, 1, PAL.red, 0, 4.5, k * W, { ink: 0.1 });
      b.ball(0.8, PAL.yellow, 0, 9.4, k * W, { ink: 0.1 });
    });
    b.box(1, 2.6, W * 2, PAL.yellow, 0, 8, 0, { ink: 0.1 });
  });
  const sign = canvasTex(1024, 160, (x) => {
    x.fillStyle = '#17161d';
    x.font = '900 130px "Yuanti SC", "PingFang SC", "Noto Sans CJK SC", sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(th.archText, 512, 84);
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.2), new THREE.MeshBasicMaterial({ map: sign, transparent: true }));
  face.rotation.y = -Math.PI / 2;
  face.position.set(-0.56, 8, 0);
  arch.add(face);
  const rear = face.clone();
  rear.rotation.y = Math.PI / 2;
  rear.position.x = 0.56;
  arch.add(rear);
  arch.position.x = goal;
  scene.add(arch);

  const updateScroll = (x) => {
    follow.position.x = x + 60;
    shade.position.x = -60;
    dash.position.x = Math.floor(x / 8) * 8;
    const base = Math.floor((x - 30) / PERIOD);
    scenery.forEach((g, i) => { g.position.x = (base + i) * PERIOD; });
    sun.position.set(x - 6, 26, 9);
    sun.target.position.set(x, 0, 0);
  };

  return { scene, camera, sun, follow, shade, dash, scenery, spots, arch, updateScroll };
}

/* ---------- 点哪条车道就去哪条：把手指位置换算成车道 ---------- */
const tapRay = new THREE.Raycaster();
export function laneAt(cam, cx, cy, zs, x) {
  const w = window.innerWidth;
  const nearest = (f) => zs.reduce((a, z, i) => (f(z) < f(zs[a]) ? i : a), 0);
  tapRay.setFromCamera(new THREE.Vector2((cx / w) * 2 - 1, 1 - (cy / window.innerHeight) * 2), cam);
  const { origin: o, direction: d } = tapRay.ray;
  if (d.y < -0.01) {
    const t = -o.y / d.y;
    if (o.x + d.x * t < x + 70) return nearest((z) => Math.abs(z - o.z - d.z * t));
  }
  // 点到天空或很远的地方：按左右位置找最近的车道
  const v = new THREE.Vector3();
  return nearest((z) => Math.abs(((v.set(x + 18, 0, z).project(cam).x + 1) / 2) * w - cx));
}

// 点中车道后，地上亮一个小圆圈
export function makeTapRing() {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(1.0, 1.5, 36).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0, depthWrite: false }),
  );
  m.position.y = 0.03;
  m.renderOrder = 3;
  m.visible = false;
  let life = 0;
  m.userData = {
    show: (z) => { life = 0.7; m.position.z = z; },
    update: (dt, x) => {
      life = Math.max(0, life - dt);
      m.visible = life > 0;
      m.position.x = x + 11;
      m.material.opacity = life;
      m.scale.setScalar(1.3 - life * 0.5);
    },
  };
  return m;
}
