// 그림용 고정 난수·부드러운 잡음 (맵 좌표마다 늘 같은 값 — 같은 맵은 언제나 같은 무늬).
// 땅의 눈(winterView.ts)과 땅 칠하기(groundPaint.ts)가 같이 씀

/** 정수 좌표 → 정수 (칸마다 정해진 값) */
export const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

/** 0~1 (정수 좌표·seed마다 늘 같음) */
export const rand01 = (x: number, y: number, seed: number) =>
  (hash(x * 7 + seed * 101, y * 13 + seed * 57) % 10007) / 10007;

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 4×4 순서 디더 문턱 0~1 (픽셀마다 고정) */
export const bayer4 = (x: number, y: number) => (BAYER4[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;

/**
 * 이어지는 단계 값(예: 2.4)을 정수 단계로 — 소수 부분만큼 4×4 점찍기로 다음 단계를 섞음
 * (두 색 사이를 계단 대신 점무늬로 부드럽게: 0.4면 16점 중 6~7점이 다음 단계)
 */
export const ditherStep = (level: number, x: number, y: number) => {
  const base = Math.floor(level);
  return level - base > bayer4(x, y) ? base + 1 : base;
};

/**
 * 0~1 값을 단계로: 문턱(thresholds)을 넘을 때마다 한 단계, 문턱 둘레 ±band는 점찍기로 섞임
 * (예: 문턱 [0.3, 0.6], band 0.04 → 0.26~0.34에서 1단계 → 2단계로 점차)
 */
export const ditherBands = (
  v: number,
  thresholds: readonly number[],
  band: number,
  x: number,
  y: number,
  first = 0,
) => {
  let level = first;
  for (const t of thresholds) level += Math.max(0, Math.min(1, (v - (t - band)) / (2 * band)));
  return ditherStep(level, x, y);
};

/** cell 간격 격자점마다 정한 값 사이를 부드럽게 이은 값 0~1 */
export function valueNoise(x: number, y: number, cell: number, seed: number): number {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const sx = ease(x / cell - gx);
  const sy = ease(y / cell - gy);
  const top = rand01(gx, gy, seed) * (1 - sx) + rand01(gx + 1, gy, seed) * sx;
  const bottom = rand01(gx, gy + 1, seed) * (1 - sx) + rand01(gx + 1, gy + 1, seed) * sx;
  return top * (1 - sy) + bottom * sy;
}

/**
 * valueNoise(x, y, cell, seed)를 한 줄(y)의 x = 0..row.length-1 전부 한 번에 (격자점 값은 칸마다 한 번만 — 맵 전체를
 * 칠할 때 수십 배 빠름). 값은 valueNoise와 같음 (부동소수 반올림 차이만)
 */
export function noiseRow(row: Float32Array, y: number, cell: number, seed: number) {
  const ease = (t: number) => t * t * (3 - 2 * t);
  const gy = Math.floor(y / cell);
  const sy = ease(y / cell - gy);
  const cols = Math.floor((row.length - 1) / cell) + 2;
  const col = new Float32Array(cols);
  for (let gx = 0; gx < cols; gx++)
    col[gx] = rand01(gx, gy, seed) * (1 - sy) + rand01(gx, gy + 1, seed) * sy;
  for (let x = 0; x < row.length; x++) {
    const gx = Math.floor(x / cell);
    const sx = ease(x / cell - gx);
    row[x] = col[gx]! * (1 - sx) + col[gx + 1]! * sx;
  }
}
