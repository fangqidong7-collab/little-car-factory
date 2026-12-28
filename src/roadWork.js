// 修路工程：压路机压路基 → 自卸车倒石子 → 推土机推平 → 搅拌车浇水泥，四辆工程车接力。
// 星星在 addRoad 落位时统一按 50 颗/格扣，中途退出不扣星。
// 这个类只通过 host（Site）的方法跟场景打交道，不直接碰 site.js 内部的东西。
import * as THREE from 'three';
import { VEHICLES } from './vehicles.js';
import { CELL, isCarUnlocked, addRoad, townRoadPrice } from './account.js';
import { sfx, say } from './audio.js';

const $ = (s) => document.querySelector(s);
export const mix = (a) => a.map((v) => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
// 选车：除了正确的车，再挑两辆别的；not 里的车其实也能干类似的活，不拿来当错误答案
export const HELPERS = ['excavator', 'loader', 'dump', 'dozer', 'mixer', 'crane', 'roller', 'fire', 'car'];
export const NOT = { excavator: ['loader', 'dozer'], loader: ['excavator', 'dozer'], dump: ['loader', 'mixer'], dozer: ['loader', 'roller', 'excavator'], roller: ['dozer'], mixer: [], crane: ['excavator', 'loader'] };
export const SELF = {
  excavator: '我是挖掘机，我会挖土！', loader: '我是铲车，我会铲沙子！', dump: '我是自卸车，我会运石头！', dozer: '我是推土机，我会推土！',
  mixer: '我是搅拌车，我会搅拌水泥！', crane: '我是起重机，我会吊东西！', roller: '我是压路机，我会压平路面！', fire: '我是消防车，我会喷水灭火！', car: '我是小轿车，我会带大家出去玩！',
};

const STEPS = [
  { key: 'roll', car: 'roller', ask: 'site_road_ask_roll', askText: '修马路先压平地面，谁来帮忙？', enter: 'site_road_roll', enterText: '压路机来啦！按住大按钮，把路基压得平平的！', ok: 'site_road_roll_ok', okText: '路基压平啦！' },
  { key: 'dump', car: 'dump', ask: 'site_road_ask_dump', askText: '路面要铺石子，谁会把石子运来？', enter: 'site_road_dump', enterText: '石子来喽！按住大按钮，把石子倒下去！', ok: 'site_road_dump_ok', okText: '石子铺满啦！' },
  { key: 'doze', car: 'dozer', ask: 'site_road_ask_doze', askText: '石子堆得高高的，谁能把它推平？', enter: 'site_road_doze', enterText: '推土机来啦！按住大按钮，把石子推平！', ok: 'site_road_doze_ok', okText: '石子推平啦，真整齐！' },
  { key: 'pour', car: 'mixer', ask: 'site_road_ask_pour', askText: '最后要浇上水泥，谁会搅拌水泥？', enter: 'site_road_pour', enterText: '水泥来喽！按住大按钮，把路面浇得平平的！', ok: 'site_road_pour_ok', okText: '路面浇好啦！' },
];

const W = 8.6; // 铺出来的路带宽和长（一格 10 米，留一点边）
const D = 7.2;
const layer = (color, y) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ color, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.renderOrder = 3;
  m.visible = false;
  return m;
};
// 从左边或右边一点点铺开
function reveal(m, prog, anchor) {
  const p = Math.max(0, Math.min(1, prog));
  m.visible = p > 0.01;
  if (!m.visible) return;
  m.scale.x = Math.max(0.001, p);
  m.position.x = anchor === 'left' ? -W / 2 + (W * p) / 2 : W / 2 - (W * p) / 2;
}

export class RoadWork {
  constructor(host, { gx, gz }) {
    this.host = host;
    this.gx = gx;
    this.gz = gz;
    this.x = gx * CELL;
    this.z = gz * CELL;
    this.stage = 0;
    this.car = null;
    this.state = 'ask';
    this.inAsk = false;
    this.prog = 0;
    this.lift = 0;
    this.leaveT = 0;
    this.beat = 0;
    this.drive = false;
    this.root = null;
  }

