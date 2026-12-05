import { describe, expect, it } from 'vitest';
import {
  CONSTELLATIONS,
  DECOR_POINTS,
  STAR_REWARD,
  cleanCollection,
  constellationById,
  decorAllowed,
  emptyCollection,
  itemById,
  itemSources,
  mapInfo,
  nearStargazeSpot,
  recordStar,
  starCount,
  starRewardDue,
  stargazeProblem,
  tonightConstellation,
  type DecorKind,
  type Weather,
} from '../src/index.ts';

describe('별자리 보기', () => {
  it('별자리 여섯: id가 다르고, 별은 0~100 안, 선은 있는 별끼리', () => {
    expect(CONSTELLATIONS).toHaveLength(6);
    expect(new Set(CONSTELLATIONS.map((c) => c.id)).size).toBe(6);
    for (const c of CONSTELLATIONS) {
      expect(constellationById(c.id)).toBe(c);
      for (const [x, y] of c.stars) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(100);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(100);
      }
      for (const [a, b] of c.lines) {
        expect(c.stars[a]).toBeDefined();
        expect(c.stars[b]).toBeDefined();
      }
    }
  });

  it('밤마다 차례로 바뀌어 여섯 밤이면 한 바퀴 (음수 날도)', () => {
    const ids = [0, 1, 2, 3, 4, 5].map((d) => tonightConstellation(d).id);
    expect(new Set(ids).size).toBe(6);
    expect(tonightConstellation(6).id).toBe(ids[0]);
    expect(tonightConstellation(-1).id).toBe(ids[5]);
  });

  it('맑은 밤 수로 차례: 눈 오는 날은 넘어가지 않아 맑은 밤 여섯이면 다 봄', () => {
    const start = 28 * 3; // 겨울 1일
    const snowy = new Set([start + 1, start + 2, start + 4]);
    const w = (d: number): Weather => (snowy.has(d) ? 'snow' : 'sunny');
    const clearDays: number[] = [];
    for (let d = start; clearDays.length < 6; d++) if (!snowy.has(d)) clearDays.push(d);
    const ids = clearDays.map((d) => tonightConstellation(d, w).id);
    expect(new Set(ids).size).toBe(6);
    // 계절이 바뀌면 처음부터
    expect(tonightConstellation(start + 28, w).id).toBe(tonightConstellation(start, w).id);
  });

  it('겨울·밤·눈비 아님일 때만', () => {
    expect(stargazeProblem({ season: 'winter', isNight: true }, 'sunny')).toBeNull();
    expect(stargazeProblem({ season: 'winter', isNight: true }, 'wind')).toBeNull();
    expect(stargazeProblem({ season: 'autumn', isNight: true }, 'sunny')).toContain('겨울');
    expect(stargazeProblem({ season: 'winter', isNight: false }, 'sunny')).toContain('밤');
    expect(stargazeProblem({ season: 'winter', isNight: true }, 'snow')).toContain('구름');
    expect(stargazeProblem({ season: 'winter', isNight: true }, 'rain')).toContain('구름');
  });

  it('등대 아래에서 4칸 안', () => {
    const lh = mapInfo('hill').points.lighthouse!;
    expect(lh).toBeDefined();
    expect(nearStargazeSpot({ x: lh.tileX + 4, y: lh.tileY - 4 }, lh)).toBe(true);
    expect(nearStargazeSpot({ x: lh.tileX + 5, y: lh.tileY }, lh)).toBe(false);
    expect(nearStargazeSpot({ x: 0, y: 0 }, undefined)).toBe(false);
  });

  it('도감 기록·다 보면 망원경 (DB 값 정리)', () => {
    const c = emptyCollection();
    expect(recordStar(c, 'lantern', 5)).toBe(true);
    expect(recordStar(c, 'lantern', 6)).toBe(false);
    expect(recordStar(c, 'nope', 6)).toBe(false);
    expect(starCount(c)).toBe(1);
    expect(starRewardDue(c)).toBe(false);
    for (const con of CONSTELLATIONS) recordStar(c, con.id, 7);
    expect(starRewardDue(c)).toBe(true);
    c.starsRewarded = true;
    expect(starRewardDue(c)).toBe(false);
    const back = cleanCollection(
      JSON.parse(JSON.stringify({ ...c, stars: { ...c.stars, fake: 1, teapot: 'x' } })),
    );
    expect(back.stars?.lantern).toBe(5);
    expect(back.stars?.fake).toBeUndefined();
    expect(back.starsRewarded).toBe(true);
    expect(cleanCollection({ found: {} }).stars).toBeUndefined();
  });

  it('작은 망원경: 꾸미기, 집 안·밖 다, 팔 수 없음, 점수 6, 얻는 곳', () => {
    const def = itemById(STAR_REWARD)!;
    expect(def.kind).toBe('decor');
    expect(def.sellPrice).toBe(0);
    expect(decorAllowed(STAR_REWARD as DecorKind, 'farm')).toBe(true);
    expect(decorAllowed(STAR_REWARD as DecorKind, 'house')).toBe(true);
    expect(DECOR_POINTS[STAR_REWARD as DecorKind]).toBe(6);
    expect(itemSources(STAR_REWARD).join()).toContain('별자리');
  });
});
