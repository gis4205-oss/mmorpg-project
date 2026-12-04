// 눈사람: 눈 오는 날 눈덩이 → 작업대에서 눈사람 (겨울에만 세움, 꾸밈 3가지, 겨울이 지나면 녹은 모습)
import { describe, expect, it } from 'vitest';
import {
  DECOR_BLOCKS,
  DECOR_POINTS,
  RECIPES,
  SNOWMAN_STYLES,
  canTurn,
  decorAllowed,
  islandRating,
  itemById,
  nextRot,
  placeProblem,
  snowmanFrame,
} from '../src/index.ts';

const base = {
  mapBlocked: false,
  water: false,
  reserved: false,
  tilled: false,
  occupied: false,
  someoneThere: false,
  count: 0,
};

describe('눈사람', () => {
  it('눈덩이·눈사람 아이템, 작업대 레시피 (눈덩이 3 + 나뭇가지 2)', () => {
    expect(itemById('snowball')?.kind).toBe('craft');
    expect(itemById('snowman')?.kind).toBe('decor');
    // 기력만 있으면 끝없이 나오니 팔 수 없음 (서버 판매·출하는 sellPrice가 없으면 거절)
    expect(itemById('snowball')?.sellPrice).toBeFalsy();
    expect(itemById('snowman')?.sellPrice).toBeFalsy();
    const r = RECIPES.find((x) => x.id === 'snowman')!;
    expect(r.station).toBe('craft');
    expect(r.options[0]).toEqual([
      { itemId: 'snowball', quantity: 3 },
      { itemId: 'twig', quantity: 2 },
    ]);
  });

  it('섬 밖에만, 막힘, 겨울에만 세움', () => {
    expect(decorAllowed('snowman', 'farm')).toBe(true);
    expect(decorAllowed('snowman', 'house')).toBe(false);
    expect(DECOR_BLOCKS.snowman).toBe(true);
    expect(placeProblem({ ...base, notWinter: true })).toContain('겨울에만');
    expect(placeProblem(base)).toBeNull();
  });

  it('꾸밈 3가지 (돌리기), 겨울이 지나면 녹은 그림', () => {
    expect(canTurn('snowman')).toBe(true);
    expect(SNOWMAN_STYLES).toHaveLength(3);
    expect([0, 1, 2].map((r) => nextRot('snowman', r))).toEqual([1, 2, 0]);
    expect([0, 1, 2].map((r) => snowmanFrame(r, 'winter'))).toEqual([30, 31, 32]);
    expect(snowmanFrame(undefined, 'winter')).toBe(30);
    expect(snowmanFrame(2, 'spring')).toBe(33);
  });

  it('거저 만드는 눈사람은 섬 별점에 들지 않음', () => {
    expect(DECOR_POINTS.snowman).toBe(0);
    const many = Array.from({ length: 50 }, () => ({ kind: 'snowman' }));
    expect(islandRating(many, 0).points).toBe(0);
  });
});
