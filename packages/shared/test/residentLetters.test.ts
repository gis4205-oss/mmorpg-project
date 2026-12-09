import { describe, expect, it } from 'vitest';
import {
  LETTER_EVERY_DAYS,
  MAIL_TEXT_MAX,
  RESIDENTS,
  RESIDENT_LETTERS,
  SEASONS,
  WEATHERS,
  letterDue,
  letterText,
  letterTopics,
  type ResidentBonds,
  REPLY_CHOICES,
  canReply,
  letterResident,
  letterSender,
} from '../src/index.ts';

const bond = (points: number) => ({ points, talkDay: -1, gifted: 0 });

describe('주민 편지', () => {
  it('주민 다섯 모두 편지 글이 있고, 어떤 조합이든 우편 글 한도 안', () => {
    for (const r of RESIDENTS) expect(RESIDENT_LETTERS[r.id]).toBeTruthy();
    for (const r of RESIDENTS)
      for (const season of SEASONS)
        for (const weather of WEATHERS)
          for (let day = 0; day < 12; day++) {
            const t = letterText(r.id, day, { season, weather, houseLevel: 2, fishKinds: 9 })!;
            expect(t.length).toBeLessThanOrEqual(MAIL_TEXT_MAX);
            expect(t.startsWith(RESIDENT_LETTERS[r.id]!.open)).toBe(true);
          }
    expect(
      letterText('nobody', 0, { season: 'spring', weather: 'sunny', houseLevel: 0, fishKinds: 0 }),
    ).toBeNull();
  });

  it('하트 3 이상 주민만, 사흘에 한 번, 친한 주민끼리 차례로', () => {
    const none: ResidentBonds = { solip: bond(299) };
    expect(letterDue(none, 0)).toBeNull();
    expect(letterDue(undefined, 0)).toBeNull();
    const two: ResidentBonds = { solip: bond(300), bori: bond(500), morak: bond(100) };
    expect(letterDue(two, 1)).toBeNull();
    expect(letterDue(two, 2)).toBeNull();
    const seen = [0, 1, 2, 3].map((k) => letterDue(two, k * LETTER_EVERY_DAYS));
    expect(seen).toEqual(['solip', 'bori', 'solip', 'bori']);
  });

  it('이야기는 상태에 맞는 것만 (맑으면 날씨 이야기 없음, 텐트면 집 이야기 없음)', () => {
    expect(
      letterTopics({ season: 'autumn', weather: 'sunny', houseLevel: 0, fishKinds: 0 }),
    ).toEqual(['season']);
    expect(
      letterTopics({ season: 'winter', weather: 'snow', houseLevel: 1, fishKinds: 5 }),
    ).toEqual(['season', 'weather', 'house', 'fish']);
    // 이야기가 계절뿐이면 그 계절 글
    const t = letterText('mulgyeol', 7, {
      season: 'autumn',
      weather: 'sunny',
      houseLevel: 0,
      fishKinds: 0,
    });
    expect(t).toContain(RESIDENT_LETTERS.mulgyeol!.season.autumn);
    // 같은 날·같은 상태면 같은 글
    const ctx = { season: 'winter', weather: 'snow', houseLevel: 2, fishKinds: 8 } as const;
    expect(letterText('neoul', 30, ctx)).toBe(letterText('neoul', 30, ctx));
  });
  it('답장: 주민 편지만, 답장한 편지보다 뒤의 편지만, 다음 편지 첫머리에 답', () => {
    expect(letterResident(letterSender('bori'))).toBe('bori');
    expect(letterResident('resident:nobody')).toBeNull();
    expect(letterResident('system')).toBeNull();
    expect(letterResident('3f2a-character-id')).toBeNull();
    expect(canReply(undefined, 1)).toBe(true);
    expect(canReply(7, 7)).toBe(false);
    expect(canReply(7, 6)).toBe(false);
    expect(canReply(7, 8)).toBe(true);
    const ctx = { season: 'spring', weather: 'sunny', houseLevel: 0, fishKinds: 0 } as const;
    const plain = letterText('morak', 3, ctx)!;
    REPLY_CHOICES.forEach((_, pick) => {
      const echo = RESIDENT_LETTERS.morak!.echo[pick]!;
      const t = letterText('morak', 3, ctx, pick)!;
      expect(t.startsWith(`${RESIDENT_LETTERS.morak!.open} ${echo} `)).toBe(true);
      expect(plain).not.toContain(echo);
    });
    // 주민마다 답이 셋 (REPLY_CHOICES와 같은 수)
    for (const l of Object.values(RESIDENT_LETTERS))
      expect(l.echo).toHaveLength(REPLY_CHOICES.length);
  });
});
