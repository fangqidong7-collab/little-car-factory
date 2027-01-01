// 车车小镇：10 米一格的网格地图，房子、马路、停车楼都在格子上；盖房子、修马路都是工程车接力。没有倒计时，也不会失败。
import * as THREE from 'three';
import { VEHICLES } from './vehicles.js';
import { setStorybookStyle, canvasTex } from './kit.js';
import { account, addStars, spendStars, addHouse, isHouseUnlocked, paintHouse, houseFacing, NEW_HOUSE_STARS, NEW_LOT_STARS, HOUSE_BUILD_STARS, PAINT_STARS, DECOR_STARS, isCarUnlocked, carPrice, unlockCar, isBumpy, moveHouse, flattenLot, houseAt, gridCode, isRoad, isLot, addLot, addRoad, townRoadPrice, cellKey, CELL, inGrid, isFactoryGround, isOrderShopCell } from './account.js';
import { canDrive, brokenParts } from './fleet.js';
import { say, hush, sfx, bgm, talk, isMuted } from './audio.js';
import { storyCard, faceCamera } from './road.js';
import { PIT, PATH, ROOFS, WALLS, DECORS, HOUSES, HOUSE_ORDER, CIVIC_HOUSE_ORDER, defaultRoof, SLAB, residents, piecesOf, roofPiece, extras, fullHouse, yardPath, dashFrame, sandHeap, scoopHeap, gravelHeaps, buildYard, buildTown, makePath, lotPad, lotSign, farmPlot, parkingTower, fillTower, roadTile, TOWER_AT } from './siteProps.js';
import { RoadWork, HELPERS, NOT, SELF, mix } from './roadWork.js';
import { snapshot } from './snap.js';
import { farm, farmReady, farmPickable, farmClaim, farmExpand, farmNeighbors, townWeather, setTownWeather, weatherAutoStep } from './farmData.js';
import { FARM_PLOT_STARS, FARM_INITIAL_PLOTS, FARM_UNITS_PER_PLOT, FARM_MAX_PLOTS } from '../farm/config.js';
import { buildKnowledgeShopModel } from './knowledgeShop.js';
import { buildOrderShops, buildDeliveryTruck } from './orderShops.js';
import { SHOPS, active as activeOrder, pickCallType, startCall, openSheet, openLoad, collectAll, progress, onGo, onDeliver, onOrderChange, markDelivered, statusText } from './orders.js';
import { HQ_NAMES, ensureHQ, grantBadges, hqHouse, openRescueBook, rescueBookOpen, closeRescueBook, rescueProgress, toastRescueBadges } from './rescueBook.js';

const $ = (s) => document.querySelector(s);
const { lerp, clamp, smoothstep } = THREE.MathUtils;
const TASK_STARS = 1; // 每完成一个工程任务拿 1 颗星，盖房和修路的小额回哺
const HINT_AFTER = 5; // 几秒没动就用小手演示一次
const MAX_CRUISE = 5; // 小镇里同时逛街的车最多几辆
const CAR_GAP = 14; // 上路时和已有车至少隔这么远
const LANE_OFF = 1.35; // 靠右行驶的车道偏移（米）
const U_TURN_WAIT = 0.55; // 死路掉头先原地转身，不倒车
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const dirYaw = (dx, dz) => dx > 0 ? 0 : dx < 0 ? Math.PI : dz > 0 ? -Math.PI / 2 : Math.PI / 2;
const RING_BUILT = 1.5; // 房子刚盖好，回到地图很快就有电话
const RING_OPEN = 12; // 再来小镇，先让孩子看一看
const RING_AGAIN = 45; // 刚帮完忙，歇久一点
const LANE_Z = -1; // 盖房子时铲车和自卸车装沙石的车道
const ZOOM_MIN = 0.5; // 镜头能凑多近（数字越小越近）
const ZOOM_MAX = 2.2; // 镜头能拉多远
const PAN_X = [-70 * CELL, 70 * CELL]; // 全屏拖动的地图边界
const PAN_Z = [-40 * CELL, 40 * CELL];
const hash2 = (x, z) => { let n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return Math.abs(n ^ (n >>> 16)); };

// 整张地图的默认视野：把车车工厂（停车楼）和已经建好的房子放在画面中间；还没有房子时带上十字路口
function townView() {
  const aspect = Math.max(0.6, window.innerWidth / Math.max(1, window.innerHeight));
  let minX = TOWER_AT[0] - 6, maxX = TOWER_AT[0] + 6, minZ = TOWER_AT[1] - 5, maxZ = TOWER_AT[1] + 5;
  const put = (x, z, r) => { minX = Math.min(minX, x - r); maxX = Math.max(maxX, x + r); minZ = Math.min(minZ, z - r); maxZ = Math.max(maxZ, z + r); };
  if (account.builtHouses.length) account.builtHouses.forEach((h) => put(h.gx * CELL, h.gz * CELL, 5));
  else put(0, 0, 5); // 还没有房子：十字路口一起框进来
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const w = maxX - minX + 14, d = maxZ - minZ + 18;
  // zoom 为 1 时，镜头大约能看到横向 33.4 米（乘屏幕宽高比）、纵深 68 米
  const zoom = clamp(Math.max(1, w / (33.4 * aspect), d / 68), ZOOM_MIN, ZOOM_MAX);
  return { x: clamp(cx, PAN_X[0], PAN_X[1]), z: clamp(cz + 2, PAN_Z[0], PAN_Z[1]), zoom };
}

const TEXT = {
  dig: '点一点发光的泥土，挖三大勺！',
  dump: '按住大按钮，让石头滑下去！',
  doze: '手指左右滑一滑，把石头推平！',
  pour: '按住大按钮，把水泥浇进去！',
  roll: '用手指拉着压路机，向前走一走！',
  lift: '把墙壁拉到虚线框里！',
  lift2: '再装门和窗户，放到一样的框里！',
  color: '屋顶要什么颜色？选一个你喜欢的！',
  lift3: '最后装屋顶，拉到最上面！',
};

