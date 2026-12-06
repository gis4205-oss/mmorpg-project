// 동굴 빽빽한 도트: 바닥(돌바닥·흙길·자갈 물가·지하 물웅덩이)과 바위 벽을 픽셀마다 칠한 그림 두 장.
// 맵 타일·충돌은 그대로, 화면만 (world/cavePaint.ts가 깔고 장식 레이어의 바위 칸을 지움)
import { rand01, valueNoise } from '../world/noise.ts';

export const CAVE_TILE = 16;

/** 동굴 지도에서 쓰는 칸 종류 (shared TILE 번호와 맞춤 — world/cavePaint.ts가 바꿔 넘김) */
export type CaveGround = 'floor' | 'path' | 'gravel' | 'water' | 'none';

export interface CaveGrid {
  w: number;
  h: number;
  ground: (tx: number, ty: number) => CaveGround;
  /** 바위(벽) 칸 — 지도 밖도 바위 */
  rock: (tx: number, ty: number) => boolean;
}

export interface Buf {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

type RGB = readonly [number, number, number];
const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const FLOOR = {
  base: rgb('#5b5566'),
  dark: rgb('#4c4757'),
  light: rgb('#6a6475'),
  moss: rgb('#4e6650'),
  mossLight: rgb('#5d7a5c'),
  pebble: rgb('#7c7688'),
  crack: rgb('#3d3948'),
};
const PATH = { base: rgb('#77634f'), light: rgb('#88735c'), dark: rgb('#62513f') };
const GRAVEL = {
  base: rgb('#837867'),
  light: rgb('#988c79'),
  dark: rgb('#6c6253'),
  wet: rgb('#5e5648'),
};
const WATER = {
  shallow: rgb('#2f5e6c'),
  mid: rgb('#23495a'),
  deep: rgb('#1a3747'),
  foam: rgb('#6aa3ad'),
  glint: rgb('#8cc4c8'),
};
const ROCK = {
  top: rgb('#8b8397'),
  mid: rgb('#746c80'),
  dark: rgb('#5e576a'),
  light: rgb('#a49cb1'),
  face: rgb('#564f61'),
  faceDark: rgb('#443e4f'),
  crack: rgb('#3a3545'),
  ink: rgb('#2b2735'),
};

const mul = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];

function put(b: Buf, x: number, y: number, c: RGB, a = 255) {
  if (x < 0 || y < 0 || x >= b.w || y >= b.h) return;
  const k = (y * b.w + x) * 4;
  b.data[k] = c[0];
  b.data[k + 1] = c[1];
  b.data[k + 2] = c[2];
  b.data[k + 3] = a;
}

/**
 * 그 픽셀의 바닥 종류. 땅끼리(돌바닥·흙길·자갈) 경계는 잡음으로 ±4px 흔들고,
 * 물과 땅 경계는 칸 경계 그대로 (물은 막힌 칸이라 그림과 충돌이 어긋나지 않게)
 */
function groundAt(g: CaveGrid, px: number, py: number): CaveGround {
  const T = CAVE_TILE;
  const own = g.ground(Math.floor(px / T), Math.floor(py / T));
  if (own === 'water') return own;
  const jx = Math.round((valueNoise(px, py, 7, 11) - 0.5) * 8);
  const jy = Math.round((valueNoise(px, py, 7, 12) - 0.5) * 8);
  const k = g.ground(Math.floor((px + jx) / T), Math.floor((py + jy) / T));
  return k === 'none' || k === 'water' ? own : k;
}

/** 물 칸에서 물가까지의 거리 (칸 단위, 최대 4) */
function waterDepth(g: CaveGrid): (tx: number, ty: number) => number {
  const d = new Int8Array(g.w * g.h).fill(-1);
  const q: number[] = [];
  for (let ty = 0; ty < g.h; ty++)
    for (let tx = 0; tx < g.w; tx++)
      if (g.ground(tx, ty) !== 'water') {
        d[ty * g.w + tx] = 0;
        q.push(tx, ty);
      }
  for (let i = 0; i < q.length; i += 2) {
    const x = q[i]!;
    const y = q[i + 1]!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h || d[ny * g.w + nx]! >= 0) continue;
      d[ny * g.w + nx] = Math.min(4, d[y * g.w + x]! + 1);
      q.push(nx, ny);
    }
  }
  return (tx, ty) =>
    tx < 0 || ty < 0 || tx >= g.w || ty >= g.h ? 0 : Math.max(0, d[ty * g.w + tx]!);
}

