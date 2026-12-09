import { describe, expect, it } from 'vitest';
import {
  COLLECTIBLES,
  COLLECTION_MILESTONES,
  claimMilestones,
  cleanCollection,
  collectionTab,
  discover,
  emptyCollection,
  isCollectible,
  foundCount,
  itemById,
  nextMilestone,
} from '../src/index.ts';

describe('도감', () => {
  it('예전 꽃다발(더 구할 수 없음)은 도감에 없고, 모은 수에도 세지 않음', () => {
    expect(isCollectible('bouquet')).toBe(false);
    expect(isCollectible('bouquet_red')).toBe(true);
    const c = emptyCollection();
    c.found = { bouquet: 1, bouquet_red: 1 };
    expect(foundCount(c)).toBe(1);
  });

  it('물고기·채집물·작물·요리만 실림 (도구·씨앗·꾸미기는 없음)', () => {
    expect(isCollectible('wild_berry')).toBe(true);
    expect(isCollectible('rainbow_feather')).toBe(true);
    expect(isCollectible('hoe')).toBe(false);
    for (const i of COLLECTIBLES) expect(collectionTab(i)).not.toBeNull();
    expect(collectionTab(itemById('hoe'))).toBeNull();
  });

  it('보상은 점점 많이 모아야 하고, 마지막은 전부', () => {
    for (let i = 1; i < COLLECTION_MILESTONES.length; i++)
      expect(COLLECTION_MILESTONES[i]!.count).toBeGreaterThan(COLLECTION_MILESTONES[i - 1]!.count);
    expect(COLLECTION_MILESTONES.at(-1)!.count).toBe(COLLECTIBLES.length);
  });

  it('처음 얻은 것만 기록, 시각은 처음 그대로', () => {
    const c = emptyCollection();
    expect(discover(c, ['wild_berry', 'hoe', 'wild_berry'], 5)).toEqual(['wild_berry']);
    expect(discover(c, ['wild_berry'], 9)).toEqual([]);
    expect(c.found).toEqual({ wild_berry: 5 });
  });

  it('보상은 한 번씩, 여러 개가 한꺼번에 닿을 수도', () => {
    const c = emptyCollection();
    discover(
      c,
      COLLECTIBLES.slice(0, COLLECTION_MILESTONES[1]!.count).map((i) => i.id),
      1,
    );
    expect(claimMilestones(c)).toEqual(COLLECTION_MILESTONES.slice(0, 2));
    expect(claimMilestones(c)).toEqual([]);
    expect(nextMilestone(c)).toEqual(COLLECTION_MILESTONES[2]);
  });

  it('DB 값 정리: 모르는 아이템·이상한 값은 버림', () => {
    expect(cleanCollection(null)).toEqual(emptyCollection());
    expect(
      cleanCollection({ found: { wild_berry: 3, hoe: 1, nope: 2, carp: 'x' }, rewarded: 99 }),
    ).toEqual({
      found: { wild_berry: 3 },
      rewarded: COLLECTION_MILESTONES.length,
      filled: false,
    });
  });
});
