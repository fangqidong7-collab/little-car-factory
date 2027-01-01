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
    layout: { props: {}, animals: {} },
    plots: [
      { key: '-2,-1', decor: ['roof', 'trough', 'hay', 'windmill'] },
      { key: '-1,-1', decor: [] },
    ],
    animals: [
      { id: 'a1', kind: 'cat', variant: 'orange', plot: '-2,-1', slot: 0, name: '小橘', full: 80, clean: 80, mood: 85, wet: false, day: today, count: 1, bond: 12, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
      { id: 'a2', kind: 'cat', variant: 'gray', plot: '-2,-1', slot: 1, name: '团团', full: 70, clean: 85, mood: 55, wet: false, day: today, count: 0, bond: 20, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
      { id: 'a3', kind: 'sheep', variant: undefined, plot: '-2,-1', slot: 2, name: '绵绵', full: 65, clean: 80, mood: 80, wet: false, day: today, count: 0, bond: 18, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
      { id: 'a4', kind: 'cow', variant: undefined, plot: '-1,-1', slot: 0, name: '哞哞', full: 30, clean: 75, mood: 60, wet: false, day: today, count: 0, bond: 10, bondGain: 0, bondGainDay: '', lastTick: Date.now() },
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

// 2) 收起后点动物 = 摸摸
await page.click('#yardAnimals .yardAnimal');
const petGesture = await page.evaluate(() => ({ open: !document.querySelector('#gesture').hidden, title: document.querySelector('#gestureTitle').textContent }));
ok('点院子动物触发摸摸手势', petGesture.open && (petGesture.title.includes('撸猫') || petGesture.title.includes('摸')), JSON.stringify(petGesture));
await page.click('#gestureSkip');
await page.waitForTimeout(100);
const afterPet = await page.evaluate(() => window.__farm.state().farm.animals.find((a) => a.id === 'a1'));
ok('摸摸后心情/亲密增加', afterPet.mood > 85 && afterPet.bond > 12, JSON.stringify({ mood: afterPet.mood, bond: afterPet.bond }));
const dailyAfterPet = await page.evaluate(() => window.__farm.state().daily.care);
ok('摸摸计入今日照顾目标', dailyAfterPet >= 1, `care=${dailyAfterPet}`);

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

// 6) 饮水槽拖动迁移地块归属，顶棚可挪到另一块地
await page.evaluate(() => window.__farm.moveProp('trough', 82, 86));
const troughPlots = await page.evaluate(() => window.__farm.state().farm.plots.map((p) => p.decor.includes('trough')));
ok('饮水槽位置联动到对应地块', troughPlots[1] === true && troughPlots[0] === false, JSON.stringify(troughPlots));
await page.evaluate(() => window.__farm.moveRoofTo('-1,-1'));
const roofPlots = await page.evaluate(() => window.__farm.state().farm.plots.map((p) => p.decor.includes('roof')));
ok('顶棚可挪到另一块地', roofPlots[0] === false && roofPlots[1] === true, JSON.stringify(roofPlots));

// 7) 自主行为：动物会动且不越界
const before = await page.evaluate(() => window.__farm.yardState().animals);
await page.evaluate(() => { for (let i = 0; i < 4; i++) window.__farm.stepAnimals(); });
const after = await page.evaluate(() => window.__farm.yardState().animals);
const moved = after.some((a, i) => Math.abs(a.x - before[i].x) > 0.1 || Math.abs(a.y - before[i].y) > 0.1);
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
ok('点院子地块标签可选中并自动展开装饰页',
  plotPick.tab === 'decor' && plotPick.sel?.key === '-1,-1' && plotPick.selected.join() === '-1,-1' && plotPick.sideOpen,
  JSON.stringify(plotPick));
const beforeBuy = await page.evaluate(() => ({
  stars: window.__farm.state().stars,
  decor1: [...window.__farm.state().farm.plots[1].decor],
}));
await page.evaluate(() => {
  const b = [...document.querySelectorAll('#panel button')].find((x) => x.textContent.includes('★15'));
  b?.click();
});
await page.waitForTimeout(100);
const afterBuy = await page.evaluate(() => ({
  stars: window.__farm.state().stars,
  decor0: window.__farm.state().farm.plots[0].decor,
  decor1: window.__farm.state().farm.plots[1].decor,
  selected: [...document.querySelectorAll('#yardPlotBar .yardPlot.selected')].map((n) => n.dataset.plot),
}));
ok('选地块后购买装饰落到对应地块',
  afterBuy.decor1.includes('hay') && !beforeBuy.decor1.includes('hay') && afterBuy.stars === beforeBuy.stars - 15 && afterBuy.selected.join() === '-1,-1',
  JSON.stringify({ stars: [beforeBuy.stars, afterBuy.stars], decor1: afterBuy.decor1 }));
await page.evaluate(() => {
  const b = [...document.querySelectorAll('#panel button')].find((x) => x.textContent === '第 1 块地');
  b?.click();
});
const sidePick = await page.evaluate(() => ({
  sel: window.__farm.state().sel,
  selected: [...document.querySelectorAll('#yardPlotBar .yardPlot.selected')].map((n) => n.dataset.plot),
}));
ok('侧栏切地块时院子高亮同步', sidePick.sel?.key === '-2,-1' && sidePick.selected.join() === '-2,-1', JSON.stringify(sidePick));

ok('无页面脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
