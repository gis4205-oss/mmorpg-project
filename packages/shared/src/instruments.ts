// 악기 연주 (docs/GAME_DATA.md 49장): 목공방에서 산 악기를 툴바에 들고 여덟 음(도~높은 도)을 치면 가까운 사람에게도 들림.
// 둘 이상이 가까이에서 함께 치면 합주 — 모두 합쳐 ENSEMBLE_NEED_MS를 함께 치면 게임 하루에 한 번 기력이 조금 참
import { TILE_SIZE } from './constants.ts';

export const INSTRUMENT_IDS = ['ocarina', 'kalimba', 'ukulele'] as const;
export type InstrumentId = (typeof INSTRUMENT_IDS)[number];

/** 음 번호 0~7 = 도레미파솔라시(높은)도 */
export const NOTE_COUNT = 8;
export const isNote = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) < NOTE_COUNT;

/** 한꺼번에 몰아 칠 수 있는 음과 1초에 다시 차는 음 (이보다 빠르면 남에게 안 들림) */
export const NOTE_BURST = 12;
export const NOTE_PER_SEC = 9;

/** 합주로 치는 거리 (칸)와, 이 사이에 친 사람만 함께 치는 중으로 봄 */
export const ENSEMBLE_RANGE = 6;
export const ENSEMBLE_WINDOW_MS = 4000;
/** 이만큼 함께 치면 기력 +ENSEMBLE_ENERGY (게임 하루 한 번) */
export const ENSEMBLE_NEED_MS = 30_000;
export const ENSEMBLE_ENERGY = 10;

export const inEnsemble = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y) <= ENSEMBLE_RANGE * TILE_SIZE;

/** 음 하나를 칠 수 있으면 남은 몫, 너무 빠르면 null. left·at = 지난번에 남은 몫과 그때 */
export function noteBudget(left: number, at: number, now: number): number | null {
  const have = Math.min(NOTE_BURST, left + (Math.max(0, now - at) / 1000) * NOTE_PER_SEC);
  return have >= 1 ? have - 1 : null;
}
