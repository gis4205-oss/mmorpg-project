// 아이템 id가 바뀌어도 저장된 것이 사라지지 않음 (saveData.ts ITEM_ID_RENAMES)
import { describe, expect, it, vi } from 'vitest';

// 테스트용 바뀐 id: 옛 이름 → 지금 있는 아이템
vi.mock('../src/saveData.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/saveData.ts')>();
  const renames = {
    test_log: 'test_log2',
    test_log2: 'wood',
    test_bar: 'copper_bar',
    test_ore: 'copper_ore',
  };
  return {
    ...real,
    ITEM_ID_RENAMES: renames,
    renameItemId: (id: string, map: Readonly<Record<string, string>> = renames) =>
      real.renameItemId(id, map),
  };
});

const { renameItemId } = await import('../src/saveData.ts');
const { cleanChest } = await import('../src/decor.ts');
const { cleanSmelting } = await import('../src/smelting.ts');
const { cleanBag } = await import('../src/bag.ts');
const { cleanRequestProgress } = await import('../src/requests.ts');

describe('아이템 id 바뀜', () => {
  it('여러 번 바뀌어도 끝까지, 고리가 있어도 멈춤', () => {
    expect(renameItemId('test_log')).toBe('wood');
    expect(renameItemId('wood')).toBe('wood');
    expect(renameItemId('a', { a: 'b', b: 'a' })).toMatch(/^[ab]$/);
  });

  it('상자 안 옛 id는 새 id로 (지워지지 않음)', () => {
    const chest = cleanChest([
      { itemId: 'test_log', quantity: 7 },
      { itemId: 'nope', quantity: 1 },
    ]);
    expect(chest[0]).toEqual({ itemId: 'wood', quantity: 7 });
    expect(chest[1]).toBeNull();
  });

  it('화로·가방 의뢰·주민 부탁도', () => {
    expect(cleanSmelting([{ itemId: 'test_bar', quantity: 2, readyDay: 5 }])).toEqual([
      { itemId: 'copper_bar', quantity: 2, readyDay: 5 },
    ]);
    // 옛 id와 새 id로 따로 낸 것은 합침
    expect(cleanBag({ size: 24, progress: { test_ore: 3, copper_ore: 2 } }).progress).toEqual({
      copper_ore: 5,
    });
    const r = cleanRequestProgress({
      day: 3,
      list: [{ itemId: 'test_log', quantity: 2, reward: 10, kind: 'forage' }],
      done: [0],
    });
    expect(r.list.map((x) => x.itemId)).toEqual(['wood']);
    expect(r.done).toEqual([0]);
  });
});
