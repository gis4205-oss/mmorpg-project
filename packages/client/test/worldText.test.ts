import { describe, expect, it } from 'vitest';
import { textResolution } from '../src/world/worldText.ts';

describe('월드 글자 해상도', () => {
  it('화면 배율과 같게 (소수 배율은 올림, 최소 1)', () => {
    expect(textResolution(2)).toBe(2);
    expect(textResolution(3)).toBe(3);
    expect(textResolution(4.5)).toBe(5);
    expect(textResolution(0.5)).toBe(1);
  });
});
