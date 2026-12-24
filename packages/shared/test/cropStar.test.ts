// 반짝 작물: 보통과 다른 물건으로 담기고, "그 작물"을 찾는 곳에서는 똑같이 받음
import { describe, expect, it } from 'vitest';
import {
  BLOSSOM_FEST,
  COLLECTIBLES,
  CROPS,
  ITEMS,
  RECIPES,
  addItem,
  baseItemId,
  canPay,
  cleanChest,
  cleanCollection,
  countAny,
  countItem,
  craftOnce,
  discover,
  dryRecipeOf,
  emptyCollection,
  emptyInventory,
  emptySkills,
  exchange,
  giftPoints,
  giftTaste,
  isHarvestCrop,
  itemById,
  itemGrade,
  itemSources,
  itemUses,
  itemVariants,
  marketMult,
  payItems,
  planContribution,
  recordShiny,
  removeAny,
  residentById,
  shopStock,
  sortBag,
  starItemId,
  type Inventory,
} from '../src/index.ts';

const bagOf = (...items: [string, number][]): Inventory =>
  items.reduce((inv, [id, n]) => addItem(inv, id, n).inventory, emptyInventory());

describe('반짝 작물', () => {
  it('작물마다 하나, 값은 1.5배, 등급 색은 원래 작물 것', () => {
    const stars = ITEMS.filter((i) => i.star);
    expect(stars).toHaveLength(CROPS.length);
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const c of CROPS) {
      const star = itemById(starItemId(c.id))!;
      expect(star).toMatchObject({ name: `반짝 ${c.name}`, kind: 'crop', crop: c.id });
      expect(star.sellPrice).toBe(Math.floor(c.sellPrice * 1.5));
      expect(baseItemId(star.id)).toBe(c.id);
      expect(itemGrade(star)).toBe(itemGrade(itemById(c.id)));
      expect(itemSources(star.id).length).toBeGreaterThan(0);
      expect(itemUses(star.id).length).toBeGreaterThan(0);
    }
    expect(starItemId('stone')).toBeUndefined();
    expect(starItemId('carrot_star')).toBeUndefined();
    expect(baseItemId('stone')).toBe('stone');
    expect(itemVariants('carrot_star')).toEqual(['carrot_star']);
  });

  it('도감 수는 그대로, 반짝을 얻으면 원래 작물로 기록', () => {
    expect(COLLECTIBLES.some((i) => i.star || i.id.startsWith('fertilizer_'))).toBe(false);
    const c = emptyCollection();
    expect(discover(c, ['carrot_star', 'carrot'], 5)).toEqual(['carrot']);
    expect(recordShiny(c, 'carrot', 7)).toBe(true);
    expect(recordShiny(c, 'carrot', 9)).toBe(false);
    expect(recordShiny(c, 'stone', 9)).toBe(false);
    expect(cleanCollection({ ...c, shiny: { ...c.shiny, stone: 1, potato: 'x' } }).shiny).toEqual({
      carrot: 7,
    });
  });

  it('요리·재료·부탁은 보통부터 쓰고 모자라면 반짝으로', () => {
    const inv = bagOf(['strawberry_star', 3], ['strawberry', 1]);
    expect(countAny(inv, 'strawberry')).toBe(4);
    const jam = craftOnce(
      RECIPES.find((r) => r.id === 'berry_jam')!,
      inv,
      { ...emptySkills(), cooking: 5000 },
    );
    if (!jam.ok) throw new Error(jam.reason);
    expect(countItem(jam.inventory, 'strawberry')).toBe(0);
    expect(countItem(jam.inventory, 'strawberry_star')).toBe(2);
    const cost = { gold: 0, items: [{ itemId: 'strawberry', quantity: 4 }] };
    expect(canPay(inv, 0, cost)).toBeNull();
    expect(countAny(payItems(inv, cost.items).inventory, 'strawberry')).toBe(0);
    expect(removeAny(inv, 'strawberry', 5)).toEqual({ ok: false, inventory: inv, changed: [] });
    // 반짝을 콕 집으면 보통으로 대신하지 않음
    expect(removeAny(inv, 'strawberry_star', 4).ok).toBe(false);
  });

  it('거래에서는 다른 물건: 보통만 가지고 반짝을 내놓을 수 없음', () => {
    const a = { inventory: bagOf(['carrot', 9]), gold: 0 };
    const b = { inventory: emptyInventory(), gold: 0 };
    const offer = (itemId: string, quantity: number) => ({
      items: [{ itemId, quantity }],
      gold: 0,
    });
    const none = { items: [], gold: 0 };
    expect(exchange(a, offer('carrot_star', 1), b, none)).toMatchObject({ ok: false, who: 'a' });
    const star = { inventory: bagOf(['carrot_star', 3]), gold: 0 };
    expect(exchange(star, offer('carrot', 1), b, none)).toMatchObject({ ok: false, who: 'a' });
    const both = {
      items: [...offer('carrot', 2).items, ...offer('carrot_star', 2).items],
      gold: 0,
    };
    expect(exchange(star, both, b, none)).toMatchObject({ ok: false, who: 'a' });
  });

  it('축제·건조대·시세·의뢰·선물은 원래 작물로 봄', () => {
    expect(isHarvestCrop('pumpkin_star')).toBe(true);
    expect(isHarvestCrop('potato_star')).toBe(false);
    expect(BLOSSOM_FEST.accepts('potato_star')).toBe(true);
    // 건조대만 보통 것만 (되찾으면 보통이 되므로)
    expect(dryRecipeOf('spinach')?.id).toBe('dried_namul');
    expect(dryRecipeOf('spinach_star')).toBeUndefined();
    expect(dryRecipeOf(undefined)).toBeUndefined();
    const picks = [{ itemId: 'carrot', kind: 'crop' as const, mult: 1.4 }];
    expect(marketMult(picks, 'carrot_star')).toBe(1.4);
    // 의뢰: 받아 주되 보상은 보통 값으로
    const def = {
      id: 't',
      name: '',
      description: '',
      unlock: '',
      unlockText: '',
      goals: [{ itemId: 'pumpkin', label: '호박', amount: 10 }],
    };
    expect(planContribution(def as never, [0], 'pumpkin_star', 4)).toEqual(
      planContribution(def as never, [0], 'pumpkin', 4),
    );
    const baker = residentById('bori')!;
    expect(baker.likes).toContain('strawberry');
    expect(giftTaste(baker, 'strawberry_star')).toBe('love');
    expect(giftPoints('love', 'strawberry_star')).toBeGreaterThan(giftPoints('love', 'strawberry'));
  });

  it('상자에 남고, 가방 정리에서 보통 바로 옆에', () => {
    const chest = cleanChest([{ itemId: 'corn_star', quantity: 7 }]);
    expect(chest[0]).toEqual({ itemId: 'corn_star', quantity: 7 });
    const inv = emptyInventory();
    ['corn_star', 'carrot_star', 'corn', 'potato', 'carrot'].forEach((itemId, i) => {
      inv[12 + i] = { itemId, quantity: 1 };
    });
    const ids = sortBag(inv)
      .filter((s) => s)
      .map((s) => s!.itemId);
    expect(ids).toEqual(['potato', 'carrot', 'carrot_star', 'corn', 'corn_star']);
  });

  it('씨앗 가게에서 비료 세 갈래', () => {
    const price = (id: string) => shopStock('spring', 0).find((i) => i.id === id)?.buyPrice;
    expect(['fertilizer', 'fertilizer_fine', 'fertilizer_quick'].map(price)).toEqual([20, 15, 20]);
  });
});
