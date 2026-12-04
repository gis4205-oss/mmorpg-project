// 낚시 손맛 (world/fishingFx.ts): 입질 전 톡톡은 입질보다 먼저, 너무 이르지 않게
import { describe, expect, it } from 'vitest';
import { nibbleTimes } from '../src/world/fishingFx.ts';

describe('낚시 손맛', () => {
  it('입질 전 톡톡: 기다림이 길면 둘, 짧으면 하나 또는 없음, 모두 입질 전·던진 뒤 0.4초 넘어서', () => {
    for (let seed = 0; seed < 50; seed++)
      for (const bite of [800, 1500, 2000, 3000, 6000]) {
        const t = nibbleTimes(bite, seed);
        for (const ms of t) {
          expect(ms).toBeGreaterThan(400);
          expect(ms).toBeLessThan(bite - 500);
        }
        expect(t).toEqual([...t].sort((a, b) => a - b));
      }
    expect(nibbleTimes(800, 1)).toEqual([]);
    expect(nibbleTimes(6000, 7)).toHaveLength(2);
  });
});
