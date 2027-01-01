// 阳光农场院子改版局部回归：可收起侧边栏 / 主界面直接互动 / 装饰拖动 / 状态图 / 自主行为
import { chromium } from 'playwright-core';
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };

await page.goto(BASE + 'farm/index.html');
await page.waitForFunction(() => !!window.__farm, { timeout: 8000 });
const today = await page.evaluate(() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});
await page.evaluate((today) => {
  const farm = {
    active: true, day: today, weather: 'sunny', careDays: 3,
    daily: { day: today, care: 0, harvest: 0, happy: 0, claimed: [] },
    goods: { litter: 12, catfood: 6, grass: 4, fish: 3, wool: 2, milk: 1 },
    layout: { v: 3, props: {}, animals: {}, zones: [] },
    facilities: { roof: 1, trough: 1, hay: 1, windmill: 1 },
    zones: [], cycle: { key: '', fed: false, washed: false, scooped: false, paid: false }, lastRestock: 0, lastOutput: 0,
    plots: [{ key: '-2,-1', decor: [] }, { key: '-1,-1', decor: [] }],
    animals: [
      { id: 'a1', kind: 'cat', variant: 'orange', plot: '-2,-1', slot: 0, gslot: 1, zone: 'z-cat', bornAt: Date.now(), name: '小橘', full: 80, clean: 80, mood: 85, wet: false, day: today, count: 1, bond: 12, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
      { id: 'a2', kind: 'cat', variant: 'gray', plot: '-2,-1', slot: 1, gslot: 2, zone: 'z-cat', bornAt: Date.now(), name: '团团', full: 70, clean: 85, mood: 55, wet: false, day: today, count: 0, bond: 20, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
      { id: 'a3', kind: 'sheep', variant: undefined, plot: '-2,-1', slot: 2, gslot: 3, zone: 'z-sheep', bornAt: Date.now(), name: '绵绵', full: 65, clean: 80, mood: 80, wet: false, day: today, count: 0, bond: 18, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
      { id: 'a4', kind: 'cow', variant: undefined, plot: '-1,-1', slot: 0, gslot: 4, zone: 'z-cow', bornAt: Date.now(), name: '哞哞', full: 30, clean: 75, mood: 60, wet: false, day: today, count: 0, bond: 10, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
    ],
  };
  window.__farm.sync(306, farm);
}, today);
await page.waitForTimeout(200);

const initial = await page.evaluate(() => ({
  animals: document.querySelectorAll('#yardAnimals .yardAnimal').length,
  props: [...document.querySelectorAll('#yardProps .yardProp')].map((n) => n.dataset.prop),
  stateImgs: [...document.querySelectorAll('#yardAnimals img')].filter((n) => n.src.includes('/states/')).length,
  yardW: document.querySelector('#yard').getBoundingClientRect().width,
}));
ok('院子渲染 4 只动物 + 全部道具', initial.animals === 4 && ['bowl', 'litterBox', 'bed', 'trough', 'hay', 'windmill', 'tree'].every((p) => initial.props.includes(p)), JSON.stringify(initial));
ok('动物使用新的状态素材图', initial.stateImgs >= 1, `stateImgs=${initial.stateImgs}`);
await page.screenshot({ path: '/workspace/ui-proposals/landed-yard.png' });

// 1) 侧边栏可收起，院子铺满
await page.click('#sideCollapse');
const collapsed = await page.evaluate(() => ({
  cls: document.querySelector('#main').classList.contains('side-collapsed'),
  hidden: getComputedStyle(document.querySelector('#side')).display === 'none',
  yardW: document.querySelector('#yard').getBoundingClientRect().width,
  toggle: document.querySelector('#sideToggle').textContent,
}));
ok('侧边栏收起后院子铺满', collapsed.cls && collapsed.hidden && collapsed.yardW > initial.yardW + 300 && collapsed.toggle.includes('展开'), JSON.stringify(collapsed));
await page.screenshot({ path: '/workspace/ui-proposals/landed-yard-collapsed.png' });

// 2) 收起后点动物 = 直接摸摸 + 浮出贴身动作条（不弹全屏手势窗）
await page.click('#yardAnimals .yardAnimal');
const petDirect = await page.evaluate(() => ({
  open: !document.querySelector('#gesture').hidden,
  pop: !document.querySelector('#yardPop').hidden,
  popText: document.querySelector('#yardPop').textContent,
}));
ok('点院子动物直接摸摸并浮出动作条', !petDirect.open && petDirect.pop && petDirect.popText.includes('喂'), JSON.stringify(petDirect));
const afterPet = await page.evaluate(() => window.__farm.state().farm.animals.find((a) => a.id === 'a1'));
ok('摸摸后心情/亲密增加', afterPet.mood > 85 && afterPet.bond > 12, JSON.stringify({ mood: afterPet.mood, bond: afterPet.bond }));
const dailyAfterPet = await page.evaluate(() => window.__farm.state().daily.care);
ok('摸摸计入今日照顾目标', dailyAfterPet >= 1, `care=${dailyAfterPet}`);
await page.evaluate(() => [...document.querySelectorAll('#yardPop button')].find((b) => b.textContent.includes('陪它玩'))?.click());
const playGesture = await page.evaluate(() => ({ open: !document.querySelector('#gesture').hidden, title: document.querySelector('#gestureTitle').textContent }));
ok('动作条「陪它玩」可打开手势', playGesture.open && playGesture.title.includes('陪它玩'), JSON.stringify(playGesture));
await page.click('#gestureSkip');
await page.waitForTimeout(100);

// 3) 收起后点食盆 = 喂食
const beforeFeedFull = await page.evaluate(() => window.__farm.state().farm.animals.reduce((s, a) => s + a.full, 0));
await page.click('#yardProps [data-prop="bowl"]');
const feedGesture = await page.evaluate(() => ({ open: !document.querySelector('#gesture').hidden, title: document.querySelector('#gestureTitle').textContent }));
ok('点食盆触发喂食手势', feedGesture.open && feedGesture.title.includes('喂'), JSON.stringify(feedGesture));
await page.click('#gestureSkip');
await page.waitForTimeout(100);
const afterFeed = await page.evaluate(() => window.__farm.state().farm);
const afterFeedFull = afterFeed.animals.reduce((s, a) => s + a.full, 0);
ok('喂食消耗猫粮且饱腹上升', afterFeed.goods.catfood === 5 && afterFeedFull > beforeFeedFull, JSON.stringify({ catfood: afterFeed.goods.catfood, deltaFull: Math.round(afterFeedFull - beforeFeedFull) }));

// 4) 收起后点猫砂盆 = 铲屎
await page.click('#yardProps [data-prop="litterBox"]');
const litterGesture = await page.evaluate(() => ({ open: !document.querySelector('#gesture').hidden, title: document.querySelector('#gestureTitle').textContent }));
ok('点猫砂盆触发铲屎手势', litterGesture.open && litterGesture.title.includes('猫砂'), JSON.stringify(litterGesture));
await page.click('#gestureSkip');
await page.waitForTimeout(100);
const afterLitter = await page.evaluate(() => window.__farm.state().farm);
ok('铲屎赚到干净猫砂', afterLitter.goods.litter === 13, `litter=${afterLitter.goods.litter}`);

// 5) 布置模式拖动风车并保存
await page.evaluate(() => window.__farm.setLayoutMode(true));
const w0 = await page.evaluate(() => window.__farm.yardState().props.find((p) => p.id === 'windmill'));
await page.evaluate(() => window.__farm.moveProp('windmill', 42, 52));
const w1 = await page.evaluate(() => ({ p: window.__farm.yardState().props.find((p) => p.id === 'windmill'), saved: window.__farm.state().farm.layout.props.windmill }));
ok('风车可挪位置并写入存档', w1.p.x === 42 && w1.p.y === 52 && w1.saved.x === 42 && w1.p.x !== w0.x, JSON.stringify(w1.saved));

// 6) 设施唯一且按档位变大；拖动只存位置，不再绑定地块
const hayBefore = await page.evaluate(() => getComputedStyle(document.querySelector('#yardProps [data-prop="hay"]')).getPropertyValue('--pw'));
await page.evaluate(() => window.__farm.moveProp('trough', 82, 86));
const troughPos = await page.evaluate(() => window.__farm.state().farm.layout.props.trough);
ok('饮水槽拖动只保存坐标，不写回地块装饰', troughPos.x === 82 && troughPos.y === 86, JSON.stringify(troughPos));
await page.evaluate(() => window.__farm.moveRoofTo('-1,-1'));
const roofPos = await page.evaluate(() => window.__farm.state().farm.layout.props.roof);
ok('唯一顶棚可拖动并保存中心位置', Number.isFinite(roofPos.x) && roofPos.x > 50, JSON.stringify(roofPos));
await page.evaluate(() => window.__farm.upgradeFacility('hay'));
const hayAfter = await page.evaluate(() => ({
  lv: window.__farm.state().facilities.hay,
  pw: getComputedStyle(document.querySelector('#yardProps [data-prop="hay"]')).getPropertyValue('--pw'),
  count: document.querySelectorAll('#yardProps [data-prop="hay"]').length,
}));
ok('草垛扩建后同一座变大且不新增第二座', hayAfter.lv === 2 && hayAfter.count === 1 && parseFloat(hayAfter.pw) > parseFloat(hayBefore), JSON.stringify({ hayBefore, ...hayAfter }));

// 7) 自主行为：动物会动且不越界
await page.evaluate(() => window.__farm.ageAnimals(24));
const before = await page.evaluate(() => window.__farm.yardState().animals);
await page.evaluate(() => { for (let i = 0; i < 10; i++) window.__farm.stepAnimals(); });
const after = await page.evaluate(() => window.__farm.yardState().animals);
const moved = after.some((a, i) => Math.abs(a.x - before[i].x) > 0.05 || Math.abs(a.y - before[i].y) > 0.05);
const inBounds = after.every((a) => a.x >= 8 && a.x <= 92 && a.y >= 60 && a.y <= 90);
ok('小动物自主活动且不越界', moved && inBounds, JSON.stringify({ moved, inBounds }));

// 8) 侧边栏展开后仍能看到数值与全部动作
await page.evaluate(() => { window.__farm.setLayoutMode(false); window.__farm.toggleSide(false); window.__farm.select('a4'); });
const panel = await page.evaluate(() => ({
  bars: document.querySelectorAll('#panel .bar').length,
  actions: document.querySelectorAll('#panel .item button').length,
  collapsible: document.querySelector('#sideCollapse') !== null,
}));
ok('侧边栏保留数值条与完整动作', panel.bars >= 4 && panel.actions >= 3 && panel.collapsible, JSON.stringify(panel));

// 9) 真实点击院子地块标签：选中地块、自动展开侧栏、购买装饰落到该地块
await page.evaluate(() => { window.__farm.setLayoutMode(false); window.__farm.toggleSide(true); });
await page.click('#yardPlotBar .yardPlot[data-plot="-1,-1"]');
const plotPick = await page.evaluate(() => ({
  tab: window.__farm.state().tab,
  sel: window.__farm.state().sel,
  selected: [...document.querySelectorAll('#yardPlotBar .yardPlot.selected')].map((n) => n.dataset.plot),
  sideOpen: !document.querySelector('#main').classList.contains('side-collapsed'),
}));
ok('点院子地块标签可选中并自动展开设施页',
  plotPick.tab === 'facilities' && plotPick.sel?.key === '-1,-1' && plotPick.selected.join() === '-1,-1' && plotPick.sideOpen,
  JSON.stringify(plotPick));
const beforeBuy = await page.evaluate(() => ({
  stars: window.__farm.state().stars,
  hay: window.__farm.state().facilities.hay,
}));
await page.evaluate(() => {
  const b = [...document.querySelectorAll('#panel button')].find((x) => x.textContent.includes('★28'));
  b?.click();
});
await page.waitForTimeout(100);
const afterBuy = await page.evaluate(() => ({
  stars: window.__farm.state().stars,
  hay: window.__farm.state().facilities.hay,
  selected: [...document.querySelectorAll('#yardPlotBar .yardPlot.selected')].map((n) => n.dataset.plot),
}));
ok('扩建设施升级全农场唯一档位并扣星',
  afterBuy.hay === beforeBuy.hay + 1 && afterBuy.stars === beforeBuy.stars - 28 && afterBuy.selected.join() === '-1,-1',
  JSON.stringify({ stars: [beforeBuy.stars, afterBuy.stars], hay: [beforeBuy.hay, afterBuy.hay] }));
await page.click('#yardPlotBar .yardPlot[data-plot="-2,-1"]');
const sidePick = await page.evaluate(() => ({
  sel: window.__farm.state().sel,
  selected: [...document.querySelectorAll('#yardPlotBar .yardPlot.selected')].map((n) => n.dataset.plot),
}));
ok('切换地块标签时院子高亮同步', sidePick.sel?.key === '-2,-1' && sidePick.selected.join() === '-2,-1', JSON.stringify(sidePick));

ok('无页面脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
