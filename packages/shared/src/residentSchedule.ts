// 주민 하루 일과 (docs/GAME_DATA.md 19장): 시간대마다 정해진 자리로 걸어가서 그 근처를 돌아다님.
// 비·눈이 오는 낮에는 처마 밑으로 (어부 물결은 비 오는 날이 낚시하기 좋다며 연못에 그대로).
// 자리는 마을(town) 타일 좌표 (map이 있으면 그 맵 — 등대지기는 저녁·밤에 등대언덕 등대로). 실제로는 등장 칸(spawnSpots) 중 가장 가까운 칸으로 맞추고,
// 걸어가는 길은 플레이어가 걸을 수 있는 칸(walkableTiles) 위로
import type { MapId } from './constants.ts';
import { TREE_SEATS, treeGathers, type TreeNight } from './leafLantern.ts';
import { PICNIC_SEATS, picnicGathers } from './picnic.ts';
import type { Weather } from './weather.ts';
import { TILE_GID, groundAt, mapInfo, tileBlocked } from './world/collision.ts';
import { spawnSpots } from './spawns.ts';
import { EAVES_SEATS } from './teaStall.ts';
import { rainWalkStop } from './rainWalk.ts';
import { morningWalkStop } from './morningWalk.ts';
import { snowSweepSpot } from './snowSweep.ts';

export type ResidentPeriod = 'morning' | 'day' | 'evening' | 'night';

