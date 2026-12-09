// 섬의 집 문패 (바깥 꾸밈 — shared houseStyle.ts nameplate_*): 문(9열) 오른쪽 벽(10열 6줄)에 붙인 작은 판.
// 글자는 그림에 쓰지 않고 짧은 획으로 "글씨가 있음"만 보이게 — 진짜 이름은 가까이 가면 위에 뜨는 이름판(world/houseExterior.ts).
// 집 2단계(작은 방)의 기본 나무 문패(houseGrowArt.ts drawGrowth2) 자리 — 문패를 달면 기본 문패는 그리지 않음
import { PixelBuf } from './character.ts';
import { EXTERIOR_H, EXTERIOR_TILE, EXTERIOR_W } from './houseGrowArt.ts';

/** 문패 왼쪽 위 (그림 안 px): 10열 6줄 칸 (문 위 등과 오른쪽 창문 사이 벽) */
export const PLATE_X = (10 - EXTERIOR_TILE.x) * 16 + 1;
export const PLATE_Y = (6 - EXTERIOR_TILE.y) * 16 + 3;
export const PLATE_W = 14;
export const PLATE_H = 10;

const SHADOW = '#00000038';

/** 글씨 획: 판 가운데에 짧은 가로 획 두 줄 (이름 두세 글자처럼) */
function strokes(p: PixelBuf, x0: number, y0: number, ink: string, w = 8) {
  for (let x = 0; x < w; x++) {
    if (x % 3 !== 2) p.set(x0 + x, y0, ink);
    if (x % 3 === 0 && x < w - 2) p.set(x0 + x, y0 + 1, ink);
  }
}

/** 통나무 문패: 둥근 나무 단면 + 나이테 + 껍질 테 */
function log(p: PixelBuf) {
  const C = {
    bark: '#5e4128',
    barkHi: '#8a6239',
    wood: '#e3bf8a',
    ring: '#c99c68',
    ink: '#5a3d26',
  };
  const cx = PLATE_X + 7;
  const cy = PLATE_Y + 5;
  for (let y = PLATE_Y; y < PLATE_Y + PLATE_H; y++)
    for (let x = PLATE_X; x < PLATE_X + PLATE_W; x++) {
      const dx = (x + 0.5 - cx) / 7;
      const dy = (y + 0.5 - cy) / 5;
      const d = Math.hypot(dx, dy);
      if (d > 1) continue;
      if (d > 0.82) p.set(x, y, y < cy ? C.barkHi : C.bark);
      else if (Math.abs(d - 0.55) < 0.08) p.set(x, y, C.ring);
      else p.set(x, y, C.wood);
    }
  strokes(p, PLATE_X + 3, PLATE_Y + 4, C.ink);
  for (let x = PLATE_X + 2; x < PLATE_X + PLATE_W - 2; x++) p.set(x, PLATE_Y + PLATE_H, SHADOW);
}

/** 도자기 문패: 흰 유약 판 + 파란 테 + 네 귀 파란 점 */
function tile(p: PixelBuf) {
  const C = { edge: '#2f4f8a', glaze: '#f7f4ec', shade: '#dcd8cc', dot: '#4a74b8', ink: '#2f4f8a' };
  const x0 = PLATE_X;
  const y0 = PLATE_Y + 1;
  const w = PLATE_W;
  const h = PLATE_H - 1;
  p.rect(x0, y0, w, h, C.edge);
  p.rect(x0 + 1, y0 + 1, w - 2, h - 2, C.glaze);
  p.rect(x0 + 1, y0 + h - 2, w - 2, 1, C.shade);
  for (const [x, y] of [
    [x0 + 2, y0 + 2],
    [x0 + w - 3, y0 + 2],
    [x0 + 2, y0 + h - 3],
    [x0 + w - 3, y0 + h - 3],
  ] as const)
    p.set(x, y, C.dot);
  p.set(x0 + 2, y0 + 1, '#ffffff');
  p.set(x0 + 3, y0 + 1, '#ffffff');
  strokes(p, x0 + 4, y0 + 3, C.ink, 6);
  p.rect(x0 + 1, y0 + h, w - 1, 1, SHADOW);
}

/** 놋쇠 문패: 금빛 판 + 짙은 테 + 위 반짝임 + 양쪽 못 */
function brass(p: PixelBuf) {
  const C = { edge: '#7a5a1e', base: '#d8a93c', light: '#f4d77a', dark: '#a87a26', ink: '#6a4a14' };
  const x0 = PLATE_X;
  const y0 = PLATE_Y + 1;
  const w = PLATE_W;
  const h = PLATE_H - 2;
  p.rect(x0 + 1, y0, w - 2, h, C.edge);
  p.rect(x0, y0 + 1, w, h - 2, C.edge);
  p.rect(x0 + 1, y0 + 1, w - 2, h - 2, C.base);
  p.rect(x0 + 2, y0 + 1, w - 4, 1, C.light);
  p.rect(x0 + 1, y0 + h - 2, w - 2, 1, C.dark);
  p.set(x0 + 1, y0 + 3, C.ink);
  p.set(x0 + w - 2, y0 + 3, C.ink);
  strokes(p, x0 + 3, y0 + 3, C.ink);
  p.rect(x0 + 1, y0 + h, w - 1, 1, SHADOW);
}

/** 도토리 문패: 도토리 모양 판 — 빗살 무늬 모자 + 꼭지, 몸통에 글씨 */
function acorn(p: PixelBuf) {
  const C = {
    cap: '#7a5232',
    capHi: '#a3744a',
    capDeep: '#4f3420',
    nut: '#d99a52',
    nutHi: '#f0c07c',
    nutDark: '#a8692e',
    ink: '#5a3418',
  };
  const cx = PLATE_X + 7;
  // 꼭지
  p.rect(cx - 1, PLATE_Y - 1, 2, 2, C.capDeep);
  // 모자 (위 4줄)
  for (let k = 0; k < 4; k++) {
    const half = 4 + Math.min(k, 2);
    for (let x = cx - half; x < cx + half; x++) {
      const hatch = (x + k) % 2 === 0;
      p.set(x, PLATE_Y + 1 + k, k === 3 ? C.capDeep : hatch ? C.capHi : C.cap);
    }
  }
  // 몸통 (아래로 좁아지는 둥근 판)
  for (let k = 0; k < 6; k++) {
    const half = [6, 6, 5, 5, 4, 2][k]!;
    for (let x = cx - half; x < cx + half; x++) {
      const edge = x === cx - half || x === cx + half - 1;
      p.set(x, PLATE_Y + 5 + k, edge ? C.nutDark : x < cx - 2 && k < 3 ? C.nutHi : C.nut);
    }
  }
  strokes(p, cx - 4, PLATE_Y + 7, C.ink, 8);
  for (let x = cx - 2; x < cx + 2; x++) p.set(x, PLATE_Y + 11, SHADOW);
}

const DRAW: Record<string, (p: PixelBuf) => void> = {
  nameplate_log: log,
  nameplate_tile: tile,
  nameplate_brass: brass,
  nameplate_acorn: acorn,
};

/** 문패 그림 (없는 id·문패 없음이면 null) — 집 덧그림과 같은 자리·크기 한 장 */
export function drawNameplate(id: string): PixelBuf | null {
  const draw = DRAW[id];
  if (!draw) return null;
  const p = new PixelBuf(EXTERIOR_W, EXTERIOR_H);
  draw(p);
  return p;
}
