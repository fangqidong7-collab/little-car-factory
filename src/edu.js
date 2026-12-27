// 英语启蒙（水果拾取 + 小机器人路障帮手）与 20 以内可视化加减法
export const FRUITS = {
  apple: { id: 'apple', word: 'Apple', zh: '苹果', icon: '🍎', color: 0xe64a45, comboLine: 'en_yummy_apple', comboText: 'Yummy! Apple! 集满3个苹果，奖励2颗星！' },
  banana: { id: 'banana', word: 'Banana', zh: '香蕉', icon: '🍌', color: 0xf7d046, comboLine: 'en_yummy_banana', comboText: 'Sweet! Banana! 集满3根香蕉，奖励2颗星！' },
  orange: { id: 'orange', word: 'Orange', zh: '橙子', icon: '🍊', color: 0xf59231, comboLine: 'en_yummy_orange', comboText: 'Juicy! Orange! 集满3个橙子，奖励2颗星！' },
  grape: { id: 'grape', word: 'Grape', zh: '葡萄', icon: '🍇', color: 0x8f5cb8, comboLine: 'en_yummy_grape', comboText: 'Yummy! Grape! 集满3串葡萄，奖励2颗星！' },
  pear: { id: 'pear', word: 'Pear', zh: '梨子', icon: '🍐', color: 0xa7d14b, comboLine: 'en_yummy_pear', comboText: 'Sweet! Pear! 集满3个梨子，奖励2颗星！' },
  peach: { id: 'peach', word: 'Peach', zh: '桃子', icon: '🍑', color: 0xf59ba3, comboLine: 'en_yummy_peach', comboText: 'Yummy! Peach! 集满3个桃子，奖励2颗星！' },
};

// 每关对应一种主题水果，每局聚焦 1 种水果 + 2 个路障词，符合 4~5 岁记忆负荷
export const LEVEL_FRUIT = ['apple', 'banana', 'orange', 'grape', 'pear', 'peach', 'apple', 'banana'];

export const ROBOT_WORDS = {
  rock: { id: 'rock', word: 'Rock', zh: '石头', icon: '🪨', soundLine: 'en_word_rock', okLine: 'en_robot_rock_ok', okText: '答对啦！Rock 就是石头！' },
  wood: { id: 'wood', word: 'Wood', zh: '木头', icon: '🪵', soundLine: 'en_word_wood', okLine: 'en_robot_wood_ok', okText: '答对啦！Wood 就是木头！' },
  snow: { id: 'snow', word: 'Snow', zh: '雪堆', icon: '❄️', soundLine: 'en_word_snow', okLine: 'en_robot_snow_ok', okText: '答对啦！Snow 就是雪！' },
  water: { id: 'water', word: 'Water', zh: '水坑', icon: '💧', soundLine: 'en_word_water', okLine: 'en_robot_water_ok', okText: '答对啦！Water 就是水！' },
};

