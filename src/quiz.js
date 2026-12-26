// 红绿灯、收费站、隧道、车祸的小考题：停下来想一想，应该怎么做？
// 每一种关卡都有好几套题（QUIZ_SETS），每次随机换一套，不连着重复；有的题目顺便学一个英语单词。
// 每组：steps 是按顺序要答的题。每题：pic 图标/灯；ask 问题；line 问题语音；choices 第一个是对的（显示时会打乱），
// 第三个元素是答错时说的台词；ok 答对后的气泡；okLine 答对后的语音；wait 答对后等几秒；
// light / card / headlamp / tow / open 是答对后的效果；word 是顺便学会的英语单词，wordLine 是这个单词的英语发音。

export const QUIZ_SETS = {
  trafficLight: [
    {
      id: 'light_basic',
      steps: [
        {
          pic: 'red', ask: '红灯亮了，怎么办？', line: 'adv_red_q',
          choices: [['✋', '停下来等'], ['💨', '快快冲过去', 'adv_red_no'], ['📢', '按喇叭催一催', 'adv_horn_no']],
          ok: '对啦！红灯停，我们等一等。', okLine: 'adv_red_ok', wait: 3.4, light: 'green',
        },
        {
          pic: 'green', ask: '绿灯亮了，怎么办？', line: 'adv_green_q',
          choices: [['🚗', '看一看，出发'], ['😴', '停着睡觉', 'adv_green_no'], ['⬅️', '倒着开回去', 'adv_back_no']],
          ok: '对啦！绿灯亮，出发喽！', okLine: 'adv_green_ok', wait: 0.6, open: true,
        },
      ],
    },
    {
      id: 'light_color',
      steps: [
        {
          pic: 'red', ask: '红灯的“红”，用英语怎么说？', line: 'adv_red_word_q',
          choices: [['🔴', 'Red'], ['🟡', 'Yellow', 'adv_word_yellow'], ['🔵', 'Blue', 'adv_word_blue']],
          ok: 'Red！红灯 Red，停下来等一等。', okLine: 'adv_red_word_ok', word: 'Red', wordLine: 'en_red', wait: 2.4, light: 'green',
        },
        {
          pic: 'green', ask: '绿灯的“绿”，用英语怎么说？', line: 'adv_green_word_q',
          choices: [['🟢', 'Green'], ['⚫', 'Black', 'adv_word_black'], ['🟠', 'Orange', 'adv_word_orange']],
          ok: 'Green！绿灯 Green，可以出发啦！', okLine: 'adv_green_word_ok', word: 'Green', wordLine: 'en_green', wait: 1.6, open: true,
        },
      ],
    },
    {
      id: 'light_act',
      steps: [
        {
          pic: 'red', ask: '红灯亮了，“停”用英语怎么说？', line: 'adv_stop_word_q',
          choices: [['🛑', 'Stop'], ['🏃', 'Run', 'adv_word_run'], ['🍽️', 'Eat', 'adv_word_eat']],
          ok: 'Stop！看到红灯要停下来等一等。', okLine: 'adv_stop_word_ok', word: 'Stop', wordLine: 'en_word_stop', wait: 2.4, light: 'green',
        },
        {
          pic: 'green', ask: '绿灯亮了，“走”用英语怎么说？', line: 'adv_go_word_q',
          choices: [['🚦', 'Go'], ['🛑', 'Stop', 'adv_word_stop'], ['🛌', 'Sleep', 'adv_word_sleep']],
          ok: 'Go！绿灯亮，Go，出发喽！', okLine: 'adv_go_word_ok', word: 'Go', wordLine: 'en_word_go', wait: 1.6, open: true,
        },
      ],
    },
    {
      id: 'light_kid',
      steps: [
        {
          pic: 'red', ask: '红灯亮着，还有小朋友在过马路，怎么办？', line: 'adv_red_kid_q',
          choices: [['✋', '停下来耐心等'], ['💨', '按喇叭冲过去', 'adv_red_kid_no'], ['📢', '大声喊他快走', 'adv_horn_no']],
          ok: '对啦！红灯要停，等小朋友安全走过去。', okLine: 'adv_red_kid_ok', wait: 2.8, light: 'green',
        },
        {
          pic: 'green', ask: '绿灯亮了，前面还有小朋友慢慢走，怎么办？', line: 'adv_green_kid_q',
          choices: [['👀', '等一等，让他先走'], ['💨', '快点冲过去', 'adv_green_kid_no'], ['📢', '按喇叭催他', 'adv_horn_no']],
          ok: '对啦！绿灯也要看一看，让行人先走。', okLine: 'adv_green_kid_ok', wait: 1.2, open: true,
        },
      ],
    },
  ],
  tollIn: [
    {
      id: 'tollin_card',
      steps: [
        {
          pic: '🎫', ask: '要上高速啦，先做什么？', line: 'adv_tollin_q',
          choices: [['🎫', '停车拿卡'], ['💨', '撞开杆子冲过去', 'adv_toll_no'], ['⬅️', '倒着开回去', 'adv_back_no']],
          ok: '拿到高速卡啦！要收好哦。', okLine: 'adv_tollin_ok', wait: 1.8, card: true, open: true,
        },
      ],
    },
    {
      id: 'tollin_word',
      steps: [
        {
          pic: '🎫', ask: '高速卡上的“卡”，用英语怎么说？', line: 'adv_card_word_q',
          choices: [['🎫', 'Card'], ['🐱', 'Cat', 'adv_word_cat'], ['🎂', 'Cake', 'adv_word_cake']],
          ok: 'Card！就是卡，拿好卡上高速喽！', okLine: 'adv_card_word_ok', word: 'Card', wordLine: 'en_word_card', wait: 1.8, card: true, open: true,
        },
      ],
    },
    {
      id: 'tollin_slow',
      steps: [
        {
          pic: '🚗', ask: '马上就要到收费站啦，车速要怎么样？', line: 'adv_toll_slow_q',
          choices: [['🐢', '慢慢减速'], ['🐆', '再快一点', 'adv_toll_slow_no'], ['🚀', '飞起来冲过去', 'adv_toll_fly_no']],
          ok: '对啦！看到收费站，提前减速最安全。', okLine: 'adv_toll_slow_ok', wait: 1.8, card: true, open: true,
        },
      ],
    },
    {
      id: 'tollin_queue',
      steps: [
        {
          pic: '🚙', ask: '收费站前面有车在排队，怎么办？', line: 'adv_toll_queue_q',
          choices: [['🧍', '排在后面等一等'], ['📢', '按喇叭催一催', 'adv_horn_no'], ['🚙', '从旁边挤过去', 'adv_toll_push_no']],
          ok: '对啦！排队等一等，很快就轮到你。', okLine: 'adv_toll_queue_ok', wait: 1.8, card: true, open: true,
        },
      ],
    },
  ],
  tollOut: [
    {
      id: 'tollout_basic',
      steps: [
        {
          pic: '🎫', ask: '要下高速啦，卡怎么办？', line: 'adv_tollout_q',
          choices: [['🎫', '把卡交回去'], ['🙈', '把卡藏起来', 'adv_card_no'], ['💨', '撞开杆子冲过去', 'adv_toll_no']],
          ok: '好啦，卡交给收费站啦！', okLine: 'adv_card_ok', wait: 2.0, card: false,
        },
        {
          pic: '💰', ask: '还要做什么，杆子才会抬起来？', line: 'adv_pay_q',
          choices: [['💰', '交过路费'], ['📢', '按喇叭催一催', 'adv_horn_no'], ['🏃', '不给钱就跑', 'adv_pay_no']],
          ok: '付好钱啦，杆子抬起来喽！', okLine: 'adv_pay_ok', wait: 1.8, open: true,
        },
      ],
    },
    {
      id: 'tollout_word',
      steps: [
        {
          pic: '🎫', ask: '要下高速啦，“卡”用英语怎么说？', line: 'adv_card_word_out_q',
          choices: [['🎫', 'Card'], ['🐱', 'Cat', 'adv_word_cat'], ['🎂', 'Cake', 'adv_word_cake']],
          ok: 'Card！把卡交回给收费员吧！', okLine: 'adv_card_word_out_ok', word: 'Card', wordLine: 'en_word_card', wait: 2.2, card: false,
        },
        {
          pic: '🚧', ask: '杆子还没抬起来，现在能走吗？', line: 'adv_toll_bar_q',
          choices: [['⏳', '等一等，杆子抬起再走'], ['💨', '直接冲过去', 'adv_toll_no'], ['📢', '按喇叭催一催', 'adv_horn_no']],
          ok: '对啦！等杆子抬起来，再慢慢开出去。', okLine: 'adv_toll_bar_ok', wait: 1.8, open: true,
        },
      ],
    },
    {
      id: 'tollout_slow',
      steps: [
        {
          pic: '🚗', ask: '快到高速出口啦，应该怎么做？', line: 'adv_tollout_slow_q',
          choices: [['🐢', '提前减速，看清指示牌'], ['🐆', '加速冲过去', 'adv_toll_slow_no'], ['😴', '停在路中间', 'adv_stop_mid_no']],
          ok: '对啦！提前减速，看清出口再下高速。', okLine: 'adv_tollout_slow_ok', wait: 2.2, card: false,
        },
        {
          pic: '💰', ask: '要交过路费啦，钱要交给谁？', line: 'adv_pay_who_q',
          choices: [['🧑‍💼', '收费站的收费员'], ['🐺', '大灰狼', 'adv_pay_wolf'], ['🙈', '自己藏起来', 'adv_pay_no']],
          ok: '对啦！把钱交给收费员，杆子就抬起来啦！', okLine: 'adv_pay_who_ok', wait: 1.8, open: true,
        },
      ],
    },
  ],
  tunnel: [
    {
      id: 'tunnel_basic',
      steps: [
        {
          pic: '💡', ask: '要进黑黑的隧道啦，要做什么？', line: 'adv_tunnel_q',
          choices: [['💡', '减速、开车灯'], ['💨', '关灯加速冲进去', 'adv_tunnel_fast'], ['😴', '停在隧道里睡觉', 'adv_tunnel_stop']],
          ok: '对啦！打开车灯慢慢开，安全进隧道！', okLine: 'adv_tunnel_ok', wait: 1.6, headlamp: true, open: true,
        },
      ],
    },
    {
      id: 'tunnel_word',
      steps: [
        {
          pic: '⛰️', ask: '“隧道”用英语怎么说？', line: 'adv_tunnel_word_q',
          choices: [['⛰️', 'Tunnel'], ['🚂', 'Train', 'adv_word_train'], ['🐯', 'Tiger', 'adv_word_tiger']],
          ok: 'Tunnel！就是隧道，开灯慢慢进去吧！', okLine: 'adv_tunnel_word_ok', word: 'Tunnel', wordLine: 'en_word_tunnel', wait: 1.8, headlamp: true, open: true,
        },
      ],
    },
    {
      id: 'tunnel_light',
      steps: [
        {
          pic: '💡', ask: '“车灯”的“灯”，用英语怎么说？', line: 'adv_light_word_q',
          choices: [['💡', 'Light'], ['🍋', 'Lemon', 'adv_word_lemon'], ['🍃', 'Leaf', 'adv_word_leaf']],
          ok: 'Light！打开车灯 Light，慢慢进隧道！', okLine: 'adv_light_word_ok', word: 'Light', wordLine: 'en_word_light', wait: 1.8, headlamp: true, open: true,
        },
      ],
    },
    {
      id: 'tunnel_stop',
      steps: [
        {
          pic: '🕳️', ask: '进了隧道，可以停在路边睡觉吗？', line: 'adv_tunnel_stop_q',
          choices: [['🚗', '不可以，要一直慢慢开'], ['😴', '可以，停着睡一觉', 'adv_tunnel_stop'], ['🎮', '可以，停下来玩游戏', 'adv_tunnel_game_no']],
          ok: '对啦！隧道里不能停车，要一直慢慢开出去。', okLine: 'adv_tunnel_nostop_ok', wait: 1.6, headlamp: true, open: true,
        },
      ],
    },
    {
      id: 'tunnel_dark',
      steps: [
        {
          pic: '🌑', ask: '隧道里黑黑的，为什么一定要开车灯？', line: 'adv_tunnel_dark_q',
          choices: [['💡', '能看清前面的路'], ['🎨', '为了好看', 'adv_tunnel_pretty_no'], ['📢', '为了按喇叭', 'adv_horn_no']],
          ok: '对啦！开车灯才看得清路，大家都安全。', okLine: 'adv_tunnel_dark_ok', wait: 1.6, headlamp: true, open: true,
        },
      ],
    },
  ],
  accident: [
    {
      id: 'acc_basic',
      steps: [
        {
          pic: '🚓', ask: '前面发生车祸堵车啦，怎么办？', line: 'adv_acc_q',
          choices: [['📞', '打电话给警察叔叔'], ['💨', '从旁边硬挤过去', 'adv_acc_push'], ['📢', '一直按喇叭催', 'adv_horn_no']],
          ok: '警察叔叔收到啦！清障车来把坏车运走喽！', okLine: 'adv_acc_ok', wait: 6.6, tow: true, open: true,
        },
      ],
    },
    {
      id: 'acc_word',
      steps: [
        {
          pic: '🚓', ask: '“警察”用英语怎么说？', line: 'adv_police_word_q',
          choices: [['🚓', 'Police'], ['🍎', 'Apple', 'adv_word_apple'], ['🐼', 'Panda', 'adv_word_panda']],
          ok: 'Police！遇到麻烦就找警察叔叔。', okLine: 'adv_police_word_ok', word: 'Police', wordLine: 'en_word_police', wait: 6.6, tow: true, open: true,
        },
      ],
    },
    {
      id: 'acc_wait',
      steps: [
        {
          pic: '🚓', ask: '警察叔叔正在处理车祸，我们应该怎么做？', line: 'adv_acc_wait_q',
          choices: [['🤫', '安静等一等，听警察指挥'], ['📢', '一直按喇叭催', 'adv_horn_no'], ['📸', '跑过去看热闹', 'adv_acc_crowd_no']],
          ok: '对啦！不乱跑、不吵闹，听警察叔叔指挥。', okLine: 'adv_acc_wait_ok', wait: 6.6, tow: true, open: true,
        },
      ],
    },
  ],
};

