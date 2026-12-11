// MapRoom 기능: 집 구경 방명록 (houseVisit.ts) ───────────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  type GuestbookMessage,
  type GuestEraseMessage,
  type GuestReplyMessage,
  replyAfter,
  replyProblem,
  type GuestLikeMessage,
  type GuestNoteMessage,
  GUEST_NOTICE_GAP_MS,
  cleanGuestNote,
  countLikes,
  guestProblem,
  guestbookView,
  countPhotoLikes,
  photoAlbum,
  PHOTO_FRAME,
  MESSAGE,
  type NoticeMessage,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';

// ── 집 구경 방명록 (houseVisit.ts) ─────────────────────
export async function guestbookMessage(room: RoomCore): Promise<GuestbookMessage | null> {
  await room.farmReady;
  if (!room.ownerCharacterId) return null;
  const all = await room.ctx.store.listHouseGuests(room.ownerCharacterId);
  return {
    ownerName: room.state.ownerName,
    likes: countLikes(all),
    photoLikes: countPhotoLikes(all),
    entries: guestbookView(all),
    ...(room.mapId === 'house'
      ? {
          photos: photoAlbum(
            [...room.decor.values()].filter((d) => d.kind === PHOTO_FRAME),
            (k) => room.photoHearts.get(k) ?? 0,
          ),
        }
      : {}),
  };
}

export async function sendGuestbook(room: RoomCore, client: Client) {
  const m = await guestbookMessage(room);
  if (m) client.send(MESSAGE.guestbook, m);
}

/** 바뀐 방명록을 집 안 모두에게 */
export async function broadcastGuestbook(room: RoomCore) {
  const m = await guestbookMessage(room);
  if (m) room.broadcast(MESSAGE.guestbook, m);
}

/** ♥ 누르기: 30초에 6번까지 (누를 때마다 DB 저장·방 전체에 방명록을 보내서 — 켰다 껐다 도배 막기, 실수로 거두기는 됨) */
export const GUEST_LIKE_WINDOW_MS = 30_000;
export const GUEST_LIKE_MAX = 6;
/** 계정 → 최근 누른 시각들 (맵을 옮겨 새 접속이 되어도 이어짐) */
const likeTimes = new Map<string, number[]>();

/** 손님이 ♥를 누르거나 한마디를 남김 (한 손님에 한 줄) */
export async function handleGuest(
  room: RoomCore,
  client: Client,
  msg: unknown,
  what: 'like' | 'note',
) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  await room.farmReady;
  const problem = guestProblem({
    inHouse: room.mapId === 'house' && !!room.ownerCharacterId,
    isOwner: sim.accountId === room.owner,
  });
  if (problem) return notice(room, client, problem, 'error');
  if (await room.ctx.social.blocksAsync(room.ownerCharacterId!, sim.characterId))
    return notice(room, client, '이 집 방명록에는 남길 수 없어요.', 'error');
  const m = (msg ?? {}) as Partial<GuestLikeMessage & GuestNoteMessage>;
  let change: { liked?: boolean; note?: string; reply?: string };
  if (what === 'like') {
    if (typeof m.liked !== 'boolean') return;
    const now = Date.now();
    const recent = (likeTimes.get(sim.accountId) ?? []).filter(
      (at) => now - at < GUEST_LIKE_WINDOW_MS,
    );
    if (recent.length >= GUEST_LIKE_MAX)
      return notice(room, client, '잠시 뒤에 다시 눌러 주세요.', 'error');
    likeTimes.set(sim.accountId, [...recent, now]);
    if (likeTimes.size > 2000)
      for (const [id, times] of likeTimes)
        if (times.every((at) => now - at >= GUEST_LIKE_WINDOW_MS)) likeTimes.delete(id);
    change = { liked: m.liked };
  } else {
    if (typeof m.text !== 'string') return;
    if (sim.mutedUntil > Date.now())
      return notice(room, client, '채팅 금지 중에는 방명록을 쓸 수 없어요.', 'error');
    const wait = room.ctx.guestNote.check(sim.accountId, Date.now());
    if (wait) return notice(room, client, wait, 'error');
    const note = cleanGuestNote(m.text);
    // 한마디를 고치면 예전 글에 단 답글은 지움
    const all = await room.ctx.store.listHouseGuests(room.ownerCharacterId!);
    const prev = all.find((e) => e.characterId === sim.characterId);
    change = prev?.reply ? { note, reply: replyAfter(prev, { note }) } : { note };
  }
  try {
    await room.ctx.store.saveHouseGuest(room.ownerCharacterId!, sim.characterId, change);
  } catch (err) {
    console.error('[house] 방명록 저장 실패', err);
    return notice(room, client, '방명록을 남기지 못했어요. 잠시 뒤 다시 해 주세요.', 'error');
  }
  await broadcastGuestbook(room);
  if (change.liked === false || change.note === '') return;
  notice(room, client, what === 'like' ? '♥를 남겼어요!' : '방명록에 한마디를 남겼어요!', 'info');
  // 주인에게 알림 (같은 손님은 1분에 한 번)
  const now = Date.now();
  if (now - (room.guestNoticeAt.get(sim.characterId) ?? 0) < GUEST_NOTICE_GAP_MS) return;
  room.guestNoticeAt.set(sim.characterId, now);
  room.ctx.social.notice(
    room.ownerCharacterId!,
    what === 'like'
      ? `${sim.name}님이 내 집에 ♥를 남겼어요.`
      : `${sim.name}님이 내 집 방명록에 한마디를 남겼어요.`,
  );
}

