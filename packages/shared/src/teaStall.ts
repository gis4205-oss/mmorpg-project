// 처마 찻집 (docs/GAME_DATA.md 19장): 비·눈 오는 저녁(residentSchedule.ts eavesEvening) 잡화점 처마 밑에
// 빵집 보리가 차를 끓임 — 따뜻한 차 한 잔 TEA_PRICE골드에 기력 +TEA_ENERGY, 게임 하루 한 번 (작은 골드 쓰임새)
import { INTERACT_RANGE } from './items.ts';
import type { Facing4, ResidentSpot } from './residentSchedule.ts';

/** 찻집 칸 (마을, 처마 모임 자리 사이 — 그림만, 막히지 않음) */
export const TEA_STALL = { tileX: 21, tileY: 11 } as const;

/**
 * 비 오는 저녁 처마 모임 (docs/GAME_DATA.md 19장): 비·눈 오는 날 저녁(17~21시)엔 약초꾼 솔잎·식당 주인 모락이
 * 잡화점 처마 밑(11줄)에 접이 의자를 펴고 앉고, 빵집 보리는 찻집(TEA_STALL 21,11) 옆에서 차를 끓임
 */
export const EAVES_SEATS: Readonly<Record<string, ResidentSpot & { face: Facing4 }>> = {
  solip: { x: 16, y: 11, face: 'down' },
  morak: { x: 20, y: 11, face: 'down' },
  bori: { x: 22, y: 11, face: 'left' },
};

export const TEA_PRICE = 30;
export const TEA_ENERGY = 15;

/** 찻집 가까이인지 (서 있는 칸 기준, 다른 E 지점과 같은 INTERACT_RANGE) */
export function nearTeaStall(tile: { x: number; y: number }): boolean {
  return (
    Math.max(Math.abs(tile.x - TEA_STALL.tileX), Math.abs(tile.y - TEA_STALL.tileY)) <=
    INTERACT_RANGE
  );
}

/** 차를 마실 수 없는 까닭 (없으면 null) — 서버가 판정, 화면은 같은 글로 미리 안내 */
export function teaProblem(o: {
  open: boolean;
  near: boolean;
  drankToday: boolean;
  gold: number;
  energy: number;
  energyMax: number;
}): string | null {
  if (!o.open) return '찻집은 비나 눈이 오는 저녁(17~21시)에만 열려요.';
  if (!o.near) return '찻집 가까이에서 마실 수 있어요.';
  if (o.drankToday) return '오늘은 벌써 한 잔 마셨어요. 내일 또 와요.';
  if (o.energy >= o.energyMax) return '기력이 가득해요. 지쳤을 때 마시러 와요.';
  if (o.gold < TEA_PRICE) return `골드가 모자라요. (${TEA_PRICE}G 필요)`;
  return null;
}

/** 처마 모임 자리·찻집 둘레 1칸 — 반짝이·땅 파기 자리·동물이 놓이지 않게 비워 둠 (spawns.ts spawnSpots) */
export function eavesKeepClear(x: number, y: number): boolean {
  const spots = [...Object.values(EAVES_SEATS), { x: TEA_STALL.tileX, y: TEA_STALL.tileY }];
  return spots.some((p) => Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1);
}
