// 키 큰 작물: 자라는 중·다 자람을 16×32 그림(crops_tall.png)으로 — 사람(16×32) 키에 맞게.
// 그 밖의 작물·단계는 crops.png 16×16 그대로. 그림만 (밭 판정 없음)
// gen-art.mjs도 이 목록으로 그림 → 순서 = crops_tall.png 줄

export const TALL_CROPS = [
  { id: 'corn', shape: 'corn' },
  { id: 'violet_corn', shape: 'corn' },
  { id: 'tomato', shape: 'tomato' },
] as const;

/** 키 큰 그림이 되는 첫 단계 (0 씨앗 · 1 새싹 · 2 자라는 중 · 3 다 자람) */
export const TALL_FROM_STAGE = 2;

/** crops_tall.png 프레임 (2열: 자라는 중·다 자람), 키 큰 그림이 아니면 null */
export function tallCropFrame(crop: string, stage: number): number | null {
  const row = TALL_CROPS.findIndex((c) => c.id === crop);
  if (row < 0 || stage < TALL_FROM_STAGE) return null;
  return row * 2 + Math.min(stage, 3) - TALL_FROM_STAGE;
}
