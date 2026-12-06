// 다락 그림 (집 3단계 — shared houseLevel.ts ATTIC_*): 작은 방 구석 계단, 다락 경사 벽·둥근 창, 다락 바닥 문.
// 맵 타일·충돌은 그대로, 화면만 덮음 (world/atticView.ts가 놓음). 집 안 나무색(houseArt.ts WOOD)과 같은 갈색 계열
import { PixelBuf } from './character.ts';
import { hash01 } from './houseArt.ts';

const T = 16;
const WOOD = {
  light: '#cba076',
  base: '#b0825a',
  dark: '#86603f',
  deep: '#6a4a30',
  line: '#4e3522',
};
const PLANK = { a: '#c49a6c', b: '#b88e62', c: '#ab8257' };
const DARK = { hole: '#1f1712', mid: '#2e2219', edge: '#3f2f22' };
const GLASS = { top: '#d8f0f6', base: '#a8dcea', dark: '#86c0d2' };

/** 계단 그림: 2칸 × 5줄 (작은 방 31~32열, 벽 1~2줄의 계단 입구 + 바닥 3~5줄의 디딤판) */
export const STAIRS_W = 2 * T;
export const STAIRS_H = 5 * T;

export function drawStairs(): PixelBuf {
  const w = STAIRS_W;
  const h = STAIRS_H;
  const p = new PixelBuf(w, h);
  // 벽 두 줄(0~31): 위층으로 이어지는 어두운 입구 + 나무 문틀
  for (let y = 0; y < 2 * T; y++)
    for (let x = 0; x < w; x++) {
      const k = y / (2 * T);
      p.set(x, y, k < 0.35 ? DARK.hole : k < 0.7 ? DARK.mid : DARK.edge);
    }
  // 입구 안으로 사라지는 윗 디딤판 둘 (점점 어둡게)
  for (const [y, c] of [
    [14, '#4a3727'],
    [22, '#5c4430'],
  ] as const) {
    p.rect(3, y, w - 6, 2, c);
    p.rect(3, y + 2, w - 6, 1, DARK.hole);
  }
  // 문틀: 양옆 기둥 + 위 인방
  p.rect(0, 0, 3, 2 * T, WOOD.dark);
  p.rect(w - 3, 0, 3, 2 * T, WOOD.dark);
  p.rect(0, 0, w, 3, WOOD.dark);
  for (let y = 0; y < 2 * T; y++) {
    p.set(0, y, WOOD.line);
    p.set(w - 1, y, WOOD.line);
    p.set(2, y, WOOD.light);
  }
  p.rect(0, 2, w, 1, WOOD.light);
  // 바닥 세 줄(32~79): 디딤판 6단 — 아래로 올수록 밝게(가까움). 디딤판 윗면 + 챌판 그림자
  const top = 2 * T;
  const steps = 6;
  const stepH = (h - top) / steps;
  for (let i = 0; i < steps; i++) {
    const y0 = top + Math.round(i * stepH);
    const y1 = top + Math.round((i + 1) * stepH);
    const f = 0.78 + (i / (steps - 1)) * 0.22;
    for (let y = y0; y < y1; y++)
      for (let x = 2; x < w - 2; x++) {
        const edge = y === y0;
        const riser = y >= y1 - 2;
        const grain = hash01(x >> 2, i, 7) < 0.25 && !edge && !riser;
        const c = edge ? WOOD.light : riser ? WOOD.dark : grain ? PLANK.c : PLANK.a;
        p.set(x, y, mix(c, f));
      }
  }
  // 옆판(양쪽 2px) + 왼쪽 손잡이 난간
  for (let y = top; y < h; y++) {
    p.set(0, y, WOOD.line);
    p.set(1, y, WOOD.deep);
    p.set(w - 2, y, WOOD.deep);
    p.set(w - 1, y, WOOD.line);
  }
  // 난간 기둥 (맨 아래 왼쪽) + 손잡이 (위로 비스듬히)
  p.rect(1, h - 12, 3, 12, WOOD.dark);
  p.rect(1, h - 12, 3, 2, WOOD.light);
  for (let y = top - 4; y < h - 12; y++) p.set(2, y, WOOD.light);
  return p;
}

/** 다락 벽 그림: 안쪽 16칸 × 벽 2줄 (경사 지붕 아래 판벽 + 서까래 + 가운데 둥근 창) */
export const ATTIC_WALL_COLS = 16;

