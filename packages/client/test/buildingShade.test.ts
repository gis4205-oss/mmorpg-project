// 건물 칠하기 (지붕·벽의 빛과 그늘, 땅 그림자) — src/world/buildingShade.ts, docs/ART_STYLE.md 6장
import { describe, expect, it } from 'vitest';
import { MAP_DATA, TILE, type TiledMap } from '@mmo/shared';
import {
  CAST_PX,
  shingleAt,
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

describe('다시 칠하기 5: 기와·회벽 결', () => {
  // 넓은 건물: 지붕 12칸 × 2줄 + 처마, 벽 12칸 (가운데 창·문)
  const map = houseMap([
    '..............',
    '.rrrrrrrrrrrr.',
    '.rrrrrrrrrrrr.',
    '.eeeeeeeeeeee.',
    '.wwwwwnwdwwww.',
    '..............',
  ]);
  const p = paintBuildingShade(map, S);
  const cell = (tx: number, ty: number) => {
    const out: number[] = [];
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) out.push(alphaAt(p, p.grain, tx * S + x, ty * S + y));
    return out.join(',');
  };

  it('같은 칸 그림이라도 칸마다 결이 달라 16px마다 되풀이되지 않음', () => {
    const roofs = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((tx) => cell(tx, 1)));
    const walls = new Set([1, 2, 3, 4, 10, 11].map((tx) => cell(tx, 4)));
    expect(roofs.size).toBeGreaterThan(6);
    expect(walls.size).toBeGreaterThan(4);
  });

  it('기와 틈·창·문·걸레받이·처마 끝은 칸 그림 그대로', () => {
    for (let ty = 1; ty <= 3; ty++)
      for (let y = 0; y < S; y++)
        for (let x = S; x < 13 * S; x++) {
          const wy = ty * S + y;
          if (alphaAt(p, p.grain, x, wy) === 0) continue;
          const sh = shingleAt(x, wy);
          expect(sh.lx >= 1 && sh.lx <= 6 && sh.ly <= 2).toBe(true);
          expect(sh.lx === 6 && sh.ly === 2).toBe(false);
          if (ty === 3) expect(y).toBeLessThan(9);
        }
    // 칸 그림의 둥근 모서리 그늘 (gen-art shingles: 셋째 줄 lx 0·6, 넷째 줄) — 예) 칸 (2,1) 안 (14,10)
    expect(alphaAt(p, p.grain, 2 * S + 14, 1 * S + 10)).toBe(0);
    for (let x = 2 * S; x < 3 * S; x++) expect(alphaAt(p, p.grain, x, S + 3)).toBe(0);
    // 창(6,4)·문(8,4) 칸은 결 없음, 벽 칸 걸레받이(13줄 아래)도 없음
    expect(
      cell(6, 4)
        .split(',')
        .every((a) => a === '0'),
    ).toBe(true);
    expect(
      cell(8, 4)
        .split(',')
        .every((a) => a === '0'),
    ).toBe(true);
    for (let y = 13; y < S; y++) expect(alphaAt(p, p.grain, 2 * S + 5, 4 * S + y)).toBe(0);
  });

  it('기와 한 장은 한 가지 결 (한 장 안에서 빛과 그늘이 섞이지 않음, 바랜 얼룩 빼고)', () => {
    const tones = new Map<string, Set<number>>();
    for (let y = S; y < 3 * S; y++)
      for (let x = S; x < 13 * S; x++) {
        const lx = x - p.x;
        const ly = y - p.y;
        const i = (ly * p.width + lx) * 4;
        if (p.grain[i + 3] === 0) continue;
        const sh = shingleAt(x, y);
        const k = `${sh.col},${sh.row}`;
        if (!tones.has(k)) tones.set(k, new Set());
        tones.get(k)!.add(p.grain[i]!);
      }
    const dark = [...tones.values()].filter((t) => t.has(SHADE_DARK[0])).length;
    const light = [...tones.values()].filter((t) => t.has(SHADE_LIGHT[0])).length;
    expect(dark).toBeGreaterThan(2);
    expect(light).toBeGreaterThan(2);
    for (const t of tones.values()) expect(t.size).toBeLessThanOrEqual(2);
  });

  it('늘 같은 그림', () => {
    expect(paintBuildingShade(map, S).grain).toEqual(p.grain);
  });
});
