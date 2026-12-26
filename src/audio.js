// 配音（提前录好的 mp3）+ 现场合成的小音效
let voice = null;
let voiceThen = null;
let ctx = null;
let muted = false;
let hiddenPause = false; // 息屏/切到后台时暂不发声，亮屏回来再接上
export const talk = { who: null, on: false };

export function setMuted(v) {
  muted = !!v;
  if (muted) { hush(); bgm.stop(); }
}
export const isMuted = () => muted;

export function say(id, { who = null, then = null } = {}) {
  if (voice) { voice.onended = null; voice.pause(); }
  if (muted || hiddenPause) { talk.on = false; then?.(); return; }
  const a = new Audio(`audio/${id}.mp3`);
  voice = a;
  voiceThen = then;
  const stop = () => { if (voice === a) { talk.on = false; voiceThen = null; } };
  a.onplaying = () => { if (voice === a) { talk.on = true; talk.who = who; } };
  a.onended = () => {
    if (voice === a) {
      const fn = voiceThen;
      stop();
      fn?.();
    }
  };
  a.onerror = stop;
  talk.on = false;
  a.play().catch(stop); // 浏览器要求先点一下页面才允许出声
}

export function hush() {
  if (voice) { voice.onended = null; voice.pause(); }
  talk.on = false;
  voiceThen = null;
}

function tone(freq, to, dur, { type = 'sine', vol = 0.2, delay = 0 } = {}) {
  if (muted || hiddenPause) return;
  ctx ||= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}
export const sfx = {
  pop: () => tone(420, 900, 0.12),
  click: () => { tone(900, 300, 0.07, { type: 'triangle' }); tone(300, 160, 0.09, { type: 'square', vol: 0.05, delay: 0.03 }); },
  whoosh: () => tone(200, 1100, 0.35, { type: 'triangle', vol: 0.12 }),
  ding: () => [660, 880, 1320].forEach((f, i) => tone(f, f, 0.35, { delay: i * 0.09, vol: 0.14 })),
  nope: () => tone(300, 170, 0.25, { type: 'triangle' }),
  honk: () => [0, 0.28].forEach((d) => [311, 392].forEach((f) => tone(f, f, 0.22, { type: 'sawtooth', vol: 0.07, delay: d }))),
  splash: () => tone(240 + Math.random() * 140, 120, 0.1, { type: 'triangle', vol: 0.1 }),
  wind: () => tone(320, 520, 0.14, { type: 'sine', vol: 0.08 }),
  boost: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, f * 1.1, 0.16, { delay: i * 0.05, vol: 0.12 })),
  snow: () => tone(180, 90, 0.18, { type: 'triangle', vol: 0.14 }),
  gust: () => tone(260, 440, 0.28, { type: 'sine', vol: 0.09 }),
  bonk: () => { tone(190, 70, 0.2, { type: 'square', vol: 0.07 }); tone(520, 180, 0.16, { type: 'triangle', delay: 0.04 }); },
  ring: () => [0, 0.12, 0.24, 0.36, 0.7, 0.82, 0.94, 1.06].forEach((d, i) => tone(i % 2 ? 988 : 1319, i % 2 ? 988 : 1319, 0.12, { delay: d, vol: 0.12 })),
  siren: () => { tone(620, 930, 0.6, { vol: 0.045 }); tone(930, 620, 0.6, { delay: 0.6, vol: 0.045 }); }, // 一声只有 1.2 秒，退出后马上安静
  steam: () => tone(1500, 260, 0.6, { type: 'triangle', vol: 0.07 }),
  whistle: () => [0, 0.16].forEach((d) => tone(2100, 2250, 0.14, { type: 'triangle', delay: d, vol: 0.08 })),
  beep: () => tone(880, 880, 0.2, { type: 'square', vol: 0.03 }),
  badge: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.28, { delay: i * 0.08, vol: 0.14 })),
};

// 欢快的儿童木琴循环背景音乐（WebAudio 合成，离线可用）
const MELODY = [
  523, 659, 784, 659, 880, 784, 659, 523,
  587, 659, 784, 880, 784, 0, 659, 0,
  523, 659, 784, 1046, 880, 784, 659, 587,
  659, 523, 587, 659, 523, 0, 0, 0,
  698, 0, 698, 880, 1046, 880, 698, 0,
  659, 0, 659, 784, 1046, 784, 659, 0,
  587, 659, 698, 784, 880, 784, 698, 587,
  784, 880, 988, 0, 1046, 0, 0, 0,
];
const BASS = [
  262, 0, 196, 0, 220, 0, 196, 0, 294, 0, 196, 0, 262, 0, 196, 0,
  262, 0, 196, 0, 220, 0, 196, 0, 294, 0, 196, 0, 262, 0, 196, 0,
  175, 0, 262, 0, 175, 0, 262, 0, 262, 0, 196, 0, 262, 0, 196, 0,
  294, 0, 220, 0, 294, 0, 220, 0, 196, 0, 247, 0, 262, 0, 196, 0,
];
let bgmTimer = null;
let bgmStep = 0;

export const bgm = {
  start() {
    if (muted || bgmTimer) return;
    bgmStep = 0;
    const tick = () => {
      if (muted) { this.stop(); return; }
      const n = MELODY[bgmStep % MELODY.length];
      const b = BASS[bgmStep % BASS.length];
      if (n) tone(n, n, 0.18, { type: 'triangle', vol: 0.055 });
      if (b) tone(b, b, 0.24, { type: 'sine', vol: 0.04 });
      bgmStep++;
    };
    tick();
    bgmTimer = setInterval(tick, 240);
  },
  stop() {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  },
};

// 息屏或切到后台：停掉背景音乐、正在说的配音和音效，记住背景音乐原来在不在放
let bgmWasOn = false;
export function pauseSound() {
  if (hiddenPause) return;
  hiddenPause = true;
  bgmWasOn = !!bgmTimer;
  bgm.stop();
  // 正在说的那句被停下来时，把它“说完之后”的流程接着走，免得卡在半路
  const fn = voiceThen;
  voiceThen = null;
  hush();
  fn?.();
  if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
}

// 亮屏或切回前台：把刚才停掉的背景音乐接上
export function resumeSound() {
  if (!hiddenPause) return;
  hiddenPause = false;
  if (muted) return;
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  if (bgmWasOn) { bgmWasOn = false; bgm.start(); }
}
