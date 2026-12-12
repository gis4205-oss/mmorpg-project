// 밤 불빛: 어둠을 뚫는 그림(ambience.ts), 불 켜진 창문·밤 창밖(art/nightWindowArt.ts, houseArt.ts drawNightGlass)
import { describe, expect, it } from 'vitest';
import { houseMapFor, MAP_DATA, mapLayer, TILE } from '@mmo/shared';
import {
  HOLE_WORLD_PX,
  LIGHT_SHAPES,
  holeLevel,
  liftFor,
  lightHolePixels,
} from '../src/world/ambience.ts';
import { LAMP_POOL_DY, mapLights } from '../src/world/mapDressing.ts';
import { drawLitDoorGlass, drawLitWindow } from '../src/art/nightWindowArt.ts';
import { drawNightGlass, drawWallBand, HOUSE_TILE } from '../src/art/houseArt.ts';
import { windowSpots } from '../src/world/nightWindows.ts';

const alphaAt = (b: { w: number; data: Uint8ClampedArray }, x: number, y: number) =>
  b.data[(y * b.w + x) * 4 + 3]!;

describe('어둠을 뚫는 그림', () => {
  const d = HOLE_WORLD_PX;
  const hole = { w: d, data: lightHolePixels(d) };

  it('가운데는 다 뚫고 모서리는 그대로, 투명도는 다섯 단', () => {
    expect(alphaAt(hole, d / 2, d / 2)).toBe(255);
    expect(alphaAt(hole, 0, 0)).toBe(0);
    expect(alphaAt(hole, d / 2, 0)).toBe(0);
    const levels = new Set<number>();
    for (let k = 3; k < hole.data.length; k += 4) levels.add(hole.data[k]!);
    expect([...levels].sort((a, b) => a - b)).toEqual([0, 64, 128, 191, 255]);
  });

  it('바깥으로 갈수록 덜 뚫음 (고리마다 평균)', () => {
    const ring = (r0: number, r1: number) => {
      let sum = 0;
      let n = 0;
      const c = (d - 1) / 2;
      for (let y = 0; y < d; y++)
        for (let x = 0; x < d; x++) {
          const r = Math.hypot(x - c, y - c) / (d / 2);
          if (r < r0 || r >= r1) continue;
          sum += alphaAt(hole, x, y);
          n++;
        }
      return sum / n;
    };
    const rings = [0, 0.3, 0.5, 0.7, 0.9, 1]
      .map((r, i, a) => (i ? ring(a[i - 1]!, r) : 0))
      .slice(1);
    for (let i = 1; i < rings.length; i++) expect(rings[i]!).toBeLessThan(rings[i - 1]! + 1e-9);
  });
});

describe('빛 웅덩이 밝기', () => {
  it('시간대 색으로 어두워진 만큼 되돌림 (화면 × (1 - a) × (1 + lift) ≈ 화면)', () => {
    for (const a of [0.12, 0.3, 0.45, 0.5]) expect((1 - a) * (1 + liftFor(a))).toBeCloseTo(1, 5);
    expect(liftFor(0)).toBe(0);
    expect(liftFor(0.8)).toBe(1);
  });
});

describe('불 켜진 창문', () => {
  it('유리는 불빛, 창살·창틀은 비워 아래 그림이 보임 (gen-art T.WINDOW 자리)', () => {
    const p = drawLitWindow();
    expect(alphaAt(p, 5, 3)).toBe(255); // 유리
    expect(alphaAt(p, 3, 3)).toBe(255); // 커튼 (뒤에서 비침)
    expect(alphaAt(p, 7, 3)).toBe(0); // 세로 창살
    expect(alphaAt(p, 9, 6)).toBe(0); // 가로 창살
    expect(alphaAt(p, 4, 6)).toBe(0); // 커튼 끈 자리도 창살이 덮음
    expect(alphaAt(p, 11, 6)).toBe(0);
    expect(alphaAt(p, 1, 1)).toBe(0); // 창틀 밖
    expect(alphaAt(p, 5, 12)).toBe(0); // 꽃 상자
  });

  it('문 유리는 작은 창만', () => {
    const p = drawLitDoorGlass();
    let n = 0;
    for (let k = 3; k < p.data.length; k += 4) if (p.data[k]) n++;
    expect(n).toBe(12);
    expect(alphaAt(p, 6, 4)).toBe(255);
  });
});

