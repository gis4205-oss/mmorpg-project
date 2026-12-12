// 광장 첫 등불 나무 그림 (shared lanternTree.ts): 48×64 (3×4 칸), 밑동이 아래 가운데.
// 단계마다 잎이 커지고, 단계가 품는 자리만큼 등불을 닮 — 켜진 것은 따뜻한 빛, 아직인 것은 빛바랜 종이
import { LANTERN_TREE_MAX, lanternTreeStage } from '@mmo/shared';
import { PixelBuf } from './character.ts';

export const LANTERN_TREE_W = 48;
export const LANTERN_TREE_H = 64;

const LEAF = { deep: '#2f5a3a', base: '#3f7a48', light: '#5c9a58', hi: '#86bd6c' };
const BARK = { dark: '#5a3a24', base: '#7a5232', light: '#9a6c42' };
const LIT = { glow: '#ffe7a0', body: '#ffb44a', edge: '#e0762e', top: '#8a4a1e' };
const DIM = { body: '#d8c8a4', edge: '#a8987a', top: '#6a5a44' };

/** 단계 → 잎 둥치 (가운데·반지름)와 줄기 꼭대기 */
const CANOPY: Record<
  1 | 2 | 3,
  { cx: number; cy: number; rx: number; ry: number; trunkTop: number; trunkW: number }
> = {
  1: { cx: 24, cy: 38, rx: 10, ry: 9, trunkTop: 42, trunkW: 3 },
  2: { cx: 24, cy: 29, rx: 15, ry: 13, trunkTop: 36, trunkW: 4 },
  3: { cx: 24, cy: 24, rx: 21, ry: 18, trunkTop: 30, trunkW: 6 },
};
/** 단계가 품는 등불 자리 수 (켜진 수가 이보다 적으면 나머지는 빛바랜 등불) */
export const LANTERN_SLOTS: Record<0 | 1 | 2 | 3, number> = {
  0: 1,
  1: 3,
  2: 8,
  3: LANTERN_TREE_MAX,
};

/** 잎 둥치 안의 등불 자리 (둥치 반지름 기준, 먼저 켜지는 순서) */
const SPOTS: readonly [number, number][] = [
  [-0.5, 0.55],
  [0.5, 0.6],
  [0, 0.85],
  [-0.78, 0.1],
  [0.75, 0.15],
  [-0.3, -0.35],
  [0.35, -0.3],
  [0.05, 0.25],
  [-0.62, -0.55],
  [0.62, -0.55],
  [0, -0.7],
  [-0.15, 0.6],
];

/** 등불 하나 (아래 가운데 = x, y): 줄 + 갓 + 몸통 */
function lantern(p: PixelBuf, x: number, y: number, lit: boolean) {
  const c = lit ? LIT : DIM;
  p.set(x, y - 6, '#3a2a1a');
  p.set(x, y - 5, '#3a2a1a');
  p.rect(x - 1, y - 4, 3, 1, c.top);
  p.rect(x - 1, y - 3, 3, 3, c.body);
  p.set(x - 1, y - 1, c.edge);
  p.set(x + 1, y - 1, c.edge);
  if (lit) {
    p.set(x, y - 2, LIT.glow);
    p.set(x - 2, y - 2, '#ffe7a055');
    p.set(x + 2, y - 2, '#ffe7a055');
  }
}

/** 등불 자리 (그림 안 px, 등불 아래 가운데) — 밤 불빛 자리도 이것 */
export function lanternSpots(stage: 0 | 1 | 2 | 3): [number, number][] {
  if (stage === 0) return [[30, 56]];
  const k = CANOPY[stage];
  return SPOTS.slice(0, LANTERN_SLOTS[stage]).map(([ux, uy]) => [
    Math.round(k.cx + ux * k.rx),
    Math.round(k.cy + uy * k.ry + 4),
  ]);
}

function canopy(p: PixelBuf, k: (typeof CANOPY)[1]) {
  for (let y = k.cy - k.ry; y <= k.cy + k.ry; y++)
    for (let x = k.cx - k.rx; x <= k.cx + k.rx; x++) {
      const dx = (x - k.cx) / k.rx;
      const dy = (y - k.cy) / k.ry;
      // 가장자리를 몇 군데 들쭉날쭉하게 (둥근 덩어리 셋이 겹친 모양)
      const d = Math.min(
        dx * dx + dy * dy,
        ((x - (k.cx - k.rx * 0.45)) / (k.rx * 0.6)) ** 2 +
          ((y - (k.cy + k.ry * 0.2)) / (k.ry * 0.7)) ** 2,
        ((x - (k.cx + k.rx * 0.45)) / (k.rx * 0.6)) ** 2 +
          ((y - (k.cy + k.ry * 0.15)) / (k.ry * 0.7)) ** 2,
      );
      if (d > 1) continue;
      const shade = dy < -0.35 && dx < 0.3 ? LEAF.light : dy > 0.45 ? LEAF.deep : LEAF.base;
      p.set(x, y, d > 0.86 ? LEAF.deep : shade);
    }
  // 잎 반짝임 몇 점
  for (const [ux, uy] of <[number, number][]>[
    [-0.4, -0.6],
    [-0.1, -0.75],
    [-0.6, -0.2],
    [0.2, -0.55],
  ])
    p.set(Math.round(k.cx + ux * k.rx), Math.round(k.cy + uy * k.ry), LEAF.hi);
}

