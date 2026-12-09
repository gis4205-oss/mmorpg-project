// 섬의 집 우체통 (바깥 꾸밈 — shared houseStyle.ts mailbox_*): 문(9열) 왼쪽 벽 앞에 세운 작은 우체통.
// world/houseExterior.ts가 집 덧그림(art/houseGrowArt.ts EXTERIOR_*)과 같은 자리·크기 그림 한 장으로 놓음
import { PixelBuf } from './character.ts';
import { EXTERIOR_H, EXTERIOR_TILE, EXTERIOR_W } from './houseGrowArt.ts';

const POST = { light: '#cba076', base: '#a77a52', dark: '#7a5537', deep: '#523823' };
const SHADOW = '#00000038';

/** 우체통 기둥 아래 끝 (그림 안 px): 8열 7줄 칸의 아래, 문 왼쪽 */
const BASE_X = (8 - EXTERIOR_TILE.x) * 16 + 7;
const BASE_Y = (8 - EXTERIOR_TILE.y) * 16 - 1;

function post(p: PixelBuf, top: number) {
  for (let y = top; y <= BASE_Y; y++) {
    p.set(BASE_X, y, POST.light);
    p.set(BASE_X + 1, y, POST.base);
    p.set(BASE_X + 2, y, POST.dark);
  }
  p.rect(BASE_X - 2, BASE_Y, 7, 1, SHADOW);
}

/** 빨간 우체통: 둥근 지붕 통 + 투입구 + 노란 깃발 */
function red(p: PixelBuf) {
  const R = { light: '#f08a74', base: '#d9533f', dark: '#a8382c', deep: '#6e2219' };
  post(p, BASE_Y - 6);
  const x0 = BASE_X - 4;
  const y0 = BASE_Y - 15;
  p.rect(x0, y0 + 2, 11, 8, R.base);
  p.rect(x0 + 1, y0 + 1, 9, 1, R.base);
  p.rect(x0 + 2, y0, 7, 1, R.deep);
  p.rect(x0 + 1, y0 + 1, 1, 1, R.deep);
  p.rect(x0 + 9, y0 + 1, 1, 1, R.deep);
  p.rect(x0, y0 + 2, 1, 8, R.deep);
  p.rect(x0 + 10, y0 + 2, 1, 8, R.deep);
  p.rect(x0, y0 + 10, 11, 1, R.deep);
  p.rect(x0 + 1, y0 + 2, 2, 7, R.light);
  p.rect(x0 + 8, y0 + 3, 2, 7, R.dark);
  p.rect(x0 + 3, y0 + 4, 5, 1, R.deep); // 투입구
  // 깃발 (오른쪽)
  p.rect(x0 + 11, y0 + 1, 1, 6, '#4a3a30');
  p.rect(x0 + 12, y0 + 1, 3, 3, '#ffd65c');
  p.set(x0 + 14, y0 + 3, '#e0a83a');
}

/** 새집 우체통: 세모 지붕 나무 상자 + 동그란 구멍 + 작은 새 한 마리 */
function bird(p: PixelBuf) {
  const W = { light: '#e7c79a', base: '#c99c68', dark: '#9a7046' };
  const ROOF = { light: '#7fb07a', base: '#5b8f57', deep: '#3a6338' };
  post(p, BASE_Y - 6);
  const x0 = BASE_X - 4;
  const y0 = BASE_Y - 16;
  for (let k = 0; k < 5; k++)
    for (let x = x0 + 5 - k - 1; x <= x0 + 5 + k + 1; x++)
      p.set(x, y0 + k, k === 4 ? ROOF.deep : x <= x0 + 5 ? ROOF.light : ROOF.base);
  p.rect(x0 + 1, y0 + 5, 9, 7, W.base);
  p.rect(x0 + 1, y0 + 5, 1, 7, W.light);
  p.rect(x0 + 9, y0 + 5, 1, 7, W.dark);
  p.rect(x0 + 1, y0 + 11, 9, 1, W.dark);
  p.rect(x0 + 4, y0 + 7, 3, 3, '#3a2a20'); // 구멍
  p.set(x0 + 4, y0 + 7, W.base);
  p.set(x0 + 6, y0 + 9, W.base);
  // 지붕 위 작은 새
  p.rect(x0 + 7, y0 - 2, 3, 2, '#7aa6d6');
  p.set(x0 + 10, y0 - 2, '#f2b94a');
  p.set(x0 + 8, y0 - 2, '#1d2430');
}

