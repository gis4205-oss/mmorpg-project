import { describe, expect, it } from 'vitest';
import { MAP_IDS, mapInfo, spawnSpots } from '../src/index.ts';

describe('함께 채집물·동물·주민이 설 수 있는 칸', () => {
  it('NPC·우편함·작업대 같은 이름 붙은 자리와 그 옆에는 서지 않음', () => {
    for (const id of MAP_IDS) {
      const points = Object.values(mapInfo(id).points);
      for (const s of spawnSpots(id))
        for (const p of points)
          expect(
            Math.max(Math.abs(p.tileX - s.x), Math.abs(p.tileY - s.y)),
            `${id} ${s.x},${s.y}`,
          ).toBeGreaterThan(1);
    }
  });

  it('모든 칸은 상하좌우에 이어진 칸이 있음 (동물이 갇히지 않게 — 등대언덕 건초 마당)', () => {
    for (const id of MAP_IDS) {
      const spots = spawnSpots(id);
      const keys = new Set(spots.map((p) => `${p.x},${p.y}`));
      for (const p of spots)
        expect(
          [
            keys.has(`${p.x + 1},${p.y}`),
            keys.has(`${p.x - 1},${p.y}`),
            keys.has(`${p.x},${p.y + 1}`),
            keys.has(`${p.x},${p.y - 1}`),
          ].some(Boolean),
          `${id} ${p.x},${p.y}`,
        ).toBe(true);
    }
    expect(spawnSpots('hill').some((p) => p.x === 9 && p.y === 31)).toBe(false);
  });
});