// 马路上的英语启蒙词：红绿灯、高速路、出口、隧道、警察，还有路上的各种障碍物
const word = (id, en, zh, icon, soundLine, okLine, okText) => ({ id, word: en, zh, icon, soundLine, okLine, okText });
export const ROAD_WORDS = {
  redlight: word('redlight', 'Red light', '红灯', '🔴', 'en_word_red_light', 'en_gate_redlight_ok', 'Red light! 红灯停一停！'),
  greenlight: word('greenlight', 'Green light', '绿灯', '🟢', 'en_word_green_light', 'en_gate_greenlight_ok', 'Green light! 绿灯亮，出发！'),
  stop: word('stop', 'Stop', '停下来', '🛑', 'en_word_stop', 'en_word_stop_ok', 'Stop! 停下来！'),
  go: word('go', 'Go', '出发', '🚗', 'en_word_go', 'en_word_go_ok', 'Go! 出发！'),
  highway: word('highway', 'Highway', '高速公路', '🛣️', 'en_word_highway', 'en_gate_highway_ok', 'Highway! 高速公路到啦！'),
  exit: word('exit', 'Exit', '出口', '🚪', 'en_word_exit', 'en_gate_exit_ok', 'Exit! 到出口啦！'),
  tunnel: word('tunnel', 'Tunnel', '隧道', '🚇', 'en_word_tunnel', 'en_gate_tunnel_ok', 'Tunnel! 隧道到啦！'),
  pay: word('pay', 'Pay', '付钱', '💰', 'en_word_pay', 'en_gate_pay_ok', 'Pay! 付钱啦！'),
  police: word('police', 'Police', '警察', '👮', 'en_word_police', 'en_gate_police_ok', 'Police! 警察来啦！'),
  doctor: word('doctor', 'Doctor', '医生', '👩‍⚕️', 'en_word_doctor', 'en_word_doctor_ok', 'Doctor! 医生！'),
  driver: word('driver', 'Driver', '司机', '🧑‍✈️', 'en_word_driver', 'en_word_driver_ok', 'Driver! 司机！'),
  sand: word('sand', 'Sand', '沙子', '🏖️', 'en_word_sand', 'en_word_sand_ok', 'Sand! 沙子！'),
  hay: word('hay', 'Hay', '干草堆', '🌾', 'en_word_hay', 'en_word_hay_ok', 'Hay! 干草堆！'),
  ice: word('ice', 'Ice', '冰', '🧊', 'en_word_ice', 'en_word_ice_ok', 'Ice! 滑滑的冰！'),
  red: word('red', 'Red', '红色', '🟥', 'en_word_red', 'en_word_red_ok', 'Red! 红色！'),
  green: word('green', 'Green', '绿色', '🟩', 'en_word_green', 'en_word_green_ok', 'Green! 绿色！'),
  card: word('card', 'Card', '卡片', '🎫', 'en_word_card', 'en_word_card_ok', 'Card! 高速卡！'),
  light: word('light', 'Light', '车灯', '💡', 'en_word_light', 'en_word_light_ok', 'Light! 车灯！'),
  car: word('car', 'Car', '小汽车', '🚗', 'en_word_car', 'en_word_car_ok', 'Car! 小汽车！'),
  slow: word('slow', 'Slow', '慢慢', '🐢', 'en_word_slow', 'en_word_slow_ok', 'Slow! 慢一点！'),
  hospital: word('hospital', 'Hospital', '医院', '🏥', 'en_word_hospital', 'en_word_hospital_ok', 'Hospital! 医院！'),
  red_cross: word('red_cross', 'Red Cross', '红十字', '✚', 'en_word_red_cross', 'en_word_red_cross_ok', 'Red Cross! 红十字！'),
  flour: word('flour', 'Flour', '面粉', '🌾', 'en_word_flour', 'en_word_flour_ok', 'Flour! 面粉！'),
  milk: word('milk', 'Milk', '牛奶', '🥛', 'en_word_milk', 'en_word_milk_ok', 'Milk! 牛奶！'),
  bread: word('bread', 'Bread', '面包', '🍞', 'en_word_bread', 'en_word_bread_ok', 'Bread! 面包！'),
};
export const WORD_BANK = { ...ROBOT_WORDS, ...ROAD_WORDS };
export const HAZARD_WORDS = ['rock', 'wood', 'snow', 'water', 'sand', 'hay', 'ice'];

