import { describe, expect, it } from 'vitest';
import {
  BREAKFAST_BONUS,
  OVERFULL_MAX,
  SLEEP_BONUS,
  breakfastEnergy,
  isBreakfast,
  isBreakfastTime,
  isDish,
  MORNING_NOTICE,
  wantsMorningNotice,
} from '../src/index.ts';

describe('든든한 아침', () => {
  it('아침 6시부터 10시 전까지', () => {
    expect([5, 6, 9, 10, 20].map(isBreakfastTime)).toEqual([false, true, true, false, false]);
  });

  it('요리로 만든 음식만 (씨앗·채집물은 아님)', () => {
    expect(isDish('baked_potato')).toBe(true);
    expect(isDish('seaweed_soup')).toBe(true);
    expect(isDish('potato')).toBe(false);
    expect(isDish('wood')).toBe(false);
  });

  it('하루에 한 번, 아침 시간에 요리만', () => {
    expect(isBreakfast({ hour: 7, itemId: 'baked_potato', eaten: false })).toBe(true);
    expect(isBreakfast({ hour: 7, itemId: 'baked_potato', eaten: true })).toBe(false);
    expect(isBreakfast({ hour: 12, itemId: 'baked_potato', eaten: false })).toBe(false);
  });

  it('아침 알림: 아침 시간이고 아직 안 먹었을 때만', () => {
    expect(wantsMorningNotice(6, false)).toBe(true);
    expect(wantsMorningNotice(9, true)).toBe(false);
    expect(wantsMorningNotice(14, false)).toBe(false);
    expect(MORNING_NOTICE).toContain('든든한 아침');
  });

  it('음식 + 덤, 최대치 위로 잠 덤과 합쳐 OVERFULL_MAX까지', () => {
    expect(OVERFULL_MAX).toBe(SLEEP_BONUS + BREAKFAST_BONUS);
    expect(breakfastEnergy(50, 150, 30)).toBe(50 + 30 + BREAKFAST_BONUS);
    expect(breakfastEnergy(150, 150, 30)).toBe(190);
    // 자고 일어나 +20인 상태에서도 아침 덤만큼 더
    expect(breakfastEnergy(170, 150, 45)).toBe(190);
    // 이미 그보다 많으면 줄지 않음
    expect(breakfastEnergy(195, 150, 30)).toBe(195);
  });
});
