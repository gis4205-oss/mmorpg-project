// 움직임 줄이기: 날씨 파티클 양 배수
import { describe, expect, it } from 'vitest';
import { motion, precipFactor } from '../src/ui/motion.ts';

describe('움직임 줄이기', () => {
  it('켜면 날씨 파티클은 1/4, 끄면 그대로', () => {
    expect(precipFactor(true)).toBe(0.25);
    expect(precipFactor(false)).toBe(1);
  });

  it('브라우저가 아닌 곳에서는 꺼진 채로 시작하고, 바꾸면 알림', () => {
    expect(motion.reduced).toBe(false);
    let called = 0;
    const off = motion.onChange(() => called++);
    motion.set(true);
    expect(motion.reduced).toBe(true);
    expect(called).toBe(1);
    off();
    motion.set(false);
    expect(called).toBe(1);
  });
});
