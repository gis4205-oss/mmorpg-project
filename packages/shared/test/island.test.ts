// 섬 생성기 규칙: 같은 시드 = 같은 섬, 고정 뼈대, 걸어서 닿음, 경작지·확장 칸 수
import { describe, expect, it } from 'vitest';
import {
  ISLAND_H,
  ISLAND_W,
  TILE,
  generateIsland,
  isIslandSeed,
  islandChoices,
  randomIslandSeed,
  reachableFrom,
  type Rect,
} from '../src/index.ts';

const layer = (map: ReturnType<typeof generateIsland>['map'], name: string) =>
  map.layers.find((l) => l.name === name)!.data!;

// 고정된 난수로 시드 200개
let s = 1;
const rand = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const SEEDS = Array.from({ length: 200 }, () => randomIslandSeed(rand));

describe('섬 생성기', () => {
  it('같은 시드면 똑같은 섬, 다른 시드면 다른 섬', () => {
    const a = generateIsland('abc12345');
    const b = generateIsland('abc12345');
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(generateIsland('zzz99999').map)).not.toBe(JSON.stringify(a.map));
  });

  it('시드 모양', () => {
    expect(isIslandSeed('classic')).toBe(true);
    expect(isIslandSeed('abc12345')).toBe(true);
    expect(isIslandSeed('ABC')).toBe(false);
    expect(isIslandSeed('a b')).toBe(false);
    expect(isIslandSeed(5)).toBe(false);
    expect(new Set(islandChoices(4, rand)).size).toBe(4);
  });

  it.each(SEEDS.map((seed) => [seed]))('%s: 뼈대·걸어서 닿음·칸 수', (seed) => {
    const isl = generateIsland(seed);
    const { map } = isl;
    expect([map.width, map.height]).toEqual([ISLAND_W, ISLAND_H]);
    const ground = layer(map, 'ground');
    const decor = layer(map, 'decor');
    const at = (x: number, y: number) => y * ISLAND_W + x;
    // 고정 뼈대
    expect(decor[at(9, 7)]).toBe(TILE.DOOR_OPEN);
    expect(decor[at(14, 7)]).toBe(TILE.BIN);
    for (const y of [14, 15]) expect(ground[at(39, y)]).toBe(TILE.PATH);
    const objs = map.layers.find((l) => l.name === 'objects')!.objects!;
    expect(objs.map((o) => o.name).sort()).toEqual(
      ['shipping_bin', 'spawn', 'stove', 'to_house', 'to_town'].sort(),
    );
    // 처음 서는 자리에서 마을 문까지
    const reach = reachableFrom(map, 9, 9);
    expect(reach.has(at(39, 14))).toBe(true);
    // 경작지: 112칸 흙, 걸어서 닿음
    const [fx, fy, fw, fh] = isl.field;
    let soil = 0;
    for (let y = fy; y < fy + fh; y++)
      for (let x = fx; x < fx + fw; x++) if (ground[at(x, y)] === TILE.SOIL) soil++;
    expect(soil).toBe(112);
    expect(reach.has(at(fx + 1, fy + 1))).toBe(true);
    // 확장 구역: 칸 수, 물·모래·막힌 것 없음, 걸어서 닿음 (구역 안 한 칸이라도)
    const sizes = isl.expansions.map(([, , w, h]) => w * h).sort((a, b) => a - b);
    expect(sizes).toEqual([90, 135]);
    for (const [ex, ey, ew, eh] of isl.expansions as readonly Rect[]) {
      let any = false;
      for (let y = ey; y < ey + eh; y++)
        for (let x = ex; x < ex + ew; x++) {
          expect([TILE.WATER, TILE.SAND, TILE.SOIL, TILE.PATH]).not.toContain(ground[at(x, y)]);
          expect(decor[at(x, y)], `${seed} 확장 ${x},${y}`).toBe(0);
          any ||= reach.has(at(x, y));
        }
      expect(any, `${seed} 확장 구역에 닿음`).toBe(true);
    }
  });

  it('섬 성격이 고루 나옴', () => {
    const moods = new Set(SEEDS.map((seed) => generateIsland(seed).mood));
    expect(moods.size).toBe(5);
  });
});
