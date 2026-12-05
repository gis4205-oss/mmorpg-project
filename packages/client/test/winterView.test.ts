// 눈 오는 날 덮개 계산 (지붕·처마·나무 꼭대기, 땅의 눈 픽셀, 얼음) — src/world/winterView.ts
import { describe, expect, it } from 'vitest';
import { MAP_DATA, type TiledMap } from '@mmo/shared';
import { EDGE, TILE } from '../src/world/mapDressing.ts';
import { SNOW_PX, snowAmount, snowCover, snowGroundPixels } from '../src/world/winterView.ts';
import { KIND } from '../src/world/groundPaint.ts';

/** g 풀, p 길, z 광장, w 물, s 모래, o 밭흙 / 장식: R 지붕, E 처마, T 나무 꼭대기, W 벽 */
function tinyMap(ground: string[], decor: string[] = []): TiledMap {
  const G: Record<string, number> = {
    g: TILE.GRASS,
    p: TILE.PATH,
    w: TILE.WATER,
    s: TILE.SAND,
    z: TILE.PLAZA,
    o: TILE.SOIL,
  };
  const D: Record<string, number> = {
    R: TILE.ROOF,
    E: TILE.ROOF_EAVE,
    T: TILE.TREE_TOP,
    K: TILE.TREE_TRUNK,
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

/** 칸 (tx, ty) 안에서 눈(눈·그늘·반짝임) 픽셀 비율 */
function snowShare(px: Uint8Array, mapW: number, tx: number, ty: number) {
  let n = 0;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) if (px[(ty * 16 + y) * mapW * 16 + tx * 16 + x]) n++;
  return n / 256;
}

describe('눈 덮개', () => {
  it('지붕·처마·나무 꼭대기에는 눈 모자, 물은 얼음', () => {
    const c = snowCover(tinyMap(['gggg', 'gpws', 'oggg'], ['RRT.', 'EE..', '.W..']));
    expect(c.top).toEqual([
      { x: 0, y: 0, frame: EDGE.snowRoof },
      { x: 1, y: 0, frame: EDGE.snowRoof },
      { x: 2, y: 0, frame: EDGE.snowTree },
      { x: 0, y: 1, frame: EDGE.snowEave },
      { x: 1, y: 1, frame: EDGE.snowEave },
    ]);
    expect(c.ice).toEqual([{ x: 2, y: 1 }]);
  });

  it('큰 나무(밑동 바로 위 잎 칸)는 눈 조각을 붙이지 않음 — treeView가 눈 덮인 그림으로 바꿈', () => {
    const c = snowCover(tinyMap(['ggg', 'ggg'], ['T.T', 'K..']));
    expect(c.top).toEqual([{ x: 2, y: 0, frame: EDGE.snowTree }]);
  });

  it('땅의 눈 픽셀: 밭흙·물에는 없고, 길에는 눈송이만, 풀밭은 눈 더미', () => {
    const map = tinyMap(['gggg', 'gpws', 'oggg']);
    const px = snowGroundPixels(map, 16);
    expect(px.length).toBe(4 * 16 * 3 * 16);
    expect(snowShare(px, 4, 0, 2)).toBe(0); // 밭흙
    expect(snowShare(px, 4, 2, 1)).toBe(0); // 물
    expect(snowShare(px, 4, 1, 1)).toBeLessThan(0.1); // 길
    for (const v of px) expect(Object.values(SNOW_PX)).toContain(v);
  });

  it('길·광장은 따로따로 눈송이가 앉고, 눈 더미(그늘·반짝임)는 없음', () => {
    const map = tinyMap(['pppppppp', 'zzzzzzzz']);
    const px = snowGroundPixels(map, 16);
    for (const row of [0, 1]) {
      const vals = px.slice(row * 16 * 128, (row + 1) * 16 * 128);
      const flakes = vals.filter((v) => v !== SNOW_PX.none);
      expect(flakes.length, `줄 ${row}`).toBeGreaterThan(0);
      expect(flakes.length / vals.length, `줄 ${row}`).toBeLessThan(0.1);
      expect(
        flakes.every((v) => v === SNOW_PX.snow),
        `줄 ${row}`,
      ).toBe(true);
    }
  });

  it('눈 양은 부드럽게 이어짐 (옆 픽셀끼리 조금씩만 다름), 0~1', () => {
    for (let y = 0; y < 200; y += 3)
      for (let x = 0; x < 200; x += 3) {
        const a = snowAmount(x, y);
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThan(1);
        expect(Math.abs(snowAmount(x + 1, y) - a)).toBeLessThan(0.05);
        expect(Math.abs(snowAmount(x, y + 1) - a)).toBeLessThan(0.05);
      }
  });

  it('실제 농장·마을: 지붕에 눈, 연못은 얼음, 풀밭은 눈과 풀이 섞임, 길은 보임, 늘 같은 결과', () => {
    for (const id of ['farm', 'town'] as const) {
      const map = MAP_DATA[id];
      const c = snowCover(map);
      expect(
        c.top.some((p) => p.frame === EDGE.snowRoof),
        id,
      ).toBe(true);
      expect(c.ice.length, id).toBeGreaterThan(0);
      const px = snowGroundPixels(map, 16);
      const ground = map.layers.find((l) => l.name === 'ground')!.data!;
      let grass = 0;
      let grassSnow = 0;
      let path = 0;
      let pathSnow = 0;
      ground.forEach((g, i) => {
        const tx = i % map.width;
        const ty = Math.floor(i / map.width);
        if (g === TILE.GRASS) {
          grass++;
          grassSnow += snowShare(px, map.width, tx, ty);
        } else if (g === TILE.PATH || g === TILE.PLAZA) {
          path++;
          pathSnow += snowShare(px, map.width, tx, ty);
        }
      });
      // 화면 전체가 하얗게 덮이지 않게: 풀밭은 눈이 많지만 풀도 꽤 보임
      expect(grassSnow / grass, id).toBeGreaterThan(0.3);
      expect(grassSnow / grass, id).toBeLessThan(0.85);
      if (path) expect(pathSnow / path, id).toBeLessThan(0.1);
      expect(snowGroundPixels(map, 16)).toEqual(px);
    }
  });

  it('땅 칠하기 픽셀이 있으면 칸 대신 그것을 따름 (칠한 길에는 눈송이만, 물에는 없음)', () => {
    const map = tinyMap(['gg', 'gg']);
    const W = 32;
    const kinds = new Uint8Array(W * W);
    // 왼쪽 절반은 길, 오른쪽 절반은 물로 칠했다고 침
    for (let i = 0; i < W * W; i++) kinds[i] = i % W < 16 ? KIND.path : KIND.water;
    const px = snowGroundPixels(map, 16, kinds);
    let left = 0;
    let right = 0;
    for (let i = 0; i < W * W; i++)
      if (px[i]) {
        if (i % W < 16) left++;
        else right++;
      }
    expect(right).toBe(0);
    expect(left / (16 * W)).toBeLessThan(0.1);
    // 풀로 칠한 픽셀은 칸 규칙(풀밭)과 똑같음
    const grass = new Uint8Array(W * W).fill(KIND.grass);
    expect(snowGroundPixels(map, 16, grass)).toEqual(snowGroundPixels(map, 16));
  });
});
