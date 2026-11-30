// 함께 채집 그림 — docs/ART_STYLE.md
// giants.png (32×48 × 3): 0 큰 나무, 1 큰 바위, 2 큰 수정 (client/src/world/spawnView.ts)
// 희귀 채집물 아이콘은 items.png 63~68 (drawRareIcons가 itemIconAt으로 그림)
import { Pixels } from './pixels.mjs';

const W = 32;
const H = 48;
const OUTLINE = '#1b2430';

/** 큰 나무: 굵은 줄기 + 뿌리 + 크고 둥근 잎, 금빛 잎이 조금 섞임 */
function giantTree(p) {
  const bark = '#7a5236';
  const barkD = '#5a3a24';
  const barkL = '#9a6a46';
  p.rect(12, 30, 8, 17, bark);
  p.rect(12, 30, 2, 17, barkL);
  p.rect(18, 30, 2, 17, barkD);
  p.rect(9, 44, 4, 3, bark); // 뿌리
  p.rect(19, 44, 4, 3, bark);
  p.rect(8, 46, 16, 1, barkD);
  const leaf = '#3f8f3e';
  const leafD = '#2f6f2e';
  const leafL = '#5fae4e';
  p.circle(16, 17, 14, leafD);
  p.circle(15, 16, 13, leaf);
  p.circle(9, 20, 7, leaf);
  p.circle(23, 20, 7, leaf);
  p.circle(11, 11, 5, leafL);
  p.circle(18, 8, 3, leafL);
  for (const [x, y] of [
    [7, 14],
    [22, 11],
    [15, 24],
    [25, 22],
    [11, 26],
  ])
    p.rect(x, y, 2, 2, '#ffd24a');
}

/** 큰 바위: 넓고 높은 바위 + 금속 줄무늬 */
function giantRock(p) {
  const s = '#9aa3ad';
  const sD = '#6b7480';
  const sL = '#c9d0d8';
  p.rect(3, 22, 26, 25, s);
  p.rect(6, 16, 20, 6, s);
  p.rect(10, 12, 12, 4, s);
  p.rect(3, 22, 3, 25, sL);
  p.rect(6, 16, 3, 6, sL);
  p.rect(10, 12, 4, 4, sL);
  p.rect(26, 22, 3, 25, sD);
  p.rect(3, 45, 26, 2, sD);
  for (const [x, y, c] of [
    [9, 26, '#e08a4a'],
    [17, 20, '#e08a4a'],
    [21, 33, '#c8ccd4'],
    [12, 38, '#c8ccd4'],
    [24, 27, '#e08a4a'],
  ]) {
    p.rect(x, y, 3, 2, c);
    p.set(x, y, '#ffffff');
  }
}

/** 큰 수정: 바위 받침 위로 솟은 보라 수정 기둥들 */
function giantCrystal(p) {
  p.rect(4, 38, 24, 9, '#7a828c');
  p.rect(4, 38, 3, 9, '#a8b0ba');
  p.rect(4, 45, 24, 2, '#565c66');
  for (const [x, w, h] of [
    [6, 5, 18],
    [12, 7, 32],
    [20, 5, 22],
    [25, 3, 12],
  ]) {
    p.rect(x, 38 - h, w, h, '#b48ae8');
    p.rect(x, 38 - h, 1, h, '#e0c8ff');
    p.rect(x + w - 1, 38 - h, 1, h, '#8a6ab8');
    p.rect(x + 1, 38 - h - 1, w - 2, 1, '#e0c8ff');
  }
  p.set(14, 12, '#ffffff');
  p.set(8, 24, '#ffffff');
}

export function buildGiants() {
  const sheet = new Pixels(W * 3, H);
  [giantTree, giantRock, giantCrystal].forEach((draw, i) => {
    const p = new Pixels(W, H);
    draw(p);
    p.outline(0, 0, W, H, OUTLINE);
    sheet.blit(p, i * W, 0);
  });
  return sheet;
}

