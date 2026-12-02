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
} from '../src/index.ts';

const at = (level: number) => LEVEL_XP[level - 1]!;

describe('숙련도 보상', () => {
  it('Lv8: 수확 2배 10%, 채집 2배 50%, 낚시 칸 +15%, 음식 +20%', () => {
    expect([at(4), at(5), at(8)].map(harvestDoubleChance)).toEqual([0, 0.05, 0.1]);
    expect([4, 5, 8].map(doubleChance)).toEqual([0.2, 0.35, 0.5]);
    expect([at(4), at(5), at(8)].map(skillGauge)).toEqual([0.05, 0.1, 0.15]);
    const potato = itemById('baked_potato')!; // 30
    expect([at(4), at(5), at(8)].map((xp) => foodEnergy(potato, xp))).toEqual([30, 33, 36]);
  });

  it('Lv10 칭호: Lv10인 숙련도 중 XP가 가장 많은 것, 없으면 빈 글', () => {
    expect(titleOf(emptySkills())).toBe('');
    expect(titleOf({ ...emptySkills(), fishing: at(9) })).toBe('');
    expect(titleOf({ ...emptySkills(), fishing: at(10) })).toBe(SKILL_TITLES.fishing);
    expect(titleOf({ ...emptySkills(), fishing: at(10), cooking: at(10) + 50 })).toBe(
      '마을의 요리사',
    );
    // 보상 표에도 Lv8·Lv10이 빠짐없이
    for (const s of ['farming', 'foraging', 'fishing', 'cooking'] as const) {
      expect(LEVEL_REWARDS[s]?.[8], s).toBeTruthy();
      expect(LEVEL_REWARDS[s]?.[10], s).toContain(SKILL_TITLES[s]);
    }
  });
});
