// 집 안 벽·바닥 빽빽한 도트 (docs/ART_STYLE.md): 16×16 타일을 되풀이하는 대신 집 안 전체를 픽셀마다 칠함.
// 벽은 두 줄(32px)을 한 그림으로 — 위 몰딩 · 벽지 · 허리 장식 · 아래 판벽 · 걸레받이, 창문은 두 줄에 걸쳐 커튼·창턱.
// 바닥은 널빤지·체크·돌·카펫을 이음매가 엇갈리게. 벽지·바닥 id는 shared houseStyle.ts (world/housePaint.ts가 그림을 놓음)
import { PixelBuf } from './character.ts';

export const HOUSE_TILE = 16;
/** 벽 그림 높이 (벽 두 줄) */
export const WALL_BAND_H = HOUSE_TILE * 2;

const WOOD = { light: '#cba076', base: '#b0825a', dark: '#86603f', deep: '#6a4a30' };
const GLASS = { top: '#d8f0f6', base: '#a8dcea', dark: '#86c0d2' };

/** 같은 자리면 늘 같은 0~1 값 (그림이 열 때마다 바뀌지 않게) */
export function hash01(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 색을 f배로 (1보다 작으면 어둡게) */
function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `#${[16, 8, 0]
    .map((s) =>
      Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

interface WallLook {
  base: string;
  /** 벽지 무늬 (x, y = 벽 그림 안 좌표, 3 ≤ y < 20) — 칠할 색 또는 null(바탕) */
  pattern: (x: number, y: number) => string | null;
  /** 커튼 색 */
  curtain: string;
  /** 아래 판벽 색 (없으면 벽지 바탕을 조금 어둡게) */
  wainscot?: string;
}

const WALLS: Record<string, WallLook> = {
  // 크림 줄무늬: 넓은 줄 + 가는 줄, 줄 사이에 작은 분홍 점
  wall_cream: {
    base: '#efe2c9',
    pattern: (x, y) => {
      const m = x % 12;
      if (m === 0 || m === 1) return '#ddcaa8';
      if (m === 6) return '#e5d5b7';
      if (m === 3 && y % 8 === 5) return '#e8a8b0';
      return null;
    },
    curtain: '#e8a0ac',
    wainscot: '#c9a47c',
  },
  // 민트 줄무늬: 가는 줄 둘씩
  wall_mint: {
    base: '#d3eadb',
    // 7px마다 (16px 칸으로 되풀이되지 않게)
    pattern: (x) => {
      const m = x % 7;
      if (m === 0) return '#a9d1b5';
      if (m === 2) return '#bcdcc6';
      if (m === 4) return '#e2f2e8';
      return null;
    },
    curtain: '#fbf6ea',
  },
  // 하늘 물방울: 줄마다 엇갈린 흰 물방울(2×2) + 아래 그늘
  wall_sky: {
    base: '#d4e5f3',
    pattern: (x, y) => {
      const row = Math.floor((y - 3) / 6);
      // 10px 칸, 줄마다 5px 엇갈림 (16px 칸으로 되풀이되지 않게)
      const ox = row % 2 ? 5 : 0;
      const mx = (x + ox) % 10;
      const my = (y - 3) % 6;
      if ((mx === 2 || mx === 3) && (my === 2 || my === 3)) return my === 2 ? '#ffffff' : '#eef6fc';
      if ((mx === 2 || mx === 3) && my === 4) return '#b4cde4';
      return null;
    },
    curtain: '#f0d070',
  },
  // 장미 꽃무늬: 엇갈린 칸마다 작은 꽃(분홍 꽃잎 + 노란 가운데) + 잎 둘
  wall_rose: {
    base: '#f3d8d2',
    pattern: (x, y) => {
      const row = Math.floor((y - 3) / 8);
      const ox = row % 2 ? 6 : 0;
      const mx = (x + ox) % 12;
      const my = (y - 3) % 8;
      const cx = 5;
      const cy = 3;
      const dx = mx - cx;
      const dy = my - cy;
      if (dx === 0 && dy === 0) return '#f0d070';
      if (Math.abs(dx) + Math.abs(dy) === 1) return '#d87a8a';
      if (Math.abs(dx) === 1 && Math.abs(dy) === 1) return '#e8a0ac';
      if ((dx === 2 && dy === 1) || (dx === -2 && dy === -1)) return '#8fb87a';
      return null;
    },
    curtain: '#c85a5a',
    wainscot: '#c49088',
  },
  // 나무 판벽: 세로 판자(폭 6~8)마다 결·옹이
  wall_panel: {
    base: '#c4976b',
    pattern: (x, y) => {
      const board = Math.floor(x / 7);
      const m = x % 7;
      if (m === 0) return '#9a734f';
      if (m === 1) return '#d9b088';
      const r = hash01(board, Math.floor(y / 3), 7);
      if (r < 0.08) return '#a8805a';
      if (hash01(x, y, 11) < 0.02) return '#8a6444';
      return null;
    },
    curtain: '#7cb86a',
    wainscot: '#9a734f',
  },
  // 도토리 무늬 (가구 도감 12종 보상): 엇갈린 칸마다 도토리(갈색 모자 + 둥근 알) 하나와 잎
  wall_acorn: {
    base: '#ecdcb8',
    pattern: (x, y) => {
      const row = Math.floor((y - 3) / 9);
      const ox = row % 2 ? 7 : 0;
      const mx = (x + ox) % 14;
      const my = (y - 3) % 9;
      if (my === 2 && mx >= 4 && mx <= 7) return '#7a5236';
      if (my === 1 && (mx === 5 || mx === 6)) return '#5a3a24';
      if (my >= 3 && my <= 5 && mx >= 4 && mx <= 7) {
        if (my === 5 && (mx === 4 || mx === 7)) return null;
        return mx === 4 ? '#d4a06a' : '#b8844f';
      }
      if ((mx === 9 && my === 3) || (mx === 10 && my === 2)) return '#9ab878';
      return null;
    },
    curtain: '#c87a4a',
    wainscot: '#a8805a',
  },
  // 별밤 (가구 도감 36종 보상): 짙은 남색에 흩어진 작은 별, 칸마다 십자 별 하나
  wall_starry: {
    base: '#2f3a66',
    pattern: (x, y) => {
      // 18px 칸마다 십자 별 하나 (칸마다 자리가 다름)
      const cx = Math.floor(x / 18);
      const cy = Math.floor((y - 3) / 9);
      const sx = cx * 18 + 3 + Math.floor(hash01(cx, cy, 29) * 12);
      const sy = 3 + cy * 9 + 2 + Math.floor(hash01(cx, cy, 31) * 5);
      if (x === sx && y === sy) return '#fff3c0';
      if (Math.abs(x - sx) + Math.abs(y - sy) === 1) return '#f0d070';
      const r = hash01(x, y, 23);
      if (r < 0.012) return '#d8e4ff';
      if (r < 0.02) return '#5a6aa0';
      return null;
    },
    curtain: '#f0d070',
    wainscot: '#3a3050',
  },
};

/** 칠 견본 벽지 (칠해 본 색 7가지 보상): 크림색 종이에 칠 일곱 색 네모 견본이 줄지어 (furniturePaint.ts 순서) */
const SWATCHES = ['#7a5236', '#e8d4a8', '#9cc4e4', '#f0b8c8', '#8fb070', '#4a4e5a', '#f0a070'];
WALLS.wall_swatch = {
  base: '#f3ead6',
  pattern: (x, y) => {
    // 줄마다 견본 네모(4×4) — 9px 칸, 줄마다 색이 하나씩 밀림
    const row = Math.floor((y - 3) / 8);
    const my = (y - 3) % 8;
    const cell = Math.floor((x + row * 4) / 9);
    const mx = (x + row * 4) % 9;
    if (my >= 2 && my <= 5 && mx >= 2 && mx <= 5) {
      const c = SWATCHES[(cell + row * 3) % SWATCHES.length]!;
      if (my === 5 || mx === 5) return shade(c, 0.82);
      if (my === 2 && mx === 2) return shade(c, 1.12);
      return c;
    }
    if (my === 6 && mx >= 3 && mx <= 5) return '#e2d6bc';
    return null;
  },
  curtain: '#8fb070',
  wainscot: '#b89a72',
};

/**
 * 편지지 벽지 (모음첩 스티커 다섯 보상): 연한 크림 종이에 하늘색 줄, 엇갈린 칸마다 작은 봉투(빨간 봉인) 하나
 */
WALLS.wall_letters = {
  base: '#f6efe0',
  pattern: (x, y) => {
    const ly = (y - 3) % 6;
    // 엇갈린 칸(20×12)마다 봉투 하나: 6×5 네모 + V자 덮개 + 봉인 한 점 (칸 폭이 타일 16px와 달라 칸마다 무늬가 밀림)
    const row = Math.floor((y - 3) / 12);
    const ox = row % 2 ? 10 : 0;
    const mx = (x + ox) % 20;
    const my = (y - 3) % 12;
    if (mx >= 5 && mx <= 10 && my >= 3 && my <= 7) {
      if (my === 3 || my === 7 || mx === 5 || mx === 10) return '#b89a72';
      if ((my === 4 && (mx === 6 || mx === 9)) || (my === 5 && (mx === 7 || mx === 8)))
        return my === 5 ? '#d05050' : '#c8b08a';
      return '#fffaf0';
    }
    if (ly === 5) return '#c4daea';
    return null;
  },
  curtain: '#9cc4e4',
  wainscot: '#b8a080',
};

/**
 * 첫 등불 벽지 (마을 이야기 「첫 등불의 씨앗」 보상): 저녁빛 짙은 쪽빛에 엇갈린 칸(22×13)마다 작은 등불(고리·노란 불·나무 틀)과
 * 그 아래 씨앗 한 톨, 사이사이 희미한 불빛 점
 */
WALLS.wall_lantern = {
  base: '#3a4a6a',
  pattern: (x, y) => {
    const row = Math.floor((y - 3) / 13);
    const ox = row % 2 ? 11 : 0;
    const mx = (x + ox) % 22;
    const my = (y - 3) % 13;
    // 고리
    if (mx === 9 && my === 1) return '#8a7a5a';
    // 등불 틀 (4×5): 위·아래 나무, 가운데 노란 불
    if (mx >= 8 && mx <= 10 && (my === 2 || my === 6)) return '#6a4a2e';
    if (mx >= 7 && mx <= 11 && my >= 3 && my <= 5) {
      if (mx === 7 || mx === 11) return '#6a4a2e';
      return my === 3 && mx === 8 ? '#fff3c0' : '#f2c84a';
    }
    // 불빛 둘레
    if ((mx === 6 || mx === 12) && my === 4) return '#5a6a8a';
    // 씨앗 한 톨
    if (mx === 9 && my === 9) return '#c8a060';
    if (mx === 10 && my === 10) return '#8fb070';
    if (hash01(x, y, 41) < 0.01) return '#f0d070';
    return null;
  },
  curtain: '#f2c84a',
  wainscot: '#4a3a2e',
};

/**
 * 등불나무 벽지 (마을 이야기 2부 「등불나무 아래에서」 보상): 짙은 밤빛 남색에 가는 갈색 가지가 비스듬히 뻗고,
 * 엇갈린 칸(18×12)마다 가지 끝 주황 봉오리(2×3, 가운데 노란 점) 하나
 */
WALLS.wall_lantern_tree = {
  base: '#26304e',
  pattern: (x, y) => {
    const row = Math.floor((y - 3) / 12);
    const ox = row % 2 ? 9 : 0;
    const mx = (x + ox) % 18;
    const my = (y - 3) % 12;
    // 봉오리 (2×3): 꼭지 갈색, 주황 몸, 가운데 노란 점
    if (mx >= 12 && mx <= 13 && my >= 2 && my <= 4) {
      if (my === 3 && mx === 12) return '#fff0a0';
      return my === 4 ? '#c8682e' : '#f0903a';
    }
    if (mx === 12 && my === 1) return '#6a4a2e';
    // 가는 가지: 칸 왼쪽 아래에서 봉오리 꼭지까지 비스듬히, 짧은 곁가지 하나
    if (my >= 1 && my <= 10 && mx === 12 - Math.floor((my - 1) * 1.1)) return '#6a4a2e';
    if (my === 7 && (mx === 6 || mx === 7)) return '#5a3e28';
    // 봉오리 빛 둘레
    if ((mx === 11 || mx === 14) && my === 3) return '#3a4468';
    if (hash01(x, y, 47) < 0.008) return '#f0d070';
    return null;
  },
  curtain: '#f0903a',
  wainscot: '#3a2e26',
};

// 잎등 벽지 (잎등 12번, leafLantern.ts LEAF_STYLE): 밤하늘 남색에 엇갈린 잎등이 떠오름 — 잎 모양 등 + 안쪽 불, 아래로 빛 점
WALLS.wall_leaf_lantern = {
  base: '#1f2a46',
  pattern: (x, y) => {
    const row = Math.floor((y - 3) / 14);
    const ox = row % 2 ? 8 : 0;
    const mx = (x + ox) % 16;
    const my = (y - 3) % 14;
    const tone = ['#f6b8cc', '#8fd0ea', '#f0a050', '#fff4d8'][
      (Math.floor((x + ox) / 16) + row) % 4
    ]!;
    // 잎 모양 등 (5줄): 위 뾰족, 가운데 넓음
    const half = [0, 1, 2, 2, 1][my - 2];
    if (half !== undefined && Math.abs(mx - 8) <= half) {
      if (my === 4 && mx === 8) return '#fff6c0';
      return tone;
    }
    // 아래로 떨어지는 빛 점
    if (mx === 8 && my === 9) return '#f0d07088';
    if (mx === 7 && my === 11) return '#f0d07055';
    if (hash01(x, y, 53) < 0.006) return '#e8ecff';
    return null;
  },
  curtain: '#8fd0ea',
  wainscot: '#2c2a3a',
};

// 진열장 벽지 (마을 전시실 12종, museum.ts MUSEUM_STYLE): 크림색 벽에 작은 나무 액자 — 동전·물고기·보석이 번갈아
WALLS.wall_museum = {
  base: '#e6dcc4',
  pattern: (x, y) => {
    const row = Math.floor((y - 3) / 13);
    const xx = x + (row % 2) * 10;
    const mx = xx % 20;
    const my = (y - 3) % 13;
    if (mx < 5 || mx > 13 || my < 1 || my > 9) return null;
    if (mx === 5 || mx === 13 || my === 1 || my === 9) return '#8a6242';
    const dx = mx - 9;
    const dy = my - 5;
    const kind = (Math.floor(xx / 20) + row) % 3;
    if (kind === 0 && dx * dx + dy * dy <= 4) return dx === -1 && dy === -1 ? '#fff0b0' : '#d8a83a';
    if (kind === 1) {
      if (dx === -1 && dy === 0) return '#2b2233';
      if ((Math.abs(dx) <= 2 && dy === 0) || (Math.abs(dx) <= 1 && Math.abs(dy) === 1))
        return '#5a9ac8';
      if (dx === 3 && Math.abs(dy) <= 1) return '#417aa6';
    }
    if (kind === 2 && Math.abs(dx) + Math.abs(dy) <= 2) return dx + dy < 0 ? '#c8f0f4' : '#7ac0d4';
    return '#f6f0e0';
  },
  curtain: '#7a9a8a',
  wainscot: '#8a6a4c',
};

/** 이 벽지의 커튼 색 (테스트·다른 그림에서 씀) */
export const wallCurtain = (style: string): string => (WALLS[style] ?? WALLS.wall_cream!).curtain;

/**
 * 벽 두 줄 그림 (폭 = 칸 수 × 16, 높이 32). windows = 창문이 있는 칸 x 목록, cols = 칠할 칸 x 목록
 * (나머지 칸은 비움 — 맵 가장자리 천장 칸).
 * 줄: 0~1 위 몰딩 · 2 그늘 · 3~19 벽지 · 20~21 허리 장식 · 22~28 아래 판벽 · 29~31 걸레받이
 */
export function drawWallBand(
  style: string,
  widthTiles: number,
  cols: readonly number[],
  windows: readonly number[],
): PixelBuf {
  const look = WALLS[style] ?? WALLS.wall_cream!;
  const W = widthTiles * HOUSE_TILE;
  const p = new PixelBuf(W, WALL_BAND_H);
  const wains = look.wainscot ?? shade(look.base, 0.88);
  for (const c of cols) {
    const x0 = c * HOUSE_TILE;
    for (let x = x0; x < x0 + HOUSE_TILE; x++) {
      // 위 몰딩
      p.set(x, 0, WOOD.dark);
      p.set(x, 1, x % 6 === 0 ? WOOD.base : WOOD.light);
      p.set(x, 2, shade(look.base, 0.86));
      for (let y = 3; y < 20; y++) p.set(x, y, look.pattern(x, y) ?? look.base);
      // 허리 장식(의자 높이 띠)
      p.set(x, 20, WOOD.light);
      p.set(x, 21, WOOD.base);
      // 아래 판벽: 세로 홈(8px마다)과 왼쪽 빛
      const m = x % 8;
      for (let y = 22; y < 29; y++) {
        let col = wains;
        if (m === 0) col = shade(wains, 0.8);
        else if (m === 1) col = shade(wains, 1.08);
        else if (y === 22) col = shade(wains, 0.9); // 허리 띠 아래 그늘
        p.set(x, y, col);
      }
      // 걸레받이
      p.set(x, 29, WOOD.light);
      p.set(x, 30, WOOD.base);
      p.set(x, 31, WOOD.deep);
    }
  }
  for (const c of windows) drawWindow(p, c * HOUSE_TILE, look.curtain);
  return p;
}

/** 두 줄에 걸친 창문: 커튼 봉 · 하늘이 보이는 유리(구름·빛) · 십자 창살 · 묶은 커튼 · 창턱 */
function drawWindow(p: PixelBuf, x0: number, curtain: string) {
  const fold = shade(curtain, 0.82);
  const lit = shade(curtain, 1.12);
  // 창틀
  p.rect(x0 + 2, 4, 12, 17, WOOD.dark);
  // 유리: 위가 밝은 하늘
  for (let y = 5; y < 20; y++) {
    const c = y < 9 ? GLASS.top : y < 16 ? GLASS.base : GLASS.dark;
    p.rect(x0 + 3, y, 10, 1, c);
  }
  // 구름 조각
  p.rect(x0 + 4, 7, 3, 1, '#ffffff');
  p.rect(x0 + 5, 6, 2, 1, '#ffffff');
  p.rect(x0 + 10, 13, 2, 1, '#eef8fb');
  // 빛 (비스듬한 두 줄)
  for (let i = 0; i < 3; i++) {
    p.set(x0 + 9 + i, 9 - i, '#ffffff');
    p.set(x0 + 10 + i, 18 - i, '#e4f4f8');
  }
  // 십자 창살
  p.rect(x0 + 7, 5, 2, 15, WOOD.dark);
  p.rect(x0 + 3, 12, 10, 1, WOOD.dark);
  p.rect(x0 + 7, 5, 1, 15, WOOD.base);
  // 커튼 봉 + 끝 장식
  p.rect(x0, 3, 16, 1, WOOD.deep);
  p.set(x0, 2, WOOD.deep);
  p.set(x0 + 15, 2, WOOD.deep);
  // 커튼: 양쪽, 가운데쯤 묶어서 아래가 퍼짐
  for (const side of [0, 1] as const) {
    for (let y = 4; y < 22; y++) {
      const tie = y === 14;
      const w = y < 14 ? 3 : y < 16 ? 2 : 3 + (y > 18 ? 1 : 0);
      for (let i = 0; i < w; i++) {
        const x = side === 0 ? x0 + i : x0 + 15 - i;
        const edge = i === w - 1;
        p.set(x, y, tie ? WOOD.light : edge ? fold : i === 0 ? lit : curtain);
      }
    }
  }
  // 창턱 + 그늘
  p.rect(x0 + 1, 21, 14, 1, WOOD.light);
  p.rect(x0 + 1, 22, 14, 1, WOOD.base);
  p.rect(x0 + 2, 23, 12, 1, WOOD.deep);
  // 창턱 위 작은 화분 (초록 잎 셋)
  p.rect(x0 + 6, 19, 3, 2, '#c8704a');
  p.set(x0 + 6, 18, '#6fb05a');
  p.set(x0 + 8, 18, '#6fb05a');
  p.set(x0 + 7, 17, '#8fd07a');
}

interface FloorLook {
  /** (x, y) 바닥 그림 안 좌표의 색 */
  at: (x: number, y: number) => string;
}

/** 널빤지 마루: 6px 줄마다 판자 길이가 다르고 이음매가 엇갈림, 판자마다 색이 조금씩, 결·옹이 */
function planks(c: { light: string; base: string; dark: string; line: string }, seed: number) {
  return (x: number, y: number) => {
    const row = Math.floor(y / 6);
    const yy = y % 6;
    // 판자 길이 32~56px, 줄마다 시작이 다름
    const off = Math.floor(hash01(row, 0, seed) * 48);
    const len = 32 + Math.floor(hash01(row, 1, seed) * 4) * 8;
    const xx = x + off;
    const board = Math.floor(xx / len);
    const bx = xx % len;
    if (yy === 5) return c.line; // 줄 사이 이음매
    if (bx === 0) return c.line; // 판자 끝
    const tone = hash01(board, row, seed + 1);
    let col = tone < 0.3 ? c.dark : tone > 0.75 ? c.light : c.base;
    if (yy === 0 && bx > 1) col = shade(col, 1.06); // 판자 위 모서리 빛
    // 결: 가로로 짧게
    if (hash01(Math.floor(xx / 4), y, seed + 2) < 0.06) col = shade(col, 0.9);
    // 옹이
    if (hash01(board, row, seed + 3) < 0.12 && bx === 8 + (board % 5) && yy === 2) col = c.line;
    return col;
  };
}

const PETAL_PLANKS = planks(
  { light: '#e6c4a8', base: '#d8b294', dark: '#c99f82', line: '#a87c62' },
  41,
);

const HONEY_PLANKS = planks(
  { light: '#dcb07a', base: '#cc9c64', dark: '#bb8a55', line: '#946a40' },
  47,
);
/** 네 계절 마루의 작은 등불 무늬 색 (봄 연분홍·여름 물빛·가을 호박색·겨울 눈빛) — [등, 빛] */
const SEASON_LAMPS: readonly [string, string][] = [
  ['#f0a0bc', '#ffd8e4'],
  ['#78c0e0', '#c8ecf8'],
  ['#e89a3a', '#ffd890'],
  ['#e8f0f8', '#ffffff'],
];

const FLOORS: Record<string, FloorLook> = {
  floor_wood: {
    at: planks({ light: '#cba076', base: '#b9895e', dark: '#a87a52', line: '#86603f' }, 3),
  },
  floor_dark: {
    at: planks({ light: '#80593d', base: '#6f4e36', dark: '#634430', line: '#4a3222' }, 5),
  },
  // 체크무늬: 8px 칸, 칸마다 위·왼쪽 빛과 아래·오른쪽 그늘, 작은 얼룩
  floor_check: {
    at: (x, y) => {
      const dark = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 === 1;
      const base = dark ? '#c9b79c' : '#f1ebdd';
      const mx = x % 8;
      const my = y % 8;
      if (mx === 7 || my === 7) return shade(base, 0.9);
      if (mx === 0 || my === 0) return shade(base, 1.04);
      if (hash01(x, y, 9) < 0.03) return shade(base, 0.94);
      return base;
    },
  },
  // 돌바닥: 줄마다 엇갈린 돌(가로 7~10px), 돌마다 색, 위 모서리 빛, 짙은 줄눈
  floor_stone: {
    at: (x, y) => {
      const row = Math.floor(y / 6);
      const yy = y % 6;
      const off = row % 2 ? 5 : 0;
      const xx = x + off;
      const w = 9;
      const stone = Math.floor(xx / w);
      const bx = xx % w;
      if (yy === 5 || bx === 0) return '#9a917f';
      const t = hash01(stone, row, 13);
      const base = t < 0.3 ? '#c4bcab' : t > 0.7 ? '#d8d1c3' : '#cfc7b8';
      if (yy === 0) return shade(base, 1.06);
      if (yy === 4 || bx === w - 1) return shade(base, 0.93);
      if (hash01(x, y, 17) < 0.05) return shade(base, 0.9);
      return base;
    },
  },
  // 꽃잎 쪽마루 (가구 도감 24종 보상): 연한 분홍빛 나무 마루에 드문드문 꽃잎
  floor_petal: {
    at: (x, y) => {
      const r = hash01(x, y, 43);
      if (r < 0.006) return '#f4a6c0';
      if (r < 0.009) return '#ffd0dc';
      return PETAL_PLANKS(x, y);
    },
  },
  // 네 계절 마루 (마을 이야기 3부 보상): 꿀빛 마루, 24px마다 작은 등불 무늬 — 네 색이 대각선으로 차례로
  floor_seasons: {
    at: (x, y) => {
      const cx = Math.floor(x / 24);
      const cy = Math.floor(y / 24);
      const mx = x % 24;
      const my = y % 24;
      const [lamp, glow] = SEASON_LAMPS[(cx + cy) % 4]!;
      // 등 (2×3) + 위 고리 + 둘레 빛 한 점
      if (my >= 10 && my <= 12 && (mx === 11 || mx === 12))
        return my === 12 ? shade(lamp, 0.85) : lamp;
      if (my === 9 && mx === 11) return '#6a4a30';
      if ((my === 11 && (mx === 10 || mx === 13)) || (my === 13 && mx === 12)) return glow;
      return HONEY_PLANKS(x, y);
    },
  },
  // 보랏빛 카펫: 이어지는 마름모 + 가운데 점, 털 결 얼룩
  floor_carpet: {
    at: (x, y) => {
      const mx = x % 16;
      const my = y % 16;
      const d = Math.abs(mx - 8) + Math.abs(my - 8);
      let col = '#8c6190';
      if (d === 8) col = '#6f4a74';
      else if (d === 7) col = '#a07aa4';
      else if (d <= 1) col = '#c9a0c4';
      if (hash01(x, y, 19) < 0.08) col = shade(col, 0.93);
      return col;
    },
  },
};

/** 바닥 그림 (폭·높이 = 칸 수 × 16). cells(x, y) = 칠할 칸인지 (맵 좌표) */
export function drawFloor(
  style: string,
  widthTiles: number,
  heightTiles: number,
  cells: (tx: number, ty: number) => boolean,
  /** 문 매트를 올릴 칸 (새 바닥 위에 매트만) */
  mats: readonly (readonly [number, number])[] = [],
): PixelBuf {
  const look = FLOORS[style] ?? FLOORS.floor_wood!;
  const p = new PixelBuf(widthTiles * HOUSE_TILE, heightTiles * HOUSE_TILE);
  for (let ty = 0; ty < heightTiles; ty++)
    for (let tx = 0; tx < widthTiles; tx++) {
      if (!cells(tx, ty)) continue;
      // 바로 위가 벽이면 벽 밑 그늘 두 줄
      const underWall = ty > 0 && !cells(tx, ty - 1);
      for (let y = ty * HOUSE_TILE; y < (ty + 1) * HOUSE_TILE; y++) {
        const yy = y - ty * HOUSE_TILE;
        const dim = underWall && yy < 2 ? (yy === 0 ? 0.8 : 0.9) : 1;
        for (let x = tx * HOUSE_TILE; x < (tx + 1) * HOUSE_TILE; x++) {
          const c = look.at(x, y);
          p.set(x, y, dim === 1 ? c : shade(c, dim));
        }
      }
    }
  for (const [tx, ty] of mats) drawDoormat(p, tx * HOUSE_TILE, ty * HOUSE_TILE);
  return p;
}

/** 문 매트: 짙은 테두리 + 빨간 매트 + 가로 줄 (밖으로 나가는 문 칸) */
function drawDoormat(p: PixelBuf, x0: number, y0: number) {
  p.rect(x0 + 2, y0 + 3, 12, 11, '#a9514a');
  p.rect(x0 + 3, y0 + 4, 10, 9, '#d95b4b');
  for (let y = y0 + 5; y < y0 + 12; y += 2) p.rect(x0 + 4, y, 8, 1, '#a9514a');
  p.rect(x0 + 3, y0 + 4, 10, 1, '#e8806e'); // 위 모서리 빛
}

/** 벽지·바닥 id가 그림이 있는 것인지 (모르는 id는 처음 것으로 그림) */
export const knownWall = (id: string) => id in WALLS;
export const knownFloor = (id: string) => id in FLOORS;

/** 밤 창밖 색 (위가 짙은 남색, 아래로 옅게) + 별 */
const NIGHT_GLASS = { top: '#18204a', base: '#24306a', dark: '#323f7c', star: '#fff2b8' };
/** 낮 유리에 있는 색 (하늘·구름·빛) — 밤 그림은 이 칸만 바꿈 (창살·커튼·화분은 그대로) */
const DAY_GLASS = new Set(
  [GLASS.top, GLASS.base, GLASS.dark, '#ffffff', '#eef8fb', '#e4f4f8'].map((c) => c.toLowerCase()),
);

/**
 * 집 안 창문 하나의 밤 유리 (16 × WALL_BAND_H, 유리 칸만 칠하고 나머지는 투명).
 * 벽 그림 위에 같은 자리로 겹쳐, 밤이 깊을수록 진하게 (world/nightWindows.ts)
 */
export function drawNightGlass(): PixelBuf {
  const day = new PixelBuf(HOUSE_TILE, WALL_BAND_H);
  drawWindow(day, 0, '#c86a6a');
  const p = new PixelBuf(HOUSE_TILE, WALL_BAND_H);
  const hex = (i: number) =>
    '#' + [0, 1, 2].map((k) => day.data[i + k]!.toString(16).padStart(2, '0')).join('');
  for (let y = 0; y < WALL_BAND_H; y++)
    for (let x = 0; x < HOUSE_TILE; x++) {
      const i = (y * HOUSE_TILE + x) * 4;
      if (!day.data[i + 3] || !DAY_GLASS.has(hex(i))) continue;
      p.set(x, y, y < 9 ? NIGHT_GLASS.top : y < 16 ? NIGHT_GLASS.base : NIGHT_GLASS.dark);
    }
  // 별 몇 개와 가는 달 (유리 칸 위에만)
  for (const [x, y] of [
    [5, 6],
    [10, 8],
    [4, 10],
    [11, 15],
  ] as const)
    if (p.alpha(x, y)) p.set(x, y, NIGHT_GLASS.star);
  for (const [x, y] of [
    [10, 5],
    [11, 6],
    [11, 7],
  ] as const)
    if (p.alpha(x, y)) p.set(x, y, '#fff8dc');
  return p;
}
