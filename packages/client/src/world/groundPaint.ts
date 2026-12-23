// 땅 칠하기: 바깥 맵의 풀밭·길·광장·모래·물을 칸 그림(16×16 되풀이) 대신 픽셀마다 칠함 (docs/ART_STYLE.md 6장).
// 맵 파일은 그대로 두고 바닥·장식 레이어를 보고 자동으로 계산 → 어느 맵이든 같은 규칙 (mapDressing.ts와 같은 방식).
// - 풀밭: 몇 칸 크기의 밝고 어두운 덩어리(5단계), 풀잎 자국·꽃무리·풀포기
// - 풀·길·모래 경계는 구불구불 (최대 3px). 물·광장은 칸 경계 그대로 — 걸을 수 있는 곳(충돌)·얼음 칸과 맞게
// - 길 가장자리는 풀이 살짝 덮고 그 아래 그늘, 길에는 돌멩이, 광장은 엇갈린 돌, 물은 깊이에 따라 색과 물가 거품
// 바닥 레이어(-3) 바로 위(-2.9)에 그림 한 장으로. 칠하지 않는 칸(밭흙·집 안 바닥 등)은 투명이라 타일이 그대로 보임
import type Phaser from 'phaser';
import { mapLayer, type Season, type TiledMap } from '@mmo/shared';
import { TILE } from './mapDressing.ts';
import { ditherBands, ditherStep, hash, noiseRow, rand01 } from './noise.ts';

type RGB = readonly [number, number, number];

/** 땅 색 5단계 (scripts/lib/palette.mjs의 GROUND와 같음, test/groundPaint.test.ts가 확인) */
export const GROUND_HEX = {
  grass: ['#4f8346', '#6a9c58', '#7fb069', '#93c47d', '#acd690'],
  path: ['#b08d5f', '#c6a676', '#d9bd8f', '#e6cfa6', '#f1e0bf'],
  stone: ['#8c8373', '#aea594', '#cfc7b8', '#e2dccf', '#efeae0'],
  sand: ['#c9b07a', '#dcc68b', '#eedca4', '#f6e9c2'],
  water: ['#336f9c', '#3f85b3', '#4a93bb', '#5aaad0', '#8fd0e8', '#c6ecf5', '#eef9fc'],
  flower: ['#fbf6ea', '#ffe38a', '#f4b6c8', '#b9a6e8', '#d95b4b'],
} as const;

const toRgb = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const pal = (list: readonly string[]) => list.map(toRgb);

/**
 * 계절 풀밭 색 (어두움 → 밝음 5단계). 여름은 GROUND_HEX 그대로.
 * 가을도 초록 기가 남은 금빛 — 계절마다 바뀌는 땅 장식(scatter.ts)·키 큰 풀(mapLife.ts)이 튀지 않게
 */
export const SEASON_GRASS_HEX: Record<Season, readonly string[]> = {
  spring: ['#4b8a4a', '#64a35b', '#7cba6a', '#97cd7c', '#b6e298'],
  summer: GROUND_HEX.grass,
  autumn: ['#6a6e37', '#878945', '#a59d52', '#bfb062', '#d6c47b'],
  winter: ['#566b55', '#6b8166', '#809579', '#95a88c', '#aebda5'],
};
/** 계절 꽃무리 색 ([1]이 가운데, 꽃잎은 [0]·[2]·[3]). 가을은 꽃 대신 낙엽 더미, 겨울은 서리꽃 */
export const SEASON_FLOWER_HEX: Record<Season, readonly string[]> = {
  spring: ['#fff8f0', '#ffe38a', '#f7a8c4', '#fbd0de', '#d95b4b'],
  summer: GROUND_HEX.flower,
  autumn: ['#e3a03f', '#a8562c', '#d1683a', '#c9883a', '#b84a2e'],
  winter: ['#f3f6f8', '#dfe7ec', '#e9eef2', '#d5dee6', '#c9d3dc'],
};
/** 풀 칸에 꽃무리가 생기는 몫 (꽃 칸은 FLOWER_TILE_COUNT개) */
export const SEASON_FLOWER_CHANCE: Record<Season, number> = {
  spring: 0.14,
  summer: 0.06,
  autumn: 0.03,
  winter: 0,
};
export const FLOWER_TILE_COUNT: Record<Season, number> = {
  spring: 6,
  summer: 5,
  autumn: 3,
  winter: 2,
};
/** 가을 낙엽 색 (풀 칸 LEAF_CHANCE 몫에 2~4장) */
export const LEAF_HEX = ['#d9823b', '#c4532f', '#e0a843', '#9c4a2a'] as const;
export const LEAF_CHANCE = 0.35;

