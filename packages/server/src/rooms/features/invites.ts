// MapRoom 기능: 섬 초대장·내보내기·주인 없으면 구경만 (invite.ts, docs/ISLAND_DESIGN.md 6장)
import { type Client } from 'colyseus';
import {
  CLASSIC_ISLAND,
  OPEN_ISLANDS_MAX,
  kstDayEnd,
  type IslandOpenMessage,
  type OpenIslandsMessage,
  INVITES_SENT_MAX,
  INVITE_TTL_MS,
  LOOK_ONLY_TEXT,
  MESSAGE,
  NAME_MAX_LENGTH,
  isOwnedMap,
  type AdminMoveMessage,
  type InviteGoMessage,
  type InviteInfo,
  type InviteSendMessage,
  type InviteTargetMessage,
  type InvitesMessage,
  type VisitorKickMessage,
  CLOSE_CODE,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import type { InviteRecord } from '../../store.ts';
import { notice } from './guestbook.ts';
import { closeTrade } from './trade.ts';

/** 주인이 없으면 방문객이 못 하는 일 (섬에 손대는 일). 걷기·채팅·이모트·방명록·내 가방 일은 그대로 */
export const LOOK_ONLY_BLOCKED: ReadonlySet<string> = new Set([
  MESSAGE.useTool,
  MESSAGE.gather,
  MESSAGE.spawnHit,
  MESSAGE.fishCast,
  MESSAGE.fishResult,
  MESSAGE.bugCatch,
  MESSAGE.birdWatch,
  MESSAGE.chestOpen,
  MESSAGE.chestMove,
  MESSAGE.chestLabel,
  MESSAGE.decorTurn,
  MESSAGE.photoFrame,
  MESSAGE.decorPush,
  MESSAGE.ship,
  MESSAGE.unship,
]);

/** 섬 주인이 지금 접속해 있는지 (어느 맵이든) */
export function ownerOnline(room: RoomCore): boolean {
  return !!room.ownerCharacterId && !!room.ctx.social.online(room.ownerCharacterId);
}

/** 이 손님은 지금 구경만 할 수 있는지 (주인 섬·집에서, 주인이 접속하지 않았을 때) */
export function lookOnly(room: RoomCore, accountId: string): boolean {
  return isOwnedMap(room.mapId) && !!room.owner && accountId !== room.owner && !ownerOnline(room);
}

/** onLive 앞에서: 막힌 일이면 안내하고 true */
export function blockedForLookOnly(room: RoomCore, client: Client, type: string): boolean {
  if (!LOOK_ONLY_BLOCKED.has(type)) return false;
  const sim = room.sims.get(client.sessionId);
  if (!sim || !lookOnly(room, sim.accountId)) return false;
  notice(room, client, LOOK_ONLY_TEXT, 'error');
  return true;
}

/** 룸 상태의 "주인 없음" 표시를 맞춤 (주인 섬·집에서 주기적으로) */
export function syncOwnerAway(room: RoomCore) {
  const away = !!room.owner && !ownerOnline(room);
  if (room.state.ownerAway !== away) room.state.ownerAway = away;
}

const view = (r: InviteRecord, received: boolean): InviteInfo => ({
  characterId: r.characterId,
  name: r.name,
  ...(received ? { owner: r.accountId, island: r.island } : {}),
  sentAt: r.sentAt.getTime(),
  expiresAt: r.expiresAt.getTime(),
});

async function invitesOf(room: RoomCore, characterId: string): Promise<InvitesMessage> {
  const all = await room.ctx.store.listInvitations(characterId, new Date());
  return {
    received: all.received.map((r) => view(r, true)),
    sent: all.sent.map((r) => view(r, false)),
  };
}

/** 이 사람이 접속해 있으면 초대장 목록을 새로 보냄 */
async function pushInvites(room: RoomCore, characterId: string) {
  const p = room.ctx.social.online(characterId);
  if (p) p.send(MESSAGE.invites, await invitesOf(room, characterId));
}

export async function handleInvites(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  try {
    client.send(MESSAGE.invites, await invitesOf(room, sim.characterId));
  } catch (err) {
    console.error('[invite] 목록 실패', err);
  }
}

export async function handleInviteSend(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const name = (msg as Partial<InviteSendMessage> | null)?.name;
  if (!sim || typeof name !== 'string') return;
  const trimmed = name.trim().slice(0, NAME_MAX_LENGTH);
  if (!trimmed) return;
  const { store, social } = room.ctx;
  try {
    const target = await store.findCharacterByName(trimmed);
    if (!target) return notice(room, client, `'${trimmed}' 이름의 캐릭터가 없어요.`, 'error');
    if (target.id === sim.characterId)
      return notice(room, client, '나에게는 초대장을 보낼 수 없어요.', 'error');
    if (
      (await social.blocksAsync(sim.characterId, target.id)) ||
      (await social.blocksAsync(target.id, sim.characterId))
    )
      return notice(room, client, '차단한 사이에는 초대장을 보낼 수 없어요.', 'error');
    const mine = await store.listInvitations(sim.characterId, new Date());
    const again = mine.sent.some((r) => r.characterId === target.id);
    if (!again && mine.sent.length >= INVITES_SENT_MAX)
      return notice(
        room,
        client,
        `초대장은 ${INVITES_SENT_MAX}장까지 보내 둘 수 있어요. 보낸 초대장을 취소해 주세요.`,
        'error',
      );
    await store.saveInvitation(sim.characterId, target.id, new Date(Date.now() + INVITE_TTL_MS));
    notice(
      room,
      client,
      `${target.name}님에게 섬 초대장을 보냈어요. 24시간 동안 쓸 수 있어요.`,
      'social',
    );
    // 다시 보낸 것은 기한만 늘림 — 상대에게 또 알리지 않음 (알림 도배 막기)
    if (!again)
      social.notice(
        target.id,
        `${sim.name}님이 섬 초대장을 보냈어요. 친구 창(F) → 초대장에서 두 번 눌러 비행기를 타요.`,
      );
    await Promise.all([pushInvites(room, sim.characterId), pushInvites(room, target.id)]);
  } catch (err) {
    console.error('[invite] 보내기 실패', err);
    notice(room, client, '초대장을 보내지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
  }
}

export async function handleInviteCancel(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const to = (msg as Partial<InviteTargetMessage> | null)?.characterId;
  if (!sim || typeof to !== 'string') return;
  try {
    await room.ctx.store.deleteInvitation(sim.characterId, to);
    notice(room, client, '초대장을 취소했어요.', 'social');
    await Promise.all([pushInvites(room, sim.characterId), pushInvites(room, to)]);
  } catch (err) {
    console.error('[invite] 취소 실패', err);
  }
}

/** 받은 초대장 쓰기: 확인되면 출입증을 주고 inviteGo (클라이언트가 비행기 연출 뒤 그 섬으로) */
export async function handleInviteUse(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const from = (msg as Partial<InviteTargetMessage> | null)?.characterId;
  if (!sim || typeof from !== 'string') return;
  const { store, social, visits } = room.ctx;
  try {
    const mine = await store.listInvitations(sim.characterId, new Date());
    const inv = mine.received.find((r) => r.characterId === from);
    if (!inv) {
      notice(room, client, '이 초대장은 기한이 지났거나 취소되었어요.', 'error');
      return void client.send(MESSAGE.invites, await invitesOf(room, sim.characterId));
    }
    if (await social.blocksAsync(inv.characterId, sim.characterId))
      return notice(room, client, '이 섬에는 갈 수 없어요.', 'error');
    if (visits.kicked(sim.accountId, inv.accountId))
      return notice(room, client, '오늘은 이 섬에 다시 갈 수 없어요.', 'error');
    await store.deleteInvitation(inv.characterId, sim.characterId);
    visits.grant(sim.accountId, inv.accountId);
    client.send(MESSAGE.inviteGo, {
      owner: inv.accountId,
      ownerName: inv.name,
      island: inv.island,
    } satisfies InviteGoMessage);
    social.notice(inv.characterId, `${sim.name}님이 초대장을 들고 내 섬으로 날아오고 있어요!`);
    await Promise.all([pushInvites(room, sim.characterId), pushInvites(room, inv.characterId)]);
  } catch (err) {
    console.error('[invite] 쓰기 실패', err);
    notice(room, client, '초대장을 쓰지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
  }
}

/** 내보낸 손님이 이 시간 안에 마을로 옮겨 가지 않으면 연결을 끊음 */
export const KICK_GRACE = { ms: 5000 };

/** 섬 주인이 내 섬(농장·집)에 있는 방문객을 내보냄: 마을로, 그날 다시 못 옴, 내가 보낸 초대장도 지움 */
export async function handleVisitorKick(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const target = (msg as Partial<VisitorKickMessage> | null)?.sessionId;
  if (!sim || typeof target !== 'string') return;
  if (!isOwnedMap(room.mapId) || sim.accountId !== room.owner)
    return notice(room, client, '내 섬에서만 내보낼 수 있어요.', 'error');
  const guest = room.sims.get(target);
  if (!guest || guest.accountId === room.owner)
    return notice(room, client, '그 사람은 여기 없어요.', 'error');
  room.ctx.visits.kick(guest.accountId, room.owner);
  // 지금부터 이 접속의 마지막 위치는 마을 시작 자리로 저장 (마을로 가기 전에 창을 닫아도 다시 섬에서 시작하지 않게)
  guest.evicted = true;
  closeTrade(room, target, '섬에서 나가게 되어 거래가 취소됐어요.');
  try {
    await room.ctx.store.deleteInvitation(sim.characterId, guest.characterId);
  } catch (err) {
    console.error('[invite] 내보내기 초대장 지우기 실패', err);
  }
  notice(
    room,
    guest.client,
    '섬 주인이 나를 내보냈어요. 오늘은 이 섬에 다시 갈 수 없어요.',
    'error',
  );
  guest.client.send(MESSAGE.adminMove, { map: 'town' } satisfies AdminMoveMessage);
  notice(room, client, `${guest.name}님을 내보냈어요. 오늘은 다시 올 수 없어요.`, 'social');
  // 손님 화면이 마을로 옮겨 가지 못했으면(오래된 화면 등) 조금 뒤 서버가 연결을 끊음
  room.clock.setTimeout(() => {
    if (room.sims.get(target) !== guest || guest.dead) return;
    guest.client.leave(CLOSE_CODE.visitorKicked);
  }, KICK_GRACE.ms);
}

// ── 섬 구경 공개 ─────────────────────────────────────

function openIslandsOf(room: RoomCore, accountId: string): OpenIslandsMessage {
  const { openIslands, social } = room.ctx;
  return {
    islands: openIslands
      .list()
      .filter((o) => o.accountId !== accountId)
      .slice(0, OPEN_ISLANDS_MAX)
      .map((o) => ({
        characterId: o.characterId,
        name: o.name,
        island: o.island,
        online: !!social.online(o.characterId),
        openedAt: o.openedAt,
        stars: o.stars,
      })),
    mine: !!openIslands.get(accountId),
  };
}

export function handleOpenIslands(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (sim) client.send(MESSAGE.openIslands, openIslandsOf(room, sim.accountId));
}

/** 오늘 내 섬 공개 켜기·끄기 */
export async function handleIslandOpen(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const open = (msg as Partial<IslandOpenMessage> | null)?.open;
  if (!sim || typeof open !== 'boolean') return;
  const { openIslands, store } = room.ctx;
  if (!open) {
    openIslands.close(sim.accountId);
    notice(room, client, '내 섬 공개를 그만했어요.', 'social');
  } else {
    const c = await store.findCharacterByAccount(sim.accountId);
    if (!c) return;
    const now = Date.now();
    openIslands.set({
      accountId: sim.accountId,
      characterId: sim.characterId,
      name: sim.name,
      island: c.island ?? CLASSIC_ISLAND,
      openedAt: now,
      until: kstDayEnd(now),
      stars: Math.max(1, sim.eco.islandStars ?? 0),
    });
    notice(
      room,
      client,
      '오늘 내 섬을 공개했어요. 친구 창 "섬 구경"에서 누구나 놀러 올 수 있어요 (내가 접속하지 않으면 구경만).',
      'social',
    );
  }
  client.send(MESSAGE.openIslands, openIslandsOf(room, sim.accountId));
}

/** 공개한 섬으로 놀러 가기: 확인되면 출입증을 주고 inviteGo (초대장과 같은 비행기) */
export async function handleIslandVisit(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const to = (msg as Partial<InviteTargetMessage> | null)?.characterId;
  if (!sim || typeof to !== 'string') return;
  const { openIslands, social, visits } = room.ctx;
  const o = openIslands.byCharacter(to);
  if (!o) {
    notice(room, client, '이 섬은 지금 공개 중이 아니에요.', 'error');
    return void client.send(MESSAGE.openIslands, openIslandsOf(room, sim.accountId));
  }
  if (o.accountId === sim.accountId) return notice(room, client, '내 섬이에요.', 'error');
  if (
    (await social.blocksAsync(o.characterId, sim.characterId)) ||
    (await social.blocksAsync(sim.characterId, o.characterId))
  )
    return notice(room, client, '이 섬에는 갈 수 없어요.', 'error');
  if (visits.kicked(sim.accountId, o.accountId))
    return notice(room, client, '오늘은 이 섬에 다시 갈 수 없어요.', 'error');
  visits.grant(sim.accountId, o.accountId);
  client.send(MESSAGE.inviteGo, {
    owner: o.accountId,
    ownerName: o.name,
    island: o.island,
  } satisfies InviteGoMessage);
  social.notice(o.characterId, `${sim.name}님이 내 섬을 구경하러 날아오고 있어요!`);
}
