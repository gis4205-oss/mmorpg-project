// 날씨: 날짜만으로 정해지는 값 (같은 날이면 서버·클라이언트·지난날 계산 모두 같은 결과)
import { DAYS_PER_SEASON, DAYS_PER_YEAR, SEASONS, type Season } from './gameClock.ts';

export const WEATHERS = ['sunny', 'rain', 'wind'] as const;
export type Weather = (typeof WEATHERS)[number];

export const WEATHER_LABEL: Record<Weather, string> = { sunny: '맑음', rain: '비', wind: '바람' };

export const seasonOfDay = (absoluteDay: number): Season =>
  SEASONS[Math.floor((absoluteDay % DAYS_PER_YEAR) / DAYS_PER_SEASON)] as Season;

/** 0 이상 1 미만의 값을 날짜마다 고정으로 */
function dayRandom(absoluteDay: number, seed: number): number {
  let t = (Math.imul(absoluteDay + 1, 0x9e3779b1) ^ seed) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * 그날의 날씨. 봄·여름·가을: 맑음 60% / 비 25% / 바람 15%, 겨울: 맑음 75% / 바람 25% (비 없음).
 * 월드 첫날은 항상 맑음.
 */
export function baseWeather(absoluteDay: number, seed = 0x5eed): Weather {
  if (absoluteDay <= 0) return 'sunny';
  const r = dayRandom(absoluteDay, seed);
  if (seasonOfDay(absoluteDay) === 'winter') return r < 0.75 ? 'sunny' : 'wind';
  return r < 0.6 ? 'sunny' : r < 0.85 ? 'rain' : 'wind';
}