const palette = (season: Season) => ({
  grass: pal(SEASON_GRASS_HEX[season]),
  path: pal(GROUND_HEX.path),
  stone: pal(GROUND_HEX.stone),
  sand: pal(GROUND_HEX.sand),
  water: pal(GROUND_HEX.water),
  flower: pal(SEASON_FLOWER_HEX[season]),
});
const LEAVES = pal(LEAF_HEX);

/** 픽셀마다 칠한 땅 종류 (0 = 칠하지 않음 → 타일이 보임) */
/** 광장 돌 너비 (줄눈 포함 px) — 섞어 깔아서 줄눈이 줄마다 다른 자리에 */
export const PLAZA_STONE_W = [6, 7, 8, 8, 9, 10] as const;

/**
 * 광장 돌 한 줄 깔기 (5px 줄마다): 픽셀 x마다 돌 번호·돌 안 x(0이 줄눈)·돌 너비.
 * 줄마다 시작을 0~7px 밀고 너비를 PLAZA_STONE_W에서 골라 이어 붙임 (맵마다 늘 같음)
 */
export function layPlazaStones(
  row: number,
  id: Int32Array,
  lx: Uint8Array,
  width: Uint8Array,
): void {
  const W = id.length;
  let n = row * 1000;
  let x = -Math.floor(rand01(row, 0, 26) * 8);
  while (x < W) {
    const w = PLAZA_STONE_W[Math.floor(rand01(n, row, 27) * PLAZA_STONE_W.length)]!;
    for (let i = Math.max(0, -x); i < w && x + i < W; i++) {
      id[x + i] = n;
      lx[x + i] = i;
      width[x + i] = w;
    }
    x += w;
    n++;
  }
}

export const KIND = { none: 0, grass: 1, path: 2, plaza: 3, water: 4, sand: 5 } as const;

/** 칠하지 않는 맵 (집 안·동굴은 타일 그대로 — 동굴 바닥은 광장 칸을 쓰지만 돌바닥이 아님) */
export const UNPAINTED_MAPS: readonly string[] = ['house', 'cave', 'cave2', 'cave3', 'shops'];

function kindOf(gid: number): number {
  switch (gid) {
    case TILE.GRASS:
    case TILE.GRASS_FLOWERS:
    case TILE.GRASS_TUFT:
      return KIND.grass;
    case TILE.PATH:
      return KIND.path;
    case TILE.PLAZA:
      return KIND.plaza;
    case TILE.WATER:
      return KIND.water;
    case TILE.SAND:
      return KIND.sand;
    default:
      return KIND.none;
  }
}

/** 경계가 흔들리는 최대 거리(px) */
export const WOBBLE_PX = 3;
/** 물가 모서리를 둥글리는 반지름(px) */
export const ROUND_PX = 5;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;
/** 물가에서 이만큼(px) 떨어지면 가장 깊은 색 */
const DEEP_PX = 10;
/** 젖은 모래 바깥 한 줄에 젖은 점이 찍히는 몫 */
const WET_FRINGE = 0.3;

/** 물가에서 d px 떨어진 물의 색 단계 (4 얕음 → 2, 단계 사이 소수는 점찍기로 섞음) */
export const waterLevel = (d: number) => Math.max(2, Math.min(4, 4.6 - d / 2.4));

export interface GroundPaint {
  width: number;
  height: number;
  /** 한 픽셀에 RGBA 4바이트. 칠하지 않은 곳은 투명 */
  rgba: Uint8ClampedArray;
  /** 픽셀마다 KIND */
  kinds: Uint8Array;
  /** 바닥 칸을 빈틈없이 칠했는지 (그러면 아래 타일 그림은 보이지 않음 — 굽지 않아도 됨) */
  covers: boolean;
  /** 칠한 계절 (풀·꽃 색) */
  season: Season;
}