/** 06–11 아침, 11–17 낮, 17–21 저녁, 21–06 밤 */
export function residentPeriod(hour: number): ResidentPeriod {
  if (hour >= 6 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'day';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export interface TilePos {
  x: number;
  y: number;
}

/** 일과 자리: map이 없으면 마을 */
export interface ResidentSpot extends TilePos {
  map?: MapId;
}

type Schedule = Record<ResidentPeriod, ResidentSpot> & { wet: ResidentSpot };

/** 주민마다 시간대별 자리 (wet = 비·눈 오는 아침·낮·저녁) */
export const RESIDENT_SCHEDULES: Record<string, Schedule> = {
  // 약초꾼: 아침엔 서쪽 숲 가장자리, 낮엔 작업대, 저녁엔 우체통 앞, 밤엔 남서쪽 집
  solip: {
    morning: { x: 6, y: 21 },
    day: { x: 34, y: 17 },
    evening: { x: 25, y: 17 },
    night: { x: 9, y: 26 },
    wet: { x: 18, y: 13 },
  },
  // 어부: 아침·낮엔 연못가, 저녁엔 장터, 밤엔 연못 남쪽 집. 비 오는 날은 연못에 그대로
  mulgyeol: {
    morning: { x: 44, y: 26 },
    day: { x: 54, y: 30 },
    evening: { x: 41, y: 24 },
    night: { x: 54, y: 35 },
    wet: { x: 47, y: 26 },
  },
  // 빵집: 아침엔 잡화점 앞(밀가루 사러), 낮엔 장터, 저녁엔 게시판, 밤엔 잡화점 옆 집
  bori: {
    morning: { x: 19, y: 13 },
    day: { x: 43, y: 21 },
    evening: { x: 27, y: 14 },
    night: { x: 21, y: 12 },
    wet: { x: 19, y: 12 },
  },
  // 식당 주인: 아침엔 장터(재료 고르기), 낮엔 작업대 옆, 저녁엔 광장, 밤엔 게시판 뒤 집
  morak: {
    morning: { x: 40, y: 22 },
    day: { x: 33, y: 17 },
    evening: { x: 28, y: 19 },
    night: { x: 30, y: 13 },
    wet: { x: 24, y: 14 },
  },
  // 등대지기: 아침엔 바다로 가는 남쪽 길(물때 보기), 낮엔 마을 가운데 길(재료 구하기),
  // 저녁·밤엔 등대언덕 등대 문 앞 (불 켜고 지키기 — 비가 와도 등대로)
  neoul: {
    morning: { x: 30, y: 36 },
    day: { x: 31, y: 30 },
    evening: { x: 20, y: 7, map: 'hill' },
    night: { x: 20, y: 7, map: 'hill' },
    wet: { x: 23, y: 13 },
  },
};

/**
 * 모닥불 저녁 모임 (docs/GAME_DATA.md 19장): 맑거나 바람 부는 날 저녁(17~21시)엔 어부 물결·빵집 보리가
 * 바닷가 모닥불(맵 점 campfire 33,8) 양옆에 접이 의자를 펴고 앉아 불을 봄. 비·눈 오는 날은 평소 일과대로
 */
export const CAMPFIRE_SEATS: Readonly<Record<string, ResidentSpot & { face: Facing4 }>> = {
  mulgyeol: { x: 32, y: 8, map: 'beach', face: 'right' },
  bori: { x: 34, y: 8, map: 'beach', face: 'left' },
};

/** 지금이 모닥불 저녁 모임 시간인지 (저녁이고 맑음·바람) */
export function campfireEvening(hour: number, weather: Weather): boolean {
  return residentPeriod(hour) === 'evening' && (weather === 'sunny' || weather === 'wind');
}

/** 이 주민이 지금 모닥불에 앉아 있을 시간이면 그 자리 */
export function campfireSeat(
  residentId: string,
  hour: number,
  weather: Weather,
): (ResidentSpot & { face: Facing4 }) | undefined {
  return campfireEvening(hour, weather) ? CAMPFIRE_SEATS[residentId] : undefined;
}

/** 지금이 처마 모임 시간인지 (저녁이고 비·눈) */
export function eavesEvening(hour: number, weather: Weather): boolean {
  return residentPeriod(hour) === 'evening' && (weather === 'rain' || weather === 'snow');
}

/**
 * 이 주민이 지금 모임(맑은 저녁 모닥불·비 오는 저녁 처마·맑은 밤 등불나무 밤마실·계절 소풍)에 있을 시간이면 그 자리.
 * night = 광장 나무의 켜진 등불 수·잎등 밤·소풍 날 (leafLantern.ts·picnic.ts — 서버 상태, 없으면 밤마실·소풍 없음)
 */
export function gatheringSeat(
  residentId: string,
  hour: number,
  weather: Weather,
  night?: TreeNight,
): (ResidentSpot & { face: Facing4 }) | undefined {
  return (
    campfireSeat(residentId, hour, weather) ??
    (eavesEvening(hour, weather) ? EAVES_SEATS[residentId] : undefined) ??
    (treeGathers(residentId, hour, weather, night) ? TREE_SEATS[residentId] : undefined) ??
    (picnicGathers(residentId, hour, weather, night) ? PICNIC_SEATS[residentId] : undefined)
  );
}

/** 지금 가야 할 자리 (일과가 없는 주민은 undefined → 처음 자리 근처를 돌아다님).
 *  비·눈 오는 아침·낮·저녁엔 처마 밑, 단 마을 밖(등대 등)에 있을 시간이면 그대로 */
export function residentAnchor(
  residentId: string,
  hour: number,
  weather: Weather,
  night?: TreeNight,
): ResidentSpot | undefined {
  const s = RESIDENT_SCHEDULES[residentId];
  if (!s) return undefined;
  const seat = gatheringSeat(residentId, hour, weather, night);
  if (seat) return { x: seat.x, y: seat.y, ...(seat.map ? { map: seat.map } : {}) };
  // 맑은 아침 인사 산책 (morningWalk.ts): 그날의 주민 하나가 마을 길을 한 바퀴
  const morning = morningWalkStop(residentId, hour, weather, night?.day);
  if (morning) return morning;
  // 비 오는 낮 우산 산책 (rainWalk.ts): 처마 밑 대신 마을 길의 웅덩이 옆으로
  const walk = rainWalkStop(residentId, hour, weather);
  if (walk) return { ...walk.stand };
  // 눈 오는 아침 광장 눈 쓸기 (snowSweep.ts): 처마 밑 대신 광장
  const sweep = snowSweepSpot(residentId, hour, weather);
  if (sweep) return sweep;
  const period = residentPeriod(hour);
  const spot = s[period];
  if (period !== 'night' && !spot.map && (weather === 'rain' || weather === 'snow')) return s.wet;
  return spot;
}

/**
 * 주민이 일과 자리에서 하는 일 (그림: 손에 든 것·앉기 — 판정 없음).
 * basket 바구니 · rod 낚싯대 · book 책 · can 물뿌리개(가끔 물 줌) · lantern 등불 · sit 접이 의자에 앉기 ·
 * broom 빗자루 (눈 오는 아침 광장 눈 쓸기)
 */
export const RESIDENT_ACTIVITIES = [
  'basket',
  'rod',
  'book',
  'can',
  'lantern',
  'sit',
  'broom',
] as const;
export type ResidentActivity = (typeof RESIDENT_ACTIVITIES)[number];

/** 주민마다 시간대별 하는 일 (없으면 빈손). wet = 비·눈 오는 아침·낮·저녁 (처마 밑) */
const ACTIVITIES: Record<string, Partial<Record<ResidentPeriod | 'wet', ResidentActivity>>> = {
  // 약초꾼: 아침엔 숲 가장자리에서 바구니 들고 채집, 낮엔 작업대에서 약초 책
  solip: { morning: 'basket', day: 'book' },
  // 어부: 아침·낮엔 연못가에서 낚시 (비 와도 그대로)
  mulgyeol: { morning: 'rod', day: 'rod', wet: 'rod' },
  // 빵집: 아침엔 잡화점 앞 화분에 물, 낮엔 장터에 빵 바구니
  bori: { morning: 'can', day: 'basket' },
  // 식당 주인: 아침엔 장터에서 장바구니, 저녁엔 광장에서 접이 의자에 앉아 쉬기
  morak: { morning: 'basket', evening: 'sit' },
  // 등대지기: 아침엔 물때 책, 저녁·밤엔 등대에서 등불
  neoul: { morning: 'book', evening: 'lantern', night: 'lantern' },
};

/** 지금 이 주민이 하는 일 (일과 자리 residentAnchor와 같은 비·눈 규칙) */
export function residentActivity(
  residentId: string,
  hour: number,
  weather: Weather,
  night?: TreeNight,
): ResidentActivity | null {
  const a = ACTIVITIES[residentId];
  const s = RESIDENT_SCHEDULES[residentId];
  if (!a || !s) return null;
  // 밤마실: 다섯 모두 접이 의자에 앉아 나무를 봄 (자리를 지키고 나무 쪽을 봄 — residentStays)
  if (treeGathers(residentId, hour, weather, night)) return 'sit';
  // 모닥불·처마 모임·계절 소풍: 앉기 (찻집 보리도 의자에 앉아 차를 끓임)
  if (gatheringSeat(residentId, hour, weather, night)) return 'sit';
  // 우산 산책: 빈손 (우산은 비 오는 날 모두 — client weatherWear.ts)
  if (rainWalkStop(residentId, hour, weather)) return null;
  // 아침 인사 산책: 아침 소품을 든 채 걷기 (낚시·앉기처럼 제자리에서 하는 일은 빈손)
  if (morningWalkStop(residentId, hour, weather, night?.day))
    return a.morning && !residentStays(a.morning) ? a.morning : null;
  if (snowSweepSpot(residentId, hour, weather)) return 'broom';
  const period = residentPeriod(hour);
  const wet = period !== 'night' && !s[period].map && (weather === 'rain' || weather === 'snow');
  return (wet ? a.wet : a[period]) ?? null;
}

/** 이 일을 할 때는 일과 자리에 가만히 (돌아다니지 않음): 낚시·앉기 */
export const residentStays = (a: ResidentActivity | null): boolean => a === 'rod' || a === 'sit';

export type Facing4 = 'up' | 'down' | 'left' | 'right';

/** 가만히 하는 일(낚시·앉기)을 하는 칸과 보는 쪽 */
export interface RestSpot extends TilePos {
  face: Facing4;
}

const restCache = new Map<string, RestSpot | null>();

/**
 * 지금 일과 자리의 칸(서버 residentTarget과 같음: 등장 칸 중 가장 가까운 칸)과 보는 쪽 —
 * 물이 3칸 안에 있으면 그쪽(낚시), 아니면 아래. 이 맵에 있을 시간이 아니면 null
 */
export function residentRestSpot(
  residentId: string,
  hour: number,
  weather: Weather,
  mapId: MapId,
  night?: TreeNight,
): RestSpot | null {
  const anchor = residentAnchor(residentId, hour, weather, night);
  if (!anchor || (anchor.map ?? 'town') !== mapId) return null;
  // 모임 자리: 그 칸에서 정한 쪽을 봄 (모닥불은 불 쪽, 처마는 앞·찻집 쪽, 밤마실은 나무 쪽)
  const seat = gatheringSeat(residentId, hour, weather, night);
  if (seat) return { x: seat.x, y: seat.y, face: seat.face };
  const k = `${mapId}:${anchor.x},${anchor.y}`;
  const had = restCache.get(k);
  if (had !== undefined) return had;
  const spot = nearestSpot(spawnSpots(mapId), anchor);
  let out: RestSpot | null = null;
  if (spot) {
    // 3칸 안에서 가장 가까운 물 칸 쪽 (가로·세로 중 더 먼 축, 같으면 세로)
    let face: Facing4 = 'down';
    let best = Infinity;
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const d = dx * dx + dy * dy;
        if (d === 0 || d >= best) continue;
        if (groundAt(mapId, spot.x + dx, spot.y + dy) !== TILE_GID.WATER) continue;
        best = d;
        face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      }
    out = { x: spot.x, y: spot.y, face };
  }
  restCache.set(k, out);
  return out;
}

/** 지금 이 주민이 있는 맵 (일과가 없으면 마을) */
export const residentMap = (
  residentId: string,
  hour: number,
  weather: Weather,
  night?: TreeNight,
): MapId => residentAnchor(residentId, hour, weather, night)?.map ?? 'town';

/** 주민이 나올 수 있는 맵 (마을 + 일과에 나오는 맵) */
export const RESIDENT_MAPS: readonly MapId[] = [
  ...new Set<MapId>([
    'town',
    ...Object.values(RESIDENT_SCHEDULES).flatMap((s) =>
      Object.values(s).flatMap((p: ResidentSpot) => (p.map ? [p.map] : [])),
    ),
    ...Object.values(CAMPFIRE_SEATS).flatMap((p) => (p.map ? [p.map] : [])),
  ]),
];

const key = (x: number, y: number) => `${x},${y}`;
const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const walkCache = new Map<MapId, ReadonlySet<string>>();

/** 처음 위치에서 걸어서 닿는 모든 칸 ("x,y"). 맵마다 한 번만 계산 */
export function walkableTiles(id: MapId): ReadonlySet<string> {
  const hit = walkCache.get(id);
  if (hit) return hit;
  const { grid, spawn } = mapInfo(id);
  const seen = new Set<string>([key(spawn.tileX, spawn.tileY)]);
  const queue: TilePos[] = [{ x: spawn.tileX, y: spawn.tileY }];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]!;
    for (const [dx, dy] of STEPS) {
      const x = p.x + dx;
      const y = p.y + dy;
      const k = key(x, y);
      if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) continue;
      if (seen.has(k) || tileBlocked(grid, x, y)) continue;
      seen.add(k);
      queue.push({ x, y });
    }
  }
  walkCache.set(id, seen);
  return seen;
}

