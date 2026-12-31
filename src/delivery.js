// 镇长供货委托的 3D 现场：店铺求助 → 小车出发直达抓水果/大冒险 → 回来搬箱上车 → 开到店里上架结算。
// 和救援中心同一套镜头、画风和语音，但不再用供货单弹窗和文字按钮把孩子挡在玩法外面。
import * as THREE from 'three';
import { canvasTex } from './kit.js';
import { say, hush, sfx, bgm, talk } from './audio.js';
import { bindMute } from './mute.js';
import { SHOPS, GOODS, active as activeOrder, takeOrder, progress, markDelivered } from './orders.js';
import { account, persistAccount } from './account.js';
import { place, flat, road, tree, animal } from './rescueProps.js';
import { buildOrderShop, buildDeliveryTruck } from './orderShops.js';
import { faceScene } from './road.js';

const { lerp, clamp } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (dt, k) => 1 - Math.exp(-dt * k);
const $ = (s) => document.querySelector(s);

const HTML = `
<div id="deliveryUI" hidden>
  <div class="dTop"><span class="dStars"></span><button class="dMute advMini" type="button" aria-label="静音">🔊</button><button class="dExit advMini" type="button" aria-label="等一下" hidden>×</button></div>
  <div class="dText"></div>
  <div class="dSlip" hidden></div>
  <div class="dAsk" hidden><button class="dWait" type="button">等一下</button><button class="dGo" type="button">🚚 出发帮忙！</button></div>
  <div class="dCount" hidden></div>
  <div class="dDone" hidden><p class="dGot"></p><button class="dBack" type="button"><i>🏠</i>回小镇</button></div>
</div>`;

const crateTex = (id) => canvasTex(256, 256, (c, w, h) => {
  const g = GOODS[id];
  c.fillStyle = '#fff9ea';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#3a2c20';
  c.lineWidth = 14;
  c.strokeRect(7, 7, w - 14, h - 14);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '116px sans-serif';
  c.fillText(g.icon, w / 2, 96);
  c.fillStyle = '#3a2c20';
  c.font = 'bold 42px sans-serif';
  c.fillText(g.en, w / 2, 202);
});

function crateOf(id, x, z) {
  const g = new THREE.Group();
  const wood = new THREE.MeshToonMaterial({ color: 0xd8a468 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 1.5), wood);
  body.position.y = 0.6;
  body.castShadow = true;
  g.add(body);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 1.58), new THREE.MeshToonMaterial({ color: 0x8a5a33 }));
  rim.position.y = 1.22;
  g.add(rim);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: crateTex(id) }));
  label.position.y = 1.3;
  g.add(label);
  g.position.set(x, 0, z);
  g.userData = { id, home: V(x, 0, z), hit: body };
  return g;
}

