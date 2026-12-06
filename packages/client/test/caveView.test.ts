// 동굴 빽빽한 도트 (art/caveArt.ts, world/caveView.ts)
import { describe, expect, it } from 'vitest';
import { MAP_DATA, TILE, collisionGrid, mapLayer, tileBlocked } from '@mmo/shared';
import {
  CAVE_TILE,
  CRYSTAL_H,
  CRYSTAL_W,
  drawCaveFloor,
  drawCaveRocks,
  drawCrystal,
  drawDrip,
  drawMushroom,
  type Buf,
} from '../src/art/caveArt.ts';
import {
  MAX_CRYSTALS,
  MAX_DRIPS,
  MAX_MUSHROOMS,
  caveGrid,
  caveSpots,
} from '../src/world/caveView.ts';

const map = MAP_DATA.cave;
const grid = caveGrid(map);
const cg = collisionGrid(map);
const walkable = (tx: number, ty: number) => !tileBlocked(cg, tx, ty);
const T = CAVE_TILE;
const px = (b: Buf, x: number, y: number) =>
  Array.from(b.data.subarray((y * b.w + x) * 4, (y * b.w + x) * 4 + 4));
const lum = (p: number[]) => p[0]! + p[1]! + p[2]!;

describe('동굴 칸 정보', () => {
  it('바닥 종류와 바위 (지도 밖은 바위)', () => {
    const ground = mapLayer(map, 'ground').data ?? [];
    const decor = mapLayer(map, 'decor').data ?? [];
    for (let ty = 0; ty < map.height; ty++)
      for (let tx = 0; tx < map.width; tx++) {
        const g = ground[ty * map.width + tx];
        const want =
          g === TILE.WATER
            ? 'water'
            : g === TILE.SAND
              ? 'gravel'
              : g === TILE.PATH
                ? 'path'
                : 'floor';
        expect(grid.ground(tx, ty)).toBe(want);
        expect(grid.rock(tx, ty)).toBe(decor[ty * map.width + tx] === TILE.ROCK);
      }
    expect(grid.rock(-1, 0)).toBe(true);
    expect(grid.rock(0, map.height)).toBe(true);
    expect(grid.ground(-1, 0)).toBe('none');
  });
});

describe('동굴 장식 자리', () => {
  const spots = caveSpots(grid, walkable);

  it('수정은 아래가 걸을 수 있는 바닥인 바위 아래 면에 붙음', () => {
    expect(spots.crystals.length).toBeGreaterThan(3);
    expect(spots.crystals.length).toBeLessThanOrEqual(MAX_CRYSTALS);
    for (const c of spots.crystals) {
      const tx = Math.floor(c.x / T);
      const ty = Math.floor(c.y / T);
      expect(grid.rock(tx, ty), `${tx},${ty}`).toBe(true);
      expect(grid.rock(tx, ty + 1)).toBe(false);
      expect(walkable(tx, ty + 1)).toBe(true);
      // 혼자 있는 둥근 바위에는 붙지 않음
      expect(grid.rock(tx - 1, ty) || grid.rock(tx + 1, ty) || grid.rock(tx, ty - 1)).toBe(true);
      // 그림이 칸 안에 들어감
      expect(c.y + CRYSTAL_H).toBe((ty + 1) * T);
      expect(Math.floor((c.x + CRYSTAL_W - 1) / T)).toBe(tx);
    }
  });

  it('버섯은 걸을 수 있는 바닥, 바위 옆', () => {
    expect(spots.mushrooms.length).toBeGreaterThan(0);
    expect(spots.mushrooms.length).toBeLessThanOrEqual(MAX_MUSHROOMS);
    for (const m of spots.mushrooms) {
      const tx = Math.floor(m.x / T);
      const ty = Math.floor(m.y / T);
      expect(walkable(tx, ty)).toBe(true);
      expect(grid.ground(tx, ty)).toBe('floor');
      expect(grid.rock(tx - 1, ty) || grid.rock(tx + 1, ty) || grid.rock(tx, ty - 1)).toBe(true);
      expect(Math.floor((m.x + 4) / T)).toBe(tx);
    }
  });

  it('물방울은 두꺼운 벽 아래, 개수 제한, 늘 같은 자리', () => {
    expect(spots.drips.length).toBeLessThanOrEqual(MAX_DRIPS);
    for (const d of spots.drips) {
      const tx = Math.floor(d.x / T);
      const ty = d.y / T - 1;
      expect(grid.rock(tx, ty) && grid.rock(tx, ty - 1) && !grid.rock(tx, ty + 1)).toBe(true);
    }
    expect(caveSpots(grid, walkable)).toEqual(spots);
  });
});

