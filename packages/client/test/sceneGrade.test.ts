import { describe, expect, it } from 'vitest';
import {
  CAVE_GRADE,
  HOUSE_GRADE,
  NO_GRADE,
  outdoorGrade,
  sceneGrade,
} from '../src/world/sceneGrade.ts';

describe('장면 색감 (sceneGrade)', () => {
  it('끔이면 아무것도 바꾸지 않음', () => {
    expect(sceneGrade(12, 0, 'town', 'sunny', 'off')).toBe(NO_GRADE);
  });

  it('바깥은 위아래 흐림, 집 안·동굴은 없음', () => {
    expect(sceneGrade(12, 0, 'town', 'sunny', 'full').tilt).toBe(1);
    expect(sceneGrade(12, 0, 'house', 'sunny', 'full')).toEqual(HOUSE_GRADE);
    expect(sceneGrade(3, 0, 'cave', undefined, 'full')).toEqual(CAVE_GRADE);
    expect(HOUSE_GRADE.tilt).toBe(0);
    expect(CAVE_GRADE.tilt).toBe(0);
  });

  it('가볍게: 흐림·번짐 없이 색감·가장자리만', () => {
    const g = sceneGrade(18, 0, 'town', 'sunny', 'light');
    expect(g.tilt).toBe(0);
    expect(g.bloom).toBe(0);
    expect(g.sat).toBeGreaterThan(1);
    expect(g.vignette).toBeGreaterThan(0);
  });

  it('해 질 녘은 따뜻하게(빨강 > 파랑), 밤은 불빛 번짐이 낮보다 셈', () => {
    const golden = outdoorGrade(17, 45);
    expect(golden.r).toBeGreaterThan(golden.b);
    expect(outdoorGrade(23, 0).bloom).toBeGreaterThan(outdoorGrade(12, 0).bloom);
  });

  it('시각 사이는 고르게 섞이고, 하루 끝과 시작이 이어짐', () => {
    const a = outdoorGrade(16, 0);
    const b = outdoorGrade(17, 45);
    const mid = outdoorGrade(16, 52.5);
    expect(mid.r).toBeCloseTo((a.r + b.r) / 2, 5);
    expect(outdoorGrade(0, 0)).toEqual(outdoorGrade(24, 0));
    expect(outdoorGrade(-1, 0)).toEqual(outdoorGrade(23, 0));
  });

  it('비·눈 오는 날은 채도·번짐을 낮춤 (집 안은 그대로)', () => {
    const sunny = sceneGrade(12, 0, 'town', 'sunny', 'full');
    const rain = sceneGrade(12, 0, 'town', 'rain', 'full');
    expect(rain.sat).toBeLessThan(sunny.sat);
    expect(rain.bloom).toBeLessThan(sunny.bloom);
    expect(sceneGrade(12, 0, 'house', 'rain', 'full')).toEqual(HOUSE_GRADE);
  });
});