describe('집 안 밤 창밖', () => {
  it('낮 유리 자리만 칠하고 창살·커튼·화분은 비움, 별이 있음', () => {
    const night = drawNightGlass();
    const day = drawWallBand('wall_cream', 1, [0], [0]);
    expect([night.w, night.h]).toEqual([HOUSE_TILE, day.h]);
    expect(alphaAt(night, 5, 8)).toBe(255); // 유리
    expect(alphaAt(night, 7, 10)).toBe(0); // 세로 창살
    expect(alphaAt(night, 1, 10)).toBe(0); // 커튼
    expect(alphaAt(night, 7, 19)).toBe(0); // 창턱 화분
    // 칠한 칸은 모두 낮 그림에서도 불투명 (벽 그림 밖으로 나가지 않음)
    for (let y = 0; y < night.h; y++)
      for (let x = 0; x < night.w; x++)
        if (alphaAt(night, x, y)) expect(alphaAt(day, x, y), `${x},${y}`).toBe(255);
    const colors = new Set<string>();
    for (let k = 0; k < night.data.length; k += 4)
      if (night.data[k + 3]) colors.add(Array.from(night.data.subarray(k, k + 3)).join());
    expect(colors.has([0xff, 0xf2, 0xb8].join())).toBe(true); // 별
  });
});

describe('밤 창문 자리', () => {
  it('집 안은 창문 두 칸의 밤 창밖, 넓은 거실은 셋 (houseLevel.ts)', () => {
    const spots = windowSpots(houseMapFor(0), 'house', 16);
    expect(spots).toEqual([
      { x: 4 * 16, y: 16, key: 'night-glass' },
      { x: 13 * 16, y: 16, key: 'night-glass' },
    ]);
    expect(windowSpots(houseMapFor(1), 'house', 16).map((s) => s.x / 16)).toEqual([4, 13, 21]);
  });

  it('마을은 창문·문 타일마다 하나', () => {
    const map = MAP_DATA.town;
    const decor = mapLayer(map, 'decor').data ?? [];
    const spots = windowSpots(map, 'town', 16);
    expect(spots.length).toBeGreaterThan(0);
    for (const s of spots) {
      const gid = decor[(s.y / 16) * map.width + s.x / 16];
      expect(gid).toBe(s.key === 'lit-window' ? TILE.WINDOW : TILE.DOOR);
    }
    expect(spots.filter((s) => s.key === 'lit-window').length).toBe(
      decor.filter((g) => g === TILE.WINDOW).length,
    );
  });
});

describe('광원별 빛 웅덩이 모양', () => {
  it('가로등은 납작한 타원, 창문은 위가 좁고 아래로 퍼짐, 불은 작은 가운데', () => {
    // 가로등: 옆(0.8)은 밝고 위(-0.7)는 어두움
    expect(holeLevel('lamp', 0.8, 0.15)).toBeGreaterThan(0);
    expect(holeLevel('lamp', 0, -0.7)).toBe(0);
    // 창문: 위쪽 옆은 비고, 같은 너비의 아래는 밝음
    expect(holeLevel('window', 0.5, -0.4)).toBe(0);
    expect(holeLevel('window', 0.5, 0.6)).toBeGreaterThan(0);
    expect(holeLevel('window', 0, -0.8)).toBe(0);
    // 불: 둥근 것보다 작음
    expect(holeLevel('fire', 0.85, 0)).toBe(0);
    expect(holeLevel('round', 0.85, 0)).toBeGreaterThan(0);
    for (const s of LIGHT_SHAPES) {
      expect(holeLevel(s, 0, 0.2)).toBe(1);
      const px = lightHolePixels(HOLE_WORLD_PX, s);
      expect(px.length).toBe(HOLE_WORLD_PX * HOLE_WORLD_PX * 4);
    }
  });

  it('마을 가로등·창문 불빛에 모양이 붙음', () => {
    const lights = mapLights(MAP_DATA.town, 16);
    expect(lights.some((l) => l.shape === 'lamp')).toBe(true);
    // 가로등 빛 웅덩이는 유리가 아니라 칸 가운데 근처 땅에 (16px 칸, 유리는 31px 위)
    for (const l of lights.filter((x) => x.shape === 'lamp')) {
      expect(l.poolDy).toBe(LAMP_POOL_DY);
      const poolY = l.y + LAMP_POOL_DY;
      expect(Math.abs((poolY % 16) - 8)).toBeLessThanOrEqual(6);
    }
    expect(lights.every((l) => l.shape === 'lamp' || l.shape === 'window')).toBe(true);
  });
});
