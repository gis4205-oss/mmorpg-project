// 해 그림자 (world/sunShadow.ts): 아침은 왼쪽으로 길게, 한낮은 짧게, 저녁은 오른쪽으로, 밤·집 안·궂은 날은 없거나 옅게
import { describe, expect, it } from 'vitest';
import { MAP_DATA } from '@mmo/shared';
import {
  SHADOW_SHAPES,
  SUN_SHADOW_ALPHA,
  shadowCasters,
  shadowDensity,
  sunCast,
} from '../src/world/sunShadow.ts';
import { treeSpots } from '../src/world/treeView.ts';
import { PROP, propSpots } from '../src/world/propView.ts';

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

  it('모양: 나무는 줄기 띠 위아래가 비고 끝쪽은 넓은 잎 그림자, 기둥은 가늘고 끝에 머리', () => {
    // 나무: 줄기 쯤(u 0.35)은 가운데만, 잎 그림자 쯤(u 0.7)은 위아래로 넓음
    expect(shadowDensity('tree', 0.35, 0.5)).toBeGreaterThan(0);
    expect(shadowDensity('tree', 0.35, 0.15)).toBe(0);
    expect(shadowDensity('tree', 0.7, 0.2)).toBeGreaterThan(0);
    // 기둥: 가운데 줄만, 끝에 머리
    expect(shadowDensity('pole', 0.5, 0.5)).toBeGreaterThan(0);
    expect(shadowDensity('pole', 0.5, 0.3)).toBe(0);
    expect(shadowDensity('pole', 0.86, 0.3)).toBeGreaterThan(0);
    // 게시판: 두 기둥 사이는 빔, 판은 넓음
    expect(shadowDensity('board', 0.2, 0.5)).toBe(0);
    expect(shadowDensity('board', 0.2, 0.25)).toBeGreaterThan(0);
    expect(shadowDensity('board', 0.7, 0.15)).toBeGreaterThan(0);
    // 타원: 가운데 진하고 모서리 빔
    expect(shadowDensity('blob', 0.5, 0.5)).toBe(1);
    expect(shadowDensity('blob', 0.02, 0.02)).toBe(0);
    for (const s of SHADOW_SHAPES)
      for (let u = 0.01; u < 1; u += 0.05)
        for (let v = 0.01; v < 1; v += 0.05) {
          const k = shadowDensity(s, u, v);
          expect(k).toBeGreaterThanOrEqual(0);
          expect(k).toBeLessThanOrEqual(1);
        }
  });

  it('나무·가로등·게시판은 제 모양, 나머지는 타원', () => {
    const one = (frame: number) =>
      shadowCasters([], [{ x: 2, y: 3, w: 1, frame } as never], 16)[0]?.shape;
    expect(shadowCasters([{ x: 1, y: 1 } as never], [], 16)[0]!.shape).toBe('tree');
    expect(one(PROP.lamp)).toBe('pole');
    expect(one(PROP.board)).toBe('board');
    expect(one(PROP.well)).toBeUndefined();
  });
});
