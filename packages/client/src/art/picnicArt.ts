// 계절 소풍 돗자리 그림 (shared picnic.ts PICNIC_MAT 3×2칸 = 48×32): 빨강·크림 체크 천에 술 장식,
// 왼쪽 위 등나무 바구니, 가운데 빵 접시·찻잔 둘. 사람이 위를 걸어 다녀도 되게 바닥 그림 (막지 않음)
import { PixelBuf } from './character.ts';

export const PICNIC_MAT_W = 48;
export const PICNIC_MAT_H = 32;

const CLOTH = { a: '#d9584a', b: '#f4ead2', edge: '#a8403a', fringe: '#efe0bc' };
const WICKER = { dark: '#7a5230', base: '#b07c44', light: '#d6a86a' };

export function drawPicnicMat(): PixelBuf {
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
  return p;
}
