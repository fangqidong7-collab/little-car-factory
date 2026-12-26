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
  rock: { id: 'rock', word: 'Rock', zh: '石头', icon: '🪨', soundLine: 'en_word_rock', okLine: 'en_robot_rock_ok' },
  wood: { id: 'wood', word: 'Wood', zh: '木头', icon: '🪵', soundLine: 'en_word_wood', okLine: 'en_robot_wood_ok' },
  snow: { id: 'snow', word: 'Snow', zh: '雪堆', icon: '❄️', soundLine: 'en_word_snow', okLine: 'en_robot_snow_ok' },
  water: { id: 'water', word: 'Water', zh: '水坑', icon: '💧', soundLine: 'en_word_water', okLine: 'en_robot_water_ok' },
};

// 公平打乱（Fisher–Yates）：sort(random) 有偏差，正确答案会老排在前面
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

export function pickRobotQuiz(targetId) {
  const target = ROBOT_WORDS[targetId] || ROBOT_WORDS.rock;
  const others = shuffle(Object.values(ROBOT_WORDS).filter((w) => w.id !== target.id)).slice(0, 2);
  const choices = shuffle([target, ...others]);
  return {
    target,
    askLine: `en_robot_ask_${target.id}`,
    choices,
    ask: `小机器人只听得懂英语！前面是${target.zh}，点哪个词叫它搬走？`,
  };
}

// 20 以内可视化加减法：level 1 = 10以内加法，level 2 = 10以内加减，level 3 = 20以内加减
const MATH_ITEMS = [
  { icon: '🍎', name: '苹果' },
  { icon: '⭐', name: '星星' },
  { icon: '🪨', name: '小石头' },
];

export function makeMathQuiz(level = 1) {
  const item = MATH_ITEMS[Math.floor(Math.random() * MATH_ITEMS.length)];
  const useSub = level >= 2 && Math.random() < 0.45;
  let a, b, ans, op;
  if (!useSub) {
    op = '+';
    if (level === 1) {
      a = 2 + Math.floor(Math.random() * 5); // 2..6
      b = 1 + Math.floor(Math.random() * Math.min(4, 10 - a)); // 1..4, a+b<=10
    } else if (level === 2) {
      a = 3 + Math.floor(Math.random() * 6); // 3..8
      b = 2 + Math.floor(Math.random() * Math.min(6, 14 - a));
    } else {
      a = 5 + Math.floor(Math.random() * 9); // 5..13
      b = 3 + Math.floor(Math.random() * Math.min(7, 20 - a)); // a+b<=20
    }
    ans = a + b;
  } else {
    op = '-';
    if (level === 2) {
      a = 5 + Math.floor(Math.random() * 6); // 5..10
      b = 1 + Math.floor(Math.random() * (a - 2));
    } else {
      a = 10 + Math.floor(Math.random() * 10); // 10..19
      b = 2 + Math.floor(Math.random() * Math.min(8, a - 3));
    }
    ans = a - b;
  }
  const set = new Set([ans]);
  while (set.size < 3) {
    const delta = [1, -1, 2, -2, 3][Math.floor(Math.random() * 5)];
    const cand = ans + delta;
    if (cand > 0 && cand <= 20) set.add(cand);
  }
  const choices = shuffle([...set]);
  const prompt = op === '+'
    ? `补给站装货啦！${a} 个${item.name}，再加 ${b} 个，一共几个？`
    : `补给站卸货啦！${a} 个${item.name}，拿走 ${b} 个，还剩几个？`;
  return { a, b, op, ans, choices, item, prompt };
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
  en_green: { text: 'Green!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_stop: { text: 'Stop!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_go: { text: 'Go!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_card: { text: 'Card!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_tunnel: { text: 'Tunnel!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_light: { text: 'Light!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
  en_word_police: { text: 'Police!', voice: 'en-US-AnaNeural', rate: '-14%', pitch: '+4Hz' },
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
  adv_math_ok: '算对啦！你真聪明！送你超级磁铁和五颗星星！',
  adv_math_no: '差一点点，指着小图标再数一数哦！',
  adv_unlock_ok: '哇！解锁新车啦！快开出去玩吧！',
  adv_unlock_need: '星星还差一点点，再去大冒险或赛跑攒星星吧！',
};
