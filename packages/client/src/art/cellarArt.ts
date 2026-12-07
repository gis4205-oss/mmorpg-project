// 지하 그림 (집 4단계 — shared houseLevel.ts CELLAR_*): 서늘한 돌방의 돌벽·돌바닥, 위로 오르는 사다리, 거실 바닥 문.
// 맵 타일·충돌은 그대로, 화면만 덮음 (world/atticView.ts가 놓음). 집 안 나무색과 같은 갈색 + 푸르스름한 돌
import { PixelBuf } from './character.ts';
import { hash01 } from './houseArt.ts';

const T = 16;
const STONE = {
  light: '#a9b0b8',
  base: '#8a929c',
  dark: '#6c737d',
  deep: '#4f555e',
  line: '#3a3f47',
};
const MOSS = '#6f9a62';
const WOOD = {
  light: '#cba076',
  base: '#b0825a',
  dark: '#86603f',
  deep: '#6a4a30',
  line: '#4e3522',
};
const DARK = { hole: '#1f1712', mid: '#2e2219', edge: '#3f2f22' };

/** 지하 안쪽 열 수 (shared CELLAR_AREA 안쪽) */
export const CELLAR_COLS = 16;
/** 지하 바닥 줄 수 */
export const CELLAR_FLOOR_ROWS = 7;

/** 지하 돌벽: 안쪽 16칸 × 벽 2줄 — 엇갈린 돌덩이 + 위 들보 + 작은 환기창 + 이끼 */
export function drawCellarWall(): PixelBuf {
  const w = CELLAR_COLS * T;
  const h = 2 * T;
  const p = new PixelBuf(w, h);
  // 돌덩이 (줄 높이 7px, 줄마다 엇갈림)
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / 7);
    const off = row % 2 ? 6 : 0;
    for (let x = 0; x < w; x++) {
      const bx = Math.floor((x + off) / 12);
      const seamX = (x + off) % 12 === 0;
      const seamY = y % 7 === 0;
      const v = hash01(bx, row, 11);
      const base = v < 0.3 ? STONE.dark : v < 0.75 ? STONE.base : STONE.light;
      p.set(
        x,
        y,
        seamX || seamY ? STONE.line : (x + off) % 12 === 1 || y % 7 === 1 ? STONE.light : base,
      );
    }
  }
  // 위 들보 + 아래 걸레돌
  p.rect(0, 0, w, 4, WOOD.deep);
  p.rect(0, 4, w, 1, WOOD.line);
  for (const x of [40, 120, w - 40]) p.rect(x, 0, 4, 4, WOOD.dark);
  p.rect(0, h - 2, w, 2, STONE.deep);
  // 양쪽 작은 환기창 (철창 세 줄, 바깥 빛 — 가운데는 사다리 구멍이라 비움)
  for (const cx of [Math.round(w * 0.22), Math.round(w * 0.8)]) {
    p.rect(cx - 10, 8, 20, 9, STONE.line);
    p.rect(cx - 9, 9, 18, 7, '#cfe4ea');
    p.rect(cx - 9, 9, 18, 2, '#eef8fa');
    for (const x of [cx - 5, cx, cx + 5]) p.rect(x - 1, 9, 2, 7, STONE.deep);
  }
  // 이끼 몇 점
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(hash01(i, 3, 5) * w);
    const y = 20 + Math.floor(hash01(i, 4, 5) * 10);
    p.set(x, y, MOSS);
    if (hash01(i, 6, 5) < 0.5) p.set(x + 1, y, MOSS);
  }
  return p;
}

/** 지하 돌바닥: 안쪽 16칸 × 7줄 — 큰 판석, 이음매 어둡게 */
export function drawCellarFloor(): PixelBuf {
  const w = CELLAR_COLS * T;
  const h = CELLAR_FLOOR_ROWS * T;
  const p = new PixelBuf(w, h);
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / 16);
    const off = row % 2 ? 8 : 0;
    for (let x = 0; x < w; x++) {
      const bx = Math.floor((x + off) / 20);
      const seam = (x + off) % 20 === 0 || y % 16 === 0;
      const v = hash01(bx, row, 21);
      const base = v < 0.35 ? '#7f868f' : v < 0.8 ? '#8d949c' : '#9aa1a8';
      const grit = hash01(x, y, 23) < 0.04;
      p.set(x, y, seam ? STONE.dark : grit ? STONE.dark : base);
    }
  }
  return p;
}

/** 지하 사다리: 2칸 × 3줄 (벽 두 줄을 타고 올라가는 구멍 + 바닥 한 줄) */
export const LADDER_W = 2 * T;
export const LADDER_H = 3 * T;

export function drawCellarLadder(): PixelBuf {
  const w = LADDER_W;
  const h = LADDER_H;
  const p = new PixelBuf(w, h);
  // 위쪽 어두운 구멍 (천장 너머 거실)
  for (let y = 0; y < 2 * T; y++)
    for (let x = 2; x < w - 2; x++) {
      const k = y / (2 * T);
      p.set(x, y, k < 0.4 ? DARK.hole : k < 0.75 ? DARK.mid : DARK.edge);
    }
  p.rect(0, 0, 2, 2 * T, STONE.line);
  p.rect(w - 2, 0, 2, 2 * T, STONE.line);
  // 기둥 둘 + 가로대
  for (let y = 0; y < h - 2; y++) {
    const f = y < 12 ? 0.6 : 1;
    p.set(8, y, f < 1 ? WOOD.deep : WOOD.dark);
    p.set(9, y, f < 1 ? WOOD.dark : WOOD.base);
    p.set(w - 10, y, f < 1 ? WOOD.deep : WOOD.dark);
    p.set(w - 9, y, f < 1 ? WOOD.dark : WOOD.base);
  }
  for (let y = 4; y < h - 4; y += 6) {
    p.rect(10, y, w - 20, 2, y < 12 ? WOOD.dark : WOOD.light);
    p.rect(10, y + 2, w - 20, 1, WOOD.line);
  }
  // 바닥 그림자
  p.rect(6, h - 2, w - 12, 2, '#00000044');
  return p;
}

/** 거실 바닥 문 (지하로): 2칸 × 1줄 — 나무 뚜껑을 열어 둔 구멍 + 사다리 끝 */
export const TRAPDOOR_W = 2 * T;
export const TRAPDOOR_H = T;

export function drawTrapdoor(): PixelBuf {
  const w = TRAPDOOR_W;
  const h = TRAPDOOR_H;
  const p = new PixelBuf(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) p.set(x, y, y < 4 ? DARK.edge : y < 9 ? DARK.mid : DARK.hole);
  // 돌 테
  p.rect(0, 0, w, 2, STONE.dark);
  p.rect(0, 0, w, 1, STONE.light);
  p.rect(0, 0, 2, h, STONE.dark);
  p.rect(w - 2, 0, 2, h, STONE.dark);
  p.rect(0, h - 1, w, 1, STONE.line);
  // 사다리 끝
  for (let y = 2; y < h - 1; y++) {
    p.set(9, y, WOOD.base);
    p.set(w - 10, y, WOOD.base);
  }
  for (const y of [5, 10]) for (let x = 10; x < w - 10; x++) p.set(x, y, WOOD.light);
  return p;
}
