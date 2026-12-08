// 해 그림자 (world/sunShadow.ts): 아침은 왼쪽으로 길게, 한낮은 짧게, 저녁은 오른쪽으로, 밤·집 안·궂은 날은 없거나 옅게
import { describe, expect, it } from 'vitest';
import { MAP_DATA } from '@mmo/shared';
import { SUN_SHADOW_ALPHA, shadowCasters, sunCast } from '../src/world/sunShadow.ts';
import { treeSpots } from '../src/world/treeView.ts';
import { propSpots } from '../src/world/propView.ts';

describe('해 그림자', () => {
  it('밤·해 뜨기 전·해 진 뒤·집 안은 없음', () => {
    for (const h of [0, 3, 5.9, 20, 22]) expect(sunCast(h, 'sunny').alpha).toBe(0);
    expect(sunCast(12, 'sunny', true).alpha).toBe(0);
  });

  it('아침은 왼쪽, 저녁은 오른쪽, 한낮이 가장 짧고 진함', () => {
    const morning = sunCast(8, 'sunny');
    const noon = sunCast(13, 'sunny');
    const evening = sunCast(18, 'sunny');
    expect(morning.dirX).toBeLessThan(-0.5);
    expect(evening.dirX).toBeGreaterThan(0.5);
    expect(Math.abs(noon.dirX)).toBeLessThan(0.05);
    expect(noon.stretch).toBeLessThan(morning.stretch);
    expect(noon.stretch).toBeLessThan(evening.stretch);
    expect(noon.alpha).toBe(SUN_SHADOW_ALPHA);
  });

  it('비·눈 오는 날은 아주 옅고, 바람 부는 날은 조금 옅음', () => {
    const sunny = sunCast(12, 'sunny').alpha;
    expect(sunCast(12, 'wind').alpha).toBeLessThan(sunny);
    expect(sunCast(12, 'rain').alpha).toBeLessThan(sunny * 0.3);
    expect(sunCast(12, 'snow').alpha).toBeLessThan(sunny * 0.3);
  });

  it('마을의 큰 나무·큰 소품마다 그림자 하나', () => {
    const map = MAP_DATA.town;
    const casters = shadowCasters(treeSpots(map), propSpots(map), 16);
    expect(casters.length).toBe(treeSpots(map).length + propSpots(map).length);
    for (const c of casters) {
      expect(c.w).toBeGreaterThan(0);
      expect(c.h).toBeGreaterThan(0);
    }
  });
});
