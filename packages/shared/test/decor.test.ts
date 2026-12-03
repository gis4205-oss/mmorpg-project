import { describe, expect, it } from 'vitest';
import {
  CHEST_SIZE,
  DECOR_MAX,
  FRUIT_TREE_MAX,
  addItem,
  cleanChest,
  countItem,
  craftOnce,
  decorGrid,
  emptyChest,
  emptyInventory,
  emptySkills,
  fenceMask,
  itemById,
  mapInfo,
  placeProblem,
  putInChest,
  recipeById,
  reservedTiles,
  takeFromChest,
  tileBlocked,
  tileKey,
  type PlaceContext,
} from '../src/index.ts';

const free: PlaceContext = {
  mapBlocked: false,
  reserved: false,
  tilled: false,
  occupied: false,
  water: false,
  someoneThere: false,
  count: 0,
};

describe('꾸미기', () => {
  it('작업대에서 만듦: 울타리 = 나무 2, 상자 = 나무 30 + 돌 10', () => {
    let inv = emptyInventory();
    inv = addItem(inv, 'wood', 32).inventory;
    inv = addItem(inv, 'stone', 10).inventory;
    const fence = craftOnce(recipeById('fence')!, inv, emptySkills());
    expect(fence.ok && countItem(fence.inventory, 'fence')).toBe(1);
    const chest = craftOnce(recipeById('chest')!, inv, emptySkills());
    expect(chest.ok && countItem(chest.inventory, 'wood')).toBe(2);
    expect(itemById('chest')?.kind).toBe('decor');
  });

  it('놓을 수 있는 곳: 막힌 칸·물·길목·경작지·누가 선 칸·상한은 안 됨', () => {
    expect(placeProblem(free)).toBeNull();
    expect(placeProblem({ ...free, mapBlocked: true })).toContain('놓을 수 없어요');
    expect(placeProblem({ ...free, water: true })).toContain('놓을 수 없어요');
    expect(placeProblem({ ...free, reserved: true })).toContain('길목');
    expect(placeProblem({ ...free, tilled: true })).toContain('갈아 둔');
    expect(placeProblem({ ...free, occupied: true })).toContain('이미');
    expect(placeProblem({ ...free, someoneThere: true })).toContain('서 있는');
    expect(placeProblem({ ...free, count: DECOR_MAX })).toContain(`${DECOR_MAX}개`);
    // 열매나무는 섬에 FRUIT_TREE_MAX그루까지
    expect(placeProblem({ ...free, trees: FRUIT_TREE_MAX - 1 })).toBeNull();
    expect(placeProblem({ ...free, trees: FRUIT_TREE_MAX })).toContain(`${FRUIT_TREE_MAX}그루`);
  });

  it('농장 길목: 출입구·처음 위치·출하함·화덕 주변은 비워 둠', () => {
    const r = reservedTiles('farm');
    const info = mapInfo('farm');
    expect(r.has(tileKey(info.spawn.tileX, info.spawn.tileY))).toBe(true);
    const bin = info.points.shipping_bin!;
    expect(r.has(tileKey(bin.tileX, bin.tileY + 1))).toBe(true);
    // 광장으로 가는 동쪽 출구
    const east = info.portals.find((p) => p.targetMap === 'town')!;
    expect(r.has(tileKey(Math.floor(east.x / 16), Math.floor(east.y / 16)))).toBe(true);
    expect(r.has(tileKey(18, 12))).toBe(false);
  });

  it('울타리·화분·상자는 막고 돌길은 지나감', () => {
    const base = mapInfo('farm').grid;
    const g = decorGrid(base, [
      { x: 18, y: 12, kind: 'fence' },
      { x: 19, y: 12, kind: 'stone_path' },
      { x: 20, y: 12, kind: 'chest', items: emptyChest() },
    ]);
    expect(tileBlocked(g, 18, 12)).toBe(true);
    expect(tileBlocked(g, 19, 12)).toBe(false);
    expect(tileBlocked(g, 20, 12)).toBe(true);
    // 맵 원본은 그대로
    expect(tileBlocked(base, 18, 12)).toBe(false);
  });

  it('울타리 그림은 옆 울타리와 이어짐', () => {
    const fences = new Set(['5,5', '6,5', '5,4']);
    const is = (x: number, y: number) => fences.has(`${x},${y}`);
    expect(fenceMask(is, 5, 5)).toBe(1 | 2);
    expect(fenceMask(is, 6, 5)).toBe(8);
    expect(fenceMask(is, 9, 9)).toBe(0);
  });
});

describe('보관 상자', () => {
  it('가방 칸을 통째로 넣고 꺼냄 (같은 아이템은 합침)', () => {
    let inv = emptyInventory();
    inv = addItem(inv, 'wood', 20).inventory;
    inv = addItem(inv, 'stone', 5).inventory;
    let chest = emptyChest();
    chest = addItem(chest, 'wood', 10).inventory;
    expect(chest).toHaveLength(CHEST_SIZE);

    const put = putInChest(inv, chest, 0);
    if (!put.ok) throw new Error(put.reason);
    expect(countItem(put.chest, 'wood')).toBe(30);
    expect(put.inventory[0]).toBeNull();
    expect(put.chest).toHaveLength(CHEST_SIZE);

    const take = takeFromChest(put.inventory, put.chest, put.chestSlots[0]!);
    if (!take.ok) throw new Error(take.reason);
    expect(countItem(take.inventory, 'wood')).toBe(30);
    expect(countItem(take.chest, 'wood')).toBe(0);
  });

  it('자리가 모자라면 아무것도 안 바뀜', () => {
    const fullChest = emptyChest().map(() => ({ itemId: 'stone', quantity: 99 }));
    let inv = emptyInventory();
    inv = addItem(inv, 'wood', 5).inventory;
    const r = putInChest(inv, fullChest, 0);
    expect(r.ok).toBe(false);
    const fullBag = emptyInventory().map(() => ({ itemId: 'stone', quantity: 99 }));
    const chest = addItem(emptyChest(), 'wood', 5).inventory;
    expect(takeFromChest(fullBag, chest, 0).ok).toBe(false);
    expect(putInChest(inv, emptyChest(), 3).ok).toBe(false);
  });

  it('DB에서 읽은 내용 정리: 모르는 아이템·잘못된 개수는 버림', () => {
    const c = cleanChest([
      { itemId: 'wood', quantity: 3 },
      { itemId: 'nope', quantity: 3 },
      { itemId: 'stone', quantity: 500 },
      null,
      'x',
    ]);
    expect(c).toHaveLength(CHEST_SIZE);
    expect(c[0]).toEqual({ itemId: 'wood', quantity: 3 });
    expect(c.slice(1).every((s) => s === null)).toBe(true);
    expect(cleanChest(null)).toHaveLength(CHEST_SIZE);
  });
});
