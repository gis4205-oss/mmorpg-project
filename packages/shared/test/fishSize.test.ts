import { describe, expect, it } from 'vitest';
import {
  FISH,
  cleanCollection,
  emptyCollection,
  fishSize,
  recordSize,
  sizeLabel,
} from '../src/index.ts';

describe('물고기 크기', () => {
  it('모든 물고기에 크기 범위가 있음 (작은 값 < 큰 값)', () => {
    for (const f of FISH) {
      expect(f.size[0], f.id).toBeGreaterThan(0);
      expect(f.size[1], f.id).toBeGreaterThan(f.size[0]);
    }
  });

  it('크기는 범위 안, 0.1cm 단위, 큰 쪽이 드묾', () => {
    const [lo, hi] = FISH.find((f) => f.id === 'crucian')!.size;
    expect(fishSize('crucian', 0)).toBe(lo);
    expect(fishSize('crucian', 1)).toBe(hi);
    expect(fishSize('crucian', 0.5)).toBeLessThan((lo + hi) / 2);
    const v = fishSize('crucian', 0.37);
    expect(Math.round(v * 10) / 10).toBe(v);
    expect(fishSize('nope', 0.5)).toBe(0);
    expect(sizeLabel(23.4)).toBe('23.4cm');
    expect(sizeLabel(10)).toBe('10.0cm');
  });

  it('기록은 더 클 때만 바뀜', () => {
    const c = emptyCollection();
    expect(recordSize(c, 'crucian', 20)).toBe(true);
    expect(recordSize(c, 'crucian', 18)).toBe(false);
    expect(recordSize(c, 'crucian', 20)).toBe(false);
    expect(recordSize(c, 'crucian', 25.5)).toBe(true);
    expect(c.sizes).toEqual({ crucian: 25.5 });
    expect(recordSize(c, 'hoe', 30)).toBe(false);
  });

  it('cleanCollection은 올바른 기록만 남김', () => {
    const c = cleanCollection({
      found: {},
      rewarded: 0,
      sizes: { crucian: 21.5, hoe: 3, carp: 'x', loach: -1 },
    });
    expect(c.sizes).toEqual({ crucian: 21.5 });
  });
});
