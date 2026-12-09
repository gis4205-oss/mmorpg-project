import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
const { paintPixel } = await import('../src/art/paintSheet.ts');

describe('가구 칠 색', () => {
  it('본래 색은 그대로, 나머지는 바뀌고 0~255 안', () => {
    expect(paintPixel(0, 154, 106, 60)).toEqual([154, 106, 60]);
    for (let p = 1; p <= 7; p++) {
      const c = paintPixel(p, 154, 106, 60);
      expect(c).not.toEqual([154, 106, 60]);
      for (const v of [...c, ...paintPixel(p, 255, 255, 255), ...paintPixel(p, 0, 0, 0)]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(255);
        expect(Number.isInteger(v)).toBe(true);
      }
    }
    // 호두나무는 더 어둡게, 자작나무는 더 밝게
    const lum = ([r, g, b]: number[]) => 0.3 * r! + 0.59 * g! + 0.11 * b!;
    expect(lum(paintPixel(1, 154, 106, 60))).toBeLessThan(lum([154, 106, 60]));
    expect(lum(paintPixel(2, 154, 106, 60))).toBeGreaterThan(lum([154, 106, 60]));
    // 하늘빛은 파랑이 가장 셈, 벚꽃빛은 빨강이 가장 셈
    const sky = paintPixel(3, 154, 106, 60);
    expect(sky[2]).toBeGreaterThan(sky[0]);
    const pink = paintPixel(4, 154, 106, 60);
    expect(pink[0]).toBeGreaterThan(pink[1]);
    // 이끼빛은 초록이 가장 셈, 먹색은 아주 어둡게, 노을빛은 빨강 > 초록 > 파랑
    const moss = paintPixel(5, 154, 106, 60);
    expect(moss[1]).toBeGreaterThan(moss[0]);
    expect(lum(paintPixel(6, 154, 106, 60))).toBeLessThan(lum(paintPixel(1, 154, 106, 60)));
    const sunset = paintPixel(7, 154, 106, 60);
    expect(sunset[0]).toBeGreaterThan(sunset[1]);
    expect(sunset[1]).toBeGreaterThan(sunset[2]);
  });
});
