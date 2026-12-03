// shared world/tileIds.ts(섬 생성기)의 타일 번호·막힘 규칙이 그림 스크립트(tiles.mjs)와 같은지
import { describe, expect, it } from 'vitest';
import { BLOCKING_DECOR_TILES, BLOCKING_GROUND_TILES, TILE, TILESET_INFO } from '@mmo/shared';
import { BLOCKING_DECOR, BLOCKING_GROUND, T, TILESET } from '../scripts/lib/tiles.mjs';

describe('공용 타일 번호', () => {
  it('번호·타일셋 크기·막힘 규칙이 tiles.mjs와 같음', () => {
    for (const [name, gid] of Object.entries(TILE))
      expect(gid, name).toBe((T as Record<string, number>)[name]);
    expect([TILESET_INFO.columns, TILESET_INFO.rows]).toEqual([TILESET.columns, TILESET.rows]);
    expect([...BLOCKING_DECOR_TILES].sort()).toEqual([...BLOCKING_DECOR].sort());
    expect([...BLOCKING_GROUND_TILES].sort()).toEqual([...BLOCKING_GROUND].sort());
  });
});
