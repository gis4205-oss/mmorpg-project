// 모닥불에 함께 앉기: 불 바로 옆에 서서 앉으면 불 쪽을 보고 앉음 (움직이면 일어남).
// 불이 붙어 있으면(crafting.ts campfireBurning) 앉아 있는 동안 기력이 조금씩 참 — 하루 한도
import type { Facing } from './movement.ts';
import { TILE_SIZE } from './constants.ts';

/** 발 자리에서 불 칸 가운데까지 이 거리(px) 안이면 앉을 수 있음 (바로 옆 칸·대각선 칸) */
export const FIRE_SIT_RANGE = TILE_SIZE * 1.6;
/** 앉아서 이만큼 지날 때마다 기력 +FIRE_WARM_ENERGY (불이 붙어 있을 때) */
export const FIRE_WARM_EVERY_MS = 25_000;
export const FIRE_WARM_ENERGY = 5;
/** 게임 하루에 모닥불로 차오르는 기력 한도 (든든한 음식 하나쯤) */
export const FIRE_WARM_DAILY = 20;

/** 발 자리(px)가 불 칸(타일 좌표) 바로 옆인지 */
export function nearFireToSit(
  feet: { x: number; y: number },
  fire: { tileX: number; tileY: number },
): boolean {
  const cx = (fire.tileX + 0.5) * TILE_SIZE;
  const cy = (fire.tileY + 0.5) * TILE_SIZE;
  return Math.hypot(feet.x - cx, feet.y - cy) <= FIRE_SIT_RANGE;
}

/** 앉으면 불 쪽을 봄 (가로로 더 멀면 옆, 아니면 위·아래) */
export function faceFire(
  feet: { x: number; y: number },
  fire: { tileX: number; tileY: number },
): Facing {
  const dx = (fire.tileX + 0.5) * TILE_SIZE - feet.x;
  const dy = (fire.tileY + 0.5) * TILE_SIZE - feet.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

/** 이번에 줄 기력: 오늘 받은 것(got)과 한도, 최대치까지 남은 것 중 작은 값 (0이면 안 줌) */
export function fireWarmth(got: number, energy: number, energyMax: number): number {
  return Math.max(0, Math.min(FIRE_WARM_ENERGY, FIRE_WARM_DAILY - got, energyMax - energy));
}
