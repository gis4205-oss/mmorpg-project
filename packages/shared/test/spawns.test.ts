// 함께 채집 규칙 (spawns.ts): 나타날 자리, 큰 나무 체력·회복·전리품
import { describe, expect, it } from 'vitest';
import {
  GIANTS,
  RARE_SPAWNS,
  giantDamage,
  giantRegen,
  itemById,
  mapInfo,
  pickSpot,
  rollGiantLoot,
  spawnSpots,
  tileBlocked,
  type MapId,
} from '../src/index.ts';

const maps = [...new Set([...Object.keys(RARE_SPAWNS), ...Object.keys(GIANTS)])] as MapId[];

describe('함께 채집', () => {
  it('설정한 맵마다 나타날 자리가 넉넉하고, 모두 지나갈 수 있는 칸', () => {
    for (const id of maps) {
      const spots = spawnSpots(id);
      expect(spots.length, id).toBeGreaterThan(30);
      const info = mapInfo(id);
      for (const s of spots) {
        expect(tileBlocked(info.grid, s.x, s.y)).toBe(false);
        expect(info.gather.some((g) => g.tileX === s.x && g.tileY === s.y)).toBe(false);
      }
    }
  });

  it('희귀 채집물·전리품 아이템이 모두 있음', () => {
    for (const def of Object.values(RARE_SPAWNS)) expect(itemById(def.base.itemId)).toBeDefined();
    for (const def of Object.values(GIANTS))
      for (const d of def.drops) expect(itemById(d.itemId), d.itemId).toBeDefined();
  });

  it('빈 자리 고르기: 이미 쓰는 칸과 2칸 넘게 떨어짐', () => {
    let s = 7;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const taken: { x: number; y: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const p = pickSpot('forest', taken, rand)!;
      for (const t of taken)
        expect(Math.max(Math.abs(t.x - p.x), Math.abs(t.y - p.y))).toBeGreaterThan(2);
      taken.push(p);
    }
  });

  it('큰 나무: 혼자서는 오래, 셋이면 금방 (회복이 있어서)', () => {
    const def = GIANTS.forest!;
    const secondsToFell = (players: number, hitsPerSec = 3) => {
      let hp = def.hp;
      for (let sec = 1; sec <= 600; sec++) {
        hp -= players * hitsPerSec * giantDamage();
        if (hp <= 0) return sec;
        hp = giantRegen(hp, def, 1);
      }
      return Infinity;
    };
    expect(secondsToFell(1)).toBeGreaterThan(40);
    expect(secondsToFell(3)).toBeLessThan(10);
    expect(giantDamage(1)).toBe(2); // 구리 도구
    expect(giantRegen(def.hp - 1, def, 5)).toBe(def.hp); // 최대까지만
  });

  it('전리품: 확률 없는 것은 언제나, 확률 있는 것은 굴림대로', () => {
    const def = GIANTS.forest!;
    const always = def.drops.filter((d) => d.chance === undefined).map((d) => d.itemId);
    expect(rollGiantLoot(def, () => 0.99).map((l) => l.itemId)).toEqual(always);
    expect(rollGiantLoot(def, () => 0).length).toBe(def.drops.length);
  });
});
