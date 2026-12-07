// 건물 칠하기 (지붕·벽의 빛과 그늘, 땅 그림자) — src/world/buildingShade.ts, docs/ART_STYLE.md 6장
import { describe, expect, it } from 'vitest';
import { MAP_DATA, TILE, type TiledMap } from '@mmo/shared';
import {
  CAST_PX,
  SHADE_DARK,
  SHADE_LIGHT,
  paintBuildingShade,
  type BuildingShade,
} from '../src/world/buildingShade.ts';
import { bayer4, ditherBands, ditherStep } from '../src/world/noise.ts';

const S = 16;

/** 장식 문자 그림: r 지붕, e 처마, w 벽, n 창, d 문, o 열린 문, . 빈 칸 */
function houseMap(decor: string[]): TiledMap {
  const D: Record<string, number> = {
    r: TILE.ROOF,
    e: TILE.ROOF_EAVE,
    w: TILE.WALL,
    n: TILE.WINDOW,
    d: TILE.DOOR,
    o: TILE.DOOR_OPEN,
  };
  const w = decor[0]!.length;
  const data = Array.from(
    { length: decor.length * w },
    (_, i) => D[decor[Math.floor(i / w)]![i % w]!] ?? 0,
  );
  return {
    width: w,
    height: decor.length,
    tilewidth: S,
    tileheight: S,
    layers: [
      { name: 'ground', type: 'tilelayer', data: data.map(() => TILE.GRASS) },
      { name: 'decor', type: 'tilelayer', data },
    ],
  };
}

/** 월드 픽셀 (x, y)의 알파 (칠한 구역 밖이면 0) */
function alphaAt(p: BuildingShade, buf: Uint8ClampedArray, x: number, y: number) {
  const lx = x - p.x;
  const ly = y - p.y;
  if (lx < 0 || ly < 0 || lx >= p.width || ly >= p.height) return 0;
  return buf[(ly * p.width + lx) * 4 + 3]!;
}

/** 칸 (tx, ty)에서 빛·그늘 픽셀 수 */
function countIn(p: BuildingShade, buf: Uint8ClampedArray, tx: number, ty: number) {
  let light = 0;
  let dark = 0;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const wx = tx * S + x;
      const wy = ty * S + y;
      if (alphaAt(p, buf, wx, wy) === 0) continue;
      const i = ((wy - p.y) * p.width + (wx - p.x)) * 4;
      if (buf[i] === SHADE_LIGHT[0]) light++;
      else if (buf[i] === SHADE_DARK[0]) dark++;
    }
  return { light, dark };
}

describe('건물 칠하기', () => {
  const map = houseMap(['.....', '.rrr.', '.rrr.', '.eee.', '.wnd.', '.....']);
  const p = paintBuildingShade(map, S);

  it('지붕은 위쪽이 빛, 처마 쪽이 그늘', () => {
    const top = countIn(p, p.over, 2, 1);
    const eave = countIn(p, p.over, 2, 3);
    expect(top.light).toBeGreaterThan(top.dark);
    expect(eave.dark).toBeGreaterThan(eave.light);
  });

  it('벽은 오른쪽 끝이 왼쪽보다 그늘이 많음', () => {
    expect(countIn(p, p.over, 3, 4).dark).toBeGreaterThan(countIn(p, p.over, 1, 4).dark);
  });

  it('건물이 아닌 칸에는 위 그림이 없고, 땅 그림자는 건물 오른쪽에만 (CAST_PX 안)', () => {
    for (const [tx, ty] of [
      [0, 0],
      [4, 0],
      [0, 4],
      [4, 5],
    ] as const) {
      const c = countIn(p, p.over, tx, ty);
      expect(c.light + c.dark, `${tx},${ty}`).toBe(0);
    }
    expect(countIn(p, p.ground, 4, 4).dark).toBeGreaterThan(0);
    expect(countIn(p, p.ground, 0, 4).dark).toBe(0);
    for (let y = 0; y < p.height; y++)
      for (let x = 0; x < p.width; x++) {
        if (p.ground[(y * p.width + x) * 4 + 3] === 0) continue;
        expect(p.x + x, `${x},${y}`).toBeGreaterThanOrEqual(4 * S);
        expect(p.x + x, `${x},${y}`).toBeLessThan(4 * S + CAST_PX);
      }
  });

  it('처마 밑 받침·벽 줄은 칸 그림 그대로 (지붕 그늘을 얹지 않음)', () => {
    for (let y = 12; y < S; y++)
      for (let x = S; x < 4 * S; x++) {
        // 벽 오른쪽 그늘은 벽 칸에만 — 처마 칸 아래쪽 4줄은 비어 있음
        expect(alphaAt(p, p.over, x, 3 * S + y), `${x},${y}`).toBe(0);
      }
  });

  it('늘 같은 그림, 건물 없는 맵은 칠하지 않음', () => {
    expect(paintBuildingShade(map, S).over).toEqual(p.over);
    expect(paintBuildingShade(houseMap(['...', '...']), S).count).toBe(0);
  });

  it('그림은 건물과 오른쪽 그림자 한 칸만 감쌈 (맵 크기가 아님)', () => {
    expect([p.x, p.y, p.width, p.height]).toEqual([S, S, 4 * S, 4 * S]);
    expect(p.over.length).toBe(p.width * p.height * 4);
  });

  it('열린 문도 벽 — 집 정면이 문에서 나뉘지 않음 (문 앞에 땅 그림자 없음)', () => {
    const open = paintBuildingShade(houseMap(['.rrr.', '.eee.', '.wow.', '.....']), S);
    // 땅 그림자는 집 오른쪽(4열)에만, 문 칸(2열)·왼쪽 벽 오른쪽(2열)엔 없음
    expect(countIn(open, open.ground, 2, 2).dark).toBe(0);
    expect(countIn(open, open.ground, 4, 2).dark).toBeGreaterThan(0);
    // 왼쪽 벽은 건물 왼쪽 끝이라 오른쪽 그늘이 거의 없음
    expect(countIn(open, open.over, 1, 2).dark).toBeLessThan(countIn(open, open.over, 3, 2).dark);
  });

  it('마을에는 건물이 있어 칠함', () => {
    expect(paintBuildingShade(MAP_DATA.town, S).count).toBeGreaterThan(0);
  });
});

describe('점찍기 도움 함수', () => {
  it('bayer4는 4×4 안에서 16가지 문턱, 0~1 사이', () => {
    const seen = new Set<number>();
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) seen.add(bayer4(x, y));
    expect(seen.size).toBe(16);
    for (const v of seen) expect(v > 0 && v < 1).toBe(true);
  });

  it('ditherStep: 소수 부분만큼 다음 단계 (4×4 안에서)', () => {
    let up = 0;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) up += ditherStep(2.25, x, y) - 2;
    expect(up).toBe(4);
    expect(ditherStep(3, 1, 1)).toBe(3);
  });

  it('ditherBands: 문턱에서 멀면 한 단계로, 문턱 둘레만 섞임', () => {
    expect(ditherBands(0.1, [0.3, 0.6], 0.04, 0, 0, 1)).toBe(1);
    expect(ditherBands(0.45, [0.3, 0.6], 0.04, 3, 3, 1)).toBe(2);
    expect(ditherBands(0.9, [0.3, 0.6], 0.04, 2, 1, 1)).toBe(3);
  });
});
