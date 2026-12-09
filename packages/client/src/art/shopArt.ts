// 마을 상점 그림 (docs/ART_STYLE.md 6장 — 빽빽한 도트): 가게마다 벽 선반·계산대·작은 무늬, 구석 꾸밈.
// 모두 코드로 칠하고(world/shopView.ts가 텍스처로 놓음), 빛은 왼쪽 위·그늘은 오른쪽 아래.
import type { Season, ShopKeeperId } from '@mmo/shared';
import { PixelBuf } from './character.ts';

const WOOD = {
  light: '#cba076',
  base: '#b0825a',
  dark: '#86603f',
  deep: '#6a4a30',
  ink: '#4a3222',
};

/** 가게 색 (계산대 앞판·무늬 바탕) */
export const SHOP_COLOR: Record<ShopKeeperId, { base: string; light: string; dark: string }> = {
  produce: { base: '#6a9c58', light: '#93c47d', dark: '#4f7a42' },
  fish: { base: '#3f85b3', light: '#5aaad0', dark: '#2e6890' },
  smith: { base: '#6e6a72', light: '#8e8a92', dark: '#504c55' },
  carpenter: { base: '#c47a3a', light: '#dc9a5a', dark: '#9a5a28' },
  tailor: { base: '#d9779a', light: '#f0a0bc', dark: '#b0587a' },
  grocer: { base: '#d8a838', light: '#f0c860', dark: '#a87e22' },
};

/** 계산대 앞판 무늬 (8×8, 글자: # 짙은 색 · o 밝은 색 · . 비움) */
const EMBLEM: Record<ShopKeeperId, readonly string[]> = {
  // 새싹
  produce: [
    '...oo...',
    '..o##o..',
    '...##...',
    '.oo##oo.',
    'o##..##o',
    '...##...',
    '...##...',
    '..####..',
  ],
  // 물고기
  fish: [
    '........',
    '..####..',
    '.#oooo#.',
    '#oo#ooo#',
    '.#oooo##',
    '..####.#',
    '........',
    '........',
  ],
  // 망치
  smith: [
    '.######.',
    '.#oooo#.',
    '.######.',
    '...##...',
    '...##...',
    '...##...',
    '...##...',
    '...##...',
  ],
  // 톱
  carpenter: [
    '##......',
    '#o#.....',
    '.#o#....',
    '..#o#...',
    '...#o#..',
    '....#o#.',
    '.....#o#',
    '......##',
  ],
  // 단추 달린 옷
  tailor: [
    '.##..##.',
    '#oo##oo#',
    '#oooooo#',
    '.#oo#o#.',
    '.#oooo#.',
    '.#oo#o#.',
    '.#oooo#.',
    '.######.',
  ],
  // 그릇에 김
  grocer: [
    '..o..o..',
    '...o..o.',
    '..o..o..',
    '########',
    '#oooooo#',
    '.#oooo#.',
    '..####..',
    '........',
  ],
};

/** 선반 크기 (계산대 세 칸 폭, 벽 두 줄 안) */
export const SHELF_W = 48;
export const SHELF_H = 28;
/** 계산대 크기 (위 물건 6줄 + 상판 4줄 + 앞판 22줄 — 뒤에 선 주인의 다리를 가림) */
export const COUNTER_W = 48;
export const COUNTER_H = 32;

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

/** 같은 자리면 늘 같은 0~1 */
function hash01(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function emblem(p: PixelBuf, id: ShopKeeperId, x0: number, y0: number, ink: string, lit: string) {
  EMBLEM[id].forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c === '#') p.set(x0 + x, y0 + y, ink);
      else if (c === 'o') p.set(x0 + x, y0 + y, lit);
    }),
  );
}

