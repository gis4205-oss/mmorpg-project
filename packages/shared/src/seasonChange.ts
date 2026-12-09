// 계절이 바뀌는 날 (계절 첫날 06:00) 알림: 이번 계절 작물과 시든 작물 안내, 계절 날씨 한 줄 (docs/GAME_DATA.md 25장)
import { cropsForSeason } from './data/crops.ts';
import { DAYS_PER_SEASON, SEASON_NAMES, type Season } from './gameClock.ts';

/** 계절 첫날인지 (게임 날짜) */
export const isSeasonStart = (absoluteDay: number) =>
  absoluteDay > 0 && absoluteDay % DAYS_PER_SEASON === 0;

const SEASON_MARK: Record<Season, string> = {
  spring: '🌸',
  summer: '☀️',
  autumn: '🍂',
  winter: '❄️',
};
const SEASON_LINE: Record<Season, string> = {
  spring: '맑은 날엔 꽃잎이 날리고, 연꽃 자리에서 미나리를 주울 수 있어요.',
  summer: '여름 밤엔 반딧불이 나와요. 소나기가 오면 밭에 물이 저절로 줘요.',
  autumn: '단풍잎이 떨어지는 계절, 숲 덤불에서 숲버섯이 나요.',
  winter: '눈 오는 날엔 연못이 얼고 밭에 물을 준 셈이에요. 쪽파는 겨울에도 다시 자라요.',
};

/** 계절이 바뀐 날 아침 알림 */
export function seasonNotice(season: Season): string {
  const crops = cropsForSeason(season)
    .filter((c) => !c.rare)
    .map((c) => c.name)
    .join('·');
  return `${SEASON_MARK[season]} ${SEASON_NAMES[season]}이 왔어요! 이번 계절 작물: ${crops} (마을 상점 씨앗 가게). 지난 계절 작물은 시들었으니 낫으로 치워 주세요. ${SEASON_LINE[season]}`;
}
