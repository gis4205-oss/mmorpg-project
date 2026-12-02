// 가구 그림(furniture.png)이 공용 규칙의 차지하는 칸과 맞는지
import { describe, expect, it } from 'vitest';
import { FURNITURE, canTurn, decorFoot, isUnderlay, isWallDecor } from '@mmo/shared';
// @ts-expect-error 그림 스크립트는 JS (타입 없음)
import { BIG_FURNITURE, SIDE_FURNITURE } from '../scripts/lib/furnitureArt.mjs';

type Art = { w: number; h: number; foot: [number, number]; flat?: boolean; wall?: boolean };

describe('가구 그림', () => {
  it('가구마다 그림이 있고, 차지하는 칸이 같고, 48 × 48 칸 안에 들어감', () => {
    for (const kind of FURNITURE) {
      const art = (BIG_FURNITURE as Record<string, Art>)[kind];
      expect(art, kind).toBeTruthy();
      expect(art.foot, kind).toEqual([...decorFoot(kind)]);
      expect(art.w).toBeLessThanOrEqual(48);
      expect(art.h).toBeLessThanOrEqual(48);
      // 그림 너비 = 차지하는 칸 너비, 높이는 칸보다 같거나 큼 (위로 솟음)
      expect(art.w).toBe(art.foot[0] * 16);
      expect(art.h).toBeGreaterThanOrEqual(art.foot[1] * 16);
      expect(!!art.flat).toBe(isUnderlay(kind));
      expect(!!art.wall, kind).toBe(isWallDecor(kind));
    }
  });
});

describe('가구 옆모습 (돌리기)', () => {
  it('돌릴 수 있는 가구마다 옆모습이 있고, 차지하는 칸이 돌린 뒤 칸과 같음', () => {
    const side = SIDE_FURNITURE as Record<string, Art & { rotate?: boolean }>;
    for (const kind of FURNITURE.filter(canTurn)) {
      const art = side[kind];
      expect(art, kind).toBeTruthy();
      expect(art.foot, kind).toEqual([...decorFoot(kind, 1)]);
      expect(art.w).toBe(art.foot[0] * 16);
      expect(art.h).toBeGreaterThanOrEqual(art.foot[1] * 16);
      expect(art.h).toBeLessThanOrEqual(48);
      expect(!!art.flat, kind).toBe(isUnderlay(kind));
      if (art.rotate) {
        const front = (BIG_FURNITURE as Record<string, Art>)[kind]!;
        expect([art.w, art.h], kind).toEqual([front.h, front.w]);
      }
    }
    expect(Object.keys(side).sort()).toEqual(FURNITURE.filter(canTurn).sort());
  });
});
