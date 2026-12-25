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

// ── 작업대 가구 ─────────────────────────────────────────

/** 협탁: 1칸, 서랍 둘 + 작은 촛대 */
function nightstand(p) {
  p.rect(7, 0, 2, 3, '#fbf6ea');
  p.set(7, 0, '#ffe38a');
  p.rect(6, 3, 4, 1, '#d9b06a');
  p.rect(1, 4, 14, 13, WOOD_D);
  p.rect(2, 4, 12, 12, WOOD);
  p.rect(2, 4, 12, 2, WOOD_L);
  p.rect(2, 9, 12, 1, WOOD_D);
  p.rect(7, 7, 2, 1, '#ffd24a');
  p.rect(7, 12, 2, 1, '#ffd24a');
  p.rect(2, 17, 2, 2, WOOD_D);
  p.rect(12, 17, 2, 2, WOOD_D);
  p.rect(2, 19, 12, 1, SHADOW);
}

/** 화분 선반: 2×1칸, 위로 16px. 선반 셋에 화분 다섯 */
function plantShelf(p) {
  p.rect(1, 0, 2, 32, WOOD_D);
  p.rect(29, 0, 2, 32, WOOD_D);
  for (const y of [12, 22, 30]) {
    p.rect(1, y, 30, 2, WOOD);
    p.rect(1, y, 30, 1, WOOD_L);
  }
  const pot = (x, y, leaf, flower) => {
    p.rect(x, y - 4, 6, 4, '#cf6b5c');
    p.rect(x, y - 4, 6, 1, '#e8907e');
    p.circle(x + 3, y - 7, 3, leaf);
    if (flower) p.set(x + 3, y - 9, flower);
  };
  pot(5, 12, '#6aae5c', '#f4b6c8');
  pot(19, 12, '#4f8f4d', null);
  pot(4, 22, '#6aae5c', '#ffe38a');
  pot(13, 22, '#4f8f4d', '#fbf6ea');
  pot(22, 22, '#6aae5c', '#f4b6c8');
  // 늘어진 덩굴
  for (let y = 13; y < 20; y += 2) p.set(25, y, '#6aae5c');
  p.rect(2, 31, 28, 1, SHADOW);
}

/** 무쇠 난로: 1칸, 연통이 위로 16px. 불빛 */
function woodStove(p) {
  p.rect(6, 0, 4, 12, '#4a4252');
  p.rect(7, 0, 1, 12, '#5a5262');
  p.rect(5, 10, 6, 2, INK);
  p.rect(1, 12, 14, 16, INK);
  p.rect(2, 12, 12, 15, '#4a4252');
  p.rect(2, 12, 12, 2, '#6a6272');
  p.rect(4, 16, 8, 8, INK);
  p.rect(5, 18, 6, 6, '#e8784a');
  p.rect(6, 19, 4, 4, '#ffd24a');
  p.set(7, 20, '#fff3c0');
  p.rect(2, 28, 2, 3, INK);
  p.rect(12, 28, 2, 3, INK);
  p.rect(2, 31, 12, 1, SHADOW);
}

/** 어항: 2×1칸, 위로 8px. 물고기 둘, 물풀, 거품 */
function fishTank(p) {
  p.rect(0, 0, 32, 16, '#a8dcea');
  p.rect(0, 0, 32, 1, '#fbf6ea');
  p.rect(0, 0, 1, 16, '#d8f0f6');
  p.rect(31, 0, 1, 16, '#d8f0f6');
  p.rect(1, 3, 30, 13, '#5aaad0');
  p.rect(1, 3, 30, 1, '#8fd0e8');
  p.rect(1, 13, 30, 3, '#eedca4');
  for (const x of [4, 6, 25]) p.rect(x, 7, 1, 6, '#4f8f4d');
  // 물고기는 그리지 않음: 넣은 물고기만 게임에서 헤엄침 (decorView tankFish)
  p.set(18, 5, '#fbf6ea');
  p.set(19, 3, '#fbf6ea');
  // 받침
  p.rect(0, 16, 32, 6, WOOD_D);
  p.rect(1, 16, 30, 5, WOOD);
  p.rect(1, 16, 30, 1, WOOD_L);
  p.rect(1, 22, 3, 1, WOOD_D);
  p.rect(28, 22, 3, 1, WOOD_D);
  p.rect(1, 23, 30, 1, SHADOW);
}

/** 큰 어항 3×1 (48×32): 넓은 유리, 돌 아치·물풀, 아래는 문 둘 달린 장. 물고기는 게임에서 헤엄침 (decorView tankFish) */
function bigTank(p) {
  // 뚜껑·불빛
  p.rect(0, 0, 48, 2, '#4a4252');
  p.rect(2, 1, 44, 1, '#fff3c0');
  // 유리와 물
  p.rect(0, 2, 48, 20, '#a8dcea');
  p.rect(0, 2, 1, 20, '#d8f0f6');
  p.rect(47, 2, 1, 20, '#d8f0f6');
  p.rect(1, 4, 46, 14, '#4f9ccc');
  p.rect(1, 4, 46, 1, '#8fd0e8');
  p.rect(1, 10, 46, 8, '#4890c0');
  // 모래·자갈
  p.rect(1, 17, 46, 5, '#eedca4');
  p.rect(1, 17, 46, 1, '#f6e8bc');
  for (const [x, c] of [
    [5, '#c8a878'],
    [13, '#d8b4a0'],
    [22, '#c8a878'],
    [33, '#b8c8d8'],
    [41, '#d8b4a0'],
  ])
    p.rect(x, 19, 2, 1, c);
  // 돌 아치 (가운데 오른쪽)
  p.rect(28, 12, 3, 6, '#8a8c96');
  p.rect(36, 12, 3, 6, '#8a8c96');
  p.rect(28, 10, 11, 3, '#9a9ca6');
  p.rect(29, 10, 9, 1, '#b4b6c0');
  p.rect(31, 13, 5, 4, '#3a6e98');
  // 물풀 (왼쪽 무리, 오른쪽 끝)
  for (const [x, top, c] of [
    [3, 8, '#4f8f4d'],
    [5, 6, '#6aa84f'],
    [7, 9, '#4f8f4d'],
    [43, 7, '#6aa84f'],
    [45, 10, '#4f8f4d'],
  ])
    p.rect(x, top, 1, 17 - top, c);
  p.rect(4, 11, 1, 1, '#6aa84f');
  p.rect(6, 9, 1, 1, '#8cc46a');
  p.rect(44, 10, 1, 1, '#8cc46a');
  // 물방울
  p.set(20, 7, '#fbf6ea');
  p.set(21, 5, '#fbf6ea');
  p.set(40, 8, '#fbf6ea');
  // 유리 반짝임
  p.rect(2, 5, 1, 4, '#d8f0f6');
  // 장 (문 둘, 손잡이)
  p.rect(0, 22, 48, 9, WOOD_D);
  p.rect(1, 22, 46, 8, WOOD);
  p.rect(1, 22, 46, 1, WOOD_L);
  p.rect(3, 24, 19, 5, WOOD_D);
  p.rect(4, 24, 17, 4, WOOD_L);
  p.rect(26, 24, 19, 5, WOOD_D);
  p.rect(27, 24, 17, 4, WOOD_L);
  p.rect(20, 26, 1, 1, INK);
  p.rect(27, 26, 1, 1, INK);
  p.rect(1, 31, 46, 1, SHADOW);
}

// ── 계절 가구 (잡화점) ──────────────────────────────────

