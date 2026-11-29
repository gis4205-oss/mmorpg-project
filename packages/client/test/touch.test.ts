import { describe, expect, it } from 'vitest';
import { stickToInput } from '../src/ui/touch.ts';

const dirs = (dx: number, dy: number) =>
  Object.entries(stickToInput(dx, dy))
    .filter(([, on]) => on)
    .map(([k]) => k)
    .sort();

describe('조이스틱 → 방향키', () => {
  it('가운데 근처는 멈춤', () => {
    expect(dirs(0, 0)).toEqual([]);
    expect(dirs(0.2, -0.1)).toEqual([]);
  });

  it('네 방향과 대각선 (8방향)', () => {
    expect(dirs(0, -1)).toEqual(['up']);
    expect(dirs(1, 0)).toEqual(['right']);
    expect(dirs(0, 0.8)).toEqual(['down']);
    expect(dirs(-0.6, 0)).toEqual(['left']);
    expect(dirs(0.7, -0.7)).toEqual(['right', 'up']);
    expect(dirs(-0.5, 0.5)).toEqual(['down', 'left']);
    // 거의 위쪽이면 위만
    expect(dirs(0.3, -0.95)).toEqual(['up']);
  });
});
