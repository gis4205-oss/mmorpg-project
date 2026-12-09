// 섬의 집 겉모습 덧그림 (집 넓히기 — shared houseLevel.ts, world/houseExterior.ts가 놓음).
// 섬의 집은 어느 섬이든 같은 자리(타일 6~12 × 3~7, gen-maps building(6, 3, 7, …), 창문 7·11열, 문 9열)라
// 집 왼쪽 위(타일 6, 2)부터 7×6칸(112×96) 그림 한 장으로 덮음. 맵 타일·충돌은 그대로, 그림만.
// - 공사 비계: 나무 기둥·발판·가새·사다리 (문 앞은 비움)
// - 넓은 거실(1단계): 지붕 왼쪽 벽돌 굴뚝(오른쪽엔 원래 굴뚝 — mapLife chimneySpots) · 두 창문 아래 꽃 상자 · 문 위 작은 등
// - 작은 방(2단계): 지붕 가운데 작은 지붕창 · 문 오른쪽 나무 문패 (1단계 그림 위에 겹쳐 놓음)
// - 다락(3단계): 굴뚝과 지붕창 사이 지붕에 둥근 다락 창 (2단계 그림 위에 겹쳐 놓음)
import { PixelBuf } from './character.ts';
import { hash01 } from './houseArt.ts';

export const EXTERIOR_W = 112;
export const EXTERIOR_H = 96;
/** 그림 왼쪽 위 = 타일 (6, 2) — 지붕 위로 한 줄 솟는 굴뚝 자리 */
export const EXTERIOR_TILE = { x: 6, y: 2 } as const;

const WOOD = { light: '#d9b07e', base: '#b98a58', dark: '#8a6239', deep: '#5e4128' };
const BRICK = { light: '#d98a6a', base: '#b9654b', dark: '#8a4636', mortar: '#e8d8c4' };
const POT = { base: '#a0603e', dark: '#74402a' };
const LEAF = { light: '#8fd27a', base: '#5fae55', dark: '#3f7f3f' };
const FLOWERS = ['#ff9ab5', '#ffe07a', '#ffffff', '#c9a0ff'];
const LAMP = { glass: '#fff1b8', frame: '#4a3a30' };
const TAPE = { yellow: '#f2c94c', dark: '#3a3030', shadow: '#00000040' };

/** 그림 안 좌표 (타일 x, y는 섬 타일 기준) */
const px = (tileX: number) => (tileX - EXTERIOR_TILE.x) * 16;
const py = (tileY: number) => (tileY - EXTERIOR_TILE.y) * 16;

/** 나무 막대 (세로) — 빛 받는 왼쪽 한 줄, 그늘 오른쪽 한 줄, 양쪽 짙은 테두리 (집의 나무 기둥과 섞이지 않게) */
function pole(p: PixelBuf, x: number, y0: number, y1: number) {
  for (let y = y0; y <= y1; y++) {
    p.set(x - 1, y, WOOD.deep);
    p.set(x, y, WOOD.light);
    p.set(x + 1, y, WOOD.base);
    p.set(x + 2, y, WOOD.dark);
    p.set(x + 3, y, WOOD.deep);
  }
}

/** 공사 띠: 노랑·검정 빗금 천 (발판에 매닮) — 멀리서도 "공사 중"으로 읽히게 */
function tape(p: PixelBuf, x0: number, x1: number, y: number) {
  for (let x = x0; x <= x1; x++)
    for (let k = 0; k < 4; k++) {
      const stripe = Math.floor((x + k) / 3) % 2 === 0;
      p.set(x, y + k, stripe ? TAPE.yellow : TAPE.dark);
    }
  for (let x = x0; x <= x1; x++) p.set(x, y + 4, TAPE.shadow);
}

/** 발판 (가로) — 위 한 줄 밝게, 아래 그늘, 군데군데 나뭇결 */
function plank(p: PixelBuf, x0: number, x1: number, y: number) {
  for (let x = x0; x <= x1; x++) {
    p.set(x, y, WOOD.light);
    p.set(x, y + 1, hash01(x, y, 3) < 0.15 ? WOOD.dark : WOOD.base);
    p.set(x, y + 2, WOOD.deep);
  }
}

