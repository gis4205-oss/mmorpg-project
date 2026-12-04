// 등대 빛줄기: 9초에 한 바퀴, 움직임 줄이기면 멈춤
import { describe, expect, it } from 'vitest';
import { beamAngle } from '../src/world/lighthouseView.ts';

describe('lighthouseView', () => {
  it('빛줄기 각도: 시간에 따라 한 바퀴, 움직임 줄이기면 0', () => {
    expect(beamAngle(0, false)).toBe(0);
    expect(beamAngle(4500, false)).toBeCloseTo(Math.PI);
    expect(beamAngle(9000, false)).toBeCloseTo(0);
    expect(beamAngle(4500, true)).toBe(0);
  });
});
