// 처마 찻집 (docs/GAME_DATA.md 19장): 비·눈 오는 저녁(residentSchedule.ts eavesEvening) 잡화점 처마 밑에
// 빵집 보리가 차를 끓임 — 계절 차 한 잔 TEA_PRICE골드에 기력 +TEA_ENERGY, 게임 하루 한 번 (작은 골드 쓰임새).
// 처마 밑 빈 의자(EAVES_BENCH)에 함께 앉으면 모닥불처럼 쉬며 기력이 조금씩 참 (campfireSit.ts 하루 한도를 함께 씀)
import type { Collection } from './collection.ts';
import { SEASONS, type Season } from './gameClock.ts';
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

/** 계절마다 다른 차 (값·기력은 같음 — 맛만) */
export const SEASON_TEAS: Readonly<Record<Season, { name: string; taste: string }>> = {
  spring: { name: '진달래꽃차', taste: '꽃잎이 동동 떠요. 봄 향기가 나요' },
  summer: { name: '시원한 보리냉차', taste: '얼음이 달그락거려요. 더위가 가셔요' },
  autumn: { name: '대추차', taste: '달큰하고 뭉근해요. 속이 든든해요' },
  winter: { name: '유자차', taste: '새콤달콤 김이 올라요. 몸이 녹아요' },
};

/**
 * 찻집 단골 수첩 (docs/GAME_DATA.md 19장): 계절 차를 처음 마신 계절마다 도장 (도감 JSON Collection.teas — DB 바꿈 없음).
 * 봄·여름·가을·겨울 네 도장을 다 모으면 보리가 작은 찻상(TEA_STAMP_REWARD) 하나를 줌 (한 번, 팔 수 없음)
 */
export const TEA_STAMP_REWARD = 'tea_table';

/** 이 계절 도장을 처음 찍으면 true (c를 바꿈, 계절 차례로 둠) */
export function recordTeaStamp(c: Collection, season: Season): boolean {
  if (!SEASONS.includes(season) || c.teas?.includes(season)) return false;
  const had = new Set<Season>([...(c.teas ?? []), season]);
  c.teas = SEASONS.filter((s) => had.has(s));
  return true;
}

/** 찍은 도장 수 */
export const teaStampCount = (c: Pick<Collection, 'teas'>) => c.teas?.length ?? 0;

/** 네 도장을 다 모았고 아직 찻상을 안 받았는지 */
export const teaStampDue = (c: Collection) => !c.teaRewarded && teaStampCount(c) >= SEASONS.length;

/**
 * 처마 밑 빈 의자 (마을 11줄, 주민 자리 16·20·22와 찻집 21 사이 — 17은 마을 상점 문 앞이라 비움) — 플레이어가 앉는 곳,
 * 앉으면 길 쪽(아래)을 봄
 */
export const EAVES_BENCH: readonly { x: number; y: number }[] = [
  { x: 18, y: 11 },
  { x: 19, y: 11 },
];

/**
 * 앉을 빈 의자: 다른 사람이 앉지 않은 의자 중 지금 칸에서 가장 가까운 것 (없으면 null).
 * taken = 이미 앉은 사람들의 칸
 */
export function freeEavesBench(
  at: { x: number; y: number },
  taken: readonly { x: number; y: number }[],
): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (const b of EAVES_BENCH) {
    if (taken.some((t) => t.x === b.x && t.y === b.y)) continue;
    const d = Math.abs(b.x - at.x) + Math.abs(b.y - at.y);
    if (d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

/** 앉으러 갈 수 있는 칸: 찻집 가까이(2칸)이고 처마 줄(11줄)이나 그 앞 — 잡화점 벽 뒤(9줄)에서 벽을 건너 앉지 않게 */
export function canSitFrom(tile: { x: number; y: number }): boolean {
  return (nearTeaStall(tile) && tile.y >= TEA_STALL.tileY) || onEavesBench(tile);
}

/** 이 칸이 처마 밑 의자인지 */
export const onEavesBench = (tile: { x: number; y: number }): boolean =>
  EAVES_BENCH.some((b) => b.x === tile.x && b.y === tile.y);

/** 찻집 가까이인지 (서 있는 칸 기준, 다른 E 지점과 같은 INTERACT_RANGE) */
export function nearTeaStall(tile: { x: number; y: number }): boolean {
  return (
    Math.max(Math.abs(tile.x - TEA_STALL.tileX), Math.abs(tile.y - TEA_STALL.tileY)) <=
    INTERACT_RANGE
  );
}

export const EAVES_CLOSED = '찻집은 비나 눈이 오는 저녁(17~21시)에만 열려요.';

/** 차를 마실 수 없는 까닭 (없으면 null) — 서버가 판정, 화면은 같은 글로 미리 안내 */
export function teaProblem(o: {
  open: boolean;
  near: boolean;
  drankToday: boolean;
  gold: number;
  energy: number;
  energyMax: number;
}): string | null {
  if (!o.open) return EAVES_CLOSED;
  if (!o.near) return '찻집 가까이에서 마실 수 있어요.';
  if (o.drankToday) return '오늘은 벌써 한 잔 마셨어요. 내일 또 와요.';
  if (o.energy >= o.energyMax) return '기력이 가득해요. 지쳤을 때 마시러 와요.';
  if (o.gold < TEA_PRICE) return `골드가 모자라요. (${TEA_PRICE}G 필요)`;
  return null;
}

/** 처마 모임 자리·빈 의자·찻집 둘레 1칸 — 반짝이·땅 파기 자리·동물이 놓이지 않게 비워 둠 (spawns.ts spawnSpots) */
export function eavesKeepClear(x: number, y: number): boolean {
  const spots = [
    ...Object.values(EAVES_SEATS),
    ...EAVES_BENCH,
    { x: TEA_STALL.tileX, y: TEA_STALL.tileY },
  ];
  return spots.some((p) => Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1);
}
