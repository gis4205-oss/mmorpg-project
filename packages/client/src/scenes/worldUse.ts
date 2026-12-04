// WorldScene 나눔: 사용 키 판단 도우미 (Phaser 없이 시험할 수 있게 따로)
import { isBirthday, residentById, type ItemDef } from '@mmo/shared';
import { worldInputBlocked } from '../ui/panelStack.ts';

/**
 * 주민 옆에서 사용 키: 보통은 말 걸기. 음식을 들었으면 먹기 (말은 말 걸기 키로) —
 * 단 오늘 생일인 그 주민이 좋아하는 음식이면 말 걸기 (생일 선물이 되게)
 */
export function useOnResident(
  held: Pick<ItemDef, 'id' | 'kind'> | undefined,
  residentId: string,
  absoluteDay: number,
): 'talk' | 'eat' {
  if (held?.kind !== 'food') return 'talk';
  const def = residentById(residentId);
  if (def && isBirthday(def, absoluteDay) && def.likes.includes(held.id)) return 'talk';
  return 'eat';
}

/**
 * 다시 구하기 어려운(귀속) 음식을 지금 먹으면 아까운지: 찰 기력이 음식 기력의 반도 안 되면
 * { gain: 실제로 찰 기력, food: 음식 기력 }, 아니면 null
 */
export function eatWaste(o: {
  bound: boolean;
  energy: number;
  energyMax: number;
  food: number;
}): { gain: number; food: number } | null {
  // 가득 차 있으면 서버가 먹지 않게 막음 ("배불러요", 든든한 아침이면 최대치 위로 참) → 물을 것 없음
  if (!o.bound || o.food <= 0 || o.energy >= o.energyMax) return null;
  const gain = Math.max(0, Math.min(o.energyMax, o.energy + o.food) - o.energy);
  return gain * 2 < o.food ? { gain, food: o.food } : null;
}

/** 주민과 지점 중 무엇에 말을 걸지 (칸 좌표): 바라보는 칸 → 가까운 쪽 → 같으면 주민 */
export function talkPick(
  me: { x: number; y: number },
  front: { x: number; y: number },
  resident: { x: number; y: number },
  spot: { x: number; y: number },
): 'resident' | 'spot' {
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const resFront = dist(resident, front) === 0;
  const spotFront = dist(spot, front) === 0;
  if (resFront !== spotFront) return resFront ? 'resident' : 'spot';
  return dist(resident, me) <= dist(spot, me) ? 'resident' : 'spot';
}

export interface HeldSlot {
  slot: number;
  itemId: string | null;
}

/**
 * 쿨다운 끝에 예약해 둔 사용을 실행해도 되는지: 같은 칸에 같은 물건을 들고 있고,
 * 맵을 떠나거나 낚시 중이 아니고, 창이 열려 있거나 글을 쓰는 중이 아닐 때
 */
export function bufferedActOk(queued: HeldSlot, now: HeldSlot, busy: boolean): boolean {
  if (busy || worldInputBlocked()) return false;
  return queued.slot === now.slot && queued.itemId === now.itemId;
}
