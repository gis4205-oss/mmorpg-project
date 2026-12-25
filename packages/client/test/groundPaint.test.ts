// 땅 칠하기 (풀밭·길·광장·모래·물을 픽셀마다) — src/world/groundPaint.ts, docs/ART_STYLE.md 6장
import { describe, expect, it } from 'vitest';
import { MAP_DATA, MAP_IDS, type TiledMap } from '@mmo/shared';
// @ts-expect-error 그림 생성 스크립트(.mjs)라 타입이 없음
import { GROUND } from '../scripts/lib/palette.mjs';
import { TILE, dressMap, EDGE } from '../src/world/mapDressing.ts';
import {
  GROUND_HEX,
  KIND,
  LEAF_HEX,
  SEASON_GRASS_HEX,
  PLAZA_STONE_W,
  ROUND_PX,
  UNPAINTED_MAPS,
  WOBBLE_PX,
  layPlazaStones,
  paintGround,
  waterLevel,
} from '../src/world/groundPaint.ts';

/** 문자 그림으로 작은 맵 만들기: g 풀, f 꽃 풀, p 길, z 광장, w 물, s 모래, o 밭흙 / 장식: t 나무 밑동 */
function tinyMap(ground: string[], decor: string[] = []): TiledMap {
  const G: Record<string, number> = {
    g: TILE.GRASS,
    f: TILE.GRASS_FLOWERS,
    p: TILE.PATH,
    z: TILE.PLAZA,
    w: TILE.WATER,
    s: TILE.SAND,
    o: TILE.SOIL,
  };
  const D: Record<string, number> = { t: TILE.TREE_TRUNK };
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

const S = 16;
/** 칸 (tx, ty) 픽셀의 땅 종류 모음 (네 모서리의 corner×corner 칸은 빼고) */
function kindsIn(kinds: Uint8Array, mapW: number, tx: number, ty: number, corner = 0) {
  const out = new Set<number>();
  const inCorner = (v: number) => v < corner || v >= S - corner;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++)
      if (!(inCorner(x) && inCorner(y))) out.add(kinds[(ty * S + y) * mapW * S + tx * S + x]!);
  return out;
}

