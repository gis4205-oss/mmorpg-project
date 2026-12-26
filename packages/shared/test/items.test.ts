import { describe, expect, it } from 'vitest';
import { IRON_TOOL_IDS, UPGRADES } from '../src/crafting.ts';
import {
  ICON_SHEETS,
  INVENTORY_SIZE,
  START_ITEMS,
  addItem,
  BASIC_TOOL_PRICE,
  discardProblem,
  emptyInventory,
  itemById,
  moveSlot,
  removeAt,
  lockedSeeds,
  shopStock,
  type Inventory,
} from '../src/items.ts';

const filled = (): Inventory => {
  let inv = emptyInventory();
  for (const s of START_ITEMS) inv = addItem(inv, s.itemId, s.quantity).inventory;
  return inv;
};

describe('아이템', () => {
  it('씨앗·작물 가격은 crops.json에서, 도구는 팔 수 없음', () => {
    expect(itemById('spinach_seed')).toMatchObject({ buyPrice: 20, sellPrice: 10, stack: 99 });
    expect(itemById('spinach')).toMatchObject({ sellPrice: 35, kind: 'crop' });
    expect(itemById('hoe')).toMatchObject({ stack: 1, tool: 'hoe' });
    expect(itemById('hoe')!.sellPrice).toBeUndefined();
  });

  it('잡화점: 이번 계절 씨앗 + 도끼·곡괭이·낚싯대 + 비료 + 기본 농기구, 고급 씨앗(딸기)은 농사 Lv2부터', () => {
    expect(shopStock('spring').map((i) => i.id)).toEqual([
      'spinach_seed',
      'potato_seed',
      'axe',
      'pickaxe',
      'fishing_rod',
      'bug_net',
      'binoculars',
      'fertilizer',
      'fertilizer_fine',
      'fertilizer_quick',
      'hen_feed',
      'fodder',
      'hoe',
      'watering_can',
      'sickle',
      'paint_brush',
      'ocarina',
      'kalimba',
      'ukulele',
      'shield_kite',
      'ray_kite',
      'butterfly_kite',
      'fish_kite',
      'moon_kite',
    ]);
    expect(shopStock('spring', 100).map((i) => i.id)).toEqual([
      'spinach_seed',
      'potato_seed',
      'strawberry_seed',
      'axe',
      'pickaxe',
      'fishing_rod',
      'bug_net',
      'binoculars',
      'fertilizer',
      'fertilizer_fine',
      'fertilizer_quick',
      'hen_feed',
      'fodder',
      'hoe',
      'watering_can',
      'sickle',
      'paint_brush',
      'ocarina',
      'kalimba',
      'ukulele',
      'shield_kite',
      'ray_kite',
      'butterfly_kite',
      'fish_kite',
      'moon_kite',
    ]);
    expect(lockedSeeds('spring', 0).map((i) => i.id)).toEqual(['strawberry_seed']);
    expect(lockedSeeds('spring', 100)).toEqual([]);
  });
});

describe('도구 업그레이드', () => {
  it('철 도구는 구리 도구에서만, 구리보다 셈 (앞 5칸·용량 120·power 2)', () => {
    expect([...IRON_TOOL_IDS].sort()).toEqual([
      'iron_axe',
      'iron_hoe',
      'iron_pickaxe',
      'iron_watering_can',
    ]);
    for (const u of UPGRADES) {
      expect(itemById(u.from), u.from).toBeDefined();
      expect(itemById(u.to), u.to).toBeDefined();
    }
    for (const id of IRON_TOOL_IDS) {
      const up = UPGRADES.find((u) => u.to === id)!;
      expect(up.from.startsWith('copper_')).toBe(true);
      const iron = itemById(id)!;
      const copper = itemById(up.from)!;
      expect(iron.tool ?? iron.gatherTool).toBe(copper.tool ?? copper.gatherTool);
      expect((iron.area ?? 0) + (iron.power ?? 0)).toBeGreaterThan(
        (copper.area ?? 0) + (copper.power ?? 0),
      );
    }
    expect(itemById('iron_watering_can')).toMatchObject({ area: 5, capacity: 120 });
  });

  it('아이콘 칸이 그림판 안에 있음', () => {
    for (const id of IRON_TOOL_IDS) {
      const { sheet, frame } = itemById(id)!.icon;
      const s = ICON_SHEETS[sheet];
      expect(frame).toBeLessThan(s.cols * s.rows);
    }
  });
});

