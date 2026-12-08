// 주민 일과 소품 그림 (손에 든 바구니·책·등불·빗자루, 앉는 접이 의자) — world/residentProps.ts가 사람 위에 겹침
import { INK, PixelBuf } from './character.ts';

export type HeldProp = 'basket' | 'book' | 'lantern' | 'broom';

/** 손잡이(든 손이 닿는 칸) 위치: 그림의 [x, y] — 이 칸을 사람 손 칸에 맞춤 */
export const PROP_GRIP: Record<HeldProp, readonly [number, number]> = {
  basket: [3, 1],
  book: [1, 1],
  lantern: [2, 1],
  broom: [2, 1],
};

const WOOD = { base: '#b08850', light: '#d0aa70', dark: '#7f5f38' };

/** 손에 든 소품 (테두리 포함, 왼쪽을 볼 때 그대로 · 오른쪽은 뒤집어 씀) */
export function drawHeldProp(kind: HeldProp): PixelBuf {
  if (kind === 'basket') {
    // 7×7: 둥근 손잡이 + 엮은 바구니 (위 칸에 빨간 열매 둘)
    const p = new PixelBuf(7, 7);
    p.set(2, 1, WOOD.dark);
    p.set(3, 1, WOOD.dark);
    p.set(4, 1, WOOD.dark);
    p.set(1, 2, WOOD.dark);
    p.set(5, 2, WOOD.dark);
    p.rect(1, 3, 5, 3, WOOD.base);
    p.rect(1, 3, 5, 1, WOOD.light);
    p.set(2, 4, WOOD.dark);
    p.set(4, 4, WOOD.dark);
    p.rect(1, 5, 5, 1, WOOD.dark);
    p.set(2, 2, '#d0503c');
    p.set(4, 2, '#7cc45c');
    p.outline(0, 0, 7, 7, INK);
    return p;
  }
  if (kind === 'book') {
    // 6×7: 손에 세워 든 책 (표지 + 흰 책장 가장자리)
    const p = new PixelBuf(6, 7);
    p.rect(1, 1, 4, 5, '#8a4a3c');
    p.rect(1, 1, 1, 5, '#a8604e');
    p.rect(4, 1, 1, 5, '#fbf6ea');
    p.rect(2, 3, 2, 1, '#e8c878'); // 제목 띠
    p.outline(0, 0, 6, 7, INK);
    return p;
  }
  if (kind === 'broom') {
    // 6×12: 손에 쥔 긴 자루가 발밑까지 내려오고, 끝에 묶은 싸리 솔 (솔 끝에 눈이 조금 묻음)
    const p = new PixelBuf(6, 12);
    p.rect(2, 1, 1, 6, WOOD.base);
    p.rect(2, 1, 1, 1, WOOD.light);
    p.rect(1, 7, 4, 1, '#7a5a3a'); // 묶은 끈
    p.rect(1, 8, 4, 3, '#c8a85c');
    p.set(1, 8, '#a8884a');
    p.set(3, 9, '#a8884a');
    p.set(2, 10, '#e8d08c');
    p.set(4, 10, '#f4f8fc'); // 눈
    p.set(1, 10, '#f4f8fc');
    p.outline(0, 0, 6, 12, INK);
    return p;
  }
  // 등불 5×9: 고리 · 지붕 · 노란 불빛 유리 · 받침
  const p = new PixelBuf(5, 9);
  p.set(2, 1, '#5a5a62');
  p.rect(1, 2, 3, 1, '#3f3f48');
  p.rect(1, 3, 3, 3, '#ffd866');
  p.set(2, 4, '#fff4c0');
  p.rect(1, 6, 3, 1, '#3f3f48');
  p.rect(1, 7, 3, 1, '#5a5a62');
  p.outline(0, 0, 5, 9, INK);
  return p;
}

/** 접이 의자 14×7: 앉은 사람(SIT_DROP) 엉덩이 아래 판 + 다리 둘. 사람 뒤에 그림 */
export const STOOL_W = 14;
export const STOOL_H = 7;
/** 의자 그림 맨 윗줄 = 사람 그림의 이 줄 (사람 그림과 가운데를 맞춤) */
export const STOOL_TOP = 26;

export function drawStool(): PixelBuf {
  const p = new PixelBuf(STOOL_W, STOOL_H);
  p.rect(1, 1, 12, 1, WOOD.light);
  p.rect(1, 2, 12, 1, WOOD.dark);
  for (const x of [2, 11]) p.rect(x, 3, 1, 3, WOOD.base);
  p.rect(3, 4, 8, 1, WOOD.dark); // 가로대
  p.outline(0, 0, STOOL_W, STOOL_H, INK);
  return p;
}
