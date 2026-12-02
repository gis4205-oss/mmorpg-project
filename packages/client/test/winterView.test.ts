// 눈 오는 날 덮개 계산 (지붕·처마·나무 꼭대기, 땅의 눈, 얼음) — src/world/winterView.ts
import { describe, expect, it } from 'vitest';
import { MAP_DATA, type TiledMap } from '@mmo/shared';
import { EDGE, TILE } from '../src/world/mapDressing.ts';
import { snowCover } from '../src/world/winterView.ts';

/** g 풀, p 길, w 물, s 모래, o 밭흙 / 장식: R 지붕, E 처마, T 나무 꼭대기, W 벽 */
function tinyMap(ground: string[], decor: string[] = []): TiledMap {
  const G: Record<string, number> = {
    g: TILE.GRASS,
    p: TILE.PATH,
    w: TILE.WATER,
    s: TILE.SAND,
    o: TILE.SOIL,
  };
  const D: Record<string, number> = {
    R: TILE.ROOF,
    E: TILE.ROOF_EAVE,
    T: TILE.TREE_TOP,
    W: TILE.WALL,
  };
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

describe('눈 덮개', () => {
  it('지붕·처마·나무 꼭대기에는 눈 모자, 물은 얼음, 밭흙·장식 밑에는 눈 없음', () => {
    const c = snowCover(tinyMap(['gggg', 'gpws', 'oggg'], ['RRT.', 'EE..', '.W..']));
    expect(c.top).toEqual([
      { x: 0, y: 0, frame: EDGE.snowRoof },
      { x: 1, y: 0, frame: EDGE.snowRoof },
      { x: 2, y: 0, frame: EDGE.snowTree },
      { x: 0, y: 1, frame: EDGE.snowEave },
      { x: 1, y: 1, frame: EDGE.snowEave },
    ]);
    expect(c.ice).toEqual([{ x: 2, y: 1 }]);
    const ground = c.ground.map((p) => `${p.x},${p.y}`);
    // 장식이 없는 풀·길·모래만 (지붕·처마·벽 밑, 밭흙·물은 빠짐)
    expect(ground).toEqual(['3,0', '3,1', '2,2', '3,2']);
    const frames = new Set([EDGE.snowGroundA, EDGE.snowGroundB, EDGE.snowGroundC]);
    for (const p of c.ground) expect(frames.has(p.frame)).toBe(true);
  });

  it('실제 농장·마을: 지붕에 눈, 연못은 얼음, 같은 맵은 언제나 같은 결과', () => {
    for (const id of ['farm', 'town'] as const) {
      const c = snowCover(MAP_DATA[id]);
      expect(
        c.top.some((p) => p.frame === EDGE.snowRoof),
        id,
      ).toBe(true);
      expect(c.ice.length, id).toBeGreaterThan(0);
      expect(c.ground.length, id).toBeGreaterThan(100);
      expect(snowCover(MAP_DATA[id])).toEqual(c);
    }
  });
});