describe('인벤토리', () => {
  it('시작 아이템: 앞 4칸', () => {
    const inv = filled();
    expect(inv.slice(0, 4)).toEqual([
      { itemId: 'hoe', quantity: 1 },
      { itemId: 'watering_can', quantity: 1 },
      { itemId: 'sickle', quantity: 1 },
      { itemId: 'spinach_seed', quantity: 15 },
    ]);
    expect(inv).toHaveLength(INVENTORY_SIZE);
  });

  it('같은 아이템은 99개까지 합치고 넘치면 다음 칸', () => {
    let r = addItem(filled(), 'spinach_seed', 90);
    expect(r.inventory[3]).toEqual({ itemId: 'spinach_seed', quantity: 99 });
    expect(r.inventory[4]).toEqual({ itemId: 'spinach_seed', quantity: 6 });
    expect(r.changed).toEqual([3, 4]);
    r = addItem(r.inventory, 'potato', 1);
    expect(r.inventory[5]).toEqual({ itemId: 'potato', quantity: 1 });
  });

  it('가득 차면 아무것도 바꾸지 않음 (아이템이 사라지지 않음)', () => {
    let inv = emptyInventory();
    for (let i = 0; i < INVENTORY_SIZE; i++) inv = addItem(inv, 'hoe', 1).inventory;
    const r = addItem(inv, 'spinach', 1);
    expect(r.ok).toBe(false);
    expect(r.inventory).toBe(inv);
    // 일부만 들어갈 수 있어도 실패
    let almost = emptyInventory();
    for (let i = 0; i < INVENTORY_SIZE - 1; i++) almost = addItem(almost, 'hoe', 1).inventory;
    expect(addItem(almost, 'spinach', 100).ok).toBe(false);
    expect(addItem(almost, 'spinach', 99).ok).toBe(true);
  });

  it('빼기: 모자라면 실패, 다 빼면 빈 칸', () => {
    const inv = filled();
    expect(removeAt(inv, 3, 16).ok).toBe(false);
    expect(removeAt(inv, 3, 15).inventory[3]).toBeNull();
    expect(removeAt(inv, 3, 5).inventory[3]).toEqual({ itemId: 'spinach_seed', quantity: 10 });
    expect(removeAt(inv, 10, 1).ok).toBe(false);
  });

  it('옮기기: 빈 칸·다른 아이템은 자리 바꿈, 같은 아이템은 합침', () => {
    const inv = filled();
    const swapped = moveSlot(inv, 0, 3);
    expect(swapped[0]!.itemId).toBe('spinach_seed');
    expect(swapped[3]!.itemId).toBe('hoe');
    const moved = moveSlot(inv, 3, 10);
    expect(moved[3]).toBeNull();
    expect(moved[10]).toEqual({ itemId: 'spinach_seed', quantity: 15 });
    const split = addItem(emptyInventory(), 'spinach', 99).inventory;
    split[1] = { itemId: 'spinach', quantity: 5 };
    const merged = moveSlot(split, 1, 0);
    expect(merged[0]!.quantity).toBe(99);
    expect(merged[1]).toEqual({ itemId: 'spinach', quantity: 5 });
  });
});

describe('버리기 (discardProblem)', () => {
  it('하나뿐인 농기구와 귀속 물건은 못 버림, 같은 종류가 하나 더 있으면 버릴 수 있음', () => {
    let inv = emptyInventory();
    inv = addItem(inv, 'hoe', 1).inventory;
    inv = addItem(inv, 'copper_watering_can', 1).inventory;
    inv = addItem(inv, 'tteokguk', 1).inventory;
    inv = addItem(inv, 'axe', 1).inventory;
    expect(discardProblem(inv, 0)).toContain('괭이는 버릴 수 없어요');
    expect(discardProblem(inv, 1)).toContain('구리 물뿌리개는');
    expect(discardProblem(inv, 2)).toContain('떡국은 버릴 수 없어요');
    expect(discardProblem(inv, 3)).toBeNull();
    expect(discardProblem(inv, 10)).toBeNull();
    inv = addItem(inv, 'watering_can', 1).inventory;
    expect(discardProblem(inv, 1)).toBeNull();
  });

  it('기본 농기구는 잡화점에서 다시 살 수 있고 팔 수는 없음', () => {
    for (const id of ['hoe', 'watering_can', 'sickle']) {
      expect(itemById(id)!.buyPrice).toBe(BASIC_TOOL_PRICE);
      expect(itemById(id)!.sellPrice).toBeUndefined();
    }
  });
});
