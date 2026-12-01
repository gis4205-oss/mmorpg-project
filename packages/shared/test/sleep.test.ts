import { describe, expect, it } from 'vitest';
import { canSleepAt, sleepProblem } from '../src/index.ts';

const ok = { ownHouse: true, nearBed: true, hour: 22, slept: false };

describe('침대에서 자기', () => {
  it('밤 8시부터 아침 6시 전까지', () => {
    expect([19, 20, 23, 0, 5, 6].map(canSleepAt)).toEqual([false, true, true, true, true, false]);
  });
  it('내 집, 침대 가까이, 밤, 오늘 밤 처음', () => {
    expect(sleepProblem(ok)).toBeNull();
    expect(sleepProblem({ ...ok, ownHouse: false })).toContain('내 집');
    expect(sleepProblem({ ...ok, nearBed: false })).toContain('침대');
    expect(sleepProblem({ ...ok, hour: 14 })).toContain('8시');
    expect(sleepProblem({ ...ok, slept: true })).toContain('이미');
  });
});