/** 맵을 보고 땅을 픽셀로 칠함 (그리지 않음, 테스트용으로 따로). 맵마다 늘 같은 그림 */
export function paintGround(
  map: TiledMap,
  tileSize: number,
  season: Season = 'summer',
): GroundPaint {
  const P = palette(season);
  const { width: mw, height: mh } = map;
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  const W = mw * tileSize;
  const H = mh * tileSize;
  // 칸마다 땅 종류, 픽셀 x → 칸 x (나눗셈을 픽셀마다 하지 않게)
  const tk = new Uint8Array(mw * mh);
  for (let i = 0; i < mw * mh; i++) tk[i] = kindOf(ground[i] ?? 0);
  const colOf = new Int32Array(W);
  for (let x = 0; x < W; x++) colOf[x] = Math.floor(x / tileSize);
  const tileKind = (px: number, py: number) =>
    px < 0 || py < 0 || px >= W || py >= H
      ? KIND.none
      : tk[Math.floor(py / tileSize) * mw + colOf[px]!]!;
  /** 칸 안에서 흔들리는 땅인지 (Set보다 빠르게) */
  const wobbly = (kind: number) => kind === KIND.grass || kind === KIND.path || kind === KIND.sand;

  // 1) 픽셀마다 땅 종류 (풀·길·모래끼리는 경계를 잡음으로 흔듦)
  const K = new Uint8Array(W * H);
  /** 한 줄 잡음 (seed마다 한 줄씩 재사용) */
  const rows = new Map<number, Float32Array>();
  const noise = (y: number, cell: number, seed: number) => {
    let r = rows.get(seed);
    if (!r) rows.set(seed, (r = new Float32Array(W)));
    noiseRow(r, y, cell, seed);
    return r;
  };
  for (let y = 0; y < H; y++) {
    const nx = noise(y, 6, 21);
    const ny = noise(y, 6, 22);
    const rowBase = Math.floor(y / tileSize) * mw;
    for (let x = 0; x < W; x++) {
      let k: number = tk[rowBase + colOf[x]!]!;
      if (wobbly(k)) {
        const ox = Math.round((nx[x]! - 0.5) * 2 * WOBBLE_PX);
        const oy = Math.round((ny[x]! - 0.5) * 2 * WOBBLE_PX);
        const k2 = tileKind(x + ox, y + oy);
        if (wobbly(k2)) k = k2;
      }
      K[y * W + x] = k;
    }
  }
  // 물가 모서리 둥글게: 물 칸의 튀어나온 모서리는 땅으로, 땅 칸이 물로 튀어나온 모서리는 물로
  // (칸 계단이 덜 보이게. 걷는 곳과는 모서리 몇 픽셀만 다름 — 맵 밖 쪽 모서리는 그대로)
  const tileAt = (tx: number, ty: number) =>
    tx < 0 || ty < 0 || tx >= mw || ty >= mh ? -1 : tk[ty * mw + tx]!;
  const R = ROUND_PX;
  for (let ty = 0; ty < mh; ty++)
    for (let tx = 0; tx < mw; tx++) {
      const own = tk[ty * mw + tx]!;
      if (own === KIND.none) continue;
      const isWater = own === KIND.water;
      for (const [cx, cy] of CORNERS) {
        const nh = tileAt(tx + cx, ty);
        const nv = tileAt(tx, ty + cy);
        if (nh < 0 || nv < 0 || nh === KIND.none || nv === KIND.none) continue;
        if ((nh === KIND.water) === isWater || (nv === KIND.water) === isWater) continue;
        const other = isWater ? nh : KIND.water;
        for (let j = 0; j < R; j++)
          for (let i = 0; i < R; i++) {
            if ((R - i - 0.5) ** 2 + (R - j - 0.5) ** 2 <= R * R) continue;
            const x = cx < 0 ? tx * tileSize + i : (tx + 1) * tileSize - 1 - i;
            const y = cy < 0 ? ty * tileSize + j : (ty + 1) * tileSize - 1 - j;
            K[y * W + x] = other;
          }
      }
    }
  const k = (x: number, y: number) =>
    x < 0 || y < 0 || x >= W || y >= H ? KIND.none : K[y * W + x]!;

  // 2) 물 깊이: 물이 아닌 땅까지 거리 (맵 밖은 바다가 이어진다고 봄). 두 번 훑는 거리 변환
  const depth = new Float32Array(W * H);
  const BIG = 1e6;
  for (let i = 0; i < W * H; i++) depth[i] = K[i] === KIND.water ? BIG : 0;
  const relax = (x: number, y: number, dx: number, dy: number, cost: number) => {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) return;
    const i = y * W + x;
    const v = depth[ny * W + nx]! + cost;
    if (v < depth[i]!) depth[i] = v;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (K[y * W + x] !== KIND.water) continue;
      relax(x, y, -1, 0, 1);
      relax(x, y, 0, -1, 1);
      relax(x, y, -1, -1, 1.414);
      relax(x, y, 1, -1, 1.414);
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      if (K[y * W + x] !== KIND.water) continue;
      relax(x, y, 1, 0, 1);
      relax(x, y, 0, 1, 1);
      relax(x, y, 1, 1, 1.414);
      relax(x, y, -1, 1, 1.414);
    }
  /** 위아래·양옆으로 가장 가까운 물까지 (1~max px, 없으면 Infinity) */
  const waterGap = (x: number, y: number, max: number) => {
    for (let r = 1; r <= max; r++)
      if (
        k(x + r, y) === KIND.water ||
        k(x - r, y) === KIND.water ||
        k(x, y + r) === KIND.water ||
        k(x, y - r) === KIND.water
      )
        return r;
    return Infinity;
  };

  const rgba = new Uint8ClampedArray(W * H * 4);
  const set = (x: number, y: number, c: RGB) => {
    if (x < 0 || y < 0 || x >= W || y >= H || K[y * W + x] === KIND.none) return;
    const o = (y * W + x) * 4;
    rgba[o] = c[0];
    rgba[o + 1] = c[1];
    rgba[o + 2] = c[2];
    rgba[o + 3] = 255;
  };
  /** 그늘: 색을 어둡게 (푸른 기를 조금 남김) */
  const dark = (x: number, y: number, f: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H || K[y * W + x] === KIND.none) return;
    const o = (y * W + x) * 4;
    rgba[o] = rgba[o]! * f;
    rgba[o + 1] = rgba[o + 1]! * f;
    rgba[o + 2] = rgba[o + 2]! * Math.min(1, f * 1.04);
  };
  /** 그 픽셀이 이 땅 종류일 때만 칠함 (풀잎·꽃·풀포기·돌멩이가 옆 땅이나 물에 번지지 않게) */
  const setOn = (x: number, y: number, kind: number, c: RGB) => {
    if (k(x, y) === kind) set(x, y, c);
  };
  const darkOn = (x: number, y: number, kind: number, f: number) => {
    if (k(x, y) === kind) dark(x, y, f);
  };
  const shade = (list: RGB[], i: number) => list[Math.max(0, Math.min(list.length - 1, i))]!;

  // 3) 바탕색 (잡음은 한 줄씩)
  const empty = new Float32Array(W);
  // 광장 돌 줄 (줄마다 한 번): 픽셀마다 돌 번호·돌 안 x·돌 너비
  const stoneId = new Int32Array(W);
  const stoneX = new Uint8Array(W);
  const stoneW = new Uint8Array(W);
  let stoneRow = -1;
  const layStones = (row: number) => layPlazaStones(row, stoneId, stoneX, stoneW);
  for (let y = 0; y < H; y++) {
    // 이 줄에 있는 땅 종류의 잡음만 계산
    let has = 0;
    for (let x = 0; x < W; x++) has |= 1 << K[y * W + x]!;
    const on = (kind: number) => (has & (1 << kind)) !== 0;
    const g1 = on(KIND.grass) ? noise(y, 14, 1) : empty;
    const g2 = on(KIND.grass) ? noise(y, 44, 2) : empty;
    const pathN = on(KIND.path) ? noise(y, 7, 4) : empty;
    const stoneN = on(KIND.plaza) ? noise(y, 3, 10) : empty;
    const mossN = on(KIND.plaza) ? noise(y, 26, 24) : empty;
    const wornN = on(KIND.plaza) ? noise(y, 40, 25) : empty;
    const sand1 = on(KIND.sand) ? noise(y, 8, 11) : empty;
    const sand2 = on(KIND.sand) ? noise(y, 20, 12) : empty;
    const deep = on(KIND.water) ? noise(y, 24, 30) : empty;
    const wave = on(KIND.water) ? noise(y, 16, 31) : empty;
    for (let x = 0; x < W; x++) {
      const t = K[y * W + x];
      if (t === KIND.grass) {
        // 몇 칸 크기의 밝고 어두운 덩어리. 덩어리 경계는 한 줄 바둑무늬로 섞음
        // 덩어리 경계는 4×4 점찍기로 섞어 계단 없이 (빽빽한 도트 5 — 다시 칠하기)
        const v = g1[x]! * 0.5 + g2[x]! * 0.5 + (rand01(x, y, 3) - 0.5) * 0.04;
        set(x, y, shade(P.grass, ditherBands(v, [0.3, 0.6, 0.8], 0.045, x, y, 1)));
      } else if (t === KIND.path) {
        const v = pathN[x]! * 0.85 + rand01(x, y, 5) * 0.15;
        set(x, y, shade(P.path, ditherBands(v, [0.35, 0.68], 0.07, x, y, 1)));
      } else if (t === KIND.plaza) {
        // 엇갈린 돌 (높이 5, 너비 6~10 — 줄마다 달라 16px마다 되풀이되는 무늬가 없게). 줄눈에 이끼
        const row = Math.floor(y / 5);
        if (row !== stoneRow) {
          stoneRow = row;
          layStones(row);
        }
        const bx = stoneId[x]!;
        const lx = stoneX[x]!;
        const sw = stoneW[x]!;
        const ly = y % 5;
        if (ly === 0 || lx === 0) {
          // 줄눈: 이끼 낀 곳(큰 얼룩)은 풀이 자주, 아니면 가끔
          const moss = mossN[x]! > 0.66 ? 0.35 : 0.03;
          set(x, y, rand01(x, y, 8) < moss ? P.grass[rand01(x, y, 6) < 0.3 ? 2 : 1]! : P.stone[1]!);
        } else {
          // 돌 한 장: 왼쪽 위에서 빛 — 위·왼쪽 모서리는 밝게, 아래·오른쪽은 그늘.
          // 돌마다 밝기가 조금씩 달라 그 사이는 점찍기로 (2 ~ 2.6단계), 가끔 금 간 돌
          const tone = rand01(bx, row, 9);
          let level = 2 + (tone < 0.25 ? 0.55 : tone < 0.6 ? 0.25 : 0) - (tone > 0.9 ? 0.4 : 0);
          // 많이 밟힌 곳(큰 얼룩)은 돌이 닳아 조금 밝음
          if (wornN[x]! > 0.6) level += 0.3;
          // 돌 안쪽도 왼쪽 위 → 오른쪽 아래로 아주 조금 어두워짐
          level -= ((lx - 1) / Math.max(1, sw - 2) + (ly - 1) / 3) * 0.25;
          let s = ditherStep(level, x, y);
          if (ly === 1 || lx === 1) s = Math.max(s, 3);
          if (ly === 1 && lx === 1) s = 4;
          if (ly === 4 || lx === sw - 1) s = Math.min(s, 1);
          if (stoneN[x]! < 0.12) s--;
          // 금: 몇 장에만 비스듬한 한 줄
          if (rand01(bx, row, 21) < 0.12 && ly >= 2 && ly <= 3 && lx === 2 + ly + (bx % 2)) s = 1;
          // 이끼 낀 곳의 돌 모서리에 이끼 점
          if (mossN[x]! > 0.72 && (ly === 4 || lx === 1) && rand01(x, y, 23) < 0.35)
            set(x, y, P.grass[1]!);
          else set(x, y, shade(P.stone, s));
        }
      } else if (t === KIND.sand) {
        // 물결 자국, 물가는 젖은 모래
        const sv = sand1[x]!;
        // 짙은 얼룩은 드물게, 둘레는 바둑무늬로 섞음
        // 짙은 얼룩 둘레·물결 자국은 4×4 점찍기로 (다시 칠하기 4 — 바둑무늬 대신)
        let s = ditherBands(sv, [0.245], 0.035, x, y, 1) === 2 ? 2 : 1;
        // 물결 자국: 가운데(진함)일수록 점이 빽빽 (세기 0~1을 4×4 점찍기로)
        const rip = Math.sin(x * 0.35 + y * 1.25 + sand2[x]! * 7);
        if (rip > 0.9 && ditherStep(Math.min(1, (rip - 0.9) / 0.08), x, y) === 1) s = 1;
        if (rand01(x, y, 13) < 0.01) s = 3;
        // 젖은 모래: 물이 닿는 폭이 2~4px로 구불구불, 그 바깥 한 줄만 드문드문 (반듯한 점선처럼 보이지 않게)
        const wet = 2 + Math.floor(sand2[x]! * 2.99);
        const gap = waterGap(x, y, wet + 1);
        if (gap <= wet || (gap === wet + 1 && rand01(x, y, 41) < WET_FRINGE)) s = 0;
        set(x, y, P.sand[s]!);
      } else if (t === KIND.water) {
        const d = depth[y * W + x]!;
        // 물가에서 멀어질수록 짙게: 단계 사이는 4×4 점찍기 (다시 칠하기 4 — 계단 띠 대신)
        let s = ditherStep(waterLevel(d), x, y);
        // 깊은 곳은 더 짙은 물결 그늘 (둘레는 점찍기)
        const dv = deep[x]!;
        if (d >= DEEP_PX && ditherStep(Math.max(0, Math.min(1, (0.31 - dv) / 0.07)), x, y) === 1)
          s = 1;
        // 멈춘 물결 줄 (밝은 선). 잡음으로 휘고 군데군데만 — 고르게 깔리면 빗금 무늬처럼 보여서
        const wv = wave[x]!;
        const w = Math.sin(x * 0.3 + y * 0.85 + wv * 6) + Math.sin(x * 0.13 - y * 0.5) * 0.8;
        if (w > 1.5 && wv > 0.45) s = Math.min(5, s + 2);
        // 약한 물결: 세기(1.25~1.5)에 따라 점 밀도가 늘어남
        else if (w > 1.25 && wv > 0.35 && ditherStep((w - 1.25) / 0.25, x, y) === 1)
          s = Math.min(5, s + 1);
        // 물가 거품 (끊긴 흰 선). 모래 물가는 움직이는 거품(shoreLife)이 흰 앞줄이라 한 단계 낮춤 — 흰 줄이 둘로 안 보이게
        if (d < 1.5) {
          const sandy = [1, 2].some(
            (r) =>
              k(x + r, y) === KIND.sand ||
              k(x - r, y) === KIND.sand ||
              k(x, y + r) === KIND.sand ||
              k(x, y - r) === KIND.sand,
          );
          s = Math.sin(x * 0.6 + y * 0.6) > 0.15 ? (sandy ? 5 : 6) : sandy ? 4 : 5;
        }
        set(x, y, P.water[s]!);
      }
    }
  }

  // 4) 풀 가장자리: 길·광장·모래 위로 풀이 살짝 덮고, 그 아래 그늘. 풀 쪽 윗가장자리는 빛
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const t = K[y * W + x];
      if (t === KIND.grass) {
        const up = k(x, y - 1);
        if ((up === KIND.path || up === KIND.plaza || up === KIND.sand) && rand01(x, y, 31) < 0.5)
          set(x, y, P.grass[3]!);
        continue;
      }
      if (t !== KIND.path && t !== KIND.plaza && t !== KIND.sand) continue;
      if (k(x, y - 1) === KIND.grass) {
        if (rand01(x, y, 14) < 0.55) set(x, y, P.grass[rand01(x, y, 15) < 0.5 ? 1 : 2]!);
        else dark(x, y, 0.8);
      } else if (k(x, y - 2) === KIND.grass) dark(x, y, 0.86);
      else if ((k(x - 1, y) === KIND.grass || k(x + 1, y) === KIND.grass) && rand01(x, y, 16) < 0.3)
        set(x, y, P.grass[1]!);
    }

  // 5) 풀잎 자국·돌멩이 (5px마다 한 번 굴려 봄)
  for (let cy = 0; cy < H; cy += 5)
    for (let cx = 0; cx < W; cx += 5) {
      const x = cx + Math.floor(rand01(cx, cy, 17) * 5);
      const y = cy + Math.floor(rand01(cx, cy, 18) * 5);
      const t = k(x, y);
      if (t === KIND.grass && rand01(cx, cy, 19) < 0.3 && k(x, y + 1) === KIND.grass) {
        setOn(x, y, KIND.grass, P.grass[0]!);
        setOn(x, y - 1, KIND.grass, P.grass[1]!);
        if (k(x + 1, y - 2) === KIND.grass) setOn(x + 1, y - 2, KIND.grass, P.grass[4]!);
      }
      if (t === KIND.path && rand01(cx, cy, 20) < 0.2 && k(x + 1, y + 1) === KIND.path) {
        setOn(x, y, KIND.path, P.path[4]!);
        setOn(x + 1, y, KIND.path, P.path[1]!);
        setOn(x, y + 1, KIND.path, P.path[1]!);
        setOn(x + 1, y + 1, KIND.path, P.path[0]!);
      }
    }

  // 6) 꽃무리 (꽃 칸은 다섯, 풀 칸 몇 곳은 셋)와 풀포기 (풀포기 칸과 풀 칸 몇 곳). 장식이 놓인 칸은 건너뜀
  const flowerAt = (x: number, y: number, c: RGB) => {
    setOn(x, y, KIND.grass, P.flower[1]!);
    setOn(x + 1, y, KIND.grass, c);
    setOn(x - 1, y, KIND.grass, c);
    setOn(x, y + 1, KIND.grass, c);
    setOn(x, y - 1, KIND.grass, c);
    setOn(x, y + 2, KIND.grass, P.grass[0]!);
  };
  const tuftAt = (x: number, y: number) => {
    // 가운데가 높은 풀포기 다섯 줄기 (빛은 왼쪽 위)
    const cols: [RGB, number][] = [
      [P.grass[0]!, 4],
      [P.grass[1]!, 6],
      [P.grass[3]!, 7],
      [P.grass[1]!, 5],
      [P.grass[0]!, 4],
    ];
    cols.forEach(([c, h], i) => {
      for (let j = 0; j < h; j++) setOn(x - 2 + i, y - j, KIND.grass, c);
    });
    setOn(x, y - 6, KIND.grass, P.grass[4]!);
    // 발밑 그늘
    darkOn(x - 2, y + 1, KIND.grass, 0.85);
    darkOn(x - 1, y + 1, KIND.grass, 0.85);
    darkOn(x, y + 1, KIND.grass, 0.85);
    darkOn(x + 1, y + 1, KIND.grass, 0.85);
  };
  const grassOnly = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) if (k(x + dx, y + dy) !== KIND.grass) return false;
    return true;
  };
  for (let ty = 0; ty < mh; ty++)
    for (let tx = 0; tx < mw; tx++) {
      const gid = ground[ty * mw + tx] ?? 0;
      if (kindOf(gid) !== KIND.grass || (decor[ty * mw + tx] ?? 0) !== 0) continue;
      const X = tx * tileSize;
      const Y = ty * tileSize;
      const n =
        gid === TILE.GRASS_FLOWERS
          ? FLOWER_TILE_COUNT[season]
          : rand01(tx, ty, 21) < SEASON_FLOWER_CHANCE[season]
            ? 3
            : 0;
      const col = P.flower[[0, 2, 3, 0][hash(tx, ty) % 4]!]!;
      for (let i = 0; i < n; i++) {
        const x = X + 3 + Math.floor(rand01(tx * 3 + i, ty, 22) * (tileSize - 6));
        const y = Y + 3 + Math.floor(rand01(tx, ty * 3 + i, 23) * (tileSize - 6));
        if (grassOnly(x, y, 1) && k(x, y + 3) === KIND.grass) flowerAt(x, y, col);
      }
      // 가을: 흩어진 낙엽 (가로 두 점 + 그 아래 옅은 그늘)
      if (season === 'autumn' && rand01(tx, ty, 27) < LEAF_CHANCE) {
        const count = 2 + Math.floor(rand01(tx, ty, 28) * 3);
        for (let i = 0; i < count; i++) {
          const x = X + 2 + Math.floor(rand01(tx * 5 + i, ty, 29) * (tileSize - 4));
          const y = Y + 2 + Math.floor(rand01(tx, ty * 5 + i, 30) * (tileSize - 4));
          if (!grassOnly(x, y, 1)) continue;
          const c = LEAVES[hash(x, y) % LEAVES.length]!;
          setOn(x, y, KIND.grass, c);
          setOn(x + 1, y, KIND.grass, c);
          darkOn(x, y + 1, KIND.grass, 0.88);
          darkOn(x + 1, y + 1, KIND.grass, 0.88);
        }
      }
      if (gid === TILE.GRASS_TUFT || rand01(tx, ty, 24) < 0.18) {
        const x = X + 3 + Math.floor(rand01(tx, ty, 25) * (tileSize - 6));
        const y = Y + 7 + Math.floor(rand01(tx, ty, 26) * (tileSize - 8));
        if (grassOnly(x, y, 3) && k(x, y - 7) === KIND.grass) tuftAt(x, y);
      }
    }

  const covers = ground.every((gid) => !gid || kindOf(gid) !== KIND.none);
  return { width: W, height: H, rgba, kinds: K, covers, season };
}

