// 황금섬 (docs/ISLAND_DESIGN.md 5장, GAME_DATA.md 30장): 내 섬에 처음 들어올 때 실제 하루에 한 번 굴려서
// GOLDEN_CHANCE 확률로 황금 워프가 생김 (GOLDEN_WARP_MS 동안). 밟으면 나만의 황금섬에서 GOLDEN_STAY_MS 동안
// 황금 반짝이(gathering.json golden_sparkle)를 주움. 하루 한 번만 (워프를 다시 굴리지 않음)

export const GOLDEN_CHANCE = 0.02;
export const GOLDEN_WARP_MS = 60 * 60_000;
export const GOLDEN_STAY_MS = 10 * 60_000;
/** 워프를 밟았다고 볼 거리 (칸) */
export const GOLDEN_WARP_REACH = 1;

/** C→S: enter = 워프 밟음 (내 섬에서), leave = 황금섬 선착장에서 돌아가기 */
export interface GoldenMessage {
  action: 'enter' | 'leave';
}

/** 남은 시간 "9:32" */
export function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
