// 阳光农场存档与小镇地块操作（主程序侧；农场页通过 postMessage 同步）
import {
  account, persistAccount, spendStars, addStars,
  cellKey, inGrid, isLot, isRoad, gridCode, isFarmCell, houseAt, isFactoryGround, isOrderShopCell,
} from './account.js';
import {
  FARM_ACTIVATE_STARS, FARM_PLOT_STARS, FARM_INITIAL_PLOTS, FARM_DECOR, todayKey,
} from '../farm/config.js';

const parseKey = (k) => { const m = /^(-?\d+),(-?\d+)$/.exec(k); return m ? [Number(m[1]), Number(m[2])] : null; };
const adjacent = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

export const farm = () => account.farm;
export const farmReady = () => !!(account.farm?.active && account.farm.plots?.length >= FARM_INITIAL_PLOTS);

/* ---------- 小镇天气：与农场顶棚联动 ---------- */
export const townWeather = () => (account.weather === 'rain' ? 'rain' : 'sunny');
export const WEATHER_CYCLE_MS = 8 * 60 * 1000; // 晴天/下雨自然轮换间隔

// 切换小镇天气；动物淋湿/干爽由农场页统一结算并回写，避免两边各扣一次
export function setTownWeather(w) {
  const next = w === 'rain' ? 'rain' : 'sunny';
  const prev = townWeather();
  account.weather = next;
  account.weatherAt = Date.now();
  account.farm.weather = next;
  if (next === 'sunny' && prev === 'rain') {
    for (const a of account.farm.animals || []) a.wet = false;
  }
  persistAccount();
  return next !== prev;
}

// 每玩一会儿自然换一次天；手动切换会重置计时
export function weatherAutoStep() {
  if (!account.weatherAt) { account.weatherAt = Date.now(); persistAccount(); return false; }
  if (Date.now() - account.weatherAt < WEATHER_CYCLE_MS) return false;
  return setTownWeather(townWeather() === 'rain' ? 'sunny' : 'rain');
}

// 跨天重置每日产出次数；当天没剪不累积
export function farmTodaySync() {
  const f = account.farm;
  const day = todayKey();
  if (f.day === day) return;
  f.day = day;
  for (const a of f.animals) { a.day = day; a.count = 0; }
  persistAccount();
}

// 在知识小铺「徽章图鉴」激活畜牧站功能
export function farmActivate() {
  const f = account.farm;
  if (f.active) return true;
  if (!spendStars(FARM_ACTIVATE_STARS)) return false;
  f.active = true;
  persistAccount();
  return true;
}

// 判断某格能否作为农场用地（空地且无建筑）
export function farmFreeCell(gx, gz) {
  return inGrid(gx, gz) && !isFactoryGround(gx, gz) && !isOrderShopCell(gx, gz) && isLot(gx, gz) && !houseAt(gx, gz);
}

// 能不能圈成农场用地：已有的空地块，或者小镇边缘还没开发的空地（和「开新地块」一个规矩：挨着路 / 地块 / 农场 / 房子）
export function farmPickable(gx, gz) {
  if (!inGrid(gx, gz) || isFactoryGround(gx, gz) || isOrderShopCell(gx, gz) || isFarmCell(gx, gz)) return false;
  if (gx === -2 && gz === -2) return false; // 知识小铺占着的角
  if (houseAt(gx, gz)) return false;
  if (isLot(gx, gz)) return true;
  if (gridCode(gx, gz)) return false; // 马路等其它已占格
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dz) continue;
    const x = gx + dx, z = gz + dz;
    if (isRoad(x, z) || isLot(x, z) || isFarmCell(x, z) || houseAt(x, z)) return true;
  }
  return false;
}

// 首次申请：选 N 块相邻空地，花 100★/位圈下来
export function farmClaim(keys) {
  const f = account.farm;
  if (!f.active || f.plots.length) return false;
  const uniq = [...new Set(Array.isArray(keys) ? keys : [])];
  if (uniq.length !== FARM_INITIAL_PLOTS) return false;
  const pts = uniq.map(parseKey);
  if (pts.some((p) => !p || !farmPickable(p[0], p[1]))) return false;
  if (!adjacent(pts[0], pts[1])) return false;
  if (!spendStars(FARM_PLOT_STARS * uniq.length)) return false;
  for (let i = 0; i < uniq.length; i++) {
    account.townGrid[uniq[i]] = 'a';
    f.plots.push({ key: uniq[i], gx: pts[i][0], gz: pts[i][1], decor: [] });
  }
  farmTodaySync();
  persistAccount();
  return true;
}

// 扩容：选与现有农场相邻的一块空地（已有建筑须先由孩子主动搬家）
export function farmExpand(key) {
  const f = account.farm;
  if (!f.active || !f.plots.length) return false;
  const p = parseKey(key);
  if (!p || !farmPickable(p[0], p[1])) return false;
  if (!f.plots.some((pl) => adjacent([pl.gx, pl.gz], p))) return false;
  if (!spendStars(FARM_PLOT_STARS)) return false;
  account.townGrid[key] = 'a';
  f.plots.push({ key, gx: p[0], gz: p[1], decor: [] });
  persistAccount();
  return true;
}

// 与现有农场相邻的所有格子（用于选地高亮，含已占格方便提示搬家）
export function farmNeighbors() {
  const f = account.farm;
  const out = new Set();
  for (const pl of f.plots) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const gx = pl.gx + dx, gz = pl.gz + dz;
      if (!inGrid(gx, gz) || isFarmCell(gx, gz) || isFactoryGround(gx, gz) || isOrderShopCell(gx, gz)) continue;
      out.add(cellKey(gx, gz));
    }
  }
  return [...out];
}

// 按位购买装饰
export function farmBuyDecor(key, decorId) {
  const f = account.farm;
  const d = FARM_DECOR[decorId];
  const pl = f.plots.find((p) => p.key === key);
  if (!d || !pl || pl.decor.includes(decorId)) return false;
  if (!spendStars(d.price)) return false;
  pl.decor.push(decorId);
  persistAccount();
  return true;
}

// 农场页回写动物/耗材/装饰状态（只接受白名单字段）
export function farmSave(data) {
  const f = account.farm;
  if (!f.active || !data || typeof data !== 'object') return false;
  if (Array.isArray(data.animals)) f.animals = data.animals.slice(0, 48);
  if (data.goods && typeof data.goods === 'object') f.goods = { ...data.goods };
  if (Array.isArray(data.plots)) {
    for (const p of data.plots) {
      const cur = f.plots.find((x) => x.key === p?.key);
      if (cur && Array.isArray(p.decor)) cur.decor = [...new Set(p.decor.filter((x) => typeof x === 'string'))].slice(0, 12);
    }
  }
  if (Number.isFinite(data.careDays)) f.careDays = Math.max(0, Math.min(9999, Math.floor(data.careDays)));
  const d = data.daily;
  if (d && typeof d === 'object' && typeof d.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.day)) {
    f.daily = {
      day: d.day.slice(0, 10),
      care: Math.max(0, Math.min(99, Math.floor(Number(d.care) || 0))),
      harvest: Math.max(0, Math.min(99, Math.floor(Number(d.harvest) || 0))),
      happy: Math.max(0, Math.min(99, Math.floor(Number(d.happy) || 0))),
      claimed: Array.isArray(d.claimed)
        ? [...new Set(d.claimed.filter((x) => typeof x === 'string' && x.length <= 24))].slice(0, 8)
        : [],
    };
  }
  farmTodaySync();
  persistAccount();
  return true;
}

export { addStars };
