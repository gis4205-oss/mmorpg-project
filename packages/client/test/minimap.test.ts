import { describe, expect, it } from 'vitest';
import { mapInfo, MAP_DATA, TILE, type CollisionGrid } from '@mmo/shared';
import { cellKind, mapKinds, walkableEdges } from '../src/world/minimapTiles.ts';
import { clampOpacity, nextMode, OPACITY_MAX, OPACITY_MIN } from '../src/ui/minimapPrefs.ts';

describe('지도 칸 종류 (minimapTiles)', () => {
  it('장식이 먼저: 나무·집·분수·바위, 그다음 막힌 칸, 바닥', () => {
    expect(cellKind(TILE.GRASS, TILE.TREE_TOP, true)).toBe('tree');
    expect(cellKind(TILE.GRASS, TILE.ROOF, true)).toBe('building');
    expect(cellKind(TILE.PLAZA, 17, true)).toBe('water');
    expect(cellKind(TILE.WATER, 0, true)).toBe('water');
    expect(cellKind(TILE.GRASS, TILE.ROCK, true)).toBe('rock');
    // 놓은 꾸미기(울타리·가구)는 지도 장식에 없고 충돌 격자에만 있음
    expect(cellKind(TILE.GRASS, 0, true)).toBe('thing');
    expect(cellKind(TILE.PATH, 0, false)).toBe('path');
    expect(cellKind(TILE.PLAZA, 0, false)).toBe('plaza');
    expect(cellKind(33, 0, false)).toBe('plaza');
    expect(cellKind(TILE.SAND, 0, false)).toBe('sand');
    expect(cellKind(TILE.GRASS_TUFT, 0, false)).toBe('grass');
  });

  it('마을 지도: 칸 수가 맞고 광장·물·집이 다 있음', () => {
    const info = mapInfo('town');
    const kinds = mapKinds(MAP_DATA.town, info.grid);
    expect(kinds).toHaveLength(MAP_DATA.town.width * MAP_DATA.town.height);
    for (const k of ['plaza', 'water', 'building', 'tree', 'path', 'grass'] as const)
      expect(kinds).toContain(k);
  });

  it('걷는 땅 가장자리: 막힌 칸·맵 밖과 맞닿은 변만', () => {
    // 3×3 가운데만 걸을 수 있음 → 네 변 모두
    const grid: CollisionGrid = {
      width: 3,
      height: 3,
      blocked: Uint8Array.from([1, 1, 1, 1, 0, 1, 1, 1, 1]),
    };
    expect(walkableEdges(grid)).toEqual([
      [1, 1, 0],
      [1, 1, 1],
      [1, 1, 2],
      [1, 1, 3],
    ]);
    // 2×1 모두 걸을 수 있음 → 서로 맞닿은 변은 선이 없음 (맵 밖 쪽 3변씩)
    const open: CollisionGrid = { width: 2, height: 1, blocked: Uint8Array.from([0, 0]) };
    expect(walkableEdges(open)).toEqual([
      [0, 0, 0],
      [0, 0, 2],
      [0, 0, 3],
      [1, 0, 0],
      [1, 0, 1],
      [1, 0, 2],
    ]);
  });
});

describe('지도 설정 (minimapPrefs)', () => {
  it('N: 작게 → 크게 → 끔 → 작게', () => {
    expect(nextMode('corner')).toBe('overlay');
    expect(nextMode('overlay')).toBe('off');
    expect(nextMode('off')).toBe('corner');
  });

  it('진하기는 범위 안으로', () => {
    expect(clampOpacity(0)).toBe(OPACITY_MIN);
    expect(clampOpacity(2)).toBe(OPACITY_MAX);
    expect(clampOpacity(0.5)).toBe(0.5);
    expect(clampOpacity(NaN)).toBeGreaterThanOrEqual(OPACITY_MIN);
  });
});
