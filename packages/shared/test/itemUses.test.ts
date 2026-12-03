// 가방 설명 카드: 아이템을 어디에 쓰는지 (itemUses.ts)
import { describe, expect, it } from 'vitest';
import { ITEMS, itemUses } from '../src/index.ts';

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
    expect(FRUIT_TREES.apple_tree!.fruit.autumn).toEqual({ itemId: 'apple', quantity: 3 });
    expect(FRUIT_TREES.apple_tree!.fruit.winter).toBeUndefined();
    expect(treeGrown({ kind: 'peach_tree', planted: 10 }, 16)).toBe(false);
    expect(treeGrown({ kind: 'peach_tree', planted: 10 }, 17)).toBe(true);
    expect(itemUses('chestnut_tree').some((s) => s.includes('가을 밤'))).toBe(true);
    expect(itemUses('apple').some((s) => s.includes('사과파이'))).toBe(true);
    expect(recipeById('peach_juice')?.output.itemId).toBe('peach_juice');
  });
});
