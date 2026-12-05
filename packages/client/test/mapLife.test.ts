// 움직이는 맵 장식 (src/world/mapLife.ts): 굴뚝·키 큰 풀·물결·분수 자리, 나비 조건, life.png 칸
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAP_DATA, TILE, mapLayer } from '@mmo/shared';
import {
  FOUNTAIN_TL,
  LIFE,
  MAX_GRASS,
  MAX_WAVES,
  butterflyCount,
  chimneySpots,
  fountainSpots,
  tallGrassSpots,
  waveSpots,
} from '../src/world/mapLife.ts';
import { LIFE_COLS, LIFE_ROWS } from '../scripts/lib/lifeArt.mjs';
import { T } from '../scripts/lib/tiles.mjs';

const png = readFileSync(join(__dirname, '../public/assets/life.png'));
const T16 = 16;

describe('움직이는 맵 장식', () => {
  it('life.png 칸 수와 쓰는 번호가 맞음', () => {
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([LIFE_COLS * 16, LIFE_ROWS * 16]);
    const used = Object.values(LIFE).flatMap((v) => (Array.isArray(v) ? v : [v]));
    expect(Math.max(...used, ...LIFE.butterflies.map((b) => b + 1))).toBeLessThan(
      LIFE_COLS * LIFE_ROWS,
    );
    expect(FOUNTAIN_TL).toBe(T.FOUNTAIN_TL);
  });

  it('굴뚝: 마을·농장 집 지붕마다 하나, 지붕 칸 위에', () => {
    for (const name of ['town', 'farm'] as const) {
      const map = MAP_DATA[name];
      const decor = mapLayer(map, 'decor').data ?? [];
      const spots = chimneySpots(map, T16);
      expect(spots.length, name).toBeGreaterThan(0);
      for (const s of spots) {
        const tx = Math.floor(s.x / T16);
        const ty = Math.floor((s.y - 1) / T16);
        expect([TILE.ROOF, TILE.ROOF_EAVE]).toContain(decor[ty * map.width + tx]);
      }
    }
    expect(chimneySpots(MAP_DATA.forest, T16)).toEqual([]);
  });

  it('굴뚝: 윗줄에 빈칸이 끼어 있어도 실제 지붕 칸 위에, 처마 한 줄뿐이면 없음', () => {
    const R = TILE.ROOF;
    const E = TILE.ROOF_EAVE;
    const tiny = (rows: number[][]) => ({
      width: rows[0]!.length,
      height: rows.length,
      tilewidth: 16,
      tileheight: 16,
      layers: [
        { name: 'ground', type: 'tilelayer', data: rows.flat().map(() => TILE.GRASS) },
        { name: 'decor', type: 'tilelayer', data: rows.flat() },
      ],
    });
    // 윗줄 [지붕, 빈칸, 지붕] + 처마 줄 → 오른쪽에서 두 번째 실제 지붕 칸 = 0번 칸
    expect(
      chimneySpots(
        tiny([
          [R, 0, R],
          [E, E, E],
        ]),
        T16,
      ),
    ).toEqual([{ x: 8, y: 12 }]);
    expect(
      chimneySpots(
        tiny([
          [0, R, R, R],
          [0, E, E, E],
        ]),
        T16,
      ),
    ).toEqual([{ x: 40, y: 12 }]);
    expect(chimneySpots(tiny([[E, E, E]]), T16)).toEqual([]);
  });

  it('키 큰 풀: 장식 없는 풀포기 칸에만, 많아도 MAX_GRASS, 늘 같은 자리', () => {
    for (const [name, map] of Object.entries(MAP_DATA)) {
      const ground = mapLayer(map, 'ground').data ?? [];
      const decor = mapLayer(map, 'decor').data ?? [];
      const spots = tallGrassSpots(map, T16);
      expect(spots.length, name).toBeLessThanOrEqual(MAX_GRASS);
      for (const s of spots) {
        const i = Math.floor(s.y / T16) * map.width + Math.floor(s.x / T16);
        expect(ground[i], name).toBe(TILE.GRASS_TUFT);
        expect(decor[i] ?? 0, name).toBe(0);
      }
      expect(tallGrassSpots(map, T16)).toEqual(spots);
    }
    expect(tallGrassSpots(MAP_DATA.deep_forest, T16).length).toBeGreaterThan(20);
  });

  it('물결: 둘레 두 칸까지 물인 칸에만, 많아도 MAX_WAVES', () => {
    const map = MAP_DATA.beach;
    const ground = mapLayer(map, 'ground').data ?? [];
    const spots = waveSpots(map, T16);
    expect(spots.length).toBeGreaterThan(5);
    expect(spots.length).toBeLessThanOrEqual(MAX_WAVES);
    for (const s of spots) {
      const tx = Math.floor(s.x / T16);
      const ty = Math.floor(s.y / T16);
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          expect(ground[(ty + dy) * map.width + tx + dx]).toBe(TILE.WATER);
    }
    expect(waveSpots(MAP_DATA.hill, T16)).toEqual([]);
  });

  it('분수: 마을 광장 분수 하나', () => {
    expect(fountainSpots(MAP_DATA.town, T16)).toHaveLength(1);
    expect(fountainSpots(MAP_DATA.farm, T16)).toHaveLength(0);
  });

  it('나비: 맑은 낮, 봄·여름 넷·가을 둘, 겨울·밤·비는 없음', () => {
    expect(butterflyCount('spring', 10, 'sunny')).toBe(4);
    expect(butterflyCount('summer', 16, 'sunny')).toBe(4);
    expect(butterflyCount('autumn', 10, 'sunny')).toBe(2);
    expect(butterflyCount('winter', 10, 'sunny')).toBe(0);
    expect(butterflyCount('spring', 20, 'sunny')).toBe(0);
    expect(butterflyCount('spring', 6, 'sunny')).toBe(0);
    expect(butterflyCount('spring', 10, 'rain')).toBe(0);
    expect(butterflyCount('spring', 10, 'wind')).toBe(0);
  });
});
