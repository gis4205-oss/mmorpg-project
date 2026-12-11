import { describe, expect, it } from 'vitest';
import {
  LETTER_ALBUM_MAX,
  LETTER_KEEP_MAX,
  LETTER_TITLE,
  LETTER_WRITERS,
  allLettersFrom,
  emptySkills,
  playerTitle,
  toggleLetterKeep,
  addLetterNote,
  cleanCollection,
  cleanLetterNotes,
  letterNote,
  letterNoteText,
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
  REPLY_PICKS,
  REPLY_SEASON,
  REPLY_GIFTS,
  replyChoices,
  replyGiftFor,
  isReplyPick,
  cleanResidentBonds,
  itemById,
  LETTER_STICKERS,
  LETTER_STICKER_MAX,
  LETTER_BOOK_STYLE,
  unlockSticker,
  allStickers,
  coverProblem,
  cleanStickers,
  cleanCover,
  houseStyleById,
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
            // 답과 선물 줄이 붙어도 한도 안
            for (let pick = 0; pick < REPLY_PICKS; pick++) {
              const g = letterText(
                r.id,
                day,
                { season, weather, houseLevel: 2, fishKinds: 9 },
                pick,
                REPLY_GIFTS[r.id],
              )!;
              expect(g.length, `${r.id} ${season} ${weather} ${pick}`).toBeLessThanOrEqual(
                MAIL_TEXT_MAX,
              );
            }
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
    replyChoices('spring').forEach((_, pick) => {
      const echo = RESIDENT_LETTERS.morak!.echo[pick]!;
      const t = letterText('morak', 3, ctx, pick)!;
      expect(t.startsWith(`${RESIDENT_LETTERS.morak!.open} ${echo} `)).toBe(true);
      expect(plain).not.toContain(echo);
    });
    // 주민마다 답이 넷 (REPLY_CHOICES + 계절 인사)
    for (const l of Object.values(RESIDENT_LETTERS)) expect(l.echo).toHaveLength(REPLY_PICKS);
  });

  it('넷째 답장은 계절 인사, 계절을 모르면 셋만', () => {
    expect(replyChoices(null)).toEqual([...REPLY_CHOICES]);
    expect(replyChoices('winter')).toEqual([...REPLY_CHOICES, REPLY_SEASON.winter]);
    for (const season of SEASONS) expect(replyChoices(season)).toHaveLength(REPLY_PICKS);
    expect(isReplyPick(0)).toBe(true);
    expect(isReplyPick(REPLY_PICKS - 1)).toBe(true);
    expect(isReplyPick(REPLY_PICKS)).toBe(false);
    expect(isReplyPick(-1)).toBe(false);
    expect(isReplyPick(1.5)).toBe(false);
    expect(isReplyPick('1')).toBe(false);
    // 답장 번호는 읽을 때도 그 범위만
    expect(cleanResidentBonds({ bori: { ...bond(10), replyPick: 3 } }).bori?.replyPick).toBe(3);
    expect(
      cleanResidentBonds({ bori: { ...bond(10), replyPick: 4 } }).bori?.replyPick,
    ).toBeUndefined();
  });

  it('하트 5 주민은 답장을 받은 다음 편지에 작은 선물 (값싼 것, 하트가 모자라거나 답장이 없으면 없음)', () => {
    for (const r of RESIDENTS) {
      const g = REPLY_GIFTS[r.id]!;
      expect(g, r.id).toBeTruthy();
      const item = itemById(g.itemId)!;
      expect(item, g.itemId).toBeTruthy();
      expect((item.sellPrice ?? 0) * g.quantity).toBeLessThanOrEqual(60);
      expect(g.quantity).toBeLessThanOrEqual(item.stack);
    }
    expect(replyGiftFor('bori', 5, 0)).toBe(REPLY_GIFTS.bori);
    expect(replyGiftFor('bori', 4, 0)).toBeNull();
    expect(replyGiftFor('bori', 5, undefined)).toBeNull();
    expect(replyGiftFor('nobody', 5, 0)).toBeNull();
    const ctx = { season: 'autumn', weather: 'sunny', houseLevel: 0, fishKinds: 0 } as const;
    const t = letterText('bori', 6, ctx, 3, REPLY_GIFTS.bori)!;
    expect(t).toContain(RESIDENT_LETTERS.bori!.echo[3]!);
    expect(t.endsWith(`${REPLY_GIFTS.bori!.line} ${RESIDENT_LETTERS.bori!.close}`)).toBe(true);
  });
});

