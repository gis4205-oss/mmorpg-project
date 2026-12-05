// 계절 축제 (docs/GAME_DATA.md 29장): 해마다 한 계절의 22~28일, 마을 광장 한 자리에 모두 함께 물건을 모음.
// 마을이 목표(goal)를 채우고 내가 min개 이상 냈으면 끝날 때 기념품을 편지로. 가을 수확제(harvest.ts)·겨울 별빛 축제(starlight.ts)·봄 꽃 축제·여름 바닷가 축제(springSummerFest.ts)
// 서버가 판정하고 클라이언트는 같은 함수로 기간·자리를 그림
import { DAYS_PER_SEASON, DAYS_PER_YEAR, SEASONS, type Season } from './gameClock.ts';

export interface SeasonFest {
  /** 메시지 이름·기여 의뢰 id 앞부분 (`<id>-<해>`)·정산 키 (`<id>-settled:<해>`) */
  id: 'harvest' | 'starlight' | 'blossom' | 'seaside';
  name: string;
  season: Season;
  /** 계절의 몇째 날부터 (1~28, 끝은 계절 마지막 날) */
  firstDay: number;
  /** 마을 목표 */
  goal: number;
  /** 기념품을 받으려면 한 사람이 낸 수 */
  min: number;
  reward: { itemId: string; quantity: number };
  /** 모으는 자리 (마을 광장, 그림의 기준 칸). 그림만, 칸은 막지 않음 */
  spot: { x: number; y: number };
  /** 한 번에 내는 수 (들고 있는 것에서) */
  batch: number;
  /** 자리에서 이만큼(칸) 안이면 낼 수 있음 */
  reach: number;
  /** 낼 수 있는 것 */
  accepts: (itemId: string) => boolean;
  /** 받는 것 설명 ("가을 작물(당근·고구마·호박·보랏빛 옥수수)") */
  takes: string;
  /** 모으는 곳 이름 ("수확 바구니") */
  place: string;
}

/** 축제를 세는 해 (게임 1년 = 112일) */
export const festYear = (absoluteDay: number) => Math.floor(absoluteDay / DAYS_PER_YEAR);
const seasonIndex = (f: SeasonFest) => SEASONS.indexOf(f.season);
export const festStart = (f: SeasonFest, year: number) =>
  year * DAYS_PER_YEAR + seasonIndex(f) * DAYS_PER_SEASON + f.firstDay - 1;
export const festEnd = (f: SeasonFest, year: number) =>
  year * DAYS_PER_YEAR + (seasonIndex(f) + 1) * DAYS_PER_SEASON - 1;

export function isFestDay(f: SeasonFest, absoluteDay: number): boolean {
  const y = festYear(absoluteDay);
  return absoluteDay >= festStart(f, y) && absoluteDay <= festEnd(f, y);
}

/** 남은 날 (오늘 포함, 축제가 아니면 0) */
export const festDaysLeft = (f: SeasonFest, absoluteDay: number) =>
  isFestDay(f, absoluteDay) ? festEnd(f, festYear(absoluteDay)) - absoluteDay + 1 : 0;

export const nearFest = (f: SeasonFest, x: number, y: number) =>
  Math.max(Math.abs(x - f.spot.x), Math.abs(y - f.spot.y)) <= f.reach;

export const festRewardOk = (f: SeasonFest, total: number, mine: number) =>
  total >= f.goal && mine >= f.min;

/** 서버 보관: 마을 의뢰 기여(Contribution)와 같은 표에 의뢰 id `<id>-<해>`로 */
export const festProject = (f: SeasonFest, year: number) => `${f.id}-${year}`;
/** 의뢰 id → 이 축제의 해 (아니면 null) */
export function festProjectYear(f: SeasonFest, projectId: string): number | null {
  const m = new RegExp(`^${f.id}-(\\d+)$`).exec(projectId);
  return m ? Number(m[1]) : null;
}