/** 봄: 벚꽃 꽃병, 1칸 위로 8px */
function cherryVase(p) {
  for (const [x, y, c] of [
    [3, 2, '#f4b6c8'],
    [5, 0, '#fbf6ea'],
    [9, 1, '#f4b6c8'],
    [12, 3, '#f4b6c8'],
    [4, 6, '#fbf6ea'],
    [11, 6, '#f4b6c8'],
    [7, 3, '#e8a0b8'],
  ])
    p.rect(x, y, 2, 2, c);
  p.rect(6, 4, 1, 8, '#7a5236');
  p.rect(9, 3, 1, 9, '#7a5236');
  p.rect(5, 12, 6, 9, '#5a8fd0');
  p.rect(5, 12, 6, 1, '#8ab4e8');
  p.rect(6, 15, 4, 1, '#fbf6ea');
  p.rect(4, 20, 8, 3, WOOD);
  p.rect(4, 23, 8, 1, SHADOW);
}

/** 봄: 파스텔 러그 3×2 */
function pastelRug(p) {
  p.rect(1, 1, 46, 30, '#a8dcea');
  p.rect(2, 2, 44, 28, '#d8f0f6');
  for (let x = 4; x < 44; x += 8) p.rect(x, 4, 4, 24, '#f4b6c8');
  for (let y = 8; y < 26; y += 8) p.rect(4, y, 40, 2, '#fbf6ea');
  for (let x = 2; x < 46; x += 3) {
    p.set(x, 0, '#fbf6ea');
    p.set(x, 31, '#fbf6ea');
  }
}

/** 여름: 조개 등, 1칸 위로 8px. 불빛 */
function shellLamp(p) {
  p.circle(8, 6, 6, '#f4b6c8');
  p.circle(8, 6, 4, '#fff3c0');
  for (const x of [4, 8, 12]) p.rect(x, 1, 1, 9, '#e8a0b8');
  p.rect(2, 10, 12, 2, '#e8a0b8');
  p.rect(7, 12, 2, 7, '#eedca4');
  p.rect(4, 19, 8, 3, '#dcc68b');
  p.rect(4, 19, 8, 1, '#eedca4');
  p.rect(4, 22, 8, 1, SHADOW);
}

/** 여름: 해먹, 2×1칸 위로 8px. 기둥 둘 사이에 줄무늬 천이 처짐 + 베개 */
function hammock(p) {
  p.rect(0, 1, 3, 21, WOOD_D);
  p.rect(29, 1, 3, 21, WOOD_D);
  p.rect(1, 1, 1, 20, WOOD);
  p.rect(30, 1, 1, 20, WOOD);
  p.rect(0, 0, 3, 2, WOOD_L);
  p.rect(29, 0, 3, 2, WOOD_L);
  const sag = (x) => Math.round(6 * Math.sin(((x - 5) / 21) * Math.PI));
  // 줄: 기둥 위에서 천 끝까지
  for (let k = 0; k < 3; k++) {
    p.set(3 + k, 3 + k, '#efe2c9');
    p.set(28 - k, 3 + k, '#efe2c9');
  }
  // 천 (아래 그늘 + 줄무늬)
  for (let x = 5; x <= 26; x++) {
    const y = 6 + sag(x);
    p.rect(x, y, 1, 7, '#a9514a');
    p.rect(x, y, 1, 6, x % 4 < 2 ? '#ffe38a' : '#cf6b5c');
    p.set(x, y, '#fbf6ea');
  }
  // 베개
  p.rect(6, 6, 6, 4, '#fbf6ea');
  p.rect(6, 9, 6, 1, '#e8dcc6');
  p.rect(1, 22, 30, 2, SHADOW);
}

/** 가을: 호박 등, 1칸. 불빛 */
function pumpkinLamp(p) {
  p.rect(7, 1, 2, 3, '#4f8f4d');
  p.circle(8, 9, 6, '#e8784a');
  p.rect(2, 7, 12, 6, '#e8784a');
  p.rect(5, 4, 1, 10, '#c85a3a');
  p.rect(10, 4, 1, 10, '#c85a3a');
  p.rect(5, 7, 2, 2, '#ffe38a');
  p.rect(9, 7, 2, 2, '#ffe38a');
  p.rect(6, 11, 4, 1, '#ffe38a');
  p.rect(3, 15, 10, 1, SHADOW);
}

/** 가을: 단풍 러그 3×2 */
function mapleRug(p) {
  p.rect(1, 1, 46, 30, '#7e3a35');
  p.rect(2, 2, 44, 28, '#c85a3a');
  p.rect(5, 5, 38, 22, '#e8784a');
  const leaf = (cx, cy, c) => {
    p.rect(cx - 1, cy - 3, 2, 6, c);
    p.rect(cx - 3, cy - 1, 6, 2, c);
    p.set(cx - 2, cy - 2, c);
    p.set(cx + 1, cy - 2, c);
    p.set(cx, cy + 3, '#7e3a35');
  };
  leaf(12, 11, '#ffd24a');
  leaf(24, 16, '#ffe38a');
  leaf(36, 11, '#ffd24a');
  leaf(17, 21, '#cf6b5c');
  leaf(31, 21, '#cf6b5c');
  for (let x = 2; x < 46; x += 3) {
    p.set(x, 0, '#efe2c9');
    p.set(x, 31, '#efe2c9');
  }
}

/** 겨울: 벽난로, 2×1칸 위로 16px. 불빛 */
function fireplace(p) {
  p.rect(0, 0, 32, 4, '#aea594');
  p.rect(0, 0, 32, 1, '#e2dccf');
  p.rect(2, 4, 28, 27, '#cfc7b8');
  for (const [x, y] of [
    [2, 8],
    [10, 12],
    [22, 8],
    [4, 20],
    [24, 22],
  ])
    p.rect(x, y, 6, 1, '#aea594');
  p.rect(8, 12, 16, 19, INK);
  p.rect(9, 13, 14, 18, '#4a4252');
  // 장작과 불
  p.rect(10, 27, 12, 3, '#7a5236');
  p.rect(11, 19, 10, 8, '#e8784a');
  p.rect(13, 16, 6, 11, '#ffd24a');
  p.rect(15, 20, 2, 6, '#fff3c0');
  // 선반 위 양말
  p.rect(5, 4, 3, 5, '#cf6b5c');
  p.rect(5, 4, 3, 1, '#fbf6ea');
  p.rect(24, 4, 3, 5, '#4f8f4d');
  p.rect(24, 4, 3, 1, '#fbf6ea');
  p.rect(1, 31, 30, 1, SHADOW);
}

/** 겨울: 눈사람 인형, 1칸 위로 4px */
function snowmanDoll(p) {
  p.rect(5, 0, 6, 3, INK);
  p.rect(4, 3, 8, 1, INK);
  p.circle(8, 7, 4, '#fbf6ea');
  p.set(6, 6, INK);
  p.set(9, 6, INK);
  p.rect(8, 8, 2, 1, '#e8784a');
  p.rect(4, 10, 8, 2, '#cf6b5c');
  p.rect(10, 11, 2, 3, '#cf6b5c');
  p.circle(8, 15, 4, '#ffffff');
  p.set(8, 13, INK);
  p.set(8, 15, INK);
  p.rect(3, 19, 10, 1, SHADOW);
}

// ── 벽에 거는 것 (한 칸, 벽지 위) ───────────────────────

