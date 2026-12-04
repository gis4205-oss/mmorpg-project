// 주민 생일: 주민마다 다른 날, 좋아하는 것은 모두 있는 아이템, 생일마다 한 번
import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  RESIDENTS,
  birthdayGiftOk,
  birthdayLabel,
  birthdayNotice,
  cleanResidentBonds,
  isBirthday,
  itemById,
  residentLineFor,
} from '../src/index.ts';

const dayOf = (season: number, day: number, year = 0) =>
  year * DAYS_PER_YEAR + season * DAYS_PER_SEASON + day - 1;

describe('주민 생일', () => {
  it('주민마다 생일이 한 해에 하루, 서로 다른 날, 좋아하는 것은 있는 아이템', () => {
    const days = RESIDENTS.map((r) => {
      const hits = Array.from({ length: DAYS_PER_YEAR }, (_, d) => d).filter((d) =>
        isBirthday(r, d),
      );
      expect(hits, r.id).toHaveLength(1);
      expect(r.birthday.day).toBeGreaterThanOrEqual(1);
      expect(r.birthday.day).toBeLessThanOrEqual(DAYS_PER_SEASON);
      for (const id of r.likes) expect(itemById(id), `${r.id} ${id}`).toBeDefined();
      expect(r.birthdayLine && r.birthdayThanks).toBeTruthy();
      return hits[0];
    });
    expect(new Set(days).size).toBe(RESIDENTS.length);
  });

  it('해마다 같은 날, 이름표', () => {
    const neoul = RESIDENTS.find((r) => r.id === 'neoul')!;
    const d = dayOf(1, 3, 2);
    expect(isBirthday(neoul, d)).toBe(true);
    expect(isBirthday(neoul, d + 1)).toBe(false);
    expect(birthdayLabel(neoul)).toBe('여름 3일');
  });

  it('생일 선물: 생일 + 좋아하는 것 + 이번 생일에 처음일 때만', () => {
    const solip = RESIDENTS[0]!;
    const d = dayOf(0, solip.birthday.day);
    const like = solip.likes[0]!;
    expect(birthdayGiftOk(solip, undefined, d, like)).toBe(true);
    expect(birthdayGiftOk(solip, undefined, d, 'stone')).toBe(false);
    expect(birthdayGiftOk(solip, undefined, d + 1, like)).toBe(false);
    expect(birthdayGiftOk(solip, { points: 0, talkDay: 0, gifted: 0, bday: d }, d, like)).toBe(
      false,
    );
    // 다음 해 생일엔 다시
    expect(
      birthdayGiftOk(solip, { points: 0, talkDay: 0, gifted: 0, bday: d }, d + DAYS_PER_YEAR, like),
    ).toBe(true);
    expect(
      cleanResidentBonds({ solip: { points: 10, talkDay: 1, gifted: 0, bday: d } }).solip?.bday,
    ).toBe(d);
  });

  it('알림과 생일 말', () => {
    const solip = RESIDENTS[0]!;
    const d = dayOf(0, solip.birthday.day);
    expect(birthdayNotice(d)).toContain(solip.name);
    expect(birthdayNotice(d + 1)).toBeNull();
    const ctx = { helpedToday: true, festivalActive: false, sameField: false, birthday: true };
    expect(residentLineFor(solip, undefined, 0, 'spring', 'sunny', ctx)).toBe(solip.birthdayLine);
  });
});