export function drawAtticWall(): PixelBuf {
  const w = ATTIC_WALL_COLS * T;
  const h = 2 * T;
  const p = new PixelBuf(w, h);
  // 세로 널빤지 판벽
  for (let x = 0; x < w; x++) {
    const plank = Math.floor(x / 6);
    const base = [PLANK.a, PLANK.b, PLANK.c][plank % 3]!;
    for (let y = 0; y < h; y++) {
      const seam = x % 6 === 0;
      const knot = hash01(plank, y >> 3, 3) < 0.06 && x % 6 === 3;
      p.set(x, y, seam ? WOOD.dark : knot ? WOOD.deep : base);
    }
  }
  // 위 서까래 들보 + 아래 걸레받이
  p.rect(0, 0, w, 4, WOOD.deep);
  p.rect(0, 4, w, 1, WOOD.line);
  p.rect(0, h - 3, w, 3, WOOD.dark);
  p.rect(0, h - 3, w, 1, WOOD.light);
  // 양 끝 경사 지붕 밑면 (왼쪽 위 → 아래로 비스듬히 어두운 삼각형, 오른쪽은 거울)
  const slope = 22;
  for (let y = 0; y < h; y++) {
    const reach = Math.round(slope * (1 - y / h));
    for (let x = 0; x < reach; x++) {
      const c = x === reach - 1 ? WOOD.light : (x + y) % 5 === 0 ? WOOD.line : WOOD.deep;
      p.set(x, y, c);
      p.set(w - 1 - x, y, c);
    }
  }
  // 서까래 (일정한 사이마다 비스듬한 나무)
  for (const cx of [48, 96, w - 96, w - 48]) {
    for (let y = 5; y < h - 3; y++) {
      p.set(cx, y, WOOD.deep);
      p.set(cx + 1, y, WOOD.dark);
      p.set(cx + 2, y, WOOD.light);
    }
  }
  // 가운데 둥근 창 (반지름 10, 십자 창살)
  const cx = w / 2;
  const cy = 16;
  for (let y = 4; y < h - 2; y++)
    for (let x = cx - 12; x < cx + 12; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > 11.5) continue;
      if (d > 9.5) p.set(x, y, d > 10.5 ? WOOD.line : WOOD.dark);
      else if (Math.abs(x + 0.5 - cx) < 1 || Math.abs(y + 0.5 - cy) < 1) p.set(x, y, WOOD.dark);
      else p.set(x, y, y < cy - 4 ? GLASS.top : x > cx + 3 && y > cy ? GLASS.dark : GLASS.base);
    }
  // 유리 반짝임
  p.set(cx - 5, cy - 6, '#ffffff');
  p.set(cx - 6, cy - 5, '#ffffff');
  return p;
}

/** 다락 바닥 문: 2칸 × 1줄 (어두운 구멍 + 나무 테 + 아래로 내려가는 사다리 끝) */
export const HATCH_W = 2 * T;
export const HATCH_H = T;

export function drawHatch(): PixelBuf {
  const w = HATCH_W;
  const h = HATCH_H;
  const p = new PixelBuf(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) p.set(x, y, y < 4 ? DARK.edge : y < 9 ? DARK.mid : DARK.hole);
  // 나무 테
  p.rect(0, 0, w, 2, WOOD.dark);
  p.rect(0, 0, w, 1, WOOD.light);
  p.rect(0, 0, 2, h, WOOD.dark);
  p.rect(w - 2, 0, 2, h, WOOD.dark);
  p.rect(0, h - 1, w, 1, WOOD.line);
  // 사다리 기둥 둘 + 가로대 (아래로 갈수록 어둡게)
  for (let y = 2; y < h - 1; y++) {
    const f = 1 - (y / h) * 0.5;
    p.set(9, y, mix(WOOD.base, f));
    p.set(w - 10, y, mix(WOOD.base, f));
  }
  for (const y of [4, 8, 12]) {
    const f = 1 - (y / h) * 0.5;
    for (let x = 10; x < w - 10; x++) p.set(x, y, mix(WOOD.light, f));
  }
  return p;
}

/** 색을 f배로 (1보다 작으면 어둡게) */
function mix(hex: string, f: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `#${[16, 8, 0]
    .map((s) =>
      Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
