// 발밑 그림자 (world/footFx.ts): 연한 반투명 타원, 좌우 대칭
import { describe, expect, it } from 'vitest';
import { DUST_LOOK, SHADOW_DEPTH, dustKindAt, shadowPixels } from '../src/world/footFx.ts';
import { MAP_DATA, TILE, mapLayer } from '@mmo/shared';
import { SFX_NAMES } from '../src/audio/engine.ts';

describe('발밑 그림자', () => {
  const px = shadowPixels();
  const W = 12;
  const H = px.length / 4 / W;
  const a = (x: number, y: number) => px[(y * W + x) * 4 + 3]!;

  it('검은 반투명 (진해도 40% 안), 가장자리 칸은 비어 있음', () => {
    for (let i = 0; i < px.length; i += 4) {
      expect([px[i], px[i + 1], px[i + 2]]).toEqual([0, 0, 0]);
      expect(px[i + 3]).toBeLessThanOrEqual(Math.round(0.4 * 255));
    }
    for (let y = 0; y < H; y++) expect([a(0, y), a(W - 1, y)]).toEqual([0, 0]);
  });

  it('좌우 대칭, 가운데가 위아래 줄보다 진함', () => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W / 2; x++) expect(a(x, y)).toBe(a(W - 1 - x, y));
    expect(a(6, 1)).toBeGreaterThan(a(6, 0));
  });

  it('그림자는 그 사람 바로 아래 깊이, 발소리 효과음이 있음', () => {
    expect(SHADOW_DEPTH).toBeLessThan(0);
    expect(SHADOW_DEPTH).toBeGreaterThan(-1);
    expect(SFX_NAMES).toEqual(expect.arrayContaining(['step', 'stepWood']));
  });
});

describe('땅 종류별 발 디딤 조각', () => {
  it('바닥 칸으로 종류를 고름 (풀밭·광장 돌·모래·나머지는 흙)', () => {
    const map = MAP_DATA.town;
    const ground = mapLayer(map, 'ground').data ?? [];
    const find = (gid: number) => {
      const i = ground.indexOf(gid);
      return { x: (i % map.width) * 16 + 8, y: Math.floor(i / map.width) * 16 + 8 };
    };
    const at = (gid: number) => {
      const p = find(gid);
      return dustKindAt(map, p.x, p.y, 16);
    };
    expect(at(TILE.GRASS)).toBe('grass');
    expect(at(TILE.PLAZA)).toBe('stone');
    expect(at(TILE.PATH)).toBe('dirt');
    expect(dustKindAt(map, -50, 10, 16)).toBe('dirt');
    expect(dustKindAt(undefined, 10, 10, 16)).toBe('dirt');
    if (ground.includes(TILE.SAND)) expect(at(TILE.SAND)).toBe('sand');
  });

  it('돌바닥은 조각 하나·뜨지 않음, 풀은 옆으로 튐, 모래는 높이', () => {
    expect(DUST_LOOK.stone.count).toBe(1);
    expect(DUST_LOOK.stone.rise).toBe(0);
    expect(DUST_LOOK.grass.spread).toBeGreaterThan(DUST_LOOK.dirt.spread);
    expect(DUST_LOOK.sand.rise).toBeGreaterThan(DUST_LOOK.dirt.rise);
    for (const k of Object.values(DUST_LOOK))
      for (const c of k.colors) expect(c).toBeGreaterThan(0);
  });
});