/** 선반 판 두 줄 (위 3~4줄, 아래 15~16줄)과 옆 기둥, 뒤판 */
function shelfFrame(p: PixelBuf) {
  // 뒤판 (벽보다 조금 어두운 나무)
  p.rect(2, 1, SHELF_W - 4, SHELF_H - 2, shade(WOOD.dark, 0.92));
  for (let x = 2; x < SHELF_W - 2; x += 6) p.rect(x, 1, 1, SHELF_H - 2, shade(WOOD.dark, 0.82));
  // 옆 기둥
  for (const x of [0, SHELF_W - 3]) {
    p.rect(x, 0, 3, SHELF_H, WOOD.base);
    p.rect(x, 0, 1, SHELF_H, WOOD.light);
    p.rect(x + 2, 0, 1, SHELF_H, WOOD.deep);
  }
  // 위 덮개
  p.rect(0, 0, SHELF_W, 2, WOOD.light);
  p.rect(0, 1, SHELF_W, 1, WOOD.base);
  // 선반 판 두 개 (윗면 밝게, 아래 그늘)
  for (const y of [12, SHELF_H - 3]) {
    p.rect(1, y, SHELF_W - 2, 1, WOOD.light);
    p.rect(1, y + 1, SHELF_W - 2, 1, WOOD.base);
    p.rect(1, y + 2, SHELF_W - 2, 1, WOOD.deep);
  }
}

/** 물건 하나: 바닥이 선반 위(by)에 놓인 w×h 상자 (빛 왼쪽·그늘 오른쪽) */
function box(p: PixelBuf, x: number, by: number, w: number, h: number, c: string) {
  p.rect(x, by - h, w, h, c);
  p.rect(x, by - h, 1, h, shade(c, 1.15));
  p.rect(x + w - 1, by - h, 1, h, shade(c, 0.78));
  p.rect(x, by - h, w, 1, shade(c, 1.2));
}

/** 계절 장식: 선반 위 덮개를 따라 봄 꽃·여름 깃발·가을 단풍·겨울 눈과 열매 */
function seasonTrim(p: PixelBuf, season: Season) {
  for (let x = 3; x < SHELF_W - 3; x += 6) {
    const i = Math.floor(x / 6);
    switch (season) {
      case 'spring': {
        const c = i % 2 ? '#f4a6c0' : '#fbd0dc';
        p.rect(x, 2, 3, 1, c);
        p.rect(x + 1, 1, 1, 3, c);
        p.set(x + 1, 2, '#f0d070');
        p.set(x + 3, 3, '#7fb069');
        break;
      }
      case 'summer': {
        // 줄에 매단 삼각 깃발
        p.rect(x, 2, 6, 1, '#d8d0b8');
        const c = ['#5aaad0', '#fbf6ea', '#f0c860'][i % 3]!;
        p.rect(x + 1, 3, 4, 1, c);
        p.rect(x + 2, 4, 2, 1, c);
        break;
      }
      case 'autumn': {
        const c = ['#d9653a', '#e8a040', '#b8432e'][i % 3]!;
        p.rect(x + 1, 1, 1, 3, c);
        p.rect(x, 2, 3, 1, c);
        p.set(x + 1, 4, '#7a5236');
        break;
      }
      case 'winter': {
        p.rect(x, 0, 6, 2, '#fbfdff');
        p.set(x + 2, 2, '#fbfdff');
        if (i % 2) {
          p.set(x + 3, 2, '#c8433e');
          p.set(x + 4, 2, '#5b8f57');
        }
        break;
      }
    }
  }
}

