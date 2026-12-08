// 비 웅덩이 (src/world/puddles.ts)
import { describe, expect, it } from 'vitest';
import { MAP_DATA, RAIN_WALK_ROUTE, TILE, mapLayer } from '@mmo/shared';
import {
  MAX_PUDDLES,
  PUDDLE_H,
  PUDDLE_W,
  drawPuddle,
  drawRipple,
  mustPuddles,
  puddleTiles,
} from '../src/world/puddles.ts';

describe('비 웅덩이', () => {
  it('마을: 우산 산책 웅덩이 칸을 모두 넣고, 길·광장의 장식 없는 칸에만, 많아도 MAX', () => {
    const map = MAP_DATA.town;
    const ground = mapLayer(map, 'ground').data ?? [];
    const decor = mapLayer(map, 'decor').data ?? [];
    const tiles = puddleTiles(map, mustPuddles('town'));
    const keys = tiles.map((p) => `${p.x},${p.y}`);
    for (const s of RAIN_WALK_ROUTE) expect(keys).toContain(`${s.puddle.x},${s.puddle.y}`);
    expect(tiles.length).toBeGreaterThan(RAIN_WALK_ROUTE.length);
    expect(tiles.length).toBeLessThanOrEqual(MAX_PUDDLES);
    expect(new Set(keys).size).toBe(keys.length);
    for (const p of tiles) {
      const g = ground[p.y * map.width + p.x];
      expect(g === TILE.PATH || g === TILE.PLAZA).toBe(true);
      expect(decor[p.y * map.width + p.x] ?? 0).toBe(0);
    }
    // 늘 같은 자리
    expect(puddleTiles(map, mustPuddles('town'))).toEqual(tiles);
  });

  it('다른 바깥 맵도 길이 있으면 웅덩이, 마을 밖은 꼭 넣을 칸 없음', () => {
    expect(mustPuddles('forest')).toEqual([]);
    const withPath = Object.entries(MAP_DATA).filter(([, m]) =>
      (mapLayer(m, 'ground').data ?? []).includes(TILE.PATH),
    );
    expect(withPath.length).toBeGreaterThan(1);
  });

  it('그림 크기·빗방울 세 단계', () => {
    const p = drawPuddle();
    expect([p.w, p.h]).toEqual([PUDDLE_W, PUDDLE_H]);
    // 네 귀퉁이는 비어 있음 (타원)
    expect(p.data[3]).toBe(0);
    expect(p.data[(PUDDLE_W - 1) * 4 + 3]).toBe(0);
    expect([0, 1, 2].map((f) => drawRipple(f as 0 | 1 | 2).w)).toEqual([3, 5, 7]);
  });
});
