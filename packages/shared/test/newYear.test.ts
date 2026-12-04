// 새해 첫날 인사 (src/newYear.ts): 봄 1~3일(2년차부터) 다섯 주민의 편지, 모락의 떡국
import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_YEAR,
  NEW_YEAR_DAYS,
  NEW_YEAR_DISH,
  NEW_YEAR_LETTERS,
  RESIDENTS,
  WARM_DISHES,
  attachProblem,
  goalAccepts,
  isCollectible,
  isBreakfast,
  itemById,
  itemSources,
  newYearKey,
  newYearNotice,
  newYearOf,
} from '../src/index.ts';

describe('새해 첫날 인사', () => {
  it('2년차부터 해마다 봄 1~3일, 첫해와 그 밖의 날은 아님', () => {
    expect(newYearOf(0)).toBeNull();
    expect(newYearOf(2)).toBeNull();
    expect(newYearOf(DAYS_PER_YEAR - 1)).toBeNull();
    expect(newYearOf(DAYS_PER_YEAR)).toBe(1);
    expect(newYearOf(DAYS_PER_YEAR + NEW_YEAR_DAYS - 1)).toBe(1);
    expect(newYearOf(DAYS_PER_YEAR + NEW_YEAR_DAYS)).toBeNull();
    expect(newYearOf(3 * DAYS_PER_YEAR + 1)).toBe(3);
    expect(newYearKey('c1', 2)).toBe('newyear:c1:2');
    expect(newYearNotice(2)).toContain('2년차 봄');
  });

  it('다섯 주민이 한 통씩, 떡국은 모락만', () => {
    expect(NEW_YEAR_LETTERS.map((l) => l.resident).sort()).toEqual(
      RESIDENTS.map((r) => r.id).sort(),
    );
    expect(NEW_YEAR_LETTERS.filter((l) => l.itemId)).toEqual([
      expect.objectContaining({ resident: 'morak', itemId: NEW_YEAR_DISH }),
    ]);
    for (const l of NEW_YEAR_LETTERS) expect(l.text.length).toBeLessThanOrEqual(120);
  });

  it('떡국: 팔 수 없는 음식, 아침에 먹으면 든든한 아침(따뜻한 요리)', () => {
    const item = itemById(NEW_YEAR_DISH)!;
    expect(item).toMatchObject({ kind: 'food', name: '떡국' });
    expect(item.energy).toBeGreaterThanOrEqual(50);
    expect(item.sellPrice).toBeFalsy();
    expect(isBreakfast({ hour: 7, itemId: NEW_YEAR_DISH, eaten: false })).toBe(true);
    expect(WARM_DISHES).toContain(NEW_YEAR_DISH);
    expect(itemSources(NEW_YEAR_DISH).join(' ')).toContain('새해');
    // 한 해 한 번 받는 것: 남에게 못 주고, 도감(완주 보상)과 마을 의뢰 "요리 아무거나"에서 빠짐
    expect(item.bound).toBe(true);
    expect(attachProblem(item)).toBeTruthy();
    expect(isCollectible(NEW_YEAR_DISH)).toBe(false);
    expect(isCollectible('clam_soup')).toBe(true);
    const anyFood = { kind: 'food' as const, label: '요리', amount: 60 };
    expect(goalAccepts(anyFood, item)).toBe(false);
    expect(goalAccepts(anyFood, itemById('clam_soup'))).toBe(true);
  });
});
