// 주민 하루 일과: 시간대 자리로 걸어가서 그 근처를 돌아다님
import { describe, expect, it } from 'vitest';
import {
  RESIDENTS,
  RESIDENT_SCHEDULES,
  distanceField,
  mapInfo,
  nearestSpot,
  reachableFrom,
  residentAnchor,
  residentPeriod,
  spawnSpots,
  stepToward,
} from '../src/index.ts';

const spots = spawnSpots('town');
const walkable = new Set(spots.map((p) => `${p.x},${p.y}`));
const spawn = mapInfo('town').spawn;

describe('주민 하루 일과', () => {
  it('시간대: 06 아침, 11 낮, 17 저녁, 21 밤 (자정 넘어 06 전까지 밤)', () => {
    expect([5, 6, 10, 11, 16, 17, 20, 21, 0].map(residentPeriod)).toEqual([
      'night',
      'morning',
      'morning',
      'day',
      'day',
      'evening',
      'evening',
      'night',
      'night',
    ]);
  });

  it('주민 4명 모두 일과가 있고, 비·눈 오는 낮엔 처마 밑(밤엔 그대로 집)', () => {
    for (const r of RESIDENTS) expect(RESIDENT_SCHEDULES[r.id], r.id).toBeDefined();
    expect(residentAnchor('bori', 12, 'rain')).toEqual(RESIDENT_SCHEDULES.bori!.wet);
    expect(residentAnchor('bori', 12, 'wind')).toEqual(RESIDENT_SCHEDULES.bori!.day);
    expect(residentAnchor('bori', 23, 'snow')).toEqual(RESIDENT_SCHEDULES.bori!.night);
    expect(residentAnchor('nobody', 12, 'sunny')).toBeUndefined();
  });

  it('모든 자리가 마을 시작 지점에서 걸어서 닿는 칸 바로 옆 (2칸 안)', () => {
    const reach = reachableFrom(spots, { x: spawn.tileX, y: spawn.tileY });
    expect(reach.length).toBeGreaterThan(500);
    for (const [id, s] of Object.entries(RESIDENT_SCHEDULES))
      for (const [period, at] of Object.entries(s)) {
        const spot = nearestSpot(reach, at)!;
        expect(
          Math.abs(spot.x - at.x) + Math.abs(spot.y - at.y),
          `${id} ${period}`,
        ).toBeLessThanOrEqual(2);
      }
  });

  it('한 칸씩 다가가서 결국 도착, 막힌 칸은 피해 감', () => {
    const target = nearestSpot(spots, RESIDENT_SCHEDULES.mulgyeol!.day)!;
    const field = distanceField(walkable, target);
    let at = nearestSpot(spots, RESIDENT_SCHEDULES.solip!.night)!;
    const start = field.get(`${at.x},${at.y}`)!;
    for (let i = 0; i < start; i++) {
      const next = stepToward(at, field, () => false);
      expect(field.get(`${next.x},${next.y}`)).toBe(field.get(`${at.x},${at.y}`)! - 1);
      at = next;
    }
    expect(at).toEqual(target);
    // 다음 칸이 모두 막혔으면 그대로
    const stuck = stepToward({ x: target.x + 2, y: target.y }, field, () => true);
    expect(stuck).toEqual({ x: target.x + 2, y: target.y });
  });
});
