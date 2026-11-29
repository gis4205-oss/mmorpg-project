import { describe, expect, it } from 'vitest';
import {
  MERCHANT_DECOR,
  isDecorKind,
  isRareSeed,
  itemById,
  lockedSeeds,
  merchantStock,
  shopStock,
  toGameTime,
  weekOf,
  weeklyDecor,
  type GameTime,
} from '../src/index.ts';

const at = (absoluteDay: number, season: GameTime['season']): GameTime => ({
  ...toGameTime(0, 0),
  absoluteDay,
  season,
});

describe('떠돌이 상인', () => {
  it('이번 계절 희귀 씨앗 1종 + 한정 꾸미기 2종 + 이번 계절 씨앗 20% 할인', () => {
    const stock = merchantStock(at(5, 'spring'), 0);
    const rare = stock.filter((o) => o.section === 'rare');
    expect(rare.map((o) => o.item.id)).toEqual(['cherry_radish_seed']);
    expect(rare[0]!.price).toBe(150);
    expect(stock.filter((o) => o.section === 'decor')).toHaveLength(2);
    const potato = stock.find((o) => o.item.id === 'potato_seed')!;
    expect(potato).toMatchObject({ section: 'seed', price: 32, original: 40 });
    // 다른 계절 희귀 씨앗은 없음
    expect(stock.some((o) => o.item.id === 'star_melon_seed')).toBe(false);
    expect(merchantStock(at(5, 'summer')).find((o) => o.section === 'rare')?.item.id).toBe(
      'star_melon_seed',
    );
  });

  it('한정 꾸미기는 주마다 하나씩 빠지고, 주말 이틀은 같은 목록', () => {
    expect(weekOf(5)).toBe(weekOf(6));
    expect(weeklyDecor(5)).toEqual(weeklyDecor(6));
    const seen = new Set<string>();
    for (let w = 0; w < MERCHANT_DECOR.length; w++) {
      const list = weeklyDecor(w * 7 + 5);
      expect(list).toHaveLength(2);
      for (const d of list) seen.add(d.itemId);
      expect(weeklyDecor(w * 7 + 5)).not.toEqual(weeklyDecor((w + 1) * 7 + 5));
    }
    expect(seen.size).toBe(MERCHANT_DECOR.length);
    for (const d of MERCHANT_DECOR) {
      expect(isDecorKind(d.itemId)).toBe(true);
      expect(itemById(d.itemId)?.kind).toBe('decor');
    }
  });

  it('잡화점에는 희귀 씨앗이 없음 (잠긴 고급 씨앗 안내에도)', () => {
    const lv2 = 100_000;
    for (const s of ['spring', 'summer', 'autumn', 'winter'] as const) {
      expect(shopStock(s, lv2).some(isRareSeed)).toBe(false);
      expect(lockedSeeds(s, 0).some(isRareSeed)).toBe(false);
    }
  });
});
