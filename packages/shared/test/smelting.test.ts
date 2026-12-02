// 화로 제련: 광석 5 + 나무 2 → 다음 날 주괴 (GAME_DATA.md 9장)
import { describe, expect, it } from 'vitest';
import {
  SMELT_MAX,
  addItem,
  cleanSmelting,
  collectSmelts,
  countItem,
  emptyInventory,
  startSmelt,
  type Inventory,
} from '../src/index.ts';

const inv = (items: [string, number][]): Inventory => {
  let i = emptyInventory();
  for (const [id, q] of items) i = addItem(i, id, q).inventory;
  return i;
};

describe('화로 제련', () => {
  it('넣으면 재료가 빠지고 내일 나올 주괴가 기록됨 (같은 날 같은 주괴는 합침)', () => {
    const a = startSmelt(
      inv([
        ['iron_ore', 12],
        ['wood', 6],
      ]),
      [],
      'iron_bar',
      2,
      10,
    );
    expect(a.ok && countItem(a.inventory, 'iron_ore')).toBe(2);
    expect(a.ok && a.jobs).toEqual([{ itemId: 'iron_bar', quantity: 2, readyDay: 11 }]);
    expect(a.ok && a.xp).toBe(16);
    if (!a.ok) return;
    const b = startSmelt(
      inv([
        ['iron_ore', 5],
        ['wood', 2],
      ]),
      a.jobs,
      'iron_bar',
      1,
      10,
    );
    expect(b.ok && b.jobs).toEqual([{ itemId: 'iron_bar', quantity: 3, readyDay: 11 }]);
  });

  it(`한 번에 ${SMELT_MAX}개까지, 모르는 주괴는 거절`, () => {
    const full = [{ itemId: 'copper_bar', quantity: SMELT_MAX, readyDay: 3 }];
    expect(
      startSmelt(
        inv([
          ['copper_ore', 5],
          ['wood', 2],
        ]),
        full,
        'copper_bar',
        1,
        2,
      ).ok,
    ).toBe(false);
    expect(
      startSmelt(
        inv([
          ['copper_ore', 5],
          ['wood', 2],
        ]),
        [],
        'gold_bar',
        1,
        2,
      ).ok,
    ).toBe(false);
  });

  it('다 된 것만 꺼내고, 가방이 차면 남은 것은 화로에', () => {
    const jobs = [
      { itemId: 'copper_bar', quantity: 3, readyDay: 5 },
      { itemId: 'iron_bar', quantity: 2, readyDay: 6 },
    ];
    const r = collectSmelts(emptyInventory(), jobs, 5);
    expect(r.got).toEqual([{ itemId: 'copper_bar', quantity: 3 }]);
    expect(r.jobs).toEqual([{ itemId: 'iron_bar', quantity: 2, readyDay: 6 }]);
    // 가방이 꽉 참 (빈 칸 없음, 주괴 칸도 없음) → 그대로
    const packed = emptyInventory().map((_, i) => ({ itemId: 'stone', quantity: 99 - (i % 2) }));
    const stuck = collectSmelts(packed, jobs, 9);
    expect(stuck.got).toEqual([]);
    expect(stuck.jobs).toEqual(jobs);
  });

  it('저장된 값 정리: 모르는 주괴·잘못된 수는 버림', () => {
    expect(
      cleanSmelting([
        { itemId: 'copper_bar', quantity: 2, readyDay: 4 },
        { itemId: 'gold_bar', quantity: 1, readyDay: 4 },
        { itemId: 'iron_bar', quantity: -1, readyDay: 4 },
        'x',
      ]),
    ).toEqual([{ itemId: 'copper_bar', quantity: 2, readyDay: 4 }]);
    expect(cleanSmelting(null)).toEqual([]);
  });
});