/** 집 주인이 손님 한마디에 답글 (빈 글 = 답글 지우기). 손님에게 알림 */
export async function handleGuestReply(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<GuestReplyMessage>;
  if (!sim || typeof m.characterId !== 'string' || typeof m.text !== 'string') return;
  await room.farmReady;
  if (!room.ownerCharacterId) return;
  const all = await room.ctx.store.listHouseGuests(room.ownerCharacterId);
  const entry = all.find((e) => e.characterId === m.characterId);
  const problem = replyProblem({
    isOwner: sim.accountId === room.owner,
    hasNote: !!entry?.note,
  });
  if (problem) return notice(room, client, problem, 'error');
  if (sim.mutedUntil > Date.now())
    return notice(room, client, '채팅 금지 중에는 방명록을 쓸 수 없어요.', 'error');
  const wait = room.ctx.guestNote.check(sim.accountId, Date.now());
  if (wait) return notice(room, client, wait, 'error');
  const reply = cleanGuestNote(m.text);
  try {
    await room.ctx.store.saveHouseGuest(room.ownerCharacterId, m.characterId, { reply });
  } catch (err) {
    console.error('[house] 방명록 답글 저장 실패', err);
    return notice(room, client, '답글을 달지 못했어요. 잠시 뒤 다시 해 주세요.', 'error');
  }
  await broadcastGuestbook(room);
  if (!reply) return;
  notice(room, client, `${entry!.name}님의 글에 답글을 달았어요!`, 'info');
  room.ctx.social.notice(m.characterId, `${sim.name}님이 내 방명록 글에 답글을 달았어요.`);
}

/** 집 주인이 방명록 한 줄 지우기 */
export async function handleGuestErase(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<GuestEraseMessage>;
  if (!sim || typeof m.characterId !== 'string') return;
  await room.farmReady;
  if (sim.accountId !== room.owner || !room.ownerCharacterId)
    return notice(room, client, '내 집 방명록만 지울 수 있어요.', 'error');
  await room.ctx.store.deleteHouseGuest(room.ownerCharacterId, m.characterId);
  await broadcastGuestbook(room);
}

export function notice(room: RoomCore, client: Client, text: string, kind: NoticeMessage['kind']) {
  client.send(MESSAGE.notice, { text, kind } satisfies NoticeMessage);
}