// 사진 액자 (벽, 32×24 — 2칸): 나무 틀 + 안쪽 24×16 사진 자리 (4, 3)부터. 사진을 걸면 화면이 그 위에 사진을 그림
// (client/src/world/photoFrameView.ts PHOTO_AT). 빈 액자는 크림색 바탕에 연필 선 산·해
function photoFrame(p) {
  // 걸이 끈
  p.set(15, 0, WOOD_D);
  p.set(16, 0, WOOD_D);
  p.set(14, 1, WOOD_D);
  p.set(17, 1, WOOD_D);
  // 틀 (위·왼쪽 밝게, 아래·오른쪽 어둡게)
  p.rect(2, 1, 28, 21, WOOD);
  p.rect(2, 1, 28, 1, WOOD_L);
  p.rect(2, 1, 1, 21, WOOD_L);
  p.rect(2, 21, 28, 1, WOOD_D);
  p.rect(29, 1, 1, 21, WOOD_D);
  // 안쪽 매트 한 줄
  p.rect(3, 2, 26, 18, '#e6dcc4');
  // 사진 자리 (빈 액자)
  p.rect(4, 3, 24, 16, '#f4eedd');
  p.rect(9, 12, 5, 1, '#c8c0b0');
  p.rect(8, 13, 7, 1, '#c8c0b0');
  p.rect(14, 10, 3, 1, '#b8b0a0');
  p.rect(13, 11, 5, 1, '#b8b0a0');
  p.rect(12, 12, 8, 1, '#b8b0a0');
  p.rect(6, 14, 20, 1, '#d0c8b8');
  p.circle(22, 7, 1.5, '#e8d8a8');
  // 그림자
  p.rect(3, 22, 27, 1, '#00000022');
}

function painting(p) {
  p.rect(1, 2, 14, 11, '#d9a83a');
  p.rect(2, 3, 12, 9, '#a8dcea');
  p.rect(2, 8, 12, 4, '#7fb069');
  p.rect(2, 8, 12, 1, '#93c47d');
  p.circle(10, 5, 1, '#ffe38a');
  p.set(4, 9, '#f4b6c8');
  p.set(7, 10, '#fbf6ea');
  p.rect(5, 6, 3, 2, '#6aae5c');
  p.set(6, 8, '#7a5236');
  p.rect(1, 13, 14, 1, '#00000022');
}

function wallClock(p) {
  p.circle(8, 7, 6, WOOD_D);
  p.circle(8, 7, 5, '#fbf6ea');
  for (const [x, y] of [
    [8, 3],
    [12, 7],
    [8, 11],
    [4, 7],
  ])
    p.set(x, y, INK);
  p.rect(8, 4, 1, 4, INK);
  p.rect(8, 7, 3, 1, INK);
  p.rect(2, 14, 12, 1, '#00000022');
}

function wreath(p) {
  p.circle(8, 7, 6, '#4f8f4d');
  p.circle(8, 7, 3, '#efe2c9');
  for (const [x, y, c] of [
    [4, 4, '#f4b6c8'],
    [11, 3, '#ffe38a'],
    [12, 9, '#f4b6c8'],
    [5, 11, '#ffe38a'],
    [3, 8, '#fbf6ea'],
  ])
    p.rect(x, y, 2, 2, c);
  p.rect(6, 12, 4, 2, '#cf6b5c');
  p.rect(7, 12, 2, 4, '#cf6b5c');
}

/** 물고기 탁본: 나무 틀 + 한지 + 먹으로 찍은 물고기 (어떤 물고기인지는 게임에서 이름표로) */
function fishPrint(p) {
  p.rect(0, 1, 16, 13, WOOD_D);
  p.rect(1, 2, 14, 11, '#f4ead2');
  p.rect(1, 2, 14, 1, '#fbf6ea');
  // 먹 물고기: 몸통·꼬리·지느러미, 눈은 한지 색
  p.rect(4, 6, 6, 3, '#3a3440');
  p.rect(3, 7, 1, 1, '#3a3440');
  p.rect(10, 7, 1, 1, '#3a3440');
  p.rect(11, 5, 1, 5, '#3a3440');
  p.rect(12, 4, 1, 2, '#3a3440');
  p.rect(12, 9, 1, 2, '#3a3440');
  p.rect(6, 5, 3, 1, '#4a4452');
  p.rect(6, 9, 2, 1, '#4a4452');
  p.set(5, 7, '#f4ead2');
  // 붉은 낙관
  p.rect(12, 11, 2, 1, '#cf4b3c');
  p.rect(0, 14, 16, 1, '#00000022');
}

// ── 옆모습 (가구 돌리기, shared DECOR_TURNS) ──────────────────
// 오른쪽을 보는 그림. 왼쪽을 볼 때는 게임에서 좌우로 뒤집음. 가로·세로 칸이 바뀜 (2×1 → 1×2)

/** 의자 옆모습: 등받이가 왼쪽, 앉는 곳이 오른쪽 */
function sideChair(p) {
  p.rect(2, 0, 4, 18, WOOD_D);
  p.rect(3, 1, 2, 16, WOOD);
  p.rect(3, 1, 2, 1, WOOD_L);
  p.rect(2, 11, 12, 5, WOOD_D);
  p.rect(3, 11, 11, 4, WOOD);
  p.rect(3, 11, 11, 1, WOOD_L);
  p.rect(6, 12, 6, 2, '#cf6b5c');
  p.rect(3, 16, 2, 7, WOOD_D);
  p.rect(12, 16, 2, 7, WOOD_D);
  p.rect(2, 23, 12, 1, SHADOW);
}

/** 식탁 세로: 1×2칸, 위로 8px */
function sideTable(p) {
  p.rect(0, 4, 16, 30, WOOD_D);
  p.rect(1, 4, 14, 28, WOOD);
  p.rect(1, 4, 14, 2, WOOD_L);
  p.rect(4, 8, 8, 20, '#fbf6ea');
  for (let y = 8; y < 28; y += 2) p.set(11, y, '#f4b6c8');
  p.rect(6, 2, 4, 6, '#a8dcea');
  p.rect(7, 2, 1, 5, '#d8f0f6');
  p.set(5, 0, '#f4b6c8');
  p.set(8, 1, '#ffe38a');
  p.set(10, 1, '#6aae5c');
  p.rect(6, 12, 4, 3, '#efe2c9');
  p.rect(6, 23, 4, 3, '#efe2c9');
  p.rect(1, 34, 3, 5, WOOD_D);
  p.rect(12, 34, 3, 5, WOOD_D);
  p.rect(1, 39, 14, 1, SHADOW);
}

/** 소파 옆모습: 1×2칸, 등받이가 왼쪽 벽 쪽, 위로 8px */
function sideSofa(p) {
  // 위·아래 팔걸이
  p.rect(1, 0, 14, 7, '#3b713c');
  p.rect(2, 1, 12, 5, '#4f8f4d');
  p.rect(1, 31, 14, 7, '#3b713c');
  p.rect(2, 32, 12, 5, '#4f8f4d');
  // 등받이 (왼쪽)
  p.rect(0, 5, 6, 28, '#3b713c');
  p.rect(1, 6, 4, 26, '#6a9c58');
  p.rect(1, 6, 1, 26, '#93c47d');
  // 앉는 곳
  p.rect(6, 7, 9, 24, '#7fb069');
  p.rect(6, 7, 1, 24, '#93c47d');
  p.rect(6, 19, 9, 1, '#6a9c58');
  // 쿠션
  p.rect(5, 9, 4, 6, '#ffe38a');
  p.rect(5, 23, 4, 6, '#f4b6c8');
  p.rect(2, 38, 2, 1, WOOD_D);
  p.rect(12, 38, 2, 1, WOOD_D);
  p.rect(1, 39, 14, 1, SHADOW);
}

