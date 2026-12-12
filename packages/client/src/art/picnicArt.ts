// 계절 소풍 돗자리 그림 (shared picnic.ts PICNIC_MAT 3×2칸 = 48×32): 빨강·크림 체크 천에 술 장식,
// 왼쪽 위 등나무 바구니, 가운데 빵 접시·찻잔 둘. 사람이 위를 걸어 다녀도 되게 바닥 그림 (막지 않음).
// level(0~3, picnicSpreadLevel): 그날 펼친 도시락이 늘면 국그릇·꼬치 접시·잼 병·파이가 차례로 놓임
import { PixelBuf } from './character.ts';

export const PICNIC_MAT_W = 48;
export const PICNIC_MAT_H = 32;

const CLOTH = { a: '#d9584a', b: '#f4ead2', edge: '#a8403a', fringe: '#efe0bc' };
const WICKER = { dark: '#7a5230', base: '#b07c44', light: '#d6a86a' };

export function drawPicnicMat(level = 0): PixelBuf {
  const p = new PixelBuf(PICNIC_MAT_W, PICNIC_MAT_H);
  // 천 (가장자리 2px 안쪽, 4px 체크)
  const l = 2;
  const t = 3;
  const r = PICNIC_MAT_W - 3;
  const b = PICNIC_MAT_H - 4;
  for (let y = t; y <= b; y++)
    for (let x = l; x <= r; x++) {
      const check = (Math.floor((x - l) / 4) + Math.floor((y - t) / 4)) % 2 === 0;
      p.set(x, y, check ? CLOTH.a : CLOTH.b);
    }
  // 테두리 (아래·오른쪽은 조금 짙게 — 천 두께)
  for (let x = l; x <= r; x++) {
    p.set(x, t, CLOTH.edge);
    p.set(x, b, CLOTH.edge);
    p.set(x, b + 1, '#00000033');
  }
  for (let y = t; y <= b; y++) {
    p.set(l, y, CLOTH.edge);
    p.set(r, y, CLOTH.edge);
  }
  // 위·아래 술 장식
  for (let x = l + 1; x < r; x += 2) {
    p.set(x, t - 1, CLOTH.fringe);
    p.set(x, b + 2, CLOTH.fringe);
  }
  // 바구니 (왼쪽 위): 몸통 + 손잡이
  const bx = 5;
  const by = 7;
  p.rect(bx, by + 3, 10, 6, WICKER.base);
  for (let x = bx; x < bx + 10; x++) p.set(x, by + 3, WICKER.light);
  for (let y = by + 4; y < by + 9; y += 2) p.rect(bx, y, 10, 1, WICKER.dark);
  p.rect(bx, by + 9, 10, 1, '#00000044');
  // 손잡이 (둥근 고리)
  p.set(bx + 2, by + 2, WICKER.dark);
  p.set(bx + 7, by + 2, WICKER.dark);
  p.rect(bx + 3, by, 4, 1, WICKER.dark);
  p.set(bx + 2, by + 1, WICKER.dark);
  p.set(bx + 7, by + 1, WICKER.dark);
  // 바구니에서 삐죽 나온 빵
  p.rect(bx + 6, by + 2, 3, 2, '#e8b464');
  p.set(bx + 7, by + 2, '#f6d39a');
  // 빵 접시 (가운데)
  const px = 22;
  const py = 13;
  p.rect(px, py + 1, 9, 4, '#f8f8f0');
  p.rect(px + 1, py, 7, 6, '#f8f8f0');
  p.rect(px + 1, py + 5, 7, 1, '#c8c8c0');
  p.rect(px + 2, py + 1, 2, 2, '#d89a50');
  p.rect(px + 5, py + 2, 2, 2, '#e0a85c');
  p.set(px + 3, py + 3, '#c0803c');
  // 찻잔 둘 (오른쪽)
  for (const [cx, cy] of [
    [36, 9],
    [38, 18],
  ] as const) {
    p.rect(cx, cy, 4, 3, '#f8f8f0');
    p.rect(cx + 1, cy, 2, 1, '#a8643a');
    p.set(cx + 4, cy + 1, '#f8f8f0');
    p.rect(cx, cy + 3, 4, 1, '#00000033');
  }
  // 작은 과일 셋 (아래 왼쪽)
  for (const [fx, fy, c] of [
    [10, 21, '#e04848'],
    [13, 22, '#f0b030'],
    [11, 24, '#7cc050'],
  ] as const) {
    p.rect(fx, fy, 2, 2, c);
    p.set(fx, fy, '#ffffff88');
  }
  if (level >= 1) {
    // 국그릇 (아래 가운데): 흰 사발에 주황 국물, 김
    const gx = 17;
    const gy = 20;
    p.rect(gx, gy + 1, 7, 3, '#f8f8f0');
    p.rect(gx + 1, gy + 4, 5, 1, '#c8c8c0');
    p.rect(gx + 1, gy + 1, 5, 1, '#e08a3c');
    p.set(gx + 2, gy - 1, '#ffffff99');
    p.set(gx + 4, gy - 2, '#ffffff77');
    p.rect(gx, gy + 5, 7, 1, '#00000033');
  }
  if (level >= 2) {
    // 꼬치 접시 (오른쪽 아래)
    const kx = 28;
    const ky = 21;
    p.rect(kx, ky + 1, 9, 3, '#f0e6cc');
    p.rect(kx, ky + 4, 9, 1, '#00000033');
    for (const dy of [1, 3]) {
      p.rect(kx + 1, ky + dy, 7, 1, '#9c6a3a');
      p.set(kx + 2, ky + dy, '#c05a3a');
      p.set(kx + 4, ky + dy, '#7a9a48');
      p.set(kx + 6, ky + dy, '#c05a3a');
    }
    // 잼 병 (위 가운데)
    const jx = 31;
    const jy = 6;
    p.rect(jx, jy, 4, 1, '#f0d090');
    p.rect(jx, jy + 1, 4, 4, '#c03a4a');
    p.set(jx + 1, jy + 2, '#ffffff88');
    p.rect(jx, jy + 5, 4, 1, '#00000033');
  }
  if (level >= 3) {
    // 사과파이 (위 왼쪽 바구니 옆): 둥근 갈색 파이에 격자
    const qx = 17;
    const qy = 5;
    p.rect(qx + 1, qy, 6, 6, '#d6a050');
    p.rect(qx, qy + 1, 8, 4, '#d6a050');
    for (let i = 1; i < 7; i += 2) {
      p.rect(qx + i, qy + 1, 1, 4, '#b07830');
      p.rect(qx + 1, qy + i, 6, 1, '#b07830');
    }
    p.rect(qx + 1, qy + 6, 6, 1, '#00000033');
    // 꽃 한 송이 (돗자리 오른쪽 위 귀퉁이)
    p.set(42, 6, '#f6e04a');
    p.set(41, 6, '#f4a0c0');
    p.set(43, 6, '#f4a0c0');
    p.set(42, 5, '#f4a0c0');
    p.set(42, 7, '#f4a0c0');
  }
  return p;
}
