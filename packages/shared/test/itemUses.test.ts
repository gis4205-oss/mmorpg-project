// 가방 설명 카드: 아이템을 어디에 쓰는지 (itemUses.ts)
import { describe, expect, it } from 'vitest';
import { ITEMS, grownTreeFrame, itemUses, treeFruitToday } from '../src/index.ts';

describe('itemUses', () => {
  it('종류마다 쓰는 곳이 나옴', () => {
    expect(itemUses('hoe')[0]).toContain('괭이');
    expect(itemUses('potato_seed')[0]).toMatch(/심기 · .+에만 · \d+일/);
    expect(itemUses('well')).toEqual(
      expect.arrayContaining([
        expect.stringContaining('내 농장(섬) 밖에 놓기'),
        '섬 별점 +9점 (처음 놓는 종류면 +4점 더)',
      ]),
    );
    expect(itemUses('iron_ore').some((s) => s.includes('화로'))).toBe(true);
    expect(itemUses('bag_ticket').some((s) => s.includes('귀속'))).toBe(true);
    expect(itemUses('nope')).toEqual([]);
  });

  it('모든 아이템에 적어도 한 줄', () => {
    for (const item of ITEMS) expect(itemUses(item.id).length, item.id).toBeGreaterThan(0);
  });
});

describe('열매나무', () => {
  it('묘목은 밖에만, 제철 열매·새 요리', async () => {
    const { FRUIT_TREES, decorAllowed, recipeById, treeGrown } = await import('../src/index.ts');
    expect(decorAllowed('apple_tree', 'farm')).toBe(true);
    expect(decorAllowed('apple_tree', 'house')).toBe(false);
    expect(FRUIT_TREES.apple_tree!.fruit.autumn).toEqual({ itemId: 'apple', quantity: 2 });
    expect(FRUIT_TREES.apple_tree!.fruit.winter).toBeUndefined();
    expect(treeGrown({ kind: 'peach_tree', planted: 10 }, 16)).toBe(false);
    expect(treeGrown({ kind: 'peach_tree', planted: 10 }, 17)).toBe(true);
    expect(itemUses('chestnut_tree').some((s) => s.includes('가을 밤'))).toBe(true);
    expect(itemUses('apple').some((s) => s.includes('사과파이'))).toBe(true);
    expect(recipeById('peach_juice')?.output.itemId).toBe('peach_juice');
  });
});

describe('날씨에 따른 열매', () => {
  it('바람 부는 날·비 온 다음 날 1개 더 (둘 다면 1개만), 제철이 아니면 없음', () => {
    expect(treeFruitToday('peach_tree', 'summer', 'sunny', 'sunny')).toEqual({
      itemId: 'peach',
      quantity: 2,
    });
    expect(treeFruitToday('peach_tree', 'summer', 'wind', 'sunny')).toMatchObject({
      quantity: 3,
      bonus: 'wind',
    });
    expect(treeFruitToday('peach_tree', 'summer', 'sunny', 'rain')).toMatchObject({
      quantity: 3,
      bonus: 'rain',
    });
    expect(treeFruitToday('peach_tree', 'summer', 'wind', 'rain')).toMatchObject({
      quantity: 3,
      bonus: 'wind',
    });
    expect(treeFruitToday('peach_tree', 'winter', 'wind', 'rain')).toBeNull();
  });
});

describe('봄 꽃·겨울 눈', () => {
  it('봄에 열매가 안 열리는 사과·밤나무는 봄에 꽃 그림, 다른 계절·복숭아는 그대로', () => {
    expect(grownTreeFrame('apple_tree', 'spring')).toBe(31);
    expect(grownTreeFrame('chestnut_tree', 'spring')).toBe(32);
    expect(grownTreeFrame('apple_tree', 'summer')).toBe(28);
    expect(grownTreeFrame('peach_tree', 'spring')).toBe(29);
  });
  it('겨울에 쉬는 사과·복숭아나무는 눈 그림, 겨울 열매가 있는 밤나무·어린 나무는 그대로', () => {
    expect(grownTreeFrame('apple_tree', 'winter')).toBe(33);
    expect(grownTreeFrame('peach_tree', 'winter')).toBe(33);
    expect(grownTreeFrame('chestnut_tree', 'winter')).toBe(30);
    expect(grownTreeFrame('young_tree', 'winter')).toBe(27);
  });
});
