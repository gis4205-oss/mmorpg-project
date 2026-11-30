import { describe, expect, it } from 'vitest';
import {
  POINTS_PER_HEART,
  REQUESTERS,
  RESIDENTS,
  RESIDENT_MAX_HEARTS,
  addPoints,
  cleanResidentBonds,
  decodeOutfit,
  encodeOutfit,
  giftDue,
  itemById,
  residentHearts,
  residentLine,
  residentOfKind,
} from '../src/index.ts';

const solip = RESIDENTS[0]!;

describe('주민과 친해지기', () => {
  it('주민마다 부탁하는 사람과 같고, 옷·선물이 맞음', () => {
    for (const r of RESIDENTS) {
      expect(REQUESTERS[r.requestKind]).toBe(r.name);
      expect(residentOfKind(r.requestKind)).toBe(r);
      expect(decodeOutfit(encodeOutfit(r.outfit))).toEqual(r.outfit);
      for (const g of r.gifts) expect(itemById(g.itemId), g.itemId).toBeDefined();
    }
  });

  it('친밀도 100마다 하트, 최대 5하트에서 멈춤', () => {
    expect(residentHearts(99)).toBe(0);
    expect(residentHearts(100)).toBe(1);
    let b = addPoints(undefined, POINTS_PER_HEART * 9);
    expect(residentHearts(b.points)).toBe(RESIDENT_MAX_HEARTS);
    b = addPoints(b, 50);
    expect(b.points).toBe(POINTS_PER_HEART * RESIDENT_MAX_HEARTS);
  });

  it('하트가 오르면 그 하트의 선물, 받으면 다음 하트까지 없음', () => {
    expect(giftDue(solip, { points: 90, talkDay: 0, gifted: 0 })).toBeNull();
    expect(giftDue(solip, { points: 210, talkDay: 0, gifted: 0 })).toEqual(solip.gifts[0]);
    expect(giftDue(solip, { points: 210, talkDay: 0, gifted: 1 })).toEqual(solip.gifts[1]);
    expect(giftDue(solip, { points: 210, talkDay: 0, gifted: 2 })).toBeNull();
  });

  it('같은 날·같은 친밀도면 같은 말, 비 오는 날 말이 섞임', () => {
    const b = { points: 0, talkDay: 3, gifted: 0 };
    expect(residentLine(solip, b, 5, 'spring', 'sunny')).toBe(
      residentLine(solip, b, 5, 'spring', 'sunny'),
    );
    const lines = new Set(
      Array.from({ length: 40 }, (_, d) => residentLine(solip, b, d, 'spring', 'rain')),
    );
    expect(lines.has(solip.wetLine)).toBe(true);
  });

  it('DB 값 정리', () => {
    expect(
      cleanResidentBonds({
        solip: { points: 999, talkDay: 4, gifted: 9 },
        nobody: { points: 1 },
        bori: 'x',
      }),
    ).toEqual({ solip: { points: 500, talkDay: 4, gifted: 5 } });
  });
});
