// 이번 주 꾸미기 (docs/GAME_DATA.md 9장): 잡화점이 한 주(KST 월요일 0시부터)에 하나씩 파는 섬 꾸미기.
// 네 가지가 차례로 돌아 4주마다 다시 옴. 값이 큰 골드 소모처 (되팔면 1/4)
import { itemById, type ItemDef } from './items.ts';
import { weekStart } from './prettyIsland.ts';

/** 차례 (주마다 하나) */
export const WEEKLY_DECOR: readonly string[] = [
  'weathervane',
  'stone_lantern',
  'sunflower_pot',
  'birdhouse',
];
/** 잡화점 값 */
export const WEEKLY_DECOR_PRICE = 1000;

const WEEK_MS = 7 * 24 * 60 * 60_000;

/** 이번 주 꾸미기 id */
export function weeklyDecorId(now = Date.now()): string {
  const n = Math.round(weekStart(now) / WEEK_MS);
  return WEEKLY_DECOR[((n % WEEKLY_DECOR.length) + WEEKLY_DECOR.length) % WEEKLY_DECOR.length]!;
}

/** 잡화점에서 이번 주 파는 것 (값을 붙여서) */
export function weeklyDecorStock(now = Date.now()): ItemDef[] {
  const item = itemById(weeklyDecorId(now));
  return item ? [{ ...item, buyPrice: WEEKLY_DECOR_PRICE }] : [];
}

/** 다음 꾸미기로 바뀌는 시각 (ms) */
export function weeklyDecorNextChange(now = Date.now()): number {
  return weekStart(now) + WEEK_MS;
}

/** 다음 꾸미기로 바뀌기까지 남은 날 (오늘 포함, 1~7) */
export function weeklyDecorDaysLeft(now = Date.now()): number {
  return Math.max(1, Math.ceil((weekStart(now) + WEEK_MS - now) / (24 * 60 * 60_000)));
}
