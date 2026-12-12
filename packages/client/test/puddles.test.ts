// 비 웅덩이 (src/world/puddles.ts)
import { describe, expect, it } from 'vitest';
import { MAP_DATA, RAIN_WALK_ROUTE, TILE, mapLayer } from '@mmo/shared';
import {
  MAX_PUDDLES,
  PUDDLE_H,
  PUDDLE_W,
  drawPuddle,
  drawRipple,
  MAX_STAINS,
  STAIN_H,
  STAIN_W,
  drawStain,
  mustPuddles,
  puddleTiles,
  stainFits,
  stainTiles,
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

describe('젖은 얼룩', () => {
  it('길·광장의 장식 없는 칸, 웅덩이 칸과 겹치지 않음, 많아도 MAX', () => {
    const map = MAP_DATA.town;
    const ground = mapLayer(map, 'ground').data ?? [];
    const puddles = puddleTiles(map, mustPuddles('town'));
    const stains = stainTiles(map, puddles);
    expect(stains.length).toBeGreaterThan(0);
    expect(stains.length).toBeLessThanOrEqual(MAX_STAINS);
    const p = new Set(puddles.map((t) => `${t.x},${t.y}`));
    for (const t of stains) {
      // 얼룩은 칸보다 넓음 — 좌우 칸도 길·광장이어야 (물·풀에 번지지 않게)
      for (const dx of [-1, 0, 1])
        expect([TILE.PATH, TILE.PLAZA]).toContain(ground[t.y * map.width + t.x + dx]);
      expect(stainFits(map, t.x, t.y)).toBe(true);
      expect(p.has(`${t.x},${t.y}`)).toBe(false);
    }
    expect(stainTiles(map, puddles)).toEqual(stains);
  });

  it('얼룩 그림: 가운데는 차고 둘레는 점찍기, 모서리는 빔', () => {
    const b = drawStain();
    expect([b.w, b.h]).toEqual([STAIN_W, STAIN_H]);
    const a = (x: number, y: number) => b.data[(y * b.w + x) * 4 + 3]!;
    expect(a(STAIN_W >> 1, STAIN_H >> 1)).toBe(255);
    expect(a(0, 0)).toBe(0);
    expect(a(STAIN_W - 1, STAIN_H - 1)).toBe(0);
  });
});

describe('젖은 얼룩은 물에 번지지 않음', () => {
  it('모든 바깥 맵: 얼룩 칸의 좌우가 물이면 놓지 않음', () => {
    for (const map of Object.values(MAP_DATA)) {
      const ground = mapLayer(map, 'ground').data ?? [];
      for (const t of stainTiles(map, puddleTiles(map)))
        for (const dx of [-1, 1])
          expect([TILE.PATH, TILE.PLAZA]).toContain(ground[t.y * map.width + t.x + dx]);
    }
  });
});
