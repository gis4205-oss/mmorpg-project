// 큰 나무 (trees.png): 맵의 나무 밑동(TREE_TRUNK) 칸마다 세우는 3칸 폭 그림.
// 한 칸 48×64 — 맨 아래 16줄이 밑동 칸, 잎 덩어리는 위로 3칸까지. 열 = 모양 4가지, 줄 = 봄·여름·가을·눈
// (client src/world/treeView.ts의 TREE_LOOKS와 같은 순서), 마지막 줄 0칸 = 나무 그늘 (땅에 깔림, 오른쪽 아래로 치우침)
import { Pixels, bayer } from './pixels.mjs';
import { C, TREE } from './palette.mjs';

export const TREE_W = 48;
export const TREE_H = 64;
export const TREE_VARIANTS = 4;
/** 줄 순서 — treeView.ts TREE_LOOKS */
export const TREE_LOOK_ROWS = ['spring', 'summer', 'autumn', 'snow'];

const hash = (a, b, s) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** 칸 크기 cell의 부드러운 잡음 0~1 */
const vnoise = (x, y, cell, s) => {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const fx = x / cell - gx;
  const fy = y / cell - gy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(gx, gy, s);
  const b = hash(gx + 1, gy, s);
  const c = hash(gx, gy + 1, s);
  const d = hash(gx + 1, gy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

/** 실수 단계 → 정수 단계: 소수 부분이 4×4 문턱보다 크면 한 단계 위 (lo~hi로 자름) */
export function ditherLevel(sf, x, y, lo, hi) {
  const base = Math.floor(sf);
  const s = base + (sf - base > bayer(x, y) ? 1 : 0);
  return Math.max(lo, Math.min(hi, s));
}

/** 모양 하나: 잎 덩어리 원들 (중심 x, y, 반지름) — 모양마다 조금씩 다름 */
function blobs(variant) {
  const base = [
    [24, 24, 15],
    [12, 30, 9],
    [36, 30, 9],
    [24, 12, 10],
    [14, 18, 8],
    [34, 18, 8],
    [24, 33, 9],
  ];
  // 모양 2·3은 조금 키가 크고 홀쭉하게, 1은 둥글넓적하게
  const tall = variant === 2 ? -3 : variant === 3 ? -2 : 0;
  const wide = variant === 1 ? 1 : variant === 3 ? -1 : 0;
  return base.map(([x, y, r], i) => [
    x + Math.round((hash(variant, i, 30) - 0.5) * 4) + (x < 24 ? -wide : x > 24 ? wide : 0),
    y + Math.round((hash(i, variant, 31) - 0.5) * 3) + (y < 20 ? tall : 0),
    r,
  ]);
}

/** 나무 한 그루를 (ox, oy)에 그림 */
function drawTree(p, ox, oy, variant, look) {
  const leaf = look === 'autumn' ? TREE.autumn : TREE.leaf;
  const one = new Pixels(TREE_W, TREE_H);
  // 줄기: 아래로 갈수록 넓어지고 뿌리가 벌어짐. 왼쪽이 밝음 — 단계 사이는 4×4 점찍기로 섞음 (ART_STYLE 1장)
  for (let y = 34; y < 62; y++) {
    const half = y > 56 ? 3 + Math.floor((y - 56) * 0.8) : 3;
    for (let x = 24 - half; x < 24 + half; x++) {
      // 0 = 왼쪽 끝(빛) ~ 1 = 오른쪽 끝(그늘)
      const u = (x - (24 - half) + 0.5) / (half * 2);
      let sf = 3.3 - u * 3.6;
      // 잎 바로 아래는 그늘 (위 4줄에서 점점 밝아짐)
      if (y < 39) sf -= (39 - y) * 0.35;
      // 땅에 닿는 뿌리 끝도 조금 어둡게
      if (y > 59) sf -= 0.5;
      let s = ditherLevel(sf, x, y, 0, 3);
      if ((y * 5 + x * 3 + variant) % 9 === 0 && s > 0) s--; // 나무껍질 결
      one.set(x, y, TREE.trunk[s]);
    }
  }
  // 잎: 원마다 왼쪽 위에서 빛이 오는 둥근 음영 (lambert) + 잡음 얼룩
  const bs = blobs(variant);
  const leafMask = new Uint8Array(TREE_W * 48);
  /** 덩어리 윗가장자리: 1 바깥 줄 · 2 안쪽 */
  const rim = new Uint8Array(TREE_W * 48);
  for (let y = 0; y < 48; y++)
    for (let x = 0; x < TREE_W; x++) {
      let best = null;
      let bv = -1;
      for (const b of bs) {
        const v = b[2] - Math.hypot(x + 0.5 - b[0], y + 0.5 - b[1]);
        if (v > bv) {
          bv = v;
          best = b;
        }
      }
      if (bv < 0) continue;
      const nx = (x + 0.5 - best[0]) / best[2];
      const ny = (y + 0.5 - best[1]) / best[2];
      const lam = -(nx * 0.62 + ny * 0.78);
      let sf = 3 + lam * 1.8 + (vnoise(x + variant * 9, y, 3, 32) - 0.5) * 1.3;
      // 덩어리 아래 가장자리는 한 단계 어둡게 (겹친 잎 그늘)
      if (bv < 1.4 && ny > 0.2) sf--;
      if (bv < 3 && ny > 0.5) sf--;
      // 잎 덩어리 전체가 아래로 갈수록 그늘 (30줄부터 점점, 40줄 아래는 한 단계 넘게)
      if (y > 30) sf -= Math.min(1.4, (y - 30) * 0.12);
      // 단계 사이는 반올림 대신 점찍기 — 둥근 음영이 계단 없이 이어짐
      one.set(x, y, leaf[ditherLevel(sf, x, y, 1, 5)]);
      leafMask[y * TREE_W + x] = 1;
      // 덩어리마다 윗가장자리 (눈이 쌓이는 곳)
      if (ny < -0.4 && bv < 2.6 + (vnoise(x, y, 4, 39) > 0.5 ? 0.9 : 0))
        rim[y * TREE_W + x] = bv < 0.9 ? 1 : 2;
    }
  const on = (x, y) => x >= 0 && y >= 0 && x < TREE_W && y < 48 && leafMask[y * TREE_W + x] === 1;
  // 잎 무늬: 작은 그늘 호 + 위쪽 빛 한 점
  for (let i = 0; i < 30; i++) {
    const x = 5 + Math.floor(hash(variant, i, 33) * 38);
    const y = 4 + Math.floor(hash(i, variant, 34) * 36);
    if (!on(x, y) || !on(x + 2, y) || !on(x + 1, y - 1)) continue;
    one.set(x, y, leaf[1]);
    one.set(x + 1, y + 1, leaf[1]);
    one.set(x + 2, y, leaf[1]);
    one.set(x + 1, y - 1, leaf[y < 24 ? 5 : 4]);
  }
  // 봄: 분홍 꽃 / 여름 모양 0·2: 빨간 열매 몇 알
  if (look === 'spring')
    for (let i = 0; i < 16; i++) {
      const x = 6 + Math.floor(hash(variant, i, 35) * 36);
      const y = 5 + Math.floor(hash(i, variant, 36) * 32);
      if (!on(x, y) || !on(x, y - 1)) continue;
      one.set(x, y, TREE.blossom[0]);
      one.set(x, y - 1, TREE.blossom[1]);
      if (on(x + 1, y)) one.set(x + 1, y, TREE.blossom[2]);
    }
  if (look === 'summer' && variant % 2 === 0)
    for (let i = 0; i < 6; i++) {
      const x = 8 + Math.floor(hash(variant, i, 37) * 32);
      const y = 10 + Math.floor(hash(i, variant, 38) * 24);
      if (!on(x, y) || !on(x + 1, y + 1)) continue;
      one.set(x, y, C.red);
      one.set(x + 1, y, TREE.berry);
      one.set(x, y + 1, TREE.berry);
    }
  // 눈: 덩어리마다 윗가장자리에 눈 모자 (아래쪽 그늘진 덩어리는 조금만)
  if (look === 'snow')
    for (let y = 0; y < 44; y++)
      for (let x = 0; x < TREE_W; x++) {
        const r = rim[y * TREE_W + x];
        if (!r || (y > 30 && r === 2)) continue;
        const below = rim[(y + 1) * TREE_W + x];
        one.set(x, y, r === 1 ? C.snowLight : below ? C.snow : C.snowShade);
      }
  // 잎·줄기 각각 진한 색 외곽선 (ART_STYLE 1장: 순수 검정은 쓰지 않음)
  one.outline(0, 0, TREE_W, TREE_H, look === 'autumn' ? TREE.autumnInk : TREE.ink);
  p.blit(one, ox, oy);
}

/** 나무 그늘: 잎 덩어리 아래 납작한 타원 두 겹 (빛이 왼쪽 위라 오른쪽 아래로) */
function drawShadow(p, ox, oy) {
  for (let y = 0; y < TREE_H; y++)
    for (let x = 0; x < TREE_W; x++) {
      const d = ((x + 0.5 - 27) / 19) ** 2 + ((y + 0.5 - 59) / 6) ** 2;
      if (d <= 0.55) p.set(ox + x, oy + y, TREE.shadow[1]);
      else if (d <= 1) p.set(ox + x, oy + y, TREE.shadow[0]);
    }
}

export function buildTrees() {
  const p = new Pixels(TREE_W * TREE_VARIANTS, TREE_H * (TREE_LOOK_ROWS.length + 1));
  TREE_LOOK_ROWS.forEach((look, row) => {
    for (let v = 0; v < TREE_VARIANTS; v++) drawTree(p, v * TREE_W, row * TREE_H, v, look);
  });
  drawShadow(p, 0, TREE_LOOK_ROWS.length * TREE_H);
  return p;
}
