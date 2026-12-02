// 운영자 대시보드 상태 기록: 최근 것만 남기고, console.error 수를 셈
import { describe, expect, it } from 'vitest';
import { StatsHistory, countErrors, errorCounter } from '../src/stats.ts';

const sample = (online: number) => ({ online, cpuPct: 1, rssMb: 100, lagP99Ms: 2, lagMaxMs: 3 });

describe('상태 기록', () => {
  it('정한 개수만 남기고 오래된 것부터 버림', () => {
    const h = new StatsHistory(3);
    for (let i = 1; i <= 5; i++) h.push(sample(i), i * 1000);
    expect(h.samples().map((s) => [s.online, s.at])).toEqual([
      [3, 3000],
      [4, 4000],
      [5, 5000],
    ]);
  });

  it('console.error를 셈 (두 번 감싸도 한 번만), 마지막 내용 기억', () => {
    const real = console.error;
    console.error = () => {};
    try {
      countErrors();
      countErrors();
      const before = errorCounter.count;
      console.error('[save] 실패', new Error('x'));
      expect(errorCounter.count).toBe(before + 1);
      expect(errorCounter.last).toBe('[save] 실패');
    } finally {
      console.error = real;
    }
  });
});
