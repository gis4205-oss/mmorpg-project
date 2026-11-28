import { describe, expect, it } from 'vitest';
import { decodeInput, encodeInput, velocityFromInput, type MoveInput } from '../src/movement.ts';

const none: MoveInput = { up: false, down: false, left: false, right: false };

describe('velocityFromInput', () => {
  it('입력이 없으면 멈추고 방향은 유지', () => {
    expect(velocityFromInput(none, 80)).toEqual({ vx: 0, vy: 0, facing: null });
  });

  it('직선 이동', () => {
    expect(velocityFromInput({ ...none, right: true }, 80)).toEqual({
      vx: 80,
      vy: 0,
      facing: 'right',
    });
    expect(velocityFromInput({ ...none, up: true }, 80)).toEqual({ vx: 0, vy: -80, facing: 'up' });
  });

  it('대각선 속도는 직선과 같다', () => {
    for (const diag of [
      { up: true, left: true },
      { up: true, right: true },
      { down: true, left: true },
      { down: true, right: true },
    ]) {
      const { vx, vy } = velocityFromInput({ ...none, ...diag }, 80);
      expect(Math.hypot(vx, vy)).toBeCloseTo(80, 10);
    }
  });

  it('반대 방향을 같이 누르면 상쇄', () => {
    expect(velocityFromInput({ ...none, left: true, right: true }, 80).facing).toBeNull();
    const r = velocityFromInput({ up: true, down: true, left: true, right: false }, 80);
    expect(r).toEqual({ vx: -80, vy: 0, facing: 'left' });
  });
});

describe('encodeInput / decodeInput', () => {
  it('왕복하면 같은 값', () => {
    for (let bits = 0; bits < 16; bits++) expect(encodeInput(decodeInput(bits))).toBe(bits);
  });
});
