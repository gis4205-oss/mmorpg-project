// 동굴 층 (docs/GAME_DATA.md 37장): 바람골 동굴 구덩이에 밧줄을 걸면 더 깊은 층으로 내려감. 싸움 없음, 깊을수록 좋은 광석.
// - 밧줄은 사람마다 한 번만 걸면 됨 (도감 JSON collection.caveDepth — 갈 수 있는 가장 깊은 층)
// - 구덩이는 보통 포털. 밧줄을 안 건 사람은 서버가 입장을 거절하고, 화면은 구덩이에 발을 디뎌도 내려가지 않음
import type { MapId } from './constants.ts';

export interface CaveFloor {
  /** 이 층의 맵 */
  map: MapId;
  /** 내려가는 구덩이가 있는 맵 (점 'rope' 앞에서 밧줄을 걺) */
  from: MapId;
  /** 몇 층인지 (바람골 동굴이 1층) */
  depth: number;
  /** 거는 데 드는 밧줄 */
  ropes: number;
  /** 처음 걸 때 채집 XP */
  xp: number;
}

export const CAVE_FLOORS: readonly CaveFloor[] = [
  { map: 'cave2', from: 'cave', depth: 2, ropes: 1, xp: 30 },
  { map: 'cave3', from: 'cave2', depth: 3, ropes: 2, xp: 60 },
];
export const CAVE_ROPE = 'rope';
/** 아래층에서만 나오는 광석 (의뢰·주민 부탁에 나오지 않음) */
export const DEEP_ORES: readonly string[] = ['silver_ore', 'moon_ore'];
const DEEPEST = CAVE_FLOORS.at(-1)!.depth;

/** 이 맵이 아래층이면 그 층 */
export const caveFloor = (map: string | undefined): CaveFloor | undefined =>
  CAVE_FLOORS.find((f) => f.map === map);
/** 이 맵의 구덩이가 이어진 아래층 */
export const caveHole = (map: string | undefined): CaveFloor | undefined =>
  CAVE_FLOORS.find((f) => f.from === map);

/** 동굴 맵인지 (늘 어둡고, 호수 물고기가 같음) */
export const isCaveMap = (map: string | undefined): boolean => map === 'cave' || !!caveFloor(map);

/** 갈 수 있는 층인지 (동굴 아래층이 아니면 언제나) */
export const canGoDown = (map: string | undefined, depth: number | undefined): boolean =>
  (caveFloor(map)?.depth ?? 1) <= (depth ?? 1);

/** DB 값 → 갈 수 있는 층 (2~가장 깊은 층, 아니면 undefined = 1층) */
export function cleanCaveDepth(raw: unknown): number | undefined {
  const n = Math.floor(Number(raw));
  return n >= 2 ? Math.min(n, DEEPEST) : undefined;
}