/** 바닥 그림 (지도 전체, 불투명) */
export function drawCaveFloor(g: CaveGrid): Buf {
  const T = CAVE_TILE;
  const W = g.w * T;
  const H = g.h * T;
  const b: Buf = { w: W, h: H, data: new Uint8ClampedArray(W * H * 4) };
  const depth = waterDepth(g);
  const kinds: CaveGround[] = new Array(W * H);
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) kinds[py * W + px] = groundAt(g, px, py);
  const kindAt = (x: number, y: number) =>
    x < 0 || y < 0 || x >= W || y >= H ? 'floor' : kinds[y * W + x]!;
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const kind = kinds[py * W + px]!;
      const n = valueNoise(px, py, 12, 1);
      const fine = rand01(px, py, 3);
      let c: RGB;
      if (kind === 'water') {
        const tx = Math.floor(px / T);
        const ty = Math.floor(py / T);
        // 칸 사이 깊이를 부드럽게: 이웃 칸 깊이를 픽셀 자리로 섞음
        const fx = px / T - tx - 0.5;
        const fy = py / T - ty - 0.5;
        const dv =
          depth(tx, ty) +
          (fx > 0 ? depth(tx + 1, ty) - depth(tx, ty) : depth(tx, ty) - depth(tx - 1, ty)) *
            fx *
            0.6 +
          (fy > 0 ? depth(tx, ty + 1) - depth(tx, ty) : depth(tx, ty) - depth(tx, ty - 1)) *
            fy *
            0.6;
        const deepN = dv + (n - 0.5) * 0.8;
        c = deepN < 1.4 ? WATER.shallow : deepN < 2.4 ? WATER.mid : WATER.deep;
        // 물가 1px 거품
        const shore =
          kindAt(px - 1, py) !== 'water' ||
          kindAt(px + 1, py) !== 'water' ||
          kindAt(px, py - 1) !== 'water' ||
          kindAt(px, py + 1) !== 'water';
        if (shore) c = WATER.foam;
        else if (rand01(px, py, 9) < 0.006) c = WATER.glint;
      } else if (kind === 'gravel') {
        c = n > 0.62 ? GRAVEL.light : n < 0.35 ? GRAVEL.dark : GRAVEL.base;
        if (fine < 0.08) c = GRAVEL.dark;
        else if (fine > 0.95) c = GRAVEL.light;
        // 물에 닿은 자리는 젖어서 어두움 (3px)
        for (let r = 1; r <= 3; r++)
          if (
            kindAt(px - r, py) === 'water' ||
            kindAt(px + r, py) === 'water' ||
            kindAt(px, py - r) === 'water' ||
            kindAt(px, py + r) === 'water'
          ) {
            c = r === 1 ? GRAVEL.wet : mul(c, 0.86);
            break;
          }
      } else if (kind === 'path') {
        c = n > 0.64 ? PATH.light : n < 0.33 ? PATH.dark : PATH.base;
        if (fine < 0.05) c = PATH.dark;
      } else {
        // 큰 얼룩 + 작은 얼룩 (둘 다 가장자리는 점으로 섞음)
        const n2 = valueNoise(px, py, 5, 13);
        const v = n * 0.7 + n2 * 0.3 + (fine - 0.5) * 0.08;
        c = v > 0.66 ? FLOOR.light : v < 0.34 ? FLOOR.dark : FLOOR.base;
        // 이끼 얼룩 (드문드문, 점 섞어 가장자리)
        const m = valueNoise(px, py, 26, 2);
        if (m > 0.8 && (m > 0.84 || fine < 0.45)) c = fine > 0.88 ? FLOOR.mossLight : FLOOR.moss;
        // 자갈 한 알 + 아래 그늘
        if (rand01(px, py, 4) < 0.01) c = FLOOR.pebble;
        else if (rand01(px, py - 1, 4) < 0.01) c = FLOOR.crack;
      }
      put(b, px, py, c);
    }
  // 바닥의 금 (칸마다 정해진 자리에 짧은 꺾인 선)
  for (let ty = 0; ty < g.h; ty++)
    for (let tx = 0; tx < g.w; tx++) {
      if (g.ground(tx, ty) !== 'floor' || g.rock(tx, ty) || rand01(tx, ty, 5) > 0.14) continue;
      let x = tx * T + 3 + Math.floor(rand01(tx, ty, 6) * 10);
      let y = ty * T + 3 + Math.floor(rand01(tx, ty, 7) * 10);
      const len = 4 + Math.floor(rand01(tx, ty, 8) * 5);
      for (let i = 0; i < len; i++) {
        put(b, x, y, FLOOR.crack);
        const r = rand01(x, y, 10);
        if (r < 0.45) x++;
        else if (r < 0.7) y++;
        else {
          x++;
          y++;
        }
      }
    }
  // 바위 아래 바닥 그늘 (바로 위가 바위면 위 3줄, 옆이 바위면 1줄)
  for (let ty = 0; ty < g.h; ty++)
    for (let tx = 0; tx < g.w; tx++) {
      if (g.rock(tx, ty)) continue;
      const up = g.rock(tx, ty - 1);
      for (let yy = 0; yy < T; yy++)
        for (let xx = 0; xx < T; xx++) {
          let f = 1;
          if (up && yy < 3) f = [0.62, 0.75, 0.88][yy]!;
          if (g.rock(tx - 1, ty) && xx === 0) f *= 0.85;
          if (g.rock(tx + 1, ty) && xx === T - 1) f *= 0.85;
          if (f === 1) continue;
          const k = ((ty * T + yy) * W + tx * T + xx) * 4;
          b.data[k] = b.data[k]! * f;
          b.data[k + 1] = b.data[k + 1]! * f;
          b.data[k + 2] = b.data[k + 2]! * f;
        }
    }
  return b;
}

