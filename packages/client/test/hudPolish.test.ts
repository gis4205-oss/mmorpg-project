// 화면 꾸밈 (4단계): 맵 이름 띠 아래 줄, 하루 시계 해·달 자리, 골드 바뀐 양 글
import { describe, expect, it } from 'vitest';
import { bannerSub } from '../src/ui/mapBanner.ts';
import { dialState } from '../src/ui/dayDial.ts';
import { goldDeltaText } from '../src/ui/inventory.ts';

describe('맵 이름 띠', () => {
  it('아래 줄: 계절·날짜·날씨, 모르는 날씨는 날짜만', () => {
    expect(bannerSub('spring', 6, 'sunny')).toBe('봄 6일 · 맑음');
    expect(bannerSub('winter', 22, 'snow')).toMatch(/^겨울 22일 · /);
    expect(bannerSub('autumn', 1)).toBe('가을 1일');
    expect(bannerSub('summer', 3, 'toString')).toBe('여름 3일');
  });
});

describe('하루 시계', () => {
  it('06시에 해가 왼쪽 끝에서 떠서 20시 전에 오른쪽 끝으로, 13시는 가운데', () => {
    expect(dialState(6, 0)).toMatchObject({ body: 'sun', t: 0, stars: false });
    expect(dialState(13, 0).t).toBeCloseTo(0.5);
    expect(dialState(19, 59).t).toBeGreaterThan(0.99);
  });

  it('20시부터 다음 날 06시 전까지는 달과 별, 01시는 가운데', () => {
    expect(dialState(20, 0)).toMatchObject({ body: 'moon', t: 0, stars: true });
    expect(dialState(1, 0).t).toBeCloseTo(0.5);
    expect(dialState(5, 59).t).toBeGreaterThan(0.99);
    expect(dialState(5, 59).t).toBeLessThan(1);
  });

  it('하늘색: 새벽·낮·노을이 다름', () => {
    const dawn = dialState(6, 30).sky;
    const noon = dialState(12, 0).sky;
    const dusk = dialState(18, 0).sky;
    expect(new Set([dawn, noon, dusk]).size).toBe(3);
  });
});

describe('골드 바뀐 양', () => {
  it('늘면 +, 줄면 긴 줄표, 천 단위 쉼표', () => {
    expect(goldDeltaText(120)).toBe('+120G');
    expect(goldDeltaText(-50)).toBe('−50G');
    expect(goldDeltaText(1200)).toBe('+1,200G');
  });
});
