// 마을 상점 (shops.ts): 물건마다 사 주는·파는 가게가 하나씩, 가게 주인 자리가 맵과 맞는지
import { describe, expect, it } from 'vitest';
import {
  INTERACT_RANGE,
  ITEMS,
  SHOP_KEEPERS,
  buyerOf,
  furnitureStock,
  outdoorDecorStock,
  sellerOf,
  shopKeeperById,
  shopStock,
  weeklyDecorStock,
} from '../src/index.ts';
import { mapInfo, tileBlocked } from '../src/world/collision.ts';
import { walkableTiles } from '../src/residentSchedule.ts';

describe('마을 상점 가게 나누기', () => {
  it('팔 수 있는 물건은 모두 사 주는 가게가 딱 하나 있음', () => {
    for (const item of ITEMS) {
      const buyer = buyerOf(item);
      if (item.sellPrice) expect(shopKeeperById(buyer), item.id).toBeDefined();
      else expect(buyer, item.id).toBeNull();
    }
  });

  it('분류마다 맞는 가게가 사 줌', () => {
    expect(buyerOf('potato')).toBe('produce');
    expect(buyerOf('potato_seed')).toBe('produce');
    expect(buyerOf('apple')).toBe('produce');
    expect(buyerOf('mackerel')).toBe('fish');
    expect(buyerOf('clam')).toBe('fish');
    expect(buyerOf('bait')).toBe('fish');
    expect(buyerOf('iron_ore')).toBe('smith');
    expect(buyerOf('copper_bar')).toBe('smith');
    expect(buyerOf('old_coin')).toBe('smith');
    expect(buyerOf('wood')).toBe('carpenter');
    expect(buyerOf('bookshelf')).toBe('carpenter');
    expect(buyerOf('wildflower')).toBe('tailor');
    expect(buyerOf('rainbow_feather')).toBe('tailor');
    expect(buyerOf('baked_potato')).toBe('grocer');
    expect(buyerOf('mushroom')).toBe('grocer');
    // 도구·귀속 물건은 팔지 않음
    expect(buyerOf('hoe')).toBeNull();
    expect(buyerOf('tteokguk')).toBeNull();
  });

  it('가게 물건(씨앗·도구·가구·꾸미기)은 모두 파는 가게가 있고, 그 가게 창에 그 분류가 있음', () => {
    const stock = [
      ...shopStock('spring', 9999),
      ...shopStock('summer', 9999),
      ...shopStock('autumn', 9999),
      ...shopStock('winter', 9999),
      ...furnitureStock('spring'),
      ...furnitureStock('winter'),
      ...outdoorDecorStock(),
      ...weeklyDecorStock(Date.now()),
    ];
    for (const item of stock) {
      const keeper = shopKeeperById(sellerOf(item));
      expect(keeper, item.id).toBeDefined();
    }
    expect(sellerOf('fishing_rod')).toBe('fish');
    expect(sellerOf('axe')).toBe('smith');
    expect(sellerOf('pickaxe')).toBe('smith');
    expect(sellerOf('hoe')).toBe('produce');
    expect(sellerOf('fertilizer')).toBe('produce');
    expect(sellerOf('bed')).toBe('carpenter');
    // 파는 가게 창에 맞는 분류
    expect(shopKeeperById('produce')!.sections).toContain('seeds');
    expect(shopKeeperById('fish')!.sections).toContain('fishing');
    expect(shopKeeperById('smith')!.sections).toContain('tools');
    expect(shopKeeperById('carpenter')!.sections).toContain('furniture');
    // 모든 가게가 사 주기도 함
    for (const k of SHOP_KEEPERS) expect(k.sections).toContain('sell');
  });

  it('가게 주인은 맵 점에 서고, 앞(두 줄 아래)은 걸을 수 있고, 한 자리에서 두 주인에 닿지 않음', () => {
    const info = mapInfo('shops');
    const walk = walkableTiles('shops');
    const spots = SHOP_KEEPERS.map((k) => {
      const p = info.points[k.point];
      expect(p, k.point).toBeDefined();
      return p!;
    });
    for (const p of spots) {
      // 계산대(주인 아래 줄)는 막힘, 손님 자리는 걸을 수 있음
      expect(tileBlocked(info.grid, p.tileX, p.tileY + 1)).toBe(true);
      expect(walk.has(`${p.tileX},${p.tileY + INTERACT_RANGE}`)).toBe(true);
    }
    for (const [x, y] of [...walk].map((k) => k.split(',').map(Number) as [number, number])) {
      const near = spots.filter(
        (p) => Math.max(Math.abs(p.tileX - x), Math.abs(p.tileY - y)) <= INTERACT_RANGE,
      );
      expect(near.length, `${x},${y}`).toBeLessThanOrEqual(1);
    }
  });

  it('마을 잡화점 문과 상점 문이 서로 이어짐', () => {
    const town = mapInfo('town');
    const shops = mapInfo('shops');
    const inTo = town.portals.find((p) => p.targetMap === 'shops');
    const outTo = shops.portals.find((p) => p.targetMap === 'town');
    expect(inTo).toBeDefined();
    expect(outTo).toBeDefined();
    expect(walkableTiles('shops').has(`${inTo!.targetX},${inTo!.targetY}`)).toBe(true);
    expect(walkableTiles('town').has(`${outTo!.targetX},${outTo!.targetY}`)).toBe(true);
  });
});
