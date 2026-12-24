// 가을 수확제 (docs/GAME_DATA.md 29장): 해마다 가을 22~28일, 마을 광장 수확 바구니에 가을 작물을 모음.
// 마을이 목표(HARVEST_GOAL)를 채우고 내가 HARVEST_MIN개 이상 냈으면 끝날 때 기념품(호박 허수아비)을 편지로.
// 서버가 판정하고 클라이언트는 같은 함수로 기간·바구니 자리를 그림. 틀은 계절 축제 공통 (seasonFest.ts)
import { baseItemId } from './items.ts';
import { cropById } from './data/crops.ts';
import {
  festDaysLeft,
  festEnd,
  festProject,
  festProjectYear,
  festRewardOk,
  festStart,
  festYear,
  isFestDay,
  nearFest,
  type SeasonFest,
} from './seasonFest.ts';

/** 가을의 몇째 날부터 (1~28) */
export const HARVEST_FIRST_DAY = 22;
/** 마을 목표 (가을 작물 수) */
export const HARVEST_GOAL = 60;
/** 기념품을 받으려면 한 사람이 낸 수 */
export const HARVEST_MIN = 5;
/** 기념품 */
export const HARVEST_REWARD = { itemId: 'harvest_scarecrow', quantity: 1 } as const;
/** 바구니 자리 (마을 광장 분수 왼쪽, 3×2칸 장식의 가운데 아래 칸). 그림만, 칸은 막지 않음 */
export const HARVEST_SPOT = { x: 27, y: 19 } as const;
/** 한 번에 내는 수 (들고 있는 것에서) */
export const HARVEST_BATCH = 5;
/** 바구니에서 이만큼(칸) 안이면 낼 수 있음 */
export const HARVEST_REACH = 2;

/** 같은 계절 축제 틀 (seasonFest.ts) — 서버·화면은 이것으로 */
export const HARVEST_FEST: SeasonFest = {
  id: 'harvest',
  name: '가을 수확제',
  season: 'autumn',
  firstDay: HARVEST_FIRST_DAY,
  goal: HARVEST_GOAL,
  min: HARVEST_MIN,
  reward: HARVEST_REWARD,
  spot: HARVEST_SPOT,
  batch: HARVEST_BATCH,
  reach: HARVEST_REACH,
  accepts: (id) => isHarvestCrop(id),
  takes: '가을 작물(당근·고구마·호박·보랏빛 옥수수)',
  place: '수확 바구니',
};

/** 수확제를 세는 해 (게임 1년 = 112일) */
export const harvestYear = festYear;
/** 수확제 첫날·마지막 날 (absoluteDay) */
export const harvestStart = (year: number) => festStart(HARVEST_FEST, year);
export const harvestEnd = (year: number) => festEnd(HARVEST_FEST, year);

/** 오늘 수확제인지 */
export const isHarvestDay = (absoluteDay: number) => isFestDay(HARVEST_FEST, absoluteDay);

/** 남은 날 (오늘 포함, 수확제가 아니면 0) */
export const harvestDaysLeft = (absoluteDay: number) => festDaysLeft(HARVEST_FEST, absoluteDay);

/** 바구니에 낼 수 있는 것: 가을 작물 */
export const isHarvestCrop = (itemId: string | undefined) =>
  !!itemId && cropById(baseItemId(itemId))?.season === 'autumn';

export const nearHarvest = (x: number, y: number) => nearFest(HARVEST_FEST, x, y);

/** 기념품을 받는지 */
export const harvestRewardOk = (total: number, mine: number) =>
  festRewardOk(HARVEST_FEST, total, mine);

/** 서버 보관: 마을 의뢰 기여(Contribution)와 같은 표에 의뢰 id `harvest-<해>`로 (가방 저장과 한 트랜잭션) */
export const harvestProject = (year: number) => festProject(HARVEST_FEST, year);
/** 의뢰 id → 수확제 해 (수확제가 아니면 null) */
export const harvestProjectYear = (projectId: string) => festProjectYear(HARVEST_FEST, projectId);

/**
 * 알림: 수확제 첫날 06:00 (모두), 수확제 동안 새로 접속할 때 (login). 아니면 null
 */
export function harvestNotice(absoluteDay: number, login: boolean): string | null {
  if (!isHarvestDay(absoluteDay)) return null;
  const first = absoluteDay === harvestStart(harvestYear(absoluteDay));
  if (!first && !login) return null;
  const left = harvestDaysLeft(absoluteDay);
  return `🎃 가을 수확제${first ? '가 시작됐어요' : ' 중이에요'}! 광장 수확 바구니에 가을 작물을 내 주세요 (${left}일 남음). 바구니 ${HARVEST_GOAL}개를 채우면 ${HARVEST_MIN}개 이상 낸 사람에게 기념품.`;
}
