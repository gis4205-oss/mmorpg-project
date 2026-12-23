// 섬 설비: 건조대·벌통 (islandWorks.ts)
import { describe, expect, it } from 'vitest';
import {
  BEEHIVE,
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  DECOR_BLOCKS,
  DRYING_RACK,
  DRY_MAX,
  DRY_RECIPES,
  DRY_SET,
  FLOWER_HONEY,
  HONEY,
  HONEY_DAYS,
  RECIPES,
  WORK_MAX,
  bedsNear,
  cleanDecorLabel,
  decorAllowed,
  dryRecipeOf,
  encodeRack,
  honeyDays,
  honeyOf,
  honeyReady,
  isDecorKind,
  isDish,
  isIslandWork,
  itemById,
  itemSources,
  itemUses,
  keepsDay,
  mealBoostOf,
  placeProblem,
  rackDaysLeft,
  rackLoad,
  rackSets,
  seasonOfDay,
} from '../src/index.ts';

const free = {
  mapBlocked: false,
  reserved: false,
  tilled: false,
  occupied: false,
  water: false,
  someoneThere: false,
  count: 0,
};

describe('섬 설비', () => {
  it('작업대에서 만들어 섬(밖)에만, 종류마다 한도까지', () => {
    for (const kind of [DRYING_RACK, BEEHIVE] as const) {
      expect(isDecorKind(kind) && isIslandWork(kind) && keepsDay(kind)).toBe(true);
      expect(DECOR_BLOCKS[kind]).toBe(true);
      expect(decorAllowed(kind, 'farm')).toBe(true);
      expect(decorAllowed(kind, 'house')).toBe(false);
      const r = RECIPES.find((x) => x.output.itemId === kind)!;
      expect(r.station).toBe('craft');
      // 만들어 파는 것이 재료값보다 비싸지 않음
      const cost = r.options[0]!.reduce(
        (n, i) => n + (itemById(i.itemId!)?.sellPrice ?? 0) * i.quantity,
        0,
      );
      expect(itemById(kind)!.sellPrice!).toBeLessThanOrEqual(cost);
      const works = (count: number) => ({
        name: itemById(kind)!.name,
        count,
        max: WORK_MAX[kind]!,
      });
      expect(placeProblem({ ...free, works: works(WORK_MAX[kind]! - 1) })).toBeNull();
      expect(placeProblem({ ...free, works: works(WORK_MAX[kind]!) })).toContain('개까지');
    }
    expect(isIslandWork('bench')).toBe(false);
    expect(isIslandWork('toString')).toBe(false);
    expect(keepsDay('apple_tree')).toBe(true);
    expect(keepsDay('bench')).toBe(false);
  });

  it('말린 것은 재료 세 개보다 비싸고(두 배는 안 됨) 요리로 치며 덤이 있음', () => {
    for (const r of DRY_RECIPES) {
      const input = itemById(r.input)!;
      const out = itemById(r.id)!;
      expect(out.sellPrice!).toBeGreaterThan(input.sellPrice! * DRY_SET);
      expect(out.sellPrice!).toBeLessThan(input.sellPrice! * DRY_SET * 2);
      expect(isDish(r.id)).toBe(true);
      expect(mealBoostOf(r.id)).not.toBeNull();
      expect(dryRecipeOf(r.input)).toBe(r);
      expect(itemSources(r.id).some((s) => s.includes('건조대'))).toBe(true);
      expect(itemUses(r.input).some((s) => s.includes('건조대'))).toBe(true);
    }
    expect(itemSources(HONEY)[0]).toContain('벌통');
    expect(itemSources(FLOWER_HONEY)[0]).toContain('꽃 화단');
    expect(itemUses(DRYING_RACK).join()).toContain('시금치');
    expect(itemUses(BEEHIVE).join()).toContain('꿀');
  });

  it('건조대: 세 개에 한 벌, 다섯 벌까지. 이상한 저장 값은 빈 건조대', () => {
    expect(rackSets(2)).toBe(0);
    expect(rackSets(3)).toBe(1);
    expect(rackSets(99)).toBe(DRY_MAX);
    const load = rackLoad('dried_namul:3')!;
    expect(encodeRack(load)).toBe('dried_namul:3');
    expect(rackDaysLeft(load, 10, 10)).toBe(2);
    expect(rackDaysLeft(load, 10, 12)).toBe(0);
    expect(rackDaysLeft(load, undefined, 12)).toBe(0);
    expect(cleanDecorLabel(DRYING_RACK, 'dried_namul:3')).toBe('dried_namul:3');
    expect(cleanDecorLabel(DRYING_RACK, 'dried_namul:99')).toBe(`dried_namul:${DRY_MAX}`);
    for (const bad of ['', 'dried_namul', 'dried_namul:0', 'gold:3', 'spinach:2', null, 7])
      expect(cleanDecorLabel(DRYING_RACK, bad)).toBe('');
    expect(cleanDecorLabel(BEEHIVE, 'dried_namul:3')).toBe('');
  });

  it('벌통: 겨울을 뺀 사흘, 꽃 화단이 가까이 셋이면 꽃꿀', () => {
    expect(honeyDays(5, 5)).toBe(0);
    expect(honeyReady(5, 7)).toBe(false);
    expect(honeyReady(5, 8)).toBe(true);
    expect(honeyDays(5, 500)).toBe(HONEY_DAYS);
    expect(honeyDays(undefined, 0)).toBe(HONEY_DAYS);
    // 겨울 첫날 앞날에 거두면 봄이 되어야 다시 참
    const winter = DAYS_PER_SEASON * 3;
    expect(seasonOfDay(winter)).toBe('winter');
    expect(honeyDays(winter - 1, winter + 20)).toBe(0);
    expect(honeyDays(winter - 2, winter + 20)).toBe(1);
    expect(honeyReady(winter - 1, DAYS_PER_YEAR + 1)).toBe(false);
    expect(honeyReady(winter - 1, DAYS_PER_YEAR + 2)).toBe(true);
    const bed = (x: number, y: number) => ({ x, y, kind: 'flower_bed' });
    const hive = { x: 10, y: 10 };
    expect(
      bedsNear(hive, [bed(7, 7), bed(13, 10), bed(14, 10), { ...bed(9, 9), kind: 'fence' }]),
    ).toBe(2);
    expect(honeyOf(2)).toBe(HONEY);
    expect(honeyOf(3)).toBe(FLOWER_HONEY);
  });
});