describe('땅 칠하기', () => {
  it('색이 그림 팔레트(palette.mjs GROUND)와 같음', () => {
    expect(GROUND_HEX).toEqual(GROUND);
  });

  it('칠하지 않는 칸(밭흙)은 투명, 칠하는 칸은 모두 불투명', () => {
    const p = paintGround(tinyMap(['ggoo', 'gpoo', 'wwss']), S);
    for (let y = 0; y < p.height; y++)
      for (let x = 0; x < p.width; x++) {
        const soil = x >= 2 * S && y < 2 * S;
        expect(p.rgba[(y * p.width + x) * 4 + 3], `${x},${y}`).toBe(soil ? 0 : 255);
      }
  });

  it('물·광장은 칸 경계 그대로, 물가 모서리만 ROUND_PX 둥글게 (걷는 곳·얼음 칸과 맞게)', () => {
    const map = tinyMap(['ggggg', 'gwwzg', 'gwwzg', 'ppsss']);
    const p = paintGround(map, S);
    const ground = map.layers[0]!.data!;
    for (let ty = 0; ty < map.height; ty++)
      for (let tx = 0; tx < map.width; tx++) {
        const gid = ground[ty * map.width + tx]!;
        const kinds = kindsIn(p.kinds, map.width, tx, ty, ROUND_PX);
        if (gid === TILE.WATER) expect([...kinds]).toEqual([KIND.water]);
        else if (gid === TILE.PLAZA) expect([...kinds]).toEqual([KIND.plaza]);
        else {
          expect(kinds.has(KIND.water)).toBe(false);
          expect(kinds.has(KIND.plaza)).toBe(false);
        }
      }
  });

  it('풀·길·모래 경계는 구불구불하지만 WOBBLE_PX 안에서만', () => {
    const map = tinyMap(['gggggg', 'gggggg', 'pppppp', 'pppppp', 'ssssss']);
    const p = paintGround(map, S);
    const W = p.width;
    let crossed = 0;
    for (let y = 0; y < p.height; y++)
      for (let x = 0; x < W; x++) {
        const kind = p.kinds[y * W + x]!;
        const tileRow = Math.floor(y / S);
        const own = tileRow < 2 ? KIND.grass : tileRow < 4 ? KIND.path : KIND.sand;
        if (kind === own) continue;
        crossed++;
        // 다른 종류가 들어온 픽셀은 그 종류 칸에서 WOBBLE_PX 안
        const near = [-WOBBLE_PX, WOBBLE_PX].some((d) => {
          const r = Math.floor((y + d) / S);
          const k = r < 2 ? KIND.grass : r < 4 ? KIND.path : KIND.sand;
          return k === kind;
        });
        expect(near, `${x},${y}`).toBe(true);
      }
    // 정말로 구불구불함 (곧은 선이 아님)
    expect(crossed).toBeGreaterThan(20);
  });

  it('물 칸의 튀어나온 모서리는 둥글게 땅으로 (맵 밖 쪽 모서리는 그대로)', () => {
    const p = paintGround(tinyMap(['ggg', 'gwg', 'ggg']), S);
    const at = (x: number, y: number) => p.kinds[y * p.width + x];
    // 물 칸 (1,1)의 왼쪽 위 모서리 픽셀은 땅, 가운데는 물
    expect(at(S, S)).not.toBe(KIND.water);
    expect(at(S + 8, S + 8)).toBe(KIND.water);
    // 맵 가장자리 물 칸은 맵 밖 쪽 모서리를 깎지 않음
    const edge = paintGround(tinyMap(['wg', 'gg']), S);
    expect(edge.kinds[0]).toBe(KIND.water);
  });

  it('늘 같은 그림 (맵마다 고정)', () => {
    const map = tinyMap(['gfgw', 'ppzw', 'sssw']);
    expect(paintGround(map, S).rgba).toEqual(paintGround(map, S).rgba);
  });

  it('꽃 칸에는 꽃이 피고, 나무가 선 칸에는 꽃·풀포기를 그리지 않음', () => {
    const flowerPx = (map: TiledMap) => {
      const p = paintGround(map, S);
      const flowers = new Set(GROUND_HEX.flower.slice(1));
      let n = 0;
      for (let i = 0; i < p.width * p.height; i++) {
        const hex =
          '#' +
          [p.rgba[i * 4]!, p.rgba[i * 4 + 1]!, p.rgba[i * 4 + 2]!]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('');
        if (flowers.has(hex as never)) n++;
      }
      return n;
    };
    expect(flowerPx(tinyMap(['ggg', 'gfg', 'ggg']))).toBeGreaterThan(0);
    expect(flowerPx(tinyMap(['ggg', 'gfg', 'ggg'], ['...', '.t.', '...']))).toBe(0);
  });

  it('칠한 맵에서는 길·광장·모래의 풀 가장자리와 물가 조각을 빼고, 밭흙·그림자 조각은 그대로', () => {
    const map = tinyMap(['ggg', 'gpo', 'gww'], ['t..', '...', '...']);
    const plain = dressMap(map).pieces;
    const painted = dressMap(map, true).pieces;
    const isGrassEdge = (f: number) => f >= EDGE.grass && f < EDGE.grass + 4;
    const isShore = (f: number) => f >= EDGE.shore && f < EDGE.shore + 4;
    expect(plain.some((q) => q.x === 1 && q.y === 1 && isGrassEdge(q.frame))).toBe(true);
    expect(painted.some((q) => q.x === 1 && q.y === 1 && isGrassEdge(q.frame))).toBe(false);
    expect(painted.some((q) => q.x === 2 && q.y === 1 && isGrassEdge(q.frame))).toBe(true);
    expect(plain.some((q) => isShore(q.frame))).toBe(true);
    expect(painted.some((q) => isShore(q.frame))).toBe(false);
    expect(painted.some((q) => q.frame === EDGE.blobShadow)).toBe(true);
  });

  it('집 안·동굴·마을 상점만 칠하지 않음', () => {
    expect([...UNPAINTED_MAPS].sort()).toEqual(['cave', 'cave2', 'cave3', 'house', 'shops']);
  });

  it('바깥 맵은 모두 칠하고 바닥 칸이 있는 곳은 빈틈 없음, 물 픽셀에는 물 색만', () => {
    const outdoor = ['beach', 'deep_forest', 'farm', 'forest', 'golden', 'hill', 'marsh', 'town'];
    expect(MAP_IDS.filter((id) => !UNPAINTED_MAPS.includes(id)).sort()).toEqual(outdoor);
    const waterColors = new Set(GROUND_HEX.water.map((h) => parseInt(h.slice(1), 16)));
    for (const id of outdoor) {
      const map = MAP_DATA[id as keyof typeof MAP_DATA];
      const p = paintGround(map, S);
      const ground = map.layers.find((l) => l.name === 'ground')!.data!;
      let holes = 0;
      let wrongWater = 0;
      for (let y = 0; y < p.height; y++)
        for (let x = 0; x < p.width; x++) {
          const i = y * p.width + x;
          const gid = ground[Math.floor(y / S) * map.width + Math.floor(x / S)]!;
          const paintable = [1, 2, 3, 4, 5, 6, 7].includes(gid);
          if (paintable && p.rgba[i * 4 + 3] !== 255) holes++;
          const rgb = (p.rgba[i * 4]! << 16) | (p.rgba[i * 4 + 1]! << 8) | p.rgba[i * 4 + 2]!;
          if (p.kinds[i] === KIND.water && !waterColors.has(rgb)) wrongWater++;
        }
      expect(holes, id).toBe(0);
      // 풀잎·돌멩이·꽃이 물에 번지지 않음
      expect(wrongWater, id).toBe(0);
      // 밭흙이 있는 농장만 아래 타일이 보여야 함
      expect(p.covers, id).toBe(!ground.includes(TILE.SOIL));
    }
  });
});

