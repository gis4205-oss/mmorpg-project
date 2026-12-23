// 집 고치기 타일 번호가 그림 스크립트(tiles.mjs)와 맞는지
import { describe, expect, it } from 'vitest';
import { HOUSE_STYLES, HOUSE_BASE_TILES } from '@mmo/shared';
import { T, TILESET } from '../scripts/lib/tiles.mjs';

const NAMES: Record<string, string[]> = {
  wall_cream: ['IN_WALL', 'IN_WINDOW'],
  wall_mint: ['WALL_MINT', 'WINDOW_MINT'],
  wall_sky: ['WALL_SKY', 'WINDOW_SKY'],
  wall_rose: ['WALL_ROSE', 'WINDOW_ROSE'],
  wall_panel: ['WALL_PANEL', 'WINDOW_PANEL'],
  floor_wood: ['FLOOR'],
  floor_check: ['FLOOR_CHECK'],
  floor_dark: ['FLOOR_DARK'],
  floor_stone: ['FLOOR_STONE'],
  floor_carpet: ['FLOOR_CARPET'],
  // 가구 도감 한정: 타일은 비슷한 것을 빌려 씀 (집 안 화면은 houseArt 그림으로 덮음)
  wall_acorn: ['WALL_PANEL', 'WINDOW_PANEL'],
  wall_starry: ['WALL_SKY', 'WINDOW_SKY'],
  wall_swatch: ['IN_WALL', 'IN_WINDOW'],
  wall_letters: ['IN_WALL', 'IN_WINDOW'],
  wall_lantern: ['WALL_PANEL', 'WINDOW_PANEL'],
  wall_lantern_tree: ['WALL_SKY', 'WINDOW_SKY'],
  wall_leaf_lantern: ['WALL_SKY', 'WINDOW_SKY'],
  wall_museum: ['WALL_PANEL', 'WINDOW_PANEL'],
  floor_petal: ['FLOOR_DARK'],
  floor_seasons: ['FLOOR'],
};

describe('집 고치기 타일', () => {
  it('벽지·바닥 타일 번호 = tiles.mjs, 타일셋 안', () => {
    for (const s of HOUSE_STYLES.filter((d) => d.part === 'wall' || d.part === 'floor')) {
      const names = NAMES[s.id];
      expect(names, s.id).toBeDefined();
      expect(s.tiles, s.id).toEqual(names!.map((n) => (T as Record<string, number>)[n]));
      for (const gid of s.tiles) expect(gid).toBeLessThanOrEqual(TILESET.columns * TILESET.rows);
    }
    expect([...HOUSE_BASE_TILES].sort()).toEqual([T.FLOOR, T.IN_WALL, T.IN_WINDOW].sort());
  });
});