// 同一种关卡不连着出同一套题
export function pickQuizSet(kind, lastId) {
  const sets = QUIZ_SETS[kind] || QUIZ_SETS.trafficLight;
  const fresh = sets.filter((s) => s.id !== lastId);
  const pool = fresh.length ? fresh : sets;
  return pool[Math.floor(Math.random() * pool.length)];
}

export const QUIZ_TELL = {
  trafficLight: ['前面有红绿灯，慢慢开！', 'adv_light_tell'],
  tollIn: ['前面是高速公路入口，慢慢停下来！', 'adv_tollin_tell'],
  tollOut: ['前面是高速公路出口，慢慢停下来！', 'adv_tollout_tell'],
  tunnel: ['前面是山洞隧道，慢慢停下来准备！', 'adv_tunnel_tell'],
  accident: ['哎呀，前面发生车祸堵车啦，停下来！', 'adv_acc_tell'],
};
export const QUIZ_NO = {
  adv_red_no: '红灯不能冲，会撞到别的车和走路的人！',
  adv_horn_no: '按喇叭也没有用，要有耐心哦！',
  adv_green_no: '绿灯亮了可以走，后面的车在等我们呢！',
  adv_back_no: '马路上不能倒着开，很危险！',
  adv_toll_no: '杆子还没抬起来，不能硬冲！',
  adv_card_no: '卡是收费站的，用完要交回去！',
  adv_pay_no: '走高速公路要付钱，不能跑掉哦！',
  adv_tunnel_fast: '隧道里黑黑的，不开灯、开太快会看不清路！',
  adv_tunnel_stop: '隧道里不能停车睡觉，后面的车会撞上来的！',
  adv_acc_push: '前面堵住了，硬挤过去很危险，要等警察叔叔来帮忙！',
  // —— 新换花样的题配套的错题解释 ——
  adv_red_kid_no: '红灯不能冲，按喇叭还会吓到小朋友！',
  adv_green_kid_no: '绿灯也要看路，撞到小朋友就糟糕啦！',
  adv_toll_push_no: '排队的时候不能挤，挤来挤去很危险！',
  adv_toll_slow_no: '收费站前要减速，开太快会撞到杆子！',
  adv_toll_fly_no: '车子不会飞，收费站前要慢慢停下来！',
  adv_stop_mid_no: '高速上不能随便停车，后面有车会撞上来的！',
  adv_pay_wolf: '大灰狼不收过路费，钱要交给收费员哦！',
  adv_tunnel_game_no: '隧道里停车玩游戏很危险，后面的车会撞上来！',
  adv_tunnel_pretty_no: '开灯不是为了好看，是为了看清前面的路哦！',
  adv_acc_crowd_no: '跑去看热闹很危险，会被车子碰到的！',
  adv_word_yellow: 'Yellow 是黄色，红灯的“红”是 Red 哦！',
  adv_word_blue: 'Blue 是蓝色，红灯的“红”是 Red 哦！',
  adv_word_black: 'Black 是黑色，绿灯的“绿”是 Green 哦！',
  adv_word_orange: 'Orange 是橙色，绿灯的“绿”是 Green 哦！',
  adv_word_run: 'Run 是跑，看到红灯要说 Stop 哦！',
  adv_word_eat: 'Eat 是吃，看到红灯要说 Stop 哦！',
  adv_word_stop: 'Stop 是停，绿灯亮了要说 Go 哦！',
  adv_word_sleep: 'Sleep 是睡觉，绿灯亮了要说 Go 哦！',
  adv_word_cat: 'Cat 是小猫，卡是 Card 哦！',
  adv_word_cake: 'Cake 是蛋糕，卡是 Card 哦！',
  adv_word_train: 'Train 是火车，隧道是 Tunnel 哦！',
  adv_word_tiger: 'Tiger 是老虎，隧道是 Tunnel 哦！',
  adv_word_lemon: 'Lemon 是柠檬，灯是 Light 哦！',
  adv_word_leaf: 'Leaf 是树叶，灯是 Light 哦！',
  adv_word_apple: 'Apple 是苹果，警察是 Police 哦！',
  adv_word_panda: 'Panda 是熊猫，警察是 Police 哦！',
};
export const QUIZ_LINES = {
  ...QUIZ_NO,
  adv_light_tell: '前面有红绿灯，慢慢开！',
  adv_tollin_tell: '前面是高速公路入口，慢慢停下来！',
  adv_tollout_tell: '前面是高速公路出口，慢慢停下来！',
  adv_red_q: '红灯亮了，怎么办？是停下来等，快快冲过去，还是按喇叭催一催？',
  adv_red_ok: '对啦！红灯停，我们等一等。',
  adv_green_q: '绿灯亮了，怎么办？是看一看再出发，停着睡觉，还是倒着开回去？',
  adv_green_ok: '对啦！绿灯亮，出发喽！',
  adv_tollin_q: '要上高速啦，先做什么？是停车拿卡，撞开杆子，还是倒着开回去？',
  adv_tollin_ok: '拿到高速卡啦！要收好哦。',
  adv_tollout_q: '要下高速啦，卡怎么办？是交回去，藏起来，还是不管它冲过去？',
  adv_card_ok: '好啦，卡交给收费站啦！',
  adv_pay_q: '还要做什么，杆子才会抬起来？是交过路费，按喇叭，还是不给钱就跑？',
  adv_pay_ok: '付好钱啦，杆子抬起来喽！一路平安！',
  adv_crash: '哎呀，碰到前面的车啦！要离远一点哦。',
  adv_scrape: '哎呀，旁边有车！换车道要先看一看。',
  adv_tunnel_tell: '前面是山洞隧道，慢慢停下来准备！',
  adv_tunnel_q: '要进黑黑的隧道啦，要做什么？是减速开车灯，关灯加速冲进去，还是停在隧道里睡觉？',
  adv_tunnel_ok: '对啦！打开车灯慢慢开，安全进隧道！',
  adv_acc_tell: '哎呀，前面发生车祸堵车啦，停下来！',
  adv_acc_q: '前面发生车祸堵车啦，怎么办？是打电话给警察叔叔，从旁边硬挤过去，还是按喇叭催？',
  adv_acc_ok: '警察叔叔收到啦！清障车来把坏车运走喽！',
  // —— 红绿灯：颜色、Stop / Go、礼让小朋友 ——
  adv_red_word_q: '红灯的“红”，用英语怎么说？是 Red，Yellow，还是 Blue？',
  adv_red_word_ok: 'Red！红灯 Red，停下来等一等。',
  adv_green_word_q: '绿灯的“绿”，用英语怎么说？是 Green，Black，还是 Orange？',
  adv_green_word_ok: 'Green！绿灯 Green，可以出发啦！',
  adv_stop_word_q: '红灯亮了，“停”用英语怎么说？是 Stop，Run，还是 Eat？',
  adv_stop_word_ok: 'Stop！看到红灯要停下来等一等。',
  adv_go_word_q: '绿灯亮了，“走”用英语怎么说？是 Go，Stop，还是 Sleep？',
  adv_go_word_ok: 'Go！绿灯亮，Go，出发喽！',
  adv_red_kid_q: '红灯亮着，还有小朋友在过马路，怎么办？是停下来耐心等，按喇叭冲过去，还是大声喊他快走？',
  adv_red_kid_ok: '对啦！红灯要停，等小朋友安全走过去。',
  adv_green_kid_q: '绿灯亮了，前面还有小朋友慢慢走，怎么办？是等一等让他先走，快点冲过去，还是按喇叭催他？',
  adv_green_kid_ok: '对啦！绿灯也要看一看，让行人先走。',
  // —— 高速入口 ——
  adv_card_word_q: '高速卡上的“卡”，用英语怎么说？是 Card，Cat，还是 Cake？',
  adv_card_word_ok: 'Card！就是卡，拿好卡上高速喽！',
  adv_toll_slow_q: '马上就要到收费站啦，车速要怎么样？是慢慢减速，再快一点，还是飞起来冲过去？',
  adv_toll_slow_ok: '对啦！看到收费站，提前减速最安全。',
  adv_toll_queue_q: '收费站前面有车在排队，怎么办？是排在后面等一等，按喇叭催一催，还是从旁边挤过去？',
  adv_toll_queue_ok: '对啦！排队等一等，很快就轮到你。',
  // —— 高速出口 ——
  adv_card_word_out_q: '要下高速啦，“卡”用英语怎么说？是 Card，Cat，还是 Cake？',
  adv_card_word_out_ok: 'Card！把卡交回给收费员吧！',
  adv_toll_bar_q: '杆子还没抬起来，现在能走吗？是等一等杆子抬起再走，直接冲过去，还是按喇叭催一催？',
  adv_toll_bar_ok: '对啦！等杆子抬起来，再慢慢开出去。',
  adv_tollout_slow_q: '快到高速出口啦，应该怎么做？是提前减速看清指示牌，加速冲过去，还是停在路中间？',
  adv_tollout_slow_ok: '对啦！提前减速，看清出口再下高速。',
  adv_pay_who_q: '要交过路费啦，钱要交给谁？是收费站的收费员，大灰狼，还是自己藏起来？',
  adv_pay_who_ok: '对啦！把钱交给收费员，杆子就抬起来啦！',
  // —— 隧道 ——
  adv_tunnel_word_q: '“隧道”用英语怎么说？是 Tunnel，Train，还是 Tiger？',
  adv_tunnel_word_ok: 'Tunnel！就是隧道，开灯慢慢进去吧！',
  adv_light_word_q: '“车灯”的“灯”，用英语怎么说？是 Light，Lemon，还是 Leaf？',
  adv_light_word_ok: 'Light！打开车灯 Light，慢慢进隧道！',
  adv_tunnel_stop_q: '进了隧道，可以停在路边睡觉吗？是不可以要一直慢慢开，可以停着睡一觉，还是可以停下来玩游戏？',
  adv_tunnel_nostop_ok: '对啦！隧道里不能停车，要一直慢慢开出去。',
  adv_tunnel_dark_q: '隧道里黑黑的，为什么一定要开车灯？是能看清前面的路，为了好看，还是为了按喇叭？',
  adv_tunnel_dark_ok: '对啦！开车灯才看得清路，大家都安全。',
  // —— 车祸 ——
  adv_police_word_q: '“警察”用英语怎么说？是 Police，Apple，还是 Panda？',
  adv_police_word_ok: 'Police！遇到麻烦就找警察叔叔。',
  adv_acc_wait_q: '警察叔叔正在处理车祸，我们应该怎么做？是安静等一等听警察指挥，一直按喇叭催，还是跑过去看热闹？',
  adv_acc_wait_ok: '对啦！不乱跑、不吵闹，听警察叔叔指挥。',
};
