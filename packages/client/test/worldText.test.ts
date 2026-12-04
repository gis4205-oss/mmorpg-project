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

describe('작은 창(1배)에서도 월드 글자 11px 이상', () => {
  it('1배: 이름 12 · 작은 글자 11, 2배 이상은 그대로', async () => {
    const { worldTextPx } = await import('../src/world/worldText.ts');
    expect(worldTextPx('name', false, 1)).toBe(12);
    expect(worldTextPx('small', false, 1)).toBe(11);
    expect(worldTextPx('name', true, 1)).toBe(12);
    expect(worldTextPx('name', false, 2)).toBe(8);
    expect(worldTextPx('small', true, 3)).toBe(9);
  });

  it('배율이 바뀌면 이미 있는 글자도 바꿈 (종류는 크기로 가림)', async () => {
    const { textSize } = await import('../src/ui/textSize.ts');
    textSize.set(false);
    const { setWorldTextZoom, resizeWorldTexts, worldTextSize } =
      await import('../src/world/worldText.ts');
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
    const name = fake('8px');
    const bubble = fake('7px');
    setWorldTextZoom(1);
    resizeWorldTexts([name, bubble] as never);
    expect(worldTextSize('name')).toBe('12px');
    expect([name.style.fontSize, bubble.style.fontSize]).toEqual(['12px', '11px']);
    setWorldTextZoom(2);
    resizeWorldTexts([name, bubble] as never);
    expect([name.style.fontSize, bubble.style.fontSize]).toEqual(['8px', '7px']);
  });
});
