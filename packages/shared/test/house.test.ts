import { describe, expect, it } from 'vitest';
import {
  FURNITURE,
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

  it('잡화점 가구는 모두 놓을 수 있는 꾸미기, 판매가는 사는 값의 절반', () => {
    expect(furnitureStock().map((i) => i.id)).toEqual([...FURNITURE]);
    for (const i of furnitureStock()) {
      expect(i.kind).toBe('decor');
      expect(i.sellPrice).toBe(Math.floor(i.buyPrice! / 2));
      expect(itemById(i.id)).toBe(i);
    }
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
});
