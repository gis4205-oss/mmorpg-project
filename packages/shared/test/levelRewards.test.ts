// 숙련도 빈 레벨 보상 (GAME_DATA.md 6장): 모든 Lv9, 농사 Lv4, 채집 Lv6·7, 낚시 Lv4·6
import { describe, expect, it } from 'vitest';
import {
  LEVEL_REWARDS,
  LEVEL_XP,
  SKILLS,
  doubleChance,
  foodEnergy,
  harvestDoubleChance,
  itemById,
  rareChance,
  sellPriceFor,
  skillGauge,
  emptySkills,
} from '../src/index.ts';

/** 그 레벨이 막 된 XP */
const at = (level: number) => LEVEL_XP[level - 1]!;

describe('숙련도 레벨 보상', () => {
  it('모든 숙련도의 Lv9에 보상이 있고, 농사·채집·낚시는 Lv2~10이 비지 않음', () => {
    for (const s of SKILLS) expect(LEVEL_REWARDS[s]?.[9], s).toBeTruthy();
    // 물건 id가 그대로 보이지 않게
    for (const text of Object.values(LEVEL_REWARDS.cooking ?? {}))
      expect(text).not.toMatch(/[a-z]{3,}/);
    for (const s of ['farming', 'foraging', 'fishing'] as const)
      for (let lv = 2; lv <= 10; lv++) expect(LEVEL_REWARDS[s]?.[lv], `${s} Lv${lv}`).toBeTruthy();
  });

  it('농사: 수확 2배 Lv4 3% → Lv5 5% → Lv8 10% → Lv9 15%', () => {
    expect(harvestDoubleChance(at(3))).toBe(0);
    expect(harvestDoubleChance(at(4))).toBe(0.03);
    expect(harvestDoubleChance(at(5))).toBe(0.05);
    expect(harvestDoubleChance(at(8))).toBe(0.1);
    expect(harvestDoubleChance(at(9))).toBe(0.15);
  });

  it('채집: 2개 확률 Lv7 42%·Lv9 60%, 깊은숲 판매가 Lv6 +20%', () => {
    expect(doubleChance(6)).toBe(0.35);
    expect(doubleChance(7)).toBe(0.42);
    expect(doubleChance(9)).toBe(0.6);
    const xp = (lv: number) => ({ ...emptySkills(), foraging: at(lv) });
    expect(sellPriceFor('old_wood', 100, xp(5))).toBe(110);
    expect(sellPriceFor('old_wood', 100, xp(6))).toBe(120);
    expect(sellPriceFor('wood', 100, xp(9))).toBe(100);
  });

  it('낚시: 게이지 Lv4 +7%·Lv6 +12%, 희귀 확률 Lv9에 +1%p 더', () => {
    expect(skillGauge(at(4))).toBe(0.07);
    expect(skillGauge(at(6))).toBe(0.12);
    expect(skillGauge(at(8))).toBe(0.15);
    expect(rareChance(at(9)) - rareChance(at(8))).toBeCloseTo(0.015);
  });

  it('요리: 음식 기력 Lv9 +30%', () => {
    const potato = itemById('baked_potato')!;
    expect(foodEnergy(potato, at(8))).toBe(36);
    expect(foodEnergy(potato, at(9))).toBe(39);
  });
});