/** 책장 옆모습: 1×2칸, 왼쪽 벽에 기대고 책등이 오른쪽, 위로 16px */
function sideShelf(p) {
  p.rect(0, 0, 16, 48, WOOD_D);
  p.rect(1, 1, 14, 46, WOOD);
  p.rect(1, 1, 14, 1, WOOD_L);
  p.rect(1, 1, 3, 46, WOOD_L);
  const books = ['#cf6b5c', '#5a8fd0', '#8fd066', '#ffe38a', '#f4b6c8', '#a87c53', '#4a4252'];
  let k = 0;
  for (const y0 of [3, 18, 33]) {
    p.rect(4, y0 + 13, 11, 1, WOOD_D);
    let y = y0;
    while (y < y0 + 12) {
      const h = 2 + (k % 3 === 0 ? 1 : 0);
      const w = 7 + ((k * 5) % 4);
      p.rect(15 - w, y, w, h, books[k % books.length]);
      p.set(15 - w, y, '#ffffff55');
      y += h + 1;
      k++;
    }
  }
  p.rect(0, 47, 16, 1, SHADOW);
}

/** 화분 선반 옆모습: 1×2칸, 위로 16px. 선반 기둥이 왼쪽·오른쪽, 화분이 위아래로 줄지어 */
function sidePlantShelf(p) {
  p.rect(1, 0, 2, 48, WOOD_D);
  p.rect(13, 0, 2, 48, WOOD_D);
  for (const y of [12, 28, 46]) {
    p.rect(1, y, 14, 2, WOOD);
    p.rect(1, y, 14, 1, WOOD_L);
  }
  const pot = (x, y, leaf, flower) => {
    p.rect(x, y - 4, 6, 4, '#cf6b5c');
    p.rect(x, y - 4, 6, 1, '#e8907e');
    p.circle(x + 3, y - 7, 3, leaf);
    if (flower) p.set(x + 3, y - 9, flower);
  };
  pot(5, 12, '#6aae5c', '#f4b6c8');
  pot(5, 28, '#4f8f4d', '#ffe38a');
  pot(5, 46, '#6aae5c', '#fbf6ea');
  for (let y = 13; y < 22; y += 2) p.set(12, y, '#6aae5c');
  p.rect(2, 47, 12, 1, SHADOW);
}

/** 어항 세로: 1×2칸, 위로 8px */
function sideFishTank(p) {
  p.rect(0, 0, 16, 32, '#a8dcea');
  p.rect(0, 0, 16, 1, '#fbf6ea');
  p.rect(0, 0, 1, 32, '#d8f0f6');
  p.rect(15, 0, 1, 32, '#d8f0f6');
  p.rect(1, 3, 14, 29, '#5aaad0');
  p.rect(1, 3, 14, 1, '#8fd0e8');
  p.rect(1, 28, 14, 4, '#eedca4');
  for (const y of [18, 21]) p.rect(3, y, 1, 7, '#4f8f4d');
  p.rect(12, 16, 1, 12, '#4f8f4d');
  // 물고기는 그리지 않음 (넣은 물고기만)
  p.set(10, 5, '#fbf6ea');
  p.set(11, 3, '#fbf6ea');
  p.rect(0, 32, 16, 6, WOOD_D);
  p.rect(1, 32, 14, 5, WOOD);
  p.rect(1, 32, 14, 1, WOOD_L);
  p.rect(1, 38, 3, 1, WOOD_D);
  p.rect(12, 38, 3, 1, WOOD_D);
  p.rect(1, 39, 14, 1, SHADOW);
}

/** 해먹 세로: 1×2칸, 위로 8px. 위·아래 기둥 사이에 천 */
function sideHammock(p) {
  p.rect(6, 0, 4, 12, WOOD_D);
  p.rect(7, 0, 2, 11, WOOD);
  p.rect(6, 34, 4, 5, WOOD_D);
  p.rect(7, 34, 2, 4, WOOD);
  for (let k = 0; k < 3; k++) p.set(8, 12 + k, '#efe2c9');
  for (let k = 0; k < 3; k++) p.set(8, 31 + k, '#efe2c9');
  for (let y = 15; y <= 30; y++) {
    const bulge = Math.round(2 * Math.sin(((y - 15) / 15) * Math.PI));
    p.rect(3 - bulge, y, 10 + bulge * 2, 1, y % 4 < 2 ? '#ffe38a' : '#cf6b5c');
    p.set(3 - bulge, y, '#fbf6ea');
    p.set(12 + bulge, y, '#a9514a');
  }
  p.rect(4, 15, 8, 4, '#fbf6ea');
  p.rect(4, 18, 8, 1, '#e8dcc6');
  p.rect(1, 38, 14, 2, SHADOW);
}

/** 벽난로 옆모습: 1×2칸, 왼쪽 벽에 붙고 불 구멍이 오른쪽, 위로 16px */
function sideFireplace(p) {
  p.rect(0, 0, 16, 48, '#aea594');
  p.rect(1, 1, 14, 46, '#cfc7b8');
  p.rect(1, 1, 3, 46, '#e2dccf');
  for (const [x, y] of [
    [5, 4],
    [9, 9],
    [5, 40],
    [9, 44],
  ])
    p.rect(x, y, 5, 1, '#aea594');
  p.rect(7, 14, 9, 24, INK);
  p.rect(8, 15, 8, 22, '#4a4252');
  p.rect(9, 32, 6, 4, '#7a5236');
  p.rect(9, 18, 6, 14, '#e8784a');
  p.rect(10, 21, 4, 11, '#ffd24a');
  p.rect(11, 25, 2, 6, '#fff3c0');
  p.rect(1, 47, 14, 1, SHADOW);
}

// ── 세트 가구 (shared furnitureSets.ts) ──

/** 그루터기 의자 (이끼숲 오두막): 나이테 윗면 + 이끼 */
function stumpStool(p) {
  p.rect(2, 4, 12, 11, WOOD_D);
  p.rect(3, 5, 10, 9, '#8a5e36');
  for (const x of [4, 7, 10]) p.rect(x, 7, 1, 7, '#74502e');
  // 윗면 (나이테)
  p.rect(2, 1, 12, 5, '#d9b07a');
  p.rect(2, 1, 12, 1, '#e8c898');
  p.rect(4, 2, 8, 3, '#c49a62');
  p.rect(6, 3, 4, 1, '#b08452');
  p.set(8, 3, '#8a5e36');
  // 이끼
  p.rect(2, 12, 4, 3, '#6aa84f');
  p.set(3, 11, '#8fd066');
  p.rect(11, 13, 3, 2, '#6aa84f');
  p.set(12, 12, '#8fd066');
  p.rect(1, 15, 14, 1, SHADOW);
}

/** 버섯 등 (이끼숲 오두막): 큰 버섯 갓이 따뜻하게 빛남 */
/** 은 촛대: 초 셋 (동굴 2층 은) */
function silverCandle(p) {
  for (const [x, y] of [
    [2, 5],
    [7, 3],
    [12, 5],
  ]) {
    p.rect(x, y, 2, 5, '#fbf6ea');
    p.set(x, y - 1, '#ff9a3a');
    p.set(x, y - 2, '#ffd24a');
  }
  p.rect(2, 10, 12, 1, '#e4ecf4');
  p.rect(3, 11, 10, 1, '#8a94a8');
  p.rect(7, 8, 2, 12, '#c4ccd8');
  p.rect(4, 20, 8, 1, '#e4ecf4');
  p.rect(3, 21, 10, 2, '#8a94a8');
}

