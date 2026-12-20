// 평소 선물 (residents.ts giftTaste·giftReady)
import { describe, expect, it } from 'vitest';
import {
  GIFT_LIKE_POINTS,
  GIFT_LOVE_POINTS,
  RESIDENTS,
  cleanResidentBonds,
  giftPoints,
  giftReady,
  giftTaste,
  itemById,
} from '../src/index.ts';

describe('평소 선물', () => {
  it('주민마다 반응 셋과 별로인 것이 있고, 좋아하는 것·별로인 것은 선물할 수 있는 물건', () => {
    for (const r of RESIDENTS) {
      expect(r.giftLines.love && r.giftLines.like && r.giftLines.meh).toBeTruthy();
      expect(r.dislikes.length).toBeGreaterThan(0);
      for (const id of r.dislikes) {
        expect(itemById(id), id).toBeTruthy();
        expect(r.likes).not.toContain(id);
        expect(giftTaste(r, id)).toBe('meh');
      }
      for (const id of r.likes) expect(giftTaste(r, id)).toBe('love');
    }
  });
  it('도구·씨앗·가구·꽃다발·모르는 것은 평소 선물이 아님, 나머지는 보통', () => {
    const solip = RESIDENTS[0]!;
    expect(giftTaste(solip, 'hoe')).toBeNull();
    expect(giftTaste(solip, 'potato_seed')).toBeNull();
    expect(giftTaste(solip, 'bouquet_red')).toBeNull();
    expect(giftTaste(solip, 'nope')).toBeNull();
    // 귀속 물건 (편지로만 받는 새해 떡국)
    expect(itemById('tteokguk')?.bound).toBe(true);
    expect(giftTaste(solip, 'tteokguk')).toBeNull();
    expect(giftTaste(solip, undefined)).toBeNull();
    expect(giftTaste(solip, 'potato')).toBe('like');
    expect(giftTaste(solip, 'kimchi')).toBe('like');
    expect(giftPoints('love')).toBe(GIFT_LOVE_POINTS);
    expect(giftPoints('like')).toBe(GIFT_LIKE_POINTS);
    expect(giftPoints('meh')).toBe(0);
  });
  it('이 게임 날짜에 인사한 뒤, 아직 안 줬을 때만 (실제 날짜 talkDay와 따로)', () => {
    expect(giftReady(undefined, 50)).toBe(false);
    expect(giftReady({ points: 0, talkDay: 5, gifted: 0 }, 50)).toBe(false);
    expect(giftReady({ points: 0, talkDay: 5, gifted: 0, greetDay: 49 }, 50)).toBe(false);
    expect(giftReady({ points: 0, talkDay: 5, gifted: 0, greetDay: 50 }, 50)).toBe(true);
    expect(giftReady({ points: 0, talkDay: 5, gifted: 0, greetDay: 50, giftDay: 50 }, 50)).toBe(
      false,
    );
    expect(giftReady({ points: 0, talkDay: 5, gifted: 0, greetDay: 50, giftDay: 49 }, 50)).toBe(
      true,
    );
  });
  it('저장 값의 선물 날짜를 지킴', () => {
    const b = cleanResidentBonds({
      solip: { points: 10, talkDay: 1, gifted: 0, giftDay: 7, greetDay: 8 },
    });
    expect(b.solip?.giftDay).toBe(7);
    expect(b.solip?.greetDay).toBe(8);
    expect(
      cleanResidentBonds({ solip: { points: 0, giftDay: 'x' } }).solip?.giftDay,
    ).toBeUndefined();
  });
});
