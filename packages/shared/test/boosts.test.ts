// 오늘의 작은 운·음식 덤 규칙 (boosts.ts)
import { describe, expect, it } from 'vitest';
import {
  BOOST_BONUS,
  ITEMS,
  MEAL_BOOSTS,
  boostBonus,
  dayLuck,
  emptySkills,
  isDish,
  itemById,
  itemUses,
  luckNotice,
  mealBoostOf,
  mealMinutes,
  rollGather,
  type GatherKind,
} from '../src/index.ts';

describe('오늘의 작은 운', () => {
  it('나흘마다 네 가지가 한 번씩, 같은 날은 늘 같음', () => {
    const orders = new Set<string>();
    for (let d = 0; d < 400; d += 4) {
      const ids = [0, 1, 2, 3].map((i) => dayLuck(d + i).id);
      expect([...ids].sort()).toEqual(['calm', 'farming', 'fishing', 'foraging']);
      expect(ids).toEqual([0, 1, 2, 3].map((i) => dayLuck(d + i).id));
      orders.add(ids.join());
    }
    // 차례가 늘 같지 않음
    expect(orders.size).toBeGreaterThan(8);
  });

  it('느긋한 날은 알리지 않음', () => {
    for (let d = 0; d < 40; d++) {
      const calm = dayLuck(d).id === 'calm';
      expect(luckNotice(d) === null).toBe(calm);
    }
  });
});

describe('음식 덤', () => {
  it('요리는 모두 덤이 있고, 요리가 아닌 것은 없음', () => {
    for (const i of ITEMS) expect(mealBoostOf(i.id) !== null, i.id).toBe(isDish(i.id));
    for (const id of Object.keys(MEAL_BOOSTS)) expect(itemById(id)?.kind, id).toBe('food');
    expect(mealBoostOf('constructor')).toBeNull();
    expect(mealBoostOf(undefined)).toBeNull();
  });

  it('설명 카드에 한 줄', () => {
    expect(itemUses('grilled_fish').join()).toContain('20분 동안 낚시 잡기 칸 +5%');
    expect(itemUses('wild_berry').join()).not.toContain('동안');
  });

  it('남은 시간은 올림', () => {
    expect([1, 60_000, 60_001, 0].map(mealMinutes)).toEqual(['1분', '1분', '2분', '1분']);
  });
});

describe('덤 더하기', () => {
  const day = (id: string) => [0, 1, 2, 3].find((d) => dayLuck(d).id === id)!;

  it('운과 음식은 더해지고, 다른 갈래에는 없음', () => {
    expect(boostBonus('fishing', day('calm'), null)).toBe(0);
    expect(boostBonus('fishing', day('fishing'), null)).toBe(BOOST_BONUS);
    expect(boostBonus('fishing', day('calm'), 'fishing')).toBe(BOOST_BONUS);
    expect(boostBonus('fishing', day('fishing'), 'fishing')).toBe(BOOST_BONUS * 2);
    expect(boostBonus('farming', day('fishing'), 'fishing')).toBe(0);
  });

  it('채집 2개 확률에 더해짐', () => {
    const kind = {
      id: 'k',
      name: 'k',
      hits: 1,
      xp: 1,
      frame: 0,
      drops: [{ itemId: 'branch', quantity: 1 }],
    } as GatherKind;
    const roll = (boost: number) =>
      rollGather(kind, 'spring', emptySkills(), () => 0.07, undefined, boost);
    expect(roll(0.05)?.doubled).toBe(false);
    expect(roll(0.1)?.doubled).toBe(true);
  });
});
