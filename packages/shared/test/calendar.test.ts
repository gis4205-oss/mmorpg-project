import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  PICNIC_DAY,
  calendarYear,
  seasonCalendar,
  upcomingEvents,
} from '../src/index.ts';

describe('이번 계절 달력', () => {
  it('28칸, 소풍·잎등 밤·축제가 제 날에', () => {
    // 1년차 가을 5일 (봄 0~27, 여름 28~55, 가을 56~83)
    const today = 2 * DAYS_PER_SEASON + 4;
    const cal = seasonCalendar(today);
    expect(cal).toHaveLength(DAYS_PER_SEASON);
    expect(cal[0]!.absoluteDay).toBe(2 * DAYS_PER_SEASON);
    expect(cal[PICNIC_DAY - 1]!.marks.some((m) => m.kind === 'picnic')).toBe(true);
    for (const d of [7, 14, 21, 28])
      expect(cal[d - 1]!.marks.some((m) => m.kind === 'leaf')).toBe(true);
    // 가을 수확제 22~28일
    expect(cal[21]!.marks.some((m) => m.kind === 'fest')).toBe(true);
    expect(cal[20]!.marks.some((m) => m.kind === 'fest')).toBe(false);
  });

  it('주민 생일은 그 계절 그 날에만', () => {
    // 솔잎 생일 봄 9일
    const spring = seasonCalendar(DAYS_PER_YEAR);
    expect(spring[8]!.marks.some((m) => m.kind === 'birthday' && m.text.includes('솔잎'))).toBe(
      true,
    );
    const summer = seasonCalendar(DAYS_PER_YEAR + DAYS_PER_SEASON);
    expect(summer[8]!.marks.some((m) => m.text.includes('솔잎'))).toBe(false);
  });

  it('새해 인사는 2년차 봄 1~3일에만', () => {
    expect(seasonCalendar(0)[0]!.marks.some((m) => m.kind === 'newyear')).toBe(false);
    const y2 = seasonCalendar(DAYS_PER_YEAR);
    expect(y2.slice(0, 3).every((c) => c.marks.some((m) => m.kind === 'newyear'))).toBe(true);
    expect(y2[3]!.marks.some((m) => m.kind === 'newyear')).toBe(false);
    expect(calendarYear(DAYS_PER_YEAR)).toBe(2);
  });

  it('다가오는 일: 오늘부터, 이어지는 축제는 한 줄', () => {
    const start = 2 * DAYS_PER_SEASON;
    const up = upcomingEvents(start + 22); // 가을 23일 (수확제 중)
    expect(up[0]).toMatchObject({ day: 23, inDays: 0 });
    expect(up.filter((e) => e.text.includes('수확제'))).toHaveLength(1);
    expect(up.every((e) => e.day >= 23)).toBe(true);
    // 계절 첫날: 수확제는 첫날(22일) 한 줄
    const all = upcomingEvents(start);
    expect(all.filter((e) => e.text.includes('수확제')).map((e) => e.day)).toEqual([22]);
  });

  it('오늘 칸은 서버 판정대로: 비로 미뤄진 소풍·계절 첫날로 넘어온 잎등 밤·오늘 젖은 날', () => {
    const start = 2 * DAYS_PER_SEASON;
    // 11일: 어제 비로 미뤄진 소풍이 오늘
    const moved = upcomingEvents(start + PICNIC_DAY, { picnic: true, leaf: false });
    expect(moved[0]).toMatchObject({ day: PICNIC_DAY + 1, inDays: 0 });
    expect(moved[0]!.text).toContain('계절 소풍');
    // 계절 1일: 지난 계절 28일 잎등 밤이 오늘로
    const first = seasonCalendar(start, { picnic: false, leaf: true });
    expect(first[0]!.marks.some((m) => m.kind === 'leaf' && m.icon === '🍃')).toBe(true);
    // 10일인데 비: 오늘 소풍은 쉼 표시
    const wet = seasonCalendar(start + PICNIC_DAY - 1, { picnic: false, leaf: false });
    expect(wet[PICNIC_DAY - 1]!.marks.find((m) => m.kind === 'picnic')?.icon).toBe('☂');
  });
});
