// 비 오는 날 우산 산책 (rainWalk.ts)
import { describe, expect, it } from 'vitest';
import {
  MAP_DATA,
  RAIN_WALKERS,
  RAIN_WALK_ROUTE,
  RESIDENTS,
  RESIDENT_SCHEDULES,
  RESIDENT_TOPICS,
  TILE,
  WALK_MIN_MOVE,
  cleanResidentBonds,
  nextRainWalkStop,
  walkTogetherProblem,
  mapLayer,
  rainWalkStop,
  rainWalkTime,
  residentActivity,
  residentAnchor,
  residentLineFor,
  spawnSpots,
} from '../src/index.ts';

describe('비 오는 날 우산 산책', () => {
  it('비 오는 낮 11~17시에만 (눈·아침·저녁은 처마 밑)', () => {
    expect(rainWalkTime(11, 'rain')).toBe(true);
    expect(rainWalkTime(16, 'rain')).toBe(true);
    expect(rainWalkTime(17, 'rain')).toBe(false);
    expect(rainWalkTime(9, 'rain')).toBe(false);
    expect(rainWalkTime(13, 'snow')).toBe(false);
    expect(rainWalkTime(13, 'sunny')).toBe(false);
    expect(residentAnchor('solip', 13, 'snow')).toEqual(RESIDENT_SCHEDULES.solip!.wet);
    expect(residentAnchor('solip', 9, 'rain')).toEqual(RESIDENT_SCHEDULES.solip!.wet);
    // 산책하지 않는 주민은 그대로 처마 밑
    expect(rainWalkStop('bori', 13, 'rain')).toBeUndefined();
    expect(residentAnchor('bori', 13, 'rain')).toEqual(RESIDENT_SCHEDULES.bori!.wet);
  });

  it('한 시간마다 다음 자리로 마을 한 바퀴, 둘은 늘 다른 자리', () => {
    for (const id of Object.keys(RAIN_WALKERS)) {
      const seen = new Set<string>();
      for (let h = 11; h < 17; h++) {
        const stop = rainWalkStop(id, h, 'rain')!;
        expect(residentAnchor(id, h, 'rain')).toEqual(stop.stand);
        expect(residentActivity(id, h, 'rain')).toBeNull();
        seen.add(`${stop.stand.x},${stop.stand.y}`);
      }
      expect(seen.size).toBe(RAIN_WALK_ROUTE.length);
    }
    for (let h = 11; h < 17; h++)
      expect(rainWalkStop('solip', h, 'rain')).not.toEqual(rainWalkStop('morak', h, 'rain'));
  });

  it('서는 자리는 주민이 설 수 있는 칸, 웅덩이는 바로 옆 길 칸', () => {
    const map = MAP_DATA.town;
    const ground = mapLayer(map, 'ground').data ?? [];
    const decor = mapLayer(map, 'decor').data ?? [];
    const spots = new Set(spawnSpots('town').map((p) => `${p.x},${p.y}`));
    for (const s of RAIN_WALK_ROUTE) {
      expect(spots.has(`${s.stand.x},${s.stand.y}`), JSON.stringify(s)).toBe(true);
      expect(ground[s.puddle.y * map.width + s.puddle.x]).toBe(TILE.PATH);
      expect(decor[s.puddle.y * map.width + s.puddle.x] ?? 0).toBe(0);
      expect(Math.abs(s.stand.x - s.puddle.x) + Math.abs(s.stand.y - s.puddle.y)).toBe(1);
    }
  });

  it('이어지는 두 자리는 4칸 이상 떨어짐 (주민이 한 칸 배회해도 곁에서 따라가면 WALK_MIN_MOVE를 넘게)', () => {
    RAIN_WALK_ROUTE.forEach((s, i) => {
      const n = RAIN_WALK_ROUTE[(i + 1) % RAIN_WALK_ROUTE.length]!;
      const far = Math.max(Math.abs(s.stand.x - n.stand.x), Math.abs(s.stand.y - n.stand.y));
      expect(far, JSON.stringify([s.stand, n.stand])).toBeGreaterThanOrEqual(WALK_MIN_MOVE + 2);
    });
  });

  it('산책하는 주민은 산책 이야기 (시세 단서와 시마다 번갈아), 다른 주민은 없음', () => {
    const base = { helpedToday: false, festivalActive: false, sameField: false };
    for (const def of RESIDENTS) {
      const t = RESIDENT_TOPICS[def.id]!;
      if (!(def.id in RAIN_WALKERS)) {
        expect(t.rainWalk).toBeUndefined();
        continue;
      }
      expect(t.rainWalk!.length).toBeGreaterThan(10);
      expect(
        residentLineFor(def, undefined, 3, 'spring', 'rain', { ...base, rainWalk: true, hour: 12 }),
      ).toBe(t.rainWalk);
      expect(
        residentLineFor(def, undefined, 3, 'spring', 'rain', {
          ...base,
          rainWalk: true,
          hour: 13,
          marketHint: '내일',
        }),
      ).toBe('내일');
    }
  });

  it('비 오는 축제 날엔 산책 이야기와 축제 이야기를 시마다 번갈아', () => {
    const base = { helpedToday: false, festivalActive: true, sameField: false, rainWalk: true };
    for (const def of RESIDENTS) {
      const t = RESIDENT_TOPICS[def.id]!;
      if (!t.rainWalk) continue;
      expect(residentLineFor(def, undefined, 3, 'spring', 'rain', { ...base, hour: 12 })).toBe(
        t.rainWalk,
      );
      expect(residentLineFor(def, undefined, 3, 'spring', 'rain', { ...base, hour: 13 })).toBe(
        t.festival,
      );
    }
  });

  it('함께 걷기: 산책 시간·하루 한 번·다음 자리가 있을 때만, 걷자는 말·고맙다는 말은 산책하는 주민만', () => {
    expect(walkTogetherProblem('solip', 12, 'rain', undefined, 5)).toBeNull();
    expect(walkTogetherProblem('solip', 12, 'rain', 4, 5)).toBeNull();
    expect(walkTogetherProblem('solip', 12, 'rain', 5, 5)).toContain('벌써');
    expect(walkTogetherProblem('solip', 16, 'rain', undefined, 5)).toContain('마지막');
    expect(walkTogetherProblem('solip', 12, 'snow', undefined, 5)).not.toBeNull();
    expect(walkTogetherProblem('bori', 12, 'rain', undefined, 5)).not.toBeNull();
    expect(nextRainWalkStop('solip', 12, 'rain')).toEqual(rainWalkStop('solip', 13, 'rain'));
    for (const def of RESIDENTS) {
      const t = RESIDENT_TOPICS[def.id]!;
      const walks = def.id in RAIN_WALKERS;
      expect(!!t.walkAsk).toBe(walks);
      expect(!!t.walkThanks).toBe(walks);
    }
    // 저장한 날짜는 다시 읽어도 그대로, 이상한 값은 버림
    expect(
      cleanResidentBonds({ solip: { points: 10, talkDay: 1, gifted: 0, walkDay: 7 } }).solip,
    ).toMatchObject({ walkDay: 7 });
    expect(
      cleanResidentBonds({ solip: { points: 10, talkDay: 1, gifted: 0, walkDay: 'x' } }).solip
        ?.walkDay,
    ).toBeUndefined();
  });
});
