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

describe('글자 크게', () => {
  it('보통 ↔ 크게: 크기가 바뀌고, 이미 있는 월드 글자도 바꿈 (다른 글자는 그대로)', async () => {
    const { textSize } = await import('../src/ui/textSize.ts');
    const { worldTextSize, resizeWorldTexts } = await import('../src/world/worldText.ts');
    const fake = (size: string) => {
      const t = {
        type: 'Text',
        style: { fontSize: size },
        setFontSize(v: string) {
          t.style.fontSize = v;
          return t;
        },
      };
      return t;
    };
    expect(worldTextSize('name')).toBe('8px');
    const name = fake('8px');
    const bubble = fake('7px');
    const heart = fake('15px');
    textSize.set(true);
    resizeWorldTexts([name, bubble, heart] as never);
    expect(worldTextSize('name')).toBe('10px');
    expect([name.style.fontSize, bubble.style.fontSize, heart.style.fontSize]).toEqual([
      '10px',
      '9px',
      '15px',
    ]);
    textSize.set(false);
    resizeWorldTexts([name, bubble] as never);
    expect([name.style.fontSize, bubble.style.fontSize]).toEqual(['8px', '7px']);
  });
});
