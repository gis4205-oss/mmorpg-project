// 눈 오는 아침 광장 눈 쓸기 (docs/GAME_DATA.md 19장): 눈 오는 7~10시엔 식당 주인 모락이 처마 밑 대신
// 광장에서 빗자루로 눈을 쓺 (아침 손님들 미끄러지지 않게). 그림(빗자루·눈가루·발자국 지우기)은 client world/snowSteps.ts
import type { Weather } from './weather.ts';

/** 눈을 쓰는 주민 */
export const SNOW_SWEEPER = 'morak';
/** 쓰는 자리 (마을 광장 가운데 — 이 둘레를 돌아다니며 쓺) */
export const SNOW_SWEEP_SPOT = { x: 28, y: 19 } as const;
/** 쓰는 시각: 7시부터 10시 전까지 */
export const SNOW_SWEEP_HOURS = [7, 10] as const;

/** 지금이 눈 쓸기 시간인지 (눈 오는 아침) */
export const snowSweepTime = (hour: number, weather: Weather): boolean =>
  weather === 'snow' && hour >= SNOW_SWEEP_HOURS[0] && hour < SNOW_SWEEP_HOURS[1];

/** 이 주민이 지금 눈을 쓸 시간이면 쓰는 자리 */
export function snowSweepSpot(
  residentId: string,
  hour: number,
  weather: Weather,
): { x: number; y: number } | undefined {
  return residentId === SNOW_SWEEPER && snowSweepTime(hour, weather)
    ? { ...SNOW_SWEEP_SPOT }
    : undefined;
}