/** 희귀 채집물 아이콘 6개 (items.png 63~68) */
export function drawRareIcons(itemIconAt) {
  // 63 황금버섯
  itemIconAt(63, (p) => {
    p.rect(7, 8, 2, 6, '#f4e9d8');
    p.circle(8, 7, 5.5, '#ffd24a');
    p.rect(3, 8, 11, 1, '#d9a83a');
    p.set(5, 5, '#fff3c0');
    p.set(10, 4, '#fff3c0');
    p.set(8, 6, '#fff3c0');
  });
  // 64 요정 도토리 (빛나는 초록)
  itemIconAt(64, (p) => {
    p.circle(8, 9, 4.5, '#8fd0a0');
    p.rect(4, 4, 8, 3, '#7a5236');
    p.rect(7, 2, 2, 2, '#5a3a24');
    p.set(6, 8, '#e6fff0');
    p.set(10, 12, '#5aa070');
  });
  // 65 진주 (조개 위)
  itemIconAt(65, (p) => {
    p.rect(2, 10, 12, 3, '#e8c8b0');
    p.rect(3, 13, 10, 1, '#c8a890');
    p.circle(8, 8, 3.5, '#f4f4fb');
    p.set(7, 6, '#ffffff');
    p.set(10, 10, '#c8c8d8');
  });
  // 66 별꽃
  itemIconAt(66, (p) => {
    p.rect(7, 9, 2, 6, '#5fa84a');
    for (const [x, y] of [
      [8, 2],
      [8, 3],
      [8, 4],
      [8, 5],
      [8, 6],
      [8, 7],
      [4, 5],
      [5, 5],
      [6, 5],
      [10, 5],
      [11, 5],
      [12, 5],
      [6, 7],
      [10, 7],
      [5, 8],
      [11, 8],
    ])
      p.set(x, y, '#ffe38a');
    p.rect(7, 4, 3, 3, '#fff8c8');
  });
  // 67 흰 연꽃
  itemIconAt(67, (p) => {
    p.circle(8, 11, 5, '#3f8f4a');
    p.circle(8, 8, 3.5, '#f8f4ec');
    p.rect(5, 6, 1, 3, '#ffffff');
    p.rect(11, 6, 1, 3, '#e8e0d0');
    p.rect(7, 4, 2, 2, '#ffffff');
    p.set(8, 8, '#ffe38a');
  });
  // 68 정동석 (반으로 갈라진 돌 속 보라 결정)
  itemIconAt(68, (p) => {
    p.circle(8, 8, 6, '#7a828c');
    p.circle(8, 8, 4, '#8a6ab8');
    p.circle(8, 8, 2.5, '#c8a8f0');
    p.set(6, 6, '#ffffff');
    p.rect(3, 13, 10, 1, '#565c66');
  });
  // ── 진귀 69~74 · 전설 75 (rarity.ts) ──
  // 69 천년 영지 (붉은 갈색 갓에 금빛 테)
  itemIconAt(69, (p) => {
    p.rect(7, 9, 2, 5, '#c8a878');
    p.circle(8, 8, 6, '#8a3a2a');
    p.circle(8, 7.5, 4.5, '#b8503a');
    for (let x = 3; x <= 13; x++) p.set(x, 10, x % 2 ? '#ffd24a' : '#d9a83a');
    p.set(6, 5, '#e88a6a');
  });
  // 70 요정 가루 (작은 병 속 반짝이)
  itemIconAt(70, (p) => {
    p.rect(5, 5, 6, 9, '#d8f0ff');
    p.rect(6, 3, 4, 2, '#a8784a');
    p.rect(6, 8, 4, 5, '#c8a8ff');
    for (const [x, y] of [
      [7, 9],
      [9, 11],
      [8, 7],
    ])
      p.set(x, y, '#ffffff');
    p.rect(5, 5, 1, 9, '#ffffff');
  });
  // 71 흑진주
  itemIconAt(71, (p) => {
    p.rect(2, 10, 12, 3, '#e8c8b0');
    p.rect(3, 13, 10, 1, '#c8a890');
    p.circle(8, 8, 3.8, '#3a3048');
    p.circle(7, 7, 1.5, '#7a6a98');
    p.set(6, 6, '#e0d8ff');
  });
  // 72 유성 조각 (붉게 빛나는 운석)
  itemIconAt(72, (p) => {
    p.circle(9, 9, 5, '#5a4a4a');
    p.circle(9, 9, 3, '#e86a3a');
    p.circle(9, 9, 1.5, '#ffd24a');
    for (let i = 0; i < 4; i++) p.set(2 + i, 2 + i, '#ffb03a');
    p.set(6, 6, '#ffe38a');
  });
  // 73 금빛 연꽃
  itemIconAt(73, (p) => {
    p.circle(8, 11, 5, '#3f8f4a');
    p.circle(8, 8, 3.8, '#ffd24a');
    p.rect(4, 6, 1, 3, '#fff3c0');
    p.rect(11, 6, 1, 3, '#d9a83a');
    p.rect(7, 3, 2, 3, '#fff3c0');
    p.set(8, 8, '#ffffff');
  });
  // 74 무지개 수정
  itemIconAt(74, (p) => {
    const cols = ['#ff7a7a', '#ffd24a', '#8fd066', '#6fb4ff', '#c88aff'];
    cols.forEach((c, i) => p.rect(4 + i * 2, 3 + Math.abs(2 - i), 2, 11 - Math.abs(2 - i), c));
    p.rect(4, 14, 10, 1, '#5a4a6a');
    p.set(8, 4, '#ffffff');
  });
  // 75 무지개 깃털 (전설)
  itemIconAt(75, (p) => {
    for (let i = 0; i < 11; i++) p.set(3 + i, 13 - i, '#f4e9d8');
    const cols = ['#ff7a7a', '#ffb03a', '#ffe38a', '#8fd066', '#6fb4ff', '#c88aff'];
    for (let i = 0; i < 10; i++) {
      const c = cols[Math.floor(i / 2) % cols.length];
      p.set(4 + i, 11 - i, c);
      p.set(5 + i, 12 - i, c);
      p.set(4 + i, 10 - i, c);
    }
    p.set(13, 2, '#ffffff');
    p.set(11, 3, '#ffffff');
  });
  // ── 땅 파기 자리 옛 물건 76~79 (spawns.ts DIG_SPOTS) ──
  // 76 토기 조각 (붉은 흙빛 깨진 그릇 조각, 줄무늬)
  itemIconAt(76, (p) => {
    p.rect(3, 6, 10, 6, '#b8643a');
    p.rect(4, 4, 7, 2, '#b8643a');
    p.rect(3, 6, 10, 1, '#d8845a');
    p.rect(4, 9, 8, 1, '#8a4428');
    p.rect(3, 11, 9, 1, '#8a4428');
    p.set(12, 11, '#00000000');
    p.set(10, 4, '#00000000');
    p.set(5, 7, '#e8a47a');
  });
  // 77 돌 화살촉 (뾰족한 회색 돌)
  itemIconAt(77, (p) => {
    for (let y = 2; y <= 12; y++) {
      const w = Math.min(5, Math.floor((y - 1) / 2));
      p.rect(8 - w, y, w * 2 + 1, 1, y % 3 ? '#8a9098' : '#6b7480');
    }
    p.rect(7, 13, 3, 2, '#7a5236');
    p.set(7, 4, '#c9d0d8');
    p.set(6, 7, '#c9d0d8');
  });
  // 78 옛 동전 (구멍 뚫린 둥근 청동 동전)
  itemIconAt(78, (p) => {
    p.circle(8, 8, 5.5, '#9a7a2a');
    p.circle(8, 8, 4.5, '#c8a040');
    p.rect(7, 7, 3, 3, '#5a4a1a');
    p.rect(7, 7, 3, 3, '#00000000');
    p.set(5, 5, '#f0d878');
    p.set(11, 10, '#7a5a1a');
  });
  // 79 조개 화석 (돌 속에 찍힌 부채꼴 조개)
  itemIconAt(79, (p) => {
    p.circle(8, 9, 6, '#a8a090');
    p.circle(8, 9, 5, '#c8c0a8');
    for (const dx of [-3, -1, 1, 3])
      for (let i = 0; i < 4; i++) p.set(8 + dx + Math.sign(dx) * (i > 2 ? 1 : 0), 6 + i, '#8a8270');
    p.rect(5, 10, 7, 1, '#8a8270');
    p.rect(7, 11, 3, 2, '#8a8270');
    p.set(5, 6, '#e8e0c8');
  });
}