  start() {
    const h = this.host;
    h.phase = 'road';
    h.parkCruise();
    h.setMode(null);
    this.root = new THREE.Group();
    this.root.position.set(this.x, 0, this.z);
    this.base = layer(0xc9a978, 0.02);
    this.gravel = layer(0xb9ab92, 0.03);
    this.flat = layer(0xc8bba2, 0.04);
    this.cement = layer(0xc9ccd2, 0.05);
    this.root.add(this.base, this.gravel, this.flat, this.cement);
    h.map.add(this.root);
    // 镜头凑近要修的那一格，孩子看得清工程车
    h.pxTo = h.px = this.x;
    h.pzTo = h.pz = this.z + 2;
    h.zoomTo = Math.min(h.zoomTo, 0.86);
    h.setSteps(STEPS.map((s) => s.car));
    $('#townName').hidden = true;
    this.ask();
  }

  ask() {
    const h = this.host;
    const step = STEPS[this.stage];
    this.state = 'ask';
    this.inAsk = true;
    this.prog = 0;
    this.lift = 0;
    this.drive = false;
    this.car = null;
    h.hold(null);
    h.markSteps(this.stage, this.stage);
    const pool = HELPERS.filter((id) => id !== step.car && !NOT[step.car].includes(id) && isCarUnlocked(id));
    const ids = mix([step.car, ...mix(pool).slice(0, 2)]);
    h.cards(ids.map((id) => { const i = VEHICLES.findIndex((v) => v.id === id); return { id, img: h.photos[i], label: VEHICLES[i].name }; }), (id, b) => {
      if (!this.inAsk || this.state !== 'ask') return;
      if (id !== step.car) { // 选错不扣分：车子介绍自己，再请孩子重新选
        b.disabled = true;
        b.classList.add('no');
        sfx.nope();
        $('#siteText').textContent = SELF[id];
        say(`site_no_${id}`, { who: id });
        return;
      }
      this.inAsk = false;
      $('#sitePick').hidden = true;
      sfx.ding();
      this.enter();
    });
    h.say(step.ask, step.askText, null);
  }

  enter() {
    const h = this.host;
    const step = STEPS[this.stage];
    this.state = 'enter';
    this.ready = false;
    const scene = h.map;
    let c;
    if (step.key === 'roll') c = h.call('roller', { x: this.x - 5.2, z: this.z + 0.3, len: 6.6, scene });
    else if (step.key === 'dump') c = h.call('dump', { x: this.x + 4.8, z: this.z + 0.2, len: 6.6, from: 1, scene });
    else if (step.key === 'doze') c = h.call('dozer', { x: this.x - 5.2, z: this.z + 0.3, len: 5.8, scene });
    else c = h.call('mixer', { x: this.x + 4.7, z: this.z + 0.2, len: 6.8, from: 1, scene });
    this.car = c;
    c.q = 0;
    if (step.key === 'dump') c.pose = () => c.rig.act.fn(this.lift, 0, 0);
    else c.pose = (dt) => {
      const target = this.drive ? 1 : 0;
      c.q += (target - c.q) * (1 - Math.exp(-dt * (step.key === 'pour' ? 4 : 6)));
      c.rig.act.fn(c.q, c.t, dt);
    };
    h.say(step.enter, step.enterText, step.car);
  }

