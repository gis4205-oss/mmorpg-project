import { describe, expect, it } from 'vitest';
import { STICK_DEADZONE, stickMove } from '../src/ui/gamepad.ts';

describe('게임패드 스틱', () => {
  it('데드존 안은 가만히', () => {
    expect(stickMove(0.2, -0.2)).toEqual({ up: false, down: false, left: false, right: false });
    expect(Math.hypot(0.2, 0.2)).toBeLessThan(STICK_DEADZONE);
  });
  it('한쪽으로 기울이면 한 방향, 대각선은 두 방향', () => {
    expect(stickMove(0.9, 0.1)).toEqual({ up: false, down: false, left: false, right: true });
    expect(stickMove(0, -1)).toEqual({ up: true, down: false, left: false, right: false });
    expect(stickMove(-0.7, 0.7)).toEqual({ up: false, down: true, left: true, right: false });
  });
});
