// 红绿灯、收费站、隧道、车祸的小考题：英语启蒙小课堂
// 每种关卡都有好几套题（GATE_SETS），每次随机换一套，同一局里不连着重复，让孩子多学几个单词。
// 每组：id 套题编号；steps 按顺序要答的题。
// 每题：target 要选的英语单词；pool 干扰词；ask 屏幕上的问题；askLine 问题语音（念完再逐个念单词）；
// okText 答对气泡；okLine 答对语音；wait 答对后等多久；light / card / headlamp / tow / open 和以前一样
export const GATE_SETS = {
  trafficLight: [
    {
      id: 'tl_redgreen',
      steps: [
        {
          target: 'redlight', pool: ['greenlight', 'stop', 'go'],
          ask: '红灯亮了！“红灯”用英语怎么说？', askLine: 'adv_en_redlight_q',
          okText: 'Red light! 红灯停一停，等一等！', okLine: 'en_gate_redlight_ok',
          wait: 3.2, light: 'green',
        },
        {
          target: 'greenlight', pool: ['redlight', 'stop', 'go'],
          ask: '绿灯亮了！“绿灯”用英语怎么说？', askLine: 'adv_en_greenlight_q',
          okText: 'Green light! 绿灯亮，出发喽！', okLine: 'en_gate_greenlight_ok',
          wait: 0.8, open: true,
        },
      ],
    },
    {
      id: 'tl_stopgo',
      steps: [
        {
          target: 'stop', pool: ['go', 'red', 'green'],
          ask: '红灯亮了！“停”用英语怎么说？', askLine: 'adv_en_stop_q',
          okText: 'Stop! 停下来等一等！', okLine: 'en_gate_stop_ok',
          wait: 2.6, light: 'green',
        },
        {
          target: 'go', pool: ['stop', 'red', 'green'],
          ask: '绿灯亮了！“出发”用英语怎么说？', askLine: 'adv_en_go_q',
          okText: 'Go! 绿灯亮，出发喽！', okLine: 'en_gate_go_ok',
          wait: 0.8, open: true,
        },
      ],
    },
    {
      id: 'tl_colors',
      steps: [
        {
          target: 'red', pool: ['green', 'stop', 'go'],
          ask: '红灯的“红”用英语怎么说？', askLine: 'adv_en_red_q',
          okText: 'Red! 红灯停一停！', okLine: 'en_gate_red_ok',
          wait: 2.6, light: 'green',
        },
        {
          target: 'green', pool: ['red', 'stop', 'go'],
          ask: '绿灯的“绿”用英语怎么说？', askLine: 'adv_en_green_q',
          okText: 'Green! 绿灯亮，出发喽！', okLine: 'en_gate_green_ok',
          wait: 0.8, open: true,
        },
      ],
    },
    {
      id: 'tl_redgo',
      steps: [
        {
          target: 'redlight', pool: ['greenlight', 'stop', 'go'],
          ask: '红灯亮了！“红灯”用英语怎么说？', askLine: 'adv_en_redlight_q',
          okText: 'Red light! 红灯停一停，等一等！', okLine: 'en_gate_redlight_ok',
          wait: 2.4, light: 'green',
        },
        {
          target: 'go', pool: ['stop', 'red', 'green'],
          ask: '绿灯亮了！“出发”用英语怎么说？', askLine: 'adv_en_go_q',
          okText: 'Go! 绿灯亮，出发喽！', okLine: 'en_gate_go_ok',
          wait: 0.8, open: true,
        },
      ],
    },
  ],
  tollIn: [
    {
      id: 'ti_highway',
      steps: [
        {
          target: 'highway', pool: ['tunnel', 'exit', 'stop'],
          ask: '要上高速啦！“高速公路”用英语怎么说？', askLine: 'adv_en_highway_q',
          okText: 'Highway! 拿到高速卡啦，出发！', okLine: 'en_gate_highway_ok',
          wait: 1.8, card: true, open: true,
        },
      ],
    },
    {
      id: 'ti_card',
      steps: [
        {
          target: 'card', pool: ['highway', 'stop', 'car'],
          ask: '拿好高速卡！“卡”用英语怎么说？', askLine: 'adv_en_card_q',
          okText: 'Card! 拿好高速卡，出发！', okLine: 'en_gate_card_ok',
          wait: 1.8, card: true, open: true,
        },
      ],
    },
    {
      id: 'ti_car',
      steps: [
        {
          target: 'car', pool: ['highway', 'card', 'slow'],
          ask: '上高速啦！“小汽车”用英语怎么说？', askLine: 'adv_en_car_q',
          okText: 'Car! 小汽车出发上高速喽！', okLine: 'en_word_car_ok',
          wait: 1.8, card: true, open: true,
        },
      ],
    },
    {
      id: 'ti_slow',
      steps: [
        {
          target: 'slow', pool: ['highway', 'stop', 'go'],
          ask: '快上高速啦！“慢”用英语怎么说？', askLine: 'adv_en_slow_q',
          okText: 'Slow! 慢慢开，拿卡不着急！', okLine: 'en_gate_slow_ok',
          wait: 1.8, card: true, open: true,
        },
      ],
    },
  ],
  tollOut: [
    {
      id: 'to_exitpay',
      steps: [
        {
          target: 'exit', pool: ['highway', 'tunnel', 'stop'],
          ask: '要下高速啦！“出口”用英语怎么说？', askLine: 'adv_en_exit_q',
          okText: 'Exit! 到出口啦，把卡交回去。', okLine: 'en_gate_exit_ok',
          wait: 1.8, card: false,
        },
        {
          target: 'pay', pool: ['stop', 'go', 'exit'],
          ask: '杆子要抬起来，还要做什么？“付钱”用英语怎么说？', askLine: 'adv_en_pay_q',
          okText: 'Pay! 付好钱，杆子抬起来喽！', okLine: 'en_gate_pay_ok',
          wait: 1.8, open: true,
        },
      ],
    },
    {
      id: 'to_cardpay',
      steps: [
        {
          target: 'card', pool: ['exit', 'highway', 'stop'],
          ask: '要下高速啦！“卡”用英语怎么说？', askLine: 'adv_en_card_q',
          okText: 'Card! 把高速卡准备好。', okLine: 'en_word_card_ok',
          wait: 1.6, card: false,
        },
        {
          target: 'pay', pool: ['stop', 'go', 'exit'],
          ask: '杆子要抬起来，还要做什么？“付钱”用英语怎么说？', askLine: 'adv_en_pay_q',
          okText: 'Pay! 付好钱，杆子抬起来喽！', okLine: 'en_gate_pay_ok',
          wait: 1.8, open: true,
        },
      ],
    },
    {
      id: 'to_slowpay',
      steps: [
        {
          target: 'slow', pool: ['exit', 'stop', 'go'],
          ask: '要下高速啦！“慢”用英语怎么说？', askLine: 'adv_en_slow_q',
          okText: 'Slow! 提前减速，慢慢开。', okLine: 'en_gate_slow_ok',
          wait: 1.6, card: false,
        },
        {
          target: 'pay', pool: ['stop', 'go', 'exit'],
          ask: '杆子要抬起来，还要做什么？“付钱”用英语怎么说？', askLine: 'adv_en_pay_q',
          okText: 'Pay! 付好钱，杆子抬起来喽！', okLine: 'en_gate_pay_ok',
          wait: 1.8, open: true,
        },
      ],
    },
  ],
  tunnel: [
    {
      id: 'tu_tunnel',
      steps: [
        {
          target: 'tunnel', pool: ['highway', 'exit', 'stop'],
          ask: '要进黑黑的山洞啦！“隧道”用英语怎么说？', askLine: 'adv_en_tunnel_q',
          okText: 'Tunnel! 打开车灯，减速进隧道！', okLine: 'en_gate_tunnel_ok',
          wait: 1.8, headlamp: true, open: true,
        },
      ],
    },
    {
      id: 'tu_light',
      steps: [
        {
          target: 'light', pool: ['tunnel', 'slow', 'stop'],
          ask: '进隧道要开车灯！“灯”用英语怎么说？', askLine: 'adv_en_light_q',
          okText: 'Light! 打开车灯，慢慢进隧道！', okLine: 'en_gate_light_ok',
          wait: 1.8, headlamp: true, open: true,
        },
      ],
    },
    {
      id: 'tu_slow',
      steps: [
        {
          target: 'slow', pool: ['tunnel', 'car', 'stop'],
          ask: '进隧道要减速！“慢”用英语怎么说？', askLine: 'adv_en_slow_q',
          okText: 'Slow! 减速慢行，安全进隧道！', okLine: 'en_gate_slow_ok',
          wait: 1.8, headlamp: true, open: true,
        },
      ],
    },
    {
      id: 'tu_car',
      steps: [
        {
          target: 'car', pool: ['tunnel', 'driver', 'slow'],
          ask: '隧道里有小汽车！“小汽车”用英语怎么说？', askLine: 'adv_en_car_q',
          okText: 'Car! 小汽车开灯进隧道！', okLine: 'en_word_car_ok',
          wait: 1.8, headlamp: true, open: true,
        },
      ],
    },
    {
      id: 'tu_lighttunnel',
      steps: [
        {
          target: 'light', pool: ['tunnel', 'slow', 'stop'],
          ask: '进隧道要开车灯！“灯”用英语怎么说？', askLine: 'adv_en_light_q',
          okText: 'Light! 打开车灯！', okLine: 'en_gate_light_ok',
          wait: 1.6, headlamp: true,
        },
        {
          target: 'tunnel', pool: ['highway', 'exit', 'stop'],
          ask: '要进黑黑的山洞啦！“隧道”用英语怎么说？', askLine: 'adv_en_tunnel_q',
          okText: 'Tunnel! 减速进隧道喽！', okLine: 'en_gate_tunnel_ok',
          wait: 1.8, headlamp: true, open: true,
        },
      ],
    },
  ],
  accident: [
    {
      id: 'ac_police',
      steps: [
        {
          target: 'police', pool: ['doctor', 'driver', 'stop'],
          ask: '前面撞车啦！“警察”用英语怎么说？', askLine: 'adv_en_police_q',
          okText: 'Police! 警察叔叔来帮忙啦！', okLine: 'en_gate_police_ok',
          wait: 6.2, tow: true, open: true,
        },
      ],
    },
    {
      id: 'ac_doctor',
      steps: [
        {
          target: 'doctor', pool: ['police', 'driver', 'stop'],
          ask: '有人受伤啦！“医生”用英语怎么说？', askLine: 'adv_en_doctor_q',
          okText: 'Doctor! 医生来看伤，警察叔叔也来帮忙！', okLine: 'en_word_doctor_ok',
          wait: 6.2, tow: true, open: true,
        },
      ],
    },
    {
      id: 'ac_stop',
      steps: [
        {
          target: 'stop', pool: ['police', 'go', 'driver'],
          ask: '看到车祸要先干嘛？“停”用英语怎么说？', askLine: 'adv_en_stop_q',
          okText: 'Stop! 先停下来，叫警察叔叔来！', okLine: 'en_word_stop_ok',
          wait: 6.2, tow: true, open: true,
        },
      ],
    },
    {
      id: 'ac_driver',
      steps: [
        {
          target: 'driver', pool: ['police', 'doctor', 'stop'],
          ask: '开车的是谁？“司机”用英语怎么说？', askLine: 'adv_en_driver_q',
          okText: 'Driver! 司机叔叔要小心开车哦！', okLine: 'en_word_driver_ok',
          wait: 6.2, tow: true, open: true,
        },
      ],
    },
  ],
};

// 随机抽一套，尽量不和上一次重复
export function pickGateSet(kind, skipId) {
  const sets = GATE_SETS[kind] || [];
  if (!sets.length) return null;
  const pool = sets.length > 1 ? sets.filter((s) => s.id !== skipId) : sets;
  return pool[Math.floor(Math.random() * pool.length)] || sets[0];
}

// 兼容旧引用：每种关卡的第一套题
export const GATE_Q = Object.fromEntries(Object.entries(GATE_SETS).map(([k, sets]) => [k, sets[0].steps]));

// 停稳之前先说一句，让孩子知道前面是什么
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
};
