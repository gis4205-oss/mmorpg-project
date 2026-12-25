// 통발 (docs/GAME_DATA.md 35장): 물가 통발 자리에 미끼를 넣어 두면 밤새 걸리고, 다음 날 06:00부터 직접 가서 건짐.
// - 자리는 맵마다 하나 (맵의 점 'trap'), 저마다 자기 통발만 보임
// - 무엇이 걸렸는지는 놓을 때 서버가 정해 도감 JSON(collection.traps)에 같이 저장 → 건질 때 다시 뽑히지 않음.
//   화면에는 건지기 전까지 알리지 않음 (TrapsMessage 에는 수와 날짜만)
import type { Season } from './gameClock.ts';
import { itemById } from './items.ts';
import { levelOf } from './skills.ts';

/** 통발 자리 = 그 자리가 있는 맵 */
export type TrapSpotId = 'beach' | 'marsh';

export interface TrapCatch {
  itemId: string;
  quantity: number;
  weight: number;
  /** 제철: 걸릴 무게가 TRAP_SEASON_BONUS 배 */
  seasons?: readonly Season[];
  /** 드문 것: 낚시 레벨마다 무게 +TRAP_RARE_PER_LEVEL */
  rare?: boolean;
}

export interface TrapSpot {
  id: TrapSpotId;
  name: string;
  catches: readonly TrapCatch[];
}

export const TRAP_SPOTS: readonly TrapSpot[] = [
  {
    id: 'beach',
    name: '조개해변',
    catches: [
      { itemId: 'shrimp', quantity: 2, weight: 40, seasons: ['autumn'] },
      { itemId: 'clam', quantity: 2, weight: 22 },
      { itemId: 'blue_crab', quantity: 1, weight: 30, seasons: ['spring', 'autumn'] },
      { itemId: 'octopus', quantity: 1, weight: 6, seasons: ['winter'], rare: true },
    ],
  },
  {
    id: 'marsh',
    name: '물안개 습지',
    catches: [
      { itemId: 'river_snail', quantity: 2, weight: 40, seasons: ['summer'] },
      { itemId: 'river_shrimp', quantity: 2, weight: 30, seasons: ['spring'] },
      { itemId: 'loach', quantity: 1, weight: 22 },
      { itemId: 'mitten_crab', quantity: 1, weight: 6, seasons: ['autumn'], rare: true },
    ],
  },
];

export const trapSpot = (id: string | undefined): TrapSpot | undefined =>
  TRAP_SPOTS.find((s) => s.id === id);

/** 통발 하나에 드는 미끼 */
export const TRAP_BAIT = 'bait';
export const TRAP_SEASON_BONUS = 2;
export const TRAP_RARE_PER_LEVEL = 0.5;
/** 건진 통발 하나에 받는 낚시 XP */
export const TRAP_XP = 5;

/** 한 자리에 놓을 수 있는 통발: 2개, 낚시 Lv5부터 3개, Lv8부터 4개 */
export function trapLimit(fishingXp: number): number {
  const level = levelOf(fishingXp);
  return level >= 8 ? 4 : level >= 5 ? 3 : 2;
}
const TRAP_LIMIT_MAX = 4;

/** 제철이라 잘 걸리는 것 */
export const trapInSeason = (spot: TrapSpot, season: Season) =>
  spot.catches.filter((c) => c.seasons?.includes(season)).map((c) => c.itemId);

/** 통발 하나에 무엇이 걸리는지 */
export function rollTrap(
  spot: TrapSpot,
  season: Season,
  fishingXp: number,
  rand: () => number = Math.random,
): TrapCatch {
  const level = levelOf(fishingXp);
  const weights = spot.catches.map(
    (c) =>
      (c.weight + (c.rare ? level * TRAP_RARE_PER_LEVEL : 0)) *
      (c.seasons?.includes(season) ? TRAP_SEASON_BONUS : 1),
  );
  let r = rand() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]!;
    if (r < 0) return spot.catches[i]!;
  }
  return spot.catches[0]!;
}

/** 놓아 둔 통발 (한 자리에 한 번에) */
export interface TrapSet {
  /** 통발 수 */
  n: number;
  /** 이 게임 날짜(06:00)부터 건질 수 있음 */
  readyDay: number;
  /** 걸린 것 (같은 것끼리 합침) */
  got: { itemId: string; quantity: number }[];
}
export type TrapRecord = Partial<Record<TrapSpotId, TrapSet>>;

/** 통발 n개를 놓음 */
export function setTraps(
  spot: TrapSpot,
  n: number,
  today: number,
  season: Season,
  fishingXp: number,
  rand: () => number = Math.random,
): TrapSet {
  const got = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const c = rollTrap(spot, season, fishingXp, rand);
    got.set(c.itemId, (got.get(c.itemId) ?? 0) + c.quantity);
  }
  return {
    n,
    readyDay: today + 1,
    got: [...got].map(([itemId, quantity]) => ({ itemId, quantity })),
  };
}

/** DB 값 → 통발 기록 (모르는 자리·물건, 이상한 수는 버리고, 걸린 것은 통발 수만큼까지만. 하나도 없으면 undefined) */
export function cleanTraps(raw: unknown): TrapRecord | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: TrapRecord = {};
  for (const spot of TRAP_SPOTS) {
    const s = (raw as Record<string, unknown>)[spot.id] as Partial<TrapSet> | undefined;
    if (!s || typeof s !== 'object' || !Array.isArray(s.got)) continue;
    const n = Math.min(Math.floor(Number(s.n)), TRAP_LIMIT_MAX);
    const readyDay = Math.floor(Number(s.readyDay));
    if (!(n > 0) || !Number.isFinite(readyDay)) continue;
    // 통발 하나에 한 가지씩 걸리므로, 걸린 것을 통발 수로 셈해 넘치는 것은 버림
    let left = n;
    const got = new Map<string, number>();
    for (const g of s.got as unknown[]) {
      const o = (g ?? {}) as { itemId?: unknown; quantity?: unknown };
      const c = spot.catches.find((x) => x.itemId === o.itemId);
      const q = Math.floor(Number(o.quantity));
      if (!c || !itemById(c.itemId) || !(q > 0) || left <= 0) continue;
      const take = Math.min(q, c.quantity * left);
      left -= Math.ceil(take / c.quantity);
      got.set(c.itemId, (got.get(c.itemId) ?? 0) + take);
    }
    if (got.size)
      out[spot.id] = {
        n,
        readyDay,
        got: [...got].map(([itemId, quantity]) => ({ itemId, quantity })),
      };
  }
  return Object.keys(out).length ? out : undefined;
}

/** 화면에 알리는 것: 수와 날짜만 (무엇이 걸렸는지는 건질 때) */
export type TrapView = Partial<Record<TrapSpotId, { n: number; readyDay: number }>>;
export function trapView(r: TrapRecord | undefined): TrapView {
  const out: TrapView = {};
  for (const { id } of TRAP_SPOTS) {
    const s = r?.[id];
    if (s) out[id] = { n: s.n, readyDay: s.readyDay };
  }
  return out;
}
