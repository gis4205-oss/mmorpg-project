// 가게 주인 인사 (shops.ts keeperGreeting): 열 때마다 돌아가며, 오늘의 귀한 것·날씨·시간·계절 말
import { describe, expect, it } from 'vitest';
import { SHOP_KEEPERS, keeperGreeting } from '../src/index.ts';

describe('가게 주인 인사', () => {
  it('주인마다 말이 있고, 열 때마다 돌아가며 같은 말이 다시 나옴', () => {
    for (const k of SHOP_KEEPERS) {
      const seen = new Set<string>();
      for (let n = 0; n < 6; n++) seen.add(keeperGreeting(k.id, { season: 'spring', hour: 12, n }));
      // 낮·맑음: 계절 한 줄 + 평소 말 둘
      expect(seen.size, k.id).toBe(3);
      for (const line of seen) expect(line.length, line).toBeLessThanOrEqual(40);
      expect(keeperGreeting(k.id, { season: 'spring', hour: 12, n: 0 })).toBe(
        keeperGreeting(k.id, { season: 'spring', hour: 12, n: 3 }),
      );
    }
  });

  it('오늘의 귀한 것이 있으면 첫 인사로 (조사도 맞춤), 비·눈·아침·저녁 말이 섞임', () => {
    expect(keeperGreeting('fish', { season: 'summer', hour: 12, bonusNames: ['도미'], n: 0 })).toBe(
      '오늘은 도미가 귀한 날이에요. 가져오면 더 쳐 줄게요!',
    );
    expect(
      keeperGreeting('produce', { season: 'autumn', hour: 12, bonusNames: ['감자'], n: 0 }),
    ).toContain('감자가');
    const rainy = new Set(
      [0, 1, 2, 3, 4].map((n) =>
        keeperGreeting('smith', { season: 'winter', hour: 7, weather: 'rain', n }),
      ),
    );
    expect(rainy.size).toBe(5);
    expect([...rainy].some((l) => l.includes('녹슬기'))).toBe(true);
    expect([...rainy].some((l) => l.includes('아침'))).toBe(true);
  });
});
