// 동굴 층 (shared caveFloors.ts): 층마다 맵·구덩이·광석, 저장값 정리, 부탁에 안 나옴
import { describe, expect, it } from 'vitest';
import {
  CAVE_FLOORS,
  CAVE_ROPE,
  GATHER_KINDS,
  INTERACT_RANGE,
  RECIPES,
  SEASONS,
  SMELT_RECIPES,
  canGoDown,
  caveFloor,
  caveHole,
  cleanCaveDepth,
  cleanCollection,
  isCaveMap,
  itemById,
  itemSources,
  itemUses,
  mapInfo,
  requestCandidates,
  tileBlocked,
  DEEP_ORES,
  buyerOf,
} from '../src/index.ts';

describe('동굴 층', () => {
  it('구덩이마다 밧줄 거는 점이 있고, 거기서 닿는 곳에 아래층 포털이 있음', () => {
    for (const f of CAVE_FLOORS) {
      const up = mapInfo(f.from);
      const rope = up.points.rope!;
      expect(rope, f.from).toBeDefined();
      expect(tileBlocked(up.grid, rope.tileX, rope.tileY)).toBe(false);
      const hole = up.portals.find((p) => p.targetMap === f.map)!;
      expect(hole, f.map).toBeDefined();
      const dx = Math.max(hole.x / 16 - rope.tileX, rope.tileX - (hole.x + hole.width) / 16 + 1, 0);
      const dy = Math.max(
        hole.y / 16 - rope.tileY,
        rope.tileY - (hole.y + hole.height) / 16 + 1,
        0,
      );
      expect(Math.max(dx, dy)).toBeLessThanOrEqual(INTERACT_RANGE);
      // 올라가는 길도 있음
      expect(mapInfo(f.map).portals.some((p) => p.targetMap === f.from)).toBe(true);
      expect(caveHole(f.from)).toBe(f);
      expect(caveFloor(f.map)).toBe(f);
    }
    expect(CAVE_FLOORS.map((f) => f.depth)).toEqual([2, 3]);
    // 마지막 층에는 더 내려갈 곳이 없음
    expect(caveHole('cave3')).toBeUndefined();
  });

  it('밧줄을 건 층까지만 갈 수 있고, 동굴이 아닌 곳은 언제나', () => {
    expect(canGoDown('cave2', undefined)).toBe(false);
    expect(canGoDown('cave2', 2)).toBe(true);
    expect(canGoDown('cave3', 2)).toBe(false);
    expect(canGoDown('cave3', 3)).toBe(true);
    for (const m of ['cave', 'town', 'hill']) expect(canGoDown(m, undefined)).toBe(true);
    expect(['cave', 'cave2', 'cave3', 'hill'].map(isCaveMap)).toEqual([true, true, true, false]);
  });

  it('저장값 정리: 이상한 값은 1층, 너무 깊으면 가장 깊은 층', () => {
    expect([undefined, null, 'x', 0, 1, -3, NaN].map(cleanCaveDepth)).toEqual(
      Array(7).fill(undefined),
    );
    expect(cleanCaveDepth(2)).toBe(2);
    expect(cleanCaveDepth(99)).toBe(3);
    expect(cleanCollection({ caveDepth: 3 }).caveDepth).toBe(3);
    expect('caveDepth' in cleanCollection({ caveDepth: 1 })).toBe(false);
  });

  it('광석은 아래층에만 있고, 나오는 것·주괴·가구가 이어짐. 곡괭이가 앞 칸에서 닿음', () => {
    const maps = (kind: string) =>
      (['cave', 'cave2', 'cave3'] as const).filter((m) =>
        mapInfo(m).gather.some((g) => g.kind === kind),
      );
    expect(maps('silver')).toEqual(['cave2', 'cave3']);
    expect(maps('moonstone')).toEqual(['cave3']);
    for (const [kind, ore, bar, made] of [
      ['silver', 'silver_ore', 'silver_bar', 'silver_candle'],
      ['moonstone', 'moon_ore', 'moon_bar', 'moon_lamp'],
    ] as const) {
      expect(GATHER_KINDS.find((k) => k.id === kind)!.drops[0]!.itemId).toBe(ore);
      const smelt = SMELT_RECIPES.find((r) => r.id === bar)!;
      expect(smelt.input[0]!.itemId).toBe(ore);
      const recipe = RECIPES.find((r) => r.output.itemId === made)!;
      expect(recipe.options[0]!.some((i) => i.itemId === bar)).toBe(true);
      // 만들어 팔아도 재료를 그대로 파는 것보다 이득이 아님 (가구)
      const worth = recipe.options[0]!.reduce(
        (a, i) => a + itemById(i.itemId)!.sellPrice! * i.quantity,
        0,
      );
      expect(itemById(made)!.sellPrice!).toBeLessThan(worth);
      expect(itemSources(ore).length).toBeGreaterThan(0);
    }
    for (const m of ['cave2', 'cave3'] as const)
      for (const g of mapInfo(m).gather)
        expect(tileBlocked(mapInfo(m).grid, g.tileX, g.tileY + 1), `${m} ${g.id}`).toBe(false);
  });

  it('밧줄은 처음부터 만들 수 있고 쓰임새가 적힘. 아래층 광석은 주민이 부탁하지 않음', () => {
    const r = RECIPES.find((x) => x.output.itemId === CAVE_ROPE)!;
    expect([r.station, r.level]).toEqual(['craft', 1]);
    expect(itemUses(CAVE_ROPE).join()).toContain('구덩이');
    for (const s of SEASONS) {
      const all = Object.values(requestCandidates(s)).flat();
      expect(all).not.toContain('silver_ore');
      expect(all).not.toContain('moon_ore');
      expect(all).toContain('iron_ore');
    }
  });

  it('아래층 광석: 대장간이 사고, 의뢰·부탁 안내는 없음', () => {
    for (const id of DEEP_ORES) {
      expect(buyerOf(id)).toBe('smith');
      expect(itemUses(id).some((s) => s.includes('의뢰'))).toBe(false);
      for (const season of SEASONS)
        expect(Object.values(requestCandidates(season)).flat()).not.toContain(id);
    }
    expect(itemUses('iron_ore').some((s) => s.includes('의뢰'))).toBe(true);
  });
});
