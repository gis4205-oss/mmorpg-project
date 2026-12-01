// 침대에서 자기 (docs/GAME_DATA.md 22장): 밤(20:00~06:00)에 내 집 침대에서 자면 기력이 가득 차고 +20.
// 다음 날 아침(06:00) 회복을 미리 받는 것이라 하룻밤에 한 번. 덤 20은 그날 하루 동안 최대치를 넘어 남음
import { DAY_START_HOUR, NIGHT_START_HOUR } from './gameClock.ts';

/** 자고 나면 최대치 위로 더 차는 기력 */
export const SLEEP_BONUS = 20;

/** 잘 수 있는 시각 (게임 시각) */
export const canSleepAt = (hour: number) => hour >= NIGHT_START_HOUR || hour < DAY_START_HOUR;

export interface SleepContext {
  /** 내 집 안인지 (친구 집 침대는 안 됨) */
  ownHouse: boolean;
  /** 손이 닿는 곳에 침대가 있는지 */
  nearBed: boolean;
  hour: number;
  /** 오늘 밤 이미 잤는지 (내일 아침 회복을 미리 받았는지) */
  slept: boolean;
}

/** 잘 수 없는 이유 (잘 수 있으면 null) */
export function sleepProblem(c: SleepContext): string | null {
  if (!c.ownHouse) return '내 집 침대에서만 잘 수 있어요.';
  if (!c.nearBed) return '침대 가까이에서 잘 수 있어요.';
  if (!canSleepAt(c.hour))
    return `아직 잠이 오지 않아요. 밤 ${NIGHT_START_HOUR - 12}시(${NIGHT_START_HOUR}:00)부터 잘 수 있어요.`;
  if (c.slept) return '오늘 밤은 이미 푹 잤어요. 아침 6시가 지나면 다시 잘 수 있어요.';
  return null;
}