describe('동굴 바닥·바위 그림', () => {
  const floor = drawCaveFloor(grid);
  const rocks = drawCaveRocks(grid);

  it('바닥은 지도 전체를 빈틈없이, 같은 지도면 늘 같은 그림', () => {
    expect([floor.w, floor.h]).toEqual([map.width * T, map.height * T]);
    for (let k = 3; k < floor.data.length; k += 4)
      if (floor.data[k] !== 255) throw new Error(`투명 ${k}`);
    expect(drawCaveFloor(grid).data).toEqual(floor.data);
  });

  it('물 칸은 칸 경계까지 물 색 (막힌 칸에 땅 색이 넘어오지 않음)', () => {
    for (let ty = 0; ty < map.height; ty++)
      for (let tx = 0; tx < map.width; tx++) {
        if (grid.ground(tx, ty) !== 'water') continue;
        for (let y = 0; y < T; y++)
          for (let x = 0; x < T; x++) {
            const c = px(floor, tx * T + x, ty * T + y);
            if (c[2]! <= c[0]!) throw new Error(`땅 색 ${tx},${ty} +${x},${y}`);
          }
      }
  });

  it('물웅덩이 가운데는 푸르고 물가보다 깊은 색', () => {
    // 물 칸 찾기: 물가에서 가장 먼 칸
    let best: [number, number] = [0, 0];
    let bestD = -1;
    for (let ty = 0; ty < map.height; ty++)
      for (let tx = 0; tx < map.width; tx++) {
        if (grid.ground(tx, ty) !== 'water') continue;
        let d = 99;
        for (let y = 0; y < map.height; y++)
          for (let x = 0; x < map.width; x++)
            if (grid.ground(x, y) !== 'water') d = Math.min(d, Math.abs(x - tx) + Math.abs(y - ty));
        if (d > bestD) {
          bestD = d;
          best = [tx, ty];
        }
      }
    const c = px(floor, best[0] * T + 8, best[1] * T + 8);
    expect(c[2]!).toBeGreaterThan(c[0]!);
  });

  it('위가 바위인 바닥 맨 윗줄은 그늘', () => {
    let darker = 0;
    let n = 0;
    for (let tx = 1; tx < map.width - 1; tx++) {
      if (!grid.rock(tx, 1) || grid.rock(tx, 2) || grid.ground(tx, 2) !== 'floor') continue;
      for (let x = 0; x < T; x++) {
        n++;
        if (lum(px(floor, tx * T + x, 2 * T)) < lum(px(floor, tx * T + x, 2 * T + 6))) darker++;
      }
    }
    expect(n).toBeGreaterThan(0);
    expect(darker / n).toBeGreaterThan(0.7);
  });

  it('바위 그림: 바위 칸은 칠하고, 혼자 있는 바위는 둥글게(모서리 투명), 바닥 칸은 종유석 말고 비움', () => {
    // 두꺼운 벽 칸 가운데는 불투명
    expect(px(rocks, 5, 5)[3]).toBe(255);
    let lone = 0;
    for (let ty = 1; ty < map.height - 1; ty++)
      for (let tx = 1; tx < map.width - 1; tx++) {
        if (!grid.rock(tx, ty)) continue;
        const alone =
          !grid.rock(tx - 1, ty) &&
          !grid.rock(tx + 1, ty) &&
          !grid.rock(tx, ty - 1) &&
          !grid.rock(tx, ty + 1);
        if (!alone) continue;
        lone++;
        expect(px(rocks, tx * T, ty * T)[3]).toBe(0);
        expect(px(rocks, tx * T + 8, ty * T + 8)[3]).toBe(255);
      }
    expect(lone).toBeGreaterThan(0);
    // 바위에서 먼 바닥 칸(위·옆에 바위 없음)은 비어 있음
    for (let ty = 3; ty < map.height - 1; ty++)
      for (let tx = 1; tx < map.width - 1; tx++) {
        if (
          grid.rock(tx, ty) ||
          grid.rock(tx, ty - 1) ||
          grid.rock(tx - 1, ty) ||
          grid.rock(tx + 1, ty)
        )
          continue;
        expect(px(rocks, tx * T + 8, ty * T + 8)[3], `${tx},${ty}`).toBe(0);
      }
  });

  it('수정·버섯·물방울 그림 크기, 반짝일 때 그림이 다름', () => {
    for (let h = 0; h < 3; h++) {
      const a = drawCrystal(h, false);
      const b = drawCrystal(h, true);
      expect([a.w, a.h]).toEqual([CRYSTAL_W, CRYSTAL_H]);
      expect(a.data).not.toEqual(b.data);
    }
    expect(drawCrystal(0, false).data).not.toEqual(drawCrystal(1, false).data);
    const m = drawMushroom();
    expect([m.w, m.h]).toEqual([5, 5]);
    expect(new Set([0, 1, 2].map((f) => drawDrip(f).data.join())).size).toBe(3);
  });
});
