// 눈 오는 아침 광장 눈 쓸기 (snowSweep.ts)
import { describe, expect, it } from 'vitest';
import {
  RESIDENTS,
  RESIDENT_SCHEDULES,
  RESIDENT_TOPICS,
  SNOW_SWEEPER,
  SNOW_SWEEP_SPOT,
  nearestSpot,
  residentActivity,
  residentAnchor,
  residentLineFor,
  snowSweepSpot,
  snowSweepTime,
  spawnSpots,
} from '../src/index.ts';

describe('눈 오는 아침 눈 쓸기', () => {
  it('눈 오는 7~10시에만, 모락만', () => {
    expect(snowSweepTime(7, 'snow')).toBe(true);
    expect(snowSweepTime(9, 'snow')).toBe(true);
    expect(snowSweepTime(10, 'snow')).toBe(false);
    expect(snowSweepTime(6, 'snow')).toBe(false);
    expect(snowSweepTime(8, 'rain')).toBe(false);
    expect(snowSweepSpot('bori', 8, 'snow')).toBeUndefined();
    expect(snowSweepSpot(SNOW_SWEEPER, 8, 'snow')).toEqual(SNOW_SWEEP_SPOT);
  });

  it('쓰는 동안 일과 자리는 광장, 하는 일은 빗자루 (돌아다니며 쓺) — 끝나면 처마 밑', () => {
    expect(residentAnchor('morak', 8, 'snow')).toEqual(SNOW_SWEEP_SPOT);
    expect(residentActivity('morak', 8, 'snow')).toBe('broom');
    expect(residentAnchor('morak', 10, 'snow')).toEqual(RESIDENT_SCHEDULES.morak!.wet);
    expect(residentActivity('morak', 10, 'snow')).not.toBe('broom');
    // 다른 주민은 그대로
    expect(residentActivity('bori', 8, 'snow')).not.toBe('broom');
    // 쓰는 자리 가까이에 설 수 있는 칸이 있음
    const spot = nearestSpot(spawnSpots('town'), SNOW_SWEEP_SPOT)!;
    expect(
      Math.abs(spot.x - SNOW_SWEEP_SPOT.x) + Math.abs(spot.y - SNOW_SWEEP_SPOT.y),
    ).toBeLessThanOrEqual(2);
  });

  it('쓰는 중에 말을 걸면 쓸기 이야기 (축제 날엔 시마다 번갈아)', () => {
    const def = RESIDENTS.find((r) => r.id === SNOW_SWEEPER)!;
    const t = RESIDENT_TOPICS[SNOW_SWEEPER]!;
    expect(t.sweep!.length).toBeGreaterThan(10);
    const base = { helpedToday: false, festivalActive: false, sameField: false, sweep: true };
    expect(residentLineFor(def, undefined, 3, 'winter', 'snow', { ...base, hour: 8 })).toBe(
      t.sweep,
    );
    const fest = { ...base, festivalActive: true };
    expect(residentLineFor(def, undefined, 3, 'winter', 'snow', { ...fest, hour: 8 })).toBe(
      t.sweep,
    );
    expect(residentLineFor(def, undefined, 3, 'winter', 'snow', { ...fest, hour: 9 })).toBe(
      t.festival,
    );
    // 다른 주민은 쓸기 이야기가 없음
    for (const r of RESIDENTS)
      if (r.id !== SNOW_SWEEPER) expect(RESIDENT_TOPICS[r.id]!.sweep).toBeUndefined();
  });
});