/** 공사 비계: 집 앞을 기둥 넷·발판 둘·가새로 둘러싸고 오른쪽에 사다리. 문(9열) 앞은 비움 */
export function drawScaffold(): PixelBuf {
  const p = new PixelBuf(EXTERIOR_W, EXTERIOR_H);
  const top = py(4) + 4; // 지붕 가운데쯤부터
  const bottom = EXTERIOR_H - 1;
  const poles = [px(6) + 1, px(8) + 6, px(10) + 7, px(12) + 12];
  for (const x of poles) pole(p, x, top, bottom);
  // 발판: 처마 높이 · 창문 아래 (문 칸 위로는 지나가지만 문 앞 바닥은 비움)
  plank(p, poles[0]!, poles[3]! + 2, py(5) + 10);
  plank(p, poles[0]!, poles[1]! + 2, py(6) + 13);
  plank(p, poles[2]!, poles[3]! + 2, py(6) + 13);
  // 처마 발판 아래 공사 띠 (문 칸 위는 비움)
  tape(p, poles[0]! + 3, poles[1]! - 2, py(5) + 13);
  tape(p, poles[2]! + 3, poles[3]! - 2, py(5) + 13);
  // 가새 (X자) — 왼쪽 칸
  for (let i = 0; i <= 18; i++) {
    const x = poles[0]! + 3 + Math.round((i * (poles[1]! - poles[0]! - 3)) / 18);
    p.set(x, py(5) + 13 + Math.round(i * 0.8), WOOD.dark);
    p.set(poles[1]! - 1 - (x - poles[0]! - 3), py(5) + 13 + Math.round(i * 0.8), WOOD.dark);
  }
  // 사다리: 오른쪽 기둥 옆
  const lx = poles[3]! - 9;
  for (let y = py(5) + 12; y <= bottom; y++) {
    p.set(lx, y, WOOD.base);
    p.set(lx + 6, y, WOOD.base);
    if ((y - py(5)) % 5 === 0) for (let x = lx + 1; x <= lx + 5; x++) p.set(x, y, WOOD.light);
  }
  // 지붕 위 연장 바구니 (작은 상자 하나)
  p.rect(px(7) + 2, top - 3, 8, 4, WOOD.dark);
  p.rect(px(7) + 3, top - 3, 6, 1, WOOD.light);
  return p;
}

/** 꽃 상자 하나 (창문 아래, 16칸 너비) */
function flowerBox(p: PixelBuf, x0: number, y0: number, seed: number) {
  // 상자
  p.rect(x0 + 1, y0 + 4, 14, 4, POT.base);
  p.rect(x0 + 1, y0 + 7, 14, 1, POT.dark);
  for (let x = x0 + 2; x <= x0 + 13; x += 4) p.set(x, y0 + 5, POT.dark);
  // 잎·꽃
  for (let x = x0 + 2; x <= x0 + 13; x++) {
    const h = 1 + Math.floor(hash01(x, seed, 7) * 3);
    for (let k = 0; k < h; k++) p.set(x, y0 + 3 - k, k === h - 1 ? LEAF.light : LEAF.base);
    if (hash01(x, seed, 11) < 0.35) {
      const c = FLOWERS[Math.floor(hash01(x, seed, 13) * FLOWERS.length)]!;
      p.set(x, y0 + 3 - h, c);
    }
  }
  p.set(x0 + 1, y0 + 3, LEAF.dark);
  p.set(x0 + 14, y0 + 3, LEAF.dark);
}

