// 工程车赛跑：真正的 3D 车辆在四车道公路上往前开，镜头跟在车后面，点哪条车道就去哪条
import * as THREE from 'three';
import { VEHICLES } from './vehicles.js';
import { addStars, isCarUnlocked, carPrice, unlockCar, onAccountChange } from './account.js';
import { canDrive } from './fleet.js';
import { buildRoadScene, makeBaseProps, laneAt, makeTapRing } from './road.js';
import { say, hush, sfx } from './audio.js';

const LANE = 4.6;
const GOAL = 820;
const laneZ = (l) => (l - 1.5) * LANE;
const $ = (s) => document.querySelector(s);

export class Race {
  constructor({ renderer, rigOf, photos, onExit, onRepair }) {
    Object.assign(this, { renderer, rigOf, photos, onExit, onRepair });
    this.active = false;
    this.phase = 'pick'; // pick → count → run → done
    this.cars = [];
    this.items = [];
    this.puffs = [];
    this.build();
    this.bind();
  }

  /* ---------- 公路和风景 ---------- */
  build() {
    const r = buildRoadScene({ lanes: 4, laneWidth: LANE, goal: GOAL });
    Object.assign(this, r);
    this.ring = makeTapRing();
    this.scene.add(this.ring);
    this.props = makeBaseProps();
    this.puffGeo = new THREE.SphereGeometry(0.42, 8, 6);
  }

