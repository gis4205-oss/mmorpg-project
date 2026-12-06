// 물가 빽빽한 도트 그림 (world/shoreLife.ts가 씀): 모래에 밀려드는 물거품, 연못 잔물결,
// 게, 연잎, 부들, 잠자리. 칸마다 작은 그림 — 땅 칠하기(groundPaint.ts) 위에 얹음
export interface Buf {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

type RGBA = readonly [number, number, number, number];
const hex = (h: string, a = 255): RGBA => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
};
const blank = (w: number, h: number): Buf => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
function put(b: Buf, x: number, y: number, c: RGBA) {
  if (x < 0 || y < 0 || x >= b.w || y >= b.h) return;
  b.data.set(c, (y * b.w + x) * 4);
}

const INK = hex('#3a2e2a');
const FOAM = hex('#f4fbfd');
const FOAM_SOFT = hex('#c6ecf5', 220);
const WET = hex('#7a6040', 70);

/** 물거품 그림 크기: 위 FOAM_LAND줄은 땅(모래) 위, 나머지는 물 위. 땅이 위쪽인 그림 — 다른 쪽은 돌려서 씀 */
export const FOAM_W = 16;
export const FOAM_H = 10;
export const FOAM_LAND = 4;
/** 바다 물거품 칸 수 (밀려왔다 빠지는 한 바퀴) */
export const SEA_FOAM_FRAMES = 8;
/** 칸마다 거품 앞줄 (작을수록 모래 쪽으로 멀리) */
const SEA_FRONT = [6, 5, 4, 3, 2, 3, 4, 5];
/** 연못 잔물결 칸 수 */
export const POND_FOAM_FRAMES = 4;

/** 바다 물거품 한 칸: 앞줄 흰 거품(군데군데 끊김) + 뒤 옅은 거품, 빠질 때는 젖은 모래 자국 */
export function drawSeaFoam(frame: number): Buf {
  const b = blank(FOAM_W, FOAM_H);
  const f = frame % SEA_FOAM_FRAMES;
  const front = SEA_FRONT[f]!;
  const peak = Math.min(...SEA_FRONT);
  const receding = f > SEA_FRONT.indexOf(peak);
  if (receding)
    for (let y = peak; y < Math.min(front, FOAM_LAND); y++)
      for (let x = 0; x < FOAM_W; x++) put(b, x, y, WET);
  for (let x = 0; x < FOAM_W; x++) {
    // 거품 앞줄은 칸마다 조금 굽이침
    const wob = (x + f * 3) % 9 === 0 ? 1 : 0;
    if ((x * 5 + f * 2) % 11 !== 0) put(b, x, front + wob, FOAM);
    if ((x * 3 + f) % 4 !== 0) put(b, x, front + 1 + wob, FOAM_SOFT);
    if ((x + f) % 3 === 0) put(b, x, front + 2 + wob, FOAM_SOFT);
  }
  return b;
}

/** 잔물결을 그리는 가로 범위: 땅 칠하기가 물가 모서리를 5px 둥글게 깎으므로 양 끝 3px은 비움 */
export const RIPPLE_X0 = 3;
export const RIPPLE_X1 = FOAM_W - 3;

/** 연못 잔물결: 물가 바로 안쪽 한 줄이 반짝였다 사라짐 (끊긴 선이 옆으로 흐름) */
export function drawPondRipple(frame: number): Buf {
  const b = blank(FOAM_W, FOAM_H);
  const f = frame % POND_FOAM_FRAMES;
  for (let x = RIPPLE_X0; x < RIPPLE_X1; x++) {
    if ((x + f * 2) % 6 < 3) put(b, x, FOAM_LAND + 1, FOAM_SOFT);
    if ((x + f * 2 + 3) % 8 === 0) put(b, x, FOAM_LAND + 2, FOAM_SOFT);
  }
  return b;
}

