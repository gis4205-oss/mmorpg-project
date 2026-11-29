// 떠돌이 상인 (장터 해금 후 주말, GAME_DATA.md 12장): 이번 계절 희귀 씨앗 + 주마다 바뀌는 한정 꾸미기 2종
// + 이번 계절 씨앗 20% 할인. 서버가 판정하고 클라이언트는 같은 목록을 보여 줌
import { cropById } from './data/crops.ts';
import type { GameTime } from './gameClock.ts';
import { itemById, isRareSeed, shopStock, seedItemId, type ItemDef } from './items.ts';
import { CROPS } from './data/crops.ts';
import { MERCHANT_PRICE_RATE } from './townProjects.ts';

/** 한정 꾸미기와 값. 주마다 이 중 2종을 팖 */
export const MERCHANT_DECOR: readonly { itemId: string; price: number }[] = [
  { itemId: 'lantern', price: 600 },
  { itemId: 'bench', price: 400 },
  { itemId: 'scarecrow', price: 800 },
];

export type MerchantSection = 'rare' | 'decor' | 'seed';

export interface MerchantOffer {
  item: ItemDef;
  price: number;
  section: MerchantSection;
  /** 할인 전 값 (할인 씨앗만) */
  original?: number;
}

/** 월드 시작부터 몇째 주 (주말 이틀은 같은 주) */
export const weekOf = (absoluteDay: number) => Math.floor(absoluteDay / 7);

/** 이번 주 한정 꾸미기 2종 (주마다 하나씩 빠짐) */
export function weeklyDecor(absoluteDay: number) {
  const skip = weekOf(absoluteDay) % MERCHANT_DECOR.length;
  return MERCHANT_DECOR.filter((_, i) => i !== skip);
}

/** 떠돌이 상인이 지금 파는 것 (주말 여부·장터 해금은 따로 확인) */
export function merchantStock(t: GameTime, farmingXp = 0): MerchantOffer[] {
  const rare = CROPS.filter((c) => c.rare && c.season === t.season).flatMap((c) => {
    const item = itemById(seedItemId(c));
    return item ? [{ item, price: c.seedPrice, section: 'rare' as const }] : [];
  });
  const decor = weeklyDecor(t.absoluteDay).flatMap(({ itemId, price }) => {
    const item = itemById(itemId);
    return item ? [{ item, price, section: 'decor' as const }] : [];
  });
  const seeds = shopStock(t.season, farmingXp)
    .filter((i) => i.kind === 'seed' && !isRareSeed(i))
    .map((item) => {
      const original = cropById(item.crop)?.seedPrice ?? item.buyPrice ?? 0;
      return {
        item,
        price: Math.ceil(original * MERCHANT_PRICE_RATE),
        original,
        section: 'seed' as const,
      };
    });
  return [...rare, ...decor, ...seeds];
}
