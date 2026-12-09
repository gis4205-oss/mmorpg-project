// 눈싸움 (docs/GAME_DATA.md 눈사람 장): 눈덩이를 들고 Space → 바라보는 쪽으로 던짐.
// 처음 닿은 사람(차단 사이는 빼고)에게 맞으면 "퍽" — 피해·보상은 없는 놀이. 벽(막힌 칸)에 닿으면 거기서 부서짐.
// 판정은 서버가 서버 위치로 (클라이언트는 그림만)
import { TILE_SIZE } from './constants.ts';
import { tileBlocked, type CollisionGrid } from './world/collision.ts';

/** 날아가는 거리 (칸) */
export const SNOWBALL_RANGE = 6;
/** 던지고 다음에 던질 수 있을 때까지 */
export const SNOWBALL_COOLDOWN_MS = 600;
/** 날아가는 줄에서 옆으로 이만큼(px)까지 떨어진 사람도 맞음 (캐릭터 몸 폭쯤) */
export const SNOWBALL_HIT_SIDE = 9;
/** 던지는 사람 바로 앞(px)은 빼고 (겹쳐 선 사람이 자꾸 맞지 않게) */
export const SNOWBALL_MIN_REACH = 4;
/** 맞은 사람 얼굴에 눈이 묻어 있는 시간 */
export const SNOWBALL_FACE_MS = 2500;
/** 눈싸움 안 되는 맵 (집 안) */
export const SNOWBALL_INDOOR_MAPS: readonly string[] = ['house', 'shops'];

type Facing = 'up' | 'down' | 'left' | 'right';
const DIRS: Record<Facing, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

export interface SnowTarget {
  id: string;
  x: number;
  y: number;
}

export interface SnowFlight {
  /** 눈덩이가 멈춘 곳 (px) */
  toX: number;
  toY: number;
  /** 맞은 사람 id (없으면 땅·벽에 떨어짐) */
  hit?: string;
}

/**
 * 발밑(px)에서 facing 쪽으로 날아감. 반 칸씩 나아가며 막힌 칸이면 그 앞에서 멈추고,
 * 날아가는 줄 가까이(SNOWBALL_HIT_SIDE) 있는 사람 중 가장 먼저 닿는 사람이 맞음
 */
export function snowFlight(
  grid: CollisionGrid,
  from: { x: number; y: number },
  facing: string,
  targets: readonly SnowTarget[],
): SnowFlight {
  const d = DIRS[facing as Facing] ?? DIRS.down;
  const max = SNOWBALL_RANGE * TILE_SIZE;
  // 벽까지 갈 수 있는 거리 (1px씩 — 막힌 칸 경계 바로 앞, 최대 사거리를 넘지 않음)
  let reach = 0;
  while (reach < max) {
    const next = reach + 1;
    const tx = Math.floor((from.x + d[0] * next) / TILE_SIZE);
    const ty = Math.floor((from.y + d[1] * next) / TILE_SIZE);
    if (tileBlocked(grid, tx, ty)) break;
    reach = next;
  }
  let best: { id: string; along: number } | null = null;
  for (const t of targets) {
    const dx = t.x - from.x;
    const dy = t.y - from.y;
    const along = dx * d[0] + dy * d[1];
    const side = Math.abs(dx * d[1] - dy * d[0]);
    if (along < SNOWBALL_MIN_REACH || along > reach || side > SNOWBALL_HIT_SIDE) continue;
    if (!best || along < best.along) best = { id: t.id, along };
  }
  const dist = best ? best.along : reach;
  return {
    toX: Math.round(from.x + d[0] * dist),
    toY: Math.round(from.y + d[1] * dist),
    ...(best ? { hit: best.id } : {}),
  };
}
