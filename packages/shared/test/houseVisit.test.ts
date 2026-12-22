import { describe, expect, it } from 'vitest';
import {
  GUEST_NOTE_MAX,
  GUESTBOOK_SHOW,
  cleanGuestNote,
  countLikes,
  guestProblem,
  guestbookView,
  replyAfter,
  replyProblem,
  visitsView,
} from '../src/index.ts';

describe('집 방명록 규칙', () => {
  it('한마디는 한 줄로, 금칙어 가림, 길이 제한', () => {
    expect(cleanGuestNote('  안녕\n하세요​  ')).toBe('안녕 하세요');
    expect(cleanGuestNote('시발 멋져요')).toBe('** 멋져요');
    expect(cleanGuestNote('시\u2060발 \u2067멋져요\u2069')).toBe('*** 멋져요');
    expect(cleanGuestNote('가'.repeat(100))).toHaveLength(GUEST_NOTE_MAX);
    expect(cleanGuestNote(3)).toBe('');
  });

  it('손님만, 집 안에서만', () => {
    expect(guestProblem({ inHouse: true, isOwner: false })).toBeNull();
    expect(guestProblem({ inHouse: true, isOwner: true })).toContain('손님만');
    expect(guestProblem({ inHouse: false, isOwner: false })).toContain('친구 집');
  });

  it('답글: 주인만, 한마디가 있는 줄에만. 한마디를 고치면 답글은 지움', () => {
    expect(replyProblem({ isOwner: true, hasNote: true })).toBeNull();
    expect(replyProblem({ isOwner: false, hasNote: true })).toContain('내 집');
    expect(replyProblem({ isOwner: true, hasNote: false })).toContain('한마디가 있는');
    const prev = { note: '안녕', reply: '고마워요' };
    expect(replyAfter(prev, {})).toBe('고마워요');
    expect(replyAfter(prev, { note: '안녕' })).toBe('고마워요');
    expect(replyAfter(prev, { note: '또 왔어요' })).toBe('');
  });

  it('내 방명록 글: 빈 줄은 빼고, 답글 달린 것 먼저, 그다음 최근 것부터', () => {
    const v = (name: string, at: number, note = '', reply = '', liked = false) => ({
      ownerName: name,
      liked,
      note,
      reply,
      at,
    });
    const view = visitsView([
      v('a', 1, '안녕'),
      v('b', 5),
      v('c', 3, '또 올게', '고마워'),
      v('d', 4, '', '', true),
    ]);
    expect(view.map((x) => x.ownerName)).toEqual(['c', 'd', 'a']);
  });

  it('♥ 수, 빈 줄은 빼고 최근 것부터 GUESTBOOK_SHOW개', () => {
    const e = (i: number, liked: boolean, note = '') => ({
      characterId: `c${i}`,
      name: `n${i}`,
      liked,
      note,
      reply: '',
      at: i,
    });
    const all = [e(1, true), e(2, false), e(3, false, '안녕'), e(4, true, '와')];
    expect(countLikes(all)).toBe(2);
    expect(guestbookView(all).map((x) => x.characterId)).toEqual(['c4', 'c3', 'c1']);
    const many = Array.from({ length: GUESTBOOK_SHOW + 5 }, (_, i) => e(i, true));
    expect(guestbookView(many)).toHaveLength(GUESTBOOK_SHOW);
  });
});