/** 맵마다 칠해 둔 땅 (같은 맵에 같은 계절로 다시 들어오면 다시 계산하지 않음) */
const paintCache = new Map<TiledMap, GroundPaint>();
const PAINT_CACHE_MAX = 4;
function remember(map: TiledMap, paint: GroundPaint) {
  paintCache.delete(map);
  paintCache.set(map, paint);
  while (paintCache.size > PAINT_CACHE_MAX) paintCache.delete(paintCache.keys().next().value!);
}

/** 땅 칠하기 워커 (한 번 만들어 계속 씀). 워커를 못 쓰면 null → 메인에서 계산 */
let worker: Worker | null | undefined;
let jobSeq = 0;
const jobs = new Map<number, (paint: GroundPaint | null) => void>();
function paintWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./groundPaint.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; paint: GroundPaint | null }>) => {
      jobs.get(e.data.id)?.(e.data.paint);
      jobs.delete(e.data.id);
    };
    worker.onerror = () => {
      // 워커가 죽으면 기다리던 것은 메인에서 계산하고, 다음부터는 워커를 쓰지 않음
      worker?.terminate();
      worker = null;
      for (const done of jobs.values()) done(null);
      jobs.clear();
    };
  } catch {
    worker = null;
  }
  return worker;
}

/**
 * 맵의 칠한 땅 (기억한 것이 있으면 바로). 처음 칠하는 맵은 워커에서 계산해 맵에 들어갈 때 멈추지 않게
 * (휴대폰에서 수백 ms). 워커가 없거나 실패하면 메인에서 계산
 */