/** 바위 벽 아래 면(아래가 바닥인 바위)의 높이 (px) — 두꺼운 벽은 더 높은 절벽 */
export const ROCK_FACE_H = 5;
export const CLIFF_FACE_H = 8;
/** 바위 덩이 크기 (px): 덩이마다 왼쪽 위가 밝고 오른쪽 아래가 어두움, 사이는 금 */
const CHUNK = 9;

/** (px, py)의 바위 덩이 그늘: -1 어두움 … 1 밝음, 덩이 사이 금이면 edge */
function chunkShade(px: number, py: number): { lit: number; edge: boolean } {
  const gx = Math.floor(px / CHUNK);
  const gy = Math.floor(py / CHUNK);
  let d1 = 1e9;
  let d2 = 1e9;
  let fx = 0;
  let fy = 0;
  for (let oy = -1; oy <= 1; oy++)
    for (let ox = -1; ox <= 1; ox++) {
      const cx = (gx + ox) * CHUNK + rand01(gx + ox, gy + oy, 31) * CHUNK;
      const cy = (gy + oy) * CHUNK + rand01(gx + ox, gy + oy, 32) * CHUNK;
      const d = Math.hypot(px - cx, py - cy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        fx = cx;
        fy = cy;
      } else if (d < d2) d2 = d;
    }
  const lit = Math.max(-1, Math.min(1, -(px - fx + (py - fy)) / CHUNK));
  return { lit, edge: d2 - d1 < 1.1 };
}

