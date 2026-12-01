import { describe, expect, it } from 'vitest';
import {
  GUEST_NOTE_MAX,
  GUESTBOOK_SHOW,
  cleanGuestNote,
  countLikes,
  guestProblem,
  guestbookView,
} from '../src/index.ts';

describe('집 방명록 규칙', () => {
  it('한마디는 한 줄로, 금칙어 가림, 길이 제한', () => {
    expect(cleanGuestNote('  안녕\n하세요​  ')).toBe('안녕 하세요');
    expect(cleanGuestNote('시발 멋져요')).toBe('** 멋져요');
    expect(cleanGuestNote('가'.repeat(100))).toHaveLength(GUEST_NOTE_MAX);
    expect(cleanGuestNote(3)).toBe('');
  });

  it('손님만, 집 안에서만', () => {
    expect(guestProblem({ inHouse: true, isOwner: false })).toBeNull();
    expect(guestProblem({ inHouse: true, isOwner: true })).toContain('손님만');
    expect(guestProblem({ inHouse: false, isOwner: false })).toContain('친구 집');
  });

  it('♥ 수, 빈 줄은 빼고 최근 것부터 GUESTBOOK_SHOW개', () => {
    const e = (i: number, liked: boolean, note = '') => ({
      characterId: `c${i}`,
      name: `n${i}`,
      liked,
      note,
      at: i,
    });
    const all = [e(1, true), e(2, false), e(3, false, '안녕'), e(4, true, '와')];
    expect(countLikes(all)).toBe(2);
    expect(guestbookView(all).map((x) => x.characterId)).toEqual(['c4', 'c3', 'c1']);
    const many = Array.from({ length: GUESTBOOK_SHOW + 5 }, (_, i) => e(i, true));
    expect(guestbookView(many)).toHaveLength(GUESTBOOK_SHOW);
  });
});