export function requestGroundPaint(
  map: TiledMap,
  tileSize: number,
  season: Season = 'summer',
): Promise<GroundPaint> {
  const hit = paintCache.get(map);
  if (
    hit &&
    hit.season === season &&
    hit.width === map.width * tileSize &&
    hit.height === map.height * tileSize
  ) {
    remember(map, hit);
    return Promise.resolve(hit);
  }
  const local = () => {
    const paint = paintGround(map, tileSize, season);
    remember(map, paint);
    return paint;
  };
  const w = paintWorker();
  if (!w) return Promise.resolve().then(local);
  return new Promise((resolve) => {
    const id = ++jobSeq;
    jobs.set(id, (paint) => {
      if (!paint) return resolve(local());
      remember(map, paint);
      resolve(paint);
    });
    w.postMessage({ id, map, tileSize, season });
  });
}

/** 지금까지 만든 땅 텍스처 수 (키가 겹치지 않게) */
let keySeq = 0;

/**
 * 칠한 땅을 캔버스 텍스처 하나로 한 번 그려 바닥 레이어 바로 위(-2.9)에 놓음 (준비되면 살짝 나타남).
 * 그동안은 타일 그대로 보임. onReady는 그림을 놓을 때마다 (장면이 이미 끝났으면 부르지 않음). 장면이 끝나면 지움.
 * season이 null이면 아직 칠하지 않음 (서버 시계를 받기 전 — 버려질 계절을 계산하지 않게).
 * 계절이 바뀌면(setSeason) 새 계절로 다시 칠해 위에 살짝 겹친 뒤 옛 그림을 지움 (마지막 요청 결과만 씀)
 */
