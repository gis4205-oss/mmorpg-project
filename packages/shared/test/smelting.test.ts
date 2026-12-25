// 화로 제련: 광석 5 + 나무 2 → 다음 날 주괴 (GAME_DATA.md 9장)
import { describe, expect, it } from 'vitest';
import {
  SMELT_DEVICES,
  SMELT_MAX,
  addItem,
  cleanSmelting,
  collectSmelts,
  countItem,
  emptyInventory,
  itemById,
  smeltGotText,
  smeltRecipesOf,
  smeltWaiting,
  startSmelt,
  type Inventory,
  cropsForSeason,
  FRUIT_TREES,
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

describe('절임 항아리', () => {
  it('작물 3개 → 다음 날 하나, 요리 숙련도, 화로와 따로 세는 칸', () => {
    // 화로가 가득해도 항아리는 넣을 수 있음
    const furnace = [{ itemId: 'copper_bar', quantity: SMELT_MAX, readyDay: 11 }];
    const r = startSmelt(inv([['napa_cabbage', 7]]), furnace, 'kimchi', 2, 10);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.device).toBe('jar');
    expect(r.added).toBe(2);
    expect(SMELT_DEVICES[r.device].skill).toBe('cooking');
    expect(countItem(r.inventory, 'napa_cabbage')).toBe(1);
    expect(r.jobs).toContainEqual({ itemId: 'kimchi', quantity: 2, readyDay: 11 });
    expect(smeltWaiting(r.jobs, 'jar')).toBe(2);
    expect(smeltWaiting(r.jobs, 'furnace')).toBe(SMELT_MAX);
    // 항아리도 한도까지: 가득이면 거절 (넣을 수 있는 만큼만 넣음)
    const jarFull = [{ itemId: 'kkakdugi', quantity: SMELT_DEVICES.jar.max - 1, readyDay: 11 }];
    const two = startSmelt(inv([['strawberry', 9]]), jarFull, 'strawberry_syrup', 3, 10);
    expect(two.ok && two.added).toBe(1);
    const none = startSmelt(
      inv([['tomato', 3]]),
      [{ itemId: 'kimchi', quantity: SMELT_DEVICES.jar.max, readyDay: 11 }],
      'tomato_pickle',
      1,
      10,
    );
    expect(none.ok).toBe(false);
    // 재료가 모자라면 거절
    expect(startSmelt(inv([['peach', 2]]), [], 'peach_syrup', 1, 10).ok).toBe(false);
  });

  it('나오는 것은 모두 먹을 수 있는 음식이고 넣은 것보다 비쌈, 레시피마다 다른 작물', () => {
    const jars = smeltRecipesOf('jar');
    expect(jars.length).toBe(9);
    expect(new Set(jars.map((r) => r.input[0]!.itemId)).size).toBe(jars.length);
    for (const r of jars) {
      const out = itemById(r.id)!;
      expect(out.kind).toBe('food');
      expect(out.energy).toBeGreaterThan(0);
      const cost = r.input.reduce(
        (n, i) => n + (itemById(i.itemId)!.sellPrice ?? 0) * i.quantity,
        0,
      );
      expect(out.sellPrice!).toBeGreaterThan(cost);
      // 열매 청은 바로 하는 잼·주스보다 재료 하나 값이 높게 (balance.test.ts) → 1.5배를 조금 넘음
      expect(out.sellPrice!).toBeLessThanOrEqual(cost * 1.65);
    }
    expect(smeltRecipesOf('furnace').map((r) => r.id)).toEqual([
      'copper_bar',
      'iron_bar',
      'silver_bar',
      'moon_bar',
    ]);
  });

  it('계절마다 그 계절에 거둔 작물·열매로 담글 것이 하나 이상', () => {
    const jars = smeltRecipesOf('jar').map((r) => r.input[0]!.itemId);
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      const fromCrops = cropsForSeason(season).map((c) => c.id);
      const fromTrees = Object.values(FRUIT_TREES).flatMap((t) => t?.fruit[season]?.itemId ?? []);
      expect(
        jars.some((id) => fromCrops.includes(id) || fromTrees.includes(id)),
        season,
      ).toBe(true);
    }
  });

  it('꺼낸 것을 설비별로 알림, 저장 정리는 항아리 것도 남김', () => {
    expect(
      smeltGotText([
        { itemId: 'copper_bar', quantity: 3 },
        { itemId: 'kimchi', quantity: 1 },
      ]),
    ).toBe('화로에서 구리 주괴 3개, 절임 항아리에서 배추김치 1개');
    expect(cleanSmelting([{ itemId: 'kimchi', quantity: 99, readyDay: 4 }])).toEqual([
      { itemId: 'kimchi', quantity: SMELT_DEVICES.jar.max, readyDay: 4 },
    ]);
  });
});
