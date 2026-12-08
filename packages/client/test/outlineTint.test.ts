// 색 입힌 외곽선 (art/character.ts PixelBuf.outlineTint): 잉크 65% + 옆 그림 색의 어두운 값
import { describe, expect, it } from 'vitest';
import { INK, PixelBuf } from '../src/art/character.ts';

describe('색 입힌 외곽선', () => {
  it('둘레 네 칸만 칠하고, 잉크보다 옆 색 쪽으로 조금 물듦', () => {
    const p = new PixelBuf(3, 3);
    p.set(1, 1, '#ff0000');
    p.outlineTint(0, 0, 3, 3, INK);
    expect(p.colorAt(0, 0)).toBeNull();
    const c = p.colorAt(1, 0)!;
    expect([p.colorAt(0, 1), p.colorAt(2, 1), p.colorAt(1, 2)]).toEqual([c, c, c]);
    const r = parseInt(c.slice(1, 3), 16);
    const ink = parseInt(INK.slice(1, 3), 16);
    expect(r).toBeGreaterThan(ink);
    expect(r).toBeLessThan(110);
  });

  it('옆 색이 여럿이면 가장 어두운 색을 따름', () => {
    const p = new PixelBuf(3, 1);
    p.set(0, 0, '#ffffff');
    p.set(2, 0, '#202020');
    p.outlineTint(0, 0, 3, 1, INK);
    const dark = new PixelBuf(2, 1);
    dark.set(0, 0, '#202020');
    dark.outlineTint(0, 0, 2, 1, INK);
    expect(p.colorAt(1, 0)).toBe(dark.colorAt(1, 0));
  });
});
