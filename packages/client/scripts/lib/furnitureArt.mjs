// 집 안 가구 그림 (furniture.png, docs/GAME_DATA.md 21장). p는 Pixels: rect(x, y, w, h, c)·set(x, y, c)·circle(cx, cy, r, c)
// 좌표는 그림 왼쪽 위 기준. foot = 차지하는 칸 수 [가로, 세로] (packages/shared/src/decor.ts의 DECOR_FOOT와 같음).
// 그림은 차지하는 칸의 아래쪽에 맞추고, 칸보다 크면 위로 솟음 (벽에 기대 선 느낌)
const WOOD = '#9a6a3c';
const WOOD_D = '#6a4428';
const WOOD_L = '#b8844f';
const INK = '#2b2233';
const SHADOW = '#00000033';

/** 2인용 침대: 2×2칸, 머리판이 위로 8px 솟음 */
function bigBed(p) {
  // 머리판
  p.rect(0, 0, 32, 12, WOOD_D);
  p.rect(1, 1, 30, 10, WOOD);
  p.rect(1, 1, 30, 2, WOOD_L);
  for (const x of [6, 15, 24]) p.rect(x, 4, 2, 6, WOOD_D);
  // 틀
  p.rect(0, 10, 32, 29, WOOD_D);
  // 매트리스·베개
  p.rect(2, 11, 28, 26, '#fbf6ea');
  p.rect(4, 12, 11, 6, '#ffffff');
  p.rect(17, 12, 11, 6, '#ffffff');
  p.rect(4, 17, 11, 1, '#e8dcc6');
  p.rect(17, 17, 11, 1, '#e8dcc6');
  // 이불 (접힌 윗단 + 체크무늬)
  p.rect(2, 20, 28, 17, '#5a8fd0');
  p.rect(2, 20, 28, 3, '#8ab4e8');
  p.rect(2, 23, 28, 1, '#3a6aa8');
  for (let x = 6; x < 30; x += 8) p.rect(x, 24, 2, 13, '#4a7cc0');
  for (let y = 28; y < 37; y += 6) p.rect(2, y, 28, 1, '#4a7cc0');
  // 다리·그림자
  p.rect(1, 37, 3, 2, WOOD_D);
  p.rect(28, 37, 3, 2, WOOD_D);
  p.rect(2, 39, 28, 1, SHADOW);
}

/** 식탁: 2×1칸, 위로 8px (식탁보·꽃병) */
function bigTable(p) {
  p.rect(0, 4, 32, 14, WOOD_D);
  p.rect(1, 4, 30, 12, WOOD);
  p.rect(1, 4, 30, 2, WOOD_L);
  // 식탁보
  p.rect(8, 5, 16, 11, '#fbf6ea');
  for (let x = 8; x < 24; x += 2) p.set(x, 15, '#f4b6c8');
  // 꽃병
  p.rect(14, 2, 4, 6, '#a8dcea');
  p.rect(15, 2, 1, 5, '#d8f0f6');
  p.set(13, 0, '#f4b6c8');
  p.set(15, 0, '#ffe38a');
  p.set(18, 1, '#f4b6c8');
  p.set(16, 1, '#6aae5c');
  // 접시
  p.rect(3, 9, 4, 3, '#efe2c9');
  p.rect(25, 9, 4, 3, '#efe2c9');
  // 다리
  p.rect(2, 18, 3, 5, WOOD_D);
  p.rect(27, 18, 3, 5, WOOD_D);
  p.rect(2, 23, 28, 1, SHADOW);
}

/** 의자: 1칸, 등받이가 위로 8px */
function bigChair(p) {
  p.rect(2, 0, 12, 12, WOOD_D);
  p.rect(3, 1, 10, 10, WOOD);
  p.rect(3, 1, 10, 2, WOOD_L);
  p.rect(5, 4, 6, 5, '#cf6b5c');
  p.rect(1, 11, 14, 5, WOOD_D);
  p.rect(2, 11, 12, 4, WOOD);
  p.rect(2, 11, 12, 1, WOOD_L);
  p.rect(2, 16, 2, 7, WOOD_D);
  p.rect(12, 16, 2, 7, WOOD_D);
  p.rect(2, 23, 12, 1, SHADOW);
}

/** 큰 러그: 3×2칸, 바닥에 깔림 (밟고 지나감) */
function bigRug(p) {
  p.rect(1, 1, 46, 30, '#a9514a');
  p.rect(2, 2, 44, 28, '#cf6b5c');
  p.rect(5, 5, 38, 22, '#ffe38a');
  p.rect(7, 7, 34, 18, '#cf6b5c');
  // 가운데 꽃
  p.rect(20, 12, 8, 8, '#ffe38a');
  p.rect(22, 10, 4, 12, '#ffe38a');
  p.rect(18, 14, 12, 4, '#ffe38a');
  p.rect(22, 14, 4, 4, '#f4b6c8');
  // 네 귀퉁이 잎
  for (const [x, y] of [
    [10, 10],
    [36, 10],
    [10, 20],
    [36, 20],
  ])
    p.rect(x, y, 2, 2, '#8fd066');
  // 술
  for (let x = 2; x < 46; x += 3) {
    p.set(x, 0, '#efe2c9');
    p.set(x, 31, '#efe2c9');
  }
}