// 易混词：拼写、读音或场景常一起出现的词，优先拿来当干扰项，逼孩子认真认词而不是猜
const CONFUSABLE = {
  red: ['green', 'redlight', 'stop'], green: ['red', 'greenlight', 'go'],
  redlight: ['greenlight', 'red', 'stop'], greenlight: ['redlight', 'green', 'go'],
  stop: ['go', 'slow', 'redlight'], go: ['stop', 'car', 'greenlight'],
  car: ['card', 'go', 'driver'], card: ['car', 'pay', 'light'],
  light: ['card', 'redlight', 'greenlight'], pay: ['card', 'exit', 'highway'],
  highway: ['tunnel', 'exit', 'pay'], tunnel: ['highway', 'exit', 'light'],
  exit: ['highway', 'tunnel', 'pay'], police: ['doctor', 'driver', 'stop'],
  doctor: ['police', 'driver', 'hospital'], driver: ['police', 'doctor', 'car'],
  hospital: ['doctor', 'police', 'red_cross'], red_cross: ['hospital', 'red', 'doctor'],
  rock: ['wood', 'snow', 'sand'], wood: ['rock', 'hay', 'sand'],
  snow: ['ice', 'water', 'rock'], water: ['ice', 'snow', 'sand'],
  sand: ['rock', 'wood', 'hay'], hay: ['wood', 'sand', 'snow'],
  ice: ['snow', 'water', 'rock'], slow: ['stop', 'go', 'car'],
  flour: ['milk', 'bread', 'sand'], milk: ['flour', 'bread', 'water'], bread: ['flour', 'milk', 'hay'],
};

// 公平打乱（Fisher–Yates）：sort(random) 有偏差，正确答案容易老排在前面
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

// 干扰项优先挑易混词，不足再从指定范围补齐，最后整体打乱
function pickDistractors(target, pool, count = 2) {
  const ids = shuffle((pool || []).filter((k) => k !== target.id && WORD_BANK[k]));
  const near = shuffle((CONFUSABLE[target.id] || []).filter((k) => ids.includes(k))).slice(0, count);
  const rest = ids.filter((k) => !near.includes(k));
  const picked = [...near, ...rest.slice(0, Math.max(0, count - near.length))];
  return shuffle(picked).map((k) => WORD_BANK[k]);
}

export function pickRobotQuiz(targetId) {
  const target = ROBOT_WORDS[targetId] || ROBOT_WORDS.rock;
  const others = pickDistractors(target, Object.keys(ROBOT_WORDS));
  const choices = shuffle([target, ...others]);
  return {
    target,
    askLine: `en_robot_ask_${target.id}`,
    choices,
    ask: `小机器人只听得懂英语！前面是${target.zh}，点哪个词叫它搬走？`,
  };
}

// 任意单词小考：target 是要找的词，pool 是干扰词范围（不给就从整个词库抽）
export function pickWordQuiz(targetId, pool = [], ask = '') {
  const target = WORD_BANK[targetId] || WORD_BANK.rock;
  const ids = pool && pool.length ? pool : Object.keys(WORD_BANK);
  const others = pickDistractors(target, ids);
  const choices = shuffle([target, ...others]);
  return { target, choices, ask };
}

// 20 以内可视化加减法：level 1 = 10以内加法，level 2 = 10以内加减，level 3 = 20以内加减
const MATH_ITEMS = [
  { icon: '🍎', name: '苹果' },
  { icon: '⭐', name: '星星' },
  { icon: '🪨', name: '小石头' },
];

// 数学题型：add 加法 / sub 减法 / make10 凑十 / compare 比大小 / word 场景应用题
// level 1 = 10 以内、2 = 10 以内加减 + 题型扩展、3 = 20 以内心算
const WORD_SCENES = [
  { t: '车上有 {a} 个小朋友，又上来 {b} 个，一共有几个小朋友？', op: '+' },
  { t: '停车场有 {a} 辆车，又开来 {b} 辆，现在一共有几辆？', op: '+' },
  { t: '树上有 {a} 只小鸟，又飞来 {b} 只，一共有几只小鸟？', op: '+' },
  { t: '盘子里有 {a} 个苹果，吃掉 {b} 个，还剩几个？', op: '-' },
  { t: '车上有 {a} 个乘客，下车 {b} 个，还剩几个乘客？', op: '-' },
];

