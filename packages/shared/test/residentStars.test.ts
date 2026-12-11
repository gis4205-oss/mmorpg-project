import { describe, expect, it } from 'vitest';
import {
  CONSTELLATIONS,
  RESIDENT_CONSTELLATIONS,
  RESIDENT_STAR_TITLE,
  RESIDENTS,
  STAR_REWARD,
  allResidentStars,
  anyConstellationById,
  cleanCollection,
  cleanResidentBonds,
  emptySkills,
  itemById,
  itemSources,
  pendingResidentStar,
  playerTitle,
  recordStar,
  residentStarRewardDue,
  residentStarStep,
  residentStarTalk,
  starCount,
  starRewardDue,
  stargazeProblem,
  RESIDENT_STAR_REWARD,
  type Collection,
} from '../src/index.ts';

const bond = (hearts: number, extra: object = {}) => ({
  points: hearts * 100,
  talkDay: -1,
  gifted: hearts,
  ...extra,
});

describe('주민 별자리', () => {
  it('주민 다섯마다 하나, 겨울 별자리와 id가 안 겹치고 선이 별 번호 안', () => {
    expect(RESIDENT_CONSTELLATIONS.map((c) => c.resident).sort()).toEqual(
      RESIDENTS.map((r) => r.id).sort(),
    );
    for (const c of RESIDENT_CONSTELLATIONS) {
      expect(CONSTELLATIONS.some((b) => b.id === c.id)).toBe(false);
      expect(anyConstellationById(c.id)).toBe(c);
      for (const [a, b] of c.lines) {
        expect(c.stars[a]).toBeDefined();
        expect(c.stars[b]).toBeDefined();
      }
      for (const [x, y] of c.stars) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(100);
      }
    }
    expect(itemById(RESIDENT_STAR_REWARD)?.name).toBe('이웃별 병');
    expect(itemSources(RESIDENT_STAR_REWARD).join()).toContain('등대언덕');
  });

  it('하트 4에 알려 주고, 본 뒤 반가운 말 한 번, 그 뒤엔 가끔 별 이야기', () => {
    const con = RESIDENT_CONSTELLATIONS[0]!;
    const id = con.resident;
    expect(residentStarStep(id, bond(3), {})).toBeNull();
    expect(residentStarStep(id, bond(4), {})).toEqual({ kind: 'told', line: con.toldLine });
    expect(residentStarStep(id, bond(4, { starTold: 3 }), {})).toBeNull();
    const seen = { [con.id]: 1 };
    expect(residentStarStep(id, bond(4, { starTold: 3 }), seen)).toEqual({
      kind: 'seen',
      line: con.seenLines[0],
    });
    expect(residentStarStep(id, bond(4, { starTold: 3, starSaid: true }), seen)).toBeNull();
    expect(residentStarTalk(id, bond(4, { starTold: 3 }), seen)).toBeUndefined();
    expect(residentStarTalk(id, bond(4, { starTold: 3, starSaid: true }), seen)).toBe(
      con.seenLines[1],
    );
    expect(residentStarStep('nobody', bond(5), {})).toBeNull();
  });

  it('알려 받은 못 본 별자리가 있으면 계절과 상관없이 봄 (주민 차례대로)', () => {
    const [a, b] = RESIDENT_CONSTELLATIONS;
    const bonds = {
      [b!.resident]: bond(4, { starTold: 1 }),
      [a!.resident]: bond(4, { starTold: 2 }),
    };
    expect(pendingResidentStar(bonds, {})?.id).toBe(a!.id);
    expect(pendingResidentStar(bonds, { [a!.id]: 1 })?.id).toBe(b!.id);
    expect(pendingResidentStar(bonds, { [a!.id]: 1, [b!.id]: 1 })).toBeUndefined();
    const autumnNight = { season: 'autumn' as const, isNight: true };
    expect(stargazeProblem(autumnNight, 'sunny')).toContain('겨울');
    expect(stargazeProblem(autumnNight, 'sunny', true)).toBeNull();
    expect(stargazeProblem(autumnNight, 'rain', true)).toContain('구름');
    expect(stargazeProblem({ season: 'autumn', isNight: false }, 'sunny', true)).toContain('밤');
  });

  it('주민 별자리는 망원경 수에 안 셈, 다섯이면 이웃별 병·칭호, 저장 정리', () => {
    const c: Collection = { found: {}, rewarded: 0, filled: true };
    for (const con of RESIDENT_CONSTELLATIONS) expect(recordStar(c, con.id, 5)).toBe(true);
    expect(recordStar(c, 'nope', 5)).toBe(false);
    expect(starCount(c)).toBe(0);
    expect(starRewardDue(c)).toBe(false);
    expect(allResidentStars(c.stars)).toBe(true);
    expect(residentStarRewardDue(c)).toBe(true);
    expect(residentStarRewardDue({ ...c, residentStarsRewarded: true })).toBe(false);
    expect(
      playerTitle(emptySkills(), undefined, undefined, undefined, undefined, undefined, c.stars),
    ).toBe(RESIDENT_STAR_TITLE);
    const cleaned = cleanCollection({
      ...c,
      residentStarsRewarded: true,
      stars: { ...c.stars, x: 1 },
    });
    expect(Object.keys(cleaned.stars ?? {}).sort()).toEqual(
      RESIDENT_CONSTELLATIONS.map((r) => r.id).sort(),
    );
    expect(cleaned.residentStarsRewarded).toBe(true);
    expect(STAR_REWARD).not.toBe(RESIDENT_STAR_REWARD);
    expect(
      cleanResidentBonds({ bori: { ...bond(4), starTold: 7, starSaid: true } }).bori,
    ).toMatchObject({ starTold: 7, starSaid: true });
    expect(
      cleanResidentBonds({ bori: { ...bond(4), starTold: 'x', starSaid: 1 } }).bori,
    ).not.toHaveProperty('starTold');
  });
});
