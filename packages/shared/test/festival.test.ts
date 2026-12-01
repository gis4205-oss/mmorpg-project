import { describe, expect, it } from 'vitest';
import {
  FESTIVAL_PARTICIPATION,
  FESTIVAL_PRIZES,
  cleanFestivalState,
  festivalPrize,
  festivalProblem,
  festivalRanking,
  festivalScore,
  isFestivalActive,
  itemById,
} from '../src/index.ts';

describe('마을 축제', () => {
  it('주제에 맞는 것만 점수(판매가), 아니면 0', () => {
    expect(festivalScore('pumpkin', 'crop')).toBe(itemById('pumpkin')!.sellPrice);
    expect(festivalScore('carp', 'crop')).toBe(0);
    expect(festivalScore('carp', 'fish')).toBe(itemById('carp')!.sellPrice);
    expect(festivalScore('hoe', 'any')).toBe(0);
    expect(festivalScore('wild_berry', 'any')).toBeGreaterThan(0);
  });

  it('순위: 점수 높은 순, 같으면 먼저 낸 순, 상금', () => {
    const e = (name: string, score: number, at: number) => ({
      characterId: name,
      name,
      itemId: 'x',
      score,
      at,
    });
    expect(
      festivalRanking([e('a', 50, 1), e('b', 90, 3), e('c', 90, 2)]).map((x) => x.name),
    ).toEqual(['c', 'b', 'a']);
    expect(festivalPrize(0)).toBe(FESTIVAL_PRIZES[0] + FESTIVAL_PARTICIPATION);
    expect(festivalPrize(5)).toBe(FESTIVAL_PARTICIPATION);
  });

  it('기간·값 검사, 진행 중 판단', () => {
    const ok = { name: '봄 축제', theme: 'crop' as const, startsAt: 0, endsAt: 1000 };
    expect(festivalProblem(ok, 0)).toBeNull();
    expect(festivalProblem({ ...ok, endsAt: 4 * 86_400_000 }, 0)).toContain('3일');
    expect(festivalProblem({ ...ok, name: '' }, 0)).toContain('이름');
    expect(isFestivalActive({ ...ok, id: 'f' }, 500)).toBe(true);
    expect(isFestivalActive({ ...ok, id: 'f', endedAt: 400 }, 500)).toBe(false);
  });

  it('저장 값 정리', () => {
    expect(cleanFestivalState(null)).toEqual({ festival: null, entries: [] });
    const s = cleanFestivalState({
      festival: { id: 'f', name: '축제', theme: 'fish', startsAt: 1, endsAt: 2, settled: true },
      entries: [{ characterId: 'c', name: 'n', itemId: 'carp', score: 90, at: 1 }, { bad: 1 }],
    });
    expect(s.festival?.settled).toBe(true);
    expect(s.entries).toHaveLength(1);
  });
});
