import { describe, expect, it } from 'vitest';
import {
  FURNITURE,
  RECIPES,
  WALL_DECOR,
  isWallDecor,
  canTurn,
  canPush,
  cleanChestLabel,
  CHEST_LABEL_MAX,
  isPushDir,
  pushedDecor,
  cleanRot,
  decorDistance,
  decorFoot,
  nextRot,
  decorGrid,
  decorKey,
  decorTiles,
  placeAnchor,
  decorAllowed,
  decorMapOf,
  furnitureStock,
  itemById,
  mapInfo,
  placeProblem,
  reservedTiles,
} from '../src/index.ts';

const ok = {
  mapBlocked: false,
  reserved: false,
  tilled: false,
  occupied: false,
  water: false,
  someoneThere: false,
  count: 0,
};

describe('집 안 꾸미기', () => {
  it('가구는 집 안에만, 울타리·돌길·허수아비는 밖에만, 나머지는 어디든', () => {
    for (const k of FURNITURE) {
      expect(decorAllowed(k, 'house')).toBe(true);
      expect(decorAllowed(k, 'farm')).toBe(false);
    }
    expect(decorAllowed('fence', 'house')).toBe(false);
    expect(decorAllowed('chest', 'house')).toBe(true);
    expect(decorAllowed('flower_pot', 'farm')).toBe(true);
    expect(placeProblem({ ...ok, wrongMap: 'house' })).toContain('집 안');
    expect(placeProblem({ ...ok, wrongMap: 'farm' })).toContain('집 밖');
    expect(decorMapOf({})).toBe('farm');
  });

  it('잡화점 가구: 늘 파는 것 + 이번 계절 둘, 판매가는 사는 값의 절반', () => {
    const spring = furnitureStock('spring').map((i) => i.id);
    expect(spring).toContain('bed');
    expect(spring).toContain('painting');
    expect(spring).toContain('cherry_vase');
    expect(spring).not.toContain('fireplace');
    expect(furnitureStock('winter').map((i) => i.id)).toContain('fireplace');
    // 작업대 가구는 잡화점에 없음
    expect(spring).not.toContain('fish_tank');
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const)
      for (const i of furnitureStock(season)) {
        expect(i.kind).toBe('decor');
        expect(i.sellPrice).toBe(Math.floor(i.buyPrice! / 2));
        expect(itemById(i.id)).toBe(i);
        expect(FURNITURE).toContain(i.id);
      }
    // 모든 가구는 잡화점에서 사거나 작업대에서 만듦
    for (const k of FURNITURE)
      expect(!!itemById(k)?.buyPrice || RECIPES.some((r) => r.output.itemId === k), k).toBe(true);
  });

  it('벽에 거는 것은 벽지 칸에만 (창문·바닥은 안 됨)', () => {
    for (const k of WALL_DECOR) expect(isWallDecor(k)).toBe(true);
    expect(isWallDecor('bed')).toBe(false);
    expect(placeProblem({ ...ok, notWall: true })).toContain('벽');
  });

  it('농장 집 문 ↔ 집 안 문이 이어지고, 문 앞은 비워 둠', () => {
    const farm = mapInfo('farm');
    const house = mapInfo('house');
    expect(farm.portals.find((p) => p.targetMap === 'house')).toBeTruthy();
    expect(house.portals.find((p) => p.targetMap === 'farm')).toBeTruthy();
    expect(reservedTiles('house').has('9,10')).toBe(true);
    // 놓을 자리가 넉넉함 (막히지 않고 비워 둔 칸이 아닌 바닥)
    let free = 0;
    for (let y = 0; y < house.grid.height; y++)
      for (let x = 0; x < house.grid.width; x++)
        if (
          !house.grid.blocked[y * house.grid.width + x] &&
          !reservedTiles('house').has(`${x},${y}`)
        )
          free++;
    expect(free).toBeGreaterThan(100);
  });

  it('상자 이름표: 한 줄, 8자까지, 빈 글은 떼기', () => {
    expect(cleanChestLabel('  씨앗   상자  ')).toBe('씨앗 상자');
    expect(cleanChestLabel('아주아주긴상자이름이에요')).toHaveLength(CHEST_LABEL_MAX);
    expect(cleanChestLabel('   ')).toBe('');
    expect(cleanChestLabel(42)).toBe('');
  });

  it('가구 밀기: 벽에 건 것만 빼고, 바라보는 쪽으로 한 칸 (방향·상자 내용은 그대로)', () => {
    expect(canPush('sofa')).toBe(true);
    expect(canPush('maple_rug')).toBe(true);
    expect(canPush('painting')).toBe(false);
    expect(canPush('fence')).toBe(true);
    expect(canPush('chest')).toBe(true);
    expect(isPushDir('left')).toBe(true);
    expect(isPushDir('north')).toBe(false);
    expect(pushedDecor({ x: 4, y: 5, kind: 'table' as const, rot: 1 }, 'left')).toEqual({
      x: 3,
      y: 5,
      kind: 'table',
      rot: 1,
    });
    expect(pushedDecor({ x: 4, y: 5, kind: 'bed' as const }, 'down')).toMatchObject({ x: 4, y: 6 });
  });

  it('가구 돌리기: 방향 수, 다음 방향, 돌린 칸, 잘못된 방향 정리', () => {
    expect(canTurn('table')).toBe(true);
    expect(canTurn('bed')).toBe(false);
    expect(canTurn('painting')).toBe(false);
    expect([0, 1].map((r) => nextRot('table', r))).toEqual([1, 0]);
    expect([0, 1, 2].map((r) => nextRot('sofa', r))).toEqual([1, 2, 0]);
    expect(nextRot('bed', 0)).toBe(0);
    expect(decorFoot('table', 1)).toEqual([1, 2]);
    expect(decorFoot('rug', 2)).toEqual([2, 3]);
    expect(decorTiles({ x: 3, y: 4, kind: 'sofa', rot: 2 })).toEqual([
      [3, 4],
      [3, 5],
    ]);
    expect(decorDistance(3, 7, { x: 3, y: 4, kind: 'table', rot: 1 })).toBe(2);
    expect(cleanRot('table', 1)).toBe(1);
    expect(cleanRot('table', 2)).toBe(0);
    expect(cleanRot('bed', 1)).toBe(0);
    expect(cleanRot('chair', '1')).toBe(0);
    // 돌린 식탁은 세로 두 칸이 막힘
    const g = decorGrid(mapInfo('house').grid, [{ x: 6, y: 6, kind: 'table', rot: 1 }]);
    expect([
      g.blocked[6 * g.width + 6],
      g.blocked[7 * g.width + 6],
      g.blocked[6 * g.width + 7],
    ]).toEqual([1, 1, 0]);
  });

  it('여러 칸 가구: 차지하는 칸, 바라보는 쪽으로 뻗기, 거리, 충돌', () => {
    expect(decorTiles({ x: 3, y: 4, kind: 'bed' })).toEqual([
      [3, 4],
      [4, 4],
      [3, 5],
      [4, 5],
    ]);
    expect(placeAnchor('bed', { x: 5, y: 5 }, 'down')).toEqual({ x: 5, y: 5 });
    expect(placeAnchor('bed', { x: 5, y: 5 }, 'up')).toEqual({ x: 5, y: 4 });
    expect(placeAnchor('rug', { x: 5, y: 5 }, 'left')).toEqual({ x: 3, y: 5 });
    expect(placeAnchor('chair', { x: 5, y: 5 }, 'left')).toEqual({ x: 5, y: 5 });
    // 왼쪽으로 뻗은 러그(3칸)도 가장 가까운 칸은 바로 앞
    expect(decorDistance(6, 5, { x: 3, y: 5, kind: 'rug' })).toBe(1);
    expect(decorDistance(9, 9, { x: 3, y: 5, kind: 'rug' })).toBe(4);
    expect(decorKey({ x: 1, y: 2, kind: 'rug' })).toBe('1,2/u');
    expect(decorKey({ x: 1, y: 2, kind: 'table' })).toBe('1,2');
    const g = decorGrid(mapInfo('house').grid, [
      { x: 2, y: 4, kind: 'bed', map: 'house' },
      { x: 6, y: 6, kind: 'rug', map: 'house' },
    ]);
    const w = g.width;
    expect([g.blocked[4 * w + 2], g.blocked[5 * w + 3]]).toEqual([1, 1]);
    expect(g.blocked[6 * w + 7]).toBe(0); // 러그는 밟고 지나감
  });
});