/** 가게마다 선반 위 물건 (계절마다 장식과 씨앗 봉투 색이 바뀜) */
export function drawShopShelf(id: ShopKeeperId, season: Season = 'spring'): PixelBuf {
  const p = new PixelBuf(SHELF_W, SHELF_H);
  shelfFrame(p);
  const top = 12; // 위 칸 바닥
  const low = SHELF_H - 3; // 아래 칸 바닥
  const put = (row: number, xs: number[], f: (x: number, by: number, i: number) => void) =>
    xs.forEach((x, i) => f(x, row, i));
  switch (id) {
    case 'produce': {
      // 씨앗 봉투 (흰 이름표) · 아래는 자루와 화분
      const packs = ['#e0a050', '#d95b4b', '#8fbf6a', '#b9a6e8', '#f2d488', '#e88aa8'];
      // 계절마다 앞에 내놓는 봉투가 달라짐
      const shift = ['spring', 'summer', 'autumn', 'winter'].indexOf(season);
      put(top, [4, 11, 18, 25, 32, 39], (x, by, i) => {
        box(p, x, by, 6, 8, packs[(i + shift * 2) % packs.length]!);
        p.rect(x + 1, by - 5, 4, 2, '#fbf6ea');
      });
      for (const x of [5, 18]) {
        box(p, x, low, 9, 8, '#c8a870');
        p.rect(x + 2, low - 9, 5, 1, '#a88850');
        p.rect(x + 3, low - 10, 3, 1, '#7fb069');
      }
      for (const x of [32, 39]) {
        box(p, x, low, 6, 5, '#b8643a');
        p.rect(x + 1, low - 8, 1, 3, '#6a9c58');
        p.rect(x + 3, low - 9, 1, 4, '#7fb069');
        p.rect(x + 4, low - 7, 1, 2, '#6a9c58');
      }
      break;
    }
    case 'fish': {
      // 위: 걸린 물고기 셋 · 아래: 통과 그물
      const fishes = ['#8fd0e8', '#c6b0a0', '#a8c0c8'];
      put(top, [5, 19, 33], (x, by, i) => {
        const c = fishes[i]!;
        p.rect(x + 4, by - 10, 1, 2, WOOD.ink);
        p.rect(x + 1, by - 7, 8, 3, c);
        p.rect(x, by - 6, 1, 1, c);
        p.rect(x + 9, by - 8, 1, 5, shade(c, 0.8));
        p.set(x + 2, by - 6, WOOD.ink);
        p.rect(x + 1, by - 7, 8, 1, shade(c, 1.15));
      });
      for (const x of [4, 30]) {
        box(p, x, low, 10, 8, '#8a6a4a');
        p.rect(x + 1, low - 8, 8, 1, '#5aaad0');
      }
      for (let y = low - 9; y < low; y++)
        for (let x = 17; x < 27; x++)
          if ((x + y) % 3 === 0 || (x - y) % 3 === 0) p.set(x, y, '#d8d0b8');
      break;
    }
    case 'smith': {
      // 위: 걸린 도구 (망치·집게·낫) · 아래: 주괴 더미
      put(top, [6, 20, 34], (x, by, i) => {
        p.rect(x + 3, by - 10, 1, 9, WOOD.base);
        if (i === 0) p.rect(x, by - 10, 7, 3, '#8e8a92');
        if (i === 1) {
          p.rect(x + 1, by - 10, 1, 5, '#6e6a72');
          p.rect(x + 5, by - 10, 1, 5, '#6e6a72');
        }
        if (i === 2) p.rect(x + 3, by - 10, 6, 2, '#c8c8d4');
      });
      for (const [x, c] of [
        [4, '#d08a5a'],
        [12, '#d08a5a'],
        [8, '#c8c8d4'],
        [28, '#c8c8d4'],
        [36, '#a8a4b0'],
      ] as const) {
        const by = x === 8 ? low - 3 : low;
        box(p, x, by, 8, 3, c);
      }
      break;
    }
    case 'carpenter': {
      // 위: 판자 묶음과 작은 의자 · 아래: 통나무 끝
      for (let i = 0; i < 4; i++) box(p, 4 + i * 2, top, 2, 9, i % 2 ? WOOD.light : WOOD.base);
      box(p, 20, top - 4, 8, 2, WOOD.base);
      p.rect(20, top - 4, 1, 4, WOOD.dark);
      p.rect(27, top - 4, 1, 4, WOOD.dark);
      p.rect(20, top - 9, 1, 5, WOOD.dark);
      for (const x of [34, 40]) box(p, x, top, 5, 7, '#9a5a28');
      for (const x of [5, 15, 25, 35]) {
        p.rect(x, low - 8, 8, 8, '#c8a070');
        p.rect(x + 2, low - 6, 4, 4, '#a88050');
        p.rect(x + 3, low - 5, 2, 2, '#c8a070');
        p.rect(x, low - 8, 8, 1, '#dcc090');
      }
      break;
    }
    case 'tailor': {
      // 위: 개어 놓은 옷 더미 · 아래: 실타래
      const cloth = ['#e88aa8', '#7090c8', '#f2d488', '#74b47c', '#b9a6e8'];
      put(top, [3, 12, 21, 30, 39], (x, by, i) => {
        box(p, x, by, 7, 3, cloth[i]!);
        box(p, x, by - 3, 7, 3, cloth[(i + 2) % 5]!);
        box(p, x, by - 6, 7, 3, cloth[(i + 4) % 5]!);
      });
      put(low, [5, 12, 19, 26, 33, 40], (x, by, i) => {
        const c = cloth[i % 5]!;
        p.rect(x, by - 6, 5, 1, WOOD.base);
        p.rect(x, by - 1, 5, 1, WOOD.base);
        p.rect(x + 1, by - 5, 3, 4, c);
        p.rect(x + 1, by - 5, 1, 4, shade(c, 1.15));
      });
      break;
    }
    case 'grocer': {
      // 위: 유리병(잼·꿀) · 아래: 빵과 산딸기 바구니
      const jars = ['#d95b4b', '#e0a843', '#b04868', '#f0c860', '#8fbf6a'];
      put(top, [3, 12, 21, 30, 39], (x, by, i) => {
        box(p, x, by, 6, 7, jars[i]!);
        p.rect(x + 1, by - 8, 4, 1, '#fbf6ea');
        p.rect(x + 1, by - 6, 1, 3, '#ffffff');
      });
      for (const x of [4, 14]) {
        box(p, x, low, 9, 4, '#d8a058');
        p.rect(x + 2, low - 4, 1, 1, '#b07838');
        p.rect(x + 5, low - 4, 1, 1, '#b07838');
      }
      for (const x of [27, 37]) {
        box(p, x, low, 8, 4, '#a87e52');
        for (let k = 0; k < 6; k++)
          p.set(x + 1 + k, low - 5 - (k % 2), k % 3 === 0 ? '#e05a6a' : '#c43a4a');
      }
      break;
    }
  }
  seasonTrim(p, season);
  return p;
}