/** 작은 방(2단계): 지붕 가운데(9열) 작은 지붕창 · 문(9열) 오른쪽 나무 문패 (바깥 꾸밈 문패를 달면 plate=false) */
export function drawGrowth2(plate = true): PixelBuf {
  const p = new PixelBuf(EXTERIOR_W, EXTERIOR_H);
  // 지붕창: 세모 지붕 + 네모 유리 (지붕 줄 3~4 사이)
  const wx = px(9) + 2;
  const wy = py(3) + 4;
  for (let k = 0; k < 6; k++)
    for (let x = wx + 5 - k; x <= wx + 6 + k; x++)
      p.set(x, wy + k, k === 0 ? WOOD.light : k === 5 ? WOOD.deep : WOOD.dark);
  p.rect(wx + 1, wy + 6, 10, 9, WOOD.deep);
  p.rect(wx + 2, wy + 7, 8, 7, '#bfe3f2');
  p.rect(wx + 2, wy + 7, 8, 2, '#e8f6fb');
  p.rect(wx + 5, wy + 7, 2, 7, WOOD.base);
  p.rect(wx + 2, wy + 10, 8, 1, WOOD.base);
  if (!plate) return p;
  // 문패: 문 오른쪽 벽 (10열, 5~6줄 사이)
  const nx = px(10) + 3;
  const ny = py(6) - 2;
  p.rect(nx, ny, 10, 6, WOOD.deep);
  p.rect(nx + 1, ny + 1, 8, 4, WOOD.light);
  p.rect(nx + 2, ny + 2, 6, 1, WOOD.dark);
  p.rect(nx + 2, ny + 4, 4, 1, WOOD.base);
  return p;
}

/** 다락(3단계): 지붕 왼쪽(8열) 둥근 다락 창 — 나무 테 + 십자 창살 + 유리 */
export function drawGrowth3(): PixelBuf {
  const p = new PixelBuf(EXTERIOR_W, EXTERIOR_H);
  const cx = px(8) + 8;
  const cy = py(3) + 11;
  for (let y = cy - 6; y <= cy + 6; y++)
    for (let x = cx - 6; x <= cx + 6; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > 6) continue;
      if (d > 4.6) p.set(x, y, d > 5.4 ? WOOD.deep : WOOD.dark);
      else if (Math.abs(x + 0.5 - cx) < 1 || Math.abs(y + 0.5 - cy) < 1) p.set(x, y, WOOD.base);
      else p.set(x, y, y < cy ? '#e8f6fb' : '#bfe3f2');
    }
  // 창 아래 작은 처마 그늘
  for (let x = cx - 4; x <= cx + 4; x++) p.set(x, cy + 7, WOOD.deep);
  return p;
}

/** 넓은 거실(1단계): 벽돌 굴뚝 · 꽃 상자 둘 · 문 위 작은 등 */
export function drawGrowth1(): PixelBuf {
  const p = new PixelBuf(EXTERIOR_W, EXTERIOR_H);
  // 굴뚝: 지붕 왼쪽(7열) — 지붕 위로 한 줄 솟고, 아래는 지붕에 묻힘. 오른쪽 11열엔 원래 굴뚝이 있음
  const cx = px(7) + 3;
  const ctop = py(2) + 6;
  const cbottom = py(4) + 6;
  for (let y = ctop; y <= cbottom; y++)
    for (let x = cx; x < cx + 10; x++) {
      const row = Math.floor((y - ctop) / 3);
      const mortarRow = (y - ctop) % 3 === 2;
      const mortarCol = (x - cx + (row % 2) * 2) % 5 === 4;
      p.set(
        x,
        y,
        mortarRow || mortarCol
          ? BRICK.mortar
          : x === cx
            ? BRICK.light
            : x === cx + 9
              ? BRICK.dark
              : BRICK.base,
      );
    }
  // 굴뚝 머리 (돌 띠)
  p.rect(cx - 1, ctop - 2, 12, 2, '#8a8a92');
  p.rect(cx - 1, ctop - 2, 12, 1, '#b8b8c0');
  // 꽃 상자: 창문 아래 (7·11열, 창문 줄 6의 아래 끝에 걸침)
  flowerBox(p, px(7), py(6) + 9, 1);
  flowerBox(p, px(11), py(6) + 9, 2);
  // 문 위 작은 등 (9열 처마 아래)
  const lx = px(9) + 6;
  const ly = py(5) + 9;
  p.rect(lx, ly, 4, 1, LAMP.frame);
  p.rect(lx, ly + 1, 4, 4, LAMP.glass);
  p.rect(lx, ly + 5, 4, 1, LAMP.frame);
  p.set(lx + 1, ly - 1, LAMP.frame);
  p.set(lx + 2, ly - 1, LAMP.frame);
  return p;
}
