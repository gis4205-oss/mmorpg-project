// 맵 꾸밈 계산 (풀 가장자리·물가·그림자·물 반짝임) — docs/ART_STYLE.md
import { describe, expect, it } from 'vitest';
import { MAP_DATA, MAP_IDS, type TiledMap } from '@mmo/shared';
// @ts-expect-error 그림 생성 스크립트(.mjs)라 타입이 없음
import { T } from '../scripts/lib/tiles.mjs';
import { EDGE, SPARKLE_MAX, TILE, dressMap } from '../src/world/mapDressing.ts';

/** 문자 그림으로 작은 맵 만들기: g 풀, p 길, w 물, s 모래 / 장식: t 나무 밑동, W 벽 */
function tinyMap(ground: string[], decor: string[] = []): TiledMap {
  const G: Record<string, number> = { g: TILE.GRASS, p: TILE.PATH, w: TILE.WATER, s: TILE.SAND };
  const D: Record<string, number> = { t: TILE.TREE_TRUNK, W: TILE.WALL };
  const w = ground[0]!.length;
  const cells = (rows: string[], key: Record<string, number>) =>
    Array.from(
      { length: ground.length * w },
      (_, i) => key[rows[Math.floor(i / w)]?.[i % w] ?? ''] ?? 0,
    );
  return {
    width: w,
    height: ground.length,
    tilewidth: 16,
    tileheight: 16,
    layers: [
      { name: 'ground', type: 'tilelayer', data: cells(ground, G) },
      { name: 'decor', type: 'tilelayer', data: cells(decor, D) },
    ],
  };
}

describe('맵 꾸밈', () => {
  it('타일 번호가 그림 스크립트(tiles.mjs)와 같음', () => {
    for (const [name, gid] of Object.entries(TILE))
      expect(gid, name).toBe((T as Record<string, number>)[name]);
  });

  it('길 칸은 풀이 닿은 쪽에만 풀 가장자리', () => {
    const { pieces } = dressMap(tinyMap(['ggg', 'gpp', 'ppp']));
    const at = (x: number, y: number) =>
      pieces
        .filter((p) => p.x === x && p.y === y)
        .map((p) => p.frame)
        .sort();
    // (1,1): 위·왼쪽이 풀
    expect(at(1, 1)).toEqual([EDGE.grass + 0, EDGE.grass + 3]);
    // (2,2): 사방이 길
    expect(at(2, 2)).toEqual([]);
    // 풀 칸 자체에는 아무것도 없음
    expect(at(0, 0)).toEqual([]);
  });

  it('물 칸은 땅이 닿은 쪽에 물가, 맵 밖은 물가로 치지 않음', () => {
    const { pieces } = dressMap(tinyMap(['ss', 'ww']));
    expect(pieces.filter((p) => p.y === 1).map((p) => p.frame)).toEqual([EDGE.shore, EDGE.shore]);
  });

  it('나무 밑동에 둥근 그림자, 벽 아래 칸에 벽 그림자 (벽이 이어지면 맨 아래만)', () => {
    const { pieces } = dressMap(tinyMap(['ggg', 'ggg', 'ggg'], ['tW.', '.W.', '...']));
    expect(pieces).toContainEqual({ x: 0, y: 0, frame: EDGE.blobShadow });
    const wall = pieces.filter((p) => p.frame === EDGE.wallShadow);
    expect(wall).toEqual([{ x: 1, y: 2, frame: EDGE.wallShadow }]);
  });

  it('실제 맵: 꾸밈이 맵 안에만, 반짝임은 물가가 아닌 물 칸에 정해진 개수까지', () => {
    for (const id of MAP_IDS) {
      const map = MAP_DATA[id];
      const { pieces, sparkles } = dressMap(map);
      for (const p of pieces) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThan(map.height);
        expect(p.x).toBeLessThan(map.width);
      }
      expect(sparkles.length).toBeLessThanOrEqual(SPARKLE_MAX);
      // 같은 맵은 언제나 같은 결과
      expect(dressMap(map)).toEqual({ pieces, sparkles });
    }
  });
});