/** 계산대: 위에 가게 물건 몇 개, 나무 상판, 가게 색 앞판(널빤지 결 + 가운데 무늬 판) */
export function drawShopCounter(id: ShopKeeperId): PixelBuf {
  const p = new PixelBuf(COUNTER_W, COUNTER_H);
  const c = SHOP_COLOR[id];
  // 상판
  p.rect(0, 6, COUNTER_W, 4, WOOD.base);
  p.rect(0, 6, COUNTER_W, 1, WOOD.light);
  p.rect(0, 9, COUNTER_W, 1, WOOD.deep);
  // 앞판: 가게 색 널빤지 (6px마다 이음매, 점찍기 결)
  for (let y = 10; y < COUNTER_H; y++)
    for (let x = 1; x < COUNTER_W - 1; x++) {
      let col = c.base;
      if (x % 8 === 1) col = c.light;
      else if (x % 8 === 0) col = c.dark;
      else if (hash01(x, y, 3) < 0.08) col = shade(c.base, 0.92);
      if (y === 10) col = shade(c.base, 0.7);
      if (y === COUNTER_H - 1) col = c.dark;
      p.set(x, y, col);
    }
  p.rect(0, 10, 1, COUNTER_H - 10, WOOD.dark);
  p.rect(COUNTER_W - 1, 10, 1, COUNTER_H - 10, WOOD.deep);
  // 가운데 무늬 판 (크림 바탕 + 테)
  const ex = COUNTER_W / 2 - 6;
  const ey = 10 + Math.floor((COUNTER_H - 10 - 12) / 2);
  p.rect(ex, ey, 12, 12, WOOD.ink);
  p.rect(ex + 1, ey + 1, 10, 10, '#f4ead2');
  emblem(p, id, ex + 2, ey + 2, c.dark, c.light);
  // 위에 놓인 물건 (가게마다 둘)
  const on: Record<ShopKeeperId, [number, number, string][]> = {
    produce: [
      [6, 4, '#e0a050'],
      [36, 5, '#8fbf6a'],
    ],
    fish: [
      [5, 3, '#8fd0e8'],
      [36, 4, '#d8d0b8'],
    ],
    smith: [
      [5, 3, '#c8c8d4'],
      [37, 4, '#d08a5a'],
    ],
    carpenter: [
      [4, 2, WOOD.light],
      [36, 5, '#9a5a28'],
    ],
    tailor: [
      [5, 3, '#e88aa8'],
      [37, 4, '#7090c8'],
    ],
    grocer: [
      [5, 4, '#d8a058'],
      [36, 5, '#d95b4b'],
    ],
  };
  for (const [x, h, col] of on[id]) box(p, x, 6, 7, h, col);
  return p;
}