  frame(dt) {
    const h = this.host;
    const step = STEPS[this.stage];
    if (this.state === 'enter') {
      const c = this.car;
      if (c && Math.abs(c.x - c.goal) < 0.35) {
        this.state = 'work';
        this.ready = true;
        this.drive = false;
        h.hold('按住');
      }
      return;
    }
    if (this.state === 'work') {
      const c = this.car;
      const hold = h.holding;
      this.drive = false;
      if (step.key === 'roll') {
        if (hold && this.prog < 1) {
          this.prog = Math.min(1, this.prog + dt / 3);
          this.drive = true;
          c.goal = this.x - 5.2 + this.prog * 10.4;
        }
        if (this.prog >= 1 && Math.abs(c.x - c.goal) < 0.2) return this.done();
        reveal(this.base, (c.x - (this.x - 4.3)) / 8.6, 'left');
        if (this.drive) {
          if (Math.random() < dt * 12) h.puff(c.x, 0.3, this.z + (Math.random() - 0.5) * 5, 2, 0xb99a6d, 0.4);
          if ((this.beat -= dt) < 0) { this.beat = 0.3; sfx.snow(); }
        }
      } else if (step.key === 'dump') {
        if (hold) {
          this.lift = Math.min(1, this.lift + dt / 0.9);
          if (this.lift > 0.5 && this.prog < 1) {
            this.drive = true;
            this.prog = Math.min(1, this.prog + dt / 2.8);
            if (Math.random() < dt * 26) h.puff(this.x + 4.3 - this.prog * 8.6, 1.1 + Math.random() * 1.6, this.z + (Math.random() - 0.5) * 4.4, 2, 0xd2bf9d, 0.55);
            if ((this.beat -= dt) < 0) { this.beat = 0.28; sfx.snow(); }
          }
        } else this.lift = Math.max(0, this.lift - dt * 1.4);
        reveal(this.gravel, this.prog, 'right');
        if (this.prog >= 1) return this.done();
      } else if (step.key === 'doze') {
        if (hold && this.prog < 1) {
          this.prog = Math.min(1, this.prog + dt / 3.1);
          this.drive = true;
          c.goal = this.x - 5.4 + this.prog * 10.8;
        }
        if (this.prog >= 1 && Math.abs(c.x - c.goal) < 0.2) return this.done();
        const front = c.x + 2.4;
        reveal(this.flat, (front - (this.x - 4.3)) / 8.6, 'left');
        if (this.drive) {
          if (Math.random() < dt * 10) h.puff(front, 0.4, this.z + (Math.random() - 0.5) * 4.6, 2, 0xbfb49c, 0.45);
          if ((this.beat -= dt) < 0) { this.beat = 0.34; sfx.snow(); }
        }
      } else {
        if (hold && this.prog < 1) {
          this.drive = true;
          this.prog = Math.min(1, this.prog + dt / 3.4);
          if (Math.random() < dt * 16) h.puff(this.x + 4.3 - this.prog * 8.6, 0.5, this.z + (Math.random() - 0.5) * 4.4, 2, 0xdfe3e8, 0.4);
          if ((this.beat -= dt) < 0) { this.beat = 0.26; sfx.splash(); }
        }
        reveal(this.cement, this.prog, 'right');
        if (this.prog >= 1) return this.done();
      }
      return;
    }
    if (this.state === 'leave') {
      this.leaveT += dt;
      if (this.leaveT > 1.15) this.next();
    }
  }

  done() {
    const h = this.host;
    const step = STEPS[this.stage];
    this.state = 'leave';
    this.leaveT = 0;
    this.drive = false;
    h.hold(null);
    sfx.ding();
    h.markSteps(this.stage + 1, this.stage);
    h.say(step.ok, step.okText, step.car);
    const c = this.car;
    if (c) c.goal = c.x + c.from * 30; // 从哪边来，就从哪边走
  }

  next() {
    const h = this.host;
    if (this.car) { h.park(this.car.id); this.car = null; }
    this.stage++;
    if (this.stage >= STEPS.length) return this.finish();
    this.ask();
  }

  finish() {
    const h = this.host;
    if (!addRoad(this.gx, this.gz)) {
      sfx.nope();
      h.say('site_road_no_star', `星星不够啦！修一格路要 ${townRoadPrice(1)} 颗星，先去赚点星星吧！`, null);
      return this.abort();
    }
    h.bumpRoad(this.gx, this.gz);
    if (this.root) { h.drop(this.root); this.root = null; }
    h.phase = 'map';
    h.roadJob = null;
    h.hideSteps();
    h.showStars();
    sfx.badge();
    h.say('site_road_done', '马路修好啦！平平整整，可以通车啦！', null);
    h.confetti(36, this.x, this.z);
    h.zoomTo = Math.max(h.zoomTo, 1);
  }

  abort() {
    const h = this.host;
    h.hold(null);
    if (this.car) { h.park(this.car.id); this.car = null; }
    if (this.root) { h.drop(this.root); this.root = null; }
    if (h.roadJob === this) h.roadJob = null;
    if (h.phase === 'road') h.phase = 'map';
    h.hideSteps();
  }
}
