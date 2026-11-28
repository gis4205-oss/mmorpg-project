import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_SEASON,
  REAL_MS_PER_GAME_DAY,
  REAL_MS_PER_GAME_MINUTE,
  formatGameTime,
  toGameTime,
} from '../src/gameClock.ts';

const EPOCH = Date.UTC(2026, 0, 1);
const HOUR = 60 * 60 * 1000;

describe('toGameTime', () => {
  it('월드 시작 시각은 1년차 봄 1일 06:00', () => {
    const t = toGameTime(EPOCH, EPOCH);
    expect(t).toMatchObject({ year: 1, season: 'spring', day: 1, hour: 6, minute: 0 });
    expect(t.isNight).toBe(false);
  });

  it('실제 2시간이 지나면 다음 날 06:00', () => {
    expect(REAL_MS_PER_GAME_DAY).toBe(2 * HOUR);
    const t = toGameTime(EPOCH + 2 * HOUR, EPOCH);
    expect(t).toMatchObject({ day: 2, hour: 6, minute: 0, absoluteDay: 1 });
  });

  it('게임 1분은 실제 5초', () => {
    const t = toGameTime(EPOCH + REAL_MS_PER_GAME_MINUTE * 61, EPOCH);
    expect(t).toMatchObject({ hour: 7, minute: 1 });
  });

  it('자정을 넘어도 06:00 전까지는 같은 날', () => {
    // 06:00 + 20시간 = 다음 날 02:00 (시계), 날짜는 그대로
    const t = toGameTime(EPOCH + REAL_MS_PER_GAME_MINUTE * 60 * 20, EPOCH);
    expect(t).toMatchObject({ day: 1, hour: 2, isNight: true });
  });

  it('밤은 20:00부터', () => {
    expect(toGameTime(EPOCH + REAL_MS_PER_GAME_MINUTE * 60 * 13 + 1, EPOCH).isNight).toBe(false);
    expect(toGameTime(EPOCH + REAL_MS_PER_GAME_MINUTE * 60 * 14, EPOCH).isNight).toBe(true);
  });

  it('28일이 지나면 여름, 4계절이 지나면 2년차', () => {
    expect(toGameTime(EPOCH + REAL_MS_PER_GAME_DAY * DAYS_PER_SEASON, EPOCH)).toMatchObject({
      season: 'summer',
      day: 1,
    });
    expect(toGameTime(EPOCH + REAL_MS_PER_GAME_DAY * DAYS_PER_SEASON * 4, EPOCH)).toMatchObject({
      year: 2,
      season: 'spring',
      day: 1,
    });
  });

  it('월드 시작 전 시각은 시작 시각으로 취급', () => {
    expect(toGameTime(EPOCH - HOUR, EPOCH).absoluteDay).toBe(0);
  });
});

describe('formatGameTime', () => {
  it('한국어 표기', () => {
    const t = toGameTime(EPOCH + REAL_MS_PER_GAME_MINUTE * 105, EPOCH);
    expect(formatGameTime(t)).toBe('1년차 봄 1일 07:45');
  });
});