/** 바위 벽 그림 (바위 칸만 칠하고 나머지는 투명; 지도 위쪽 벽 아래로 종유석이 조금 내려옴) */
export function drawCaveRocks(g: CaveGrid): Buf {
  const T = CAVE_TILE;
  const W = g.w * T;
  const H = g.h * T;
  const b: Buf = { w: W, h: H, data: new Uint8ClampedArray(W * H * 4) };
  const rockPx = (x: number, y: number) => g.rock(Math.floor(x / T), Math.floor(y / T));
  for (let ty = 0; ty < g.h; ty++)
    for (let tx = 0; tx < g.w; tx++) {
      if (!g.rock(tx, ty)) continue;
      const up = g.rock(tx, ty - 1);
      const down = g.rock(tx, ty + 1);
      const left = g.rock(tx - 1, ty);
      const right = g.rock(tx + 1, ty);
      // 혼자 있는 바위는 둥근 큰 돌
      if (!up && !down && !left && !right) {
        drawBoulder(b, tx * T, ty * T);
        continue;
      }
      for (let yy = 0; yy < T; yy++)
        for (let xx = 0; xx < T; xx++) {
          const px = tx * T + xx;
          const py = ty * T + yy;
          // 이웃 없는 모서리는 둥글게 (2px 깎음)
          const cut = (cx: boolean, cy: boolean, ex: number, ey: number) =>
            !cx && !cy && ex + ey < 2;
          if (
            cut(left, up, xx, yy) ||
            cut(right, up, T - 1 - xx, yy) ||
            cut(left, down, xx, T - 1 - yy) ||
            cut(right, down, T - 1 - xx, T - 1 - yy)
          )
            continue;
          const n = valueNoise(px, py, 6, 21);
          const ch = chunkShade(px, py);
          const v = ch.lit * 0.8 + (n - 0.5) * 0.6;
          let c: RGB = v > 0.35 ? ROCK.top : v < -0.3 ? ROCK.dark : ROCK.mid;
          if (ch.edge) c = ROCK.crack;
          else if (v > 0.75) c = ROCK.light;
          // 아래 면: 아래가 바닥이면 아래 줄은 어두운 절벽 면 (세로 금). 위도 바위면(두꺼운 벽) 더 높게
          const faceTop = T - (up ? CLIFF_FACE_H : ROCK_FACE_H);
          if (!down && yy >= faceTop) {
            c = yy === T - 1 ? ROCK.ink : yy === faceTop ? ROCK.dark : ROCK.face;
            if (yy > faceTop && yy < T - 1 && rand01(px, 0, 22) < 0.18) c = ROCK.faceDark;
          } else {
            // 위가 비면 위 두 줄은 빛 받는 모서리
            if (!up && yy === 0) c = ROCK.ink;
            else if (!up && yy === 1) c = ROCK.light;
            else if (!up && yy === 2 && n > 0.4) c = ROCK.top;
          }
          if (!left && xx === 0) c = ROCK.ink;
          if (!right && xx === T - 1) c = ROCK.ink;
          // 둥글게 깎은 자리 옆 외곽선
          if (!left && !up && xx + yy === 2) c = ROCK.ink;
          if (!right && !up && T - 1 - xx + yy === 2) c = ROCK.ink;
          if (!left && !down && xx + (T - 1 - yy) === 2) c = ROCK.ink;
          if (!right && !down && T - 1 - xx + (T - 1 - yy) === 2) c = ROCK.ink;
          put(b, px, py, c);
        }
    }
  // 종유석: 바위 아래가 바닥이고 그 바위 위도 바위(두꺼운 벽)인 칸에, 정해진 자리마다 아래로 뾰족
  for (let ty = 0; ty < g.h; ty++)
    for (let tx = 0; tx < g.w; tx++) {
      if (!g.rock(tx, ty) || g.rock(tx, ty + 1) || !g.rock(tx, ty - 1)) continue;
      if (rand01(tx, ty, 24) > 0.45) continue;
      const x0 = tx * T + 3 + Math.floor(rand01(tx, ty, 25) * 9);
      const len = 3 + Math.floor(rand01(tx, ty, 26) * 4);
      const y0 = (ty + 1) * T;
      for (let i = 0; i < len; i++) {
        const half = i < len - 2 ? 1 : 0;
        for (let dx = -half; dx <= half; dx++) {
          if (rockPx(x0 + dx, y0 + i)) continue;
          put(b, x0 + dx, y0 + i, dx < 0 ? ROCK.mid : dx > 0 ? ROCK.face : ROCK.dark);
        }
        put(b, x0 - half - 1, y0 + i, ROCK.ink);
        put(b, x0 + half + 1, y0 + i, ROCK.ink);
      }
      put(b, x0, y0 + len, ROCK.ink);
    }
  return b;
}

/** 혼자 있는 바위 칸: 둥근 큰 돌 (왼쪽 위 빛, 아래쪽 어두운 면, 짧은 금 하나) */
function drawBoulder(b: Buf, x0: number, y0: number) {
  const T = CAVE_TILE;
  const cx = 7.5;
  const cy = 8.5;
  for (let yy = 1; yy < T; yy++)
    for (let xx = 0; xx < T; xx++) {
      const dx = (xx - cx) / 7.6;
      const dy = (yy - cy) / 7.2;
      const r = dx * dx + dy * dy;
      if (r > 1) continue;
      const px = x0 + xx;
      const py = y0 + yy;
      let c: RGB;
      if (r > 0.8) c = ROCK.ink;
      else if (dy > 0.45) c = dy > 0.7 ? ROCK.faceDark : ROCK.face;
      else {
        const v = -(dx + dy) * 0.9 + (valueNoise(px, py, 4, 27) - 0.5) * 0.5;
        c = v > 0.55 ? ROCK.light : v > 0.05 ? ROCK.top : v > -0.45 ? ROCK.mid : ROCK.dark;
      }
      put(b, px, py, c);
    }
  // 짧은 금 (돌마다 자리 다름)
  const sx = x0 + 6 + Math.floor(rand01(x0, y0, 28) * 4);
  for (let i = 0; i < 3; i++) put(b, sx + (i === 2 ? 1 : 0), y0 + 5 + i, ROCK.crack);
}

