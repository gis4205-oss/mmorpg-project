import { describe, expect, it } from 'vitest';
import {
  LEVEL_XP,
  PERKS,
  PERK_LEVEL,
  PERK_LEVELS,
  CROPS,
  type SkillXp,
  SKILLS,
  luckPerkMult,
  mealPerkMult,
  seedItemId,
  seedPerkChance,
  sparePerkChance,
  choosePerkProblem,
  cleanPerks,
  emptySkills,
  fishGaugePerkBonus,
  foodEnergy,
  gatherPerkBonus,
  harvestPerkBonus,
  itemById,
  perkGroup,
  perkPending,
  perksOf,
  rollGather,
  sellPerkBonus,
  sellPriceFor,
  type GatherKind,
} from '../src/index.ts';

const lv5 = LEVEL_XP[PERK_LEVEL - 1]!;

describe('숙련도 특기 (perks.ts)', () => {
  it('숙련도마다 둘씩', () => {
    for (const s of SKILLS) for (const lv of PERK_LEVELS) expect(perksOf(s, lv)).toHaveLength(2);
    expect(PERKS).toHaveLength(SKILLS.length * PERK_LEVELS.length * 2);
    expect(new Set(PERKS.map((p) => p.id)).size).toBe(PERKS.length);
  });

  it('Lv5 전에는 못 고르고, 하나 고르면 그 숙련도는 끝', () => {
    const xp = emptySkills();
    expect(choosePerkProblem({}, xp, 'bumper')).toMatch(/Lv5/);
    xp.farming = lv5;
    expect(choosePerkProblem({}, xp, 'bumper')).toBeNull();
    expect(choosePerkProblem({}, xp, 'nope')).toMatch(/없어요/);
    const perks = { [perkGroup('farming')]: 'bumper' };
    expect(choosePerkProblem(perks, xp, 'market')).toMatch(/이미/);
    // 다른 숙련도는 그 레벨대로
    expect(choosePerkProblem(perks, xp, 'gleaner')).toMatch(/Lv5/);
    expect(perkPending({}, xp)).toEqual([{ skill: 'farming', level: 5 }]);
    expect(perkPending(perks, xp)).toEqual([]);
  });

  it('DB 값 정리: 다른 숙련도의 특기·모르는 값은 버림', () => {
    expect(cleanPerks({ farming5: 'bumper', foraging5: 'market', fishing5: 'x', junk: 1 })).toEqual(
      {
        farming5: 'bumper',
      },
    );
    expect(cleanPerks(null)).toEqual({});
    // 숙련도를 주면 Lv5 아래 특기는 뺌 (옛 스냅샷으로 되돌릴 때)
    expect(
      cleanPerks({ farming5: 'bumper', fishing5: 'patient' }, { ...emptySkills(), fishing: lv5 }),
    ).toEqual({
      fishing5: 'patient',
    });
    expect(cleanPerks(['bumper'])).toEqual({});
  });

  it('Lv10 특기는 Lv5 특기와 따로 고르고, 자리가 바뀐 값은 버림', () => {
    const xp: SkillXp = { ...emptySkills(), farming: LEVEL_XP[8]! };
    expect(choosePerkProblem({}, xp, 'seedkeeper')).toMatch(/Lv10/);
    xp.farming = LEVEL_XP[9]!;
    expect(choosePerkProblem({}, xp, 'seedkeeper')).toBeNull();
    expect(choosePerkProblem({ farming5: 'bumper' }, xp, 'seedkeeper')).toBeNull();
    expect(choosePerkProblem({ farming10: 'easytill' }, xp, 'seedkeeper')).toMatch(/Lv10.*이미/);
    expect(choosePerkProblem({ farming10: 'easytill' }, xp, 'market')).toBeNull();
    expect(perkPending({ farming5: 'bumper' }, xp)).toEqual([{ skill: 'farming', level: 10 }]);
    // Lv5 자리에 Lv10 특기, 그 반대는 버림
    expect(
      cleanPerks({ farming5: 'seedkeeper', farming10: 'bumper', cooking10: 'bigpot' }),
    ).toEqual({
      cooking10: 'bigpot',
    });
    expect(
      cleanPerks({ farming5: 'market', farming10: 'easytill' }, { ...emptySkills(), farming: lv5 }),
    ).toEqual({ farming5: 'market' });
    expect(seedPerkChance({ farming10: 'seedkeeper' })).toBe(0.15);
    expect(seedPerkChance({ farming5: 'seedkeeper' })).toBe(0);
    expect(sparePerkChance({ farming10: 'easytill' }, 'farming')).toBe(0.5);
    expect(sparePerkChance({ farming10: 'easytill' }, 'fishing')).toBe(0);
    expect(luckPerkMult({ foraging10: 'keeneye' })).toBe(2);
    expect(luckPerkMult({})).toBe(1);
    expect(mealPerkMult({ cooking10: 'lasting' })).toBe(1.5);
    for (const c of CROPS) expect(itemById(seedItemId(c.id))?.crop).toBe(c.id);
  });

  it('효과: 고른 것만', () => {
    const all = Object.fromEntries(
      PERKS.filter((_, i) => i % 2 === 0).map((p) => [perkGroup(p.skill, p.level), p.id]),
    );
    expect(harvestPerkBonus(all)).toBe(0.05);
    expect(gatherPerkBonus(all)).toBe(0.1);
    expect(fishGaugePerkBonus(all)).toBe(0.05);
    expect(harvestPerkBonus({})).toBe(0);
    expect(harvestPerkBonus(undefined)).toBe(0);
  });

  it('파는 값: 물건 종류마다 그 특기', () => {
    const trade = {
      farming5: 'market',
      fishing5: 'fishmonger',
      cooking5: 'chef',
      foraging5: 'peddler',
    };
    expect(itemById('strawberry')?.kind).toBe('crop');
    expect(sellPerkBonus('strawberry', trade)).toBe(10);
    expect(sellPerkBonus('strawberry', { farming5: 'bumper' })).toBe(0);
    expect(sellPriceFor('strawberry', 100, emptySkills(), sellPerkBonus('strawberry', trade))).toBe(
      110,
    );
    // 깊은숲 덤과 더해짐 (채집 Lv6 +20% + 숲 장사꾼 +10%)
    const xp = { ...emptySkills(), foraging: LEVEL_XP[5]! };
    expect(sellPriceFor('moss_bloom', 100, xp, sellPerkBonus('moss_bloom', trade))).toBe(130);
    expect(sellPriceFor('moss_bloom', 100, xp)).toBe(120);
    // 요리 +15%: 소수 곱이면 1G 모자라던 값 (Codex 적대 검토)
    for (const base of [420, 360, 220])
      expect(sellPriceFor('x', base, emptySkills(), 15)).toBe((base * 115) / 100);
  });

  it('음식 기력: 든든한 밥 +10%', () => {
    const food = itemById('baked_potato')!;
    expect(food.energy).toBe(30);
    expect(foodEnergy(food, 0)).toBe(30);
    expect(foodEnergy(food, 0, { cooking5: 'hearty' })).toBe(33);
    // 요리 Lv5 덤(+10%)과 더해짐
    expect(foodEnergy(food, LEVEL_XP[4]!, { cooking5: 'hearty' })).toBe(36);
  });

  it('채집 2개: 덤 줍기면 확률이 오름', () => {
    // 2개 판정 바로 앞의 rand 를 0.05 로: Lv1(0%)이면 1개, 덤 줍기(+10%)면 2개
    const kind = {
      id: 'k',
      name: 'k',
      hits: 1,
      xp: 1,
      frame: 0,
      drops: [{ itemId: 'branch', quantity: 1 }],
    } as GatherKind;
    expect(rollGather(kind, 'spring', emptySkills(), () => 0.05)?.quantity).toBe(1);
    expect(
      rollGather(kind, 'spring', emptySkills(), () => 0.05, { foraging5: 'gleaner' })?.quantity,
    ).toBe(2);
  });
});
