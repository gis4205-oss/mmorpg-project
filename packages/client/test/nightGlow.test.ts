// 밤 불빛 (벽 등불·창 아래 불빛 번짐) — src/world/nightGlow.ts, docs/ART_STYLE.md 6장
import { describe, expect, it } from 'vitest';
import { MAP_DATA, TILE, type TiledMap } from '@mmo/shared';
import {
  SPILL,
  drawLantern,
  drawSpill,
  glowLayout,
  lanternLights,
} from '../src/world/nightGlow.ts';

const S = 16;

/** 장식 문자 그림: r 지붕, w 벽, n 창, d 문, o 열린 문, . 빈 칸 */
function houseMap(decor: string[]): TiledMap {
  const D: Record<string, number> = {
    r: TILE.ROOF,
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

const alphaCount = (buf: { data: Uint8ClampedArray }) => {
  let n = 0;
  for (let i = 3; i < buf.data.length; i += 4) if (buf.data[i]! > 0) n++;
  return n;
};

describe('밤 불빛 자리', () => {
  it('창은 아래 민벽을 지나 벽이 끝나는 땅에 번짐, 아래에 창·문이 있으면 그 칸이 맡음', () => {
    const g = glowLayout(houseMap(['.rrr.', '.nnn.', '.wdn.', '.....']), S);
    expect(g.spills.map((s) => [s.x, s.y, s.kind])).toEqual([
      [S + S / 2, 3 * S, 'window'],
      [2 * S + S / 2, 3 * S, 'door'],
      [3 * S + S / 2, 3 * S, 'window'],
    ]);
  });

  it('지붕 위로 막힌 창(땅에 안 닿음)은 번지지 않음', () => {
    expect(glowLayout(houseMap(['.n.', '.r.', '...']), S).spills).toEqual([]);
  });

  it('문 옆 민벽에 등불 — 왼쪽 먼저, 왼쪽이 창이면 오른쪽, 둘 다 아니면 없음', () => {
    expect(glowLayout(houseMap(['.rrr.', '.wdw.', '.....']), S).lanterns).toHaveLength(1);
    const left = glowLayout(houseMap(['.rrr.', '.wdw.', '.....']), S).lanterns[0]!;
    expect(left.x).toBeLessThan(2 * S);
    expect(left.x).toBeGreaterThanOrEqual(S);
    const right = glowLayout(houseMap(['.rrr.', '.ndw.', '.....']), S).lanterns[0]!;
    expect(right.x).toBeGreaterThanOrEqual(3 * S);
    expect(glowLayout(houseMap(['.rrr.', '.ndn.', '.....']), S).lanterns).toHaveLength(0);
  });

  it('열린 문(섬의 집)도 문 — 번짐과 등불', () => {
    const g = glowLayout(houseMap(['.rrr.', '.wow.', '.....']), S);
    expect(g.spills).toEqual([{ x: 2 * S + S / 2, y: 2 * S, kind: 'door' }]);
    expect(g.lanterns).toHaveLength(1);
  });

  it('등불마다 불빛 자리 하나 (어둠에 구멍)', () => {
    const g = glowLayout(houseMap(['.rrr.', '.wdw.', '.....']), S);
    const [l] = lanternLights(g);
    expect(l!.x).toBeGreaterThan(g.lanterns[0]!.x);
    expect(l!.size).toBeGreaterThan(0);
  });

  it('마을·건물 없는 맵', () => {
    const town = glowLayout(MAP_DATA.town, S);
    // 마을 집은 벽이 두 줄 — 위 줄의 창도 땅에 번짐
    expect(town.spills.some((s) => s.kind === 'window')).toBe(true);
    expect(town.spills.some((s) => s.kind === 'door')).toBe(true);
    expect(town.lanterns.length).toBeGreaterThan(0);
    expect(glowLayout(houseMap(['...', '...']), S)).toEqual({ spills: [], lanterns: [] });
  });
});

describe('밤 불빛 그림', () => {
  it('번짐은 위가 진하고 아래로 옅어짐, 그림 크기 안', () => {
    for (const kind of ['window', 'door'] as const) {
      const p = drawSpill(kind);
      expect([p.w, p.h]).toEqual([SPILL[kind].w, SPILL[kind].h]);
      expect(p.clipped).toBe(0);
      const rowCount = (y: number) => {
        let n = 0;
        for (let x = 0; x < p.w; x++) if (p.data[(y * p.w + x) * 4 + 3]! > 0) n++;
        return n;
      };
      expect(rowCount(0)).toBeGreaterThan(rowCount(p.h - 1));
    }
  });

  it('등불: 켜진 그림은 유리만 (꺼진 그림 위에 겹침)', () => {
    const off = drawLantern(false);
    const on = drawLantern(true);
    expect(alphaCount(on)).toBe(12);
    expect(alphaCount(off)).toBeGreaterThan(alphaCount(on));
    // 켜진 유리 자리는 꺼진 그림에도 있음 (밖으로 삐져나오지 않음)
    for (let i = 3; i < on.data.length; i += 4) if (on.data[i]! > 0) expect(off.data[i]).toBe(255);
  });
});
