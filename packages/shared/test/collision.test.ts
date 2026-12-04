import { describe, expect, it } from 'vitest';
import { TICK_MS, TILE_SIZE } from '../src/constants.ts';
import type { MoveInput } from '../src/movement.ts';
import {
  arrivalTile,
  boxBlocked,
  mapInfo,
  marketGrid,
  tileBlocked,
  portalAt,
  stepMove,
  tileCenter,
  type CollisionGrid,
  type Vec,
} from '../src/world/collision.ts';

const none: MoveInput = { up: false, down: false, left: false, right: false };
const dt = TICK_MS / 1000;

/** 5 × 5 맵, 가운데(2,2)만 막힘 */
const grid: CollisionGrid = {
  width: 5,
  height: 5,
  blocked: Uint8Array.from({ length: 25 }, (_, i) => (i === 12 ? 1 : 0)),
};

function walk(g: CollisionGrid, from: Vec, input: Partial<MoveInput>, ticks: number) {
  let pos = from;
  for (let i = 0; i < ticks; i++) pos = stepMove(g, pos, { ...none, ...input }, dt);
  return pos;
}

describe('stepMove', () => {
  it('한 틱에 80px/s × 0.05s = 4px', () => {
    const p = stepMove(grid, { x: 8, y: 8 }, { ...none, right: true }, dt);
    expect(p.x).toBeCloseTo(12);
    expect(p).toMatchObject({ facing: 'right', moving: true });
  });

  it('막힌 타일 앞에서 경계에 딱 붙어 멈춤', () => {
    // (0,2) 칸 중심에서 오른쪽으로 → (2,2) 타일 왼쪽 끝(32px)에 상자 오른쪽(+5)이 붙음
    const p = walk(grid, tileCenter({ tileX: 0, tileY: 2 }), { right: true }, 20);
    expect(p.x).toBe(2 * TILE_SIZE - 5);
    expect(boxBlocked(grid, p.x, p.y)).toBe(false);
  });

  it('위·아래·왼쪽에서도 막힘', () => {
    expect(walk(grid, tileCenter({ tileX: 2, tileY: 0 }), { down: true }, 20).y).toBe(32 - 2.5);
    expect(walk(grid, tileCenter({ tileX: 2, tileY: 4 }), { up: true }, 20).y).toBe(48 + 2.5);
    expect(walk(grid, tileCenter({ tileX: 4, tileY: 2 }), { left: true }, 20).x).toBe(48 + 5);
  });

  it('맵 밖으로 못 나감', () => {
    const p = walk(grid, tileCenter({ tileX: 0, tileY: 0 }), { up: true, left: true }, 20);
    expect(p).toMatchObject({ x: 5, y: 2.5 });
  });

  it('대각선으로 벽에 부딪히면 벽을 따라 미끄러짐', () => {
    // (2,2) 타일 왼쪽에 붙어 있는 상태에서 오른쪽+아래 → x는 그대로, y만 내려감
    const start = { x: 32 - 5, y: tileCenter({ tileX: 1, tileY: 2 }).y };
    const p = walk(grid, start, { right: true, down: true }, 1);
    expect(p.x).toBe(start.x);
    expect(p.y).toBeGreaterThan(start.y);
  });

  it('아무리 많이 밀어도 벽을 통과하지 못함 (서버 판정)', () => {
    const p = walk(grid, tileCenter({ tileX: 0, tileY: 2 }), { right: true }, 1000);
    expect(p.x).toBeLessThanOrEqual(2 * TILE_SIZE - 5);
  });
});

describe('실제 맵', () => {
  it('town 분수 아래에서 위로 걸으면 분수 아래쪽 경계(320px)에 멈춤', () => {
    const town = mapInfo('town');
    const p = walk(town.grid, tileCenter({ tileX: 29, tileY: 22 }), { up: true }, 100);
    expect(p.y).toBe(20 * TILE_SIZE + 2.5);
  });

  it('town 서쪽 문 → farm (37,15), farm 동쪽 문 → town (2,19)', () => {
    expect(arrivalTile('farm', 'town')).toEqual({ tileX: 37, tileY: 15 });
    expect(arrivalTile('town', 'farm')).toEqual({ tileX: 2, tileY: 19 });
    expect(arrivalTile('town')).toEqual(mapInfo('town').spawn);
  });

  it('서쪽으로 걸어가면 포털에 들어감', () => {
    const town = mapInfo('town');
    const p = walk(town.grid, tileCenter({ tileX: 3, tileY: 19 }), { left: true }, 20);
    expect(portalAt(town.portals, p)?.targetMap).toBe('farm');
  });
});

describe('바닥 타일', () => {
  it('농장 경작지는 SOIL, 연못은 WATER', async () => {
    const { groundAt, TILE_GID } = await import('../src/world/collision.ts');
    expect(groundAt('farm', 20, 20)).toBe(TILE_GID.SOIL);
    expect(groundAt('farm', 33, 22)).toBe(TILE_GID.WATER);
    expect(groundAt('farm', 999, 0)).toBe(0);
  });
});

describe('장터 노점 충돌 (marketGrid)', () => {
  const info = mapInfo('town');
  const p = info.points.market!;

  it('장터가 열리기 전에는 지도 그대로 (빈 자리는 지나감)', () => {
    expect(marketGrid(info, false)).toBe(info.grid);
    expect(tileBlocked(info.grid, p.tileX, p.tileY)).toBe(false);
  });

  it('열리면 카운터 줄 3칸만 막히고 앞(상인 자리)·지붕 줄은 그대로', () => {
    const g = marketGrid(info, true);
    for (const dx of [-1, 0, 1]) expect(tileBlocked(g, p.tileX + dx, p.tileY)).toBe(true);
    expect(tileBlocked(g, p.tileX, p.tileY + 1)).toBe(false);
    expect(tileBlocked(g, p.tileX, p.tileY - 1)).toBe(false);
    // 원래 지도는 바꾸지 않음
    expect(tileBlocked(info.grid, p.tileX, p.tileY)).toBe(false);
  });
});
