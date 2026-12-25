import { describe, expect, it } from 'vitest';
import {
  SECRETS,
  SECRET_PRIZE,
  SECRET_TITLE,
  cleanCollection,
  cleanSecrets,
  earnedTitles,
  emptySkills,
  inSecret,
  itemById,
  secretsDone,
  type SecretRecord,
} from '../src/index.ts';
import { iceMask, withIce } from '../src/ice.ts';
import { MAP_DATA } from '../src/world/maps.ts';
import { mapInfo, tileBlocked, type CollisionGrid } from '../src/world/collision.ts';

/** (sx, sy)에서 걸어 닿는 칸 (skip 칸은 막힌 것으로) */
function reach(grid: CollisionGrid, sx: number, sy: number, skip?: string) {
  const seen = new Set([`${sx},${sy}`]);
  const queue = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.shift()! as [number, number];
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as const) {
      const key = `${nx},${ny}`;
      if (key === skip || seen.has(key) || tileBlocked(grid, nx, ny)) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

describe('숨은 길', () => {
  // 눈 오는 날에는 언 물 위로도 걸으므로 둘 다
  const cases = SECRETS.flatMap((s) => [false, true].map((ice) => ({ s, ice, map: s.map })));
  it.each(cases)('$map (얼음 $ice): 덤불 한 칸으로만 드나드는 빈터', ({ s, ice }) => {
    const { points, spawn, grid: dry } = mapInfo(s.map);
    const grid = ice ? withIce(dry, iceMask(MAP_DATA[s.map])) : dry;
    const gate = points.secret_gate!;
    const thing = points.secret!;
    expect(tileBlocked(grid, gate.tileX, gate.tileY)).toBe(false);
    expect(tileBlocked(grid, thing.tileX, thing.tileY)).toBe(true);
    expect(inSecret(s, thing.tileX, thing.tileY)).toBe(true);
    expect(inSecret(s, gate.tileX, gate.tileY)).toBe(false);
    const open = reach(grid, spawn.tileX, spawn.tileY);
    const shut = reach(grid, spawn.tileX, spawn.tileY, `${gate.tileX},${gate.tileY}`);
    let inside = 0;
    for (let x = s.area.x0; x <= s.area.x1; x++)
      for (let y = s.area.y0; y <= s.area.y1; y++) {
        if (tileBlocked(grid, x, y)) continue;
        inside++;
        expect(open.has(`${x},${y}`), `${x},${y} 닿음`).toBe(true);
        expect(shut.has(`${x},${y}`), `${x},${y} 덤불로만`).toBe(false);
      }
    expect(inside).toBeGreaterThanOrEqual(10);
    // 바깥은 덤불을 안 지나도 그대로 다 닿음
    expect(open.size - shut.size).toBe(inside + 1);
    // 살펴볼 것 옆에 설 자리
    expect(open.has(`${thing.tileX},${thing.tileY + 1}`)).toBe(true);
  });

  it('선물은 있는 물건, 쪽지는 다음 자리로 이어짐', () => {
    for (const s of SECRETS) {
      expect(itemById(s.gift.itemId)).toBeDefined();
      expect(s.note.length).toBeGreaterThan(1);
      expect(s.note.at(-1)).toMatch(/^—/);
    }
    expect(itemById(SECRET_PRIZE)).toMatchObject({ kind: 'decor', bound: true });
  });

  it('기록 다듬기와 칭호', () => {
    expect(cleanSecrets({ cairn: 5, nope: 3, boat: 'x' })).toEqual({ cairn: 5 });
    expect(cleanSecrets([])).toBeUndefined();
    const all: SecretRecord = { cairn: 1, boat: 2, bottle: 3, pinwheel: 4 };
    expect(cleanCollection({ found: {}, secrets: all }).secrets).toEqual(all);
    expect(secretsDone({ cairn: 1 })).toBe(false);
    const u = undefined;
    const titles = (r: SecretRecord) =>
      earnedTitles(emptySkills(), u, u, u, u, u, u, u, u, u, u, u, u, u, u, u, u, r);
    expect(titles(all)).toEqual([SECRET_TITLE]);
    expect(titles({ cairn: 1 })).toEqual([]);
  });
});
