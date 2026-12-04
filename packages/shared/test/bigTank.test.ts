// 큰 어항: 물고기 여럿 (BIG_TANK_MAX), 가득 차면 먼저 넣은 물고기를 놓아줌, 물고기 크기대로 그림
import { describe, expect, it } from 'vitest';
import {
  BIG_TANK_MAX,
  FURNITURE,
  RECIPES,
  addTankFish,
  cleanDecorLabel,
  decorAllowed,
  decorFoot,
  itemById,
  tankCapacity,
  tankFishScale,
  tankFishes,
} from '../src/index.ts';

describe('큰 어항', () => {
  it('물고기 목록: 작은 어항 1마리, 큰 어항은 쉼표로 BIG_TANK_MAX마리까지, 모르는 물고기는 뺌', () => {
    expect(tankCapacity('fish_tank')).toBe(1);
    expect(tankCapacity('big_tank')).toBe(BIG_TANK_MAX);
    expect(tankCapacity('bed')).toBe(0);
    expect(tankFishes('fish_tank', 'carp')).toEqual(['carp']);
    expect(tankFishes('big_tank', 'carp,hoe,crucian')).toEqual(['carp', 'crucian']);
    expect(tankFishes('big_tank', 'carp,carp,carp,carp,carp,carp')).toHaveLength(BIG_TANK_MAX);
    expect(tankFishes('big_tank', '')).toEqual([]);
    expect(cleanDecorLabel('big_tank', 'carp,<b>,crucian')).toBe('carp,crucian');
  });

  it('넣기: 자리가 있으면 더하고, 가득 차면 가장 먼저 넣은 물고기를 놓아줌', () => {
    let label = '';
    for (const id of ['crucian', 'carp', 'mackerel', 'crucian']) {
      const r = addTankFish('big_tank', label, id);
      expect(r.freed).toBeUndefined();
      label = r.label;
    }
    expect(label).toBe('crucian,carp,mackerel,crucian');
    const full = addTankFish('big_tank', label, 'golden_carp');
    expect(full).toEqual({
      label: 'carp,mackerel,crucian,golden_carp',
      freed: 'crucian',
      count: 4,
    });
    expect(addTankFish('fish_tank', 'carp', 'crucian')).toEqual({
      label: 'crucian',
      freed: 'carp',
      count: 1,
    });
  });

  it('그림 크기: 큰 물고기일수록 크게 (0.35 ~ 0.75)', () => {
    const crucian = tankFishScale('crucian');
    const carp = tankFishScale('carp');
    expect(carp).toBeGreaterThan(crucian);
    for (const s of [crucian, carp, tankFishScale('golden_carp')]) {
      expect(s).toBeGreaterThanOrEqual(0.35);
      expect(s).toBeLessThanOrEqual(0.75);
    }
  });

  it('집 안 3×1 가구, 작업대에서 어항으로 만들고 재료값보다 싸게 팜', () => {
    expect(FURNITURE).toContain('big_tank');
    expect(decorAllowed('big_tank', 'house')).toBe(true);
    expect(decorAllowed('big_tank', 'farm')).toBe(false);
    expect(decorFoot('big_tank')).toEqual([3, 1]);
    const recipe = RECIPES.find((r) => r.id === 'big_tank')!;
    expect(recipe.station).toBe('craft');
    const parts = recipe.options[0]!;
    expect(parts.some((p) => 'itemId' in p && p.itemId === 'fish_tank')).toBe(true);
    const cost = parts.reduce(
      (a, p) => a + ('itemId' in p ? (itemById(p.itemId)?.sellPrice ?? 0) * p.quantity : 0),
      0,
    );
    expect(itemById('big_tank')!.sellPrice).toBeLessThan(cost);
  });
});
