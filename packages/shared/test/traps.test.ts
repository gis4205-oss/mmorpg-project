import { describe, expect, it } from 'vitest';
import {
  CAMPFIRE_RECIPES,
  MAP_IDS,
  RECIPES,
  SEASONS,
  TRAP_SPOTS,
  buyerOf,
  cleanCollection,
  cleanTraps,
  isCollectible,
  itemById,
  itemSources,
  mapInfo,
  mealBoostOf,
  rollTrap,
  setTraps,
  tileBlocked,
  trapInSeason,
  trapLimit,
  trapSpot,
  trapView,
} from '../src/index.ts';

const beach = trapSpot('beach')!;
const marsh = trapSpot('marsh')!;

/** 고르게 뽑아 본 비율 */
function odds(spot: typeof beach, season: (typeof SEASONS)[number], xp = 0) {
  const N = 2000;
  const count: Record<string, number> = {};
  for (let i = 0; i < N; i++) {
    const id = rollTrap(spot, season, xp, () => (i + 0.5) / N).itemId;
    count[id] = (count[id] ?? 0) + 1 / N;
  }
  return count;
}

describe('통발', () => {
  it('자리마다 맵에 점이 있고, 걸을 수 있는 물가', () => {
    for (const s of TRAP_SPOTS) {
      expect(MAP_IDS).toContain(s.id);
      const info = mapInfo(s.id);
      const p = info.points.trap!;
      expect(p).toBeDefined();
      expect(tileBlocked(info.grid, p.tileX, p.tileY)).toBe(false);
      // 바로 아래는 물 (통발이 잠기는 곳)
      expect(tileBlocked(info.grid, p.tileX, p.tileY + 1)).toBe(true);
    }
  });

  it('걸리는 것은 모두 팔 수 있는 물건이고 도감·얻는 곳에 나오며 낚시 가게가 삼', () => {
    for (const s of TRAP_SPOTS)
      for (const c of s.catches) {
        expect(itemById(c.itemId)?.sellPrice).toBeGreaterThan(0);
        expect(isCollectible(c.itemId)).toBe(true);
        expect(buyerOf(c.itemId)).toBe('fish');
        expect(itemSources(c.itemId).some((t) => t.startsWith(`통발: ${s.name}`))).toBe(true);
      }
  });

  it('한 자리 통발 수: 2개, 낚시 Lv5 3개, Lv8 4개', () => {
    expect([0, 699, 700, 1899, 1900, 99999].map(trapLimit)).toEqual([2, 2, 3, 3, 4, 4]);
  });

  it('제철이면 더 걸리고, 드문 것은 낚시 레벨이 오르면 조금 더', () => {
    expect(trapInSeason(beach, 'winter')).toEqual(['octopus']);
    expect(odds(beach, 'winter').octopus!).toBeGreaterThan(odds(beach, 'summer').octopus! * 1.6);
    expect(odds(marsh, 'summer').river_snail!).toBeGreaterThan(odds(marsh, 'winter').river_snail!);
    expect(odds(beach, 'summer', 3200).octopus!).toBeGreaterThan(odds(beach, 'summer').octopus!);
    // 아무리 좋아도 드문 것은 드묾
    for (const s of TRAP_SPOTS)
      for (const season of SEASONS)
        for (const c of s.catches.filter((x) => x.rare))
          expect(odds(s, season, 99999)[c.itemId]!).toBeLessThan(0.25);
  });

  it('놓을 때 걸린 것이 정해지고 같은 것은 합쳐짐, 다음 날부터 건짐', () => {
    const t = setTraps(beach, 3, 10, 'summer', 0, () => 0);
    expect(t).toEqual({ n: 3, readyDay: 11, got: [{ itemId: 'shrimp', quantity: 6 }] });
    // 화면에는 무엇이 걸렸는지 안 알림
    expect(trapView({ beach: t })).toEqual({ beach: { n: 3, readyDay: 11 } });
    expect(trapView(undefined)).toEqual({});
  });

  it('저장된 값 정리: 모르는 자리·그 자리에 없는 물건·이상한 수는 버림', () => {
    const good = { n: 2, readyDay: 5, got: [{ itemId: 'blue_crab', quantity: 2 }] };
    expect(cleanTraps({ beach: good, moon: good })).toEqual({ beach: good });
    expect(cleanTraps({ marsh: good })).toBeUndefined();
    expect(
      cleanTraps({ beach: { ...good, got: [{ itemId: 'gold', quantity: 1 }] } }),
    ).toBeUndefined();
    expect(cleanTraps({ beach: { ...good, readyDay: 'x' } })).toBeUndefined();
    expect(cleanTraps({ beach: { ...good, n: 0 } })).toBeUndefined();
    expect(cleanTraps([good])).toBeUndefined();
    expect(cleanTraps(null)).toBeUndefined();
    const many = cleanTraps({
      beach: { n: 999, readyDay: 5, got: [{ itemId: 'octopus', quantity: 9999 }] },
    });
    expect(many?.beach).toEqual({ n: 4, readyDay: 5, got: [{ itemId: 'octopus', quantity: 4 }] });
    // 같은 것이 겹치거나 통발 수보다 많이 적혀 있으면 통발 수만큼까지만
    const over = (got: unknown[]) => cleanTraps({ beach: { n: 1, readyDay: 5, got } })?.beach?.got;
    const four = { itemId: 'octopus', quantity: 4 };
    expect(over([four, four])).toEqual([{ itemId: 'octopus', quantity: 1 }]);
    expect(over([{ itemId: 'shrimp', quantity: 2 }, four])).toEqual([
      { itemId: 'shrimp', quantity: 2 },
    ]);
    // 놓을 때 정한 것은 그대로 왕복
    for (let i = 0; i < 50; i++) {
      const set = setTraps(trapSpot('marsh')!, 4, 5, 'autumn', 1900);
      expect(cleanTraps({ marsh: set })).toEqual({ marsh: set });
    }
    // 도감 JSON에 실려 왕복
    expect(cleanCollection({ found: {}, traps: { beach: good } }).traps).toEqual({ beach: good });
    expect(cleanCollection({ found: {} }).traps).toBeUndefined();
  });

  it('통발 요리 셋: 재료값보다 비싸고 낚시 덤, 새우구이는 모닥불에서도', () => {
    for (const id of ['crab_stew', 'snail_soup', 'grilled_shrimp']) {
      const r = RECIPES.find((x) => x.id === id)!;
      const cost = r.options[0]!.reduce(
        (n, i) => n + itemById(i.itemId!)!.sellPrice! * i.quantity,
        0,
      );
      expect(itemById(id)!.sellPrice!).toBeGreaterThan(cost);
      expect(mealBoostOf(id)).toBe('fishing');
    }
    expect(CAMPFIRE_RECIPES).toContain('grilled_shrimp');
  });
});