export class Delivery {
  constructor({ renderer, canvas, onTask, onExit } = {}) {
    Object.assign(this, { renderer, canvas, onTask, onExit });
    this.active = false;
    this.phase = null;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.5, 400);
    this.eye = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.ray = new THREE.Raycaster();
    this.time = 0;
    this.bits = [];
    this.events = [
      ['pointerdown', (e) => this.down(e)],
      ['pointermove', (e) => this.move(e)],
      ['pointerup', (e) => this.up(e)],
      ['pointercancel', (e) => this.up(e)],
    ];
  }

  $(c) { return this.ui.querySelector(`.${c}`); }

  ensureUI() {
    if ($('#deliveryUI')) return;
    document.body.insertAdjacentHTML('beforeend', HTML);
    this.ui = $('#deliveryUI');
    bindMute(this.$('dMute'));
    this.$('dExit').onclick = () => this.close();
    this.$('dWait').onclick = () => { sfx.pop(); this.close(); };
    this.$('dGo').onclick = () => this.launch();
    this.$('dBack').onclick = () => { sfx.pop(); this.close(); };
  }

  open({ shop = 'fruit', stage = 'ask' } = {}) {
    if (this.active) return false;
    const o = activeOrder();
    const kind = o?.shop || (SHOPS[shop] ? shop : 'fruit');
    if (stage === 'load' && (!o || !progress().done)) stage = 'ask';
    this.ensureUI();
    this.active = true;
    this.shop = kind;
    this.order = o;
    this.drag = null;
    this.flying = [];
    this.crates = [];
    this.bits = [];
    this.stockAt = 0;
    this.stockTimer = 0;
    this.loadedCount = 0;
    this.loadDoneAt = undefined;
    this.driveTime = 0;
    this.delivered = false;
    this.t = 0;
    this.time = 0;
    this.events.forEach(([type, fn]) => window.addEventListener(type, fn, true));
    document.body.classList.add('delivering');
    this.ui.hidden = false;
    this.timers = [];
    this.$('dText').hidden = false;
    this.$('dStars').textContent = `⭐ ${account.totalStars}`;
    this.buildScene(stage);
    if (stage === 'load') this.beginLoad();
    else this.beginAsk();
    bgm.start();
    return true;
  }

  close() {
    if (!this.active) return;
    this.active = false;
    this.phase = null;
    this.events.forEach(([type, fn]) => window.removeEventListener(type, fn, true));
    document.body.classList.remove('delivering');
    hush();
    bgm.stop();
    this.drop(this.scene);
    this.scene = null;
    this.ui.hidden = true;
    this.$('dExit').hidden = true;
    this.$('dAsk').hidden = true;
    this.$('dSlip').hidden = true;
    this.$('dCount').hidden = true;
    this.$('dDone').hidden = true;
    this.timers = [];
    this.drag = null;
    this.onExit?.();
  }

  drop(g) {
    if (!g) return;
    g.traverse((o) => {
      o.geometry?.dispose();
      if (o.material && !Array.isArray(o.material)) { o.material.map?.dispose(); o.material.dispose(); }
    });
  }

  buildScene(stage) {
    const s = (this.scene = place());
    s.add(road(-70, 70, 6.6), tree('tree', 8, -19, -11), tree('willow', 8, 13, -11), tree('pine', 8, -25, -9), tree('poplar', 9, 21, -12));
    this.shopModel = buildOrderShop(this.shop);
    this.shopModel.position.set(0, 0, -4);
    this.shopModel.userData.setStock(0);
    this.shopModel.userData.setGlow(true);
    s.add(this.shopModel);
    this.keeper = animal(this.shop === 'fruit' ? 'bear' : 'pig');
    this.keeper.position.set(-5.4, 0, 2.0);
    s.add(this.keeper);
    this.truck = buildDeliveryTruck();
    s.add(this.truck);
    if (stage === 'load') {
      // 搬箱视角：货车停在右后方，货箱摊在左前方的空地上，彼此不挡
      this.truck.position.set(3.9, 0, 1.4);
      this.spawnCrates();
      this.view = { look: [0.2, 1.4, 2.0], off: [0, 9.0, 18] };
    } else {
      this.truck.position.set(-11, 0, 6.0);
      this.view = { look: [0, 2.2, 0], off: [0, 6.8, 18] };
    }
    this.snap = true;
    this.moveCamera(0);
  }

  spawnCrates() {
    const o = this.order;
    if (!o) return;
    const list = [];
    o.items.forEach((i) => { for (let k = 0; k < i.n; k++) list.push(i.id); });
    const cols = Math.min(5, Math.max(3, Math.ceil(Math.sqrt(list.length))));
    list.forEach((id, i) => {
      const row = Math.floor(i / cols), col = i % cols;
      const x = (col - (cols - 1) / 2) * 1.75 - 1.5;
      const z = 4.2 + row * 2.0;
      const c = crateOf(id, x, z);
      this.scene.add(c);
      this.crates.push(c);
    });
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.2, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true, opacity: 0.85, depthTest: false }),
    );
    this.ring.position.set(3.3, 0.1, 1.4);
    this.scene.add(this.ring);
  }

  slipHTML(o) {
    return o.items.map((i) => {
      const g = GOODS[i.id];
      return `<span class="dSlipItem"><i>${g.icon}</i><b>${g.en}</b><small>${g.zh} ×${i.n}</small></span>`;
    }).join('');
  }

  beginAsk() {
    this.phase = 'ask';
    const s = SHOPS[this.shop];
    const o = activeOrder();
    this.$('dText').textContent = o ? `${s.icon} ${s.name}还等着这些货呢` : `${s.icon} ${s.name}来电话啦！`;
    const slip = this.$('dSlip');
    if (o) {
      slip.innerHTML = `<div class="dSlipTitle">📋 帮${s.who}备货 · ${progress().got}/${progress().total}</div><div class="dSlipRow">${this.slipHTML(o)}</div>`;
      slip.hidden = false;
      this.$('dGo').textContent = this.shop === 'fruit' ? '🌳 出发抓水果！' : '🚗 出发去大冒险！';
    } else {
      slip.hidden = true;
      this.$('dGo').textContent = this.shop === 'fruit' ? '🌳 去帮小熊抓水果！' : '🚗 去帮小猪运原料！';
    }
    this.$('dAsk').hidden = false;
    this.$('dExit').hidden = false;
    this.$('dCount').hidden = true;
    this.$('dDone').hidden = true;
    this.$('dStars').textContent = `⭐ ${account.totalStars}`;
    say(s.line);
  }

  launch() {
    if (this.phase !== 'ask') return;
    sfx.ding();
    this.$('dAsk').hidden = true;
    this.$('dExit').hidden = true;
    this.$('dSlip').hidden = true;
    this.$('dText').textContent = '出发喽！' + (this.shop === 'fruit' ? '去抓水果啦！' : '去大冒险装原料啦！');
    if (!activeOrder()) takeOrder(this.shop, true);
    say('ord_accept');
    this.phase = 'go';
    this.t = 0;
    sfx.honk();
    const task = this.shop === 'fruit' ? 'fruit' : 'adventure';
    this.after(1.5, () => {
      const go = this.onTask;
      this.close();
      go?.(task);
    });
  }

  beginLoad() {
    this.phase = 'load';
    this.$('dText').textContent = '📦 货齐啦！把货箱一件件搬上车';
    this.$('dSlip').hidden = true;
    this.$('dAsk').hidden = true;
    this.$('dExit').hidden = true;
    this.$('dDone').hidden = true;
    this.$('dCount').hidden = false;
    this.updateCount();
    say('ord_pack_tip');
  }

  updateCount() {
    this.$('dCount').textContent = `🚚 已装车 ${this.loadedCount} / ${this.crates.length}`;
    if (this.loadedCount < this.crates.length) this.$('dText').textContent = '📦 货齐啦！把货箱一件件搬上车';
  }

  spot(cx, cy, value = 0) {
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(new THREE.Vector2((cx / window.innerWidth) * 2 - 1, 1 - (cy / window.innerHeight) * 2), this.camera);
    const { origin: o, direction: d } = this.ray.ray;
    if (Math.abs(d.y) < 1e-4) return null;
    const p = o.clone().addScaledVector(d, (value - o.y) / d.y);
    return Number.isFinite(p.x) && Number.isFinite(p.z) ? p : null;
  }

  hitCrate(x, y) {
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(new THREE.Vector2((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2), this.camera);
    const hits = this.ray.intersectObjects(this.crates.filter((c) => c.visible).map((c) => c.userData.hit), false);
    if (!hits.length) return null;
    return this.crates.find((c) => c.userData.hit === hits[0].object) || null;
  }

  down(e) {
    if (!this.active || this.phase !== 'load' || e.target !== this.canvas) return;
    if (e.cancelable) e.preventDefault();
    const c = this.hitCrate(e.clientX, e.clientY);
    if (c) {
      e.stopPropagation();
      this.drag = { crate: c, x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
      sfx.pop();
      return;
    }
    // 装完货点货车也能出发；没装完就给提示，不再默默卡住
    const p = this.spot(e.clientX, e.clientY, 0);
    if (p && Math.hypot(p.x - 3.9, p.z - 1.4) < 4.2) {
      if (this.crates.length && this.loadedCount >= this.crates.length) this.beginDrive();
      else { sfx.nope(); this.$('dText').textContent = `还有 ${this.crates.length - this.loadedCount} 箱货没搬上车哦`; }
    }
  }

  move(e) {
    const d = this.drag;
    if (!this.active || this.phase !== 'load' || !d || e.pointerId !== d.id) return;
    d.moved = Math.max(d.moved, Math.hypot(e.clientX - d.x, e.clientY - d.y));
    const p = this.spot(e.clientX, e.clientY, 0);
    if (!p) return;
    d.crate.position.set(clamp(p.x, -9, 9), 0.05, clamp(p.z, 1.5, 9));
  }

  up(e) {
    const d = this.drag;
    if (e && d && e.pointerId !== undefined && e.pointerId !== d.id) return;
    this.drag = null;
    if (!this.active || this.phase !== 'load' || !d) return;
    const c = d.crate;
    // 点一下就搬，拖到货车边上也算搬；其它情况轻轻放回原位
    if (d.moved < 14 || c.position.distanceTo(V(3.9, 0, 1.4)) < 5.2) this.loadCrate(c);
    else c.homeAt = 0;
  }

  loadCrate(c) {
    if (this.flying.some((f) => f.crate === c) || !c.visible) return;
    const k = this.crates.indexOf(c);
    const target = V(3.0 + (k % 3) * 0.55, 1.75 + Math.floor(k / 3) * 0.42, 1.4 + ((k % 2) - 0.5) * 0.5);
    this.flying.push({ crate: c, from: c.position.clone(), to: target, t: 0 });
    this.loadedCount++;
    say(GOODS[c.userData.id].line);
    sfx.ding();
    this.updateCount();
    if (this.loadedCount >= this.crates.length) {
      this.loadDoneAt = this.time;
      this.$('dText').textContent = '🚚 货都装好啦，点一点货车出发！';
    }
  }

  beginDrive() {
    this.phase = 'drive';
    this.t = 0;
    this.driveTime = 0;
    const o = activeOrder();
    if (o) { o.stage = 'deliver'; persistAccount(); }
    this.driveSeg = 0;
    this.pts = [this.truck.position.clone(), V(10.5, 0, 1.4), V(10.5, 0, 7.8), V(2.2, 0, 7.8), V(2.2, 0, 1.0)];
    this.$('dText').textContent = '🚚 货车出发，送到店里去！';
    this.$('dCount').hidden = true;
    say('ord_loaded');
    sfx.honk();
  }

  finishDelivery() {
    if (this.delivered) return;
    this.delivered = true;
    this.phase = 'done';
    this.stockAt = 1;
    this.confetti(60);
    this.$('dText').hidden = true;
    this.$('dDone').hidden = false;
    const s = SHOPS[this.shop];
    this.$('dGot').textContent = `⭐ +4  ${s.name}开张啦！`;
    sfx.badge();
    if (!markDelivered(true)) {
      const o = activeOrder();
      if (o) { o.stage = 'deliver'; persistAccount(); markDelivered(true); }
    }
    this.$('dStars').textContent = `⭐ ${account.totalStars}`;
    say(`ord_thanks_${this.shop}`);
  }

  confetti(n = 24) {
    const cols = [0xffd23c, 0xff8a8a, 0x8fd6ff, 0x9be7a5, 0xffffff];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.18 + Math.random() * 0.12, 0),
        new THREE.MeshBasicMaterial({ color: cols[i % cols.length] }),
      );
      m.position.set((Math.random() - 0.5) * 8, 5 + Math.random() * 3, 1 + Math.random() * 3);
      this.scene.add(m);
      this.bits.push({ m, v: V((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4), life: 2.2 });
    }
  }

  after(sec, fn) {
    this.timers ||= [];
    this.timers.push({ t: sec, fn });
  }

  frame(dt) {
    this.time += dt;
    this.t += dt;
    for (const t of [...(this.timers || [])]) {
      t.t -= dt;
      if (t.t > 0) continue;
      this.timers.splice(this.timers.indexOf(t), 1);
      t.fn();
      if (!this.active) return;
    }
    if (this.phase === 'ask' || this.phase === 'go') {
      this.keeper.position.y = Math.abs(Math.sin(this.time * 7)) * 0.25;
      this.keeper.rotation.z = Math.sin(this.time * 9) * 0.1;
      if (this.phase === 'go') {
        this.truck.position.x = -11 + this.t * 18;
        this.truck.position.z = 6 - Math.sin(this.t * 2) * 0.4;
      }
    }
    if (this.phase === 'load') {
      for (const c of this.crates) {
        if (c === this.drag?.crate) continue;
        if (c.homeAt !== undefined) {
          c.homeAt = Math.min(1, c.homeAt + dt * 6);
          c.position.lerp(c.home, ease(dt, 10));
          if (c.homeAt >= 1) delete c.homeAt;
        }
      }
      for (let i = this.flying.length - 1; i >= 0; i--) {
        const f = this.flying[i];
        f.t = Math.min(1, f.t + dt * 2.2);
        f.crate.position.lerpVectors(f.from, f.to, f.t);
        f.crate.position.y += Math.sin(f.t * Math.PI) * 2.0;
        f.crate.scale.setScalar(1 - f.t * 0.45);
        if (f.t >= 1) { f.crate.visible = false; this.flying.splice(i, 1); }
      }
      if (this.ring) this.ring.scale.setScalar(1 + Math.sin(this.time * 5) * 0.12);
      // 装齐后即使飞箱动画被中断/卡住，也强制完成发车，绝不把任务卡在装车界面
      const allLoaded = this.crates.length > 0 && this.loadedCount >= this.crates.length;
      if (allLoaded && this.loadDoneAt === undefined) this.loadDoneAt = this.time;
      if (allLoaded && this.time - this.loadDoneAt > 1.2) {
        this.flying.length = 0;
        this.crates.forEach((c) => { c.visible = false; });
      }
      if (!this.flying.length && !this.crates.some((c) => c.visible) && this.phase === 'load') this.beginDrive();
    }
    if (this.phase === 'drive') {
      this.driveTime += dt;
      let rem = dt * 11;
      let guard = 0;
      while (rem > 0 && this.driveSeg < this.pts.length - 1 && guard++ < 8) {
        const a = this.pts[this.driveSeg], b = this.pts[this.driveSeg + 1];
        const d = b.clone().sub(a), len = d.length();
        const step = Math.min(rem, Math.max(0, len - this.truck.position.distanceTo(a)));
        if (step <= 1e-6) { this.driveSeg++; this.truck.position.copy(b); continue; }
        this.truck.position.addScaledVector(d.normalize(), step);
        this.truck.rotation.y = -Math.atan2(d.z, d.x);
        rem -= step;
        if (this.truck.position.distanceTo(b) < 0.05) { this.driveSeg++; this.truck.position.copy(b); }
      }
      this.keeper.position.y = Math.abs(Math.sin(this.time * 10)) * 0.35;
      if (this.driveSeg >= this.pts.length - 1 || this.driveTime > 8) {
        this.driveSeg = this.pts.length - 1;
        this.truck.position.copy(this.pts[this.pts.length - 1]);
        this.finishDelivery();
      }
    }
    if (this.phase === 'done' && this.stockAt <= 6) {
      this.stockTimer = (this.stockTimer || 0) + dt;
      if (this.stockTimer >= 0.18) {
        this.stockTimer = 0;
        this.shopModel.userData.setStock(this.stockAt++);
      }
    }
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i];
      b.life -= dt;
      b.v.y -= 7 * dt;
      b.m.position.addScaledVector(b.v, dt);
      b.m.rotation.x += dt * 5;
      if (b.life <= 0) { b.m.removeFromParent(); this.bits.splice(i, 1); }
    }
    this.moveCamera(dt);
    faceScene(this.scene, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  moveCamera(dt) {
    const cam = this.camera;
    const aspect = window.innerWidth / window.innerHeight;
    if (cam.aspect !== aspect) { cam.aspect = aspect; cam.updateProjectionMatrix(); }
    const v = this.phase === 'drive' || this.phase === 'done'
      ? { look: [2.6, 2.0, 1.2], off: [0, 6.8, 22] }
      : this.view;
    const far = Math.max(1, 1.15 / aspect);
    const k = this.snap ? 1 : 1 - Math.exp(-dt * 2.4);
    this.snap = false;
    const [x, y, z] = v.look, [a, b, c] = v.off;
    this.look.lerp(V(x, y, z), k);
    this.eye.lerp(V(x + a * far, y + b * far, z + c * far), k);
    cam.position.copy(this.eye);
    cam.lookAt(this.look);
    cam.updateMatrixWorld();
    this.scene.userData.follow?.(this.look.x, this.look.z);
  }
}
