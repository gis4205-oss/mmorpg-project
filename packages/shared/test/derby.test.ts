import { describe, expect, it } from 'vitest';
import {
  DERBY_DAY,
  DERBY_FROM,
  DERBY_MAX,
  DERBY_TO,
  derbyHudLine,
  derbyOn,
  derbyOver,
  derbyPoints,
  derbyPrize,
  derbyLetter,
  cleanDerbyRecord,
  lastDerbyDay,
  recordDerby,
  derbyRanking,
  derbyScore,
  fishById,
  isDerbyDay,
  seasonCalendar,
} from '../src/index.ts';

/** 계절(0 봄 1 여름 2 가을 3 겨울)의 날 → 게임 날짜 */
const at = (season: number, day: number) => season * 28 + day - 1;

describe('마을 낚시 대회', () => {
  it('여름·가을 16일 8~18시만', () => {
    expect(isDerbyDay(at(1, DERBY_DAY))).toBe(true);
    expect(isDerbyDay(at(2, DERBY_DAY))).toBe(true);
    expect(isDerbyDay(at(0, DERBY_DAY))).toBe(false);
    expect(isDerbyDay(at(3, DERBY_DAY))).toBe(false);
    expect(isDerbyDay(at(1 + 4, DERBY_DAY))).toBe(true);
    expect(derbyOn(at(1, DERBY_DAY), DERBY_FROM)).toBe(true);
    expect(derbyOn(at(1, DERBY_DAY), DERBY_FROM - 1)).toBe(false);
    expect(derbyOn(at(1, DERBY_DAY), DERBY_TO)).toBe(false);
    const d = at(1, DERBY_DAY);
    expect(derbyOver(d, d, DERBY_TO - 1)).toBe(false);
    expect(derbyOver(d, d, DERBY_TO)).toBe(true);
    expect(derbyOver(d, d + 1, 6)).toBe(true);
  });

  it('점수는 그 물고기 크기 범위의 자리 (작은 물고기도 똑같이)', () => {
    const [lo, hi] = fishById('crucian')!.size;
    expect(derbyScore('crucian', lo)).toBe(0);
    expect(derbyScore('crucian', hi)).toBe(DERBY_MAX);
    expect(derbyScore('crucian', (lo + hi) / 2)).toBe(500);
    expect(derbyScore('crucian', hi + 5)).toBe(DERBY_MAX);
    expect(derbyScore('nope', 50)).toBe(0);
    const [clo, chi] = fishById('carp')!.size;
    expect(derbyScore('carp', (clo + chi) / 2)).toBe(derbyScore('crucian', (lo + hi) / 2));
    expect(derbyPoints(874)).toBe('87.4점');
  });

  it('순위: 높은 점수부터, 같은 점수는 먼저 낚은 사람 (등수 안 겹침), 0점도 참가', () => {
    const r = derbyRanking([
      { name: '다', score: 500, at: 10 },
      { name: '가', score: 900, at: 30 },
      { name: '나', score: 500, at: 20 },
      { name: '라', score: 0, at: 5 },
    ]);
    expect(r.map((e) => [e.name, e.rank])).toEqual([
      ['가', 1],
      ['다', 2],
      ['나', 3],
      ['라', 4],
    ]);
    expect(derbyPrize(1)).toBeGreaterThan(derbyPrize(2));
    expect(derbyPrize(4)).toBe(0);
  });

  it('기록: 그날 더 좋은 점수만 바뀜 (같은 점수는 먼저 것), 다른 날이면 새로', () => {
    const d = at(1, DERBY_DAY);
    const first = recordDerby(undefined, d, 'crucian', 20, 100, true);
    expect(first.improved).toBe(true);
    expect(recordDerby(first.rec, d, 'crucian', 20, 200, true)).toEqual({
      rec: first.rec,
      improved: false,
    });
    expect(recordDerby(first.rec, d, 'crucian', 25, 300, false).rec).toMatchObject({
      cm: 25,
      at: 300,
      ok: false,
    });
    expect(recordDerby(first.rec, d + 28, 'crucian', 1, 400, true).improved).toBe(true);
    expect(cleanDerbyRecord(JSON.parse(JSON.stringify(first.rec)))).toEqual(first.rec);
    expect(cleanDerbyRecord({ day: 1, score: 5000, fish: 'x', cm: 1, at: 1 })).toBeUndefined();
    expect(lastDerbyDay(d + 3)).toBe(d);
    expect(lastDerbyDay(at(2, DERBY_DAY))).toBe(at(2, DERBY_DAY));
    expect(lastDerbyDay(at(0, 1))).toBeNull();
  });

  it('편지: 상금 자격이 없으면 미끼', () => {
    expect(derbyLetter(1, 3, 900, false)).toContain('숙련도');
    expect(derbyLetter(1, 3, 900, true)).toContain('트로피');
  });

  it('HUD 한 줄: 시작 전 예고·대회 중 내 등수·끝나면 없음', () => {
    const entries = [
      { name: '가', score: 900 },
      { name: '나', score: 600 },
    ];
    const line = (hour: number, me?: string, day = true) =>
      derbyHudLine({ day, hour, entries, me, touch: false });
    expect(line(7)).toContain(`${DERBY_FROM}~${DERBY_TO}시`);
    expect(line(9, '나')).toContain('나 60.0점 (2등/2명)');
    expect(line(9, '나')).toContain('1등 가 90.0점');
    expect(line(9, '가')).not.toContain('1등 가');
    expect(line(9, '다')).toContain('겨뤄요');
    expect(line(DERBY_TO)).toBeNull();
    expect(line(9, '가', false)).toBeNull();
  });

  it('달력에 표시', () => {
    const cal = seasonCalendar(at(1, 1));
    expect(cal[DERBY_DAY - 1]!.marks.some((m) => m.kind === 'derby')).toBe(true);
    expect(seasonCalendar(at(0, 1))[DERBY_DAY - 1]!.marks.some((m) => m.kind === 'derby')).toBe(
      false,
    );
  });
});