/** 빛나는 수정 다발 크기 (바위 아래 면에 붙음) */
export const CRYSTAL_W = 7;
export const CRYSTAL_H = 8;
/** 수정 색 세 가지: [밝은 면, 가운데, 어두운 면] */
const CRYSTAL_HUES: readonly (readonly [RGB, RGB, RGB])[] = [
  [rgb('#e2c8ff'), rgb('#b48ce6'), rgb('#7d5bb0')],
  [rgb('#c8fff2'), rgb('#7fe0d0'), rgb('#4a9e98')],
  [rgb('#ffd6ea'), rgb('#f098c4'), rgb('#b0608c')],
];

const blank = (w: number, h: number): Buf => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });

/** 수정 다발: 가운데 큰 기둥 + 양옆 작은 기둥 (twinkle이면 끝에 흰 반짝임) */
export function drawCrystal(hue: number, twinkle: boolean): Buf {
  const b = blank(CRYSTAL_W, CRYSTAL_H);
  const [lit, mid, dark] = CRYSTAL_HUES[hue % CRYSTAL_HUES.length]!;
  // [가운데 x, 꼭대기 y, 폭(1이면 한 줄)]
  const spires: [number, number, number][] = [
    [1, 4, 1],
    [3, 0, 2],
    [5, 3, 1],
  ];
  for (const [cx, top, wide] of spires)
    for (let y = top; y < CRYSTAL_H - 1; y++) {
      const tip = y === top;
      if (wide === 2 && !tip) {
        put(b, cx, y, lit);
        put(b, cx + 1, y, y > CRYSTAL_H - 3 ? dark : mid);
      } else put(b, cx, y, tip ? lit : y > CRYSTAL_H - 3 ? dark : mid);
    }
  // 받침 (바위에 박힌 자리)
  for (let x = 0; x < CRYSTAL_W; x++) put(b, x, CRYSTAL_H - 1, ROCK.ink);
  // 외곽선: 기둥 둘레 빈칸
  const marks: [number, number][] = [];
  for (let y = 0; y < CRYSTAL_H - 1; y++)
    for (let x = 0; x < CRYSTAL_W; x++) {
      if (b.data[(y * CRYSTAL_W + x) * 4 + 3]) continue;
      const near = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => {
        const nx = x + dx!;
        const ny = y + dy!;
        return (
          nx >= 0 &&
          ny >= 0 &&
          nx < CRYSTAL_W &&
          ny < CRYSTAL_H - 1 &&
          b.data[(ny * CRYSTAL_W + nx) * 4 + 3]! > 0
        );
      });
      if (near) marks.push([x, y]);
    }
  for (const [x, y] of marks) put(b, x, y, ROCK.ink);
  if (twinkle) {
    put(b, 3, 0, rgb('#ffffff'));
    put(b, 4, 1, rgb('#ffffff'));
  }
  return b;
}

/** 빛나는 버섯 (5×5): 하늘빛 갓 + 흰 점 + 줄기 */
export function drawMushroom(): Buf {
  const b = blank(5, 5);
  const cap = rgb('#8fe8f0');
  const capDark = rgb('#4fb0c0');
  const stem = rgb('#e8f4ee');
  for (let x = 1; x < 4; x++) put(b, x, 0, cap);
  for (let x = 0; x < 5; x++) put(b, x, 1, x === 0 || x === 4 ? capDark : cap);
  put(b, 2, 1, rgb('#ffffff'));
  put(b, 2, 2, stem);
  put(b, 2, 3, stem);
  put(b, 1, 4, ROCK.ink);
  put(b, 2, 4, ROCK.ink);
  put(b, 3, 4, ROCK.ink);
  return b;
}

/** 물방울 (5×3 칸): 0 떨어지는 방울, 1·2 바닥에 튐 */
export function drawDrip(frame: number): Buf {
  const b = blank(5, 3);
  const drop = rgb('#a8dce6');
  const glint = rgb('#e8fbff');
  if (frame === 0) {
    put(b, 2, 0, glint);
    put(b, 2, 1, drop);
  } else if (frame === 1) {
    put(b, 1, 1, drop);
    put(b, 3, 1, drop);
    put(b, 2, 2, glint);
  } else {
    put(b, 0, 2, drop);
    put(b, 4, 2, drop);
  }
  return b;
}
