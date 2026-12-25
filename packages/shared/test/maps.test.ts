// 맵 파일 검사: 레이어 규칙, 크기, 포털 왕복, 길이 막혀 있지 않은지
import { describe, expect, it } from 'vitest';
import { MAP_IDS, MAP_LAYERS, TILE_SIZE, type MapId } from '../src/constants.ts';
import { MAP_DATA, type TiledMap } from '../src/world/maps.ts';
import { readPortals, readSpawn, type Portal } from '../src/world/tiled.ts';

const maps = MAP_DATA;

/** docs/SPEC.md 3.1 */
const SIZE: Record<MapId, [number, number]> = {
  town: [60, 40],
  farm: [40, 30],
  forest: [50, 40],
  deep_forest: [40, 30],
  beach: [60, 25],
  hill: [40, 40],
  marsh: [50, 36],
  cave: [40, 30],
  cave2: [38, 28],
  cave3: [34, 26],
  shops: [34, 13],
  house: [34, 34], // 가장 넓은 단계 (houseLevel.ts가 단계마다 잘라 씀 — 처음 집 18칸·넓은 거실 26칸)
  golden: [28, 20],
};

const layer = (m: TiledMap, name: string) => {
  const l = m.layers.find((x) => x.name === name);
  if (!l) throw new Error(`no layer ${name}`);
  return l;
};
const objects = (m: TiledMap) => layer(m, 'objects').objects ?? [];
const blocked = (m: TiledMap, x: number, y: number) =>
  x < 0 ||
  y < 0 ||
  x >= m.width ||
  y >= m.height ||
  (layer(m, 'collision').data?.[y * m.width + x] ?? 0) !== 0;

const portalTiles = (p: Portal) => {
  const tiles: [number, number][] = [];
  for (let y = p.y / TILE_SIZE; y < (p.y + p.height) / TILE_SIZE; y++)
    for (let x = p.x / TILE_SIZE; x < (p.x + p.width) / TILE_SIZE; x++) tiles.push([x, y]);
  return tiles;
};

/** (sx, sy)에서 걸어서 갈 수 있는 타일 집합 */
function reachable(m: TiledMap, sx: number, sy: number) {
  const seen = new Set<number>([sy * m.width + sx]);
  const queue: [number, number][] = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as const) {
      const key = ny * m.width + nx;
      if (blocked(m, nx, ny) || seen.has(key)) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  return (x: number, y: number) => seen.has(y * m.width + x);
}

describe.each(MAP_IDS)('맵 %s', (id) => {
  const m = maps[id];

  it('레이어는 ground / decor / collision / objects 4개, 이 순서', () => {
    expect(m.layers.map((l) => l.name)).toEqual([...MAP_LAYERS]);
    expect(m.layers.map((l) => l.type)).toEqual([
      'tilelayer',
      'tilelayer',
      'tilelayer',
      'objectgroup',
    ]);
  });

  it('명세서 크기와 같다', () => {
    expect([m.width, m.height]).toEqual(SIZE[id]);
  });

  it('가장자리는 막혀 있거나 포털이다', () => {
    const portal = new Set(
      readPortals(objects(m))
        .flatMap(portalTiles)
        .map(([x, y]) => `${x},${y}`),
    );
    for (let x = 0; x < m.width; x++)
      for (let y = 0; y < m.height; y++) {
        if (x > 0 && y > 0 && x < m.width - 1 && y < m.height - 1) continue;
        if (!blocked(m, x, y) && !portal.has(`${x},${y}`))
          throw new Error(`열린 가장자리 (${x}, ${y})`);
      }
  });

  it('spawn 위치에서 모든 포털까지 걸어갈 수 있다', () => {
    const { tileX, tileY } = readSpawn(objects(m));
    expect(blocked(m, tileX, tileY)).toBe(false);
    const canReach = reachable(m, tileX, tileY);
    for (const p of readPortals(objects(m))) {
      expect(
        portalTiles(p).some(([x, y]) => canReach(x, y)),
        p.name,
      ).toBe(true);
    }
  });

  it('포털 도착 지점은 열린 칸이고, 돌아오는 포털 바로 앞이다', () => {
    for (const p of readPortals(objects(m))) {
      const dest = maps[p.targetMap];
      expect(blocked(dest, p.targetX, p.targetY), `${p.name} 도착 칸이 막힘`).toBe(false);

      const back = readPortals(objects(dest)).filter((q) => q.targetMap === id);
      expect(back.length, `${p.targetMap}에서 ${id}로 돌아오는 포털이 없음`).toBeGreaterThan(0);
      // 도착 칸은 돌아가는 포털 안이 아니어야 함 (안 그러면 바로 되돌아감)
      for (const q of back) {
        expect(portalTiles(q).some(([x, y]) => x === p.targetX && y === p.targetY)).toBe(false);
      }
      // 도착 칸에서 돌아가는 포털까지 3칸 이내, 걸어서 닿음
      const canReach = reachable(dest, p.targetX, p.targetY);
      const near = back.some((q) =>
        portalTiles(q).some(
          ([x, y]) => canReach(x, y) && Math.abs(x - p.targetX) + Math.abs(y - p.targetY) <= 3,
        ),
      );
      expect(near, `${p.name}: 도착 지점이 돌아가는 문 앞이 아님`).toBe(true);
    }
  });
});

it('town ↔ farm 왕복하면 처음 문 앞으로 돌아온다', () => {
  const toFarm = readPortals(objects(maps.town)).find((p) => p.targetMap === 'farm')!;
  const toTown = readPortals(objects(maps.farm)).find((p) => p.targetMap === 'town')!;
  const doorTiles = portalTiles(toFarm);
  const dist = Math.min(
    ...doorTiles.map(([x, y]) => Math.abs(x - toTown.targetX) + Math.abs(y - toTown.targetY)),
  );
  expect(dist).toBeLessThanOrEqual(3);
});

it('마을 상점 문·출하함 지점이 있고, 문은 걸을 수 있는 칸', async () => {
  const { mapInfo, tileBlocked } = await import('../src/world/collision.ts');
  const town = mapInfo('town');
  const farm = mapInfo('farm');
  expect(town.points.npc_shop).toBeUndefined();
  expect(town.points.shop_door).toEqual({ tileX: 17, tileY: 10 });
  expect(farm.points.shipping_bin).toEqual({ tileX: 14, tileY: 7 });
  expect(tileBlocked(town.grid, 17, 10)).toBe(false);
});