/** 책장: 2×1칸, 위로 16px (벽에 기대 섬) */
function bigShelf(p) {
  p.rect(0, 0, 32, 32, WOOD_D);
  p.rect(1, 1, 30, 30, WOOD);
  p.rect(1, 1, 30, 1, WOOD_L);
  const books = ['#cf6b5c', '#5a8fd0', '#8fd066', '#ffe38a', '#f4b6c8', '#a87c53', '#4a4252'];
  let k = 0;
  for (const y of [2, 11, 20]) {
    p.rect(2, y + 7, 28, 2, WOOD_D);
    let x = 3;
    while (x < 28) {
      const w = 2 + (k % 3 === 0 ? 1 : 0);
      const h = 5 + ((k * 7) % 3);
      if (k % 9 === 4) {
        // 기울어진 책
        p.rect(x, y + 7 - 3, 4, 3, books[k % books.length]);
        x += 5;
      } else {
        p.rect(x, y + 7 - h, w, h, books[k % books.length]);
        p.set(x, y + 7 - h, '#ffffff55');
        x += w + 1;
      }
      k++;
    }
  }
  p.rect(0, 31, 32, 1, SHADOW);
}

/** 소파: 2×1칸, 등받이가 위로 8px */
function bigSofa(p) {
  p.rect(1, 0, 30, 12, '#3b713c');
  p.rect(2, 1, 28, 10, '#6a9c58');
  p.rect(2, 1, 28, 2, '#93c47d');
  p.rect(16, 2, 1, 9, '#4f8f4d');
  // 쿠션
  p.rect(4, 3, 6, 6, '#ffe38a');
  p.rect(22, 3, 6, 6, '#f4b6c8');
  // 팔걸이
  p.rect(0, 8, 5, 13, '#3b713c');
  p.rect(1, 8, 3, 12, '#4f8f4d');
  p.rect(27, 8, 5, 13, '#3b713c');
  p.rect(28, 8, 3, 12, '#4f8f4d');
  // 앉는 곳
  p.rect(5, 11, 22, 9, '#7fb069');
  p.rect(5, 11, 22, 1, '#93c47d');
  p.rect(16, 11, 1, 9, '#6a9c58');
  p.rect(5, 20, 22, 1, '#3b713c');
  p.rect(2, 21, 3, 2, WOOD_D);
  p.rect(27, 21, 3, 2, WOOD_D);
  p.rect(1, 23, 30, 1, SHADOW);
}

/** 스탠드: 1칸, 위로 16px */
function bigLamp(p) {
  p.rect(3, 0, 10, 2, '#d9b06a');
  p.rect(2, 2, 12, 8, '#f2d6a0');
  p.rect(4, 3, 8, 6, '#fff3c0');
  p.rect(2, 9, 12, 1, '#d9b06a');
  p.rect(7, 10, 2, 18, '#4a4252');
  p.rect(4, 28, 8, 3, INK);
  p.rect(5, 28, 6, 1, '#4a4252');
  p.rect(3, 31, 10, 1, SHADOW);
}

/** 괘종시계: 1칸, 위로 16px */
function bigClock(p) {
  p.rect(2, 0, 12, 4, WOOD_D);
  p.rect(1, 2, 14, 2, WOOD_D);
  p.rect(3, 4, 10, 27, WOOD_D);
  p.rect(4, 4, 8, 26, WOOD);
  p.circle(8, 9, 4, '#fbf6ea');
  p.set(8, 6, INK);
  p.set(8, 7, INK);
  p.set(8, 8, INK);
  p.set(9, 9, INK);
  p.set(10, 9, INK);
  p.rect(5, 15, 6, 12, '#4a4252');
  p.rect(7, 15, 2, 8, '#c8a060');
  p.circle(8, 23, 2, '#ffd24a');
  p.rect(2, 30, 12, 2, WOOD_D);
  p.rect(2, 31, 12, 1, SHADOW);
}

/** 집 안 가구. foot = 차지하는 칸, flat = 바닥에 깔림 */
export const BIG_FURNITURE = {
  bed: { w: 32, h: 40, foot: [2, 2], draw: bigBed },
  table: { w: 32, h: 24, foot: [2, 1], draw: bigTable },
  chair: { w: 16, h: 24, foot: [1, 1], draw: bigChair },
  rug: { w: 48, h: 32, foot: [3, 2], draw: bigRug, flat: true },
  bookshelf: { w: 32, h: 32, foot: [2, 1], draw: bigShelf },
  sofa: { w: 32, h: 24, foot: [2, 1], draw: bigSofa },
  floor_lamp: { w: 16, h: 32, foot: [1, 1], draw: bigLamp },
  grandfather_clock: { w: 16, h: 32, foot: [1, 1], draw: bigClock },
};
