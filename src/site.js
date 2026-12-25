// 车车小镇：地图是游戏的首页，停车楼、马路和房子都在这里；盖房子时 7 辆工程车接力盖一座房子。没有倒计时，也不会失败。
import * as THREE from 'three';
import { VEHICLES } from './vehicles.js';
import { setStorybookStyle } from './kit.js';
import { account, addStars, addHouse, isCarUnlocked, carPrice, unlockCar, LOTS, isBumpy, moveHouse, flattenLot, streetCount, addStreet } from './account.js';
import { canDrive, brokenParts } from './fleet.js';
import { say, hush, sfx, bgm, talk, isMuted } from './audio.js';
import { storyCard } from './road.js';
import { PIT, PATH, ROOFS, HOUSES, HOUSE_ORDER, SLAB, LOT_AT, STREET_Z, SPAN, blockTrees, residents, piecesOf, roofPiece, extras, fullHouse, dashFrame, sandHeap, scoopHeap, gravelHeaps, buildYard, buildTown, makePath, lotPad, lotSign, parkingTower, fillTower } from './siteProps.js';

const $ = (s) => document.querySelector(s);
const { lerp, clamp, smoothstep } = THREE.MathUtils;
const TASK_STARS = 2; // 每完成一个任务马上得到
const HOUSE_STARS = 6; // 房子盖好再送
const HINT_AFTER = 5; // 几秒没动就用小手演示一次
const HOME_X = -6; // 第一条街的镜头往左挪一点，停车楼和空地一起看得见
const streetX = (no) => (no === 0 ? HOME_X : no * SPAN);
const PER_LANE = 2; // 每个方向最多几辆车同时上路
const CAR_GAP = 15; // 同方向的车至少隔这么远
const RING_BUILT = 1.5; // 房子刚盖好，回到地图很快就有电话
const RING_OPEN = 12; // 再来小镇，先让孩子看一看
const RING_AGAIN = 45; // 刚帮完忙，歇久一点
const LANE_Z = -1; // 铲车和自卸车装沙石的车道