export function makeMathQuiz(level = 1, opts = {}) {
  const item = MATH_ITEMS[Math.floor(Math.random() * MATH_ITEMS.length)];
  // 按等级挑题型：1 级先认识数和 10 以内加减，2/3 级逐步加入凑十、比大小和应用题
  const pool = level <= 1 ? ['add', 'sub', 'make10', 'compare']
    : level === 2 ? ['add', 'sub', 'make10', 'compare', 'word']
    : ['add', 'sub', 'make10', 'compare', 'word'];
  const kind = opts.forceKind || pool[Math.floor(Math.random() * pool.length)];
  const ico = item.icon;
  let a, b, c, d, op, op2, ans, equation, dots = '', prompt, numeric = true, choices = [];

  if (kind === 'compare') {
    numeric = false;
    // 两边各一个小算式，比大小；level 1 用 10 以内，level 2+ 用 20 以内
    const max = level <= 1 ? 9 : 15;
    const mk = () => {
      const sub = Math.random() < 0.35;
      const x = 2 + Math.floor(Math.random() * Math.max(1, max - 3));
      const y = sub ? 1 + Math.floor(Math.random() * (x - 1)) : 1 + Math.floor(Math.random() * Math.min(4, max - x));
      return { x, y, n: sub ? x - y : x + y, op: sub ? '−' : '+' };
    };
    const L = mk();
    const R = mk();
    a = L.x; b = L.y; c = R.x; d = R.y; op = L.op; op2 = R.op;
    ans = L.n > R.n ? '>' : L.n < R.n ? '<' : '=';
    equation = `${a} ${op} ${b} ○ ${c} ${op2} ${d}`;
    prompt = '比一比左右两边，中间填什么符号？';
    dots = '';
    choices = shuffle(['>', '=', '<']);
  } else if (kind === 'make10') {
    a = 1 + Math.floor(Math.random() * 9);
    b = 10 - a;
    op = '+'; ans = b;
    equation = `${a} + ? = 10`;
    prompt = '凑十小练习：还差几个就凑满 10 个？';
    dots = level <= 1
      ? `${ico.repeat(a)} <i class="mathSep">＋</i> ? <span class="mathHint">（凑满 10 个）</span>`
      : `<span class="mathHint">凑满 10 个</span> ${ico.repeat(a)} <i class="mathSep">＋</i> ?`;
  } else if (kind === 'word') {
    // 应用题的式子在后台算，屏幕上先出场景文字；孩子读题列式再选答案
    const base = Math.random() < 0.5 ? 'add' : 'sub';
    const max = level <= 2 ? 10 : 20;
    if (base === 'add') {
      a = 2 + Math.floor(Math.random() * Math.max(1, max - 4));
      b = 1 + Math.floor(Math.random() * Math.min(max - a, 6));
      ans = a + b; op = '+';
      equation = `${a} + ${b} = ?`;
      prompt = WORD_SCENES[Math.floor(Math.random() * 3)].t.replace('{a}', a).replace('{b}', b);
    } else {
      a = Math.max(4, 3 + Math.floor(Math.random() * (max - 3)));
      b = 1 + Math.floor(Math.random() * (a - 1));
      ans = a - b; op = '−';
      equation = `${a} − ${b} = ?`;
      const subScenes = WORD_SCENES.filter((x) => x.op === '-');
      prompt = subScenes[Math.floor(Math.random() * subScenes.length)].t.replace('{a}', a).replace('{b}', b);
    }
    dots = level <= 2
      ? (op === '+' ? `${ico.repeat(a)} <i class="mathSep">＋</i> ${ico.repeat(b)}` : `${ico.repeat(a - b)}<span class="mathTake">${ico.repeat(b)}</span> <i class="mathSep">拿走</i>`)
      : '';
  } else {
    const wantSub = kind === 'sub' || (kind === 'add' ? false : level >= 2 && Math.random() < 0.45);
    op = wantSub ? '-' : '+';
    if (op === '+') {
      if (level === 1) {
        a = 2 + Math.floor(Math.random() * 5);
        b = 1 + Math.floor(Math.random() * Math.min(4, 10 - a));
      } else if (level === 2) {
        a = 3 + Math.floor(Math.random() * 6);
        b = 2 + Math.floor(Math.random() * Math.min(6, 14 - a));
      } else {
        a = 5 + Math.floor(Math.random() * 9);
        b = 3 + Math.floor(Math.random() * Math.min(7, 18 - a));
      }
      ans = a + b;
    } else {
      if (level <= 1) {
        a = 5 + Math.floor(Math.random() * 5);
        b = 1 + Math.floor(Math.random() * (a - 1));
      } else if (level === 2) {
        a = 5 + Math.floor(Math.random() * 6);
        b = 1 + Math.floor(Math.random() * (a - 2));
      } else {
        a = 10 + Math.floor(Math.random() * 10);
        b = 2 + Math.floor(Math.random() * Math.min(8, a - 3));
      }
      ans = a - b;
    }
    const sign = op === '+' ? '+' : '−';
    equation = `${a} ${sign} ${b} = ?`;
    prompt = opts.bump ? '碰到障碍啦！' : (op === '+' ? '补给站装货啦！' : '补给站卸货啦！');
    prompt += `算一算：${equation}`;
    if (level <= 1) {
      dots = op === '+'
        ? `${ico.repeat(a)} <i class="mathSep">＋</i> ${ico.repeat(b)}`
        : `${ico.repeat(a - b)}<span class="mathTake">${ico.repeat(b)}</span> <i class="mathSep">拿走</i>`;
    } else if (level === 2) {
      dots = op === '+'
        ? `<span class="mathHint">再加</span> ${ico.repeat(b)}`
        : `<span class="mathHint">拿走</span> <span class="mathTake">${ico.repeat(b)}</span>`;
    }
  }

  if (numeric) {
    // 干扰项贴近正确答案，靠心算才能分辨，不能凭大小猜
    const set = new Set([ans]);
    const deltas = kind === 'make10' ? [1, -1, 2, -2, 3, -3] : [1, -1, 2, -2, 3, -3];
    while (set.size < 3) {
      const delta = deltas[Math.floor(Math.random() * deltas.length)];
      const cand = ans + delta;
      if (cand > 0 && cand <= 20) set.add(cand);
    }
    choices = shuffle([...set]);
  }
  return { a, b, c, d, op, ans, choices, item, equation, dots, level, kind, numeric, prompt, bump: !!opts.bump };
}
export const EDU_LINES = {
  en_yummy_apple: { text: 'Yummy! Apple!', voice: 'en-US-AnaNeural', rate: '-10%', pitch: '+6Hz' },
  en_yummy_banana: { text: 'Sweet! Banana!', voice: 'en-US-AnaNeural', rate: '-10%', pitch: '+6Hz' },
  en_yummy_orange: { text: 'Juicy! Orange!', voice: 'en-US-AnaNeural', rate: '-10%', pitch: '+6Hz' },
  en_yummy_grape: { text: 'Yummy! Grape!', voice: 'en-US-AnaNeural', rate: '-10%', pitch: '+6Hz' },
  en_yummy_pear: { text: 'Sweet! Pear!', voice: 'en-US-AnaNeural', rate: '-10%', pitch: '+6Hz' },
  en_yummy_peach: { text: 'Yummy! Peach!', voice: 'en-US-AnaNeural', rate: '-10%', pitch: '+6Hz' },
  en_word_rock: { text: 'Rock!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_wood: { text: 'Wood!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_snow: { text: 'Snow!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_water: { text: 'Water!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_red: { text: 'Red!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_roof_red: { text: 'Wow! A red roof!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_blue: { text: 'Blue!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_roof_blue: { text: 'Wow! A blue roof!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_yellow: { text: 'Yellow!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_roof_yellow: { text: 'Wow! A yellow roof!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_robot_ask: '小机器人帮手来啦！它只听得懂英语，选对单词它就帮我们搬走路障！',
  en_robot_ask_rock: '小机器人来帮忙啦！前面有石头，石头用英语怎么说？听一听，选一选！',
  en_robot_ask_wood: '小机器人来帮忙啦！前面有木头，木头用英语怎么说？听一听，选一选！',
  en_robot_ask_snow: '小机器人来帮忙啦！前面有雪堆，雪用英语怎么说？听一听，选一选！',
  en_robot_ask_water: '小机器人来帮忙啦！前面有水坑，水用英语怎么说？听一听，选一选！',
  en_robot_wrong: '小机器人听不懂这个词，再听一听选选看！',
  en_robot_rock_ok: '答对啦！Rock 就是石头，小机器人把石头搬走喽！',
  en_robot_wood_ok: '答对啦！Wood 就是木头，小机器人把木头搬走喽！',
  en_robot_snow_ok: '答对啦！Snow 就是雪堆，小机器人把雪堆清走喽！',
  en_robot_water_ok: '答对啦！Water 就是水坑，小机器人把水抽干喽！',
  adv_math_tell: '前面是能量补给站！算对小题目，送你超级磁铁和星星哦！',
  adv_math_ok: '算对啦！你真聪明！',
  adv_math_no: '差一点点，再看一眼算式，重新算一算哦！',
  adv_math_combo: '太棒啦！连对三题，你是小小算数家！下一题星星翻倍！',
  adv_en_listen_q: '听一听，选出正确的英语单词！',
  adv_unlock_ok: '哇！解锁新车啦！快开出去玩吧！',
  adv_unlock_need: '星星还差一点点，再去大冒险或赛跑攒星星吧！',
  // 路标英语单词：先听英文，再听中文解释
  en_word_sand: { text: 'Sand!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_hay: { text: 'Hay!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_ice: { text: 'Ice!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_red_light: { text: 'Red light!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_green_light: { text: 'Green light!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_stop: { text: 'Stop!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_go: { text: 'Go!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_highway: { text: 'Highway!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_exit: { text: 'Exit!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_tunnel: { text: 'Tunnel!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_pay: { text: 'Pay!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_police: { text: 'Police!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_doctor: { text: 'Doctor!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_driver: { text: 'Driver!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_sand_ok: '答对啦！Sand 就是沙子，看见沙堆要绕开哦！',
  en_word_hay_ok: '答对啦！Hay 就是干草堆，绕开它别撞上！',
  en_word_ice_ok: '答对啦！Ice 就是冰，冰上滑滑的要慢一点！',
  en_word_stop_ok: '答对啦！Stop 就是停下来！',
  en_word_go_ok: '答对啦！Go 就是出发！',
  en_word_doctor_ok: '答对啦！Doctor 就是医生！',
  en_word_driver_ok: '答对啦！Driver 就是司机！',
  en_gate_redlight_ok: '答对啦！Red light 就是红灯，红灯停一停，等一等！',
  en_gate_greenlight_ok: '答对啦！Green light 就是绿灯，绿灯亮，出发喽！',
  en_gate_highway_ok: '答对啦！Highway 就是高速公路，拿好卡出发！',
  en_gate_exit_ok: '答对啦！Exit 就是出口，卡要交回去哦！',
  en_gate_pay_ok: '答对啦！Pay 就是付钱，杆子抬起来啦！',
  en_gate_tunnel_ok: '答对啦！Tunnel 就是隧道，打开车灯慢慢开！',
  en_gate_police_ok: '答对啦！Police 就是警察，警察叔叔来帮忙啦！',
  adv_en_redlight_q: '红灯亮啦！红灯用英语怎么说？听一听，选一选！',
  adv_en_greenlight_q: '绿灯亮啦！绿灯用英语怎么说？听一听，选一选！',
  adv_en_highway_q: '要上高速公路啦！高速公路用英语怎么说？听一听，选一选！',
  adv_en_exit_q: '要下高速公路啦！出口用英语怎么说？听一听，选一选！',
  adv_en_pay_q: '杆子还没抬起来呢，付钱用英语怎么说？听一听，选一选！',
  adv_en_tunnel_q: '前面是黑黑的山洞隧道！隧道用英语怎么说？听一听，选一选！',
  adv_en_police_q: '前面撞车啦！警察用英语怎么说？听一听，选一选！',
  en_bump_tell: '碰到障碍啦！先停下来，学一个英语单词再出发！',
  adv_bump_math_tell: '碰到障碍啦！先算一道小题，答对了奖励一颗星！',
  // 新增路标词：红、绿、卡、车灯、小汽车、慢
  en_word_red: { text: 'Red!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_green: { text: 'Green!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_card: { text: 'Card!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_light: { text: 'Light!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_car: { text: 'Car!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_slow: { text: 'Slow!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_red_ok: '答对啦！Red 就是红色！',
  en_word_green_ok: '答对啦！Green 就是绿色！',
  en_word_card_ok: '答对啦！Card 就是卡片，高速卡要收好哦！',
  en_word_light_ok: '答对啦！Light 就是灯，开车要开灯！',
  en_word_car_ok: '答对啦！Car 就是小汽车！',
  en_word_slow_ok: '答对啦！Slow 就是慢，慢慢开最安全！',
  en_gate_stop_ok: '答对啦！Stop 就是停，停下来等一等！',
  en_gate_go_ok: '答对啦！Go 就是出发，可以走啦！',
  en_gate_red_ok: '答对啦！Red 就是红，红灯亮要停下来！',
  en_gate_green_ok: '答对啦！Green 就是绿，绿灯亮出发喽！',
  en_gate_card_ok: '答对啦！Card 就是卡，拿好高速卡出发！',
  en_gate_light_ok: '答对啦！Light 就是车灯，打开车灯再进隧道！',
  en_gate_slow_ok: '答对啦！Slow 就是慢，减速慢行最安全！',
  adv_en_stop_q: '停一停！停用英语怎么说？听一听，选一选！',
  adv_en_go_q: '要出发啦！出发用英语怎么说？听一听，选一选！',
  adv_en_red_q: '红灯的红色！红用英语怎么说？听一听，选一选！',
  adv_en_green_q: '绿灯的绿色！绿用英语怎么说？听一听，选一选！',
  adv_en_card_q: '拿好高速卡！卡用英语怎么说？听一听，选一选！',
  adv_en_light_q: '进隧道要开车灯！灯用英语怎么说？听一听，选一选！',
  adv_en_car_q: '小汽车开过来啦！小汽车用英语怎么说？听一听，选一选！',
  adv_en_slow_q: '开慢一点！慢用英语怎么说？听一听，选一选！',
  adv_en_doctor_q: '有人受伤啦！医生用英语怎么说？听一听，选一选！',
  adv_en_driver_q: '开车的是司机！司机用英语怎么说？听一听，选一选！',
  en_gate_police_tell: '先停下来，警察叔叔马上来！',
  // 急救送医岔路：Hospital / Red Cross 路标
  en_word_hospital: { text: 'Hospital!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_red_cross: { text: 'Red Cross!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_hospital_ok: '答对啦！Hospital 就是医院，跟着红十字走！',
  en_word_red_cross_ok: '答对啦！Red Cross 就是红十字，医院就在前面！',
  adv_fork_tell: '前面有居民脚受伤啦！跟着红十字路牌，把伤员送到医院！',
  adv_fork_q: '前面是岔路口，哪边能到医院？看路牌选一选！',
  adv_fork_ok: '选对啦！车车拐进这条路！',
  adv_fork_wrong: '这条路绕远啦，再看看红十字路牌！',
  adv_fork_done: '送到医院啦！医生马上来帮忙，谢谢你！',
  adv_fork_bonus: '按时送到，额外奖励 3 颗星！',
  // 英语题型轮换与救援中心世界观串联
  adv_en_zh2en_q: '看中文，选出正确的英语单词！',
  adv_en_word2pic_q: '读一读单词，找出对应的图片！',
  adv_amb_call: '喂，镇长吗？路上有居民脚受伤啦，快派救护车来！',
  adv_amb_coming: '救护车来啦！跟着 Hospital 路牌，把伤员送到医院！',
  adv_amb_veteran: '你已经在小镇里救过伤员啦，这次换你来给救护车带路！',
  adv_escort_go: '救护车跟上来啦！看路面和路牌，把车开进安全车道给它开路！',
  adv_escort_pass: '开路成功！救护车稳稳跟过来了！',
  adv_escort_hit: '哎呀，这条路不好走！快换到有医院路牌指引的安全车道！',
  adv_escort_arrive: '到医院啦！救护车开进院子，医生马上来帮忙，谢谢你一路护送！',
  adv_escort_hint: '看清楚：冰面、施工和泥坑都绕开，沿着 Hospital 路牌走！',
  resc_link_adv: '对了，大冒险路上也有一位脚受伤的居民哦！遇到时先叫救护车，再跟着 Hospital 路牌走！',
  // 数学扩展题型与材料单词
  en_word_flour: { text: 'Flour!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_milk: { text: 'Milk!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_bread: { text: 'Bread!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_flour_ok: '答对啦！Flour 就是面粉，做面包要用它！',
  en_word_milk_ok: '答对啦！Milk 就是牛奶，香香的！',
  en_word_bread_ok: '答对啦！Bread 就是面包，烤得香喷喷！',
  adv_math_kind_make10: '凑十小练习来啦！还差几个就凑满 10 个？',
  adv_math_kind_compare: '比一比左右两边，哪边大、哪边小？',
  adv_math_kind_word: '动动脑筋，读一读这道应用题！',
  adv_math_review: '先做一道熟悉的题，找找感觉！',
  adv_sign_ask: '前面有路牌！看清楚上面的字，再回答问题哦！',
  adv_sign_ok: '答对啦！看清路牌，就不会走错路！',
  adv_sign_wrong: '再看一眼路牌，慢慢读一读哦！',
  adv_color_ask: '彩虹门写着英语颜色，读一读，选出正确的颜色！',
  adv_color_ok: '答对啦！读对颜色单词，钻过彩虹门！',
  adv_color_wrong: '这个颜色单词再读一遍，看清开头字母哦！',
  // 镇长供货委托：镇民来电求助，跑腿弄货、装车核对、送回店铺
  ord_call_fruit: '叮铃铃！水果店的小熊打来电话啦：镇长，水果卖光啦，能帮我抓些水果送回来吗？',
  ord_call_bakery: '叮铃铃！面包店的小猪打来电话啦：镇长，要做面包啦，材料不够了，能帮我运些回来吗？',
  ord_accept: '好嘞！接下供货单！照着单子把货弄齐，再装车送回店里去吧！',
  ord_pack_tip: '把抓回来的散果，分装进贴着英文名字的箱子，装满就封箱搬上车！',
  ord_load_tip: '照着供货单，把对的货箱一件件搬上车，拿错了会弹回来哦！',
  ord_load_wrong: '这一样供货单上没要哦，再看一眼单子上的英文吧！',
  ord_loaded: '货都装好啦！车厢关上，快把货送到店里去吧！',
  ord_depot_tip: '货站到了！照着供货单把材料搬上车吧！',
  ord_thanks_fruit: '水果店收到啦！小熊把水果一筐筐摆满货架，亮起灯，开门营业啦！谢谢你，镇长！',
  ord_thanks_bakery: '面包店收到啦！小猪把面粉和牛奶搬进厨房，烤箱咕嘟咕嘟烤起面包，香喷喷开门啦！谢谢你，镇长！',
  ord_hint_deliver: '货装好啦！点一点店门口亮起来的地方，把车开过去卸货吧！',
  en_word_apple: { text: 'Apple!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_banana: { text: 'Banana!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_orange: { text: 'Orange!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_grape: { text: 'Grape!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_pear: { text: 'Pear!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_peach: { text: 'Peach!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_sugar: { text: 'Sugar!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_egg: { text: 'Egg!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
};
