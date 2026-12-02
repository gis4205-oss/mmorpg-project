import { describe, expect, it } from 'vitest';
import { countdownText, formatKst, parseWhen } from '../src/schedule.ts';

// 2026-12-02 10:00 한국 시각 = 01:00 UTC
const NOW = Date.UTC(2026, 11, 2, 1, 0);

describe('예약 시각', () => {
  it('"18:30"은 오늘 한국 시각, 지났으면 내일', () => {
    expect(formatKst(parseWhen('18:30', NOW)!)).toBe('12/2 18:30');
    expect(formatKst(parseWhen('9:15', NOW)!)).toBe('12/3 09:15');
    expect(parseWhen('10:00', NOW)! - NOW).toBe(86_400_000);
  });
  it('"10분"·"2시간"은 지금부터', () => {
    expect(parseWhen('10분', NOW)).toBe(NOW + 600_000);
    expect(parseWhen('2시간', NOW)).toBe(NOW + 7_200_000);
    expect(parseWhen('3m', NOW)).toBe(NOW + 180_000);
  });
  it('모르는 모양은 null', () => {
    for (const t of [undefined, '', '25:00', '12:60', '0분', '3일', '내일', '10'])
      expect(parseWhen(t, NOW), String(t)).toBeNull();
  });
  it('남은 시간 글', () => {
    expect(countdownText(252_000)).toBe('4:12');
    expect(countdownText(3_909_000)).toBe('1:05:09');
    expect(countdownText(-5)).toBe('0:00');
    expect(countdownText(400)).toBe('0:01');
  });
});