// 选车：除了正确的车，再挑两辆别的；not 里的车其实也能干类似的活，不拿来当错误答案
const HELPERS = ['excavator', 'loader', 'dump', 'dozer', 'mixer', 'crane', 'roller', 'fire', 'car'];
const NOT = { excavator: ['loader', 'dozer'], loader: ['excavator', 'dozer'], dump: ['loader', 'mixer'], dozer: ['loader', 'roller', 'excavator'], roller: ['dozer'], mixer: [], crane: ['excavator', 'loader'] };
const SELF = {
  excavator: '我是挖掘机，我会挖土！', loader: '我是铲车，我会铲沙子！', dump: '我是自卸车，我会运石头！', dozer: '我是推土机，我会推土！',
  mixer: '我是搅拌车，我会搅拌水泥！', crane: '我是起重机，我会吊东西！', roller: '我是压路机，我会压平路面！', fire: '我是消防车，我会喷水灭火！', car: '我是小轿车，我会带大家出去玩！',
};
const mix = (a) => a.map((v) => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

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
  constructor({ renderer, canvas, rigOf, photos, onFactory, onTask, onRepair, openRescue }) {
    Object.assign(this, { renderer, canvas, rigOf, photos, onFactory, onTask, onRepair, openRescue });
    this.active = false;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.5, 220);
    this.look = new THREE.Vector3(0, 1.6, 0);
    this.eye = new THREE.Vector3(5, 10.5, 25);
    this.scene = buildYard();
    this.map = buildTown();
    this.tower = parkingTower();
    this.map.add(this.tower);
    this.carTex = new Map();
    this.blocks = new Map(); // 已经摆出来的街区
    this.no = undefined;
    this.px = this.pxTo = 0;
    this.zoom = 1;
    this.turn = Math.floor(Math.random() * VEHICLES.length); // 轮到哪辆车上路
    this.traffic = [];
    this.icons = {};
    this.town = new THREE.Group();
    this.scene.add(this.town);
    this.bits = [];
    this.cars = {};
    this.ray = new THREE.Raycaster();
    this.all = { roll: this.roll(), dig: this.dig(), load: this.load(), dump: this.dump(), doze: this.doze(), pour: this.pour(), lift: this.lift() };
    this.steps = [];
    this.at = -1;
    this.bind();
  }

  bind() {
    const at = (e) => [e.clientX, e.clientY];
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.active && this.phase === 'map') { this.mapDown(e.pointerId, ...at(e)); return; }
      if (!this.active || this.phase !== 'play') return;
      this.finger = e.pointerId;
      this.touch();
      this.step.down?.(...at(e));
    });
    window.addEventListener('pointermove', (e) => {
      if (this.active && this.phase === 'map' && this.finger === e.pointerId) { this.mapMove(...at(e)); return; }
      if (!this.active || this.finger !== e.pointerId || this.phase !== 'play') return;
      this.touch();
      this.step.move?.(...at(e));
    });
    const up = (e) => {
      if (!this.active) return;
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
    hold.addEventListener('pointerdown', () => { if (this.phase === 'play') { this.holding = true; this.touch(); hold.classList.add('on'); } });
    hold.addEventListener('contextmenu', (e) => e.preventDefault()); // 长按不弹系统菜单
    $('#siteExit').onclick = () => { if (this.phase === 'map') this.close(); else this.openMap(); };
    $('#siteQuit').onclick = () => { this.close(); this.onFactory(); };
    $('#siteTask').onclick = () => { sfx.ding(); this.onTask(); }; // 先问去哪儿，小镇停在后面
    $('#siteMore').onclick = () => this.openMap(false, true);
    $('#sitePhone').onclick = () => this.answer();
    $('#siteAgain').onclick = () => { this.touch(); this.speak(); };
    $('#sitePrev').onclick = () => this.goStreet(this.no - 1);
    $('#siteNext').onclick = () => this.goStreet(this.no + 1);
    $('#siteAdd').onclick = () => {
      const last = streetCount() - 1;
      // 最后一段还一座房子都没有，就直接带孩子过去，不重复加
      if (account.builtHouses.some((h) => Math.floor(h.p / LOTS) === last)) addStreet();
      sfx.badge();
      this.goStreet(streetCount() - 1);
      this.say('site_add', '新地块来啦！', null);
    };
    $('#siteZoom').onclick = () => { this.zoomTo = this.zoomTo > 1 ? 1 : 2.1; this.touch(); sfx.whoosh(); };
    $('#siteMove').onclick = () => {
      this.setMoving(!this.moving);
      sfx.pop();
      if (this.moving) this.say('site_move', '按住房子，拖到你喜欢的地方！', null);
      else this.say('site_map2', '点一块空地，盖一座房子！', null);
    };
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

  /* ---------- 小镇地图：自己选地、选房子 ---------- */
  houseAt(p) { return account.builtHouses.find((h) => h.p === p); }
  openMap(first, built) {
    hush();
    this.clear();
    ['#siteDone', '#siteLock'].forEach((s) => { $(s).hidden = true; });
    $('#siteSteps').hidden = true;
    this.phase = 'map';
    this.at = -1;
    this.wait = 0;
    this.zoomTo = this.zoom = 1;
    this.setMoving(false);
    this.quietPhone(built ? RING_BUILT : RING_OPEN);
    this.clearBlocks();
    this.showStars();
    this.parkCars();
    $('#siteExit').hidden = true; // 小镇就是家，不用退出
    $('#townName').hidden = false;
    $('#townName').textContent = `${account.driverName.trim() || '小'}镇长`;
    if (first || this.no === undefined) this.no = 0; // 每次回家都先看到停车楼
    this.goStreet(this.no);
    this.px = this.pxTo;
    if (!this.quiet) this.say(first ? 'site_map' : 'site_map2', first ? '点空地盖房子，点停车楼看车车！' : '点一块空地，盖一座房子！', null);
  }

  // 已经有的车都停进停车楼
  parkCars() {
    const cars = VEHICLES.map((v, i) => ({ i, id: v.id })).filter((c) => isCarUnlocked(c.id));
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
      const no = Math.floor(lot / LOTS);
      this.goStreet(no);
      this.px = this.pxTo;
      this.syncBlocks();
      this.build(lot);
    });
  }

  /* ---------- 居民来电：有房子才有居民，才会有人找镇长 ---------- */
  // 每次只响一回；不接也没关系，电话一直等着，不催也不罚
  quietPhone(sec) { this.ringIn = sec; this.ringing = false; this.rings = 0; $('#sitePhone').classList.remove('ringing'); }
  phone(dt) {
    const can = account.builtHouses.length > 0 && !this.moving && $('#sitePick').hidden && $('#siteLock').hidden;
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
  answer() {
    if (this.phase !== 'map' || !account.builtHouses.length) return;
    const others = account.builtHouses.filter((h) => h.p !== this.lastHome);
    const house = mix(others.length ? others : account.builtHouses)[0];
    this.lastHome = house.p;
    this.finger = null;
    this.quietPhone(RING_AGAIN);
    this.parkCruise(); // 路上的车先还回去，出任务可能要用同一辆
    this.openRescue({ house, streets: streetCount(), answered: true, onExit: ({ done, house: home }) => {
      bgm.start();
      this.showStars();
      this.touch();
      if (!done) { this.say('site_map2', '点一块空地，盖一座房子！', null); return; }
      if (home) this.goStreet(Math.floor(home.p / LOTS)); // 帮的是谁家，就去看看谁
      this.say('resc_town_back', '大家都说：谢谢镇长！', null);
      this.thanks = 4;
    } });
  }

  setMoving(on) {
    this.moving = on;
    this.carry = null;
    $('#siteMove').classList.toggle('on', on);
    $('#siteMove').textContent = on ? '✓ 摆好了' : '搬房子';
  }

  goStreet(no) {
    this.pxTo = streetX(clamp(no, 0, streetCount() - 1));
    // 离得很远就先跳到隔壁再滑过去：中间的街区不用一段段摆出来又拆掉，学习机不会卡
    const far = this.pxTo - this.px;
    if (Math.abs(far) > SPAN * 2) this.px = this.pxTo - Math.sign(far) * SPAN * 1.5;
    this.touch();
  }

  // 只摆出镜头附近的街区，小镇再长也不卡
  syncBlocks() {
    const count = streetCount();
    this.no = Math.max(0, Math.min(Math.round(this.px / SPAN), count - 1)) || 0;
    const near = this.zoom > 1.05 || this.zoomTo > 1 ? 2 : 1;
    for (let i = Math.max(0, this.no - near); i <= Math.min(count - 1, this.no + near); i++) if (!this.blocks.has(i)) this.addBlock(i);
    for (const i of [...this.blocks.keys()]) if (Math.abs(i - this.no) > near + 1 || i >= count) this.dropBlock(i);
    this.lots = this.blocks.get(this.no).lots;
    $('#sitePrev').disabled = this.no === 0;
    $('#siteNext').disabled = this.no === count - 1;
  }
  dropBlock(i) { this.drop(this.blocks.get(i)?.g); this.blocks.delete(i); }
  clearBlocks() { [...this.blocks.keys()].forEach((i) => this.dropBlock(i)); }

  addBlock(no) {
    const block = blockTrees(no * SPAN);
    const lots = LOT_AT.map(([x0, z], i) => {
      const p = no * LOTS + i;
      const x = no * SPAN + x0;
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const h = this.houseAt(p);
      const lot = { p, x, z, g, h };
      if (h) {
        const m = fullHouse(h.t, h.c);
        m.position.set(-0.8, 0, -0.4);
        g.add(m);
        lot.pets = residents(h.t).slice(0, 2);
        lot.pets.forEach((pet, k) => { pet.scale.setScalar(0.8); pet.position.set(3.7 + k * 1.3, 0, 1.4 + k * 1.5); g.add(pet); });
      } else {
        const bumpy = isBumpy(p);
        const locked = bumpy && !isCarUnlocked('roller');
        let img = null;
        if (bumpy) { img = new Image(); img.src = this.photos[VEHICLES.findIndex((v) => v.id === 'roller')]; }
        const sign = lotSign(img, locked ? `🔒${carPrice('roller')}★` : '');
        sign.position.set(0, 3, 0);
        g.add(lotPad(bumpy), sign);
        lot.sign = sign;
      }
      block.add(g);
      return lot;
    });
    this.map.add(block);
    this.blocks.set(no, { g: block, lots });
  }

  /* 马路：自己已经有、还跑得动的车排好队，一辆接一辆轮流上路，两个方向都有 */
  nextCar(dir) {
    const busy = this.traffic.map((c) => c.i);
    for (let n = 0; n < VEHICLES.length; n++) {
      const i = this.turn++ % VEHICLES.length;
      const { id } = VEHICLES[i];
      if (!isCarUnlocked(id) || !canDrive(id) || busy.includes(i)) continue;
      const rig = this.rigOf(i, false);
      const b = rig.boxClosed;
      const k = Math.min(1, 5.4 / (b.max.x - b.min.x), 3.4 / (b.max.y - b.min.y), 2.2 / (b.max.z - b.min.z));
      rig.root.scale.setScalar(k);
      rig.root.rotation.set(0, dir > 0 ? 0 : Math.PI, 0);
      setStorybookStyle(rig, true);
      this.map.add(rig.root);
      this.traffic.push({ i, rig, k, dir, hurt: brokenParts(id).length > 0, x: this.px - dir * 27 * this.zoom, z: STREET_Z + dir * 1.25, hop: 0 });
      return;
    }
  }
  parkCruise() {
    const list = this.traffic;
    this.traffic = [];
    list.forEach((c) => this.reset(c.rig));
  }
  driveTraffic(dt) {
    for (const dir of [1, -1]) {
      const same = this.traffic.filter((c) => c.dir === dir);
      const from = this.px - dir * 27 * this.zoom;
      if (same.length < PER_LANE && same.every((c) => Math.abs(c.x - from) > CAR_GAP)) this.nextCar(dir);
    }
    // 出去逛街的车，停车楼里就先空着
    this.tower.userData.slots.children.forEach((m) => { m.visible = !this.traffic.some((c) => c.i === m.userData.car); });
    for (const c of [...this.traffic]) {
      const v = dt * (c.dir > 0 ? 6 : 5.2);
      c.x += v * c.dir;
      c.hop = Math.max(0, c.hop - dt * 1.6);
      c.rig.root.position.set(c.x, Math.abs(Math.sin(c.hop * Math.PI * 2)) * 0.7, c.z);
      c.rig.roll(v / c.k);
      c.rig.face?.update({ lx: 0.2, ly: 0.2, mood: c.hop > 0 ? 'happy' : 'cool' });
      c.rig.updateGround(0);
      if (c.hurt && Math.random() < dt * 2.2) { // 有小故障：冒一点小烟，提醒该修了
        this.puff(c.x - c.dir * 1.2, 2, c.z, 1, 0x9a9a9a, 0.35);
        Object.assign(this.bits[this.bits.length - 1], { smoke: true, life: 1.1 });
      }
      if ((c.x - this.px) * c.dir > 28 * this.zoom) { this.traffic.splice(this.traffic.indexOf(c), 1); this.reset(c.rig); }
    }
  }

  /* 地图手势：拖一拖看小镇，点一点选地；搬房子时按住房子拖走 */
  lotAt(cx, cy) {
    const p = this.spot(cx, cy, 'y', 0.6);
    for (const b of this.blocks.values()) for (const l of b.lots) if (Math.abs(p.x - l.x) < 5.8 && Math.abs(p.z - l.z) < 5) return l;
    return null;
  }
  mapDown(id, x, y) {
    if (this.finger != null || !$('#siteLock').hidden || !$('#sitePick').hidden) return;
    this.finger = id;
    this.touch();
    this.from = [x, y];
    this.panFrom = this.pxTo = this.px;
    this.panned = false;
    this.fingerX = x;
    const lot = this.moving && this.lotAt(x, y);
    if (lot && lot.h) { this.carry = lot; sfx.pop(); }
  }
  mapMove(x, y) {
    this.touch();
    this.fingerX = x;
    if (this.carry) {
      const p = this.spot(x, y, 'y', 0);
      this.carry.g.position.set(p.x, 2, p.z + 1);
      return;
    }
    if (Math.hypot(x - this.from[0], y - this.from[1]) > 14) this.panned = true;
    if (!this.panned) return;
    const wide = this.spot(window.innerWidth, window.innerHeight / 2, 'y', 0).x - this.spot(0, window.innerHeight / 2, 'y', 0).x;
    this.px = this.pxTo = clamp(this.panFrom - ((x - this.from[0]) / window.innerWidth) * wide, HOME_X - 6, (streetCount() - 1) * SPAN + 4);
  }
  mapUp(x, y, cancel) {
    const from = this.carry;
    if (!from) { if (!this.panned && !cancel) this.tapMap(x, y); return; }
    this.carry = null;
    const to = cancel ? null : this.lotAt(x, y);
    if (to && to !== from && moveHouse(from.p, to.p)) {
      sfx.ding();
      this.puff(to.x, 1, to.z + 2, 14, 0xfff0c0);
      [from, to].forEach((l) => this.dropBlock(Math.floor(l.p / LOTS)));
      this.syncBlocks();
      return;
    }
    from.g.position.set(from.x, 0, from.z);
    if (to && to !== from) { sfx.nope(); this.say('site_move_no', '这块地坑坑洼洼，要先压平！', null); }
  }

  tapMap(cx, cy) {
    const road = this.spot(cx, cy, 'y', 0.8);
    const car = this.traffic.find((c) => Math.abs(road.x - c.x) < 3.2 && Math.abs(road.z - c.z) < 1.5);
    if (car) { car.hop = 1; sfx.honk(); return; }
    const lot = this.lotAt(cx, cy);
    if (!lot) {
      if (!this.moving && this.ray.intersectObject(this.tower.userData.hit).length) { sfx.ding(); this.close(); this.onFactory(); }
      return;
    }
    if (lot.h) { // 点一点盖好的房子，小动物跳起来打招呼
      sfx.pop();
      lot.hop = 1;
      this.puff(lot.x + 4, 2.4, lot.z + 2.6, 6, 0xf28b82, 0.6);
      return;
    }
    if (this.moving) return;
    sfx.ding();
    if (isBumpy(lot.p) && !isCarUnlocked('roller')) {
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
        this.clearBlocks();
        this.build(lot.p);
      };
      this.say(need > 0 ? 'site_bumpy_lock' : 'site_bumpy_buy', '这块地坑坑洼洼，要先压平！', null);
      return;
    }
    this.build(lot.p);
  }

  // 开工前先点名：要用的工程车有趴窝的，就先去修，不会盖到一半卡住
  build(p) {
    const crew = [...(isBumpy(p) ? ['roll'] : []), 'dig', 'load', 'dump', 'doze', 'pour', 'lift'].map((k) => this.all[k].car);
    const id = crew.find((c) => !canDrive(c));
    if (!id) { this.chooseShape(p); return; }
    const i = VEHICLES.findIndex((v) => v.id === id);
    $('#siteLockPic').src = this.photos[i];
    $('#siteLockTip').textContent = `${VEHICLES[i].name}坏啦！先修好它，再来盖房子！`;
    $('#siteLockYes').textContent = '去修车';
    $('#siteLockYes').hidden = false;
    $('#siteLock').hidden = false;
    this.lockYes = () => this.repair(id, p);
    this.say('town_need_fix', '盖房子要用的车坏啦，先去修好它！', null);
  }

  // 房子的小照片，只拍一次
  houseIcon(t) {
    if (this.icons[t]) return this.icons[t];
    const r = this.renderer;
    const size = r.getSize(new THREE.Vector2());
    const ratio = r.getPixelRatio();
    const sc = new THREE.Scene();
    sc.background = new THREE.Color(0xd9efe6);
    sc.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 2.4), new THREE.DirectionalLight(0xfff4e0, 2));
    const m = fullHouse(t, 'red');
    sc.add(m);
    const cam = new THREE.PerspectiveCamera(30, 1.2, 0.5, 100);
    cam.position.set(6, 7, 17);
    cam.lookAt(0, 3.5, 0);
    r.setPixelRatio(1);
    r.setSize(240, 200, false);
    r.render(sc, cam);
    this.icons[t] = this.canvas.toDataURL('image/png');
    r.setPixelRatio(ratio);
    r.setSize(size.x, size.y, false);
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

  chooseShape(p) {
    this.lot = p;
    this.cards(HOUSE_ORDER.map((t) => ({ id: t, img: this.houseIcon(t), label: HOUSES[t].name })), (t) => {
      $('#sitePick').hidden = true;
      sfx.ding();
      this.start(t);
    });
    this.say('site_shape', '你想盖哪一种房子？', null);
  }

  start(kind) {
    this.clear();
    this.parkCruise();
    this.kind = kind;
    this.need = 3 + ((account.builtHouses.length + 1) % 3); // 第一次 4 铲，以后 5 铲、3 铲轮着来
    this.time = 0;
    this.paid = false;
    this.got = 0;
    this.round = new THREE.Group();
    this.scene.add(this.round);
    this.level = 0.004;
    const bumpy = isBumpy(this.lot);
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
    $('#siteStreet').hidden = $('#siteTask').hidden = $('#townName').hidden = true;
    $('#siteExit').hidden = false;
    // 做完的任务亮出小车照片，没做的只画圆点，不提前告诉答案
    $('#siteSteps').hidden = false;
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
    this.say(`site_open_${this.kind}`, `我们来盖：${HOUSES[this.kind].name}！`, null);
  }

  // 同一条街的邻居，远远地站在工地后面
  showTown() {
    this.drop(this.town);
    this.town = new THREE.Group();
    const no = Math.floor(this.lot / LOTS);
    account.builtHouses.filter((h) => Math.floor(h.p / LOTS) === no).slice(-3).forEach((h, i) => {
      const m = fullHouse(h.t, h.c);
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
    Object.keys(this.cars).forEach((id) => this.park(id));
    this.bits.forEach((b) => b.m.removeFromParent());
    this.bits = [];
    this.drop(this.round);
    this.round = null;
    this.holding = false;
    this.finger = null;
    this.held = null;
    this.reading = null;
    ['#siteHold', '#siteCount', '#siteColors', '#siteHand', '#sitePick', '#sitePhone'].forEach((s) => { $(s).hidden = true; });
  }

  close() {
    hush();
    bgm.stop();
    this.clear();
    this.parkCruise();
    this.clearBlocks();
    this.active = false;
    this.phase = null;
    $('#siteUI').hidden = true;
  }

  /* ---------- 车辆 ---------- */
  // from：从哪一侧开进来（-1 左边，1 右边倒车进来）
  call(id, { x, z = 0, len = 7, from = -1 }) {
    const rig = this.rigOf(VEHICLES.findIndex((v) => v.id === id), false);
    const b = rig.boxClosed;
    const k = Math.min(1, len / (b.max.x - b.min.x));
    rig.root.scale.setScalar(k);
    rig.root.rotation.set(0, 0, 0);
    setStorybookStyle(rig, true);
    const home = typeof x === 'function' ? x(b, k) : x;
    const car = { id, rig, k, home, x: home + from * 24, z, yaw: 0, q: 0, t: 0, goal: home, from, extra: [] };
    this.scene.add(rig.root);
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
    addHouse(this.kind, this.color, this.lot);
    this.reward(HOUSE_STARS);
    this.family = residents(this.kind);
    this.family.forEach((m, i) => { m.position.set(17 + i * 2.4, 0, 4.7); this.round.add(m); });
    sfx.badge();
    this.confetti(60);
    $('#siteText').textContent = `${HOUSES[this.kind].name}盖好啦！`;
    $('#siteDoneTitle').textContent = `${HOUSES[this.kind].name}盖好啦！`;
    $('#siteDoneStars').textContent = `这次一共得到 ${this.got} 颗星星`;
    $('#siteDoneTip').textContent = '房子会一直留在小镇里！';
    say(`site_done_${['school', 'bakery'].includes(this.kind) ? this.kind : 'home'}`);
  }

  /* ---------- 工具 ---------- */
  // 手指点到的位置落在哪个平面上：axis 为 y（地面）或 z（竖着的面）
  spot(cx, cy, axis, value) {
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(new THREE.Vector2((cx / window.innerWidth) * 2 - 1, 1 - (cy / window.innerHeight) * 2), this.camera);
    const { origin: o, direction: d } = this.ray.ray;
    return o.clone().addScaledVector(d, (value - o[axis]) / d[axis]);
  }
  screen(v) {
    const p = v.clone().project(this.camera);
    return [((p.x + 1) / 2) * window.innerWidth, ((1 - p.y) / 2) * window.innerHeight];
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
      (this.phase === 'map' ? this.map : this.scene).add(m);
      this.bits.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 3).multiplyScalar(power), life: 0.7 });
    }
  }
  confetti(n) {
    const colors = [0xf28b82, 0xf9c74f, 0x7bc8a4, 0x7fb4e6, 0xc79be0];
    for (let i = 0; i < n; i++) {
      this.puff((Math.random() - 0.5) * 12, 8 + Math.random() * 5, 3 + Math.random() * 3, 1, colors[i % 5], 0.4);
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
        if (this.phase === 'play' && cells.every((p) => p.done)) { flattenLot(this.lot); this.pass('site_roll_ok'); }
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
    if (this.phase === 'map') { this.frameMap(dt); return; }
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
      if (this.wait > 4.2 && $('#siteDone').hidden) $('#siteDone').hidden = false;
    }

    if (this.ring.visible) {
      const s = (this.ring.userData.k || 1) * (1 + Math.sin(this.time * 5) * 0.12);
      this.ring.scale.setScalar(s);
      this.ring.material.opacity = 0.75 + Math.sin(this.time * 5) * 0.25;
    }
    this.fly(dt);
    this.moveCamera(dt);
    this.hint(dt);
    if (this.phase === 'ask' && this.idle > 9) $('#sitePick').querySelector(`[data-id="${this.step.car}"]`)?.classList.add('glow');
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

  frameMap(dt) {
    this.time = (this.time || 0) + dt;
    if (this.carry && this.finger != null) { // 拖到屏幕边上，小镇跟着往那边走
      const side = this.fingerX / window.innerWidth;
      if (side < 0.1 || side > 0.9) this.pxTo = this.px = clamp(this.px + (side < 0.5 ? -1 : 1) * dt * 16, HOME_X, (streetCount() - 1) * SPAN);
    }
    this.px += (this.pxTo - this.px) * (1 - Math.exp(-dt * 6));
    this.zoom += (this.zoomTo - this.zoom) * (1 - Math.exp(-dt * 5));
    this.syncBlocks();
    this.map.userData.follow(this.px);
    for (const b of this.blocks.values()) for (const l of b.lots) {
      if (l.sign) l.sign.position.y = 3 + Math.sin(this.time * 2.4 + l.x) * 0.22;
      if (l.pets) { l.hop = Math.max(0, (l.hop || 0) - dt * 0.7); l.pets.forEach((m, i) => { m.position.y = Math.abs(Math.sin(this.time * (l.hop ? 9 : 2) + l.x + i)) * (l.hop ? 1.1 : 0.08); }); }
      if (l.h && l !== this.carry) l.g.rotation.z = this.moving ? Math.sin(this.time * 7 + l.x) * 0.018 : 0;
    }
    if (this.thanks > 0) { // 救援回来，居民一起跳起来谢谢镇长
      this.thanks -= dt;
      for (const l of this.lots) if (l.pets) { l.hop = Math.max(l.hop, 0.3); if (Math.random() < dt * 1.5) this.puff(l.x + 4, 2.4, l.z + 2.6, 2, 0xf28b82, 0.6); }
    }
    this.phone(dt);
    this.driveTraffic(dt);
    this.fly(dt);
    const cam = this.camera;
    const aspect = window.innerWidth / window.innerHeight;
    if (cam.aspect !== aspect) { cam.aspect = aspect; cam.updateProjectionMatrix(); }
    const far = Math.max(1, 1.6 / aspect) * this.zoom;
    cam.position.set(this.px, 31 * far, 39 * far);
    cam.lookAt(this.px, 0, -2);
    $('#siteStreet').hidden = $('#siteTask').hidden = !$('#sitePick').hidden || !$('#siteLock').hidden;
    const hand = $('#siteHand');
    this.idle = (this.idle || 0) + dt;
    const free = this.lots.find((l) => !l.h && !isBumpy(l.p));
    hand.hidden = !(free && !this.moving && this.zoom < 1.05 && this.idle > HINT_AFTER && $('#sitePick').hidden && $('#siteLock').hidden);
    if (!hand.hidden) { const [x, y] = this.screen(new THREE.Vector3(free.x, 1.6, free.z)); hand.style.transform = `translate(${Math.round(x - 20)}px, ${Math.round(y)}px) scale(${(1.1 + Math.sin(this.time * 6) * 0.12).toFixed(2)})`; }
    if (this.ringing && !$('#sitePhone').hidden) { // 电话响着，小手就指电话
      hand.hidden = this.idle <= HINT_AFTER;
      const r = $('#sitePhone').getBoundingClientRect();
      hand.style.transform = `translate(${Math.round(r.left + r.width / 2 - 20)}px, ${Math.round(r.top + r.height * 0.55)}px) scale(${(1.1 + Math.sin(this.time * 6) * 0.12).toFixed(2)})`;
    }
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
