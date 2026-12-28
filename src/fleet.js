// 车况：出几次任务会坏、坏哪里、还能不能跑。规则都集中在这里
import { account, persistAccount, spendStars, SMALL_PARTS, CORE_PARTS } from './account.js';

export const SMALL_FIX_PRICE = 12; // 换一个小件要几颗星
export const CORE_FIX_PRICE = 30; // 换一个大件（趴窝）要几颗星
export const fixPrice = (part) => CORE_PARTS.includes(part) ? CORE_FIX_PRICE : SMALL_FIX_PRICE;
const SMALL_AT = [3, 5]; // 从上次全部修好算起，第几次出车坏一个小件
const CORE_AT = 7; // 第几次出车坏大件，只能趴窝
const any = (list) => list[Math.floor(Math.random() * list.length)];

export const brokenParts = (id) => account.carCare[id]?.broken ?? [];
export const canDrive = (id) => !brokenParts(id).some((p) => CORE_PARTS.includes(p));

// 出车一次；partIds 是这辆车真有的零件。返回这次坏掉的零件，没坏就是 null
export function recordTrip(id, partIds) {
  const care = (account.carCare[id] ||= { trips: 0, broken: [] });
  care.trips++;
  let bad = null;
  if (care.trips >= CORE_AT) {
    // 冰淇淋车没有发动机，就坏轮胎
    const big = CORE_PARTS.filter((p) => p !== 'wheel' && partIds.includes(p));
    if (canDrive(id)) bad = big.length ? any(big) : 'wheel';
  } else if (SMALL_AT.includes(care.trips)) {
    bad = any(SMALL_PARTS.filter((p) => partIds.includes(p) && !care.broken.includes(p))) ?? null;
  }
  if (bad) care.broken.push(bad);
  persistAccount();
  return bad;
}

// 换好一个配件：扣星和修好一起存，不会扣了星却没修好
export function fixPart(id, part, free = false) {
  const care = account.carCare[id];
  if (!care || !care.broken.includes(part)) return false;
  if (!free) {
    if (!spendStars(fixPrice(part))) return false;
  }
  care.broken = care.broken.filter((p) => p !== part);
  if (!care.broken.length) care.trips = 0;
  else if (canDrive(id)) care.trips = Math.min(care.trips, SMALL_AT[1]); // 大件刚换好，不会下一趟又趴窝
  persistAccount();
  return true;
}

// 存档里记着、但这辆车没有的零件，直接去掉，免得永远修不好
export function dropMissing(id, partIds) {
  const care = account.carCare[id];
  if (!care || care.broken.every((p) => partIds.includes(p))) return;
  care.broken = care.broken.filter((p) => partIds.includes(p));
  if (!care.broken.length) care.trips = 0;
  persistAccount();
}
