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
});
