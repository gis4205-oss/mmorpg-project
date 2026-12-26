// 새 관찰 (docs/GAME_DATA.md 50장). 쌍안경을 들고 새에게서 3~7칸 떨어진 자리에 가만히 서서 잠깐 지켜보면 도감에 남음.
// 두 칸 안으로 다가가면 그 사람에게서만 날아감 (남에게는 그대로 — 곤충 채집처럼 사람마다 따로).
// 무엇이 어디에 나오는지·보았는지는 서버가 정함. 잡지 않으니 물건·골드는 없고, 처음 본 날만 도감 JSON(Collection.birds)에
import data from '../data/birds.json' with { type: 'json' };
import { bugSlot, seededRand } from './bugs.ts';
import type { MapId } from './constants.ts';
import type { GameTime, Season } from './gameClock.ts';
import type { FishGrade } from './items.ts';
import type { Weather } from './weather.ts';

export interface BirdDef {
  id: string;
  name: string;
  grade: FishGrade;
  maps: readonly MapId[];
  seasons: readonly Season[];
  /** 낮(06~20시)·밤(20~06시) */
  when: 'day' | 'night';
  /** only 비 오는 날만 · also 비가 와도. 없으면 비 오는 날에는 안 나옴 */
  rain?: 'only' | 'also';
  /** 물가에만 */
  near?: 'water';
  /** 도감의 관찰 수첩 글 */
  note: string;
}

export const BIRDS: readonly BirdDef[] = data.birds as BirdDef[];
const byId = new Map(BIRDS.map((b) => [b.id, b]));
export const birdById = (id: string | undefined) => (id ? byId.get(id) : undefined);

/** 새가 나오는 맵 */
export const BIRD_MAPS: ReadonlySet<MapId> = new Set(BIRDS.flatMap((b) => b.maps));

/** 한 맵에 한꺼번에 나타나는 수 */
export const BIRDS_PER_MAP = 3;
/** 이 안(칸)으로 들어가면 날아감 */
export const BIRD_SCARE = 2;
/** 쌍안경으로 보이는 거리 (칸) */
export const BIRD_SEE = 7;
/** 가만히 지켜보는 시간 */
export const BIRD_WATCH_MS = 2500;
/** 본 새마다 채집 XP (같은 새는 그 시간대에 한 번) */
export const BIRD_XP: Record<FishGrade, number> = { common: 5, fine: 10, rare: 20 };
const RARE_CHANCE = 0.08;
const FINE_CHANCE = 0.32;

/** 처음 본 새가 이만큼 되면 받는 꾸미기 (0G, 귀속) */
export const BIRD_GIFTS: readonly { count: number; item: string }[] = [
  { count: 8, item: 'bird_feeder' },
  { count: 16, item: 'wooden_duck' },
];
/** 섬에 모이대를 놓으면 섬에 한 마리 더 */
export const BIRD_FEEDER = 'bird_feeder';
export const BIRD_TITLE = '새들이 아는 사람';

/** 시간대는 곤충과 같음 (게임 두 시간) */
export const birdSlot = (t: Pick<GameTime, 'absoluteDay' | 'hour'>): number => bugSlot(t);

export interface BirdConditions {
  season: Season;
  hour: number;
  weather: Weather;
}

const isNight = (hour: number) => hour >= 20 || hour < 6;

export const birdsAvailable = (map: MapId, c: BirdConditions): BirdDef[] =>
  BIRDS.filter(
    (b) =>
      b.maps.includes(map) &&
      b.seasons.includes(c.season) &&
      (b.when === 'night') === isNight(c.hour) &&
      (c.weather === 'rain' ? b.rain !== undefined : b.rain !== 'only'),
  );

export interface BirdSpot {
  x: number;
  y: number;
  /** 물에서 두 칸 안 */
  water?: boolean;
}

export interface BirdSeen {
  i: number;
  id: string;
  x: number;
  y: number;
}

/** 이 시간대에 나와 있는 새들. place = 맵(섬이면 주인까지) */
export function birdsAt(
  place: string,
  map: MapId,
  slot: number,
  c: BirdConditions,
  spots: readonly BirdSpot[],
  count = BIRDS_PER_MAP,
): BirdSeen[] {
  const pool = birdsAvailable(map, c);
  const shore = spots.filter((s) => s.water);
  if (!pool.length || !spots.length) return [];
  const rand = seededRand(`bird:${place}:${slot}`);
  const out: BirdSeen[] = [];
  for (let i = 0; i < count; i++) {
    const r = rand();
    const order: FishGrade[] =
      r < RARE_CHANCE
        ? ['rare', 'fine', 'common']
        : r < RARE_CHANCE + FINE_CHANCE
          ? ['fine', 'common']
          : ['common', 'fine'];
    // 희귀한 새가 없는 때에는 그다음 등급. 흔한 새뿐이면 그것 (희귀한 새만 남는 때에는 아무것도 안 나옴)
    const from = order.map((g) => pool.filter((b) => b.grade === g)).find((l) => l.length);
    const pick = rand();
    if (!from) continue;
    const bird = from[Math.floor(pick * from.length)]!;
    const land = bird.near === 'water' && shore.length ? shore : spots;
    let at = land[Math.floor(rand() * land.length)]!;
    for (let k = 0; k < 8; k++) {
      if (out.every((o) => Math.max(Math.abs(o.x - at.x), Math.abs(o.y - at.y)) >= 6)) break;
      at = land[Math.floor(rand() * land.length)]!;
    }
    out.push({ i, id: bird.id, x: at.x, y: at.y });
  }
  return out;
}

/** 새까지의 칸 수 → 놀람·보임·멂 */
export function birdRange(d: number): 'scared' | 'ok' | 'far' {
  return d <= BIRD_SCARE ? 'scared' : d <= BIRD_SEE ? 'ok' : 'far';
}

// ── 도감 ──

/** 새 id → 처음 본 시각 (ms) */
export type BirdRecord = Record<string, number>;

export function cleanBirds(raw: unknown): BirdRecord | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: BirdRecord = {};
  for (const [id, at] of Object.entries(raw as Record<string, unknown>))
    if (byId.has(id) && typeof at === 'number' && Number.isFinite(at)) out[id] = at;
  return Object.keys(out).length ? out : undefined;
}

export const birdCount = (r: BirdRecord | undefined): number => Object.keys(r ?? {}).length;
export const allBirds = (r: BirdRecord | undefined): boolean => birdCount(r) >= BIRDS.length;

/** 아직 안 받은 꾸미기 (got = 받은 수) */
export const birdGiftDue = (r: BirdRecord | undefined, got: number): string | null => {
  const g = BIRD_GIFTS[got];
  return g && birdCount(r) >= g.count ? g.item : null;
};
