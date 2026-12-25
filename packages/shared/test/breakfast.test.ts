import { describe, expect, it } from 'vitest';
import {
  BREAKFAST_BONUS,
  OVERFULL_MAX,
  WEATHER_BONUS,
  WARM_DISHES,
  COOL_DISHES,
  breakfastMood,
  suitsWeather,
  morningNotice,
  SLEEP_BONUS,
  WARMTH_SLEEP_MAX,
  breakfastEnergy,
  isBreakfast,
  isBreakfastTime,
  isDish,
  isSeasonStart,
  seasonNotice,
  MORNING_NOTICE,
  wantsMorningNotice,
} from '../src/index.ts';

describe('계절이 바뀌는 날', () => {
  it('계절 첫날만, 이번 계절 작물 이름과 시든 작물 안내', () => {
    expect([0, 1, 27, 28, 56, 84, 112].map(isSeasonStart)).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
      true,
    ]);
    const winter = seasonNotice('winter');
    expect(winter).toContain('겨울이 왔어요');
    expect(winter).toContain('쪽파');
    expect(winter).toContain('시든 지난 계절 작물');
    expect(seasonNotice('autumn')).toContain('호박');
  });
});

describe('든든한 아침', () => {
  it('아침 6시부터 10시 전까지', () => {
    expect([5, 6, 9, 10, 20].map(isBreakfastTime)).toEqual([false, true, true, false, false]);
  });

  it('요리로 만든 음식만 (씨앗·채집물은 아님)', () => {
    expect(isDish('baked_potato')).toBe(true);
    expect(isDish('seaweed_soup')).toBe(true);
    expect(isDish('potato')).toBe(false);
    expect(isDish('wood')).toBe(false);
    // 절임 항아리에서 나온 것도 요리 (아침 덤·소풍 도시락)
    expect(isDish('kimchi')).toBe(true);
    expect(isDish('apple_syrup')).toBe(true);
    expect(isDish('napa_cabbage')).toBe(false);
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

  it('날씨에 맞는 아침: 비·바람·겨울엔 따뜻한 국물, 여름 맑은 날엔 시원한 것', () => {
    expect(breakfastMood('rain', 'spring')).toBe('warm');
    expect(breakfastMood('wind', 'autumn')).toBe('warm');
    expect(breakfastMood('sunny', 'winter')).toBe('warm');
    expect(breakfastMood('sunny', 'summer')).toBe('cool');
    expect(breakfastMood('sunny', 'spring')).toBeNull();
    expect(suitsWeather('seaweed_soup', 'rain', 'spring')).toBe(true);
    expect(suitsWeather('berry_juice', 'rain', 'spring')).toBe(false);
    expect(suitsWeather('berry_juice', 'sunny', 'summer')).toBe(true);
    expect(suitsWeather('baked_potato', 'sunny', 'spring')).toBe(false);
    // 날씨 요리는 모두 실제 요리
    for (const id of [...WARM_DISHES, ...COOL_DISHES]) expect(isDish(id), id).toBe(true);
    expect(morningNotice('sunny', 'spring')).toBe(MORNING_NOTICE);
    expect(morningNotice('rain', 'spring')).toContain('따뜻한 국물');
    expect(morningNotice('sunny', 'summer')).toContain('시원한');
    expect(morningNotice('sunny', 'spring', 'rain')).toBe(`${MORNING_NOTICE} 내일은 비 예보예요.`);
  });

  it('음식 + 덤, 최대치 위로 잠 덤과 합쳐 (날씨 덤까지 OVERFULL_MAX)', () => {
    expect(OVERFULL_MAX).toBe(SLEEP_BONUS + WARMTH_SLEEP_MAX + BREAKFAST_BONUS + WEATHER_BONUS);
    expect(breakfastEnergy(150, 150, 30, true)).toBe(200);
    expect(breakfastEnergy(50, 150, 30, true)).toBe(50 + 30 + BREAKFAST_BONUS + WEATHER_BONUS);
    expect(breakfastEnergy(50, 150, 30)).toBe(50 + 30 + BREAKFAST_BONUS);
    expect(breakfastEnergy(150, 150, 30)).toBe(190);
    // 자고 일어나 +20인 상태에서도 아침 덤만큼 더
    expect(breakfastEnergy(170, 150, 45)).toBe(190);
    // 이미 그보다 많으면 줄지 않음
    expect(breakfastEnergy(195, 150, 30)).toBe(195);
  });
});