/** 달빛 등: 달빛 유리공 (동굴 3층 달빛 광석) */
function moonLamp(p) {
  p.circle(8, 8, 6, '#7ad0e4');
  p.circle(7, 7, 4, '#b8f0f8');
  p.circle(6, 6, 1.6, '#ffffff');
  p.rect(6, 14, 4, 2, '#c4ccd8');
  p.rect(7, 16, 2, 4, '#8a94a8');
  p.rect(4, 20, 8, 3, '#5a6478');
}

function mushroomLamp(p) {
  // 갓
  p.rect(2, 4, 12, 6, '#c8553d');
  p.rect(3, 2, 10, 3, '#c8553d');
  p.rect(5, 1, 6, 2, '#d8705a');
  p.rect(3, 9, 10, 2, '#fff3c0');
  p.rect(4, 10, 8, 1, '#ffd24a');
  for (const [x, y] of [
    [5, 4],
    [10, 3],
    [8, 6],
    [12, 7],
    [3, 7],
  ])
    p.set(x, y, '#fbf6ea');
  // 줄기
  p.rect(6, 11, 4, 10, '#efe2c9');
  p.rect(6, 11, 1, 10, '#fbf6ea');
  p.rect(9, 11, 1, 10, '#d9c9a8');
  // 작은 버섯 + 받침 이끼
  p.rect(2, 18, 4, 2, '#d8705a');
  p.rect(3, 20, 2, 2, '#efe2c9');
  p.rect(1, 22, 14, 1, '#6aa84f');
  p.rect(1, 23, 14, 1, SHADOW);
}

/** 물결 그림 (물빛 다락, 벽걸이): 바다 물결과 작은 돛배 */
function wavePainting(p) {
  p.rect(1, 2, 14, 11, '#e8e0d0');
  p.rect(2, 3, 12, 9, '#a8dcea');
  p.rect(2, 3, 12, 3, '#d8f0f6');
  p.rect(2, 8, 12, 4, '#4f8fc0');
  for (const x of [2, 6, 10]) {
    p.rect(x, 7, 3, 1, '#ffffff');
    p.set(x + 1, 6, '#ffffff');
  }
  p.rect(2, 10, 12, 1, '#3a6aa8');
  // 돛배
  p.rect(9, 6, 4, 1, '#7a5236');
  p.rect(10, 3, 1, 3, '#7a5236');
  p.rect(11, 3, 2, 2, '#fbf6ea');
  p.rect(1, 13, 14, 1, '#00000022');
}

/** 빵 화덕 (보리빵 부엌): 벽돌 돔 + 불빛 입구 + 빵 */
function breadOven(p) {
  // 굴뚝
  p.rect(9, 0, 4, 6, '#8a5a48');
  p.rect(9, 0, 4, 1, '#a87060');
  // 돔
  p.rect(1, 8, 14, 18, '#b0654c');
  p.rect(2, 6, 12, 3, '#b0654c');
  p.rect(4, 5, 8, 2, '#c87a5c');
  for (let y = 9; y < 25; y += 4)
    for (let x = 1 + ((y >> 2) % 2) * 3; x < 15; x += 6) p.rect(x, y, 4, 1, '#8a4a38');
  // 입구 (불)
  p.rect(4, 14, 8, 8, '#3a2018');
  p.rect(5, 13, 6, 1, '#3a2018');
  p.rect(5, 18, 6, 4, '#e8784a');
  p.rect(6, 19, 4, 3, '#ffd24a');
  p.rect(7, 20, 2, 2, '#fff3c0');
  // 받침 + 빵 두 개
  p.rect(0, 26, 16, 5, '#9a9488');
  p.rect(0, 26, 16, 1, '#b8b2a6');
  p.rect(1, 23, 4, 3, '#d9a05a');
  p.rect(1, 23, 4, 1, '#f0c27a');
  p.rect(11, 23, 4, 3, '#d9a05a');
  p.rect(11, 23, 4, 1, '#f0c27a');
  p.rect(0, 31, 16, 1, SHADOW);
}

/** 그릇 찬장 (보리빵 부엌): 2×1, 위 칸 접시·병, 아래 문 두 짝 */
function cupboard(p) {
  p.rect(0, 0, 32, 30, WOOD_D);
  p.rect(1, 1, 30, 28, WOOD);
  p.rect(0, 0, 32, 2, WOOD_L);
  // 위 선반 둘
  p.rect(2, 3, 28, 13, '#6a4428');
  p.rect(2, 9, 28, 1, WOOD_L);
  p.rect(2, 15, 28, 1, WOOD_L);
  for (const x of [3, 9, 15]) {
    p.circle(x + 2, 6, 2, '#fbf6ea');
    p.set(x + 2, 6, '#a8dcea');
  }
  p.rect(22, 4, 3, 5, '#e8b04a');
  p.rect(26, 5, 3, 4, '#a8dcea');
  p.rect(4, 12, 6, 3, '#efe2c9');
  p.rect(4, 12, 6, 1, '#f4b6c8');
  p.rect(13, 11, 4, 4, '#d9a05a');
  p.rect(20, 11, 8, 4, '#fbf6ea');
  for (let x = 21; x < 28; x += 2) p.set(x, 13, '#5a8fd0');
  // 아래 문
  p.rect(2, 17, 13, 11, WOOD_L);
  p.rect(17, 17, 13, 11, WOOD_L);
  p.rect(3, 18, 11, 9, WOOD);
  p.rect(18, 18, 11, 9, WOOD);
  p.rect(13, 21, 1, 3, '#ffd24a');
  p.rect(18, 21, 1, 3, '#ffd24a');
  p.rect(1, 29, 3, 2, WOOD_D);
  p.rect(28, 29, 3, 2, WOOD_D);
  p.rect(1, 31, 30, 1, SHADOW);
}

/** 별 지도 (별바라기 서재, 벽걸이): 남색 종이에 별자리 선 */
function starChart(p) {
  p.rect(1, 1, 14, 13, '#c49a6c');
  p.rect(2, 2, 12, 11, '#26305a');
  p.rect(1, 1, 14, 1, '#d9b07a');
  const stars = [
    [4, 4],
    [7, 6],
    [10, 4],
    [12, 8],
    [5, 10],
    [9, 10],
  ];
  for (let i = 1; i < 4; i++) {
    const [ax, ay] = stars[i - 1];
    const [bx, by] = stars[i];
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let k = 1; k < n; k++)
      p.set(Math.round(ax + ((bx - ax) * k) / n), Math.round(ay + ((by - ay) * k) / n), '#5a6aa0');
  }
  for (const [x, y] of stars) p.set(x, y, '#ffe38a');
  p.set(3, 7, '#d8f0f6');
  p.set(12, 11, '#d8f0f6');
  p.rect(1, 14, 14, 1, '#00000022');
}

