// 하늘 일: 비 갠 다음 날 무지개, 맑은 날 가끔 안개 (그림·말·알림만)
import { describe, expect, it } from 'vitest';
import {
  FOG_CHANCE,
  RESIDENTS,
  baseWeather,
  morningNotice,
  residentLine,
  skyEvent,
  skyNotice,
  skyStrength,
} from '../src/index.ts';

describe('sky', () => {
  it('어제 비, 오늘 맑음·바람이면 무지개 (오늘 비·눈이면 없음)', () => {
    expect(skyEvent(10, 'sunny', 'rain')).toBe('rainbow');
    expect(skyEvent(10, 'wind', 'rain')).toBe('rainbow');
    expect(skyEvent(10, 'rain', 'rain')).not.toBe('rainbow');
    expect(skyEvent(10, 'snow', 'rain')).toBe('');
    expect(skyEvent(0, 'sunny', 'rain')).toBe('');
  });

  it('안개는 맑은 날에만, 다섯 날에 하루쯤', () => {
    const days = Array.from({ length: 2000 }, (_, i) => i + 1);
    const fog = days.filter((d) => skyEvent(d, 'sunny', 'sunny') === 'fog').length / days.length;
    expect(Math.abs(fog - FOG_CHANCE)).toBeLessThan(0.04);
    for (const w of ['rain', 'wind', 'snow'] as const)
      expect(days.some((d) => skyEvent(d, w, 'sunny') === 'fog')).toBe(false);
  });

  it('실제 날씨로 한 해에 무지개가 여러 번 (겨울은 비가 없어 없음)', () => {
    let rainbow = 0;
    for (let d = 1; d <= 112; d++)
      if (skyEvent(d, baseWeather(d), baseWeather(d - 1)) === 'rainbow') rainbow++;
    expect(rainbow).toBeGreaterThan(5);
    expect(rainbow).toBeLessThan(40);
  });

  it('보이는 시간: 무지개 7~11시, 안개 6~9시 (서서히)', () => {
    expect(skyStrength('rainbow', 6, 59)).toBe(0);
    expect(skyStrength('rainbow', 8)).toBe(1);
    expect(skyStrength('rainbow', 10)).toBeGreaterThan(0);
    expect(skyStrength('rainbow', 10)).toBeLessThan(1);
    expect(skyStrength('rainbow', 11)).toBe(0);
    expect(skyStrength('fog', 6)).toBe(1);
    expect(skyStrength('fog', 8)).toBeLessThan(1);
    expect(skyStrength('fog', 9)).toBe(0);
    expect(skyStrength('', 8)).toBe(0);
  });

  it('아침 알림에 한 줄, 주민마다 무지개·안개 말', () => {
    expect(morningNotice('sunny', 'spring', 'rain', 'rainbow')).toContain(skyNotice('rainbow'));
    expect(morningNotice('sunny', 'spring', 'rain', 'fog')).toContain('안개');
    expect(morningNotice('sunny', 'spring')).not.toContain('무지개');
    for (const r of RESIDENTS) {
      expect(r.rainbowLine, r.id).toBeTruthy();
      expect(r.fogLine, r.id).toBeTruthy();
      const seen = (sky: string) =>
        Array.from({ length: 60 }, (_, d) =>
          residentLine(r, undefined, d, 'spring', 'sunny', 8, sky),
        );
      expect(seen('rainbow'), r.id).toContain(r.rainbowLine);
      expect(seen('fog'), r.id).toContain(r.fogLine);
      expect(seen(''), r.id).not.toContain(r.rainbowLine);
    }
  });
});
