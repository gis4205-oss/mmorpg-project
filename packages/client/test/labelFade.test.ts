// 가게·주민 이름판: 가까이(LABEL_NEAR칸) 또렷, 멀리(LABEL_FAR칸) 숨김, 그 사이는 0.05 단위로 흐려짐
import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '@mmo/shared';
import { LABEL_FAR, LABEL_NEAR, labelAlpha } from '../src/world/labelFade.ts';

describe('이름판 투명도', () => {
  it('가까우면 또렷, 멀면 숨김', () => {
    expect(labelAlpha(0)).toBe(1);
    expect(labelAlpha(LABEL_NEAR * TILE_SIZE)).toBe(1);
    expect(labelAlpha(LABEL_FAR * TILE_SIZE)).toBe(0);
    expect(labelAlpha(40 * TILE_SIZE)).toBe(0);
  });

  it('사이는 멀수록 흐리고 0.05 단위', () => {
    let last = 1;
    for (let px = LABEL_NEAR * TILE_SIZE; px <= LABEL_FAR * TILE_SIZE; px += 2) {
      const a = labelAlpha(px);
      expect(a).toBeLessThanOrEqual(last);
      expect(Math.round(a * 20)).toBeCloseTo(a * 20, 9);
      last = a;
    }
    expect(labelAlpha(((LABEL_NEAR + LABEL_FAR) / 2) * TILE_SIZE)).toBe(0.5);
  });
});
