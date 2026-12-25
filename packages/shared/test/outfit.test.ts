// 캐릭터 옷 규칙 (docs/GAME_DATA.md 10장)
import { describe, expect, it } from 'vitest';
import {
  LOOK_COUNT,
  OUTFIT_ITEMS,
  SEASONS,
  cleanWardrobe,
  decodeOutfit,
  encodeOutfit,
  outfitFromLook,
  outfitItemById,
  outfitStock,
  starterWardrobe,
  wearProblem,
} from '../src/index.ts';

describe('캐릭터 옷', () => {
  it('옷값은 300 ~ 1,500G (만드는 옷은 값 없음), id가 겹치지 않음', () => {
    for (const i of OUTFIT_ITEMS) {
      if (i.made) {
        expect(i.price).toBe(0);
        continue;
      }
      expect(i.price).toBeGreaterThanOrEqual(300);
      expect(i.price).toBeLessThanOrEqual(1500);
    }
    expect(new Set(OUTFIT_ITEMS.map((i) => i.id)).size).toBe(OUTFIT_ITEMS.length);
  });

  it('계절마다 윗옷·아래옷이 있고, 계절 옷은 그 계절에만', () => {
    for (const season of SEASONS) {
      const stock = outfitStock(season);
      expect(stock.some((i) => i.slot === 'top')).toBe(true);
      expect(stock.some((i) => i.slot === 'bottom')).toBe(true);
      expect(stock.some((i) => i.slot === 'hat')).toBe(true);
      for (const i of stock) if (i.seasons) expect(i.seasons).toContain(season);
    }
  });

  it('외형 프리셋의 옷은 모두 목록에 있고, 처음 옷장에 들어 있음', () => {
    for (let look = 0; look < LOOK_COUNT; look++) {
      const o = outfitFromLook(look);
      expect(o.skin).toBe(look);
      for (const id of starterWardrobe(look)) expect(outfitItemById(id)).toBeDefined();
      expect(wearProblem(o, starterWardrobe(look), look)).toBeNull();
    }
  });

  it('문자열로 바꿨다가 되돌리면 같음, 깨진 문자열은 null', () => {
    const o = {
      ...outfitFromLook(2),
      hair: 'spiky' as const,
      hat: 'beanie' as const,
      hatColor: 'red' as const,
    };
    expect(decodeOutfit(encodeOutfit(o))).toEqual(o);
    for (const bad of [
      '',
      'x',
      '9.short.brown.tee.blue.pants.navy.none.straw',
      '0.wig.brown.tee.blue.pants.navy.none.straw',
      42,
      null,
    ])
      expect(decodeOutfit(bad)).toBeNull();
  });

  it('입을 수 있는지: 옷장에 있는 옷만, 피부색은 그대로, 머리는 자유', () => {
    const look = 0;
    const owned = [...starterWardrobe(look), 'cap_green'];
    const o = outfitFromLook(look);
    expect(wearProblem({ ...o, hair: 'bob', hairColor: 'silver' }, owned, look)).toBeNull();
    expect(wearProblem({ ...o, hat: 'cap', hatColor: 'green' }, owned, look)).toBeNull();
    expect(wearProblem({ ...o, hat: 'cap', hatColor: 'brown' }, owned, look)).toContain('모자');
    expect(wearProblem({ ...o, top: 'sweater', topColor: 'red' }, owned, look)).toContain('윗옷');
    expect(wearProblem({ ...o, skin: 1 }, owned, look)).toContain('피부색');
  });

  it('옷장 정리: 모르는 옷은 빼고, 겹치지 않고, 처음 옷은 언제나', () => {
    expect(cleanWardrobe(['tee_white', 'tee_white', 'cape_gold', 3], 1).sort()).toEqual(
      [...starterWardrobe(1), 'tee_white'].sort(),
    );
    expect(cleanWardrobe(null, 0)).toEqual(starterWardrobe(0));
  });
});
