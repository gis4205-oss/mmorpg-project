// 물가 빽빽한 도트 (art/shoreArt.ts, world/shoreLife.ts)
import { describe, expect, it } from 'vitest';
import { MAP_DATA, TILE, iceMask, mapLayer } from '@mmo/shared';
import {
  FOAM_H,
  FOAM_LAND,
  FOAM_W,
  RIPPLE_X0,
  RIPPLE_X1,
  POND_FOAM_FRAMES,
  SEA_FOAM_FRAMES,
  drawCrab,
  drawDragonfly,
  drawLily,
  drawPondRipple,
  drawReed,
  drawSeaFoam,
} from '../src/art/shoreArt.ts';
import {
  MAX_CRABS,
  FLY_RX,
  FLY_RY,
  MAX_FOAM,
  MAX_LILIES,
  MAX_REEDS,
  crabsOut,
  dragonfliesOut,
  shorePhase,
  shoreSpots,
} from '../src/world/shoreLife.ts';

const T = 16;
const groundOf = (id: keyof typeof MAP_DATA) => {
  const map = MAP_DATA[id];
  const ground = mapLayer(map, 'ground').data ?? [];
  return (x: number, y: number) =>
    x < 0 || y < 0 || x >= map.width || y >= map.height ? 0 : ground[y * map.width + x]!;
};
const alphaAt = (b: { w: number; data: Uint8ClampedArray }, x: number, y: number) =>
  b.data[(y * b.w + x) * 4 + 3]!;

describe('물가 거품 위상', () => {
  it('곧은 물가의 이웃 칸은 거의 같은 위상 (한 파도), 물가와 수직으로는 크게 다름', () => {
    const gap = (a: number, b: number) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));
    for (let x = 0; x < 60; x++) {
      expect(gap(shorePhase(x, 10, 0, 1), shorePhase(x + 1, 10, 0, 1))).toBeLessThan(0.05);
      expect(gap(shorePhase(10, x, 1, 0), shorePhase(10, x + 1, 1, 0))).toBeLessThan(0.05);
      const p = shorePhase(x, 10, 0, 1);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(1);
    }
    expect(gap(shorePhase(5, 10, 0, 1), shorePhase(5, 11, 0, 1))).toBeGreaterThan(0.1);
    // 한 화면(25칸)에 보이는 곧은 물가 전체가 같은 파도 (쌓이지 않음)
    for (let a = 0; a < 100; a++)
      for (let b = a; b < a + 25; b++)
        expect(gap(shorePhase(a, 10, 0, 1), shorePhase(b, 10, 0, 1))).toBeLessThanOrEqual(0.17);
  });
});

describe('물가 장식 자리', () => {
  it('바닷가: 물거품은 물과 모래 경계마다, 바다 물거품, 게', () => {
    const s = shoreSpots(MAP_DATA.beach, T);
    const at = groundOf('beach');
    expect(s.foam.length).toBeGreaterThan(20);
    expect(s.foam.length).toBeLessThanOrEqual(MAX_FOAM);
    for (const f of s.foam) {
      // 경계 가운데: 땅 쪽(각도) 칸은 모래, 반대쪽 칸은 물
      const [dx, dy] = { 0: [0, -1], 90: [1, 0], 180: [0, 1], [-90]: [-1, 0] }[f.angle]!;
      const wx = Math.floor((f.x - dx * 1) / T);
      const wy = Math.floor((f.y - dy * 1) / T);
      expect(at(wx, wy)).toBe(TILE.WATER);
      expect(at(wx + dx, wy + dy)).toBe(TILE.SAND);
      expect(f.sea).toBe(true);
    }
    expect(s.crabs.length).toBeGreaterThan(0);
    expect(s.crabs.length).toBeLessThanOrEqual(MAX_CRABS);
    // 바다에는 연잎·부들이 없음
    expect(s.lilies).toEqual([]);
    expect(s.reeds).toEqual([]);
  });

  it('늪: 연못 잔물결·연잎·부들, 바다 장식(게) 없음', () => {
    const s = shoreSpots(MAP_DATA.marsh, T);
    const at = groundOf('marsh');
    const ice = iceMask(MAP_DATA.marsh);
    expect(s.foam.every((f) => !f.sea)).toBe(true);
    expect(s.crabs).toEqual([]);
    expect(s.lilies.length).toBeGreaterThan(0);
    expect(s.lilies.length).toBeLessThanOrEqual(MAX_LILIES);
    for (const l of s.lilies) {
      const tx = Math.floor(l.x / T);
      const ty = Math.floor(l.y / T);
      expect(at(tx, ty)).toBe(TILE.WATER);
      expect(ice[ty * MAP_DATA.marsh.width + tx]).toBe(1);
      // 그림이 칸 안
      expect(Math.floor((l.x + 7) / T)).toBe(tx);
      expect(Math.floor((l.y + 4) / T)).toBe(ty);
    }
    expect(s.reeds.length).toBeLessThanOrEqual(MAX_REEDS);
  });

  it('숲 연못가 부들은 물 칸 안, 맵마다 늘 같은 자리', () => {
    const s = shoreSpots(MAP_DATA.forest, T);
    const at = groundOf('forest');
    expect(s.reeds.length).toBeGreaterThan(0);
    for (const r of s.reeds)
      expect(at(Math.floor(r.x / T), Math.floor((r.y - 1) / T))).toBe(TILE.WATER);
    expect(shoreSpots(MAP_DATA.forest, T)).toEqual(s);
  });

  it('모든 맵의 물·모래 경계를 빠짐없이 (상한에 잘리지 않음)', () => {
    for (const id of Object.keys(MAP_DATA) as (keyof typeof MAP_DATA)[]) {
      const map = MAP_DATA[id];
      const at = groundOf(id);
      const decor = mapLayer(map, 'decor').data ?? [];
      let edges = 0;
      for (let y = 0; y < map.height; y++)
        for (let x = 0; x < map.width; x++) {
          if (at(x, y) !== TILE.WATER || (decor[y * map.width + x] ?? 0) !== 0) continue;
          for (const [dx, dy] of [
            [0, -1],
            [1, 0],
            [0, 1],
            [-1, 0],
          ] as const)
            if (at(x + dx, y + dy) === TILE.SAND) edges++;
        }
      expect(edges, id).toBeLessThan(MAX_FOAM);
      expect(shoreSpots(map, T).foam.length, id).toBe(edges);
    }
  });

  it('잠자리 8자 길은 연못 물 위 (좁은 연못이면 폭을 줄임)', () => {
    for (const id of Object.keys(MAP_DATA) as (keyof typeof MAP_DATA)[]) {
      const at = groundOf(id);
      for (const p of shoreSpots(MAP_DATA[id], T).ponds) {
        expect(p.rx).toBeLessThanOrEqual(FLY_RX);
        expect(p.ry).toBeLessThanOrEqual(FLY_RY);
        for (const [ox, oy] of [
          [-p.rx, 0],
          [p.rx, 0],
          [0, -p.ry],
          [0, p.ry],
        ] as const)
          expect(at(Math.floor((p.x + ox) / T), Math.floor((p.y + oy) / T)), id).toBe(TILE.WATER);
      }
    }
  });

  it('물 없는 맵은 아무것도 없음', () => {
    const s = shoreSpots(MAP_DATA.hill, T);
    expect(s.foam.length + s.lilies.length + s.reeds.length).toBe(0);
  });
});

