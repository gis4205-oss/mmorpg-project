/**
 * 게임 시간 계산 (docs/GAME_DATA.md 1장)
 * - 실제 2시간 = 게임 하루, 게임 1분 = 실제 5초
 * - 날짜는 06:00에 바뀜
 * - 계절 28일, 봄 → 여름 → 가을 → 겨울
 */
export const REAL_MS_PER_GAME_MINUTE = 5_000;
export const GAME_MINUTES_PER_DAY = 24 * 60;
export const REAL_MS_PER_GAME_DAY = REAL_MS_PER_GAME_MINUTE * GAME_MINUTES_PER_DAY;
export const DAY_START_HOUR = 6;
export const NIGHT_START_HOUR = 20;
export const DAYS_PER_SEASON = 28;

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS.length;

export interface GameTime {
  /** 1년차부터 시작 */
  year: number;
  season: Season;
  /** 계절 안의 날짜, 1 ~ 28 */
  day: number;
  /** 시계 표시용 0 ~ 23 */
  hour: number;
  minute: number;
  /** 월드 시작부터 지난 날 수 (0부터). 작물 성장 계산에 사용 */
  absoluteDay: number;
  isNight: boolean;
}

/**
 * @param nowMs  현재 실제 시각 (ms)
 * @param epochMs 월드가 시작된 실제 시각 (ms). 이 시각이 1년차 봄 1일 06:00
 */
export function toGameTime(nowMs: number, epochMs: number): GameTime {
  const elapsedMs = Math.max(0, nowMs - epochMs);
  const totalMinutes = Math.floor(elapsedMs / REAL_MS_PER_GAME_MINUTE);
  const absoluteDay = Math.floor(totalMinutes / GAME_MINUTES_PER_DAY);
  const minuteOfDay = totalMinutes % GAME_MINUTES_PER_DAY;
  const clockMinutes = (DAY_START_HOUR * 60 + minuteOfDay) % GAME_MINUTES_PER_DAY;
  const hour = Math.floor(clockMinutes / 60);
  const dayOfYear = absoluteDay % DAYS_PER_YEAR;

  return {
    year: Math.floor(absoluteDay / DAYS_PER_YEAR) + 1,
    season: SEASONS[Math.floor(dayOfYear / DAYS_PER_SEASON)] as Season,
    day: (dayOfYear % DAYS_PER_SEASON) + 1,
    hour,
    minute: clockMinutes % 60,
    absoluteDay,
    isNight: hour >= NIGHT_START_HOUR || hour < DAY_START_HOUR,
  };
}

const SEASON_LABEL_KO: Record<Season, string> = {
  spring: '봄',
  summer: '여름',
  autumn: '가을',
  winter: '겨울',
};

/** 계절 한국어 이름 (봄·여름·가을·겨울) */
export const SEASON_NAMES: Readonly<Record<Season, string>> = SEASON_LABEL_KO;

/** 예: "1년차 봄 3일 07:45" */
export function formatGameTime(t: GameTime): string {
  const hh = String(t.hour).padStart(2, '0');
  const mm = String(t.minute).padStart(2, '0');
  return `${t.year}년차 ${SEASON_LABEL_KO[t.season]} ${t.day}일 ${hh}:${mm}`;
}
