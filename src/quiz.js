// 红绿灯、收费站的小考题：停下来想一想，应该怎么做？
// 每一步：ask 问题；choices 第一个是对的（显示时会打乱）；ok 答对后的话；wait 答对后等几秒；light 答对后变灯；open 放行
export const QUIZ = {
  trafficLight: [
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
  tollIn: [
    {
      pic: '🎫', ask: '要上高速啦，先做什么？', line: 'adv_tollin_q',
      choices: [['🎫', '停车拿卡'], ['💨', '撞开杆子冲过去', 'adv_toll_no'], ['⬅️', '倒着开回去', 'adv_back_no']],
      ok: '拿到高速卡啦！要收好哦。', okLine: 'adv_tollin_ok', wait: 1.8, card: true, open: true,
    },
  ],
  tollOut: [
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
  tunnel: [
    {
      pic: '💡', ask: '要进黑黑的隧道啦，要做什么？', line: 'adv_tunnel_q',
      choices: [['💡', '减速、开车灯'], ['💨', '关灯加速冲进去', 'adv_tunnel_fast'], ['😴', '停在隧道里睡觉', 'adv_tunnel_stop']],
      ok: '对啦！打开车灯慢慢开，安全进隧道！', okLine: 'adv_tunnel_ok', wait: 1.6, headlamp: true, open: true,
    },
  ],
  accident: [
    {
      pic: '🚓', ask: '前面发生车祸堵车啦，怎么办？', line: 'adv_acc_q',
      choices: [['📞', '打电话给警察叔叔'], ['💨', '从旁边硬挤过去', 'adv_acc_push'], ['📢', '一直按喇叭催', 'adv_horn_no']],
      ok: '警察叔叔收到啦！清障车来把坏车运走喽！', okLine: 'adv_acc_ok', wait: 6.6, tow: true, open: true,
    },
  ],
};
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
