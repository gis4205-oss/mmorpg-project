import { describe, expect, it } from 'vitest';
import {
  CLASSIC_ISLAND,
  GIVE_MIN_XP,
  TILE,
  cropById,
  fieldGate,
  isRipe,
  islandChoices,
  islandLayout,
  reachableFrom,
  seasonOfDay,
  starterField,
} from '../src/index.ts';

describe('새 섬의 첫 밭 (다 자란 작물 몇 칸)', () => {
  it('제철 작물이 다 자란 채로, 겹치지 않게', () => {
    for (const today of [0, 28, 56, 84]) {
      const tiles = starterField('k3m9p2qa', today);
      expect(tiles.length).toBeGreaterThanOrEqual(4);
      expect(tiles.length).toBeLessThanOrEqual(6);
      expect(new Set(tiles.map((t) => t.x + ',' + t.y)).size).toBe(tiles.length);
      // XP 2배 이벤트에서도 첫 밭만으로는 거래·우편이 열리지 않음
      expect(tiles.reduce((n, t) => n + cropById(t.crop)!.xp * 2, 0)).toBeLessThan(GIVE_MIN_XP);
      for (const t of tiles) {
        expect(isRipe(t)).toBe(true);
        expect(t.day).toBe(today);
        expect(cropById(t.crop)!.season).toBe(seasonOfDay(today));
        expect(cropById(t.crop)!.rare).toBeFalsy();
      }
    }
  });

  it('어느 섬이든 밭 흙 위, 입구에서 걸어서 닿고 입구 앞은 비어 있음', () => {
    for (const seed of [
      CLASSIC_ISLAND,
      ...Array.from({ length: 12 }, () => islandChoices(4)).flat(),
    ]) {
      const { map } = islandLayout(seed);
      const ground = map.layers.find((l) => l.name === 'ground')!.data!;
      const gate = fieldGate(seed);
      const reach = reachableFrom(map, gate.x, gate.y);
      // 큰 길(14줄)에서 밭으로 들어올 수 있는 진짜 입구
      expect(reach.has(14 * map.width + 30), seed).toBe(true);
      for (const t of starterField(seed, 0)) {
        const k = t.y * map.width + t.x;
        expect(ground[k], seed).toBe(TILE.SOIL);
        expect(reach.has(k), seed).toBe(true);
        expect(t.y === gate.y && (t.x === gate.x || t.x === gate.x + 1), seed).toBe(false);
        expect(Math.abs(t.x - gate.x), seed).toBeLessThanOrEqual(4);
      }
    }
  });
});
