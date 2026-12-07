// 가까이 가면 커지는 소리 (world/nearSounds.ts)
import { describe, expect, it } from 'vitest';
import { MAP_DATA, TILE, mapLayer } from '@mmo/shared';
import {
  FIRE_HEAR_TILES,
  NearSounds,
  SURF_HEAR_TILES,
  nearLevel,
  seaDistance,
} from '../src/world/nearSounds.ts';

describe('가까운 소리 크기', () => {
  it('가까울수록 크고 들리는 거리 끝에서 0', () => {
    expect(nearLevel(0, 6)).toBe(1);
    expect(nearLevel(3, 6)).toBeCloseTo(0.25);
    expect(nearLevel(6, 6)).toBe(0);
    expect(nearLevel(9, 6)).toBe(0);
    expect(nearLevel(Infinity, 6)).toBe(0);
    expect(nearLevel(Number.NaN, 6)).toBe(0);
    for (let d = 0; d < 6; d += 0.5) expect(nearLevel(d + 0.5, 6)).toBeLessThan(nearLevel(d, 6));
  });

  it('바닷가: 물 바로 위 모래는 한 칸, 위쪽 풀밭은 멀어 안 들림', () => {
    const map = MAP_DATA.beach;
    const d = seaDistance(map);
    // 바닷가 맵: 17줄부터 바다
    expect(d[17 * map.width + 10]).toBe(0);
    expect(d[16 * map.width + 10]).toBe(1);
    expect(d[3 * map.width + 10]).toBe(14);
    const near = new NearSounds(map);
    expect(near.levels(10.5 * 16, 16.5 * 16, 16, null).surf).toBeGreaterThan(0.6);
    expect(near.levels(10.5 * 16, 3.5 * 16, 16, null).surf).toBe(0);
  });

  it('마을 연못은 바다가 아님 (얼 수 있는 물 — 파도 소리 없음)', () => {
    const map = MAP_DATA.town;
    const ground = mapLayer(map, 'ground').data ?? [];
    const d = seaDistance(map);
    const pond = ground.findIndex((g, i) => g === TILE.WATER && d[i] !== 0);
    expect(pond).toBeGreaterThanOrEqual(0);
    expect(d[pond]).toBeGreaterThan(SURF_HEAR_TILES);
  });

  it('모닥불: 불이 붙어 있을 때만, 거리로 크기', () => {
    const near = new NearSounds(MAP_DATA.beach);
    const fire = { x: 33.5 * 16, y: 8.5 * 16 };
    expect(near.levels(fire.x + 16, fire.y, 16, fire).fire).toBeGreaterThan(0.7);
    expect(near.levels(fire.x + 16, fire.y, 16, null).fire).toBe(0);
    expect(near.levels(fire.x + FIRE_HEAR_TILES * 16, fire.y, 16, fire).fire).toBe(0);
  });
});
