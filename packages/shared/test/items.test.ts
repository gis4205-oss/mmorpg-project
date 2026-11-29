import { describe, expect, it } from 'vitest';
import {
  INVENTORY_SIZE,
  START_ITEMS,
  addItem,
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

  it('잡화점: 이번 계절 씨앗 + 도끼·곡괭이, 고급 씨앗(딸기)은 농사 Lv2부터', () => {
    expect(shopStock('spring').map((i) => i.id)).toEqual([
      'spinach_seed',
      'potato_seed',
      'axe',
      'pickaxe',
      'fishing_rod',
    ]);
    expect(shopStock('spring', 100).map((i) => i.id)).toEqual([
      'spinach_seed',
      'potato_seed',
      'strawberry_seed',
      'axe',
      'pickaxe',
      'fishing_rod',
    ]);
    expect(lockedSeeds('spring', 0).map((i) => i.id)).toEqual(['strawberry_seed']);
    expect(lockedSeeds('spring', 100)).toEqual([]);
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
