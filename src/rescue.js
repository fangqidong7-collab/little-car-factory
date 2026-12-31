// 救援中心：电话响 → 看图听问题 → 三选一派车 → 现场动手 → 星星入账 → 回到打开它的地方。
// 从小镇地图的电话打开：open({ mission, house, streets, answered, onExit })。没有倒计时，也不会失败。
import * as THREE from 'three';
import { VEHICLES } from './vehicles.js';
import { setStorybookStyle } from './kit.js';
import { account, addStars, carPrice, markAmbulanceHelp } from './account.js';
import { say, hush, sfx, bgm, talk } from './audio.js';
import { bindMute } from './mute.js';
import { HOUSES, ROOFS } from './siteProps.js';
import { CALLS, MISSIONS, SELF } from './rescueData.js';
import { recordRescue, toastRescueBadges } from './rescueBook.js';
import { chooseDynamicCall, decorateVenue } from './rescueVenue.js';
import { place, station, animal, tree, road } from './rescueProps.js';
import { faceScene } from './road.js';
import { GAMES } from './rescueGames.js';
import { snapshot } from './snap.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const PICK_STARS = 1; // 选对车
const DONE_STARS = 4; // 现场完成
const OWN_STARS = 1; // 开的是自己买的车，多送一颗
const HINT_AFTER = 5; // 几秒没动，小手演示一次
const REPEAT_AFTER = 13; // 再久一点，把要做的事重说一遍
// 猜错用的车；清障车的活起重机也像能干，所以起重机不放进来
const OTHERS = ['fire', 'police', 'ambulance', 'tow', 'excavator', 'dump', 'mixer', 'dozer', 'car'];
const mix = (a) => a.map((v) => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const carNo = (id) => VEHICLES.findIndex((v) => v.id === id);
// 真的用星星买下来的才算“自己的车”；家长试车模式和免费车都不算
const ownsCar = (id) => carPrice(id) > 0 && account.unlockedCars.includes(id);

// 固定的界面骨架，没有任何外来内容
const PHONE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>';
const HTML = `
<div id="rescueUI" hidden>
  <div class="rTop"><span class="rStars"></span><button class="rMute advMini" type="button" aria-label="静音">🔊</button><button class="rExit advMini" type="button" aria-label="退出">×</button></div>
  <div class="rText"></div>
  <button class="rPhone" type="button" aria-label="接电话" hidden><i>${PHONE_ICON}</i></button>
  <div class="rCall" hidden><img class="rPic" alt=""><img class="rWho" alt=""><div class="rPlate" hidden>🏠 <b></b> 号</div></div>
  <div class="rPick" hidden></div>
  <div class="rAddr" hidden></div>
  <div class="rOrder" hidden></div>
  <div class="rCount" hidden></div>
  <button class="rHold" type="button" hidden></button>
  <div class="rCmd" hidden><button class="rStop" type="button" aria-label="停">✋</button><button class="rGo" type="button" aria-label="走">➜</button></div>
  <div class="rFly" hidden></div>
  <div class="rHand" hidden>👆</div>
  <div class="rDone" hidden><p class="rGot"></p><button class="rBack" type="button"><i>🏠</i>回小镇</button></div>
</div>`;

// 到现场先想清楚先做什么、再做什么
const ORDER = {
  ambulance: ['先包绷带', '再抬上担架', '开车去医院'],
  'police-traffic': ['请汽车停一停', '扶大家过马路', '请汽车再出发'],
  tow: ['挂好拖车绳', '慢慢把车拖走'],
  fire: ['接好水带', '喷水灭火', '检查火苗全灭了'],
  'school-bus': ['请小朋友上车', '系好安全带', '开车送学校'],
  garbage: ['把垃圾分好类', '压一压运走'],
  sprinkler: ['请小动物躲开', '洒水给马路降温'],
  'crane-lift': ['撑稳支腿', '挂好吊钩', '吊起货柜移到路边'],
  amphibus: ['开进水里', '接小动物上船', '开回岸边'],
  'duo-tree': ['先清障车拖出小汽车', '再挖掘机搬走大树'],
};

// 双车协作要按顺序派两辆车，每一步给一句清楚的小提示
const PICK_TEXT = {
  'duo-tree': ['大树压住小汽车啦！先派哪辆车把小汽车拖出来？', '小汽车安全啦！再派哪辆车把大树搬走？'],
};

export class Rescue {
  constructor({ renderer, canvas, rigOf, photos }) {
    Object.assign(this, { renderer, canvas, rigOf, photos });
    this.active = false;
    this.phase = null;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.5, 400);
    this.eye = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.ray = new THREE.Raycaster();
    this.keep = {}; // 做起来慢的场景（追车的长马路）留着下次用
    this.last = null;
    this.bits = [];
    this.timers = [];
    this.cars = [];
    document.body.insertAdjacentHTML('beforeend', HTML);
    this.ui = document.querySelector('#rescueUI');
    this.$ = (c) => this.ui.querySelector(`.${c}`);
    this.$('rExit').onclick = () => this.close();
    this.$('rBack').onclick = () => this.close();
    bindMute(this.$('rMute'));
    this.$('rPhone').onclick = () => this.answer();
    this.$('rStop').onclick = () => this.command('stop');
    this.$('rGo').onclick = () => this.command('go');
    this.$('rHold').addEventListener('contextmenu', (e) => e.preventDefault());
    // 手势：只在打开的时候监听；抢在别的模式前面处理，后面停着的小镇不会被误点
    this.events = [
      ['pointerdown', (e) => {
        if (this.$('rHold').contains(e.target)) { if (this.phase === 'play') { this.holding = true; this.touch(); this.$('rHold').classList.add('on'); } return; }
        if (e.target !== this.canvas) return;
        e.stopPropagation();
        if (this.phase !== 'play' || this.finger !== null) return;
        this.finger = e.pointerId;
        this.touch();
        this.game.down?.(e.clientX, e.clientY);
      }],
      ['pointermove', (e) => {
        if (this.finger !== e.pointerId || this.phase !== 'play') return;
        this.touch();
        this.game.move?.(e.clientX, e.clientY);
      }],
      ['pointerup', (e) => this.lift(e)],
      ['pointercancel', (e) => this.lift(e)],
      ['blur', () => this.lift(null)],
    ];
  }

  lift(e) {
    this.holding = false;
    this.$('rHold').classList.remove('on');
    if (this.finger === null || (e && e.pointerId !== this.finger)) return;
    this.finger = null;
    if (this.phase === 'play') this.game.up?.(e ? e.clientX : null, e ? e.clientY : null);
  }

  /* ---------- 进出 ---------- */
  // mission：fire / ambulance / police-traffic / police-chase / tow，不传就随机
  // house：小镇里的房子 { t, c, gx, gz }，着火的是它、受伤的是住在里面的小动物；streets：小镇有几百米路，越长追车越远
  // answered：在外面已经点过电话，直接接通；onExit({ done, house })：离开时调用一次
  open({ mission = null, house = null, streets = 1, answered = false, onExit = null } = {}) {
    if (this.active) return false;
    this.active = true;
    this.onExit = onExit;
    this.finger = null;
    this.events.forEach(([type, fn]) => window.addEventListener(type, fn, true));
    this.ui.hidden = false;
    this.streets = streets;
    this.call = this.chooseCall(mission, house);
    this.last = this.call.id;
    this.plate = 1 + Math.floor(Math.random() * 9); // 这次来电的门牌号
    this.$('rPlate').hidden = true;
    this.$('rAddr').hidden = true;
    this.$('rOrder').hidden = true;
    this.time = 0;
    this.got = 0;
    this.paid = {};
    this.miss = 0;
    this.buildBase();
    this.game = new GAMES[this.call.game](this, this.call);
    decorateVenue(this.game.scene, this.call); // 按小镇建设进度画上自家的房子和事发地点
    this.showStars();
    this.$('rText').textContent = '有人找镇长！';
    bgm.start();
    if (answered) { this.phase = 'ring'; this.answer(); } else this.ring();
    return true;
  }

  close() {
    if (!this.active) return;
    this.active = false;
    this.phase = null;
    this.events.forEach(([type, fn]) => window.removeEventListener(type, fn, true));
    hush();
    bgm.stop();
    this.timers = [];
    this.holding = false;
    this.finger = null;
    [...this.cars].forEach((c) => this.park(c));
    this.bits.forEach((b) => b.m.removeFromParent());
    this.bits = [];
    this.game.leave?.();
    if (!this.game.shared) this.drop(this.game.scene);
    this.drop(this.base);
    this.game = this.base = this.scene = null;
    this.$('rHold').classList.remove('on');
    ['rPhone', 'rCall', 'rPick', 'rAddr', 'rOrder', 'rCount', 'rHold', 'rCmd', 'rFly', 'rHand', 'rDone'].forEach((c) => { this.$(c).hidden = true; });
    this.$('rPlate').hidden = true;
    this.ui.hidden = true;
    const leave = this.onExit;
    this.onExit = null;
    leave?.({ done: !!this.paid.done, house: this.call.home || null });
  }

  // 按小镇建设进度重组来电：谁、在哪、什么房子和背景都会变，未玩过的组合优先
  chooseCall(mission, house) {
    const h = house && Object.prototype.hasOwnProperty.call(HOUSES, house.t) ? { t: house.t, p: house.p, c: Object.prototype.hasOwnProperty.call(ROOFS, house.c) ? house.c : 'red', gx: house.gx, gz: house.gz } : null;
    const call = chooseDynamicCall(mission, h, this.last);
    if (h) call.home = h;
    return call;
  }

  buildBase() {
    const s = place();
    const b = station();
    b.position.set(0, 0, -6);
    s.add(b, road(-60, 60, 4, 6), tree('tree', 7.5, -16, -10), tree('poplar', 9, 15, -11), tree('pine', 7.5, 20, -8), tree('willow', 7.5, -22, -7));
    const dog = animal('dog', 'police');
    dog.position.set(-3.2, 0, 0.2);
    s.add(dog);
    this.base = s;
    this.setScene(s, [0, 3.4, -3], [0, 3.4, 25]);
  }

  /* ---------- 电话 → 图片 → 选车 ---------- */
  ring() {
    this.phase = 'ring';
    this.$('rPhone').hidden = false;
    this.idle = 0;
    this.say('resc_ring', null);
    const again = () => { if (this.phase !== 'ring') return; sfx.ring(); this.after(1.9, again); };
    again();
    this.after(12, () => this.answer()); // 一直没点，也会自己接通
  }

  answer() {
    if (this.phase !== 'ring') return;
    this.phase = 'call';
    sfx.pop();
    this.$('rPhone').hidden = true;
    this.touch();
    const show = (tries) => {
      if (this.phase !== 'call') return;
      if (tries > 0 && !this.ready(this.game.scene)) { this.after(0.1, () => show(tries - 1)); return; }
      this.$('rPic').src = this.shoot(this.game.scene, this.game.photo, 480, 300);
      this.$('rWho').src = this.portrait(this.call.who);
      this.$('rCall').hidden = false;
      this.$('rPlate').hidden = false;
      this.$('rPlate').querySelector('b').textContent = String(this.plate);
      this.say(this.call.callVoice || `resc_call_${this.call.id}`, this.call.text);
      this.whenQuiet(() => this.ask(), 2.4, 9);
    };
    show(20);
  }

  ask() {
    this.phase = 'pick';
    this.pickStep = 0;
    this.askOne();
  }
  // 双车协作要按顺序派两辆；普通来电一次三选一
  askOne() {
    this.touch();
    const right = this.call.cars ? this.call.cars[this.pickStep] : this.call.car;
    const ids = mix([right, ...mix(OTHERS.filter((id) => id !== right)).slice(0, 2)]);
    this.$('rCall').classList.add('small');
    const tip = PICK_TEXT[this.call.game]?.[this.pickStep];
    if (tip) this.$('rText').textContent = tip;
    this.$('rPick').replaceChildren(...ids.map((id) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.id = id;
      const img = document.createElement('img');
      img.src = this.photos[carNo(id)];
      img.alt = '';
      img.draggable = false;
      const s = document.createElement('span');
      s.textContent = VEHICLES[carNo(id)].name;
      b.append(img, s);
      b.onclick = () => this.pick(id, b);
      return b;
    }));
    this.$('rPick').hidden = false;
    this.say('resc_pick', null);
  }
  glowRight() { this.$('rPick').querySelector(`[data-id="${this.call.cars?.[this.pickStep] || this.call.car}"]`)?.classList.add('glow'); }

  pick(id, b) {
    if (this.phase !== 'pick') return;
    this.touch();
    const right = this.call.cars ? this.call.cars[this.pickStep] : this.call.car;
    if (id !== right) { // 选错不扣分：车子介绍自己，再请孩子重新选
      this.miss++;
      b.disabled = true;
      b.classList.add('no');
      sfx.nope();
      this.$('rText').textContent = SELF[id][1];
      say(SELF[id][0], { who: id });
      if (this.miss >= 2) {
        this.glowRight();
        this.whenQuiet(() => { if (this.phase === 'pick') this.say('resc_look', null); }, 1.5, 6);
      }
      return;
    }
    this.$('rPick').hidden = true;
    this.$('rCall').hidden = true;
    sfx.ding();
    this.pay('pick', PICK_STARS);
    if (this.call.cars && this.pickStep < this.call.cars.length - 1) {
      this.pickStep++;
      this.$('rText').textContent = PICK_TEXT[this.call.game]?.[this.pickStep] || '选对啦！还要再派一辆车来帮忙！';
      say('resc_duo_next');
      this.after(1.3, () => { if (this.phase === 'pick') this.askOne(); });
      return;
    }
    this.phase = 'go';
    const borrowed = carPrice(id) > 0 && !ownsCar(id);
    say(borrowed ? 'resc_borrow' : 'resc_go');
    this.$('rText').textContent = borrowed ? '这辆车借给你开，出发！' : '选对啦，出发！';
    this.whenQuiet(() => this.addrStep(), 1.5, 5);
  }

  // 先看门牌：记住电话里的门牌号，再从几块门牌里找出来
  addrStep() {
    if (!this.active) return;
    this.phase = 'addr';
    this.touch();
    const n = this.plate;
    const lo = n > 1 && n < 9 ? [n - 1, n + 1] : n === 1 ? [2, 3] : [7, 8];
    const opts = mix([n, ...lo]);
    const box = this.$('rAddr');
    const h = document.createElement('h2');
    h.textContent = `门牌 ${n} 号，是哪一块？`;
    const row = document.createElement('div');
    row.className = 'rCards';
    opts.forEach((v) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rDoor';
      b.dataset.n = String(v);
      b.innerHTML = `<i>🏠</i><b>${v}</b><small>号</small>`;
      b.onclick = () => {
        if (this.phase !== 'addr' || b.disabled) return;
        this.touch();
        if (v !== n) {
          b.disabled = true;
          b.classList.add('no');
          sfx.nope();
          this.say('resc_addr_wrong', null);
          return;
        }
        b.classList.add('right');
        sfx.ding();
        this.pay('addr', 1);
        this.say('resc_addr_ok', null);
        this.after(1.1, () => {
          if (this.active && this.phase === 'addr') {
            box.hidden = true;
            this.orderStep();
          }
        });
      };
      row.append(b);
    });
    box.replaceChildren(h, row);
    box.hidden = false;
    this.say('resc_addr_ask', null);
  }

  // 顺序决策：先做什么、再做什么，排对顺序车才动
  orderStep() {
    if (!this.active) return;
    const steps = ORDER[this.call.game];
    if (!steps) { this.beginGame(); return; }
    this.phase = 'order';
    this.touch();
    this.orderAt = 0;
    const box = this.$('rOrder');
    const h = document.createElement('h2');
    h.textContent = '先做什么，再做什么？按顺序点一点！';
    const row = document.createElement('div');
    row.className = 'rCards';
    const cards = mix(steps.map((text, i) => ({ text, i })));
    cards.forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rStep';
      b.dataset.i = String(c.i);
      b.textContent = c.text;
      b.onclick = () => {
        if (this.phase !== 'order' || b.disabled) return;
        this.touch();
        if (c.i !== this.orderAt) {
          sfx.nope();
          this.say('resc_order_wrong', null);
          row.querySelectorAll('button').forEach((el) => { el.disabled = false; el.classList.remove('right'); });
          this.orderAt = 0;
          return;
        }
        b.classList.add('right');
        b.disabled = true;
        sfx.ding();
        this.orderAt++;
        if (this.orderAt >= steps.length) {
          this.pay('order', 1);
          this.say('resc_order_ok', null);
          this.after(1.1, () => {
            if (this.active && this.phase === 'order') {
              box.hidden = true;
              this.beginGame();
            }
          });
        }
      };
      row.append(b);
    });
    box.replaceChildren(h, row);
    box.hidden = false;
    this.say('resc_order_ask', null);
  }

  beginGame() {
    if (!this.active) return;
    this.setScene(this.game.scene);
    this.phase = 'play';
    this.touch();
    this.game.start();
  }

  /* ---------- 完成 ---------- */
  // 小游戏做完时调用；ok 是最后夸奖的那句话
  finish(ok, text, who = this.call.car) {
    if (this.phase !== 'play') return;
    this.phase = 'cheer';
    this.happy = 60;
    this.holding = false;
    ['rHold', 'rCmd', 'rHand', 'rCount'].forEach((c) => { this.$(c).hidden = true; });
    sfx.badge();
    this.confetti(60);
    this.say(ok, text, who);
    const isAmb = this.call.car === 'ambulance';
    if (isAmb) markAmbulanceHelp();
    const fresh = recordRescue(this.call); // 档案送回总局，点亮图鉴并颁勋章
    this.pay('done', DONE_STARS + (ownsCar(this.call.car) ? OWN_STARS : 0));
    this.whenQuiet(() => {
      this.phase = 'done';
      this.confetti(40);
      this.$('rGot').textContent = `⭐ × ${this.got}` + (fresh.length ? `  🏅 +${fresh.length}` : '');
      this.$('rDone').hidden = false;
      this.say('resc_done', '救援成功，谢谢镇长！', null);
      toastRescueBadges(fresh);
      // 和大冒险的急救送医互相认得：完成救护车任务后提一句
      if (isAmb) this.after(2.8, () => {
        if (this.active && this.phase === 'done') {
          this.say('resc_link_adv', '大冒险路上也有脚受伤的居民，记得先叫救护车哦！');
        }
      });
    }, 2.6, 7);
  }

  // 每一局里，同一笔星星只发一次
  pay(key, n) {
    if (this.paid[key]) return;
    this.paid[key] = true;
    addStars(n);
    this.got += n;
    const f = this.$('rFly');
    f.textContent = `⭐ +${n}`;
    f.hidden = false;
    f.classList.remove('go');
    void f.offsetWidth; // 重新播放动画
    f.classList.add('go');
    this.after(1.3, () => { f.hidden = true; this.showStars(); });
  }
  showStars() { this.$('rStars').textContent = `⭐ ${account.totalStars}`; }

  /* ---------- 小游戏用的工具 ---------- */
  after(sec, fn) { this.timers.push({ t: sec, fn }); }
  // 等这句话说完再继续；没有声音也不会卡住
  whenQuiet(fn, min = 1.2, max = 6) { this.timers.push({ t: min, max: max - min, fn }); }

  say(id, text, who = null) {
    this.line = id;
    this.lineWho = who;
    if (text) this.$('rText').textContent = text;
    this.speak();
  }
  speak() { if (this.line) say(this.line, { who: this.lineWho }); }
  // 小游戏里车子说话：换一个新任务，也重新计时
  tell(id, text) { this.touch(); this.say(id, text, this.call.car); }
  touch() { this.idle = 0; this.told = 0; this.$('rHand').hidden = true; }

  hold(label) { const b = this.$('rHold'); b.textContent = label; b.hidden = false; }
  unhold() { this.holding = false; this.$('rHold').hidden = true; this.$('rHold').classList.remove('on'); }
  command(k) { if (this.phase !== 'play') return; this.touch(); this.game.command?.(k); }
  count(total) {
    this.$('rCount').replaceChildren(...Array.from({ length: total }, (_, i) => { const s = document.createElement('i'); s.textContent = i + 1; return s; }));
    this.$('rCount').hidden = total === 0;
  }
  counted(n) { this.$('rCount').children[n - 1]?.classList.add('on'); say(`site_n${n}`); }

  // 借一辆真正的车进场
  take(id, len) {
    const rig = this.rigOf(carNo(id), false);
    const b = rig.boxClosed;
    const k = Math.min(1, len / (b.max.x - b.min.x));
    rig.root.scale.setScalar(k);
    setStorybookStyle(rig, true);
    const car = { id, rig, k, x: 0, z: 0, yaw: 0, q: 0, t: 0, extra: [] };
    this.game.scene.add(rig.root);
    this.cars.push(car);
    return car;
  }
  // 每一帧把车摆好：轮子按走过的路转，按住表情和警灯
  pose(c, dt) {
    if (c.px !== undefined) c.rig.roll(((c.x - c.px) * Math.cos(c.yaw) - (c.z - c.pz) * Math.sin(c.yaw)) / c.k);
    const v = c.px === undefined ? 0 : Math.hypot(c.x - c.px, c.z - c.pz) / Math.max(dt, 0.001);
    c.px = c.x;
    c.pz = c.z;
    c.t += dt;
    c.rig.root.position.set(c.x, Math.abs(Math.sin(this.time * 9)) * 0.05 * Math.min(1, v / 5), c.z);
    c.rig.root.rotation.y = c.yaw;
    c.rig.act.fn(c.q, c.t, dt);
    c.rig.updateGround(0);
    const speaking = talk.on && talk.who === c.id;
    c.rig.face?.update({ lx: 0.4, ly: 0.2, mood: this.happy > 0 ? 'happy' : 'cool', open: speaking ? 0.25 + 0.75 * Math.abs(Math.sin(this.time * 11) * Math.sin(this.time * 5.3)) : 0 });
  }
  // 还车：和借来时一模一样
  park(c) {
    const { rig } = c;
    c.extra.forEach((m) => { m.removeFromParent(); this.drop(m); });
    rig.root.removeFromParent();
    rig.act.fn(0, 0, 0);
    setStorybookStyle(rig, false);
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.set(0, 0, 0);
    rig.root.scale.setScalar(1);
    rig.updateGround(0);
    this.cars.splice(this.cars.indexOf(c), 1);
  }
  siren(dt) { this.wail = (this.wail || 0) - dt; if (this.wail <= 0) { this.wail = 1.3; if (!talk.on) sfx.siren(); } }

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
  // 手指离某个东西够不够近（小手点不准，放宽一点）
  near(v, x, y, r = 0.13) { const [a, b] = this.screen(v); return Math.hypot(a - x, b - y) < Math.max(80, window.innerWidth * r); }

  makeRing() {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 40), new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true, depthTest: false }));
    m.renderOrder = 6;
    m.visible = false;
    m.userData.k = 1;
    this.game?.scene?.add(m);
    return m;
  }
  pulse(m) { if (!m.visible) return; m.quaternion.copy(this.camera.quaternion); m.scale.setScalar(m.userData.k * (1 + Math.sin(this.time * 5) * 0.12)); m.material.opacity = 0.75 + Math.sin(this.time * 5) * 0.25; }

  // 小圆点：碎屑、水花；grow 大于 0 就是慢慢变大的烟和白汽
  puff(x, y, z, n, color, power = 1, grow = 0) {
    this.dotGeo ||= new THREE.IcosahedronGeometry(0.22, 1);
    this.dotMats ||= {};
    const mat = (this.dotMats[color] ||= new THREE.MeshBasicMaterial({ color }));
    if (this.bits.length > 220) return;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.dotGeo, mat);
      m.position.set(x + (Math.random() - 0.5) * 1.2, y, z + (Math.random() - 0.5) * 1.2);
      const s = 0.6 + Math.random() * 0.8;
      m.scale.setScalar(s);
      this.scene.add(m);
      const v = new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 3).multiplyScalar(power);
      this.bits.push({ m, v, life: grow ? 1.3 : 0.7, all: grow ? 1.3 : 0.7, g: grow ? 0 : 10, grow, s });
    }
  }
  confetti(n) {
    const colors = [0xf28b82, 0xf9c74f, 0x7bc8a4, 0x7fb4e6, 0xc79be0];
    const f = this.look.clone().sub(this.eye).normalize();
    const at = this.eye.clone().addScaledVector(f, 20);
    const side = new THREE.Vector3(-f.z, 0, f.x).normalize();
    for (let i = 0; i < n; i++) {
      const w = (Math.random() - 0.5) * 16;
      this.puff(at.x + side.x * w, at.y + 5 + Math.random() * 5, at.z + side.z * w, 1, colors[i % 5], 0.4);
      const b = this.bits[this.bits.length - 1];
      Object.assign(b, { life: 2.6, all: 2.6, g: 2.2 });
    }
  }

  /* ---------- 场景和小照片 ---------- */
  setScene(scene, look, off) {
    this.bits.forEach((b) => b.m.removeFromParent());
    this.bits = [];
    this.scene = scene;
    this.view = look ? { look, off } : this.game.view;
    this.snap = true;
  }
  ready(scene) {
    let ok = true;
    scene.traverse((o) => { const t = o.material?.map; if (t && !t.image) ok = false; });
    return ok;
  }
  // 拍一张小照片（用现场真正的场景，图片和等会儿看到的一样）
  shoot(scene, { eye, look, fov = 34 }, w, h) {
    const r = this.renderer;
    const cam = new THREE.PerspectiveCamera(fov, w / h, 0.5, 400);
    cam.position.set(...eye);
    cam.lookAt(...look);
    faceScene(scene, cam); // 照片里的路边画片也要正对镜头
    return snapshot(r, scene, cam, w, h);
  }
  portrait(kind) {
    const s = new THREE.Scene();
    s.background = new THREE.Color(0xffe7a8);
    s.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 2), new THREE.DirectionalLight(0xfff4e0, 2));
    const m = animal(kind);
    s.add(m);
    const url = this.shoot(s, { eye: [0.5, 2, 6.4], look: [0, 1.5 * m.scale.x, 0], fov: 26 }, 200, 200);
    this.drop(s);
    return url;
  }
  drop(g) {
    if (!g) return;
    g.removeFromParent();
    g.traverse((o) => { o.geometry?.dispose(); if (o.material && !Array.isArray(o.material)) { o.material.map?.dispose(); o.material.dispose(); } });
  }

  /* ---------- 每一帧 ---------- */
  frame(dt) {
    this.time += dt;
    this.idle += dt;
    this.happy = Math.max(0, (this.happy || 0) - dt);
    for (const t of [...this.timers]) {
      t.t -= dt;
      if (t.t > 0) continue;
      if (t.max !== undefined && talk.on && t.t > -t.max) continue;
      const i = this.timers.indexOf(t);
      if (i < 0) continue;
      this.timers.splice(i, 1);
      t.fn();
      if (!this.active) return;
    }
    if (['play', 'cheer', 'done'].includes(this.phase)) this.game.update(dt);
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i];
      b.life -= dt;
      b.v.y -= b.g * dt;
      b.m.position.addScaledVector(b.v, dt);
      b.m.rotation.x += dt * 6;
      if (b.grow) { const k = b.life / b.all; b.m.scale.setScalar(Math.max(0.01, b.s * (1 + (1 - k) * b.grow) * Math.min(1, k * 2.5))); }
      if (b.life <= 0) { b.m.removeFromParent(); this.bits.splice(i, 1); }
    }
    this.moveCamera(dt);
    this.hint();
    if (this.phase === 'pick' && this.idle > 12) this.glowRight();
    if (['pick', 'play'].includes(this.phase) && this.idle > REPEAT_AFTER * (this.told + 1) && !this.holding && this.finger === null) { this.told++; this.speak(); }
    faceScene(this.scene, this.camera); // 和大冒险一样：路边画片每帧转向镜头
    this.renderer.render(this.scene, this.camera);
  }

  moveCamera(dt) {
    const cam = this.camera;
    const aspect = window.innerWidth / window.innerHeight;
    const fov = this.view.fov || 36;
    if (cam.aspect !== aspect || cam.fov !== fov) { cam.aspect = aspect; cam.fov = fov; cam.updateProjectionMatrix(); }
    const [x, y, z] = this.view.look;
    const [a, b, c] = this.view.off;
    const far = Math.max(1, 1.5 / aspect);
    const k = this.snap ? 1 : 1 - Math.exp(-dt * (this.view.speed || 2.2));
    this.snap = false;
    this.look.lerp(new THREE.Vector3(x, y, z), k);
    this.eye.lerp(new THREE.Vector3(x + a * far, y + b * far, z + c * far), k);
    cam.position.copy(this.eye);
    cam.lookAt(this.look);
    cam.updateMatrixWorld();
    this.scene.userData.follow?.(this.look.x, this.look.z);
  }

  // 几秒没动：小手演示一遍
  hint() {
    const hand = this.$('rHand');
    const h = this.phase === 'ring' ? (this.idle > 3 && { kind: 'tap', el: this.$('rPhone') })
      : this.phase === 'play' && !this.holding && this.finger === null && this.idle > HINT_AFTER && this.game.hint?.();
    if (!h) { hand.hidden = true; return; }
    let p;
    const t = ((this.idle - HINT_AFTER + 5) % 1.8) / 1.8;
    if (h.el) { const r = h.el.getBoundingClientRect(); p = [r.left + r.width / 2, r.top + r.height * 0.6]; }
    else if (h.kind === 'swipe') { const a = this.screen(h.a); const b = this.screen(h.b); const k = smoothstep(t, 0.1, 0.8); p = [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; }
    else p = this.screen(h.a);
    const press = h.kind === 'swipe' ? 1 : h.kind === 'hold' ? (t < 0.2 ? 1.2 : 0.95) : 1.1 + Math.sin(t * Math.PI * 4) * 0.15;
    hand.hidden = false;
    hand.style.transform = `translate(${Math.round(clamp(p[0], 10, window.innerWidth - 60) - 20)}px, ${Math.round(clamp(p[1], 10, window.innerHeight - 70))}px) scale(${press.toFixed(2)})`;
  }
}