/** 책상 (별바라기 서재): 2×1, 책·등잔·펼친 종이 */
function studyDesk(p) {
  p.rect(0, 6, 32, 12, WOOD_D);
  p.rect(1, 6, 30, 10, WOOD);
  p.rect(1, 6, 30, 2, WOOD_L);
  // 서랍
  p.rect(20, 11, 10, 5, WOOD_L);
  p.rect(24, 13, 2, 1, '#ffd24a');
  // 펼친 종이 + 깃펜
  p.rect(6, 7, 10, 5, '#fbf6ea');
  p.rect(10, 7, 1, 5, '#e8dcc6');
  for (const y of [8, 10]) p.rect(7, y, 2, 1, '#8a8aa0');
  p.rect(14, 3, 1, 6, '#fbf6ea');
  p.set(15, 3, '#d8d0c0');
  // 책 무더기 + 작은 등잔
  p.rect(2, 2, 3, 6, '#5a8fd0');
  p.rect(2, 4, 3, 1, '#ffe38a');
  p.rect(1, 6, 5, 2, '#cf6b5c');
  p.rect(25, 3, 4, 4, '#ffe38a');
  p.rect(26, 2, 2, 1, '#fff3c0');
  p.rect(25, 7, 4, 1, '#86603f');
  // 다리
  p.rect(2, 18, 2, 5, WOOD_D);
  p.rect(28, 18, 2, 5, WOOD_D);
  p.rect(2, 23, 28, 1, SHADOW);
}

/** 꽃 받침대 (꽃잎 온실): 세 단 나무 받침에 꽃 화분 */
function flowerStand(p) {
  p.rect(3, 6, 2, 17, WOOD_D);
  p.rect(11, 6, 2, 17, WOOD_D);
  for (const [y, w] of [
    [8, 10],
    [14, 12],
    [20, 14],
  ]) {
    p.rect(8 - w / 2, y, w, 2, WOOD);
    p.rect(8 - w / 2, y, w, 1, WOOD_L);
  }
  // 화분들 (위 → 아래)
  const pot = (x, y, flower) => {
    p.rect(x, y - 3, 4, 3, '#c87a5c');
    p.rect(x, y - 3, 4, 1, '#e09878');
    p.rect(x + 1, y - 5, 2, 2, '#6aae5c');
    p.set(x + 1, y - 6, flower);
    p.set(x + 2, y - 6, flower);
  };
  pot(6, 8, '#f4b6c8');
  pot(3, 14, '#ffe38a');
  pot(9, 14, '#c8a0f0');
  pot(2, 20, '#f08a8a');
  pot(10, 20, '#f4b6c8');
  p.rect(1, 23, 14, 1, SHADOW);
}

/** 뜨개 안락의자 (눈솜 산장): 두툼한 크림색 뜨개 + 체크 담요 */
function knitArmchair(p) {
  // 등받이
  p.rect(1, 0, 14, 12, '#d9cbb0');
  p.rect(2, 1, 12, 10, '#efe2c9');
  for (let x = 3; x < 14; x += 3) for (let y = 2; y < 11; y += 2) p.set(x, y, '#d9cbb0');
  // 팔걸이
  p.rect(0, 8, 3, 10, '#d9cbb0');
  p.rect(13, 8, 3, 10, '#d9cbb0');
  p.rect(0, 8, 3, 1, '#fbf6ea');
  p.rect(13, 8, 3, 1, '#fbf6ea');
  // 방석 + 담요
  p.rect(3, 12, 10, 6, '#efe2c9');
  p.rect(3, 12, 10, 1, '#fbf6ea');
  p.rect(6, 11, 7, 8, '#a9514a');
  for (const x of [8, 11]) p.rect(x, 11, 1, 8, '#cf6b5c');
  p.rect(6, 14, 7, 1, '#cf6b5c');
  // 다리
  p.rect(1, 18, 2, 5, WOOD_D);
  p.rect(13, 18, 2, 5, WOOD_D);
  p.rect(1, 23, 14, 1, SHADOW);
}

// ── 세트 가구 둘째 묶음 (솔바람 다실·달빛 음악실·도토리 아이방) ──

/** 종이 등 (솔바람 다실): 나무 받침 위 둥근 한지 등, 가는 살 사이로 불빛 */
function paperLantern(p) {
  // 받침 기둥
  p.rect(7, 16, 2, 6, WOOD_D);
  p.rect(4, 21, 8, 2, WOOD);
  p.rect(4, 21, 8, 1, WOOD_L);
  // 등 (둥근 한지)
  p.rect(3, 4, 10, 12, '#f3e2b8');
  p.rect(2, 6, 12, 8, '#f3e2b8');
  p.rect(5, 3, 6, 1, '#e9d3a0');
  p.rect(5, 16, 6, 1, '#e9d3a0');
  // 안쪽 불빛
  p.rect(5, 7, 6, 6, '#ffe7a0');
  p.rect(6, 8, 4, 4, '#fff3c0');
  // 살 (가로)
  for (const y of [6, 10, 14]) p.rect(2, y, 12, 1, '#c9a46c');
  // 위·아래 테
  p.rect(4, 2, 8, 1, WOOD_D);
  p.rect(4, 17, 8, 1, WOOD_D);
  p.set(8, 1, WOOD_D);
  p.rect(3, 23, 10, 1, SHADOW);
}

/** 방석 (솔바람 다실): 낮은 쪽빛 방석 둘을 포갬, 모서리 술 */
function floorCushion(p) {
  // 낮은 방석: 그림 높이는 한 칸(16), 아래 12줄에 그림
  // 아래 방석
  p.rect(1, 10, 14, 5, '#3f5a8f');
  p.rect(1, 10, 14, 1, '#5a7fb8');
  p.rect(2, 14, 12, 1, '#2f3f68');
  // 위 방석 (조금 작게)
  p.rect(2, 6, 12, 5, '#5a7fb8');
  p.rect(2, 6, 12, 1, '#8aaad6');
  p.rect(7, 7, 2, 2, '#f0d070');
  // 술
  for (const [x, y] of [
    [0, 10],
    [15, 10],
    [0, 14],
    [15, 14],
  ])
    p.set(x, y, '#f0d070');
  p.rect(1, 15, 14, 1, SHADOW);
}

/** 먹 그림 족자 (솔바람 다실, 벽걸이): 위아래 막대, 먹으로 그린 산과 소나무, 붉은 도장 */
function inkScroll(p) {
  p.rect(3, 0, 10, 1, WOOD_D);
  p.set(8, 0, '#2b2233');
  p.rect(2, 1, 12, 1, WOOD_D);
  // 종이
  p.rect(3, 2, 10, 12, '#f4eedd');
  p.rect(3, 2, 1, 12, '#e6dcc4');
  // 먼 산 (옅은 먹)
  p.rect(5, 8, 2, 1, '#a8a4a0');
  p.rect(4, 9, 4, 1, '#a8a4a0');
  p.rect(8, 7, 2, 1, '#8a8682');
  p.rect(7, 8, 4, 1, '#8a8682');
  p.rect(6, 9, 7, 1, '#8a8682');
  // 소나무 (짙은 먹)
  p.rect(10, 4, 1, 6, '#3a3632');
  p.rect(8, 4, 4, 1, '#3a3632');
  p.rect(9, 5, 3, 1, '#4a4642');
  p.rect(11, 6, 2, 1, '#3a3632');
  // 붉은 도장
  p.rect(4, 11, 2, 2, '#c8553d');
  // 아래 막대
  p.rect(2, 14, 12, 1, WOOD_D);
  p.set(1, 14, WOOD);
  p.set(14, 14, WOOD);
  p.rect(3, 15, 10, 1, '#00000022');
}

