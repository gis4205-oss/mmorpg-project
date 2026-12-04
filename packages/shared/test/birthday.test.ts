// 주민 생일: 주민마다 다른 날, 좋아하는 것은 모두 있는 아이템, 생일마다 한 번
import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  RESIDENTS,
  birthdayGiftOk,
  birthdayLabel,
  birthdayNotice,
  birthdaysOn,
  cleanResidentBonds,
  thankDue,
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
    // 오늘 이미 선물했으면 그 주민은 알림에서 빠짐 (접속할 때마다 다시 뜨지 않게)
    expect(
      birthdayNotice(d, { [solip.id]: { points: 0, talkDay: 0, gifted: 0, bday: d } }),
    ).toBeNull();
    expect(
      birthdayNotice(d, { [solip.id]: { points: 0, talkDay: 0, gifted: 0, bday: d - 112 } }),
    ).toContain(solip.name);
    const ctx = { helpedToday: true, festivalActive: false, sameField: false, birthday: true };
    expect(residentLineFor(solip, undefined, 0, 'spring', 'sunny', ctx)).toBe(solip.birthdayLine);
  });

  it('감사 편지: 생일 선물을 준 다음 날부터, 그 생일에 한 번 (요리가 들어 있음)', () => {
    for (const r of RESIDENTS) {
      expect(itemById(r.thankGift)?.kind, r.id).toBe('food');
      expect(r.thankLetter.length).toBeLessThanOrEqual(80);
    }
    const b = { points: 0, talkDay: 0, gifted: 0, bday: 40 };
    expect(thankDue(undefined, 41)).toBe(false);
    expect(thankDue({ points: 0, talkDay: 0, gifted: 0 }, 41)).toBe(false);
    expect(thankDue(b, 40)).toBe(false);
    expect(thankDue(b, 41)).toBe(true);
    expect(thankDue({ ...b, thanked: 40 }, 45)).toBe(false);
    // 다음 해 생일에 또 선물 → 또 편지
    expect(thankDue({ ...b, bday: 40 + DAYS_PER_YEAR, thanked: 40 }, 41 + DAYS_PER_YEAR)).toBe(
      true,
    );
    expect(cleanResidentBonds({ solip: { ...b, thanked: 40 } }).solip?.thanked).toBe(40);
    expect(cleanResidentBonds({ solip: { ...b, thanked: 'x' } }).solip?.thanked).toBeUndefined();
  });

  it('생일 잔치: 다른 주민은 그날 잔치 이야기 (생일인 주민은 생일 말)', () => {
    const [solip, mulgyeol] = [RESIDENTS[0]!, RESIDENTS[1]!];
    const d = dayOf(0, solip.birthday.day);
    expect(birthdaysOn(d).map((r) => r.id)).toEqual([solip.id]);
    expect(birthdaysOn(d + 1)).toEqual([]);
    const ctx = {
      helpedToday: false,
      festivalActive: true,
      sameField: false,
      partyFor: solip.name,
    };
    for (const day of [0, 1, 2, 3])
      expect(residentLineFor(mulgyeol, undefined, day, 'spring', 'sunny', ctx)).toContain(
        solip.name,
      );
    // 부탁을 들어준 날엔 고맙다는 말이 먼저
    expect(
      residentLineFor(mulgyeol, undefined, 0, 'spring', 'sunny', { ...ctx, helpedToday: true }),
    ).not.toContain(solip.name);
  });
});

describe('하트 선물 기록', () => {
  it('친밀도가 낮아져도 받은 하트 선물 수는 그대로 (같은 선물을 다시 받지 않음)', () => {
    expect(cleanResidentBonds({ solip: { points: 0, talkDay: 1, gifted: 3 } }).solip?.gifted).toBe(
      3,
    );
  });
});