function trunk(p: PixelBuf, k: (typeof CANOPY)[1]) {
  const x0 = 24 - Math.floor(k.trunkW / 2);
  p.rect(x0, k.trunkTop, k.trunkW, 63 - k.trunkTop, BARK.base);
  p.rect(x0, k.trunkTop, 1, 63 - k.trunkTop, BARK.light);
  p.rect(x0 + k.trunkW - 1, k.trunkTop, 1, 63 - k.trunkTop, BARK.dark);
  // 뿌리
  p.rect(x0 - 2, 61, k.trunkW + 4, 2, BARK.base);
  p.set(x0 - 3, 62, BARK.dark);
  p.set(x0 + k.trunkW + 2, 62, BARK.dark);
  // 그림자
  p.rect(x0 - 6, 63, k.trunkW + 12, 1, '#00000033');
}

/** 씨앗 자리: 흙 둔덕 + 새싹 + 작은 말뚝에 매단 등불 하나 */
function seedling(p: PixelBuf, lit: boolean) {
  p.rect(16, 60, 16, 3, '#7a5a3a');
  p.rect(18, 59, 12, 1, '#8a6a46');
  p.rect(14, 63, 20, 1, '#00000033');
  p.rect(23, 53, 1, 6, '#4f8a3c');
  p.rect(20, 52, 3, 2, LEAF.light);
  p.rect(24, 51, 3, 2, LEAF.base);
  p.set(21, 52, LEAF.hi);
  // 말뚝 + 가로대
  p.rect(30, 48, 1, 12, BARK.base);
  p.rect(28, 48, 4, 1, BARK.dark);
  lantern(p, 30, 56, lit);
}

/** 나무 그림 (finished = 마친 사람 수) */
export function drawLanternTree(finished: number): PixelBuf {
  const p = new PixelBuf(LANTERN_TREE_W, LANTERN_TREE_H);
  const stage = lanternTreeStage(finished);
  if (stage === 0) {
    seedling(p, false);
    return p;
  }
  const k = CANOPY[stage];
  trunk(p, k);
  canopy(p, k);
  const lit = Math.min(finished, LANTERN_SLOTS[stage]);
  lanternSpots(stage).forEach(([x, y], i) => lantern(p, x, y, i < lit));
  return p;
}

/** 계절 등불 (마을 이야기 3부를 마친 사람 수, 최대 SEASON_LANTERN_MAX): 잎 둥치 아래 가장자리에 매단 자리 (그림 안 px, 등불 위 고리) */
export const SEASON_LANTERN_MAX = 8;
export function seasonLanternSpots(stage: 0 | 1 | 2 | 3): [number, number][] {
  if (stage === 0) return [];
  const k = CANOPY[stage];
  const us = [-0.15, 0.2, -0.5, 0.55, -0.78, 0.8, 0.02, 0.38];
  return us.map((u) => [
    Math.round(k.cx + u * k.rx),
    Math.round(k.cy + k.ry * Math.sqrt(1 - u * u) * 0.88),
  ]);
}

/** 계절 등불 색 (봄 연분홍·여름 물빛·가을 호박색·겨울 눈빛) */
export const SEASON_LAMP_COLORS: Record<string, { body: string; edge: string; glow: string }> = {
  spring: { body: '#f4a6c0', edge: '#c8708e', glow: '#ffe0ea' },
  summer: { body: '#7cc4e4', edge: '#3e8ab0', glow: '#d8f4ff' },
  autumn: { body: '#f0a040', edge: '#b8661e', glow: '#ffe0a0' },
  winter: { body: '#eef4fa', edge: '#9ab0c8', glow: '#ffffff' },
};

/** 계절 등불 하나 (5×7, 위 가운데가 고리) */
export function drawSeasonLamp(season: string): PixelBuf {
  const c = SEASON_LAMP_COLORS[season] ?? SEASON_LAMP_COLORS.spring!;
  const p = new PixelBuf(5, 7);
  p.set(2, 0, '#3a2a1a');
  p.rect(1, 1, 3, 1, '#4a3a2a');
  p.rect(0, 2, 5, 4, c.edge);
  p.rect(1, 2, 3, 4, c.body);
  p.set(2, 3, c.glow);
  p.rect(1, 6, 3, 1, '#4a3a2a');
  return p;
}

/** 잎등 하나 (8×10, 잎 모양 종이 등 + 안쪽 작은 불) — frame 1은 불이 조금 더 밝음 (깜빡임) */
export function drawLeafLamp(paper: string, fire: string, frame: 0 | 1): PixelBuf {
  const p = new PixelBuf(8, 10);
  const edge = '#00000033';
  // 잎 모양: 위가 뾰족, 가운데가 넓음
  const rows: [number, number][] = [
    [3, 4],
    [2, 5],
    [1, 6],
    [1, 6],
    [0, 7],
    [0, 7],
    [1, 6],
    [1, 6],
    [2, 5],
  ];
  rows.forEach(([a, b], y) => {
    for (let x = a; x <= b; x++) p.set(x, y, x === a || x === b ? edge : paper);
  });
  // 잎맥 (가운데 줄)
  for (let y = 1; y < 8; y++) p.set(y % 2 ? 3 : 4, y, '#ffffff55');
  // 안쪽 불
  p.rect(3, 4, 2, 2, fire);
  if (frame === 1) {
    p.set(2, 4, fire + '99');
    p.set(5, 5, fire + '99');
  }
  // 아래 꼭지
  p.set(3, 9, '#6a4a30');
  return p;
}