export class Site {
  constructor({ renderer, canvas, rigOf, photos, onFactory, onTask, onRepair, openRescue, onShop, onDelivery, onFarm }) {
    Object.assign(this, { renderer, canvas, rigOf, photos, onFactory, onTask, onRepair, openRescue, onShop, onDelivery, onFarm });
    this.active = false;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.5, 220);
    this.look = new THREE.Vector3(0, 1.6, 0);
    this.eye = new THREE.Vector3(5, 10.5, 25);
    this.scene = buildYard();
    this.map = buildTown();
    this.tower = parkingTower();
    this.map.add(this.tower);
    // 知识小铺：固定在路口西南角的一块空地上（(gx,gz)=(-2,-2)），点它可以进去看词卡、徽章和布置
    this.shop = buildKnowledgeShopModel();
    this.shop.position.set(-2 * CELL, 0, -2 * CELL);
    this.map.add(this.shop);
    // 搬房子时的落点高亮框：绿色能放、红色不能放
    this.moveMark = new THREE.Mesh(
      new THREE.PlaneGeometry(CELL * 0.94, CELL * 0.94),
      new THREE.MeshBasicMaterial({ color: 0x62d98a, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.moveMark.rotation.x = -Math.PI / 2;
    this.moveMark.position.y = 0.08;
    this.moveMark.visible = false;
    this.map.add(this.moveMark);
    // 供货委托的三处固定店铺：水果店、面包店、镇上货站；门口堆货和亮灯会随委托进度变化
    this.orderShops = buildOrderShops();
    Object.values(this.orderShops).forEach((s) => this.map.add(s));
    this.delivery = null; // 送货车沿街开到店门口的动画
    // 救援总局门前的金色徽章：图鉴和勋章册就收在这栋楼里
    this.hqMark = new THREE.Sprite(new THREE.SpriteMaterial({
      map: canvasTex(256, 256, (c) => {
        c.beginPath(); c.arc(128, 128, 108, 0, 7); c.fillStyle = '#ffd24c'; c.fill();
        c.lineWidth = 14; c.strokeStyle = '#17161d'; c.stroke();
        c.font = '900 116px "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#17161d'; c.fillText('★', 128, 138);
      }),
      transparent: true, depthTest: false,
    }));
    this.hqMark.scale.set(2.6, 2.6, 1);
    this.hqMark.visible = false;
    this.map.add(this.hqMark);
    this.syncHQ();
    this.syncOrderShops();
    onOrderChange(() => this.syncOrderShops());
    this.carTex = new Map();
    this.blocks = new Map(); // 当前摆在镜头附近的地块（按格子）
    this.dirty = new Set(); // 需要重摆的格子
    this.billboards = []; // 地图上的 billboard 画片（树、小动物），每帧转向镜头
    this.hintMats = {};
    this.hintGroup = null;
    this.hintKey = '';
    this.mode = null; // null | 'lot' 选新地块 | 'road' 选修路 | 'farmClaim' 首次圈农场 | 'farmExpand' 拓宽农场
    this.roadPick = null;
    this.farmPickKeys = []; // 首次申请时已选的相邻地块
    this.farmMovePending = null; // 拓宽时遇到房子，先把房子搬走
    this.farmConfirm = null;
    this.roadJob = null;
    this.px = this.pxTo = 0;
    this.pz = this.pzTo = 0;
    this.zoom = 1;
    this.zoomTo = 1;
    this.yaw = this.yawTo = 0; // 小镇视角绕注视点旋转的角度
    this.pointers = new Map(); // 双指扭转旋转 / 捏合缩放
    this.pinch = null;
    this.moving = false;
    this.turn = Math.floor(Math.random() * VEHICLES.length); // 轮到哪辆车上路
    this.traffic = [];
    this.icons = {};
    this.town = new THREE.Group();
    this.scene.add(this.town);
    this.bits = [];
    this.cars = {};
    this.weather = townWeather();
    this.ray = new THREE.Raycaster();
    this.all = { roll: this.roll(), dig: this.dig(), load: this.load(), dump: this.dump(), doze: this.doze(), pour: this.pour(), lift: this.lift() };
    this.steps = [];
    this.at = -1;
    this.lot = null;
    this.thanks = 0;
    this.bind();
  }

  bind() {
    const at = (e) => [e.clientX, e.clientY];
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.active && this.phase === 'map') {
        this.pointers.set(e.pointerId, at(e));
        if (this.pointers.size >= 2) { this.cancelCarry(); this.finger = null; this.pinch = this.pinchStart(); }
        else this.mapDown(e.pointerId, ...at(e));
        return;
      }
      if (!this.active || this.phase !== 'play') return;
      this.finger = e.pointerId;
      this.touch();
      this.step.down?.(...at(e));
    });
    window.addEventListener('pointermove', (e) => {
      if (this.active && this.phase === 'map') {
        if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, at(e));
        if (this.pointers.size >= 2 && this.pinch) { this.mapPinch(); return; }
        if (this.finger === e.pointerId) this.mapMove(...at(e));
        return;
      }
      if (!this.active || this.finger !== e.pointerId || this.phase !== 'play') return;
      this.touch();
      this.step.move?.(...at(e));
    });
    const up = (e) => {
      if (!this.active) return;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      this.holding = false;
      $('#siteHold').classList.remove('on');
      if (this.finger !== e.pointerId) return;
      this.finger = null;
      if (this.phase === 'map') { this.mapUp(...at(e), e.type === 'pointercancel'); return; }
      if (this.phase === 'play') this.step.up?.(...at(e));
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    const hold = $('#siteHold');
    hold.addEventListener('pointerdown', () => { if (this.phase === 'play' || this.phase === 'road') { this.holding = true; this.touch(); hold.classList.add('on'); } });
    hold.addEventListener('contextmenu', (e) => e.preventDefault()); // 长按不弹系统菜单
    this.canvas.addEventListener('wheel', (e) => {
      if (!this.active || this.phase !== 'map' || !$('#sitePick').hidden || !$('#siteChoose').hidden || !$('#siteDress').hidden || !$('#siteLock').hidden || !$('#siteRoadBox').hidden || !$('#siteLotBox').hidden || !$('#siteHouseBox').hidden || !$('#siteFarmBox').hidden) return;
      e.preventDefault();
      this.zoomTo = clamp(this.zoomTo * (e.deltaY > 0 ? 1.1 : 0.9), ZOOM_MIN, ZOOM_MAX);
    }, { passive: false });
    $('#siteExit').onclick = () => { if (this.phase === 'map' || this.phase === 'road') this.close(); else this.openMap(); };
    $('#siteQuit').onclick = () => { this.close(); this.onFactory(); };
    $('#siteTask').onclick = () => { sfx.ding(); this.onTask(); }; // 先问去哪儿，小镇停在后面
    $('#siteMore').onclick = () => this.openMap(false, true);
    $('#sitePhone').onclick = () => this.answer();
    $('#siteShop').onclick = () => { sfx.click(); this.onShop?.(); };
    $('#siteHQ').onclick = () => {
      sfx.ding();
      this.touch();
      const h = hqHouse();
      this.openRescueBookFrom(h ? { gx: h.gx, gz: h.gz } : null);
    };
    $('#siteOrder').onclick = () => {
      sfx.ding();
      const o = activeOrder();
      this.onDelivery?.({
        shop: o?.shop || (Math.random() < 0.5 ? 'fruit' : 'bakery'),
        stage: o && progress().done ? 'load' : 'ask',
      });
    };
    onGo((act) => {
      if (act === 'fruit') this.onTask?.('fruit');
      else if (act === 'adventure') this.onTask?.('adventure');
      else if (act === 'depot') {
        const o = activeOrder();
        if (o && o.shop === 'bakery') {
          collectAll();
          this.say('ord_depot_tip', '原料领好啦，照着供货单搬上车吧！', null);
          openLoad();
        } else openSheet();
      }
    });
    onDeliver((shop) => this.startDelivery(shop || activeOrder()?.shop || 'fruit'));
    // 工具栏：点亮能扩张的格子，让孩子自己选
    $('#siteAdd').onclick = () => { sfx.pop(); this.beginAdd('lot'); };
    $('#siteRoad').onclick = () => { sfx.pop(); this.beginAdd('road'); };
    // 视角控件：罗盘展开/收起旋转三连，选完或点空白处自动收起
    const camBtn = $('#siteCamBtn');
    const popRot = $('#siteZoomBar .popRot');
    this.closeRot = () => { popRot.hidden = true; camBtn.setAttribute('aria-expanded', 'false'); };
    camBtn.onclick = () => {
      const open = popRot.hidden;
      popRot.hidden = !open;
      camBtn.setAttribute('aria-expanded', String(open));
      sfx.click();
    };
    document.addEventListener('pointerdown', (e) => {
      if (!popRot.hidden && !$('#siteZoomBar').contains(e.target)) this.closeRot();
    });
    $('#siteZoomIn').onclick = () => { this.zoomTo = clamp(this.zoomTo * 0.8, ZOOM_MIN, ZOOM_MAX); this.touch(); sfx.click(); };
    $('#siteZoomOut').onclick = () => { this.zoomTo = clamp(this.zoomTo * 1.25, ZOOM_MIN, ZOOM_MAX); this.touch(); sfx.click(); };
    $('#siteRotL').onclick = () => { this.yawTo += Math.PI / 4; this.touch(); sfx.click(); this.closeRot(); };
    $('#siteRotR').onclick = () => { this.yawTo -= Math.PI / 4; this.touch(); sfx.click(); this.closeRot(); };
    $('#siteRot0').onclick = () => { this.yawTo = 0; this.touch(); sfx.click(); this.closeRot(); };
    $('#siteMove').onclick = () => {
      const on = !this.moving;
      if (on) this.setMode(null);
      this.setMoving(on);
      sfx.pop();
      if (on) this.say('site_move', '按住房子，拖到你喜欢的地方！', null);
      else this.say('site_map2', '点一块空地，盖一座房子！', null);
    };
    // 选房分组与装扮面板：随时可取消，不必非得盖/装扮
    $('#siteChooseNo').onclick = () => this.closeChoose();
    $('#siteChooseCancel').onclick = () => this.closeChoose();
    $('#siteTabHome').onclick = () => { this.chooseTab = 'home'; sfx.click(); this.renderChoose(); };
    $('#siteTabCivic').onclick = () => { this.chooseTab = 'civic'; sfx.click(); this.renderChoose(); };
    $('#siteDressNo').onclick = () => this.closeDress();
    $('#siteDressDone').onclick = () => this.closeDress();
    $('#siteDressTurn').onclick = () => {
      const h = this.dressCell && houseAt(this.dressCell.gx, this.dressCell.gz);
      if (h) this.dress({ r: (houseFacing(h) + 1) % 4 });
    };
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.active) return;
      if (rescueBookOpen()) closeRescueBook();
      else if (!$('#siteChoose').hidden) this.closeChoose();
      else if (!$('#siteDress').hidden) this.closeDress();
      else if (!$('#siteRoadBox').hidden) { $('#siteRoadBox').hidden = true; this.roadPick = null; sfx.pop(); }
      else if (!$('#siteLotBox').hidden) this.closeLotBox();
      else if (!$('#siteHouseBox').hidden) this.closeHouseBox();
      else if (!$('#siteFarmBox').hidden) this.closeFarmBox();
      else if (this.farmMovePending) this.setMoving(false);
      else if (this.mode) { this.setMode(null); sfx.pop(); }
    });
    // 开新地块确认：花 100 颗星才开地，点 × 或外面都不扣星
    $('#siteLotNo').onclick = () => this.closeLotBox();
    $('#siteLotOk').onclick = () => this.confirmLot();
    // 小镇天气：点一下晴/雨切换，农场顶棚会跟着起作用
    $('#siteWeather').onclick = () => this.toggleWeather();
    // 阳光农场选地：取消与确认
    $('#siteFarmCancel').onclick = () => { this.setMode(null); sfx.pop(); this.touch(); };
    $('#siteFarmNo').onclick = () => this.closeFarmBox();
    $('#siteFarmBack').onclick = () => this.closeFarmBox();
    $('#siteFarmOk').onclick = () => this.confirmFarm();
    // 修路确认：工程车接力 / 直接修好，星星一样按 addRoad 的 50 颗/格扣
    $('#siteRoadNo').onclick = () => { $('#siteRoadBox').hidden = true; this.roadPick = null; sfx.pop(); this.touch(); };
    $('#siteRoadWork').onclick = () => this.confirmRoad(false);
    $('#siteRoadSkip').onclick = () => this.confirmRoad(true);
    // 盖房确认：工程车接力（免费） / 花星星直接盖好
    $('#siteHouseNo').onclick = () => this.closeHouseBox();
    $('#siteHouseWork').onclick = () => this.confirmHouse(false);
    $('#siteHouseSkip').onclick = () => this.confirmHouse(true);
    $('#siteLockNo').onclick = () => { $('#siteLock').hidden = true; };
    $('#siteLockYes').onclick = () => { $('#siteLock').hidden = true; this.lockYes(); };
    $('#siteColors').replaceChildren(...Object.entries(ROOFS).map(([id, r]) => {
      const box = document.createElement('div');
      box.className = 'robotOpt';
      box.dataset.color = id;
      const ear = document.createElement('button');
      ear.className = 'optSay';
      ear.type = 'button';
      ear.textContent = '🔊';
      ear.setAttribute('aria-label', `听 ${r.word}`);
      ear.onclick = () => { this.touch(); this.readColor(id); };
      const pick = document.createElement('button');
      pick.className = 'robotCard';
      pick.type = 'button';
      const roof = document.createElement('i');
      roof.className = `roofPic ${id}`;
      pick.append(roof, r.word);
      pick.onclick = () => this.pickColor(id);
      box.append(ear, pick);
      return box;
    }));
  }

  /* ---------- 进出 ---------- */
  // quiet：封面后面先悄悄摆好小镇，等点了开始再出声
  open(quiet = false) {
    this.active = true;
    this.quiet = quiet;
    $('#siteUI').hidden = quiet;
    if (!quiet) bgm.start();
    this.openMap(true);
  }

  // 从封面后面走出来：放音乐，打招呼
  wake(hello = true) {
    this.quiet = false;
    $('#siteUI').hidden = false;
    bgm.start();
    this.touch();
    $('#townName').textContent = `${account.driverName.trim() || '小'}镇长`;
    if (hello) this.say('site_map', '点空地盖房子，点停车楼看车车！', null);
  }

  /* ---------- 小镇天气：晴天 / 下雨，与农场顶棚联动 ---------- */
  applyWeather(w) {
    const next = w === 'rain' ? 'rain' : 'sunny';
    this.weather = next;
    this.map.userData.setWeather?.(next);
    const btn = $('#siteWeather');
    if (btn) {
      btn.textContent = next === 'rain' ? '下雨' : '晴天';
      btn.classList.toggle('rain', next === 'rain');
      btn.title = next === 'rain' ? '点一下雨停，出太阳' : '点一下试试下雨';
    }
  }
  toggleWeather() {
    if (!this.active) return;
    const next = this.weather === 'rain' ? 'sunny' : 'rain';
    setTownWeather(next);
    this.applyWeather(next);
    sfx.ding();
    this.touch();
    if (next === 'rain') this.say('site_weather_rain', '下雨啦！农场里没顶棚的小动物会淋湿，快去「装饰」给它们加个顶棚吧！', null);
    else this.say('site_weather_sunny', '雨停啦，太阳出来咯！小动物都干干爽爽的～', null);
  }

  /* ---------- 小镇地图：网格里选地、修路、搬房子 ---------- */
  openMap(first, built) {
    hush();
    this.clear();
    closeRescueBook(true);
    ['#siteDone', '#siteLock', '#siteRoadBox', '#siteLotBox', '#siteHouseBox', '#siteFarmBox', '#siteChoose', '#siteDress'].forEach((s) => { $(s).hidden = true; });
    this.dressCell = null;
    this.pendingHouse = null;
    this.lotPick = null;
    $('#siteSteps').hidden = true;
    $('#siteTop')?.classList.remove('stepsOn');
    this.phase = 'map';
    this.at = -1;
    this.wait = 0;
    this.panFrom = null;
    this.panned = false;
    this.setMode(null);
    this.setMoving(false);
    this.shop.visible = !houseAt(-2, -2); // 万一老存档里这块地已经盖了房子，就不摆小铺免得穿模
    this.quietPhone(built ? RING_BUILT : RING_OPEN);
    this.clearBlocks();
    this.showStars();
    this.applyWeather(townWeather());
    this.parkCars();
    this.syncHQ();
    $('#siteExit').hidden = true; // 小镇就是家，不用退出
    $('#townName').hidden = false;
    $('#townName').textContent = `${account.driverName.trim() || '小'}镇长`;
    // 默认视野：车车工厂和已经建好房子、空地放在画面中间
    const view = townView();
    this.px = this.pxTo = view.x;
    this.pz = this.pzTo = view.z;
    this.zoom = this.zoomTo = view.zoom;
    this.lastHome = null;
    if (built && this.lot) this.lookAtCell(this.lot.gx, this.lot.gz, 0.95, true);
    if (!this.quiet) this.say(first ? 'site_map' : 'site_map2', first ? '点空地盖房子，点停车楼看车车！' : '点一块空地，盖一座房子！', null);
  }

  // 把镜头对准某一格；zoom 数字越小凑得越近
  lookAtCell(gx, gz, zoom = this.zoomTo, snap = false) {
    this.pxTo = clamp(gx * CELL, PAN_X[0], PAN_X[1]);
    this.pzTo = clamp(gz * CELL + 2, PAN_Z[0], PAN_Z[1]);
    this.zoomTo = clamp(zoom, ZOOM_MIN, ZOOM_MAX);
    if (snap) { this.px = this.pxTo; this.pz = this.pzTo; this.zoom = this.zoomTo; }
  }

  // 已经有的车都停进停车楼
  parkCars() {
    const cars = VEHICLES.map((v, i) => ({ i, id: v.id })).filter((c) => isCarUnlocked(c.id) && this.photos[c.i]);
    fillTower(this.tower, cars.map(({ i, id }) => {
      if (!this.carTex.has(i)) {
        const t = new THREE.TextureLoader().load(this.photos[i]);
        t.colorSpace = THREE.SRGBColorSpace;
        this.carTex.set(i, t);
      }
      return { i, tex: this.carTex.get(i), stuck: !canDrive(id) };
    }));
  }

  // 去修车；修好以后回到原来那块地接着盖
  repair(id, lot) {
    this.close();
    this.onRepair(VEHICLES.findIndex((v) => v.id === id), () => {
      this.lookAtCell(lot.gx, lot.gz, 0.95, true);
      this.build(lot);
    });
  }

  /* ---------- 居民来电：有房子才有居民，才会有人找镇长 ---------- */
  // 每次只响一回；不接也没关系，电话一直等着，不催也不罚
  quietPhone(sec) { this.ringIn = sec; this.ringing = false; this.rings = 0; $('#sitePhone').classList.remove('ringing'); }
  phone(dt) {
    const can = (account.builtHouses.length > 0 || !!activeOrder()) && this.phase === 'map' && !this.moving && !this.mode && !this.roadJob && !rescueBookOpen()
      && $('#sitePick').hidden && $('#siteChoose').hidden && $('#siteDress').hidden && $('#siteLock').hidden && $('#siteRoadBox').hidden && $('#siteLotBox').hidden && $('#siteHouseBox').hidden && $('#siteFarmBar').hidden && $('#siteFarmBox').hidden;
    $('#sitePhone').hidden = !can;
    if (!can || this.finger != null) return;
    this.ringIn -= dt;
    if (this.ringIn > 0 || talk.on) return;
    if (!this.ringing) {
      this.ringing = true;
      $('#sitePhone').classList.add('ringing');
      this.touch();
      this.say('resc_town_ring', '镇长，电话响啦！', null);
      sfx.ring();
    } else if (this.rings++ < 2) sfx.ring();
    this.ringIn = 2.6;
  }
  /* ---------- 救援总局：图鉴与勋章册收在小镇自己的市政大楼里 ---------- */
  syncHQ() {
    const hq = ensureHQ();
    const h = hqHouse();
    const p = rescueProgress();
    const btn = $('#siteHQ');
    if (btn) {
      btn.hidden = !hq;
      btn.textContent = `📖 ${p.got}/${p.total}`;
      btn.title = hq ? `${HQ_NAMES[hq]} · 救援档案室` : '救援档案室';
    }
    this.hqMark.visible = !!h;
    if (h) this.hqMark.position.set(h.gx * CELL, 5.6, h.gz * CELL);
  }
  openRescueBookFrom(cell) {
    openRescueBook({
      onDress: () => {
        const h = hqHouse();
        if (h) this.openDress({ gx: h.gx, gz: h.gz });
        else if (cell) this.openDress(cell);
      },
      onClose: () => { this.touch(); this.syncHQ(); },
      onHQChange: () => this.syncHQ(),
    });
  }

  /* ---------- 镇长供货委托：固定店铺、门口堆货亮灯、送货小车 ---------- */
  syncOrderShops() {
    const o = activeOrder();
    for (const id of ['fruit', 'bakery', 'depot']) {
      const s = this.orderShops?.[id];
      if (!s) continue;
      const done = account.orders?.done?.[id] || 0;
      s.userData.setStock(done > 0 ? 6 : 0);
      s.userData.setGlow(done > 0 || (o && o.shop === id));
      s.userData.setRing(!!(o && o.shop === id && o.stage === 'gather' && progress().done && !this.delivery));
    }
    const btn = $('#siteOrder');
    if (btn) btn.textContent = statusText();
  }
  tapOrderShop(cx, cy) {
    for (const id of ['fruit', 'bakery', 'depot']) {
      const s = this.orderShops?.[id];
      if (s && this.ray.intersectObject(s.userData.hit).length) return id;
    }
    return null;
  }
  startDelivery(shopId) {
    const s = SHOPS[shopId];
    if (!s) return;
    if (this.delivery) { this.map.remove(this.delivery.truck); this.delivery = null; }
    const [tx, tz] = s.pos;
    const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(tx, 0, 0), new THREE.Vector3(tx, 0, tz + 6.8)];
    const truck = buildDeliveryTruck();
    truck.position.copy(pts[0]);
    this.map.add(truck);
    this.delivery = { truck, pts, seg: 0, t: 0, shop: shopId };
    sfx.honk();
    say('ord_hint_deliver');
    this.syncOrderShops();
  }
  updateDelivery(dt) {
    const d = this.delivery;
    if (!d) return;
    d.t += dt * 1.8;
    const a = d.pts[d.seg], b = d.pts[d.seg + 1];
    const dir = b.clone().sub(a);
    const k = Math.min(1, d.t / Math.max(0.01, dir.length() / 11));
    d.truck.position.lerpVectors(a, b, k);
    d.truck.rotation.y = -Math.atan2(dir.z, dir.x);
    if (k < 1) return;
    if (d.seg < d.pts.length - 2) { d.seg++; d.t = 0; return; }
    const shop = this.orderShops[d.shop];
    this.map.remove(d.truck);
    this.delivery = null;
    markDelivered();
    shop?.userData.setStock(0);
    shop?.userData.setGlow(true);
    this.thanks = 4;
    let n = 1;
    const step = () => {
      if (n <= 6) { shop?.userData.setStock(n++); setTimeout(step, 170); }
    };
    step();
    this.syncOrderShops();
  }

  answer() {
    if (this.phase !== 'map') return;
    let call = pickCallType();
    if (call === 'rescue' && !account.builtHouses.length) call = Math.random() < 0.5 ? 'fruit' : 'bakery';
    if (call !== 'rescue') {
      account.orders.lastCall = call;
      this.quietPhone(RING_AGAIN);
      this.parkCruise();
      this.onDelivery?.({ shop: call, stage: 'ask' });
      return;
    }
    account.orders.lastCall = 'rescue';
    const key = this.lastHome ? cellKey(this.lastHome.gx, this.lastHome.gz) : '';
    const others = account.builtHouses.filter((h) => cellKey(h.gx, h.gz) !== key);
    const house = mix(others.length ? others : account.builtHouses)[0];
    this.lastHome = { gx: house.gx, gz: house.gz };
    this.finger = null;
    this.setMode(null);
    this.quietPhone(RING_AGAIN);
    this.parkCruise(); // 路上的车先还回去，出任务可能要用同一辆
    const roads = Object.values(account.townGrid).filter((v) => v === 'r').length;
    this.openRescue({ house, streets: Math.max(1, Math.round(roads / 9)), answered: true, onExit: ({ done, house: home }) => {
      bgm.start();
      this.showStars();
      this.syncHQ();
      this.touch();
      if (!done) { this.say('site_map2', '点一块空地，盖一座房子！', null); return; }
      if (home && Number.isInteger(home.gx)) this.lookAtCell(home.gx, home.gz, Math.min(this.zoomTo, 1)); // 帮的是谁家，就去看看谁
      this.say('resc_town_back', '大家都说：谢谢镇长！', null);
      this.thanks = 4;
    } });
  }

  setMoving(on) {
    this.cancelCarry();
    this.moving = !!on;
    if (this.moving) this.setMode(null);
    else if (this.farmMovePending) {
      this.farmMovePending = null;
      this.setMode('farmExpand');
      this.say('site_farm_move_back', '没搬成也没关系，再试一次，或者先不选了！', null);
    }
    $('#siteMove').classList.toggle('on', this.moving);
    $('#siteMove').textContent = this.moving ? '✓ 摆好了' : '搬房子';
  }
  // 中断拖拽（双指、切模式、退出搬房子）时把房子放回原位，不能让它浮在半空
  cancelCarry() {
    if (this.carry) {
      this.carry.house.position.copy(this.carry.house.userData.home);
      this.carry = null;
    }
    if (this.moveMark) this.moveMark.visible = false;
  }
  // 能不能把 from 处的房子放到 cell：与 account.moveHouse 的条件保持一致
  canMoveTo(from, cell) {
    if (!from || !cell || (cell.gx === from.gx && cell.gz === from.gz)) return false;
    if (!isLot(cell.gx, cell.gz)) return false;
    return !!houseAt(cell.gx, cell.gz) || !isBumpy(cell.gx, cell.gz);
  }
  // 直接对房子模型做射线检测，斜视角下按屋顶/墙面也能准确抓到，不会落到地面投影后面的格子
  houseAtScreen(cx, cy) {
    if (!this.moving) return null;
    this.spot(cx, cy, 'y', 0); // 刷新 this.ray
    const houses = [];
    const byHouse = new Map();
    for (const rec of this.blocks.values()) if (rec.house) { houses.push(rec.house); byHouse.set(rec.house, rec); }
    const hit = this.ray.intersectObjects(houses, true);
    for (const h of hit) {
      let o = h.object;
      while (o) {
        if (byHouse.has(o)) return byHouse.get(o);
        o = o.parent;
      }
    }
    return null;
  }

  /* ---------- 加新地块 / 修路：点亮能扩张的格子，让孩子自己点 ---------- */
  // mode：null 看小镇；'lot' 选一块新地；'road' 选一格修马路
  setMode(mode) {
    this.mode = mode || null;
    this.hintKey = '';
    if (this.hintGroup) { this.drop(this.hintGroup); this.hintGroup = null; }
    if (this.mode && this.moving) this.setMoving(false);
    $('#siteAdd').classList.toggle('on', this.mode === 'lot');
    $('#siteRoad').classList.toggle('on', this.mode === 'road');
    $('#siteAdd').innerHTML = this.mode === 'lot' ? '✓ 选好了' : `＋ 新地块<small>⭐${NEW_LOT_STARS}</small>`;
    $('#siteRoad').textContent = this.mode === 'road' ? '✓ 选好了' : '🛣 修路';
    if (this.mode !== 'farmClaim' && this.mode !== 'farmExpand') {
      this.farmPickKeys = [];
      $('#siteFarmBar').hidden = true;
    }
  }
  beginAdd(mode) {
    if (this.phase !== 'map') return;
    if (!$('#sitePick').hidden || !$('#siteChoose').hidden || !$('#siteDress').hidden || !$('#siteLock').hidden || !$('#siteRoadBox').hidden || !$('#siteLotBox').hidden || !$('#siteHouseBox').hidden || !$('#siteFarmBox').hidden) return;
    if (this.mode === mode) { this.setMode(null); this.say('site_map', '点空地盖房子，点停车楼看车车！', null); return; }
    this.setMode(mode);
    this.touch();
    if (mode === 'lot') this.say('site_add_pick', `亮起来的地方，点一格，花 ${NEW_LOT_STARS} 颗星就能变成新地块！`, null);
    else this.say('site_road_pick', `亮起来的地方，点一格，就能修马路！修一格路要 ${townRoadPrice(1)} 颗星！`, null);
  }
  // 知识小铺「徽章图鉴」申请后进入小镇选地：claim 首次 2 连块，expand 拓宽 1 块
  beginFarmPick(kind) {
    if (this.phase !== 'map') return;
    if (kind === 'expand' && farm().plots.length >= FARM_MAX_PLOTS) {
      this.say('site_farm_max', `农场已经扩到最大 ${FARM_MAX_PLOTS} 块地啦，小动物们住得刚刚好～`, null);
      return;
    }
    if (!$('#sitePick').hidden || !$('#siteChoose').hidden || !$('#siteDress').hidden || !$('#siteLock').hidden || !$('#siteRoadBox').hidden || !$('#siteLotBox').hidden || !$('#siteHouseBox').hidden || !$('#siteFarmBox').hidden) return;
    this.setMode(kind === 'expand' ? 'farmExpand' : 'farmClaim');
    this.farmPickKeys = [];
    this.farmMovePending = null;
    this.touch();
    this.farmPickTip();
    const f = farm();
    if (kind === 'expand' && f.plots.length) {
      const p = f.plots[Math.floor(f.plots.length / 2)];
      this.lookAtCell(p.gx, p.gz, Math.min(this.zoomTo, 1.15));
    } else if (kind === 'claim') {
      // 镜头里要是没有能圈的地（比如小镇盖满了），自动挪到最近的一片能圈的地
      const vr = this.viewRange();
      let seen = false;
      for (let gz = vr.minGz; gz <= vr.maxGz && !seen; gz++) for (let gx = vr.minGx; gx <= vr.maxGx; gx++) {
        if (this.canFarmPick(gx, gz)) { seen = true; break; }
      }
      if (!seen) {
        const p = this.nearestFarmPickable();
        if (p) this.lookAtCell(p.gx, p.gz, Math.min(this.zoomTo, 1.15));
      }
    }
    // 提示统一走顶部 #siteFarmBar，不再弹大台词气泡遮挡地块
  }
  farmPickTip() {
    const bar = $('#siteFarmBar');
    if (this.mode === 'farmClaim') {
      $('#siteFarmTip').textContent = `点 ${FARM_INITIAL_PLOTS} 块相邻空地圈成农场（${FARM_PLOT_STARS}★/块，已选 ${this.farmPickKeys.length}/${FARM_INITIAL_PLOTS}）`;
    } else if (this.mode === 'farmExpand') {
      $('#siteFarmTip').textContent = `点一块挨着农场的地方拓宽（${FARM_PLOT_STARS}★/块，已 ${farm().plots.length}/${FARM_MAX_PLOTS} 块）；遇到房子可免费搬家`;
    } else { bar.hidden = true; return; }
    bar.hidden = false;
  }
  // 离镜头最近的一块能圈作农场的地（用来把镜头带过去）
  nearestFarmPickable() {
    const vr = this.viewRange();
    const cx = (vr.minGx + vr.maxGx) / 2, cz = (vr.minGz + vr.maxGz) / 2;
    let best = null, bd = Infinity;
    for (let gz = Math.max(-40, Math.floor(cz) - 28); gz <= Math.min(40, Math.ceil(cz) + 28); gz++) {
      for (let gx = Math.max(-70, Math.floor(cx) - 30); gx <= Math.min(70, Math.ceil(cx) + 30); gx++) {
        if (!this.canFarmPick(gx, gz)) continue;
        const d = Math.hypot(gx - cx, gz - cz);
        if (d < bd) { bd = d; best = { gx, gz }; }
      }
    }
    return best;
  }
  // 首次圈地：挨着路 / 空地 / 房子的空地都能选
  canFarmPick(gx, gz) {
    if (this.mode === 'farmClaim') {
      // 已有空地块、或小镇边缘还没开发的空地都能圈，和「开新地块」一个规矩
      if (!farmPickable(gx, gz)) return false;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        if (isRoad(gx + dx, gz + dz) || isLot(gx + dx, gz + dz) || houseAt(gx + dx, gz + dz)) return true;
      }
      return false;
    }
    if (this.mode === 'farmExpand') return farmNeighbors().includes(cellKey(gx, gz)) && (farmPickable(gx, gz) || !!houseAt(gx, gz));
    return false;
  }
  // 新地块：还没开发的空格，旁边挨着路、空地或者房子，就能开成新地
  canAddLot(gx, gz) {
    if (!inGrid(gx, gz) || isFactoryGround(gx, gz) || (gx === -2 && gz === -2) || isOrderShopCell(gx, gz) || gridCode(gx, gz)) return false;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const x = gx + dx, z = gz + dz;
      if (isRoad(x, z) || isLot(x, z) || houseAt(x, z)) return true;
    }
    return false;
  }
  // 修路：空格要挨着已有的马路，修出来才连得上
  canAddRoad(gx, gz) {
    if (!inGrid(gx, gz) || isFactoryGround(gx, gz) || (gx === -2 && gz === -2) || isOrderShopCell(gx, gz) || gridCode(gx, gz)) return false;
    return isRoad(gx + 1, gz) || isRoad(gx - 1, gz) || isRoad(gx, gz + 1) || isRoad(gx, gz - 1);
  }
  bumpCell(gx, gz) { this.dirty.add(cellKey(gx, gz)); this.hintKey = ''; }
  bumpRoad(gx, gz) {
    this.bumpCell(gx, gz);
    // 正交四邻的路口要重画（多了一条胳膊），斜对角四邻也要重画（内角补沥青看的是斜对角）
    [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
      .forEach(([dx, dz]) => this.bumpCell(gx + dx, gz + dz));
  }
  hintMat(mode) {
    if (this.hintMats[mode]) return this.hintMats[mode];
    const lot = mode === 'lot';
    const farm = mode.startsWith('farm');
    const move = mode === 'farmMove';
    const sel = mode === 'farmSelected';
    const tex = canvasTex(128, 128, (c) => {
      c.clearRect(0, 0, 128, 128);
      c.fillStyle = sel ? 'rgba(86, 224, 132, 0.62)' : farm ? 'rgba(156, 230, 138, 0.52)' : lot ? 'rgba(255, 214, 92, 0.5)' : 'rgba(150, 205, 255, 0.5)';
      c.strokeStyle = sel ? '#239c54' : move ? '#f0893b' : farm ? '#4ba84a' : lot ? '#ffb52b' : '#3f8fd9';
      c.lineWidth = 8;
      c.setLineDash([16, 10]);
      c.beginPath();
      if (c.roundRect) c.roundRect(9, 9, 110, 110, 18); else c.rect(9, 9, 110, 110);
      c.fill();
      c.stroke();
      c.setLineDash([]);
      if (farm) {
        c.fillStyle = '#17161d';
        c.font = '900 31px "PingFang SC", "Microsoft YaHei", sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(sel ? '已选' : move ? '先搬家' : '农场', 64, 52);
      } else if (lot) { // 大加号：点这里开一块新地
        c.strokeStyle = '#17161d';
        c.lineWidth = 15;
        c.beginPath();
        c.moveTo(64, 30); c.lineTo(64, 80);
        c.moveTo(39, 55); c.lineTo(89, 55);
        c.stroke();
      } else { // 一小条马路 + 价钱
        c.fillStyle = '#a9adb0';
        c.fillRect(48, 22, 34, 60);
        c.fillStyle = '#fff6e0';
        for (let i = 0; i < 3; i++) c.fillRect(61, 28 + i * 19, 8, 12);
      }
      c.fillStyle = '#17161d';
      c.beginPath();
      if (c.roundRect) c.roundRect(30, 88, 68, 28, 14); else c.rect(30, 88, 68, 28);
      c.fill();
      c.fillStyle = '#ffe46b';
      c.font = `900 ${farm ? 21 : lot ? 19 : 21}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(farm ? `⭐${FARM_PLOT_STARS}` : lot ? `⭐${NEW_LOT_STARS}` : `⭐${townRoadPrice(1)}`, 64, 103);
    });
    this.hintMats[mode] = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9 });
    return this.hintMats[mode];
  }
  syncHints(range) {
    if (!this.mode || this.phase !== 'map') {
      if (this.hintGroup) { this.drop(this.hintGroup); this.hintGroup = null; }
      this.hintKey = '';
      return;
    }
    const key = `${this.mode}|${this.farmPickKeys.join(';')}|${range.minGx},${range.maxGx},${range.minGz},${range.maxGz}`;
    if (key === this.hintKey) return;
    this.hintKey = key;
    if (!this.hintGroup) { this.hintGroup = new THREE.Group(); this.map.add(this.hintGroup); }
    this.hintGroup.clear();
    this.hintGeo ||= new THREE.PlaneGeometry(9.2, 9.2);
    const mat = this.hintMat(this.mode);
    const moveMat = this.hintMat('farmMove');
    const selMat = this.hintMat('farmSelected');
    const farmMode = this.mode === 'farmClaim' || this.mode === 'farmExpand';
    for (let gz = range.minGz; gz <= range.maxGz; gz++) for (let gx = range.minGx; gx <= range.maxGx; gx++) {
      let m = null;
      if (farmMode) {
        const k = cellKey(gx, gz);
        if (this.farmPickKeys.includes(k)) m = selMat;
        else if (this.canFarmPick(gx, gz)) m = (this.mode === 'farmExpand' && houseAt(gx, gz)) ? moveMat : mat;
      } else if (this.mode === 'lot' ? this.canAddLot(gx, gz) : this.canAddRoad(gx, gz)) m = mat;
      if (!m) continue;
      const mesh = new THREE.Mesh(this.hintGeo, m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(gx * CELL, 0.075, gz * CELL);
      mesh.renderOrder = 4;
      this.hintGroup.add(mesh);
    }
  }
  hintPulse() {
    if (!this.hintGroup || !this.mode) return;
    const mat = this.hintMats[this.mode];
    if (mat) mat.opacity = 0.72 + Math.sin(this.time * 5) * 0.2;
  }

  // 只摆出镜头附近的格子，小镇再大也不卡
  syncBlocks(range) {
    for (const key of [...this.blocks.keys()]) {
      const b = this.blocks.get(key);
      if (b.gx < range.minGx || b.gx > range.maxGx || b.gz < range.minGz || b.gz > range.maxGz) this.dropBlock(key);
    }
    for (const key of [...this.dirty]) {
      const rec = this.blocks.get(key);
      if (rec) { this.dropBlock(key); this.addBlock(rec.gx, rec.gz); }
      this.dirty.delete(key);
    }
    for (let gz = range.minGz; gz <= range.maxGz; gz++) for (let gx = range.minGx; gx <= range.maxGx; gx++) {
      if (!this.blocks.has(cellKey(gx, gz))) this.addBlock(gx, gz);
    }
  }
  dropBlock(key) {
    const b = this.blocks.get(key);
    if (!b) return;
    if (b.cards) for (const c of b.cards) { const i = this.billboards.indexOf(c); if (i >= 0) this.billboards.splice(i, 1); }
    if (b.pets) for (const p of b.pets) this.drop(p);
    this.drop(b.g);
    this.blocks.delete(key);
  }
  clearBlocks() {
    [...this.blocks.keys()].forEach((key) => this.dropBlock(key));
    this.dirty.clear();
  }

  addBlock(gx, gz) {
    const key = cellKey(gx, gz);
    const x = gx * CELL, z = gz * CELL;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const rec = { gx, gz, key, x, z, g, h: null, kind: '', pets: null, sign: null, cards: null, hop: 0 };
    const code = gridCode(gx, gz);
    if (isFactoryGround(gx, gz)) {
      rec.kind = 'factory'; // 停车楼的地盘，由 tower 自己画
    } else if (code === 'r') {
      rec.kind = 'road';
      const mask = (isRoad(gx, gz - 1) ? 1 : 0) | (isRoad(gx + 1, gz) ? 2 : 0) | (isRoad(gx, gz + 1) ? 4 : 0) | (isRoad(gx - 1, gz) ? 8 : 0);
      // 四块路在同一个格子角相交时，把内角补成沥青
      const quad = ((mask & 1) && (mask & 2) && isRoad(gx + 1, gz - 1) ? 1 : 0)
        | ((mask & 2) && (mask & 4) && isRoad(gx + 1, gz + 1) ? 2 : 0)
        | ((mask & 4) && (mask & 8) && isRoad(gx - 1, gz + 1) ? 4 : 0)
        | ((mask & 8) && (mask & 1) && isRoad(gx - 1, gz - 1) ? 8 : 0);
      g.add(roadTile(mask, quad));
    } else if (code === 'a') {
      rec.kind = 'farm';
      const pl = farm().plots.find((p) => p.key === key);
      const decor = pl?.decor || [];
      const animals = (farm().animals || []).filter((a) => a.plot === key);
      const openSides = {
        n: gridCode(gx, gz - 1) === 'a',
        s: gridCode(gx, gz + 1) === 'a',
        w: gridCode(gx - 1, gz) === 'a',
        e: gridCode(gx + 1, gz) === 'a',
      };
      g.add(farmPlot(decor, openSides, animals));
    } else if (code === 'l' || code === 'b' || code === 'f') {
      rec.kind = code;
      const h = houseAt(gx, gz);
      if (h) {
        rec.h = h;
        const yaw = houseFacing(h) * Math.PI / 2;
        const yard = new THREE.Group(); // 房子和门前小径一起朝马路
        yard.rotation.y = yaw;
        const m = fullHouse(h.t, h.c, h.w, h.d);
        m.position.set(-0.9, 0, -0.7);
        m.userData.home = m.position.clone();
        rec.house = m;
        rec.yard = yard;
        rec.yaw = yaw;
        yard.add(yardPath(), m);
        g.add(yard);
        rec.pets = residents(h.t).slice(0, 2);
        rec.pets.forEach((pet, k) => {
          pet.scale.setScalar(0.78);
          const homeLx = -1.85 + k * 1.4, homeLz = 2.8 + k * 0.35;
          const home = this.yardWorld(gx, gz, yaw, homeLx, homeLz);
          pet.position.set(home.x, 0, home.z);
          pet.userData.walk = {
            st: 'home', wait: 2 + (hash2(gx + k, gz) % 6),
            gx, gz, yaw, homeLx, homeLz, lx: homeLx, lz: homeLz,
            tx: homeLx, tz: homeLz, steps: 0, speed: 0.75 + (k % 2) * 0.25,
            face: 1, stride: (hash2(gx, gz + k) % 100) / 16, hop: 0,
          };
          this.map.add(pet); // 居民在自家院子里活动，挂在地图上按小径坐标定位
        });
        rec.cards = rec.pets;
        this.billboards.push(...rec.pets);
      } else {
        const bumpy = code === 'b';
        const locked = bumpy && !isCarUnlocked('roller');
        let img = null;
        if (bumpy) { img = new Image(); img.src = this.photos[VEHICLES.findIndex((v) => v.id === 'roller')]; }
        const sign = lotSign(img, locked ? `🔒${carPrice('roller')}★` : '');
        sign.position.set(0, 3, 0);
        rec.sign = sign;
        rec.pad = lotPad(bumpy);
        g.add(rec.pad, sign);
      }
    } else {
      rec.kind = 'wild'; // 还没开发的地：零星长几棵水彩树，看着不荒
      const hv = hash2(gx, gz);
      if (hv % 11 === 0) {
        const card = storyCard(['tree', 'pine', 'willow', 'poplar'][hv % 4], 6.2 + (hv % 5) * 0.5, { billboard: true });
        card.position.set((((hv >> 3) % 3) - 1) * 2.4, 0, (((hv >> 5) % 3) - 1) * 2.4);
        g.add(card);
        rec.cards = [card];
        this.billboards.push(card);
      }
    }
    this.map.add(g);
    this.blocks.set(key, rec);
    return rec;
  }

  /* 马路：自己已经有、还跑得动的车排好队，一辆接一辆上路，沿路网随机转弯、靠右行驶 */
  roadDirs(gx, gz) {
    return DIRS.filter(([dx, dz]) => isRoad(gx + dx, gz + dz));
  }
  outOfView(x, z) {
    const r = this.viewRange();
    return x < (r.minGx - 1) * CELL || x > (r.maxGx + 1) * CELL || z < (r.minGz - 1) * CELL || z > (r.maxGz + 1) * CELL;
  }
  // forceId：农场呼叫出勤时，挑离现有车最远的路口，确保指定车型能立刻上路
  nextCar(forceId = null) {
    const busy = this.traffic.map((c) => c.i);
    const roads = [...this.blocks.values()].filter((b) => b.kind === 'road' && !this.outOfView(b.x, b.z));
    if (!roads.length) return;
    const gapOf = (r) => this.traffic.reduce((m, c) => Math.min(m, Math.hypot(c.x - r.x, c.z - r.z)), 1e9);
    const starts = forceId ? roads.slice().sort((a, b) => gapOf(b) - gapOf(a)) : [mix(roads)[0]];
    for (const start of starts) {
      const dirs = this.roadDirs(start.gx, start.gz).filter(([dx, dz]) => !this.outOfView((start.gx + dx) * CELL, (start.gz + dz) * CELL));
      if (!dirs.length) continue;
      for (const [dx, dz] of (forceId ? dirs : [mix(dirs)[0]])) {
        const ox = -dz * LANE_OFF, oz = dx * LANE_OFF;
        const x = start.x + ox, z = start.z + oz;
        if (this.traffic.some((c) => Math.hypot(c.x - x, c.z - z) < CAR_GAP)) continue;
        const order = forceId ? [VEHICLES.findIndex((v) => v.id === forceId)] : Array.from({ length: VEHICLES.length }, (_, n) => this.turn++ % VEHICLES.length);
        for (const i of order) {
          if (i < 0) break;
          const { id } = VEHICLES[i];
          const forced = this.dispatchCar === i || !!forceId; // 农场呼叫出勤时，即使车库没解锁也先派去帮忙
          if ((!forced && !isCarUnlocked(id)) || !canDrive(id) || busy.includes(i)) continue;
          const rig = this.rigOf(i, false);
          const b = rig.boxClosed;
          const k = Math.min(1, 5.4 / (b.max.x - b.min.x), 3.4 / (b.max.y - b.min.y), 2.2 / (b.max.z - b.min.z));
          rig.root.scale.setScalar(k);
          setStorybookStyle(rig, true);
          this.map.add(rig.root);
          const yaw = dirYaw(dx, dz);
          rig.root.rotation.set(0, yaw, 0);
          this.traffic.push({ i, rig, k, gx: start.gx, gz: start.gz, dx, dz, t: 0, x, z, ox, oz, turnWait: 0, yaw, speed: 5 + Math.random() * 1.6, hurt: brokenParts(id).length > 0, hop: 0 });
          return;
        }
      }
    }
  }
  parkCruise() {
    const list = this.traffic;
    this.traffic = [];
    list.forEach((c) => this.reset(c.rig));
  }
  // 阳光农场呼叫小镇车辆：回小镇时就能看到这辆车正在路上出勤（不改车库解锁状态）
  farmDispatch(id) {
    const i = VEHICLES.findIndex((v) => v.id === id);
    if (i < 0) return false;
    const n = $('#siteText');
    if (n) n.textContent = id === 'sprinkler'
      ? '小镇洒水车出勤啦，开去阳光农场帮小动物洗澡～'
      : id === 'garbage'
        ? '小镇垃圾车出勤啦，开去阳光农场帮小动物铲屎清圈～'
        : '小镇翻斗车出勤啦，拉着食物开去阳光农场～';
    if (this.traffic.some((c) => c.i === i)) return true;
    // 路上车满时先让一辆回库，给农场派来的车让个位置
    if (this.traffic.length >= MAX_CRUISE && this.traffic[0]) {
      this.reset(this.traffic[0].rig);
      this.traffic.shift();
    }
    this.dispatchCar = i;
    this.nextCar(id);
    this.dispatchCar = 0;
    return this.traffic.some((c) => c.i === i);
  }
  driveTraffic(dt) {
    if (!this.roadJob && this.traffic.length < MAX_CRUISE) this.nextCar();
    // 出去逛街的车，停车楼里就先空着
    this.tower.userData.slots.children.forEach((m) => { m.visible = !this.traffic.some((c) => c.i === m.userData.car); });
    for (const c of [...this.traffic]) {
      // 死路掉头时先原地转 180°，车头转过来再起步，绝不倒着走
      let v = dt * c.speed;
      if (c.turnWait > 0) {
        c.turnWait = Math.max(0, c.turnWait - dt);
        v = 0;
      }
      const prevT = c.t;
      c.t += v / CELL;
      let gone = false;
      while (c.t >= 1) {
        // 用上一帧中心做转向锚点，保证路口转向时本帧不往回退
        const oldX = (c.gx + c.dx * prevT) * CELL;
        const oldZ = (c.gz + c.dz * prevT) * CELL;
        c.t -= 1;
        c.gx += c.dx; c.gz += c.dz;
        if (!isRoad(c.gx, c.gz) || this.outOfView(c.gx * CELL, c.gz * CELL)) { gone = true; break; }
        const dirs = this.roadDirs(c.gx, c.gz);
        const straight = dirs.find(([dx, dz]) => dx === c.dx && dz === c.dz);
        const turns = dirs.filter(([dx, dz]) => dx !== -c.dx || dz !== -c.dz); // 只有死路才掉头
        let pick = straight;
        if (!straight || Math.random() > 0.62) pick = turns.length ? mix(turns)[0] : (straight || dirs[0]);
        if (pick) {
          const changed = pick[0] !== c.dx || pick[1] !== c.dz;
          if (pick[0] === -c.dx && pick[1] === -c.dz) c.turnWait = U_TURN_WAIT;
          c.dx = pick[0]; c.dz = pick[1];
          // 转向时保持世界坐标连续，路口不跳变、不倒退
          if (changed) c.t = c.dx ? (oldX - c.gx * CELL) / (c.dx * CELL) : (oldZ - c.gz * CELL) / (c.dz * CELL);
        }
      }
      if (gone) {
        this.traffic.splice(this.traffic.indexOf(c), 1);
        this.reset(c.rig);
        continue;
      }
      // 车道偏移平顺贴合，且每帧横移不超过前进距离的一半：连续转弯也绝不倒退
      const kOff = 1 - Math.exp(-dt * (c.turnWait > 0 ? 8 : (c.speed / LANE_OFF) * 0.8));
      let dox = (-c.dz * LANE_OFF - c.ox) * kOff;
      let doz = (c.dx * LANE_OFF - c.oz) * kOff;
      const offLen = Math.hypot(dox, doz);
      const offCap = (c.turnWait > 0 ? 8 : c.speed * 0.5) * dt;
      if (offLen > offCap) { dox = dox / offLen * offCap; doz = doz / offLen * offCap; }
      // 偏移贴道不得把车往行驶反方向拽
      const cx = (c.gx + c.dx * c.t) * CELL, cz = (c.gz + c.dz * c.t) * CELL;
      const along = (cx + c.ox + dox - c.x) * c.dx + (cz + c.oz + doz - c.z) * c.dz;
      if (along < 0) { dox -= along * c.dx; doz -= along * c.dz; }
      c.ox += dox; c.oz += doz;
      c.x = cx + c.ox;
      c.z = cz + c.oz;
      const want = dirYaw(c.dx, c.dz);
      c.yaw += Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)) * Math.min(1, dt * (c.turnWait > 0 ? 12 : 11));
      c.hop = Math.max(0, c.hop - dt * 1.6);
      c.rig.root.position.set(c.x, Math.abs(Math.sin(c.hop * Math.PI * 2)) * 0.7, c.z);
      c.rig.root.rotation.y = c.yaw;
      c.rig.roll(v / c.k);
      c.rig.face?.update({ lx: 0.2, ly: 0.2, mood: c.hop > 0 ? 'happy' : 'cool' });
      c.rig.updateGround(0);
      if (c.hurt && Math.random() < dt * 2.2) { // 有小故障：冒一点小烟，提醒该修了
        this.puff(c.x - c.dx * 1.2, 2, c.z - c.dz * 1.2, 1, 0x9a9a9a, 0.35);
        Object.assign(this.bits[this.bits.length - 1], { smoke: true, life: 1.1 });
      }
    }
  }

  /* 居民：只在自家门前的石子小径散步，横着溜达再回家，绝不踏上机动车道 */
  yardWorld(gx, gz, yaw, lx, lz) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return { x: gx * CELL + lx * c + lz * s, z: gz * CELL - lx * s + lz * c };
  }
  toward(w, tx, tz, dt) {
    const dx = tx - w.lx, dz = tz - w.lz, d = Math.hypot(dx, dz);
    if (d < 0.12) { w.lx = tx; w.lz = tz; return true; }
    const s = Math.min(d, w.speed * dt);
    w.lx += dx / d * s; w.lz += dz / d * s;
    return false;
  }
  walkResidents(dt) {
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    for (const b of this.blocks.values()) {
      if (!b.pets) continue;
      for (const m of b.pets) {
        const w = m.userData.walk;
        if (!w) continue;
        w.hop = Math.max(0, (w.hop || 0) - dt * 0.7);
        if (this.thanks > 0) w.hop = Math.max(w.hop, 0.3);
        let movedX = 0, movedZ = 0;
        if (w.st === 'home') {
          w.wait -= dt;
          if (w.wait <= 0) {
            w.st = 'stroll';
            w.steps = 1 + Math.floor(Math.random() * 3);
            // 以门前横向溜达为主，纵向只小幅挪动，避免画片看起来倒着走
            w.tx = -2.3 + Math.random() * 2.8;
            w.tz = 2.4 + Math.random() * 1.2;
          }
        } else if (w.st === 'stroll') {
          const ox = w.lx, oz = w.lz;
          if (this.toward(w, w.tx, w.tz, dt)) {
            if (--w.steps <= 0) { w.st = 'back'; w.tx = w.homeLx; w.tz = w.homeLz; }
            else { w.tx = -2.3 + Math.random() * 2.8; w.tz = 2.4 + Math.random() * 1.2; }
          }
          movedX = w.lx - ox; movedZ = w.lz - oz;
        } else if (w.st === 'back') {
          const ox = w.lx, oz = w.lz;
          if (this.toward(w, w.homeLx, w.homeLz, dt)) { w.st = 'home'; w.wait = 3 + Math.random() * 7; }
          movedX = w.lx - ox; movedZ = w.lz - oz;
        }
        const p = this.yardWorld(w.gx, w.gz, w.yaw, w.lx, w.lz);
        if (movedX || movedZ) {
          const c = Math.cos(w.yaw), s = Math.sin(w.yaw);
          const side = (movedX * c + movedZ * s) * right.x + (-movedX * s + movedZ * c) * right.z;
          if (Math.abs(side) > 0.004) w.face = side > 0 ? 1 : -1;
        }
        m.scale.x = 0.78 * w.face; // 按屏幕行进方向翻面，不倒着走
        const moving = !!(movedX || movedZ);
        m.position.set(p.x, Math.abs(Math.sin(this.time * (w.hop ? 9 : moving ? 8 : 2) + w.stride)) * (w.hop ? 0.9 : moving ? 0.18 : 0.06), p.z);
      }
    }
  }

  /* 地图手势：全屏拖一拖看小镇，双指不管，点一点选地；搬房子时按住房子拖走 */
  cellAt(cx, cy) {
    const p = this.spot(cx, cy, 'y', 0);
    const gx = Math.round(p.x / CELL), gz = Math.round(p.z / CELL);
    if (!inGrid(gx, gz) || Math.abs(p.x - gx * CELL) > CELL / 2 + 0.3 || Math.abs(p.z - gz * CELL) > CELL / 2 + 0.3) return null;
    return { gx, gz, x: gx * CELL, z: gz * CELL };
  }
  lotAt(cx, cy) {
    const cell = this.cellAt(cx, cy);
    if (!cell || !isLot(cell.gx, cell.gz)) return null;
    return this.blocks.get(cellKey(cell.gx, cell.gz)) || null;
  }
  // 双指扭转转视角、捏合缩放
  pinchStart() {
    const [[x1, y1], [x2, y2]] = [...this.pointers.values()];
    return { angle: Math.atan2(y2 - y1, x2 - x1), dist: Math.hypot(x2 - x1, y2 - y1), yaw: this.yawTo, zoom: this.zoomTo };
  }
  mapPinch() {
    const pts = [...this.pointers.values()];
    if (pts.length < 2 || !this.pinch) return;
    const [[x1, y1], [x2, y2]] = pts;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const dist = Math.hypot(x2 - x1, y2 - y1);
    let da = angle - this.pinch.angle;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    this.yawTo = this.pinch.yaw - da;
    this.zoomTo = clamp(this.pinch.zoom * (this.pinch.dist / Math.max(10, dist)), ZOOM_MIN, ZOOM_MAX);
    this.touch();
  }
  mapDown(id, x, y) {
    // 选房/装扮弹窗打开时，点面板外面就取消，不穿透到地图
    if (!$('#siteChoose').hidden) { this.closeChoose(); return; }
    if (!$('#siteDress').hidden) { this.closeDress(); return; }
    if (this.finger != null || !$('#siteLock').hidden || !$('#sitePick').hidden || !$('#siteRoadBox').hidden || !$('#siteLotBox').hidden || !$('#siteHouseBox').hidden || !$('#siteFarmBox').hidden) return;
    this.finger = id;
    this.touch();
    this.from = [x, y];
    this.panFrom = [this.pxTo, this.pzTo];
    this.panned = false;
    this.fingerX = x;
    // 记下屏幕上 1 像素大约挪多少米，拖动时地图跟着手指走
    const p0 = this.spot(x, y, 'y', 0);
    const p1 = this.spot(x + 8, y, 'y', 0);
    const p2 = this.spot(x, y + 8, 'y', 0);
    this.panKX = (p1.x - p0.x) / 8;
    this.panKZ = (p2.z - p0.z) / 8;
    const lot = this.houseAtScreen(x, y);
    if (lot && lot.h) {
      this.carry = lot;
      const w = lot.house.getWorldPosition(new THREE.Vector3());
      this.carryOff = { x: w.x - lot.x, z: w.z - lot.z };
      sfx.pop();
    }
  }
  mapMove(x, y) {
    this.touch();
    this.fingerX = x;
    if (this.carry) {
      const p = this.spot(x, y, 'y', 0);
      const cell = this.cellAt(x, y);
      const can = this.canMoveTo(this.carry, cell);
      // 先算世界坐标，再换算到院子的局部坐标：房子朝向再怎么转，拖动方向都和手指一致
      const world = new THREE.Vector3((cell ? cell.x : p.x) + this.carryOff.x, 2, (cell ? cell.z : p.z) + this.carryOff.z);
      this.carry.g.updateMatrixWorld(true);
      this.carry.house.position.copy(this.carry.yard.worldToLocal(world));
      this.moveMark.visible = !!cell;
      if (cell) {
        this.moveMark.position.set(cell.x, 0.08, cell.z);
        this.moveMark.material.color.setHex(can ? 0x62d98a : 0xf07b7b);
      }
      return;
    }
    if (Math.hypot(x - this.from[0], y - this.from[1]) > 10) this.panned = true;
    if (!this.panned) return;
    this.pxTo = clamp(this.panFrom[0] - (x - this.from[0]) * this.panKX, PAN_X[0], PAN_X[1]);
    this.pzTo = clamp(this.panFrom[1] - (y - this.from[1]) * this.panKZ, PAN_Z[0], PAN_Z[1]);
  }
  mapUp(x, y, cancel) {
    const from = this.carry;
    if (!from) { if (!this.panned && !cancel) this.tapMap(x, y); return; }
    this.carry = null;
    this.moveMark.visible = false;
    const target = cancel ? null : this.cellAt(x, y);
    if (target && (target.gx !== from.gx || target.gz !== from.gz) && moveHouse({ gx: from.gx, gz: from.gz }, { gx: target.gx, gz: target.gz })) {
      sfx.ding();
      this.puff(target.x + 2, 1, target.z + 2, 14, 0xfff0c0);
      this.bumpCell(from.gx, from.gz);
      this.bumpCell(target.gx, target.gz);
      const pending = this.farmMovePending;
      if (pending && from.gx === pending.gx && from.gz === pending.gz) {
        this.farmMovePending = null;
        this.setMoving(false);
        this.setMode('farmExpand');
        this.say('site_farm_moved', `房子免费搬好啦！再点一次那块地，就能花 ${FARM_PLOT_STARS} 颗星拓宽农场！`, null);
      }
      return;
    }
    from.house.position.copy(from.house.userData.home);
    if (target && (target.gx !== from.gx || target.gz !== from.gz)) {
      sfx.nope();
      if (gridCode(target.gx, target.gz) === 'b') this.say('site_move_no', '这块地坑坑洼洼，要先压平！', null);
      else this.say('site_move_bad', '这里不能放房子哦，选一块空地吧！', null);
    }
  }

  tapMap(cx, cy) {
    if (this.phase !== 'map') return;
    const p = this.spot(cx, cy, 'y', 0);
    if (this.mode === 'lot' || this.mode === 'road') {
      const cell = this.cellAt(cx, cy);
      if (!cell) return;
      if (this.mode === 'lot') {
        if (!this.canAddLot(cell.gx, cell.gz)) { sfx.nope(); return; }
        if (account.totalStars < NEW_LOT_STARS) {
          sfx.nope();
          this.say('site_lot_no_star', `星星不够啦！开一块新地块要 ${NEW_LOT_STARS} 颗星，先去赚点星星吧！`, null);
          return;
        }
        this.askLot(cell);
        return;
      }
      if (!this.canAddRoad(cell.gx, cell.gz)) { sfx.nope(); return; }
      this.askRoad(cell.gx, cell.gz);
      return;
    }
    if (this.mode === 'farmClaim' || this.mode === 'farmExpand') {
      this.tapFarm(this.cellAt(cx, cy));
      return;
    }
    const car = this.traffic.find((c) => Math.abs(p.x - c.x) < 3.4 && Math.abs(p.z - c.z) < 2.4);
    if (car) { car.hop = 1; sfx.honk(); return; }
    if (!this.moving && this.shop?.visible && this.ray.intersectObject(this.shop.userData.hit).length) {
      sfx.ding();
      this.onShop?.();
      return;
    }
    if (!this.moving && this.ray.intersectObject(this.tower.userData.hit).length) { sfx.ding(); this.close(); this.onFactory(); return; }
    const os = !this.moving ? this.tapOrderShop(cx, cy) : null;
    if (os) {
      sfx.ding();
      const o = activeOrder();
      if (o && o.shop === os && o.stage === 'deliver') { this.startDelivery(os); return; }
      if (os === 'depot') {
        if (o && o.shop === 'bakery') { collectAll(); this.say('ord_depot_tip', '原料领好啦，照着供货单搬上车吧！', null); openLoad(); }
        else { this.say('ord_depot_tip', '先接下面包店的供货单，再来货站领材料吧！', null); openSheet(); }
        return;
      }
      this.onDelivery?.({ shop: os, stage: o?.shop === os && progress().done ? 'load' : 'ask' });
      return;
    }
    const cell = this.cellAt(cx, cy);
    const rec = cell && this.blocks.get(cellKey(cell.gx, cell.gz));
    if (!rec) return;
    if (rec.kind === 'farm') { // 点已经圈好的农场用地：直接进农场照顾小动物
      if (this.moving) return;
      sfx.ding();
      rec.hop = 1;
      this.puff(cell.x, 1.2, cell.z, 10, 0xa8e58a, 0.7);
      if (!farmReady()) {
        this.say('site_farm_guide', '农场用地还差一块，去「知识小铺 → 徽章图鉴」申请吧！', null);
        return;
      }
      this.close();
      this.onFarm?.();
      return;
    }
    if (rec.h) { // 点一点盖好的房子：市政楼进救援档案室，普通房子换颜色加装饰
      sfx.pop();
      rec.hop = 1;
      this.puff(cell.x + 3.2, 2.4, cell.z + 2.6, 6, 0xf28b82, 0.6);
      const house = houseAt(cell.gx, cell.gz);
      if (house && HQ_NAMES[house.t]) {
        this.touch();
        this.openRescueBookFrom(cell);
      } else this.openDress(cell);
      return;
    }
    if (this.moving) return;
    const code = gridCode(cell.gx, cell.gz);
    if (code !== 'l' && code !== 'b' && code !== 'f') return;
    sfx.ding();
    if (code === 'b' && !isCarUnlocked('roller')) {
      const need = carPrice('roller') - account.totalStars;
      $('#siteLockPic').src = this.photos[VEHICLES.findIndex((v) => v.id === 'roller')];
      $('#siteLockTip').textContent = need > 0 ? `压路机要 ${carPrice('roller')} 颗星，再攒 ${need} 颗就够啦！` : `用 ${carPrice('roller')} 颗星，带压路机回家！`;
      $('#siteLockYes').textContent = '带它回家';
      $('#siteLockYes').hidden = need > 0;
      $('#siteLock').hidden = false;
      this.lockYes = () => {
        if (!unlockCar('roller')) return;
        sfx.badge();
        this.showStars();
        this.build({ gx: cell.gx, gz: cell.gz });
      };
      this.say(need > 0 ? 'site_bumpy_lock' : 'site_bumpy_buy', '这块地坑坑洼洼，要先压平！', null);
      return;
    }
    this.build({ gx: cell.gx, gz: cell.gz });
  }

  /* ---------- 新地块：先确认花 100 颗星，再开地 ---------- */
  askLot(cell) {
    this.lotPick = { gx: cell.gx, gz: cell.gz };
    $('#siteLotInfo').textContent = `开一块新地块要 ${NEW_LOT_STARS} 颗星，现在有 ⭐ ${account.totalStars} 颗。开了就能盖新房子啦！`;
    $('#siteLotOk').textContent = `✨ 花 ${NEW_LOT_STARS} 颗星开地`;
    $('#siteLotBox').hidden = false;
    this.touch();
    this.say('site_lot_box', `开一块新地块要 ${NEW_LOT_STARS} 颗星，现在就开吗？`, null);
  }
  closeLotBox() {
    $('#siteLotBox').hidden = true;
    this.lotPick = null;
    sfx.pop();
    this.touch();
  }
  confirmLot() {
    const pick = this.lotPick;
    if (!pick) return;
    $('#siteLotBox').hidden = true;
    this.lotPick = null;
    if (!this.canAddLot(pick.gx, pick.gz) || !addLot(pick.gx, pick.gz)) {
      sfx.nope();
      this.say('site_lot_no_star', `星星不够啦！开一块新地块要 ${NEW_LOT_STARS} 颗星，先去赚点星星吧！`, null);
      this.touch();
      return;
    }
    this.showStars();
    this.bumpCell(pick.gx, pick.gz);
    sfx.ding();
    this.puff(pick.gx * CELL, 1.4, pick.gz * CELL, 12, 0xffe08a, 0.7);
    this.setMode(null);
    this.say('site_add', '哇，小镇变大啦！点一点新地块，盖一座房子吧！', null);
  }

  /* ---------- 阳光农场：首次圈 2 块相邻空地 / 拓宽 1 块 / 遇房免费搬家 ---------- */
  tapFarm(cell) {
    if (!cell) return;
    const key = cellKey(cell.gx, cell.gz);
    if (!this.canFarmPick(cell.gx, cell.gz)) {
      sfx.nope();
      this.say('site_farm_bad', this.mode === 'farmClaim'
        ? '要点发亮的空地哦，两块还要挨在一起！'
        : '要挨着农场的地方才行，点发亮的那几格试试！', null);
      return;
    }
    if (this.mode === 'farmClaim') {
      const at = this.farmPickKeys.indexOf(key);
      if (at >= 0) {
        this.farmPickKeys.splice(at, 1);
        sfx.pop();
        this.farmPickTip();
        this.hintKey = '';
        return;
      }
      if (this.farmPickKeys.length >= FARM_INITIAL_PLOTS) { sfx.nope(); return; }
      if (this.farmPickKeys.length) {
        const [px, pz] = this.farmPickKeys[0].split(',').map(Number);
        if (Math.abs(px - cell.gx) + Math.abs(pz - cell.gz) !== 1) {
          sfx.nope();
          this.say('site_farm_adj', '农场的两块地要挨在一起哦，点旁边那一块吧！', null);
          return;
        }
      }
      this.farmPickKeys.push(key);
      sfx.pop();
      this.farmPickTip();
      this.hintKey = '';
      if (this.farmPickKeys.length === FARM_INITIAL_PLOTS) {
        const total = FARM_PLOT_STARS * FARM_INITIAL_PLOTS;
        if (account.totalStars < total) {
          sfx.nope();
          this.say('site_farm_no_star', `圈 ${FARM_INITIAL_PLOTS} 块农场用地要 ${total} 颗星，现在有 ⭐${account.totalStars}，先去赚点星星吧！`, null);
          return;
        }
        this.askFarmBox({
          kind: 'claim',
          title: '圈成阳光农场',
          info: `这 ${FARM_INITIAL_PLOTS} 块相邻空地会围成农场，一共花 ${total} 颗星（现在有 ⭐${account.totalStars}）。每块地能养 ${FARM_UNITS_PER_PLOT} 个单位格的小动物！`,
          ok: `✨ 花 ${total} 颗星圈地`,
        });
      }
      return;
    }
    if (houseAt(cell.gx, cell.gz)) {
      this.askFarmBox({
        kind: 'move', gx: cell.gx, gz: cell.gz,
        title: '先帮房子免费搬家',
        info: `这一格上已经有一座房子啦。搬家完全免费：点确认后按住房子拖到旁边的空地，再把这一格拓宽成农场（拓宽另需 ${FARM_PLOT_STARS} 颗星）。`,
        ok: '🏠 免费搬家',
      });
      return;
    }
    if (account.totalStars < FARM_PLOT_STARS) {
      sfx.nope();
      this.say('site_farm_no_star', `拓宽一块农场用地要 ${FARM_PLOT_STARS} 颗星，现在有 ⭐${account.totalStars}，先去赚点星星吧！`, null);
      return;
    }
    this.askFarmBox({
      kind: 'expand', gx: cell.gx, gz: cell.gz,
      title: '拓宽阳光农场',
      info: `把这一格拓宽成农场要 ${FARM_PLOT_STARS} 颗星（现在有 ⭐${account.totalStars}），可以多养 ${FARM_UNITS_PER_PLOT} 个单位格的小动物！`,
      ok: `✨ 花 ${FARM_PLOT_STARS} 颗星拓宽`,
    });
  }
  askFarmBox(cfg) {
    this.farmConfirm = cfg;
    $('#siteFarmTitle').textContent = cfg.title;
    $('#siteFarmInfo').textContent = cfg.info;
    $('#siteFarmOk').textContent = cfg.ok;
    $('#siteFarmBox').hidden = false;
    this.touch();
    this.say('site_farm_confirm', cfg.info, null);
  }
  closeFarmBox() {
    $('#siteFarmBox').hidden = true;
    this.farmConfirm = null;
    sfx.pop();
    this.touch();
  }
  confirmFarm() {
    const cfg = this.farmConfirm;
    if (!cfg) return;
    $('#siteFarmBox').hidden = true;
    this.farmConfirm = null;
    if (cfg.kind === 'claim') {
      const keys = [...this.farmPickKeys];
      const total = FARM_PLOT_STARS * FARM_INITIAL_PLOTS;
      if (!farmClaim(keys)) {
        sfx.nope();
        this.say('site_farm_no_star', `星星不够啦！圈 ${FARM_INITIAL_PLOTS} 块地要 ${total} 颗星。`, null);
        return;
      }
      for (const k of keys) {
        const [gx, gz] = k.split(',').map(Number);
        this.bumpCell(gx, gz);
        this.puff(gx * CELL, 1.2, gz * CELL, 14, 0xa8e58a, 0.8);
      }
      this.showStars();
      this.setMode(null);
      sfx.badge();
      this.say('site_farm_done', '阳光农场围好啦！点一下农场的地，或者「出任务」→「阳光农场」，就能去照顾小动物咯！', null);
      return;
    }
    if (cfg.kind === 'move') {
      this.farmMovePending = { gx: cfg.gx, gz: cfg.gz };
      this.setMode(null);
      this.setMoving(true);
      sfx.pop();
      this.say('site_farm_move', '按住挡住农场的那栋房子，拖到旁边的空地上，搬家免费哦！', null);
      return;
    }
    if (cfg.kind === 'expand') {
      const key = cellKey(cfg.gx, cfg.gz);
      if (!farmExpand(key)) {
        sfx.nope();
        this.say('site_farm_no_star', farm().plots.length >= FARM_MAX_PLOTS
          ? `农场已经扩到最大 ${FARM_MAX_PLOTS} 块地啦！`
          : `星星不够啦！拓宽一块地要 ${FARM_PLOT_STARS} 颗星。`, null);
        return;
      }
      this.bumpCell(cfg.gx, cfg.gz);
      for (const [dx, dz] of DIRS) this.bumpCell(cfg.gx + dx, cfg.gz + dz);
      this.puff(cfg.gx * CELL, 1.2, cfg.gz * CELL, 14, 0xa8e58a, 0.8);
      this.showStars();
      this.setMode(null);
      sfx.badge();
      this.say('site_farm_wide', `农场扩到 ${farm().plots.length}/${FARM_MAX_PLOTS} 块啦！整个农场多了 12 点容量～`, null);
    }
  }

  /* ---------- 修路：确认花星星，工程车接力或者直接修好 ---------- */
  askRoad(gx, gz) {
    const price = townRoadPrice(1);
    if (account.totalStars < price) {
      sfx.nope();
      this.say('site_road_no_star', `星星不够啦！修一格路要 ${price} 颗星，先去赚点星星吧！`, null);
      return;
    }
    this.roadPick = { gx, gz };
    $('#siteRoadInfo').textContent = `修一格 10 米的路要 ${price} 颗星。现在有 ⭐ ${account.totalStars} 颗。工程车来修或者直接修好，花一样的星星。`;
    $('#siteRoadBox').hidden = false;
    this.touch();
    this.say('site_road_box', `修这一格路要 ${price} 颗星。想让工程车来修，还是直接修好呀？`, null);
  }
  confirmRoad(skip) {
    const pick = this.roadPick;
    if (!pick) return;
    $('#siteRoadBox').hidden = true;
    this.roadPick = null;
    const price = townRoadPrice(1);
    if (account.totalStars < price) { sfx.nope(); this.say('site_road_no_star', `星星不够啦！修一格路要 ${price} 颗星，先去赚点星星吧！`, null); return; }
    this.setMode(null);
    if (skip) {
      if (!addRoad(pick.gx, pick.gz)) { sfx.nope(); this.say('site_road_no_star', `星星不够啦！修一格路要 ${price} 颗星，先去赚点星星吧！`, null); return; }
      this.showStars();
      this.bumpRoad(pick.gx, pick.gz);
      sfx.ding();
      sfx.whoosh();
      this.puff(pick.gx * CELL, 1.2, pick.gz * CELL, 14, 0xd7dbe0, 0.8);
      this.say('site_road_skip', '好的，马路直接修好啦！', null);
      return;
    }
    this.roadJob = new RoadWork(this, pick);
    this.roadJob.start();
  }

  // 顶栏步骤条：修马路时显示要接力的四辆工程车
  setSteps(cars) {
    const box = $('#siteSteps');
    box.replaceChildren(...cars.map((id) => {
      const d = document.createElement('span');
      const img = document.createElement('img');
      img.src = this.photos[VEHICLES.findIndex((v) => v.id === id)];
      img.alt = '';
      d.append(img);
      return d;
    }));
    box.hidden = false;
    $('#siteTop')?.classList.add('stepsOn');
  }
  markSteps(done, now) {
    [...$('#siteSteps').children].forEach((d, i) => { d.className = i < done ? 'ok' : i === now ? 'now' : ''; });
  }
  hideSteps() {
    $('#siteSteps').hidden = true;
    $('#siteTop')?.classList.remove('stepsOn');
    $('#townName').hidden = false;
  }
  // 长按按钮（修路工程车用）
  hold(text) {
    const b = $('#siteHold');
    this.holding = false;
    b.classList.remove('on');
    if (!text) { b.hidden = true; return; }
    b.textContent = text;
    b.hidden = false;
  }

  build(lot) {
    this.chooseShape(lot);
  }

  // 选好房子后先问：工程车来盖（50 星，做任务能拿回几颗），还是花同样的星星直接盖好
  askHouse(kind) {
    this.pendingHouse = kind;
    $('#siteHouseInfo').textContent = `盖「${HOUSES[kind].name}」要 ${HOUSE_BUILD_STARS} 颗星：工程车来盖，做任务还能拿回几颗星；直接盖好也是 ${HOUSE_BUILD_STARS} 颗星。现在有 ⭐ ${account.totalStars} 颗。`;
    $('#siteHouseSkip').textContent = `✨ 花 ${HOUSE_BUILD_STARS} 颗星直接盖好`;
    $('#siteHouseBox').hidden = false;
    this.touch();
    this.say('site_house_box', `盖「${HOUSES[kind].name}」要 ${HOUSE_BUILD_STARS} 颗星。想让工程车来盖，还是直接盖好呀？`, null);
  }
  closeHouseBox() {
    $('#siteHouseBox').hidden = true;
    this.pendingHouse = null;
    sfx.pop();
    this.touch();
    if (this.lot) this.chooseShape(this.lot); // 回去重新挑房子，不扣星
  }
  confirmHouse(skip) {
    const kind = this.pendingHouse;
    if (!kind) return;
    if (account.totalStars < HOUSE_BUILD_STARS) {
      sfx.nope();
      $('#siteHouseInfo').textContent = `星星不够啦！盖一栋房子要 ${HOUSE_BUILD_STARS} 颗星（现在有 ${account.totalStars} 颗），先去赚点星星吧！`;
      this.say('site_house_no_star', `星星不够啦！盖一栋房子要 ${HOUSE_BUILD_STARS} 颗星，先去赚点星星吧！`, null);
      return;
    }
    $('#siteHouseBox').hidden = true;
    if (skip) {
      sfx.ding();
      this.skipBuild(kind);
      return;
    }
    // 工程车来盖：先点名，要用的车有趴窝的，就先去修，不会盖到一半卡住
    const lot = this.lot;
    const crew = [...(isBumpy(lot.gx, lot.gz) ? ['roll'] : []), 'dig', 'load', 'dump', 'doze', 'pour', 'lift'].map((k) => this.all[k].car);
    const id = crew.find((c) => !canDrive(c));
    this.pendingHouse = null;
    if (id) {
      const i = VEHICLES.findIndex((v) => v.id === id);
      $('#siteLockPic').src = this.photos[i];
      $('#siteLockTip').textContent = `${VEHICLES[i].name}坏啦！先修好它，再来盖房子！`;
      $('#siteLockYes').textContent = '去修车';
      $('#siteLockYes').hidden = false;
      $('#siteLock').hidden = false;
      this.lockYes = () => this.repair(id, lot);
      this.say('town_need_fix', '盖房子要用的车坏啦，先去修好它！', null);
      return;
    }
    this.start(kind);
  }
  // 花星星直接盖好：不经过工程车接力，房子直接落成（不再发盖房星星）
  skipBuild(kind) {
    this.clear();
    this.parkCruise();
    this.kind = kind;
    this.color = defaultRoof(kind);
    this.time = 0;
    this.wait = 0;
    this.got = 0;
    this.paid = true;
    this.doneAt = 1.6;
    this.steps = [];
    this.pendingHouse = null;
    this.round = new THREE.Group();
    this.scene.add(this.round);
    this.fill = new THREE.Mesh(new THREE.PlaneGeometry(PIT.w, PIT.d), new THREE.MeshBasicMaterial({ color: 0xc7ccd0 }));
    this.fill.rotation.x = -Math.PI / 2;
    this.fill.position.y = SLAB;
    this.level = SLAB;
    this.round.add(this.fill);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true, depthTest: false }));
    this.ring.visible = false;
    this.round.add(this.ring);
    this.showTown();
    const house = fullHouse(kind, this.color);
    this.deco = house;
    this.round.add(house);
    if (!addHouse(kind, this.color, this.lot.gx, this.lot.gz)) { sfx.nope(); return; }
    this.showStars();
    this.bumpCell(this.lot.gx, this.lot.gz);
    this.family = residents(kind);
    this.family.forEach((m, i) => { m.position.set(6.4 + i * 2.2, 0, 4.7); this.round.add(m); });
    this.phase = 'done';
    this.hideSteps();
    ['#siteStreet', '#siteZoomBar', '#siteTask', '#townName'].forEach((s) => { $(s).hidden = true; });
    $('#siteExit').hidden = false;
    $('#siteDone').hidden = true;
    $('#siteText').textContent = `${HOUSES[kind].name}盖好啦！`;
    $('#siteDoneTitle').textContent = `${HOUSES[kind].name}盖好啦！`;
    $('#siteDoneStars').textContent = `花 ${HOUSE_BUILD_STARS} 颗星星，直接盖好啦！`;
    $('#siteDoneTip').textContent = '房子会一直留在小镇里！';
    sfx.badge();
    this.confetti(60);
    this.say('site_house_skip', `好的，花 ${HOUSE_BUILD_STARS} 颗星，${HOUSES[kind].name}直接盖好了！`, null);
  }

  // 房子的小照片，只拍一次
  houseIcon(t) {
    if (this.icons[t]) return this.icons[t];
    const r = this.renderer;
    const sc = new THREE.Scene();
    sc.background = new THREE.Color(0xd9efe6);
    sc.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 2.4), new THREE.DirectionalLight(0xfff4e0, 2));
    const m = fullHouse(t, defaultRoof(t));
    sc.add(m);
    const cam = new THREE.PerspectiveCamera(30, 1.2, 0.5, 100);
    cam.position.set(6, 7, 17);
    cam.lookAt(0, 3.5, 0);
    this.icons[t] = snapshot(r, sc, cam, 240, 200);
    this.drop(m);
    return this.icons[t];
  }

  // 一排图片卡，点一张
  cards(list, onPick) {
    const box = $('#sitePick');
    box.className = `n${list.length}`;
    box.replaceChildren(...list.map(({ id, img, label }) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.id = id;
      const i = document.createElement('img');
      i.src = img;
      i.alt = '';
      i.draggable = false;
      const s = document.createElement('span');
      s.textContent = label;
      b.append(i, s);
      b.onclick = () => { this.touch(); onPick(id, b); };
      return b;
    }));
    box.hidden = false;
  }

  chooseShape(lot) {
    this.lot = lot;
    this.chooseTab = 'home';
    $('#siteChoose').hidden = false;
    this.renderChoose();
    this.say('site_shape', '你想盖哪一种房子？', null);
  }
  // 取消选房：不扣星、不留选中的地块，随时可以再点空地重新选
  closeChoose() {
    $('#siteChoose').hidden = true;
    this.lot = null;
    sfx.pop();
    this.touch();
    if (this.phase === 'map') $('#siteText').textContent = '点一块空地，盖一座房子！';
  }
  closeDress() {
    $('#siteDress').hidden = true;
    this.dressCell = null;
    sfx.pop();
    this.touch();
  }
  // 住宅 5 种 + 50 星解锁的 8 栋小镇设施
  renderChoose() {
    const civic = this.chooseTab === 'civic';
    const allOpen = isHouseUnlocked('police');
    $('#siteTabHome').classList.toggle('on', !civic);
    $('#siteTabCivic').classList.toggle('on', civic);
    $('#siteCivicLock').textContent = allOpen ? '' : `🔒${NEW_HOUSE_STARS}★`;
    const ids = civic ? CIVIC_HOUSE_ORDER : HOUSE_ORDER;
    $('#siteChooseGrid').replaceChildren(...ids.map((t) => {
      const can = isHouseUnlocked(t);
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.id = t;
      b.classList.toggle('locked', !can);
      const img = document.createElement('img');
      img.src = this.houseIcon(t);
      img.alt = '';
      const s = document.createElement('span');
      s.textContent = HOUSES[t].name;
      b.append(img, s);
      if (!can) {
        const l = document.createElement('small');
        l.textContent = `🔒 ${NEW_HOUSE_STARS}★ 解锁`;
        b.append(l);
      }
      b.onclick = () => {
        this.touch();
        if (!can) {
          b.classList.remove('no');
          void b.offsetWidth;
          b.classList.add('no');
          sfx.nope();
          $('#siteText').textContent = `攒够 ${NEW_HOUSE_STARS} 颗星就能解锁 8 栋小镇设施啦！现在有 ⭐ ${account.totalStars} 颗`;
          return;
        }
        $('#siteChoose').hidden = true;
        sfx.ding();
        this.askHouse(t);
      };
      return b;
    }));
  }

  // 点已盖好的房子：8 星换屋顶/外墙颜色、12 星加一件装饰
  dressPrice(patch) { return patch.decor !== undefined ? DECOR_STARS : PAINT_STARS; }
  openDress(cell, keepCell) {
    if (!keepCell) this.dressCell = { gx: cell.gx, gz: cell.gz };
    const h = this.dressCell && houseAt(this.dressCell.gx, this.dressCell.gz);
    if (!h) { $('#siteDress').hidden = true; this.dressCell = null; return; }
    const hex = (c) => '#' + c.toString(16).padStart(6, '0');
    $('#siteDressTitle').textContent = `${HOUSES[h.t].name} · 装扮`;
    $('#siteDressTip').textContent = `换一次颜色 ${PAINT_STARS} 颗星、加一件装饰 ${DECOR_STARS} 颗星 ⭐（拆装饰和转向免费，现在有 ${account.totalStars} 颗）`;
    const opt = (label, color, on, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.classList.toggle('on', !!on);
      if (color) { const i = document.createElement('i'); i.className = 'swatch'; i.style.background = color; b.append(i); }
      const s = document.createElement('span'); s.textContent = label; b.append(s);
      b.onclick = () => { this.touch(); fn(); };
      return b;
    };
    $('#siteDressRoof').replaceChildren(...Object.entries(ROOFS).map(([id, r]) => opt(r.zh, hex(r.color), h.c === id, () => this.dress({ c: id }))));
    $('#siteDressWall').replaceChildren(
      opt('原色', hex(HOUSES[h.t].wall), !h.w, () => this.dress({ w: '' })),
      ...Object.entries(WALLS).map(([id, w]) => opt(w.zh, hex(w.color), h.w === id, () => this.dress({ w: id }))),
    );
    const have = h.d || [];
    $('#siteDressDecor').replaceChildren(...Object.entries(DECORS).map(([id, label]) => opt(have.includes(id) ? `${label} ✓` : label, null, have.includes(id), () => this.dress({ decor: id }))));
    $('#siteDress').hidden = false;
  }
  dress(patch) {
    const cell = this.dressCell;
    if (!cell) return;
    if (!paintHouse(cell.gx, cell.gz, patch)) {
      if (patch.r === undefined) {
        sfx.nope();
        $('#siteDressTip').textContent = `星星不够啦！这次装扮要 ${this.dressPrice(patch)} 颗星 ⭐`;
      }
      return;
    }
    sfx.ding();
    this.showStars();
    this.bumpCell(cell.gx, cell.gz);
    this.openDress(cell, true);
    const x = cell.gx * CELL, z = cell.gz * CELL;
    this.puff(x + 2, 2.4, z + 3, 12, 0xffe08a, 0.7);
    $('#siteText').textContent = patch.r !== undefined ? '房子转好啦，门正对着你想看的方向！' : '打扮好啦！小镇更漂亮了！';
  }

  start(kind) {
    this.clear();
    this.parkCruise();
    this.kind = kind;
    this.need = 3 + ((account.builtHouses.length + 1) % 3); // 第一次 4 铲，以后 5 铲、3 铲轮着来
    this.time = 0;
    this.paid = false;
    this.got = 0;
    this.doneAt = 0;
    this.round = new THREE.Group();
    this.scene.add(this.round);
    this.level = 0.004;
    const bumpy = isBumpy(this.lot.gx, this.lot.gz);
    this.steps = [...(bumpy ? ['roll'] : []), 'dig', 'load', 'dump', 'doze', 'pour', 'lift'].map((k) => ({ ...this.all[k], key: k }));
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(PIT.w, PIT.d), new THREE.MeshBasicMaterial({ color: 0xcaa671 }));
    fill.rotation.x = -Math.PI / 2;
    this.fill = fill;
    this.spoil = sandHeap(0xb98d5c); // 挖出来的土堆放在最后面，车不从那里走
    this.spoil.position.set(-7.5, 0, -12.6);
    this.spoil.scale.setScalar(0.001);
    this.sand = sandHeap(); // 沙堆在左后方，离车道有一段距离
    this.sand.position.set(-18, 0, -7);
    this.gravel = gravelHeaps();
    this.gravel.visible = false;
    this.path = makePath();
    this.path.visible = bumpy;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true, depthTest: false }));
    ring.renderOrder = 4;
    ring.visible = false;
    this.ring = ring;
    this.round.add(fill, this.spoil, this.sand, this.gravel, this.path, ring);
    this.showTown();
    $('#siteDone').hidden = true;
    $('#siteStreet').hidden = $('#siteZoomBar').hidden = $('#siteTask').hidden = $('#townName').hidden = true;
    $('#siteExit').hidden = false;
    // 做完的任务亮出小车照片，没做的只画圆点，不提前告诉答案
    $('#siteSteps').hidden = false;
    $('#siteTop')?.classList.add('stepsOn');
    $('#siteSteps').replaceChildren(...this.steps.map((s) => {
      const d = document.createElement('span');
      const img = document.createElement('img');
      img.src = this.photos[VEHICLES.findIndex((v) => v.id === s.car)];
      img.alt = '';
      d.append(img);
      return d;
    }));
    this.at = -1;
    this.phase = 'intro';
    this.wait = 0;
    this.eye.set(2, 12, 32);
    this.look.set(0, 2.4, -2);
    if (CIVIC_HOUSE_ORDER.includes(this.kind)) {
      $('#siteText').textContent = `我们来盖：${HOUSES[this.kind].name}！`;
      hush();
    } else this.say(`site_open_${this.kind}`, `我们来盖：${HOUSES[this.kind].name}！`, null);
  }

  // 工地旁边的邻居，远远地站在工地后面
  showTown() {
    this.drop(this.town);
    this.town = new THREE.Group();
    const near = account.builtHouses
      .filter((h) => !(h.gx === this.lot.gx && h.gz === this.lot.gz))
      .sort((a, b) => (Math.abs(a.gx - this.lot.gx) + Math.abs(a.gz - this.lot.gz)) - (Math.abs(b.gx - this.lot.gx) + Math.abs(b.gz - this.lot.gz)))
      .slice(0, 3);
    near.forEach((h, i) => {
      const m = fullHouse(h.t, h.c, h.w, h.d);
      m.position.set([3.5, 15, -16.5][i], 0, -20);
      this.town.add(m);
    });
    this.scene.add(this.town);
  }

  showStars() { $('#siteStars').textContent = `⭐ ${account.totalStars}`; }
  // 得到星星：马上入账，并让孩子看见它飞进去
  reward(n) {
    addStars(n);
    this.got += n;
    const f = $('#siteFly');
    f.textContent = `⭐ +${n}`;
    f.hidden = false;
    f.classList.remove('go');
    void f.offsetWidth; // 重新播放动画
    f.classList.add('go');
    clearTimeout(this.flyT);
    this.flyT = setTimeout(() => { f.hidden = true; this.showStars(); }, 1300);
  }

  drop(g) {
    if (!g) return;
    g.removeFromParent();
    g.traverse((o) => { o.geometry?.dispose(); });
  }

  clear() {
    if (this.roadJob) this.roadJob.abort();
    this.roadJob = null;
    if (this.hintGroup) { this.drop(this.hintGroup); this.hintGroup = null; }
    this.hintKey = '';
    this.roadPick = null;
    Object.keys(this.cars).forEach((id) => this.park(id));
    this.bits.forEach((b) => b.m.removeFromParent());
    this.bits = [];
    this.drop(this.round);
    this.round = null;
    this.holding = false;
    this.finger = null;
    this.held = null;
    this.reading = null;
    this.lotPick = null;
    ['#siteHold', '#siteCount', '#siteColors', '#siteHand', '#sitePick', '#sitePhone', '#siteRoadBox', '#siteLotBox', '#siteHouseBox', '#siteFarmBar', '#siteFarmBox'].forEach((s) => { $(s).hidden = true; });
  }

  close() {
    hush();
    bgm.stop();
    this.clear();
    this.parkCruise();
    this.clearBlocks();
    this.setMode(null);
    this.moving = false;
    this.active = false;
    this.phase = null;
    $('#siteUI').hidden = true;
  }

  /* ---------- 车辆 ---------- */
  // from：从哪一侧开进来（-1 左边，1 右边倒车进来）；scene：停在哪个场景（小镇地图里修路时传 map）
  call(id, { x, z = 0, len = 7, from = -1, scene = null }) {
    const rig = this.rigOf(VEHICLES.findIndex((v) => v.id === id), false);
    const b = rig.boxClosed;
    const k = Math.min(1, len / (b.max.x - b.min.x));
    rig.root.scale.setScalar(k);
    rig.root.rotation.set(0, 0, 0);
    setStorybookStyle(rig, true);
    const home = typeof x === 'function' ? x(b, k) : x;
    const car = { id, rig, k, home, x: home + from * 24, z, yaw: 0, q: 0, t: 0, goal: home, from, extra: [] };
    (scene || this.scene).add(rig.root);
    this.cars[id] = car;
    sfx.honk();
    return car;
  }

  park(id) {
    const car = this.cars[id];
    if (!car) return;
    const { rig } = car;
    car.extra.forEach((m) => m.removeFromParent());
    this.reset(rig);
    delete this.cars[id];
  }
  reset(rig) {
    rig.root.removeFromParent();
    rig.act.fn(0, 0, 0);
    if (rig.load) { rig.load.visible = true; rig.load.scale.setScalar(1); }
    setStorybookStyle(rig, false);
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.set(0, 0, 0);
    rig.root.scale.setScalar(1);
    rig.updateGround(0);
  }

  drive(dt) {
    for (const c of Object.values(this.cars)) {
      const old = c.x;
      const d = c.goal - c.x;
      c.x += clamp(d * (1 - Math.exp(-dt * 3.2)), -dt * 17, dt * 17);
      if (Math.abs(d) < 0.02) c.x = c.goal;
      c.rig.roll((c.x - old) / c.k);
      c.t += dt;
      const moving = Math.min(1, Math.abs(c.x - old) / Math.max(dt, 0.001) / 6);
      c.rig.root.position.set(c.x, Math.abs(Math.sin(this.time * 9)) * 0.05 * moving, c.z);
      c.rig.root.rotation.y = c.yaw;
      if (c.pose) c.pose(dt); else c.rig.act.fn(c.q, c.t, dt);
      c.rig.updateGround(0);
      const speaking = talk.on && talk.who === c.id;
      c.rig.face?.update({ lx: 0.4, ly: 0.2, mood: this.happy > 0 ? 'happy' : 'cool', open: speaking ? 0.25 + 0.75 * Math.abs(Math.sin(this.time * 11) * Math.sin(this.time * 5.3)) : 0 });
    }
  }

  /* ---------- 流程 ---------- */
  get step() { return this.steps[this.at]; }
  touch() { this.idle = 0; $('#siteHand').hidden = true; }

  next() {
    this.at++;
    if (this.at >= this.steps.length) { this.finish(); return; }
    [...$('#siteSteps').children].forEach((d, i) => { d.className = i < this.at ? 'ok' : i === this.at ? 'now' : ''; });
    this.touch();
    this.ask();
  }

  // 先说任务，再让孩子选车
  ask() {
    const step = this.step;
    this.phase = 'ask';
    this.wait = 0;
    this.missed = false;
    const all = HELPERS.filter((id) => id !== step.car && !NOT[step.car].includes(id) && isCarUnlocked(id));
    const fit = all.filter(canDrive);
    const pool = fit.length < 2 ? all : fit;
    const ids = mix([step.car, ...mix(pool).slice(0, 2)]);
    this.cards(ids.map((id) => { const i = VEHICLES.findIndex((v) => v.id === id); return { id, img: this.photos[i], label: VEHICLES[i].name }; }), (id, b) => {
      if (this.phase !== 'ask') return;
      if (id !== step.car) { // 选错不扣分：车子介绍自己，再请孩子重新选
        b.disabled = true;
        b.classList.add('no');
        sfx.nope();
        $('#siteText').textContent = SELF[id];
        say(`site_no_${id}`, { who: id });
        return;
      }
      $('#sitePick').hidden = true;
      sfx.ding();
      this.phase = 'enter';
      this.wait = 0;
      this.step.enter();
      this.say(this.step.line, this.step.text);
    });
    this.say(`site_ask_${step.key}`, step.ask, null);
  }

  say(line, text, who = this.step?.car ?? null) {
    this.line = line;
    this.lineWho = who;
    if (text) $('#siteText').textContent = text;
    this.speak();
  }
  speak() {
    if (this.reading) { this.readAll(); return; }
    say(typeof this.line === 'function' ? this.line() : this.line, this.lineWho ? { who: this.lineWho } : {});
  }

  // 这一步做完：夸一句，车开走，换下一辆
  pass(ok) {
    if (this.phase !== 'play') return;
    this.phase = 'leave';
    this.wait = 0;
    this.happy = 2.5;
    this.ring.visible = false;
    ['#siteHold', '#siteCount', '#siteHand'].forEach((s) => { $(s).hidden = true; });
    this.holding = false;
    sfx.ding();
    this.reward(TASK_STARS);
    say(ok, { who: this.step.car });
  }

  finish() {
    if (this.paid) return;
    this.paid = true;
    this.phase = 'done';
    this.wait = 0;
    this.touch();
    [...$('#siteSteps').children].forEach((d) => { d.className = 'ok'; });
    this.deco = extras(this.kind);
    this.deco.scale.setScalar(0.01);
    this.round.add(this.deco);
    this.lamps.forEach((l) => { l.visible = true; });
    if (!addHouse(this.kind, this.color, this.lot.gx, this.lot.gz)) {
      sfx.nope();
      this.say('site_house_no_star', `星星不够啦！盖一栋房子要 ${HOUSE_BUILD_STARS} 颗星，先去赚点星星吧！`, null);
      this.openMap();
      return;
    }
    this.showStars();
    this.bumpCell(this.lot.gx, this.lot.gz);
    this.family = residents(this.kind);
    this.family.forEach((m, i) => { m.position.set(17 + i * 2.4, 0, 4.7); this.round.add(m); });
    sfx.badge();
    this.confetti(60);
    $('#siteText').textContent = `${HOUSES[this.kind].name}盖好啦！`;
    $('#siteDoneTitle').textContent = `${HOUSES[this.kind].name}盖好啦！`;
    $('#siteDoneStars').textContent = `盖房子花了 ${HOUSE_BUILD_STARS} 颗星，做工程任务拿回 ${this.got} 颗`;
    $('#siteDoneTip').textContent = '房子会一直留在小镇里！';
    say(`site_done_${['school', 'bakery'].includes(this.kind) ? this.kind : 'home'}`);
    ensureHQ();
    this.syncHQ();
    toastRescueBadges(grantBadges());
  }

  /* ---------- 工具 ---------- */
  // 手指点到的位置落在哪个平面上：axis 为 y（地面）或 z（竖着的面）
  spot(cx, cy, axis, value) {
    this.camera.updateMatrixWorld();
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, 1 - ((cy - r.top) / r.height) * 2), this.camera);
    const { origin: o, direction: d } = this.ray.ray;
    return o.clone().addScaledVector(d, (value - o[axis]) / d[axis]);
  }
  screen(v) {
    const p = v.clone().project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
  }
  glow(x, y, z, k = 1) { this.ring.visible = true; this.ring.position.set(x, y, z); this.ring.userData.k = k; }

  puff(x, y, z, n, color, power = 1) {
    this.dotGeo ||= new THREE.IcosahedronGeometry(0.22, 0);
    this.dotMats ||= {};
    const mat = (this.dotMats[color] ||= new THREE.MeshBasicMaterial({ color }));
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.dotGeo, mat);
      m.position.set(x + (Math.random() - 0.5) * 1.4, y, z + (Math.random() - 0.5) * 1.6);
      m.scale.setScalar(0.6 + Math.random() * 0.8);
      (this.phase === 'map' || this.phase === 'road' ? this.map : this.scene).add(m);
      this.bits.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 3).multiplyScalar(power), life: 0.7 });
    }
  }
  confetti(n, x = 0, z = 0) {
    const colors = [0xf28b82, 0xf9c74f, 0x7bc8a4, 0x7fb4e6, 0xc79be0];
    for (let i = 0; i < n; i++) {
      this.puff(x + (Math.random() - 0.5) * 12, 8 + Math.random() * 5, z + 3 + Math.random() * 3, 1, colors[i % 5], 0.4);
      this.bits[this.bits.length - 1].life = 2.6;
      this.bits[this.bits.length - 1].slow = true;
    }
  }

  /* ---------- 1. 挖掘机挖地基 ---------- */
  dig() {
    return {
      car: 'excavator', ask: '要挖一个大坑，谁会挖土？', line: 'site_dig', text: TEXT.dig,
      enter: () => {
        this.path.visible = false;
        this.n = 0;
        this.scoop = 0;
        const c = this.call('excavator', { x: (b, k) => -PIT.w / 2 - 2.5 * k, len: 8.6 });
        c.pose = () => c.rig.act.fn(this.scoop > 0 ? 1 : 0, ((1 - this.scoop) * Math.PI * 2) / 2.6, 0);
      },
      hint: () => ({ kind: 'tap', a: this.ring.position }),
      down: () => {
        if (this.scoop > 0 || this.n >= 3) return;
        this.scoop = 1;
        this.bite = false;
        sfx.whoosh();
      },
      update: (dt) => {
        const x = -3.3; // 铲斗落下来的地方
        if (this.phase === 'play' && this.scoop <= 0 && this.n < 3) this.glow(x, this.level + 0.05, 0.2, 1.1); else this.ring.visible = false;
        if (this.scoop > 0) {
          this.scoop = Math.max(0, this.scoop - dt / 1.7);
          if (!this.bite && this.scoop < 0.5) {
            this.bite = true;
            this.n++;
            sfx.snow();
            this.puff(x, this.level + 0.3, 0.2, 14, 0xb98d5c);
          }
          if (this.scoop === 0 && this.n >= 3) this.pass('site_dig_ok');
        }
        this.level += ((-PIT.deep * this.n) / 3 - this.level) * (1 - Math.exp(-dt * 5));
        this.fill.material.color.lerp(new THREE.Color(0xa67c50), dt * this.n * 0.8);
        const s = Math.max(0.001, this.n * 0.3);
        this.spoil.scale.setScalar(lerp(this.spoil.scale.x, s, 1 - Math.exp(-dt * 4)));
      },
    };
  }

  /* ---------- 2. 铲车装车，一边装一边数 ---------- */
  load() {
    return {
      car: 'loader', ask: '要把沙石铲起来装上车，谁来帮忙？', cam: [-13.6, 1.6, -3], line: () => `site_load_${this.need}`,
      enter: () => {
        this.level = -PIT.deep;
        this.n = 0;
        this.cycle = 0;
        this.step.text = `请装 ${this.need} 大铲，点一点沙堆！`;
        const truck = this.call('dump', { x: -8.8, z: LANE_Z, len: 7.6 });
        truck.rig.load.visible = false;
        truck.goal = truck.home;
        const c = this.call('loader', { x: -18.2, z: LANE_Z, len: 7 });
        const heap = scoopHeap();
        heap.visible = false;
        heap.position.set(0.75, -0.1, 0);
        c.rig.builders.find((b) => b.id === 'lbucket').group.add(heap);
        c.extra.push(heap);
        this.heap = heap;
        const box = $('#siteCount');
        box.replaceChildren(...Array.from({ length: this.need }, (_, i) => { const s = document.createElement('i'); s.textContent = i + 1; return s; }));
        box.hidden = false;
      },
      hint: () => ({ kind: 'tap', a: new THREE.Vector3(-18, 1.4, -6.6) }),
      down: () => {
        if (this.cycle > 0 || this.n >= this.need) return;
        this.cycle = 0.0001;
        this.tipped = false;
        sfx.whoosh();
      },
      update: (dt) => {
        const c = this.cars.loader;
        const truck = this.cars.dump;
        const s = (a, b) => smoothstep(this.cycle, a, b);
        if (this.phase === 'play' && this.cycle <= 0 && this.n < this.need) this.glow(-18, 0.06, -6.8, 2.1); else this.ring.visible = false;
        if (this.cycle > 0) {
          this.cycle += dt / 2.6;
          // 转身对着沙堆 → 铲起来 → 转回来 → 开到车斗边倒进去 → 退回来
          c.yaw = (Math.PI / 2) * (s(0, 0.16) - s(0.42, 0.6));
          c.q = s(0.26, 0.46) - s(0.86, 1);
          c.z = LANE_Z - 0.9 * (s(0.12, 0.26) - s(0.4, 0.54));
          c.goal = c.home + 2.1 * (s(0.56, 0.72) - s(0.84, 1));
          if (this.cycle > 0.26 && !this.tipped) this.heap.visible = true;
          if (this.cycle > 0.76 && !this.tipped) {
            this.tipped = true;
            this.heap.visible = false;
            this.n++;
            truck.rig.load.visible = true;
            $('#siteCount').children[this.n - 1].className = 'on';
            this.puff(truck.x - 1.6, 3.2, LANE_Z, 12, 0xe0bb78);
            sfx.pop();
            say(`site_n${this.n}`);
          }
          if (this.cycle >= 1) {
            this.cycle = 0;
            c.goal = c.home;
            if (this.n >= this.need) this.pass('site_load_ok');
          }
        }
        const k = this.n / this.need;
        if (this.n) truck.rig.load.scale.lerp(new THREE.Vector3(0.75 + 0.25 * k, Math.max(0.2, k), 0.85 + 0.15 * k), 1 - Math.exp(-dt * 6));
        const left = 1 - 0.7 * k;
        this.sand.scale.lerp(new THREE.Vector3(left, left, left), 1 - Math.exp(-dt * 4));
      },
    };
  }

  /* ---------- 3. 自卸车倒石头：按住升，松手停 ---------- */
  dump() {
    return {
      car: 'dump', ask: '坑里要铺石头，谁能运过去？', line: 'site_dump', text: TEXT.dump,
      enter: () => {
        this.amount = 0;
        this.lift3 = 0;
        this.gravel.visible = true;
        this.gravel.children.forEach((m) => m.scale.setScalar(0.001));
        const c = this.call('dump', { x: (b, k) => PIT.w / 2 + 0.5 - b.min.x * k, len: 7.6, from: 1 });
        c.pose = () => c.rig.act.fn(this.lift3, 0, 0);
        this.holdButton('按住');
      },
      hint: () => ({ kind: 'hold', el: $('#siteHold') }),
      down: () => { this.holding = true; },
      update: (dt) => {
        const c = this.cars.dump;
        if (this.holding && this.amount < 1) {
          this.lift3 = Math.min(1, this.lift3 + dt / 1.6);
          if (this.lift3 > 0.45) {
            this.amount = Math.min(1, this.amount + dt / 2.6);
            if (Math.random() < dt * 22) { this.puff(PIT.w / 2 - 0.9, 0.9, 0, 2, Math.random() < 0.5 ? 0xa9a49a : 0xb98a5b, 0.6); }
            if ((this.beat = (this.beat || 0) - dt) < 0) { this.beat = 0.3; sfx.snow(); }
          }
          if (this.amount === 1) this.pass('site_dump_ok');
        }
        if (this.phase === 'leave') this.lift3 = Math.max(0, this.lift3 - dt * 1.3); // 车斗慢慢放下来再开走
        const left = 1 - this.amount;
        c.rig.load.scale.set(0.4 + 0.6 * left, Math.max(0.05, left), 1);
        c.rig.load.visible = left > 0.04;
        this.level = lerp(-PIT.deep, -0.03, this.amount);
        this.fill.material.color.set(0xa67c50).lerp(new THREE.Color(0xb3a48e), Math.min(1, this.amount * 1.6));
        this.gravel.position.y = this.level;
        this.gravel.children.forEach((m) => { const a = (2 - m.userData.j) * 0.26; m.scale.setScalar(Math.max(0.001, smoothstep(this.amount, a, a + 0.45))); });
      },
    };
  }

  /* ---------- 4. 推土机推平：手指左右滑 ---------- */
  doze() {
    return {
      car: 'dozer', ask: '石头堆成了小山，谁能推平它？', line: 'site_doze', text: TEXT.doze,
      enter: () => {
        this.level = -0.03;
        this.amount = 0;
        this.gravel.position.y = 0;
        this.oldX = undefined;
        this.call('dozer', { x: -7.8, len: 6 });
      },
      hint: () => ({ kind: 'swipe', a: new THREE.Vector3(-4, 1, 1), b: new THREE.Vector3(3, 1, 1) }),
      down: (x, y) => { this.lastX = this.spot(x, y, 'z', 0).x; },
      move: (x, y) => {
        const p = this.spot(x, y, 'z', 0).x;
        this.cars.dozer.goal = clamp(this.cars.dozer.goal + (p - this.lastX), -7.8, 1.6);
        this.lastX = p;
      },
      update: (dt) => {
        const c = this.cars.dozer;
        const moved = Math.abs(c.x - (this.oldX ?? c.x));
        this.oldX = c.x;
        if (this.phase !== 'play') return;
        c.q += ((moved > 0.01 ? 1 : 0) - c.q) * (1 - Math.exp(-dt * 6));
        const blade = c.x + c.rig.boxClosed.max.x * c.k;
        // 第一遍把石头推倒铺开，第二遍压实；没碰到推土铲的石头原地不动
        let sum = 0;
        for (const m of this.gravel.children) {
          const u = m.userData;
          const p = m.position;
          if (u.flat === 0 && p.x < blade + 0.3) {
            u.push += blade + 0.3 - p.x;
            m.rotation.z -= (blade + 0.3 - p.x) * 1.6;
            p.x = blade + 0.3;
            u.y = Math.min(u.y, 0.45);
            if (u.push > u.limit || p.x > 4) { u.flat = 1; u.y = 0.1 - u.r; u.z = clamp(p.z * 1.7, -2.4, 2.4); if (p.x > 4) p.x = 4 - u.limit * 0.6; }
          } else if (u.flat === 1) {
            if (blade < p.x - 0.4) u.armed = true;
            else if (u.armed && blade > p.x) { u.flat = 2; u.y = -u.r - 0.1; }
          }
          const k = 1 - Math.exp(-dt * 12);
          p.y = lerp(p.y, u.y, k);
          p.z = lerp(p.z, u.z, k);
          sum += u.flat;
        }
        this.amount = sum / (this.gravel.children.length * 2);
        if (moved > 0.02 && blade > -PIT.w / 2) {
          if (Math.random() < dt * 14) this.puff(blade, 0.4, 0, 2, 0xa9a49a, 0.6);
          if ((this.beat = (this.beat || 0) - dt) < 0) { this.beat = 0.35; sfx.snow(); }
        }
        if (this.amount === 1) this.pass('site_doze_ok');
      },
    };
  }

  /* ---------- 5. 搅拌车浇水泥：到线自动停 ---------- */
  pour() {
    return {
      car: 'mixer', ask: '地基要浇水泥，谁会搅拌水泥？', line: 'site_pour', text: TEXT.pour,
      enter: () => {
        this.amount = 0;
        this.gravel.visible = false;
        const c = this.call('mixer', { x: (b, k) => PIT.w / 2 - 0.7 - b.min.x * k, len: 7.8, from: 1 });
        c.pose = (dt) => c.rig.act.fn(c.q, 0, dt);
        this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 1, 12), new THREE.MeshBasicMaterial({ color: 0xaeb4ba }));
        this.stream.visible = false;
        this.round.add(this.stream);
        this.slab = new THREE.Mesh(new THREE.BoxGeometry(PIT.w, 0.3, PIT.d), new THREE.MeshBasicMaterial({ color: 0xbfc4c8 }));
        this.slab.visible = false;
        this.round.add(this.slab);
        this.holdButton('按住');
      },
      hint: () => ({ kind: 'hold', el: $('#siteHold') }),
      down: () => { this.holding = true; },
      update: (dt) => {
        const c = this.cars.mixer;
        const on = this.holding && this.amount < 1 && this.phase === 'play';
        c.q += ((on ? 1 : 0) - c.q) * (1 - Math.exp(-dt * 4));
        this.stream.visible = on;
        if (on) {
          this.amount = Math.min(1, this.amount + dt / 4);
          const x = c.x + c.rig.boxClosed.min.x * c.k + 0.15;
          const top = 1.4 * c.k;
          this.stream.scale.y = top - this.level;
          this.stream.position.set(x, (top + this.level) / 2, 0);
          if (Math.random() < dt * 12) this.puff(x, this.level + 0.1, 0, 1, 0xc4c9cd, 0.4);
          if ((this.beat = (this.beat || 0) - dt) < 0) { this.beat = 0.28; sfx.splash(); }
          if (this.amount === 1) { this.stream.visible = false; this.pass('site_pour_ok'); }
        }
        this.level = lerp(-0.03, SLAB, this.amount);
        this.slab.visible = this.level > 0.005;
        this.slab.position.y = this.level - 0.15;
        this.fill.material.color.set(0xb3a48e).lerp(new THREE.Color(0xc7ccd0), Math.min(1, this.amount * 2.5));
      },
    };
  }

  /* ---------- 6. 压路机压小路 ---------- */
  roll() {
    return {
      car: 'roller', ask: '地面坑坑洼洼，谁能压平它？', line: 'site_roll', text: TEXT.roll, cam: [0, 1.4, 0],
      enter: () => {
        this.call('roller', { x: -10.6, z: PATH.z, len: 7 });
      },
      hint: () => ({ kind: 'swipe', a: new THREE.Vector3(-8, 1, PATH.z), b: new THREE.Vector3(6, 1, PATH.z) }),
      down: (x, y) => { this.lastX = this.spot(x, y, 'z', PATH.z).x; },
      move: (x, y) => {
        const p = this.spot(x, y, 'z', PATH.z).x;
        const c = this.cars.roller;
        c.goal = clamp(c.goal + (p - this.lastX), -10.6, 5.2);
        this.lastX = p;
      },
      update: (dt) => {
        const c = this.cars.roller;
        const drum = c.x + 2.05 * c.k;
        const { cells, flatMat } = this.path.userData;
        for (const p of cells) {
          if (!p.done && this.phase === 'play' && p.x < drum + 0.55) { p.done = true; p.m.material = flatMat; sfx.click(); this.puff(p.x, 0.2, PATH.z, 3, 0xc7a572, 0.5); }
          if (p.done && p.k > 0) { p.k = Math.max(0, p.k - dt * 6); p.lumps.scale.y = Math.max(0.01, p.k); p.lumps.visible = p.k > 0; }
        }
        if (this.phase === 'play' && cells.every((p) => p.done)) { flattenLot(this.lot.gx, this.lot.gz); this.bumpCell(this.lot.gx, this.lot.gz); this.pass('site_roll_ok'); }
      },
    };
  }

  /* ---------- 7. 起重机吊材料 ---------- */
  lift() {
    return {
      car: 'crane', ask: '墙壁和屋顶很沉，谁能吊起来？', line: 'site_lift', text: TEXT.lift, cam: [1.6, 3, 1],
      enter: () => {
        this.lamps = [];
        this.pieces = [];
        const c = this.call('crane', { x: -2.6, z: -6.4, len: 8, from: 1 });
        c.want = 1;
        c.pose = (dt) => { c.q += ((this.phase === 'leave' ? 0 : 1) - c.q) * (1 - Math.exp(-dt * 2)); c.rig.act.fn(c.q, 0, dt); };
        this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 6), new THREE.MeshBasicMaterial({ color: 0x4a3f38 }));
        this.cable.visible = false;
        this.round.add(this.cable);
        const [w, ...rest] = piecesOf(this.kind);
        this.later = rest;
        this.offer([w]);
      },
      hint: () => {
        if (this.reading || this.held) return null;
        const p = this.pieces.find((q) => !q.done);
        return p && { kind: 'swipe', a: p.m.position, b: p.goal };
      },
      down: (x, y) => {
        if (this.held) return;
        let best = null;
        let near = 130; // 手指不用点得很准
        for (const p of this.pieces) {
          if (p.done) continue;
          const [px, py] = this.screen(p.m.position);
          const d = Math.hypot(px - x, py - y);
          if (d < near) { near = d; best = p; }
        }
        if (!best) return;
        this.held = best;
        best.touch = [x, y];
        sfx.pop();
      },
      move: (x, y) => {
        if (!this.held) return;
        const p = this.spot(x, y, 'z', 4);
        this.held.to.set(clamp(p.x, -9, 12), Math.max(0.6, p.y), 4);
        this.held.moved ||= Math.hypot(x - this.held.touch[0], y - this.held.touch[1]) > 14;
      },
      up: () => {
        const p = this.held;
        if (!p) return;
        this.held = null;
        // 在屏幕上靠近虚线框就吸过去；同样形状的框哪个空放哪个
        const [hx, hy] = this.screen(p.m.position);
        const reach = Math.max(90, window.innerWidth * 0.11);
        const spot = this.pieces.filter((q) => q.id === p.id && !q.used)
          .map((q) => { const [sx, sy] = this.screen(q.goal); return { q, d: Math.hypot(sx - hx, sy - hy) }; })
          .sort((a, b) => a.d - b.d)[0];
        if (p.moved && spot && spot.d < reach) {
          spot.q.used = true;
          spot.q.frame.visible = false;
          p.done = true;
          p.to.copy(spot.q.goal);
          sfx.click();
          sfx.ding();
          this.puff(p.to.x, p.to.y, p.to.z + 1, 8, 0xfff0c0, 0.6);
          if (p.m.userData.lamp) this.lamps.push(p.m.userData.lamp);
          this.after = 0.8;
        } else {
          p.to.copy(p.rest);
          if (p.moved) { sfx.nope(); say('site_try', { who: 'crane' }); }
          else this.idle = HINT_AFTER; // 只点没拉：马上演示怎么拉
        }
        p.moved = false;
      },
      update: (dt) => {
        for (const p of this.pieces) {
          const k = 1 - Math.exp(-dt * (p === this.held ? 16 : 7));
          p.m.position.lerp(p.to, k);
          const s = p === this.held || p.done ? 1 : p.small;
          p.m.scale.setScalar(lerp(p.m.scale.x, s, k));
          p.frame.userData.fill.material.opacity = 0.32 + Math.sin(this.time * 4) * 0.14;
        }
        // 钢丝绳从吊钩连到正在搬的那一块
        const c = this.cars.crane;
        const p = this.held || this.pieces.find((q) => q.done && q.m.position.distanceTo(q.to) > 0.25);
        this.cable.visible = !!p && c.q > 0.8;
        if (this.cable.visible) {
          const a = c.rig.builders.find((b) => b.id === 'hook').group.getWorldPosition(new THREE.Vector3());
          const b = p.m.position.clone();
          b.y += 0.6;
          const d = b.clone().sub(a);
          this.cable.position.copy(a).addScaledVector(d, 0.5);
          this.cable.scale.y = d.length();
          this.cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        }
        if (this.after > 0 && (this.after -= dt) <= 0 && this.pieces.every((q) => q.done)) {
          if (this.later) { const l = this.later; this.later = null; this.offer(l); this.say('site_lift2', TEXT.lift2); }
          else if (!this.pieces.some((q) => q.id === 'roof')) this.askColor();
          else { this.pieces.forEach((q) => { q.m.position.copy(q.to); q.m.scale.setScalar(1); }); this.pass(`en_roof_${this.color}`); }
        }
      },
    };
  }

  // 把几块材料摆在门前，并亮出虚线框
  offer(list) {
    list.forEach((p, i) => {
      const m = p.make();
      const small = p.rest;
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
      const x = 8.2 - (list.length - 1) * 1.3 + i * 2.6;
      const rest = new THREE.Vector3(x, (size.y / 2) * small + 0.05, 5.4);
      m.position.copy(rest);
      m.scale.setScalar(0.01);
      const goal = new THREE.Vector3(...p.at);
      const frame = dashFrame(p.shape);
      frame.position.copy(goal);
      if (p.frameY) frame.position.y += p.frameY;
      if (p.id === 'wall' || p.id === 'roof') frame.position.z = HOUSES[this.kind].d / 2 + 0.1;
      this.round.add(m, frame);
      this.pieces.push({ id: p.id, m, small, rest, to: rest.clone(), goal, frame, done: false, used: false });
    });
    sfx.pop();
    this.touch();
  }

  /* 屋顶颜色：先一个一个读给孩子听，选哪个都可以 */
  askColor() {
    this.reading = 'color';
    $('#siteColors').hidden = false;
    $('#siteText').textContent = TEXT.color;
    this.touch();
    this.readAll();
  }
  mark(id) { document.querySelectorAll('#siteColors .robotOpt').forEach((o) => o.classList.toggle('reading', o.dataset.color === id)); }
  readColor(id, then) { this.mark(id); say(`en_${id}`, { then: () => { this.mark(null); then?.(); } }); }
  readAll() {
    const ids = Object.keys(ROOFS);
    const go = (i) => { if (this.active && this.reading && i < ids.length && !isMuted()) this.readColor(ids[i], () => go(i + 1)); };
    this.mark(null);
    say('site_color', { who: 'crane', then: () => go(0) });
  }
  pickColor(id) {
    if (!this.reading || this.phase !== 'play') return;
    this.reading = null;
    this.color = id;
    this.mark(null);
    $('#siteColors').hidden = true;
    this.offer([roofPiece(this.kind, id)]);
    this.line = 'site_lift3';
    this.lineWho = 'crane';
    $('#siteText').textContent = TEXT.lift3;
    say(`en_${id}`, { then: () => { if (this.active && this.line === 'site_lift3' && this.phase === 'play') this.speak(); } });
  }

  holdButton(text) {
    const b = $('#siteHold');
    b.textContent = text;
    b.hidden = false;
  }

  /* ---------- 每一帧 ---------- */
  frame(dt) {
    if (this.phase === 'map' || this.phase === 'road') { this.frameMap(dt); return; }
    if (!this.round) return;
    this.time += dt;
    this.wait += dt;
    this.happy = Math.max(0, (this.happy || 0) - dt);
    const quiet = !talk.on;
    if (this.phase === 'intro' && this.wait > 1.6 && (quiet || this.wait > 6)) this.next();
    else if (this.phase === 'enter' && Object.values(this.cars).every((c) => Math.abs(c.x - c.goal) < 0.3)) { this.phase = 'play'; this.idle = 0; }
    else if (this.phase === 'leave') {
      if (this.wait > 0.9) Object.values(this.cars).forEach((c) => { if (!c.gone) { c.gone = true; c.goal = c.x + c.from * 30; // 从哪边来，就从哪边走，不开过大坑
        if (!['crane', 'dump'].includes(c.id)) { c.pose = null; c.q = 0; } } });
      if (this.wait > 2.3 && (quiet || this.wait > 5)) { Object.keys(this.cars).forEach((id) => this.park(id)); this.next(); }
    }
    this.drive(dt);
    if (['enter', 'play', 'leave'].includes(this.phase)) this.step.update(dt);
    this.fill.position.y = this.level;

    if (this.phase === 'done') {
      this.deco.scale.setScalar(lerp(this.deco.scale.x, 1, 1 - Math.exp(-dt * 5)));
      this.family.forEach((m, i) => {
        const goal = 6.4 + i * 2.2;
        const go = m.position.x > goal + 0.05;
        m.position.x = Math.max(goal, m.position.x - dt * 4.2);
        m.position.y = Math.abs(Math.sin(this.time * (go ? 8 : 3) + i)) * (go ? 0.4 : 0.12);
      });
      if (this.wait > (this.doneAt || 4.2) && $('#siteDone').hidden) $('#siteDone').hidden = false;
    }

    if (this.ring?.visible) {
      const s = (this.ring.userData.k || 1) * (1 + Math.sin(this.time * 5) * 0.12);
      this.ring.scale.setScalar(s);
      this.ring.material.opacity = 0.75 + Math.sin(this.time * 5) * 0.25;
    }
    this.fly(dt);
    this.moveCamera(dt);
    this.hint(dt);
    if (this.phase === 'ask' && this.idle > 9) $('#sitePick').querySelector(`[data-id="${this.step.car}"]`)?.classList.add('glow');
    if (this.family?.length) faceCamera(this.family, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  // 碎屑和彩纸
  fly(dt) {
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i];
      b.life -= dt;
      b.v.y -= (b.smoke ? -0.6 : b.slow ? 2.2 : 10) * dt;
      b.m.position.addScaledVector(b.v, dt);
      b.m.rotation.x += dt * 6;
      if (b.life <= 0) { b.m.removeFromParent(); this.bits.splice(i, 1); }
    }
  }

  // 镜头能看到的地面范围，折算成格子范围
  viewRange() {
    const w = window.innerWidth, h = window.innerHeight;
    let minGx = Infinity, maxGx = -Infinity, minGz = Infinity, maxGz = -Infinity;
    for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]]) {
      const q = this.spot(cx, cy, 'y', 0);
      minGx = Math.min(minGx, q.x / CELL); maxGx = Math.max(maxGx, q.x / CELL);
      minGz = Math.min(minGz, q.z / CELL); maxGz = Math.max(maxGz, q.z / CELL);
    }
    return {
      minGx: Math.max(-70, Math.floor(minGx) - 1), maxGx: Math.min(70, Math.ceil(maxGx) + 1),
      minGz: Math.max(-40, Math.floor(minGz) - 1), maxGz: Math.min(40, Math.ceil(maxGz) + 1),
    };
  }

  frameMap(dt) {
    const cam = this.camera;
    this.time = (this.time || 0) + dt;
    const k = 1 - Math.exp(-dt * (this.phase === 'road' ? 4 : 6));
    this.px += (this.pxTo - this.px) * k;
    this.pz += (this.pzTo - this.pz) * k;
    this.zoom += (this.zoomTo - this.zoom) * (1 - Math.exp(-dt * 5));
    this.yaw += (this.yawTo - this.yaw) * (1 - Math.exp(-dt * 7));
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (cam.aspect !== aspect) { cam.aspect = aspect; cam.updateProjectionMatrix(); }
    const far = Math.max(1, 1.6 / aspect) * this.zoom;
    const fx = this.px, fz = this.pz - 2, d = 39 * far;
    cam.position.set(fx + Math.sin(this.yaw) * d, 31 * far, fz + Math.cos(this.yaw) * d);
    cam.lookAt(fx, 0, fz);
    cam.updateMatrixWorld();
    if (weatherAutoStep()) this.applyWeather(townWeather());
    else if (this.weather !== townWeather()) this.applyWeather(townWeather());
    const range = this.viewRange();
    this.syncBlocks(range);
    this.syncHints(range);
    this.map.userData.follow(this.px, this.pz);
    this.map.userData.tickRain?.(dt, this.px, this.pz);
    this.idle = (this.idle || 0) + dt;
    for (const b of this.blocks.values()) {
      if (b.sign) b.sign.position.y = 3 + Math.sin(this.time * 2.4 + b.x) * 0.22;
      if (b.h) b.g.rotation.z = this.moving ? Math.sin(this.time * 7 + b.x) * 0.018 : 0;
    }
    if (this.hqMark.visible) this.hqMark.position.y = 5.6 + Math.sin(this.time * 2.4) * 0.22;
    this.walkResidents(dt);
    if (this.thanks > 0) { // 救援回来，居民一起跳起来谢谢镇长
      this.thanks -= dt;
      for (const b of this.blocks.values()) if (b.pets) for (const p of b.pets) if (Math.random() < dt * 1.5) this.puff(p.position.x, 2.4, p.position.z, 2, 0xf28b82, 0.6);
    }
    if (this.billboards.length) faceCamera(this.billboards, cam);
    if (this.phase === 'map') { this.phone(dt); this.hintPulse(); }
    this.updateDelivery(dt);
    if (this.orderShops) for (const s of Object.values(this.orderShops)) s.userData.frame(this.time);
    this.driveTraffic(dt);
    if (this.roadJob) { this.roadJob.frame(dt); this.drive(dt); }
    this.fly(dt);
    // 地图工具栏：选地块 / 修路时都在，弹卡片、修路接力时让开
    const busy = this.phase !== 'map' || rescueBookOpen() || !$('#sitePick').hidden || !$('#siteChoose').hidden || !$('#siteDress').hidden || !$('#siteLock').hidden || !$('#siteRoadBox').hidden || !$('#siteLotBox').hidden || !$('#siteHouseBox').hidden || !$('#siteFarmBar').hidden || !$('#siteFarmBox').hidden;
    $('#siteStreet').hidden = busy;
    $('#siteZoomBar').hidden = busy;
    if (busy) this.closeRot?.();
    $('#siteTask').hidden = busy;
    const hand = $('#siteHand');
    if (!busy) {
      const free = !this.moving && !this.mode && this.idle > HINT_AFTER && this.zoom < 1.35
        ? [...this.blocks.values()].find((b) => b.kind === 'l' && !b.h && Math.abs(b.x - this.px) < 26 && Math.abs(b.z - this.pz) < 28)
        : null;
      hand.hidden = !free;
      if (free) {
        const [x, y] = this.screen(new THREE.Vector3(free.x, 1.6, free.z));
        hand.style.transform = `translate(${Math.round(x - 20)}px, ${Math.round(y)}px) scale(${(1.1 + Math.sin(this.time * 6) * 0.12).toFixed(2)})`;
      }
      if (this.ringing && !$('#sitePhone').hidden) { // 电话响着，小手就指电话
        hand.hidden = this.idle <= HINT_AFTER || this.moving || !!this.mode;
        const r = $('#sitePhone').getBoundingClientRect();
        hand.style.transform = `translate(${Math.round(r.left + r.width / 2 - 20)}px, ${Math.round(r.top + r.height * 0.55)}px) scale(${(1.1 + Math.sin(this.time * 6) * 0.12).toFixed(2)})`;
      }
    } else hand.hidden = true;
    this.renderer.render(this.map, cam);
  }

  moveCamera(dt) {
    const cam = this.camera;
    const aspect = window.innerWidth / window.innerHeight;
    if (cam.aspect !== aspect) { cam.aspect = aspect; cam.updateProjectionMatrix(); }
    const [x, y, z] = this.phase === 'intro' ? [0, 2.4, -2] : this.phase === 'ask' ? [0, -0.6, 0] : this.phase === 'done' ? [2, 2.6, 0] : this.step?.cam || [0, 1.6, 0];
    const far = Math.max(1, 1.5 / aspect);
    const k = 1 - Math.exp(-dt * 2.2);
    this.look.lerp(new THREE.Vector3(x, y, z), k);
    this.eye.lerp(new THREE.Vector3(x + 5, y + 8.5 * far, z + 25 * far), k);
    cam.position.copy(this.eye);
    cam.lookAt(this.look);
  }

  // 几秒没动：小手演示一遍
  hint(dt) {
    const hand = $('#siteHand');
    this.idle = (this.idle || 0) + dt;
    const h = this.phase === 'play' && !this.holding && this.finger == null && this.idle > HINT_AFTER && this.step.hint?.();
    if (!h) { hand.hidden = true; return; }
    let p;
    const t = ((this.idle - HINT_AFTER) % 1.8) / 1.8;
    if (h.el) { const r = h.el.getBoundingClientRect(); p = [r.left + r.width / 2, r.top + r.height * 0.6]; }
    else if (h.kind === 'swipe') { const a = this.screen(h.a); const b = this.screen(h.b); const k = smoothstep(t, 0.1, 0.8); p = [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; }
    else p = this.screen(h.a);
    const press = h.kind === 'swipe' ? 1 : h.kind === 'hold' ? (t < 0.2 ? 1.2 : 0.95) : 1.1 + Math.sin(t * Math.PI * 4) * 0.15;
    hand.hidden = false;
    hand.style.transform = `translate(${Math.round(p[0] - 20)}px, ${Math.round(p[1])}px) scale(${press.toFixed(2)})`;
  }
}
