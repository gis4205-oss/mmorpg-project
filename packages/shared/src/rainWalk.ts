// 비 오는 날 우산 산책 (docs/GAME_DATA.md 19장): 비 오는 낮(11~17시)엔 약초꾼 솔잎·식당 주인 모락이 처마 밑에
// 있지 않고 우산을 쓰고 마을 길을 한 바퀴 — 게임 한 시간(현실 5분)마다 다음 웅덩이 옆으로 (둘은 반대편에서 시작).
// 웅덩이는 그림만 (client world/puddles.ts): 비가 오면 길·광장 칸에 고이고, 산책 자리 옆 길 칸에는 늘 하나.
// 눈 오는 날·아침·저녁은 평소 처마 밑 (눈길은 미끄러워서)
import type { Weather } from './weather.ts';

/** 산책 자리 하나: 주민이 서는 풀밭 칸(stand)과 그 옆 길의 웅덩이 칸(puddle) */
export interface RainWalkStop {
  stand: { x: number; y: number };
  puddle: { x: number; y: number };
}

/** 마을 한 바퀴 (시계 방향): 서쪽 샛길 → 서쪽 큰길 → 남쪽 길 → 동쪽 큰길 → 동쪽 샛길 → 북쪽 길 */
export const RAIN_WALK_ROUTE: readonly RainWalkStop[] = [
  { stand: { x: 16, y: 15 }, puddle: { x: 17, y: 15 } },
  { stand: { x: 12, y: 18 }, puddle: { x: 12, y: 19 } },
  { stand: { x: 31, y: 30 }, puddle: { x: 30, y: 30 } },
  { stand: { x: 44, y: 18 }, puddle: { x: 44, y: 19 } },
  { stand: { x: 43, y: 14 }, puddle: { x: 42, y: 14 } },
  { stand: { x: 31, y: 5 }, puddle: { x: 30, y: 5 } },
];

/** 산책하는 주민과 시작 자리 (둘이 같은 웅덩이에 겹치지 않게 반 바퀴 떨어져서) */
export const RAIN_WALKERS: Readonly<Record<string, number>> = { solip: 0, morak: 3 };

/** 산책 시간: 비(눈 말고) 오는 낮 11~17시 */
export const rainWalkTime = (hour: number, weather: Weather): boolean =>
  weather === 'rain' && hour >= 11 && hour < 17;

/** 이 주민이 지금 산책 중이면 가 있을 자리 (아니면 undefined) */
export function rainWalkStop(
  residentId: string,
  hour: number,
  weather: Weather,
): RainWalkStop | undefined {
  const start = RAIN_WALKERS[residentId];
  if (start === undefined || !rainWalkTime(hour, weather)) return undefined;
  return RAIN_WALK_ROUTE[(start + hour - 11) % RAIN_WALK_ROUTE.length];
}

/**
 * 함께 걷기 (docs/GAME_DATA.md 19장): 산책 자리에서 말을 걸면 다음 시각에 다음 웅덩이까지 같이 걸음.
 * 걸어가는 동안 WALK_LOST칸보다 멀어지지 않고, 주민이 닿았을 때 WALK_NEAR칸 안에 있으면 친밀도 (주민마다 게임 하루 한 번)
 */
export const WALK_TOGETHER_POINTS = 20;
/** 주민이 다음 자리에 닿았을 때 이 칸 안(가로·세로 중 먼 쪽)에 있으면 함께 걸은 것 */
export const WALK_NEAR = 3;
/** 걸어가는 동안 이보다 멀어지면 헤어짐 */
export const WALK_LOST = 7;
/** 함께 걷기 시작을 받는 거리 (말을 거는 거리와 같이 산책 자리 4칸 안) */
export const WALK_START_NEAR = 4;
/**
 * 주민이 출발할 때 나도 WALK_NEAR칸 안에 있어야 하고, 도착할 때까지 출발한 칸에서 이만큼 이상 걸어야 함 (제자리에서 받지 못하게 —
 * 가장 짧은 구간도 주민 곁을 따라가면 넘게 2칸)
 */
export const WALK_MIN_MOVE = 2;

/** 지금 이 주민과 함께 걷기를 시작할 수 없는 까닭 (되면 null) */
export function walkTogetherProblem(
  residentId: string,
  hour: number,
  weather: Weather,
  walkDay: number | undefined,
  gameDay: number,
): string | null {
  if (!rainWalkStop(residentId, hour, weather)) return '지금은 산책하는 시간이 아니에요.';
  if (walkDay === gameDay) return '오늘은 벌써 함께 걸었어요.';
  // 다음 자리가 없으면(16시대 — 17시엔 처마 밑으로) 오늘 산책은 끝
  if (!rainWalkStop(residentId, hour + 1, weather)) return '오늘 산책은 이 자리가 마지막이에요.';
  return null;
}

/** 다음 자리 (함께 걷기가 향하는 곳) */
export const nextRainWalkStop = (
  residentId: string,
  hour: number,
  weather: Weather,
): RainWalkStop | undefined => rainWalkStop(residentId, hour + 1, weather);