/** 지나갈 수 있는 칸 중 target에 가장 가까운 칸 */
export function nearestSpot(spots: readonly TilePos[], target: TilePos): TilePos | undefined {
  let best: TilePos | undefined;
  let bestD = Infinity;
  for (const p of spots) {
    const d = Math.abs(p.x - target.x) + Math.abs(p.y - target.y);
    if (d < bestD) [best, bestD] = [p, d];
  }
  return best;
}

/** target까지 걸음 수 (지나갈 수 있는 칸만, 너비 우선). 못 가는 칸은 없음 */
export function distanceField(walkable: ReadonlySet<string>, target: TilePos): Map<string, number> {
  const dist = new Map<string, number>([[key(target.x, target.y), 0]]);
  const queue: TilePos[] = [target];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]!;
    const d = dist.get(key(p.x, p.y))!;
    for (const [dx, dy] of STEPS) {
      const k = key(p.x + dx, p.y + dy);
      if (!walkable.has(k) || dist.has(k)) continue;
      dist.set(k, d + 1);
      queue.push({ x: p.x + dx, y: p.y + dy });
    }
  }
  return dist;
}

/** 자리로 한 칸 다가감 (막힌 칸·다른 것이 있는 칸은 피함. 갈 데가 없으면 그대로) */
export function stepToward(
  at: TilePos,
  field: ReadonlyMap<string, number>,
  blocked: (x: number, y: number) => boolean,
): TilePos {
  const here = field.get(key(at.x, at.y)) ?? Infinity;
  let best = at;
  let bestD = here;
  for (const [dx, dy] of STEPS) {
    const x = at.x + dx;
    const y = at.y + dy;
    const d = field.get(key(x, y));
    if (d === undefined || d >= bestD || blocked(x, y)) continue;
    best = { x, y };
    bestD = d;
  }
  return best;
}
