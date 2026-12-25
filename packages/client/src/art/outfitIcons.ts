// 옷 아이콘 (16×16): 잡화점·옷장에서 옷 모양을 보여 줌 — docs/ART_STYLE.md 1·5장
// 다른 아이템 아이콘처럼 빛은 왼쪽 위(왼쪽 줄 밝게, 오른쪽·아래 어둡게) + 외곽선 #1b2430
// 색 조합이 많아서 그림 파일 대신 게임이 바로 그림 (한 번 그린 것은 캐시)
import { CLOTH_COLORS, type OutfitItem, type Tone } from '@mmo/shared';
import { PixelBuf } from './character.ts';

const S = 16;
const OUTLINE = '#1b2430';
const WHITE = '#fbf6ea';
const DENIM: Tone = { name: '', base: '#4a5a7a', light: '#6a7a9a', dark: '#36425c' };
const LEAF = '#5aa648';

/** 사각형을 빛 방향대로: 왼쪽 줄 밝게, 오른쪽 줄 어둡게 */
function block(p: PixelBuf, x: number, y: number, w: number, h: number, t: Tone) {
  p.rect(x, y, w, h, t.base);
  p.rect(x, y, 1, h, t.light);
  p.rect(x + w - 1, y, 1, h, t.dark);
}

/** 윗옷 공통 모양: 몸통 + 소매 (sleeve = 소매 길이 줄 수) */
function shirt(p: PixelBuf, t: Tone, sleeve: number) {
  // 소매
  block(p, 1, 3, 3, sleeve, t);
  block(p, 12, 3, 3, sleeve, t);
  p.rect(1, 3 + sleeve - 1, 3, 1, t.dark);
  p.rect(12, 3 + sleeve - 1, 3, 1, t.dark);
  // 몸통
  block(p, 4, 2, 8, 12, t);
  p.rect(4, 2, 8, 1, t.light);
  p.rect(4, 13, 8, 1, t.dark);
}

/** 목 파임 (V 모양으로 비움) */
function neck(p: PixelBuf) {
  for (const [x, y] of [
    [6, 2],
    [7, 2],
    [8, 2],
    [9, 2],
    [7, 3],
    [8, 3],
  ] as const)
    p.data.fill(0, (y * S + x) * 4, (y * S + x) * 4 + 4);
}

