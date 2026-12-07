// 가까이 가면 커지는 소리 (audio/engine.ts setNear): 모닥불 타닥타닥, 바닷물이 닿는 물가의 파도 부서지는 소리.
// 맵마다 바다 칸까지의 거리를 한 번 계산해 두고, 내 위치로 0~1 크기를 정함 (소리만, 판정·서버 바뀜 없음)
import { iceMask, mapLayer, TILE, type TiledMap } from '@mmo/shared';

/** 모닥불 소리가 들리는 거리 (칸) */
export const FIRE_HEAR_TILES = 7;
/** 파도 부서지는 소리가 들리는 거리 (칸) */
export const SURF_HEAR_TILES = 6;
/** 거리 계산을 멈추는 칸 수 (이보다 멀면 안 들림) */
const FAR = 255;

/** 거리 → 크기 0~1: 가까울수록 크고, 끝에서는 부드럽게 0 */
export function nearLevel(dist: number, radius: number): number {
  if (!(dist >= 0) || dist >= radius) return 0;
  const t = 1 - dist / radius;
  return t * t;
}

/**
 * 칸마다 가장 가까운 바다 칸까지의 거리 (네 방향 걸음 수, 255에서 멈춤).
 * 바다 = 물이고 장식이 없고(다리 등은 뺌) 눈 오는 날에도 얼지 않는 칸 (shared ice.ts — 지도 가장자리에 닿은 물)
 */
export function seaDistance(map: TiledMap): Uint8Array {
  const { width: w, height: h } = map;
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  const ice = iceMask(map);
  const dist = new Uint8Array(w * h).fill(FAR);
  const queue: number[] = [];
  for (let i = 0; i < w * h; i++)
    if (ground[i] === TILE.WATER && (decor[i] ?? 0) === 0 && ice[i] !== 1) {
      dist[i] = 0;
      queue.push(i);
    }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]!;
    const d = dist[i]! + 1;
    if (d >= FAR) continue;
    const x = i % w;
    const y = (i - x) / w;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (dist[j]! <= d) continue;
      dist[j] = d;
      queue.push(j);
    }
  }
  return dist;
}

/** 한 맵의 가까운 소리 크기 계산 (장면마다 하나) */
export class NearSounds {
  private sea: Uint8Array;
  private w: number;
  private h: number;

  constructor(map: TiledMap) {
    this.sea = seaDistance(map);
    this.w = map.width;
    this.h = map.height;
  }

  /**
   * 내 발 위치(월드 px)와 불 붙은 모닥불(없으면 null)로 두 소리 크기.
   * 바다는 칸 거리, 모닥불은 px 거리를 칸으로 (16px)
   */
  levels(
    x: number,
    y: number,
    tile: number,
    fire: { x: number; y: number } | null,
  ): { fire: number; surf: number } {
    const tx = Math.floor(x / tile);
    const ty = Math.floor(y / tile);
    const inside = tx >= 0 && ty >= 0 && tx < this.w && ty < this.h;
    const seaDist = inside ? this.sea[ty * this.w + tx]! : FAR;
    const fireDist = fire ? Math.hypot(x - fire.x, y - fire.y) / tile : Infinity;
    return {
      fire: nearLevel(fireDist, FIRE_HEAR_TILES),
      surf: nearLevel(seaDist, SURF_HEAR_TILES),
    };
  }
}