describe('물가 그림', () => {
  it('바다 물거품: 칸마다 다르고, 밀려올 때 모래 줄까지 올라옴', () => {
    const frames = Array.from({ length: SEA_FOAM_FRAMES }, (_, i) => drawSeaFoam(i));
    expect(new Set(frames.map((f) => f.data.join())).size).toBe(SEA_FOAM_FRAMES);
    for (const f of frames) expect([f.w, f.h]).toEqual([FOAM_W, FOAM_H]);
    // 가장 멀리 밀려온 칸은 땅 줄(FOAM_LAND 위)에 거품이 있음
    const reach = frames.map((f) => {
      for (let y = 0; y < FOAM_H; y++)
        for (let x = 0; x < FOAM_W; x++) if (alphaAt(f, x, y) > 200) return y;
      return FOAM_H;
    });
    expect(Math.min(...reach)).toBeLessThan(FOAM_LAND);
    expect(Math.max(...reach)).toBeGreaterThanOrEqual(FOAM_LAND);
  });

  it('연못 잔물결 양 끝은 비움 (둥근 물가 모서리)', () => {
    for (let i = 0; i < POND_FOAM_FRAMES; i++) {
      const f = drawPondRipple(i);
      for (let y = 0; y < FOAM_H; y++)
        for (let x = 0; x < FOAM_W; x++)
          if (x < RIPPLE_X0 || x >= RIPPLE_X1) expect(alphaAt(f, x, y)).toBe(0);
    }
  });

  it('연못 잔물결은 물 줄에만', () => {
    for (let i = 0; i < POND_FOAM_FRAMES; i++) {
      const f = drawPondRipple(i);
      for (let y = 0; y < FOAM_LAND; y++)
        for (let x = 0; x < FOAM_W; x++) expect(alphaAt(f, x, y)).toBe(0);
    }
  });

  it('작은 그림들: 크기·칸이 다름', () => {
    expect(drawCrab(0).data).not.toEqual(drawCrab(1).data);
    expect(drawLily(false).data).not.toEqual(drawLily(true).data);
    expect(new Set([0, 1, 2].map((f) => drawReed(f, false).data.join())).size).toBe(3);
    expect(drawReed(1, false).data).not.toEqual(drawReed(1, true).data);
    expect(drawDragonfly(0).data).not.toEqual(drawDragonfly(1).data);
  });
});

describe('나오는 때', () => {
  it('게는 낮 맑은 날, 잠자리는 봄·여름 낮', () => {
    expect(crabsOut(12, 'sunny')).toBe(true);
    expect(crabsOut(20, 'sunny')).toBe(false);
    expect(crabsOut(12, 'rain')).toBe(false);
    expect(dragonfliesOut('summer', 12, 'sunny')).toBe(true);
    expect(dragonfliesOut('autumn', 12, 'sunny')).toBe(false);
    expect(dragonfliesOut('spring', 8, 'sunny')).toBe(false);
    expect(dragonfliesOut('spring', 12, 'wind')).toBe(false);
  });
});
