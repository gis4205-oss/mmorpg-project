// 새해 첫날 인사 (docs/GAME_DATA.md 30장): 해가 바뀌면(봄 1일, 2년차부터) 다섯 주민이 새해 인사 편지를 보냄.
// 봄 1~3일 사이 처음 들어올 때 한 번 (그날 못 들어와도 받게). 식당 주인 모락의 편지에는 떡국 한 그릇.
// 떡국은 팔 수 없는 음식: 기력이 많이 차고, 아침에 먹으면 든든한 아침(따뜻한 요리)
import { DAYS_PER_YEAR } from './gameClock.ts';

/** 새해 인사를 받을 수 있는 날 수 (봄 1일부터) */
export const NEW_YEAR_DAYS = 3;
/** 새해 떡국 */
export const NEW_YEAR_DISH = 'tteokguk';

/** 이 날이 새해 인사 기간이면 그 해 번호 (0부터, 1 = 2년차), 아니면 null. 첫해 봄은 새해가 아님 */
export function newYearOf(absoluteDay: number): number | null {
  if (absoluteDay < DAYS_PER_YEAR) return null;
  const year = Math.floor(absoluteDay / DAYS_PER_YEAR);
  return absoluteDay - year * DAYS_PER_YEAR < NEW_YEAR_DAYS ? year : null;
}

/** 한 캐릭터가 그 해 새해 편지를 받았는지 기록하는 키 (store.claimServerState — 처음 넣은 때만 편지) */
export const newYearKey = (characterId: string, year: number) => `newyear:${characterId}:${year}`;

export interface NewYearLetter {
  /** 주민 id (residents.ts) */
  resident: string;
  text: string;
  /** 같이 보내는 것 */
  itemId?: string;
}

/** 다섯 주민의 새해 인사 (말투는 residents.ts 대사와 같게) */
export const NEW_YEAR_LETTERS: readonly NewYearLetter[] = [
  {
    resident: 'solip',
    text: '새해 복 많이 받아요. 언 땅 밑에서 새싹들이 벌써 기지개를 켜고 있어요. 올해도 숲길에서 자주 만나요.',
  },
  {
    resident: 'mulgyeol',
    text: '새해 첫 물때예요! 올해는 더 큰 녀석을 같이 낚아 봐요. 복 많이 받고, 바다에서 봐요.',
  },
  {
    resident: 'bori',
    text: '새해 복 많이 받아요! 올해 첫 반죽을 하면서 이웃들 얼굴을 하나씩 떠올렸어요. 빵집에도 들러 줘요.',
  },
  {
    resident: 'morak',
    text: '새해엔 떡국이죠. 한 그릇 담아 보내요. 이걸 먹으면 한 살 더 먹는 거 알죠? 올해도 든든하게 지내요.',
    itemId: NEW_YEAR_DISH,
  },
  {
    resident: 'neoul',
    text: '새해 첫 해돋이를 등대에서 봤어요. 바다가 온통 금빛이었어요. 올해도 길 잃지 않게 불을 밝혀 둘게요.',
  },
];

/** 편지를 받을 때 알림 */
export const newYearNotice = (displayYear: number) =>
  `🎍 새해가 밝았어요! ${displayYear}년차 봄이에요. 주민들이 새해 인사 편지를 보냈어요 (우편함).`;