/** 게 (7×5, 두 칸: 다리 바꿈) */
export const CRAB_W = 7;
export const CRAB_H = 5;
export function drawCrab(frame: number): Buf {
  const b = blank(CRAB_W, CRAB_H);
  const red = hex('#e0503c');
  const lit = hex('#ff7a5c');
  const dark = hex('#a8322a');
  // 집게 (위로)
  put(b, 0, 0, red);
  put(b, 6, 0, red);
  put(b, 1, 1, dark);
  put(b, 5, 1, dark);
  // 몸통 + 눈
  for (let x = 1; x < 6; x++) put(b, x, 2, x === 2 || x === 4 ? INK : lit);
  for (let x = 1; x < 6; x++) put(b, x, 3, red);
  // 다리
  const legs = frame % 2 ? [0, 2, 4, 6] : [1, 3, 5];
  for (const x of legs) put(b, x, 4, dark);
  return b;
}

/** 연잎 (8×5): 갈라진 둥근 잎 + 잎맥, flower면 분홍 꽃 */
export const LILY_W = 8;
export const LILY_H = 5;
export function drawLily(flower: boolean): Buf {
  const b = blank(LILY_W, LILY_H);
  const leaf = hex('#5aa04a');
  const lit = hex('#7cc45c');
  const dark = hex('#3e7a3a');
  for (let y = 0; y < LILY_H; y++)
    for (let x = 0; x < LILY_W; x++) {
      const dx = (x - 3.5) / 4;
      const dy = (y - 2) / 2.6;
      if (dx * dx + dy * dy > 1) continue;
      // 갈라진 틈 (오른쪽 위)
      if (x >= 4 && x <= 5 && y <= 1) continue;
      put(b, x, y, y === 0 || x === 0 ? lit : y === LILY_H - 1 ? dark : leaf);
    }
  put(b, 3, 2, dark);
  put(b, 2, 3, dark);
  if (flower) {
    put(b, 1, 1, hex('#ffd0e0'));
    put(b, 2, 1, hex('#f080a8'));
    put(b, 1, 0, hex('#f080a8'));
    put(b, 2, 0, hex('#fff2a0'));
  }
  return b;
}

/** 부들 (5×14, 세 칸: 왼쪽·가운데·오른쪽으로 기움). dry면 겨울 마른 색 */
export const REED_W = 5;
export const REED_H = 14;
export function drawReed(frame: number, dry: boolean): Buf {
  const b = blank(REED_W, REED_H);
  const stem = dry ? hex('#b09a6a') : hex('#4e8a3e');
  const leaf = dry ? hex('#c8b07a') : hex('#6aa84a');
  const head = dry ? hex('#8a6a48') : hex('#7a4a2a');
  const headLit = dry ? hex('#a8886a') : hex('#9a6038');
  const lean = [-1, 0, 1][frame % 3]!;
  // 줄기 둘 (위로 갈수록 기울어짐)
  for (let y = 0; y < REED_H; y++) {
    const off = Math.round((lean * (REED_H - y)) / REED_H);
    put(b, 2 + off, y, stem);
  }
  // 부들 이삭 (위쪽 4줄)
  for (let y = 1; y < 5; y++) {
    const off = Math.round((lean * (REED_H - y)) / REED_H);
    put(b, 2 + off, y, y === 1 ? headLit : head);
    put(b, 3 + off, y, y < 3 ? head : headLit);
  }
  // 옆 잎 둘
  for (let y = 7; y < REED_H; y++) {
    put(b, y < 10 ? 0 : 1, y, leaf);
    put(b, y < 9 ? 4 : 3, y, leaf);
  }
  return b;
}

/** 잠자리 (7×4, 두 칸: 날개 펄럭) */
export const FLY_W = 7;
export const FLY_H = 4;
export function drawDragonfly(frame: number): Buf {
  const b = blank(FLY_W, FLY_H);
  const body = hex('#2aa8b0');
  const head = hex('#1e6a80');
  const wing = hex('#e8f8ff', 200);
  for (let x = 1; x < 7; x++) put(b, x, 2, x === 6 ? head : body);
  if (frame % 2) {
    put(b, 3, 0, wing);
    put(b, 4, 0, wing);
    put(b, 3, 1, wing);
    put(b, 5, 1, wing);
  } else {
    put(b, 3, 3, wing);
    put(b, 4, 3, wing);
    put(b, 3, 1, wing);
    put(b, 5, 1, wing);
  }
  return b;
}