/** 작은 피아노 (달빛 음악실): 2×1, 짙은 나무 업라이트, 건반 줄, 악보 */
function piano(p) {
  const BODY = '#4a2e22';
  const BODY_L = '#6a4430';
  // 몸통
  p.rect(1, 2, 30, 20, BODY);
  p.rect(1, 2, 30, 2, BODY_L);
  p.rect(2, 5, 28, 8, '#3a2218');
  // 앞판 장식 (가는 금빛 줄)
  p.rect(4, 7, 24, 1, '#c8a050');
  p.rect(4, 11, 24, 1, '#c8a050');
  // 악보
  p.rect(12, 0, 8, 6, '#fbf6ea');
  for (const y of [1, 3]) p.rect(13, y, 6, 1, '#8a8aa0');
  p.set(14, 2, '#2b2233');
  p.set(17, 4, '#2b2233');
  // 촛대 (위 오른쪽)
  p.rect(26, 0, 2, 2, '#ffe38a');
  // 건반 덮개 + 건반
  p.rect(0, 13, 32, 2, BODY_L);
  p.rect(1, 15, 30, 4, '#fbf6ea');
  for (let x = 2; x < 31; x += 2) p.rect(x, 15, 1, 4, '#d8d0c0');
  for (const x of [3, 5, 9, 11, 13, 17, 19, 23, 25, 27]) p.rect(x, 15, 1, 2, '#2b2233');
  p.rect(0, 19, 32, 2, BODY);
  // 다리·페달
  p.rect(2, 21, 3, 9, BODY);
  p.rect(27, 21, 3, 9, BODY);
  p.rect(14, 28, 4, 1, '#c8a050');
  p.rect(1, 31, 30, 1, SHADOW);
  p.rect(5, 30, 22, 1, SHADOW);
}

/** 축음기 (달빛 음악실): 나무 상자 위 판, 놋쇠 나팔 꽃 */
function gramophone(p) {
  // 나팔 (꽃 모양으로 벌어진 놋쇠 종)
  p.circle(10, 5, 5, '#b8883a');
  p.circle(10, 5, 4, '#f0c860');
  p.circle(10, 5, 2, '#d9a84a');
  p.circle(10, 5, 1, '#5a4418');
  for (const [x, y] of [
    [10, 0],
    [15, 5],
    [10, 10],
    [5, 5],
  ])
    p.set(x, y, '#8a6a2a');
  // 목 (종에서 상자로 휘어 내려옴)
  p.rect(6, 9, 2, 3, '#b8883a');
  p.rect(5, 11, 2, 4, '#b8883a');
  p.rect(5, 11, 1, 4, '#d9a84a');
  // 상자
  p.rect(1, 15, 14, 11, WOOD_D);
  p.rect(2, 16, 12, 9, WOOD);
  p.rect(1, 15, 14, 1, WOOD_L);
  // 판 (검은 레코드)
  p.rect(3, 13, 10, 2, '#2b2233');
  p.rect(7, 13, 2, 1, '#cf6b5c');
  // 손잡이
  p.rect(14, 19, 2, 1, '#b8883a');
  p.set(15, 20, '#b8883a');
  p.rect(4, 19, 8, 3, WOOD_L);
  p.rect(1, 27, 14, 1, SHADOW);
}

/** 흔들 목마 (도토리 아이방): 둥근 흔들 다리 위 나무 말, 털 갈기 */
function rockingHorse(p) {
  // 흔들 다리 (둥근 판)
  p.rect(1, 16, 14, 2, WOOD_D);
  p.set(0, 15, WOOD_D);
  p.set(15, 15, WOOD_D);
  p.rect(2, 16, 12, 1, WOOD_L);
  // 다리 넷
  for (const x of [3, 5, 10, 12]) p.rect(x, 11, 1, 5, WOOD);
  // 몸
  p.rect(3, 7, 10, 5, '#e8c898');
  p.rect(3, 7, 10, 1, '#f4dcb4');
  // 안장
  p.rect(6, 6, 4, 2, '#cf6b5c');
  // 머리·목
  p.rect(11, 2, 3, 6, '#e8c898');
  p.rect(12, 1, 3, 3, '#e8c898');
  p.set(14, 2, '#2b2233');
  // 갈기·꼬리
  p.rect(10, 1, 2, 5, '#8a5a3a');
  p.rect(1, 7, 2, 3, '#8a5a3a');
  p.rect(1, 19, 14, 1, SHADOW);
}

/** 장난감 상자 (도토리 아이방): 파스텔 칠 나무 상자, 열린 뚜껑 사이로 공·곰 귀 */
function toyChest(p) {
  // 열린 뚜껑 (뒤)
  p.rect(1, 0, 14, 5, '#8ab4e8');
  p.rect(1, 0, 14, 1, '#b4d0f0');
  // 안에서 보이는 장난감
  p.rect(3, 4, 4, 4, '#cf6b5c');
  p.rect(3, 4, 2, 1, '#f08a8a');
  p.rect(9, 3, 2, 2, '#b8844f');
  p.rect(12, 3, 2, 2, '#b8844f');
  p.rect(9, 5, 5, 3, '#b8844f');
  p.set(10, 6, '#2b2233');
  p.set(12, 6, '#2b2233');
  // 상자
  p.rect(0, 8, 16, 10, '#f4dcb4');
  p.rect(0, 8, 16, 1, '#fbf6ea');
  p.rect(0, 12, 16, 2, '#8fc0a0');
  // 별 무늬
  p.set(4, 15, '#f0d070');
  p.set(8, 10, '#f0d070');
  p.set(12, 15, '#f0d070');
  p.rect(0, 17, 16, 1, '#d4b88a');
  p.rect(1, 18, 2, 1, WOOD_D);
  p.rect(13, 18, 2, 1, WOOD_D);
  p.rect(1, 19, 14, 1, SHADOW);
}

/** 별 모빌 (도토리 아이방, 벽걸이): 나뭇가지 막대에 실로 단 별·달·구름 */
function starMobile(p) {
  p.rect(7, 0, 2, 1, WOOD_D);
  p.set(8, 1, '#d8d0c0');
  // 막대
  p.rect(1, 2, 14, 1, WOOD);
  p.rect(1, 2, 14, 1, WOOD_L);
  p.set(0, 2, WOOD_D);
  p.set(15, 2, WOOD_D);
  // 실
  for (const [x, len] of [
    [2, 4],
    [6, 7],
    [10, 5],
    [13, 8],
  ])
    p.rect(x, 3, 1, len, '#d8d0c0');
  // 별 (노랑)
  const star = (cx, cy, c) => {
    p.set(cx, cy - 1, c);
    p.rect(cx - 1, cy, 3, 1, c);
    p.set(cx, cy + 1, c);
  };
  star(2, 8, '#ffe38a');
  star(10, 9, '#ffe38a');
  // 달 (초승)
  p.rect(5, 10, 2, 3, '#f0d070');
  p.set(7, 10, '#f0d070');
  p.set(7, 12, '#f0d070');
  // 구름
  p.rect(12, 11, 3, 2, '#fbf6ea');
  p.set(13, 10, '#fbf6ea');
  p.rect(1, 14, 14, 1, '#00000022');
}

/** 양털 깔개 (외양간): 둥글둥글한 양털 */
function woolRug(p) {
  p.rect(3, 2, 42, 28, '#d8ccb8');
  p.rect(1, 6, 46, 20, '#d8ccb8');
  p.rect(4, 3, 40, 25, '#f6efe0');
  p.rect(2, 7, 44, 17, '#f6efe0');
  for (let y = 6; y < 26; y += 5)
    for (let x = 6 + ((y / 5) % 2) * 3; x < 42; x += 6) {
      p.rect(x, y, 3, 1, '#ffffff');
      p.set(x + 3, y + 1, '#e4d8c4');
      p.rect(x, y + 2, 3, 1, '#e4d8c4');
    }
}