  /* ---------- 按键 ---------- */
  bind() {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.key === 'ArrowLeft') this.steer(-1);
      if (e.key === 'ArrowRight') this.steer(1);
    });
    $('#raceExit').onclick = $('#raceQuit').onclick = () => this.close();
    $('#raceAgain').onclick = () => this.start(this.player.i);
    $('#racePick').onclick = () => this.open();
    $('#pickGrid').replaceChildren(...VEHICLES.map((v, i) => {
      const b = document.createElement('button');
      const img = document.createElement('img');
      img.src = this.photos[i];
      img.alt = '';
      const s = document.createElement('span');
      s.textContent = v.name;
      b.append(img, s);
      b.dataset.car = v.id;
      const syncBtn = () => {
        const locked = !isCarUnlocked(v.id);
        b.classList.toggle('lock', locked);
        if (locked) b.dataset.lock = `🔒${carPrice(v.id)}★`;
        else delete b.dataset.lock;
        b.classList.toggle('broken', !locked && !canDrive(v.id));
      };
      syncBtn();
      onAccountChange(syncBtn);
      b.onclick = () => {
        if (!isCarUnlocked(v.id)) {
          if (unlockCar(v.id)) { sfx.ding(); say('adv_unlock_ok'); syncBtn(); }
          else { sfx.nope(); say('adv_unlock_need'); return; }
        }
        if (!canDrive(v.id)) { this.leave(); this.onRepair(i); return; }
        this.start(i);
      };
      return b;
    }));
  }

  ui(phase) {
    this.phase = phase;
    $('#raceUI').hidden = false;
    $('#pick').hidden = phase !== 'pick';
    $('#hud').hidden = phase === 'pick';
    $('#count').hidden = phase !== 'count';
    $('#raceResult').hidden = phase !== 'done';
  }

  open() {
    this.active = true;
    this.clear();
    this.line(this.fit([3, 0, 4, 8, ...VEHICLES.keys()]).slice(0, 4));
    this.swing = 0;
    this.ui('pick');
    say('race_pick');
  }

  clear() {
    clearTimeout(this.timer);
    this.cars.forEach((c) => { this.scene.remove(c.rig.root); c.rig.root.rotation.set(0, 0, 0); c.rig.root.scale.setScalar(1); c.rig.root.position.set(0, 0, 0); c.rig.wheels.forEach((w) => { w.steer.rotation.y = 0; }); });
    this.items.forEach((i) => this.scene.remove(i.m));
    this.puffs.forEach((p) => { this.scene.remove(p.m); p.m.material.dispose(); });
    this.cars = [];
    this.items = [];
    this.puffs = [];
  }

  // 能跑的车排前面；万一不够四辆，才请坏车来凑数
  fit(list) {
    const ids = [...new Set(list)];
    const ok = (i) => canDrive(VEHICLES[i].id);
    return [...ids.filter(ok), ...ids.filter((i) => !ok(i))];
  }

  // 四辆车在起跑线排好
  line(ids) {
    this.cars = ids.map((i, lane) => {
      const rig = this.rigOf(i, false);
      const b = rig.boxClosed;
      const k = Math.min(1, 9.5 / (b.max.x - b.min.x)); // 特别长的车等比缩小一点，不挡视线
      rig.root.scale.setScalar(k);
      rig.root.rotation.set(0, 0, 0);
      this.scene.add(rig.root);
      return { rig, i, k, lane, z: laneZ(lane), x: 0, v: 0, front: b.max.x * k, len: (b.max.x - b.min.x) * k, h: b.max.y * k,
        base: 20.8 + Math.random() * 1.8, boost: 0, slow: 0, yield: 0, think: Math.random(), done: 0, bump: -9 };
    });
    this.player = this.cars[1];
    this.cars.forEach((c) => this.place(c, 0));
  }

  start(i) {
    this.clear();
    const others = this.fit(VEHICLES.map((_, k) => k).filter((k) => k !== i).sort(() => Math.random() - 0.5)).slice(0, 3);
    this.line([others[0], i, others[1], others[2]]);
    this.player.base = 20.6;
    this.stars = 0;
    this.said = {};
    this.want = null;
    this.swing = 0;
    this.time = 0;

    // 每一排最多挡住两条道，永远有路可走
    let turn = 0;
    for (let x = 60; x < GOAL - 45; x += 27) {
      const lanes = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
      const blocks = x < 120 ? 1 : 1 + (turn++ % 2);
      for (let b = 0; b < blocks; b++) this.drop(Math.random() < 0.6 ? 'cone' : 'barrier', x, lanes[b]);
      this.drop('star', x, lanes[2]);
      if (turn % 3 === 0) this.drop('star', x + 9, lanes[2]);
    }
    $('#racers').replaceChildren(...this.cars.map((c) => {
      const img = document.createElement('img');
      img.src = this.photos[c.i];
      img.alt = '';
      if (c === this.player) img.className = 'me';
      c.icon = img;
      return img;
    }));
    $('#starCount').textContent = '0';
    this.ui('count');
    say('race_go');
    const steps = ['3', '2', '1', '出发！'];
    const tick = (n) => {
      $('#count').innerHTML = `<span class="countSticker${n === 3 ? ' go' : ''}">${steps[n]}</span>`;
      if (n < 3) sfx.pop(); else { sfx.honk(); this.ui('run'); $('#count').hidden = false; }
      this.timer = setTimeout(() => (n < 3 ? tick(n + 1) : ($('#count').hidden = true)), 850);
    };
    tick(0);
  }

  drop(type, x, lane) {
    const m = this.props[type].clone();
    m.position.set(x, 0, laneZ(lane));
    this.scene.add(m);
    this.items.push({ type, x, lane, m, hit: false, v: null });
  }

  /* ---------- 规则 ---------- */
  // 这条车道上，和 c 并排的位置有没有别的车
  blocker(c, lane, pad = 1.2) {
    return this.cars.find((o) => o !== c && o.lane === lane && o.x - o.len < c.x + pad && o.x > c.x - c.len - pad);
  }

  steer(dir) {
    if (this.phase !== 'run') return;
    this.goTo(this.player.lane + dir);
  }

  tap(cx, cy) {
    if (this.phase === 'run') this.goTo(laneAt(this.camera, cx, cy, [0, 1, 2, 3].map(laneZ), this.player.x));
  }

  goTo(to) {
    if (to < 0 || to > 3) { sfx.nope(); return; }
    this.ring.userData.show(laneZ(to));
    this.want = { to, until: this.time + 3 };
    sfx.pop();
  }

  think(c, dt) {
    c.think -= dt;
    if (c.think > 0) return;
    c.think = 0.35;
    const free = (l) => l >= 0 && l < 4 && !this.blocker(c, l, 3) && !this.items.some((i) => !i.hit && i.type !== 'star' && i.lane === l && i.x > c.x - 1 && i.x < c.x + 20);
    const danger = this.items.some((i) => !i.hit && i.type !== 'star' && i.lane === c.lane && i.x > c.x && i.x < c.x + 17);
    const p = this.player;
    const inWay = p.lane === c.lane && c.x - c.len > p.x && c.x - c.len < p.x + 10;
    if (danger || inWay) {
      const opts = [c.lane - 1, c.lane + 1].filter(free);
      if (opts.length) c.lane = opts[Math.floor(Math.random() * opts.length)];
    }
  }

  step(dt) {
    this.time += dt;
    const p = this.player;
    if (this.want) {
      // 一条一条地并过去；旁边有车就按喇叭请它让一让
      const next = p.lane + Math.sign(this.want.to - p.lane);
      if (next === p.lane || this.time > this.want.until) this.want = null;
      else if (Math.abs(p.z - laneZ(p.lane)) < LANE * 0.4) {
        const b = this.blocker(p, next);
        if (!b) p.lane = next;
        else if (!this.want.honked) { this.want.honked = true; sfx.honk(); b.yield = 1.4; }
      }
    }
    for (const c of this.cars) {
      for (const k of ['boost', 'slow', 'yield']) c[k] = Math.max(0, c[k] - dt);
      let target = c.base;
      if (c !== p) {
        this.think(c, dt);
        target *= 1 + THREE.MathUtils.clamp((p.x - c.x) / 90, -0.16, 0.14); // 别差太远，才有意思
      }
      if (c.boost) target *= 1.45;
      if (c.slow) target *= 0.45;
      if (c.yield) target *= c.x > p.x ? 1.35 : 0.6;
      if (c.done) target = 7;
      // 不追尾：前面有车就跟着它的速度
      for (const o of this.cars) {
        if (o === c || o.lane !== c.lane || o.x <= c.x) continue;
        const gap = o.x - o.len - c.x;
        if (gap < 4) { target = Math.min(target, o.v * (gap < 1.2 ? 0.8 : 1)); if (c === p) o.boost = Math.max(o.boost, 0.5); }
      }
      c.v += (target - c.v) * (1 - Math.exp(-dt * (target < c.v ? 5 : 1.8)));
      const from = c.x;
      c.x += c.v * dt;

      for (const i of this.items) {
        if (i.hit || i.x < from - 0.5 || i.x > c.x + 0.3 || Math.abs(laneZ(i.lane) - c.z) > LANE * 0.55) continue;
        if (i.type === 'star') {
          if (c !== p) continue;
          i.hit = true;
          i.m.visible = false;
          c.boost = 1.2;
          $('#starCount').textContent = String(++this.stars);
          sfx.ding();
          if (this.stars === 1) say('race_boost', { who: 'car' });
        } else {
          i.hit = true;
          i.v = new THREE.Vector3(c.v * 1.1, 8 + Math.random() * 3, (Math.random() - 0.5) * 12);
          c.slow = c === p ? 1 : 0.5;
          c.boost = 0;
          c.bump = this.time;
          if (c === p) { sfx.nope(); if (!this.said.bump) { this.said.bump = 1; say('race_bump'); } }
        }
      }
      if (!c.done && c.x >= GOAL) {
        c.done = 1 + this.cars.filter((o) => o.done).length;
        if (c === p) this.finish();
      }
    }
  }

  finish() {
    const rank = this.player.done;
    sfx.ding();
    $('#raceRank').textContent = ['第一名！', '第二名！', '第三名！', '第四名！'][rank - 1];
    const bonus = [10, 6, 4, 2][rank - 1] || 2;
    const gain = this.stars + bonus;
    addStars(gain);
    $('#raceStars').textContent = `收集了 ${this.stars} 颗 + 名次奖励 ${bonus} 颗 = +${gain}★`;
    $('#medal').textContent = String(rank);
    $('#medal').className = `m${rank}`;
    this.ui('done');
    say(rank === 1 ? 'race_win' : 'race_finish');
  }

  /* ---------- 画面 ---------- */
  place(c, dt) {
    const { rig } = c;
    const want = laneZ(c.lane);
    const old = c.z;
    c.z += (want - c.z) * (1 - Math.exp(-dt * 6.5));
    const side = dt ? (c.z - old) / dt : 0;
    const t = this.time || 0;
    const moving = Math.min(1, c.v / 10);
    const hit = Math.max(0, 1 - (t - c.bump) / 0.5);
    const root = rig.root;
    root.rotation.y = -Math.atan2(side, Math.max(c.v, 12)) * 0.75;
    root.rotation.x = side * -0.0035;
    root.rotation.z = Math.sin(t * 13 + c.i) * 0.003 * moving + hit * Math.sin(t * 38) * 0.03;
    root.position.set(c.x - c.front, Math.abs(Math.sin(t * 9 + c.i)) * 0.03 * moving + hit * 0.18, c.z);
    rig.roll((c.v * dt) / c.k);
    rig.updateGround(0);
    if (rig.partIds.includes('drum')) rig.act.fn(0.15, t, dt);
    c.blink = (c.blink ?? Math.random() * 3) - dt;
    if (c.blink < -0.15) c.blink = 2 + Math.random() * 3;
    rig.face?.update({ blink: c.blink < 0 ? 1 : 0, lx: 0.1, ly: 0, mood: this.phase === 'pick' || this.phase === 'count' || c.boost || c.done ? 'happy' : 'cool' });

    if (dt && c.v > 6 && Math.random() < dt * (c.boost ? 40 : 9)) {
      const m = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color: c.boost ? 0xffd35c : 0xe9e4d6, transparent: true, opacity: 0.85 }));
      m.position.set(c.x - c.len, 0.45, c.z + (Math.random() < 0.5 ? -1 : 1) * 1.1 * c.k);
      this.scene.add(m);
      this.puffs.push({ m, life: 0.55 });
    }
  }

  look(dt) {
    const p = this.player;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cam = this.camera;
    if (cam.aspect !== w / h) { cam.aspect = w / h; }
    cam.fov = w < h ? 62 : 50;
    cam.updateProjectionMatrix();
    // 开始时先看车头，倒数时镜头绕到车后面；冲线后再绕回来看笑脸
    const goal = this.phase === 'run' || (this.phase === 'count' && this.swing > 0) ? 1 : 0;
    const to = this.phase === 'count' ? 1 : goal;
    this.swing += THREE.MathUtils.clamp(to - this.swing, -dt * 0.55, dt * 0.42);
    const s = THREE.MathUtils.smootherstep(this.swing, 0, 1);
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    const seeAll = (LANE * 4 + 1.5) / 2 / (tan * cam.aspect); // 这个距离刚好装得下四条车道
    const back = Math.max(11, seeAll * 0.92);
    const front = Math.max(13, seeAll * 1.0);
    const zc = p.z * 0.45;
    const mid = p.x - p.len / 2;
    const a = Math.PI * s;
    const R = THREE.MathUtils.lerp(front + p.len / 2, back + p.len / 2, s);
    const H = THREE.MathUtils.lerp(4.6 + front * 0.12, 4.2 + back * 0.34 + Math.sin(a) * 4, s);
    cam.position.set(mid + Math.cos(a) * R, H + Math.sin(a) * 5, zc + Math.sin(a) * R * 0.8);
    cam.lookAt(mid + THREE.MathUtils.lerp(0, p.len / 2 + 9, s), THREE.MathUtils.lerp(this.phase === 'pick' ? -1 : 1.8, 0.6, s), zc);
  }

  frame(dt) {
    if (this.phase === 'run' || this.phase === 'done') this.step(dt);
    this.cars.forEach((c) => this.place(c, dt));
    this.ring.userData.update(dt, this.player?.x ?? 0);
    const x = this.player.x;
    this.updateScroll(x);

    for (const i of this.items) {
      i.m.visible = i.type === 'star' ? !i.hit && Math.abs(i.x - x) < 170 : Math.abs(i.x - x) < 170 && i.m.position.y > -3;
      if (i.type === 'star') { i.m.rotation.y = Math.sin(performance.now() / 420 + i.x) * 0.6; i.m.position.y = Math.sin(performance.now() / 260 + i.x) * 0.18; }
      if (i.v) { i.v.y -= 24 * dt; i.m.position.addScaledVector(i.v, dt); i.m.rotation.x += dt * 7; i.m.rotation.z += dt * 9; }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life -= dt;
      p.m.scale.setScalar(1.7 - p.life * 1.6);
      p.m.position.y += dt * 1.4;
      p.m.material.opacity = Math.max(0, p.life * 1.5);
      if (p.life <= 0) { this.scene.remove(p.m); p.m.material.dispose(); this.puffs.splice(i, 1); }
    }
    this.cars.forEach((c) => { if (c.icon) c.icon.style.left = `${Math.min(100, (c.x / GOAL) * 100)}%`; });
    this.look(dt);
    this.renderer.render(this.scene, this.camera);
  }

  close() {
    const i = this.phase === 'pick' ? null : this.player.i;
    this.leave();
    this.onExit(i);
  }
  leave() {
    this.clear();
    hush();
    this.active = false;
    $('#raceUI').hidden = true;
  }
}
