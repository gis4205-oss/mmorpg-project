// 화면 효과: 시간대 색, 불빛 밝기, 날씨 파티클 고르기 — docs/ART_STYLE.md
import { describe, expect, it } from 'vitest';
import { SEASONS, WEATHERS, type Season, type Weather } from '@mmo/shared';
import {
  INDOOR_MAPS,
  isFireflyHour,
  lightLevel,
  skyTint,
  weatherFx,
} from '../src/world/ambience.ts';

describe('화면 효과', () => {
  it('낮에는 색이 없고, 밤에는 남색으로 가장 진함', () => {
    expect(skyTint(12, 0).alpha).toBe(0);
    expect(skyTint(23, 0)).toEqual({ color: 0x0b1030, alpha: 0.45 });
    expect(skyTint(2, 30)).toEqual({ color: 0x0b1030, alpha: 0.45 });
  });

  it('노을·새벽은 따뜻하거나 보랏빛이고, 시각에 따라 이어짐', () => {
    const dusk = skyTint(18, 0);
    expect(dusk.color).toBe(0xff7a3a);
    expect(dusk.alpha).toBeCloseTo(0.2);
    // 해 질 녘에서 밤까지 진하기가 점점 커짐
    const a = [17, 18, 19, 20, 21].map((h) => skyTint(h, 0).alpha);
    for (let i = 1; i < a.length; i++) expect(a[i]!).toBeGreaterThanOrEqual(a[i - 1]!);
    // 진하기 0인 지점의 색이 섞여 들지 않음 (아침 7시는 주황 그대로 옅어짐)
    expect(skyTint(7, 0).color).toBe(0xffa060);
  });

  it('불빛은 저녁에 켜져 밤새 켜지고 아침에 꺼짐', () => {
    expect(lightLevel(12, 0)).toBe(0);
    expect(lightLevel(18, 30)).toBeCloseTo(0.5);
    expect(lightLevel(22, 0)).toBe(1);
    expect(lightLevel(3, 0)).toBe(1);
    expect(lightLevel(7, 0)).toBe(0);
  });

  it('계절 × 날씨마다 맞는 파티클 (낮 12시)', () => {
    const precip = (season: Season, weather: Weather | string | undefined) =>
      weatherFx(season, weather, 12, 'town').precip;
    const table: Record<Season, Record<Weather, string | null>> = {
      spring: { sunny: 'lightPetal', rain: 'rain', wind: 'petal', snow: 'snow' },
      summer: { sunny: null, rain: 'shower', wind: 'leaf', snow: 'snow' },
      autumn: { sunny: 'lightFallLeaf', rain: 'rain', wind: 'fallLeaf', snow: 'snow' },
      // 겨울 비는 운영자 명령으로만: 눈으로 내림
      winter: { sunny: null, rain: 'snow', wind: 'flurry', snow: 'snow' },
    };
    for (const season of SEASONS)
      for (const weather of WEATHERS)
        expect(precip(season, weather), `${season} ${weather}`).toBe(table[season][weather]);
    for (const season of SEASONS) expect(precip(season, undefined)).toBeNull();
    expect(precip('spring', 'fog')).toBeNull();
  });

  it('여름 맑은 낮에만 따뜻한 색', () => {
    expect(weatherFx('summer', 'sunny', 12).warm).toBe(true);
    expect(weatherFx('summer', 'sunny', 6).warm).toBe(true);
    expect(weatherFx('summer', 'sunny', 19).warm).toBe(false);
    expect(weatherFx('summer', 'sunny', 23).warm).toBe(false);
    expect(weatherFx('summer', 'wind', 12).warm).toBe(false);
    expect(weatherFx('summer', 'rain', 12).warm).toBe(false);
    expect(weatherFx('spring', 'sunny', 12).warm).toBe(false);
  });

  it('반딧불: 여름 맑음·바람 밤 20시~4시 전', () => {
    for (let h = 0; h < 24; h++) expect(isFireflyHour(h), `${h}시`).toBe(h >= 20 || h < 4);
    for (const h of [20, 22, 0, 3]) {
      expect(weatherFx('summer', 'sunny', h).fireflies, `맑음 ${h}시`).toBe(true);
      expect(weatherFx('summer', 'wind', h).fireflies, `바람 ${h}시`).toBe(true);
    }
    for (const h of [4, 12, 19]) expect(weatherFx('summer', 'sunny', h).fireflies).toBe(false);
    // 여름 밤 바람: 잎과 반딧불이 같이
    expect(weatherFx('summer', 'wind', 22)).toEqual({
      precip: 'leaf',
      fireflies: true,
      warm: false,
    });
    expect(weatherFx('summer', 'sunny', 22)).toEqual({
      precip: null,
      fireflies: true,
      warm: false,
    });
    // 비·눈 오는 밤, 다른 계절에는 없음
    expect(weatherFx('summer', 'rain', 22).fireflies).toBe(false);
    expect(weatherFx('summer', 'snow', 22).fireflies).toBe(false);
    for (const season of ['spring', 'autumn', 'winter'] as const)
      expect(weatherFx(season, 'sunny', 22).fireflies).toBe(false);
  });

  it('동굴·집 안에는 아무 효과도 없음', () => {
    for (const map of INDOOR_MAPS)
      for (const season of SEASONS)
        for (const weather of WEATHERS)
          for (const h of [12, 22])
            expect(weatherFx(season, weather, h, map)).toEqual({
              precip: null,
              fireflies: false,
              warm: false,
            });
    // 바깥 맵(또는 맵을 모를 때)은 그대로
    expect(weatherFx('winter', 'snow', 12).precip).toBe('snow');
  });
});