/** 장신구(안경·머리핀·리본·가방)는 새 화면(Godot)에서만 그림 */
const DRAW: Partial<Record<OutfitItem['kind'], (p: PixelBuf, t: Tone) => void>> = {
  tee(p, t) {
    shirt(p, t, 3);
    neck(p);
  },
  jacket(p, t) {
    shirt(p, t, 9);
    // 열린 앞섶: 흰 속옷 + 위로 솟은 옷깃
    p.rect(7, 2, 2, 12, WHITE);
    p.set(5, 1, t.dark);
    p.set(10, 1, t.dark);
    p.set(6, 2, t.dark);
    p.set(9, 2, t.dark);
    p.set(6, 3, t.dark);
    p.set(9, 3, t.dark);
    // 단추·주머니
    p.set(5, 8, t.dark);
    p.set(10, 8, t.dark);
    p.rect(4, 10, 2, 1, t.dark);
    p.rect(10, 10, 2, 1, t.dark);
  },
  overalls(p, t) {
    shirt(p, t, 3);
    neck(p);
    // 멜빵바지: 가슴판 + 어깨끈 (데님)
    p.rect(5, 7, 6, 7, DENIM.base);
    p.rect(5, 7, 1, 7, DENIM.light);
    p.rect(10, 7, 1, 7, DENIM.dark);
    p.rect(5, 4, 1, 3, DENIM.base);
    p.rect(10, 4, 1, 3, DENIM.dark);
    p.set(5, 7, '#ffd24a');
    p.set(10, 7, '#ffd24a');
    p.rect(6, 9, 4, 1, DENIM.dark); // 앞주머니
  },
  hoodie(p, t) {
    shirt(p, t, 9);
    // 모자(후드)가 목 뒤로
    p.rect(5, 1, 6, 2, t.dark);
    p.rect(6, 1, 4, 1, t.base);
    // 끈 + 앞주머니
    p.set(7, 3, WHITE);
    p.set(8, 3, WHITE);
    p.set(7, 4, WHITE);
    p.set(8, 5, WHITE);
    p.rect(5, 9, 6, 3, t.dark);
    p.rect(6, 10, 4, 1, t.base);
  },
  sweater(p, t) {
    shirt(p, t, 9);
    // 둥근 목 + 가로 줄무늬 + 짠 밑단
    p.rect(6, 2, 4, 1, t.dark);
    p.rect(4, 6, 8, 1, t.light);
    p.rect(1, 6, 3, 1, t.light);
    p.rect(12, 6, 3, 1, t.light);
    p.rect(4, 9, 8, 1, t.light);
    for (let x = 4; x < 12; x += 2) p.set(x, 13, t.base);
  },
  pants(p, t) {
    // 허리 + 두 다리 (가운데 틈)
    block(p, 3, 1, 10, 3, t);
    p.rect(3, 1, 10, 1, t.dark); // 허리띠
    block(p, 3, 4, 4, 11, t);
    block(p, 9, 4, 4, 11, t);
    p.rect(7, 4, 2, 2, t.base);
    p.rect(3, 14, 4, 1, t.dark);
    p.rect(9, 14, 4, 1, t.dark);
    p.set(8, 2, t.light); // 단추
  },
  skirt(p, t) {
    // 허리 + 아래로 넓어지는 치마 + 주름
    p.rect(4, 2, 8, 2, t.dark);
    for (let y = 4; y <= 13; y++) {
      const half = 4 + Math.floor((y - 4) / 3);
      p.rect(8 - half, y, half * 2, 1, t.base);
      p.set(8 - half, y, t.light);
      p.set(8 + half - 1, y, t.dark);
    }
    for (const x of [6, 9])
      for (let y = 6; y <= 13; y++) p.set(x + (y > 10 ? (x < 8 ? -1 : 1) : 0), y, t.dark);
    p.rect(2, 13, 12, 1, t.dark);
  },
  shorts(p, t) {
    block(p, 3, 3, 10, 3, t);
    p.rect(3, 3, 10, 1, t.dark);
    block(p, 2, 6, 5, 6, t);
    block(p, 9, 6, 5, 6, t);
    p.rect(7, 6, 2, 1, t.base);
    p.rect(2, 11, 5, 1, t.dark);
    p.rect(9, 11, 5, 1, t.dark);
  },
  straw(p, t) {
    // 넓은 챙 + 둥근 윗부분 + 빨간 띠
    p.rect(1, 9, 14, 2, t.base);
    p.rect(1, 9, 14, 1, t.light);
    p.rect(1, 10, 14, 1, t.dark);
    p.rect(0, 10, 1, 1, t.dark);
    p.rect(15, 10, 1, 1, t.dark);
    block(p, 4, 4, 8, 5, t);
    p.rect(5, 3, 6, 1, t.base);
    p.rect(4, 7, 8, 1, '#c05a4a');
    p.set(5, 5, t.light);
  },
  flower(p, t) {
    // 잎 고리 + 꽃
    for (let x = 2; x <= 13; x++) {
      const y = 8 + Math.round(Math.sin(((x - 2) / 11) * Math.PI) * 2);
      p.set(x, y, LEAF);
      p.set(x, y - 1, '#3b713c');
    }
    for (const [cx, cy] of [
      [3, 7],
      [6, 9],
      [10, 9],
      [13, 7],
      [8, 10],
    ] as const) {
      p.rect(cx - 1, cy - 1, 3, 3, t.base);
      p.set(cx - 1, cy - 1, t.light);
      p.set(cx, cy, cy === 10 ? WHITE : '#ffe38a');
    }
  },
  beanie(p, t) {
    // 둥근 모자 + 접은 단(줄무늬) + 방울
    p.rect(7, 1, 2, 2, WHITE);
    p.rect(5, 3, 6, 1, t.base);
    block(p, 3, 4, 10, 6, t);
    p.rect(4, 3, 8, 1, t.base);
    p.set(5, 5, t.light);
    p.set(6, 4, t.light);
    p.rect(2, 10, 12, 3, t.dark);
    for (let x = 3; x < 14; x += 2) p.rect(x, 10, 1, 3, t.base);
  },
  cap(p, t) {
    // 둥근 윗부분 + 앞으로 나온 챙 + 꼭지 단추
    p.set(7, 3, t.dark);
    p.rect(4, 4, 7, 1, t.base);
    block(p, 3, 5, 9, 5, t);
    p.set(5, 6, t.light);
    p.rect(7, 5, 1, 5, t.dark); // 이음선
    p.rect(9, 10, 6, 2, t.dark);
    p.rect(3, 10, 6, 1, t.dark);
    p.rect(9, 10, 6, 1, t.base);
  },
};

/** 옷 하나의 16×16 그림 */
export function drawOutfitIcon(item: Pick<OutfitItem, 'kind' | 'color'>): PixelBuf {
  const p = new PixelBuf(S, S);
  DRAW[item.kind]?.(p, CLOTH_COLORS[item.color]);
  p.outline(0, 0, S, S, OUTLINE);
  return p;
}

const cache = new Map<string, string>();

/** 옷 아이콘 그림 요소 (size px, 도트 그대로 확대). 같은 옷은 한 번만 그림 */
export function outfitIcon(item: OutfitItem, size = 32): HTMLElement {
  let url = cache.get(item.id);
  if (!url) {
    const buf = drawOutfitIcon(item);
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    c.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(buf.data), S, S), 0, 0);
    url = c.toDataURL();
    cache.set(item.id, url);
  }
  const img = document.createElement('img');
  img.className = 'item-icon outfit-icon';
  img.src = url;
  img.alt = '';
  img.width = size;
  img.height = size;
  return img;
}