/** 구석 꾸밈 (한 칸 폭, 바닥이 칸 아래 끝) */
export type ShopDeco = 'barrel' | 'crates' | 'plant' | 'bench';
export const DECO_SIZE: Record<ShopDeco, [number, number]> = {
  barrel: [16, 20],
  crates: [16, 20],
  plant: [16, 24],
  bench: [16, 12],
};

export function drawShopDeco(kind: ShopDeco): PixelBuf {
  const [w, h] = DECO_SIZE[kind];
  const p = new PixelBuf(w, h);
  if (kind === 'barrel') {
    for (let y = 2; y < h; y++) {
      const bulge = y > 5 && y < h - 4 ? 0 : 1;
      p.rect(2 + bulge, y, 12 - bulge * 2, 1, WOOD.base);
      p.set(2 + bulge, y, WOOD.light);
      p.set(13 - bulge, y, WOOD.deep);
    }
    for (const y of [5, h - 5]) p.rect(2, y, 12, 1, '#6e6a72');
    p.rect(3, 0, 10, 3, WOOD.light);
    p.rect(4, 1, 8, 1, WOOD.dark);
  } else if (kind === 'crates') {
    for (const [y0, x0] of [
      [h - 10, 1],
      [h - 19, 3],
    ] as const) {
      p.rect(x0, y0, 12, 10, WOOD.base);
      p.rect(x0, y0, 12, 1, WOOD.light);
      p.rect(x0, y0 + 9, 12, 1, WOOD.deep);
      p.rect(x0, y0, 1, 10, WOOD.light);
      p.rect(x0 + 11, y0, 1, 10, WOOD.deep);
      for (let i = 0; i < 8; i++) p.set(x0 + 2 + i, y0 + 1 + i, WOOD.dark);
    }
  } else if (kind === 'plant') {
    box(p, 4, h, 8, 7, '#b8643a');
    p.rect(4, h - 7, 8, 1, '#d08050');
    const leaf = ['#4f8346', '#6a9c58', '#93c47d'];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const r = 2 + hash01(i, 0, 5) * 5;
      const x = Math.round(8 + Math.cos(a) * r);
      const y = Math.round(h - 12 + Math.sin(a) * r * 0.9);
      p.set(x, y, leaf[i % 3]!);
      p.set(x, y + 1, leaf[(i + 1) % 3]!);
    }
    p.rect(7, h - 12, 2, 5, '#4f8346');
  } else {
    p.rect(1, 2, 14, 3, WOOD.base);
    p.rect(1, 2, 14, 1, WOOD.light);
    p.rect(1, 4, 14, 1, WOOD.deep);
    for (const x of [2, 12]) p.rect(x, 5, 2, h - 5, WOOD.dark);
  }
  return p;
}
