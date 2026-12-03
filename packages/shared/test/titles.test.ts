// 숙련도 Lv8 보상과 Lv10 칭호 (skills.ts)
import { describe, expect, it } from 'vitest';
import {
  LEVEL_REWARDS,
  LEVEL_XP,
  SKILL_TITLES,
  doubleChance,
  emptySkills,
  foodEnergy,
  harvestDoubleChance,
  itemById,
  skillGauge,
  titleOf,
  sortBag,
  emptyInventory,
  TOOLBAR_SIZE,
} from '../src/index.ts';

const at = (level: number) => LEVEL_XP[level - 1]!;

describe('숙련도 보상', () => {
  it('Lv8: 수확 2배 10%, 채집 2배 50%, 낚시 칸 +15%, 음식 +20%', () => {
    expect([at(4), at(5), at(8)].map(harvestDoubleChance)).toEqual([0.03, 0.05, 0.1]);
    expect([4, 5, 8].map(doubleChance)).toEqual([0.2, 0.35, 0.5]);
    expect([at(4), at(5), at(8)].map(skillGauge)).toEqual([0.07, 0.1, 0.15]);
    const potato = itemById('baked_potato')!; // 30
    expect([at(4), at(5), at(8)].map((xp) => foodEnergy(potato, xp))).toEqual([30, 33, 36]);
  });

  it('Lv10 칭호: Lv10인 숙련도 중 XP가 가장 많은 것, 없으면 빈 글', () => {
    expect(titleOf(emptySkills())).toBe('');
    expect(titleOf({ ...emptySkills(), fishing: at(9) })).toBe('');
    expect(titleOf({ ...emptySkills(), fishing: at(10) })).toBe(SKILL_TITLES.fishing);
    expect(titleOf({ ...emptySkills(), fishing: at(10), cooking: at(10) + 50 })).toBe(
      '섬의 요리사',
    );
    // 보상 표에도 Lv8·Lv10이 빠짐없이
    for (const s of ['farming', 'foraging', 'fishing', 'cooking'] as const) {
      expect(LEVEL_REWARDS[s]?.[8], s).toBeTruthy();
      expect(LEVEL_REWARDS[s]?.[10], s).toContain(SKILL_TITLES[s]);
    }
  });
});

describe('가방 정리', () => {
  it('툴바는 그대로, 같은 물건은 모으고(묶음 최대까지) 종류 순, 빈 칸은 뒤로', () => {
    const inv = emptyInventory();
    inv[0] = { itemId: 'hoe', quantity: 1 };
    inv[12] = { itemId: 'baked_potato', quantity: 2 };
    inv[15] = { itemId: 'wood', quantity: 90 };
    inv[18] = { itemId: 'wood', quantity: 30 };
    inv[20] = { itemId: 'potato_seed', quantity: 5 };
    inv[22] = { itemId: 'baked_potato', quantity: 1 };
    const out = sortBag(inv);
    expect(out[0]).toEqual({ itemId: 'hoe', quantity: 1 });
    expect(out.slice(TOOLBAR_SIZE, TOOLBAR_SIZE + 4)).toEqual([
      { itemId: 'potato_seed', quantity: 5 },
      { itemId: 'wood', quantity: 99 },
      { itemId: 'wood', quantity: 21 },
      { itemId: 'baked_potato', quantity: 3 },
    ]);
    expect(out.slice(TOOLBAR_SIZE + 4).every((s) => s === null)).toBe(true);
    expect(out).toHaveLength(inv.length);
  });

  it('툴바에 같은 물건이 있으면 가방 것으로 그 칸을 먼저 채움 (자리는 그대로)', () => {
    const inv = emptyInventory();
    inv[2] = { itemId: 'wood', quantity: 90 };
    inv[4] = { itemId: 'hoe', quantity: 1 };
    inv[TOOLBAR_SIZE + 3] = { itemId: 'wood', quantity: 30 };
    inv[TOOLBAR_SIZE + 6] = { itemId: 'hoe', quantity: 1 };
    const out = sortBag(inv);
    expect(out[2]).toEqual({ itemId: 'wood', quantity: 99 });
    // 괭이는 한 칸에 하나라 가방에 남음
    expect(out[4]).toEqual({ itemId: 'hoe', quantity: 1 });
    expect(out.slice(TOOLBAR_SIZE, TOOLBAR_SIZE + 2)).toEqual([
      { itemId: 'hoe', quantity: 1 },
      { itemId: 'wood', quantity: 21 },
    ]);
    expect(out.slice(TOOLBAR_SIZE + 2).every((s) => s === null)).toBe(true);
  });
});
