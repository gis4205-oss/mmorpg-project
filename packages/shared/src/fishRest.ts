// 낚시 쉬엄쉬엄 (docs/GAME_DATA.md 5-3장): 한 물가에서 오래 낚으면 입질이 차츰 늦어지고, 다른 물가로 가거나 쉬면 돌아옴.
// 못 잡게 하거나 확률을 낮추지 않음 — 기다리는 시간만. 세는 것은 서버만 (server fishRestBoard.ts)
import type { FishSpot } from './fishing.ts';

/** 물가: 연못(어느 맵이든)·바다(선착장 끝도)·습지·동굴 호수(층마다 같은 물) */
export type Water = 'pond' | 'sea' | 'marsh' | 'cave';
export const waterOf = (spot: FishSpot): Water => (spot === 'dock' ? 'sea' : spot);

/** 이만큼까지는 평소대로 (낚는 동안에도 조금씩 풀려서 이어 낚으면 50마리쯤 — 하루 기본 기력만큼) */
export const FISH_REST_FREE = 30;
/** 더 쌓이지 않음 (오래 낚은 뒤에도 8분 쉬면 다시 평소대로, 18분이면 다 풀림) */
export const FISH_REST_MAX = 54;
/** 한 마리 몫이 풀리는 시간 (실제) */
export const FISH_REST_MS = 20_000;
/** 넘은 한 마리마다 늦어지는 입질 */
export const FISH_REST_STEP_MS = 500;

export interface FishRest {
  /** 그때 쌓인 마리 수 (소수도) */
  n: number;
  /** 그때 (ms) */
  at: number;
}

/** 지금 쌓인 마리 수 (시간이 지난 만큼 풀림) */
export const fishRestNow = (r: FishRest | undefined, now: number): number =>
  r ? Math.max(0, r.n - Math.max(0, now - r.at) / FISH_REST_MS) : 0;

/** 한 마리 낚음 */
export const fishRestCaught = (r: FishRest | undefined, now: number): FishRest => ({
  n: Math.min(FISH_REST_MAX, fishRestNow(r, now) + 1),
  at: now,
});

/** 입질이 늦어지는 시간 (ms) */
export const fishRestDelay = (n: number): number =>
  Math.round(Math.max(0, Math.min(FISH_REST_MAX, n) - FISH_REST_FREE) * FISH_REST_STEP_MS);

/** 알림 단계: 0 평소, 1 조금 경계, 2 많이 경계 */
export const fishRestStage = (n: number): 0 | 1 | 2 =>
  n >= FISH_REST_MAX - 2 ? 2 : n > FISH_REST_FREE ? 1 : 0;

export const FISH_REST_TEXT: Record<1 | 2, string> = {
  1: '한 물가에서 오래 낚았더니 물고기들이 조금 조심스러워졌어요. 입질이 차츰 늦어져요. 다른 물가로 가거나 잠시 쉬면 돌아와요.',
  2: '물고기들이 많이 조심스러워서 입질이 꽤 늦어요. 다른 물가로 가거나 한동안 다른 일을 하다 오세요.',
};