export function drawGroundPaint(
  scene: Phaser.Scene,
  map: TiledMap,
  tileSize: number,
  season: Season | null,
  onReady?: (paint: GroundPaint) => void,
): { setSeason(season: Season): void } {
  let alive = true;
  /** 장면에 놓인 그림 (전환 중이면 옛 것과 새 것 둘) — 장면이 끝나면 모두 지움 */
  const shown: { image: Phaser.GameObjects.Image; key: string }[] = [];
  let wanted: Season | null = null;
  /** 요청 순번: 마지막 요청의 결과만 놓음 (계절이 A→B→A로 바뀌어도 한 번만) */
  let seq = 0;
  const drop = (entry: { image: Phaser.GameObjects.Image; key: string }) => {
    const i = shown.indexOf(entry);
    if (i >= 0) shown.splice(i, 1);
    entry.image.destroy();
    if (scene.textures.exists(entry.key)) scene.textures.remove(entry.key);
  };
  scene.events.once('shutdown', () => {
    alive = false;
    for (const entry of [...shown]) drop(entry);
  });
  const paint = (s: Season) => {
    const mine = ++seq;
    void requestGroundPaint(map, tileSize, s).then((p) => {
      if (!alive || mine !== seq) return;
      const key = `ground_paint_${++keySeq}`;
      const tex = scene.textures.createCanvas(key, p.width, p.height);
      if (!tex) return;
      const ctx = tex.getContext();
      const img = ctx.createImageData(p.width, p.height);
      img.data.set(p.rgba);
      ctx.putImageData(img, 0, 0);
      tex.refresh();
      const old = [...shown];
      const entry = {
        image: scene.add.image(0, 0, key).setOrigin(0).setDepth(-2.9).setAlpha(0),
        key,
      };
      shown.push(entry);
      scene.tweens.add({
        targets: entry.image,
        alpha: 1,
        duration: old.length ? 900 : 250,
        onComplete: () => old.forEach(drop),
      });
      onReady?.(p);
    });
  };
  const api = {
    setSeason(s: Season) {
      if (s === wanted) return;
      wanted = s;
      paint(s);
    },
  };
  if (season) api.setSeason(season);
  return api;
}
