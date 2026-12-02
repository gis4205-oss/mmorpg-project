// 운영자 골드 흐름 보기: 날짜별 들어옴·나감·순증가, 이유별 합계
import { describe, expect, it } from 'vitest';
import { formatSummary, summarizeGold } from '../src/economyReport.ts';

describe('골드 흐름', () => {
  it('날짜별로 이유를 합치고, 들어옴·나감·순증가를 셈 (날짜 순, 큰 이유 먼저)', () => {
    const days = summarizeGold([
      { day: '2026-12-09', reason: 'buy', delta: -300 },
      { day: '2026-12-08', reason: 'sell', delta: 500 },
      { day: '2026-12-08', reason: 'buy', delta: -120 },
      { day: '2026-12-08', reason: 'sell', delta: 250 },
      { day: '2026-12-09', reason: 'upgrade', delta: -2500 },
      { day: '2026-12-09', reason: 'ship', delta: 900 },
    ]);
    expect(days.map((d) => d.day)).toEqual(['2026-12-08', '2026-12-09']);
    expect(days[0]).toMatchObject({ in: 750, out: -120, net: 630 });
    expect(days[1]!.reasons.map((r) => r.reason)).toEqual(['upgrade', 'ship', 'buy']);
    expect(days[1]).toMatchObject({ in: 900, out: -2800, net: -1900 });
    expect(formatSummary(days)[1]).toBe(
      '2026-12-09  +900 / -2,800 = -1,900  (upgrade -2,500, ship +900, buy -300)',
    );
  });
});