describe('다시 칠하기 4: 물 깊이', () => {
  it('물가에서 멀어질수록 단계가 줄고(얕음 4 → 깊음 2), 사이 값은 이어짐', () => {
    expect(waterLevel(0)).toBe(4);
    expect(waterLevel(20)).toBe(2);
    let prev = Infinity;
    for (let d = 0; d <= 10; d += 0.5) {
      const v = waterLevel(d);
      expect(v).toBeLessThanOrEqual(prev);
      prev = v;
    }
    expect(waterLevel(4) % 1).not.toBe(0); // 두 단계 사이 → 점찍기로 섞임
  });

  it('넓은 물: 물가 쪽 띠는 얕은 두 색(3·4단계)이 점으로 섞이고, 가운데는 거의 깊은 색(1·2단계)', () => {
    const p = paintGround(tinyMap(['sssssss', ...Array(6).fill('swwwwws'), 'sssssss']), S);
    const W = GROUND_HEX.water as readonly string[];
    /** 물 칸 위쪽 물가에서 dy px 아래 줄의 단계별 픽셀 수 */
    const row = (dy: number) => {
      const n = new Map<number, number>();
      for (let x = 40; x < 72; x++) {
        const o = ((S + dy) * p.width + x) * 4;
        const hex = `#${[0, 1, 2].map((i) => p.rgba[o + i]!.toString(16).padStart(2, '0')).join('')}`;
        n.set(W.indexOf(hex), (n.get(W.indexOf(hex)) ?? 0) + 1);
      }
      return n;
    };
    const near = row(1);
    expect(near.get(3)).toBeGreaterThan(0);
    expect(near.get(4)).toBeGreaterThan(0);
    expect(near.get(2) ?? 0).toBe(0);
    const deep = row(14);
    expect((deep.get(1) ?? 0) + (deep.get(2) ?? 0)).toBeGreaterThanOrEqual(26); // 32점 중 (물결 줄만 밝음)
  });

  it('광장 돌: 너비를 섞어 깔아 줄눈이 16px마다 같은 자리에 오지 않음 (다시 칠하기 6)', () => {
    const W = 400;
    const joints = (row: number) => {
      const id = new Int32Array(W);
      const lx = new Uint8Array(W);
      const w = new Uint8Array(W);
      layPlazaStones(row, id, lx, w);
      // 모든 픽셀이 어떤 돌 안에 있고, 돌 안 x는 너비보다 작음
      for (let x = 0; x < W; x++) expect(lx[x]!).toBeLessThan(w[x]!);
      return { at: [...lx.keys()].filter((x) => lx[x] === 0), widths: new Set(w) };
    };
    const seen = new Set<number>();
    let repeats = 0;
    let total = 0;
    for (let row = 0; row < 20; row++) {
      const { at, widths } = joints(row);
      for (const v of widths) seen.add(v);
      // 16px 옮긴 자리에도 줄눈인 비율
      const set = new Set(at);
      repeats += at.filter((x) => set.has(x + 16)).length;
      total += at.length;
      // 같은 줄은 늘 같음
      expect(joints(row).at).toEqual(at);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual(
      [...new Set(PLAZA_STONE_W)].sort((a, b) => a - b),
    );
    expect(seen.size).toBeGreaterThanOrEqual(4);
    expect(repeats / total).toBeLessThan(0.4);
  });

  describe('계절 땅 색', () => {
    const field = tinyMap(Array.from({ length: 8 }, () => 'gggggggggg'));
    /** 칠한 그림의 색 모음 (#rrggbb) */
    const colors = (season: 'spring' | 'summer' | 'autumn' | 'winter') => {
      const p = paintGround(field, S, season);
      const out = new Map<string, number>();
      for (let i = 0; i < p.rgba.length; i += 4) {
        const hex =
          '#' + [0, 1, 2].map((j) => p.rgba[i + j]!.toString(16).padStart(2, '0')).join('');
        out.set(hex, (out.get(hex) ?? 0) + 1);
      }
      return { p, out };
    };

    it('여름은 처음 그대로, 다른 계절은 그 계절 풀색을 씀', () => {
      expect(SEASON_GRASS_HEX.summer).toEqual(GROUND_HEX.grass);
      expect(paintGround(field, S).rgba).toEqual(paintGround(field, S, 'summer').rgba);
      for (const season of ['spring', 'autumn', 'winter'] as const) {
        const { out } = colors(season);
        const main = SEASON_GRASS_HEX[season].filter((h) => (out.get(h) ?? 0) > 50);
        expect(main.length, season).toBeGreaterThanOrEqual(3);
        // 여름 풀색 가운데 단계는 거의 없음
        expect(out.get(GROUND_HEX.grass[2]) ?? 0, season).toBe(0);
      }
    });

    it('가을에는 낙엽이 흩어지고, 다른 계절에는 없음', () => {
      const leaves = (season: 'summer' | 'autumn') =>
        LEAF_HEX.reduce((n, h) => n + (colors(season).out.get(h) ?? 0), 0);
      expect(leaves('autumn')).toBeGreaterThan(20);
      expect(leaves('summer')).toBe(0);
    });

    it('계절이 달라도 땅 종류(걷는 곳·눈 경계)는 같음', () => {
      const map = tinyMap(['ggppgg', 'gwwzgg', 'ssssff']);
      const summer = paintGround(map, S, 'summer');
      for (const season of ['spring', 'autumn', 'winter'] as const)
        expect(paintGround(map, S, season).kinds).toEqual(summer.kinds);
    });
  });
});