/** 벽걸이 뜨개 (외양간): 막대에 건 줄무늬 뜨개와 술 */
function knitHanging(p) {
  p.rect(1, 2, 14, 1, WOOD);
  p.rect(3, 3, 10, 8, '#f6efe0');
  p.rect(3, 5, 10, 1, '#d8806a');
  p.rect(3, 8, 10, 1, '#7a9ab8');
  for (let x = 3; x < 13; x += 2) p.rect(x, 11, 1, 3, '#e4d8c4');
}

/** 털실 바구니 (외양간): 바구니에 담긴 털실 뭉치 */
function yarnBasket(p) {
  p.rect(3, 6, 5, 5, '#d8806a');
  p.rect(8, 5, 5, 6, '#f6efe0');
  p.rect(6, 8, 5, 4, '#7a9ab8');
  p.rect(2, 11, 12, 8, WOOD);
  p.rect(2, 11, 12, 1, WOOD_L);
  p.rect(3, 15, 10, 1, WOOD_D);
  p.rect(2, 19, 12, 1, SHADOW);
}

/** 집 안 가구. foot = 차지하는 칸, flat = 바닥에 깔림, wall = 벽에 걺 */
export const BIG_FURNITURE = {
  bed: { w: 32, h: 40, foot: [2, 2], draw: bigBed },
  table: { w: 32, h: 24, foot: [2, 1], draw: bigTable },
  chair: { w: 16, h: 24, foot: [1, 1], draw: bigChair },
  rug: { w: 48, h: 32, foot: [3, 2], draw: bigRug, flat: true },
  bookshelf: { w: 32, h: 32, foot: [2, 1], draw: bigShelf },
  sofa: { w: 32, h: 24, foot: [2, 1], draw: bigSofa },
  floor_lamp: { w: 16, h: 32, foot: [1, 1], draw: bigLamp },
  grandfather_clock: { w: 16, h: 32, foot: [1, 1], draw: bigClock },
  nightstand: { w: 16, h: 20, foot: [1, 1], draw: nightstand },
  plant_shelf: { w: 32, h: 32, foot: [2, 1], draw: plantShelf },
  wood_stove: { w: 16, h: 32, foot: [1, 1], draw: woodStove },
  fish_tank: { w: 32, h: 24, foot: [2, 1], draw: fishTank },
  cherry_vase: { w: 16, h: 24, foot: [1, 1], draw: cherryVase },
  pastel_rug: { w: 48, h: 32, foot: [3, 2], draw: pastelRug, flat: true },
  shell_lamp: { w: 16, h: 24, foot: [1, 1], draw: shellLamp },
  hammock: { w: 32, h: 24, foot: [2, 1], draw: hammock },
  pumpkin_lamp: { w: 16, h: 16, foot: [1, 1], draw: pumpkinLamp },
  maple_rug: { w: 48, h: 32, foot: [3, 2], draw: mapleRug, flat: true },
  fireplace: { w: 32, h: 32, foot: [2, 1], draw: fireplace },
  snowman_doll: { w: 16, h: 20, foot: [1, 1], draw: snowmanDoll },
  painting: { w: 16, h: 16, foot: [1, 1], draw: painting, wall: true },
  wall_clock: { w: 16, h: 16, foot: [1, 1], draw: wallClock, wall: true },
  wreath: { w: 16, h: 16, foot: [1, 1], draw: wreath, wall: true },
  fish_print: { w: 16, h: 16, foot: [1, 1], draw: fishPrint, wall: true },
  big_tank: { w: 48, h: 32, foot: [3, 1], draw: bigTank },
  stump_stool: { w: 16, h: 16, foot: [1, 1], draw: stumpStool },
  mushroom_lamp: { w: 16, h: 24, foot: [1, 1], draw: mushroomLamp },
  wave_painting: { w: 16, h: 16, foot: [1, 1], draw: wavePainting, wall: true },
  bread_oven: { w: 16, h: 32, foot: [1, 1], draw: breadOven },
  cupboard: { w: 32, h: 32, foot: [2, 1], draw: cupboard },
  star_chart: { w: 16, h: 16, foot: [1, 1], draw: starChart, wall: true },
  study_desk: { w: 32, h: 24, foot: [2, 1], draw: studyDesk },
  flower_stand: { w: 16, h: 24, foot: [1, 1], draw: flowerStand },
  knit_armchair: { w: 16, h: 24, foot: [1, 1], draw: knitArmchair },
  paper_lantern: { w: 16, h: 24, foot: [1, 1], draw: paperLantern },
  floor_cushion: { w: 16, h: 16, foot: [1, 1], draw: floorCushion },
  ink_scroll: { w: 16, h: 16, foot: [1, 1], draw: inkScroll, wall: true },
  piano: { w: 32, h: 32, foot: [2, 1], draw: piano },
  gramophone: { w: 16, h: 28, foot: [1, 1], draw: gramophone },
  rocking_horse: { w: 16, h: 20, foot: [1, 1], draw: rockingHorse },
  toy_chest: { w: 16, h: 20, foot: [1, 1], draw: toyChest },
  star_mobile: { w: 16, h: 16, foot: [1, 1], draw: starMobile, wall: true },
  silver_candle: { w: 16, h: 24, foot: [1, 1], draw: silverCandle },
  moon_lamp: { w: 16, h: 24, foot: [1, 1], draw: moonLamp },
  photo_frame: { w: 32, h: 24, foot: [2, 1], draw: photoFrame, wall: true },
  wool_rug: { w: 48, h: 32, foot: [3, 2], draw: woolRug, flat: true },
  knit_hanging: { w: 16, h: 16, foot: [1, 1], draw: knitHanging, wall: true },
  yarn_basket: { w: 16, h: 20, foot: [1, 1], draw: yarnBasket },
};

/**
 * 옆모습 (오른쪽을 봄). foot = 돌린 뒤 차지하는 칸 (원래의 가로·세로를 바꾼 것).
 * rotate = 러그처럼 위에서 내려다본 그림은 원래 그림을 90° 돌림
 */
export const SIDE_FURNITURE = {
  chair: { w: 16, h: 24, foot: [1, 1], draw: sideChair },
  table: { w: 16, h: 40, foot: [1, 2], draw: sideTable },
  rug: { w: 32, h: 48, foot: [2, 3], rotate: true, flat: true },
  bookshelf: { w: 16, h: 48, foot: [1, 2], draw: sideShelf },
  sofa: { w: 16, h: 40, foot: [1, 2], draw: sideSofa },
  plant_shelf: { w: 16, h: 48, foot: [1, 2], draw: sidePlantShelf },
  fish_tank: { w: 16, h: 40, foot: [1, 2], draw: sideFishTank },
  pastel_rug: { w: 32, h: 48, foot: [2, 3], rotate: true, flat: true },
  hammock: { w: 16, h: 40, foot: [1, 2], draw: sideHammock },
  maple_rug: { w: 32, h: 48, foot: [2, 3], rotate: true, flat: true },
  fireplace: { w: 16, h: 48, foot: [1, 2], draw: sideFireplace },
  wool_rug: { w: 32, h: 48, foot: [2, 3], rotate: true, flat: true },
};
