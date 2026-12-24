// 봄 꽃 축제·여름 바닷가 축제 (docs/GAME_DATA.md 29장): 가을 수확제·겨울 별빛 축제와 같은 틀 (seasonFest.ts).
// 봄 22~28일 광장 꽃수레에 들꽃·봄 작물을 꽂고, 여름 22~28일 광장 모래성에 조개·소라·해초를 붙임.
// 둘 다 수확 바구니 자리(분수 왼쪽 3×2칸)를 씀 — 계절이 달라 겹치지 않음.
// 다 채우고 5개 이상 낸 사람에게 끝날 때 기념품 (꽃 아치·조개 풍경, 밖 꾸미기)
import { baseItemId } from './items.ts';
import { cropById } from './data/crops.ts';
import { HARVEST_SPOT, harvestNotice } from './harvest.ts';
import { festDaysLeft, festStart, festYear, isFestDay, type SeasonFest } from './seasonFest.ts';
import { starlightNotice } from './starlight.ts';

/** 꽃수레에 꽂을 수 있는 들꽃 (봄 작물은 cropById로) */
const BLOSSOM_FLOWERS: readonly string[] = ['wildflower'];
/** 모래성에 붙일 수 있는 바닷가 채집물 */
export const SEASIDE_SHELLS: readonly string[] = ['clam', 'conch', 'seaweed'];

export const BLOSSOM_FEST: SeasonFest = {
  id: 'blossom',
  name: '봄 꽃 축제',
  season: 'spring',
  firstDay: 22,
  goal: 60,
  min: 5,
  reward: { itemId: 'flower_arch', quantity: 1 },
  spot: HARVEST_SPOT,
  batch: 5,
  reach: 2,
  accepts: (id) => BLOSSOM_FLOWERS.includes(id) || cropById(baseItemId(id))?.season === 'spring',
  takes: '들꽃·봄 작물(시금치·감자·딸기·벚꽃무)',
  place: '꽃수레',
};

export const SEASIDE_FEST: SeasonFest = {
  id: 'seaside',
  name: '여름 바닷가 축제',
  season: 'summer',
  firstDay: 22,
  goal: 60,
  min: 5,
  reward: { itemId: 'shell_chime', quantity: 1 },
  spot: HARVEST_SPOT,
  batch: 5,
  reach: 2,
  accepts: (id) => SEASIDE_SHELLS.includes(id),
  takes: '바닷가 채집물(조개·소라·해초)',
  place: '모래성',
};

/** 축제 그림 단계 (0 빈 것 ~ 3 다 참) — 모인 수에 따라 (별빛 트리와 같은 나눔) */
export function festStage(f: SeasonFest, total: number): 0 | 1 | 2 | 3 {
  if (total >= f.goal) return 3;
  if (total >= (f.goal * 2) / 3) return 2;
  if (total >= f.goal / 3) return 1;
  return 0;
}

/** 첫날 06:00 (모두)·축제 동안 새로 접속할 때 (login) 알림 */
function notice(
  f: SeasonFest,
  emoji: string,
  how: string,
  absoluteDay: number,
  login: boolean,
): string | null {
  if (!isFestDay(f, absoluteDay)) return null;
  const first = absoluteDay === festStart(f, festYear(absoluteDay));
  if (!first && !login) return null;
  const left = festDaysLeft(f, absoluteDay);
  return `${emoji} ${f.name}${first ? '가 시작됐어요' : ' 중이에요'}! ${how} (${left}일 남음). ${f.place} ${f.goal}개를 채우면 ${f.min}개 이상 낸 사람에게 기념품.`;
}

export const blossomNotice = (absoluteDay: number, login: boolean) =>
  notice(BLOSSOM_FEST, '🌸', '광장 꽃수레에 들꽃이나 봄 작물을 꽂아 주세요', absoluteDay, login);

export const seasideNotice = (absoluteDay: number, login: boolean) =>
  notice(SEASIDE_FEST, '🐚', '광장 모래성에 조개·소라·해초를 붙여 주세요', absoluteDay, login);

/** 오늘의 계절 축제 알림 (네 축제 중 하나, 아니면 null) */
export const seasonFestNotice = (absoluteDay: number, login: boolean) =>
  blossomNotice(absoluteDay, login) ??
  seasideNotice(absoluteDay, login) ??
  harvestNotice(absoluteDay, login) ??
  starlightNotice(absoluteDay, login);