/** 조개 우체통: 부채꼴 조개 모양 통 + 진주색 테 */
function shell(p: PixelBuf) {
  const S = { light: '#fde3d6', base: '#f4b9a6', dark: '#d98c79', deep: '#a8604f' };
  post(p, BASE_Y - 5);
  const cx = BASE_X + 1;
  const cy = BASE_Y - 6;
  for (let y = cy - 10; y <= cy; y++)
    for (let x = cx - 7; x <= cx + 7; x++) {
      const dx = x + 0.5 - (cx + 0.5);
      const dy = y + 0.5 - (cy + 0.5);
      const d = Math.hypot(dx, dy);
      if (d > 7.5 || dy > 0.5) continue;
      const rib = Math.floor(((Math.atan2(-dy, dx) / Math.PI) * 7 + 7) % 2);
      p.set(x, y, d > 6.6 ? S.deep : rib ? S.base : S.light);
    }
  p.rect(cx - 3, cy, 7, 2, S.dark);
  p.rect(cx - 3, cy + 1, 7, 1, S.deep);
  p.rect(cx - 2, cy - 4, 5, 1, S.deep); // 투입구
  p.set(cx + 4, cy - 1, '#ffffff'); // 진주
}

/** 우유통 우체통: 은빛 우유통 모양 통 + 파란 띠 + 둥근 뚜껑 손잡이 */
function milk(p: PixelBuf) {
  const M = { light: '#f1f4f6', base: '#c9d1d8', dark: '#97a3ad', deep: '#5f6b75' };
  const BLUE = { base: '#5a86c4', dark: '#3d6299' };
  post(p, BASE_Y - 4);
  const x0 = BASE_X - 3;
  const y0 = BASE_Y - 16;
  // 뚜껑 손잡이 + 뚜껑
  p.rect(x0 + 3, y0, 3, 1, M.deep);
  p.rect(x0 + 2, y0 + 1, 5, 2, M.dark);
  p.rect(x0 + 2, y0 + 1, 5, 1, M.base);
  // 목 (좁음) → 어깨 → 통
  p.rect(x0 + 2, y0 + 3, 5, 2, M.base);
  p.rect(x0 + 1, y0 + 5, 7, 1, M.dark);
  p.rect(x0, y0 + 6, 9, 7, M.base);
  p.rect(x0, y0 + 6, 2, 7, M.light);
  p.rect(x0 + 7, y0 + 6, 2, 7, M.dark);
  p.rect(x0 - 1, y0 + 6, 1, 7, M.deep);
  p.rect(x0 + 9, y0 + 6, 1, 7, M.deep);
  p.rect(x0, y0 + 13, 9, 1, M.deep);
  // 파란 띠 + 투입구
  p.rect(x0, y0 + 9, 9, 2, BLUE.base);
  p.rect(x0 + 7, y0 + 9, 2, 2, BLUE.dark);
  p.rect(x0 + 2, y0 + 7, 5, 1, M.deep);
}

/** 별빛 우체통 (가구 도감 한정): 남색 통 + 노란 별 + 작은 별 둘 */
function star(p: PixelBuf) {
  const N = { light: '#4a5a96', base: '#2f3d73', dark: '#212b55', deep: '#151b38' };
  const Y = { base: '#ffd65c', light: '#fff2b0', dark: '#e0a83a' };
  post(p, BASE_Y - 6);
  const x0 = BASE_X - 4;
  const y0 = BASE_Y - 16;
  p.rect(x0 + 1, y0, 9, 1, N.deep);
  p.rect(x0, y0 + 1, 11, 10, N.base);
  p.rect(x0, y0 + 1, 1, 10, N.deep);
  p.rect(x0 + 10, y0 + 1, 1, 10, N.deep);
  p.rect(x0, y0 + 10, 11, 1, N.deep);
  p.rect(x0 + 1, y0 + 1, 2, 9, N.light);
  p.rect(x0 + 8, y0 + 2, 2, 8, N.dark);
  p.rect(x0 + 3, y0 + 2, 5, 1, N.deep); // 투입구
  // 큰 별 (가운데)
  const cx = x0 + 5;
  const cy = y0 + 6;
  p.set(cx, cy - 2, Y.light);
  p.rect(cx - 2, cy - 1, 5, 1, Y.base);
  p.set(cx, cy - 1, Y.light);
  p.rect(cx - 1, cy, 3, 1, Y.base);
  p.set(cx - 1, cy + 1, Y.dark);
  p.set(cx + 1, cy + 1, Y.dark);
  // 작은 별
  p.set(x0 + 2, y0 + 8, Y.light);
  p.set(x0 + 8, y0 + 3, Y.light);
}

const DRAW: Record<string, (p: PixelBuf) => void> = {
  mailbox_red: red,
  mailbox_bird: bird,
  mailbox_shell: shell,
  mailbox_milk: milk,
  mailbox_star: star,
};

/** 우체통 그림 (없는 id·우체통 없음이면 null) */
export function drawMailbox(id: string): PixelBuf | null {
  const draw = DRAW[id];
  if (!draw) return null;
  const p = new PixelBuf(EXTERIOR_W, EXTERIOR_H);
  draw(p);
  return p;
}
