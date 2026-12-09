// 집 구경: 친구 집에 놀러 가서 방명록에 ♥와 한마디를 남김 (docs/GAME_DATA.md 23장).
// 판정은 서버, 이 파일은 양쪽이 같이 쓰는 규칙
import { cleanChat, filterBadWords, takeChars } from './social.ts';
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
  // 글자 단위로 자름 (이모지 반쪽이 남으면 DB 저장이 실패함 — social.ts takeChars)
  return takeChars(filterBadWords(cleanChat(takeChars(text, GUEST_NOTE_MAX * 2))), GUEST_NOTE_MAX);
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
  /** 주인의 답글 (빈 글 = 없음). 손님이 한마디를 고치면 지워짐 */
  reply: string;
  /** 마지막으로 남긴 때 (ms) */
  at: number;
  /** 이 손님이 사진 액자에 남긴 ♥ 수 (photoFrame.ts — 없으면 0) */
  photoLikes?: number;
}

/** 답글을 달 수 없으면 이유 (주인만, 한마디가 있는 줄에만) */
export function replyProblem(c: { isOwner: boolean; hasNote: boolean }): string | null {
  if (!c.isOwner) return '내 집 방명록에만 답글을 달 수 있어요.';
  if (!c.hasNote) return '한마디가 있는 글에만 답글을 달 수 있어요.';
  return null;
}

/** 손님이 바꾼 뒤 답글: 한마디 내용이 바뀌면 예전 답글은 지움 (♥만 바꾸면 그대로) */
export function replyAfter(prev: { note: string; reply: string }, change: { note?: string }) {
  return change.note !== undefined && change.note !== prev.note ? '' : prev.reply;
}

/** 내가 다른 집 방명록에 남긴 것 하나 (친구 창 "내 방명록 글") */
export interface GuestVisit {
  ownerName: string;
  liked: boolean;
  note: string;
  reply: string;
  at: number;
}

/** 내 방명록 글: ♥도 한마디도 없는 줄은 빼고, 답글이 달린 것 먼저, 그다음 최근 것부터 */
export function visitsView<T extends GuestVisit>(visits: T[]): T[] {
  return visits
    .filter((v) => v.liked || v.note)
    .sort((a, b) => Number(!!b.reply) - Number(!!a.reply) || b.at - a.at)
    .slice(0, GUESTBOOK_SHOW);
}

/** 받은 ♥ 수 */
export const countLikes = (entries: { liked: boolean }[]) => entries.filter((e) => e.liked).length;

/** 사진 액자에 받은 ♥ 모두 */
export const countPhotoLikes = (entries: { photoLikes?: number }[]) =>
  entries.reduce((n, e) => n + (e.photoLikes ?? 0), 0);

/** 보여 줄 줄: ♥도 한마디도 사진 ♥도 없는 줄은 빼고 최근 것부터 */
export function guestbookView<T extends GuestbookEntry>(entries: T[]): T[] {
  return entries
    .filter((e) => e.liked || e.note || (e.photoLikes ?? 0) > 0)
    .sort((a, b) => b.at - a.at)
    .slice(0, GUESTBOOK_SHOW);
}
