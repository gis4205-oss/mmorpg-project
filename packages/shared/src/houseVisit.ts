// 집 구경: 친구 집에 놀러 가서 방명록에 ♥와 한마디를 남김 (docs/GAME_DATA.md 23장).
// 판정은 서버, 이 파일은 양쪽이 같이 쓰는 규칙
import { cleanChat, filterBadWords } from './social.ts';
import { SendLimiter } from './feedback.ts';

/** 방명록 한마디 길이 */
export const GUEST_NOTE_MAX = 40;
/** 방명록에 보이는 손님 수 (최근에 남긴 사람부터) */
export const GUESTBOOK_SHOW = 30;
/** 한마디: 10초 간격, 1시간에 20번 */
export const GUEST_NOTE_COOLDOWN_MS = 10_000;
export const GUEST_NOTE_PER_HOUR = 20;
/** 주인에게 "누가 다녀갔어요" 알림은 같은 손님마다 이 간격으로 한 번 */
export const GUEST_NOTICE_GAP_MS = 60_000;

export class GuestNoteLimiter extends SendLimiter {
  constructor() {
    super(GUEST_NOTE_COOLDOWN_MS, GUEST_NOTE_PER_HOUR);
  }
}

/** 한마디 정리: 한 줄, 금칙어 가림, 길이 제한. 빈 글 = 한마디 지우기 */
export function cleanGuestNote(text: unknown): string {
  if (typeof text !== 'string') return '';
  return filterBadWords(cleanChat(text.slice(0, GUEST_NOTE_MAX * 2))).slice(0, GUEST_NOTE_MAX);
}

/** 방명록에 남길 수 없으면 이유 */
export function guestProblem(c: { inHouse: boolean; isOwner: boolean }): string | null {
  if (!c.inHouse) return '친구 집 방명록에서 남길 수 있어요.';
  if (c.isOwner) return '내 집 방명록에는 손님만 남길 수 있어요.';
  return null;
}

/** 방명록 한 줄 (한 손님에 한 줄: 다시 남기면 바뀜) */
export interface GuestbookEntry {
  characterId: string;
  name: string;
  liked: boolean;
  note: string;
  /** 마지막으로 남긴 때 (ms) */
  at: number;
}

/** 받은 ♥ 수 */
export const countLikes = (entries: { liked: boolean }[]) => entries.filter((e) => e.liked).length;

/** 보여 줄 줄: ♥도 한마디도 없는 줄은 빼고 최근 것부터 */
export function guestbookView<T extends GuestbookEntry>(entries: T[]): T[] {
  return entries
    .filter((e) => e.liked || e.note)
    .sort((a, b) => b.at - a.at)
    .slice(0, GUESTBOOK_SHOW);
}