describe('편지 모음첩', () => {
  const ctx = { season: 'autumn' as const, weather: 'rain' as const, houseLevel: 2, fishKinds: 7 };
  it('남긴 재료로 보낸 때와 같은 글 (답장·선물 포함)', () => {
    const plain = letterNote('solip', 30, ctx);
    expect(letterNoteText(plain)).toBe(letterText('solip', 30, ctx));
    const gift = REPLY_GIFTS.bori!;
    const rich = letterNote('bori', 33, ctx, 3, gift);
    expect(rich).toMatchObject({ p: 3, g: true });
    expect(letterNoteText(rich)).toBe(letterText('bori', 33, ctx, 3, gift));
  });
  it('같은 날은 하나, 날짜 차례, 최근 LETTER_ALBUM_MAX통', () => {
    let list = addLetterNote(undefined, letterNote('solip', 9, ctx));
    list = addLetterNote(list, letterNote('bori', 3, ctx));
    list = addLetterNote(list, letterNote('morak', 9, ctx));
    expect(list.map((n) => [n.r, n.d])).toEqual([
      ['bori', 3],
      ['morak', 9],
    ]);
    for (let d = 0; d < LETTER_ALBUM_MAX + 10; d++)
      list = addLetterNote(list, letterNote('solip', d * 3, ctx));
    expect(list).toHaveLength(LETTER_ALBUM_MAX);
    expect(list[0]!.d).toBe(30);
  });
  it('DB 값 정리: 모르는 주민·이상한 값은 버리고 도감에 남김', () => {
    const good = letterNote('neoul', 12, ctx, 1);
    expect(
      cleanLetterNotes([
        good,
        { ...good, r: 'nobody' },
        { ...good, w: 'storm' },
        { ...good, d: -1 },
        'x',
      ]),
    ).toEqual([good]);
    expect(cleanLetterNotes([{ ...good, p: 9, g: 'yes' }])).toEqual([
      { r: 'neoul', d: 12, s: 'autumn', w: 'rain', h: 2, f: 7 },
    ]);
    expect(cleanLetterNotes('nope')).toBeUndefined();
    expect(cleanCollection({ found: {}, letters: [good] }).letters).toEqual([good]);
  });
  it('아끼는 편지 ★: 다섯 통까지, 가득 차도 남고 같은 날 편지는 ★를 이어받음, 없는 편지는 안 됨', () => {
    let list: ReturnType<typeof addLetterNote> = [];
    for (let d = 0; d < LETTER_ALBUM_MAX; d++)
      list = addLetterNote(list, letterNote('solip', d, ctx));
    for (let d = 0; d < LETTER_KEEP_MAX; d++) {
      const r = toggleLetterKeep(list, d);
      if ('problem' in r) throw new Error(r.problem);
      expect(r.kept).toBe(true);
      list = r.list;
    }
    const full = toggleLetterKeep(list, LETTER_KEEP_MAX);
    expect('problem' in full && full.problem).toContain(`${LETTER_KEEP_MAX}통까지`);
    expect('problem' in toggleLetterKeep(list, 999)).toBe(true);
    // 끄면 다시 켤 자리가 생김
    const off = toggleLetterKeep(list, 0);
    expect('problem' in off ? null : off.kept).toBe(false);
    // 같은 날 편지를 다시 받아도 ★는 그대로
    list = addLetterNote(list, letterNote('bori', 1, ctx));
    expect(list.find((n) => n.d === 1)).toMatchObject({ r: 'bori', k: true });
    // 새 편지가 많이 와도 ★ 다섯 통(0~4일)은 남고, ★ 없는 오래된 편지부터 빠짐
    for (let d = 100; d < 100 + LETTER_ALBUM_MAX; d++)
      list = addLetterNote(list, letterNote('morak', d, ctx));
    expect(list).toHaveLength(LETTER_ALBUM_MAX);
    expect(list.filter((n) => n.k).map((n) => n.d)).toEqual([0, 1, 2, 3, 4]);
    expect(list.slice(0, 5).every((n) => n.k)).toBe(true);
    // DB 정리: ★는 다섯 통까지만
    const many = Array.from({ length: 8 }, (_, d) => ({ ...letterNote('neoul', d, ctx), k: true }));
    expect(cleanLetterNotes(many)!.filter((n) => n.k)).toHaveLength(LETTER_KEEP_MAX);
  });
  it('모든 주민의 편지가 모음첩에 있으면 칭호 "편지 친구" (숙련도 칭호가 먼저)', () => {
    const notes = LETTER_WRITERS.map((r, i) => letterNote(r, i, ctx));
    expect(allLettersFrom(notes)).toBe(true);
    expect(allLettersFrom(notes.slice(1))).toBe(false);
    expect(allLettersFrom(undefined)).toBe(false);
    expect(playerTitle(emptySkills(), undefined, undefined, undefined, notes)).toBe(LETTER_TITLE);
    expect(playerTitle(emptySkills(), undefined, undefined, undefined, notes.slice(1))).toBe('');
  });
  it('모음첩 꾸미기: 스티커는 편지 쓰는 주민마다 한 번, 표지는 모은 편지 수, 스티커는 가진 것 셋까지', () => {
    expect(Object.keys(LETTER_STICKERS).sort()).toEqual([...LETTER_WRITERS].sort());
    expect(unlockSticker(undefined, 'bori')).toEqual(['bori']);
    expect(unlockSticker(['bori'], 'bori')).toBeNull();
    expect(unlockSticker(['bori'], 'nobody')).toBeNull();
    expect(allStickers(['bori'])).toBe(false);
    expect(allStickers([...LETTER_WRITERS])).toBe(true);
    const ctx = { season: 'spring', weather: 'sunny', houseLevel: 0, fishKinds: 0 } as const;
    const notes = (n: number) =>
      Array.from({ length: n }, (_, i) => letterNote('bori', i + 1, ctx));
    const have = ['bori', 'solip', 'morak', 'neoul'];
    expect(coverProblem(notes(0), have, { c: 0, s: [] })).toBeNull();
    expect(coverProblem(notes(9), have, { c: 1, s: [] })).toContain('10통');
    expect(coverProblem(notes(10), have, { c: 1, s: ['bori', 'solip', 'morak'] })).toBeNull();
    expect(
      coverProblem(notes(10), have, { c: 1, s: ['bori', 'solip', 'morak', 'neoul'] }),
    ).toContain(`${LETTER_STICKER_MAX}개까지`);
    expect(coverProblem(notes(10), have, { c: 0, s: ['bori', 'bori'] })).toContain('하나만');
    expect(coverProblem(notes(10), have, { c: 0, s: ['mulgyeol'] })).toContain('없는 스티커');
    expect(coverProblem(notes(10), have, { c: 9, s: [] })).toContain('잘못된');
    expect(coverProblem(notes(10), have, { c: 0.5, s: [] })).toContain('잘못된');
    expect(coverProblem(notes(10), have, null)).toContain('잘못된');
    expect(coverProblem(notes(10), have, { c: 0, s: [1] })).toContain('없는 스티커');
  });
  it('모음첩 꾸미기 저장 값 고치기: 모르는 주민·가지지 않은 스티커는 버리고, 예전에 ★한 편지의 스티커는 채움', () => {
    expect(cleanStickers(['bori', 'bori', 'x', 3])).toEqual(['bori']);
    expect(cleanStickers('bori')).toBeUndefined();
    expect(cleanCover({ c: 2, s: ['bori', 'solip'] }, ['bori'])).toEqual({ c: 2, s: ['bori'] });
    expect(cleanCover({ c: 99, s: [] }, ['bori'])).toBeUndefined();
    const ctx = { season: 'spring', weather: 'sunny', houseLevel: 0, fishKinds: 0 } as const;
    const c = cleanCollection({
      found: {},
      rewarded: 0,
      letters: [{ ...letterNote('morak', 1, ctx), k: true }, letterNote('bori', 2, ctx)],
      stickers: ['solip'],
      cover: { c: 0, s: ['solip', 'morak', 'bori'] },
    });
    expect(c.stickers).toEqual(['solip', 'morak']);
    expect(c.cover).toEqual({ c: 0, s: ['solip', 'morak'] });
    expect(houseStyleById(LETTER_BOOK_STYLE)?.part).toBe('wall');
  });
});
