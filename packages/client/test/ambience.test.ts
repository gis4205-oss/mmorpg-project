// 화면 효과: 시간대 색, 불빛 밝기, 날씨 파티클 고르기 — docs/ART_STYLE.md
import { describe, expect, it } from 'vitest';
import { lightLevel, precipFor, skyTint } from '../src/world/ambience.ts';

describe('화면 효과', () => {
  it('낮에는 색이 없고, 밤에는 남색으로 가장 진함', () => {
    expect(skyTint(12, 0).alpha).toBe(0);
    expect(skyTint(23, 0)).toEqual({ color: 0x0b1030, alpha: 0.45 });
    expect(skyTint(2, 30)).toEqual({ color: 0x0b1030, alpha: 0.45 });
  });

  it('노을·새벽은 따뜻하거나 보랏빛이고, 시각에 따라 이어짐', () => {
    const dusk = skyTint(18, 0);
    expect(dusk.color).toBe(0xff7a3a);
    expect(dusk.alpha).toBeCloseTo(0.2);
    // 해 질 녘에서 밤까지 진하기가 점점 커짐
    const a = [17, 18, 19, 20, 21].map((h) => skyTint(h, 0).alpha);
    for (let i = 1; i < a.length; i++) expect(a[i]!).toBeGreaterThanOrEqual(a[i - 1]!);
    // 진하기 0인 지점의 색이 섞여 들지 않음 (아침 7시는 주황 그대로 옅어짐)
    expect(skyTint(7, 0).color).toBe(0xffa060);
  });

  it('불빛은 저녁에 켜져 밤새 켜지고 아침에 꺼짐', () => {
    expect(lightLevel(12, 0)).toBe(0);
    expect(lightLevel(18, 30)).toBeCloseTo(0.5);
    expect(lightLevel(22, 0)).toBe(1);
    expect(lightLevel(3, 0)).toBe(1);
    expect(lightLevel(7, 0)).toBe(0);
  });

  it('날씨·계절에 맞는 파티클', () => {
    expect(precipFor('sunny', 'summer')).toBeNull();
    expect(precipFor('rain', 'spring')).toBe('rain');
    expect(precipFor('wind', 'spring')).toBe('petal');
    expect(precipFor('wind', 'summer')).toBe('leaf');
    expect(precipFor('wind', 'autumn')).toBe('fallLeaf');
    expect(precipFor('wind', 'winter')).toBe('snow');
    expect(precipFor(undefined, 'winter')).toBeNull();
  });
});
