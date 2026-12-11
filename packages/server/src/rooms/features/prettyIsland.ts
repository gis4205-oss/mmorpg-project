// MapRoom 기능: 이번 주 예쁜 섬·섬 여행 수첩 도장 (shared/prettyIsland.ts, docs/GAME_DATA.md 28장)
import { type Client } from 'colyseus';
import {
  MESSAGE,
  PRETTY_PRIZE,
  PRETTY_TOP,
  stampRewards,
  VISIT_MIN_XP,
  VISIT_GIFT,
  MAIL_INBOX_MAX,
  itemById,
  type MailboxMessage,
  type NoticeMessage,
  weekKey,
  type PrettyIslandsMessage,
  PHOTO_WEEK_TOP,
  isPhoto,
  josa,
  PHOTO_PUBLIC_GAP_MS,
  type PhotoPublicMessage,
} from '@mmo/shared';
import { isLive, type Sim } from '../roomTypes.ts';
import { STAMP_MAIL_FROM } from '../../economyReport.ts';
import { notice } from './guestbook.ts';
import { sendMailbox } from './mail.ts';
import type { RoomCore } from '../MapRoom.ts';

const WEEK_MS = 7 * 24 * 60 * 60_000;
/** 이 서버가 정산을 확인한 마지막 주 (주마다 한 번만 DB를 봄) */
let settledWeek = '';

/** 지난주 1등 정산: 아직이면 기록하고 1등에게 편지로 골드 (기록이 있으면 두 번 주지 않음) */
export async function settlePrettyWeek(room: RoomCore, now = Date.now()) {
  const last = weekKey(now - WEEK_MS);
  if (settledWeek === last) return;
  const { store, social } = room.ctx;
  try {
    if ((await store.findWeeklyIsland(last)) === undefined) {
      const [top] = await store.prettyIslands(last, 1);
      const saved = await store.saveWeeklyIsland(
        last,
        top?.characterId ?? null,
        top?.visitors ?? 0,
        top
          ? {
              toCharacterId: top.characterId,
              fromCharacterId: 'system',
              fromName: '마을 게시판',
              text: `지난주 예쁜 섬 1등이에요! 구경 온 사람 ${top.visitors}명. 축하 선물을 보내요.`,
              quantity: 0,
              gold: PRETTY_PRIZE,
            }
          : undefined,
      );
      if (saved && top) {
        social.notice(
          top.characterId,
          `✦ 지난주 예쁜 섬 1등! 우편함에 ${PRETTY_PRIZE.toLocaleString('ko-KR')}G 선물이 왔어요.`,
        );
      }
    }
    settledWeek = last;
  } catch (err) {
    console.error('[pretty] 지난주 정산 실패', err);
  }
}

/** 손님이 남의 섬(농장·집)에 들어옴: 이번 주 방문 기록 + 처음이면 여행 수첩 도장 */
export async function recordIslandVisit(room: RoomCore, sim: Sim) {
  if (!room.owner || sim.accountId === room.owner || !room.ownerCharacterId) return;
  // 갓 만든 캐릭터는 세지 않음 (부캐로 도장·예쁜 섬 1등을 쌓지 못하게)
  const xp = Object.values(sim.eco.skills).reduce((a, b) => a + b, 0);
  if (xp < VISIT_MIN_XP) return;
  try {
    // 섬 주인도 갓 만든 캐릭터면 세지 않음 (부캐 섬을 돌며 도장 골드를 쌓지 못하게)
    if ((await ownerXp(room)) < VISIT_MIN_XP) return;
    const ownerId = room.ownerCharacterId;
    // 방문 기념품은 주인 우편함이 가득 차지 않았을 때만
    const giftRoom = (await room.ctx.store.countMail(ownerId)).total < MAIL_INBOX_MAX;
    // 처음 놀러 온 섬: 여행 수첩 도장, 10·25·50곳이면 골드 편지, 주인에게 방문 기념품 —
    // 도장과 같은 트랜잭션으로 (도장만 남고 보상이 빠지면 다시는 못 받음)
    const r = await room.ctx.store.recordIslandVisit(
      sim.characterId,
      ownerId,
      weekKey(),
      (stamps) => [
        ...stampRewards(stamps - 1, stamps).map((w) => ({
          toCharacterId: sim.characterId,
          fromCharacterId: 'system',
          fromName: STAMP_MAIL_FROM,
          text: `섬 ${w.stamps}곳에 도장을 찍었어요! 여행 기념으로 골드를 보내요.`,
          quantity: 0,
          gold: w.gold,
        })),
        ...(giftRoom
          ? [
              {
                toCharacterId: ownerId,
                fromCharacterId: 'system',
                fromName: sim.name,
                text: `${sim.name}님이 처음 놀러 와서 방문 기념품을 두고 갔어요.`,
                itemId: VISIT_GIFT.itemId,
                quantity: VISIT_GIFT.quantity,
                gold: 0,
              },
            ]
          : []),
      ],
    );
    if (!r.first) return;
    const gold = stampRewards(r.stamps - 1, r.stamps).reduce((a, w) => a + w.gold, 0);
    if (isLive(room.ctx, sim, sim.client.sessionId)) {
      notice(
        room,
        sim.client,
        `✦ 섬 여행 수첩에 ${room.state.ownerName}의 섬 도장! (${r.stamps}곳째)${gold ? ` 보상 ${gold.toLocaleString('ko-KR')}G는 우편함으로` : ''}`,
        'town',
      );
      if (gold) void sendMailbox(room, sim);
    }
    if (giftRoom) await announceVisitGift(room, sim, ownerId);
  } catch (err) {
    console.error('[pretty] 방문 기록 실패', err);
  }
}

/** 섬 주인의 숙련도 XP 합 (룸에 있으면 그 접속, 아니면 저장본) */
async function ownerXp(room: RoomCore): Promise<number> {
  const live = [...room.sims.values()].find((s) => s.accountId === room.owner && !s.dead);
  const skills = live
    ? live.eco.skills
    : (await room.ctx.store.loadEconomy(room.ownerCharacterId!)).skills;
  return Object.values(skills).reduce((a, b) => a + b, 0);
}

/** 처음 놀러 온 섬: 섬 주인 우편함에 방문 기념품 (들꽃 한 송이, 우편함이 가득 차면 그만) */
async function announceVisitGift(room: RoomCore, sim: Sim, ownerId: string) {
  const { store, social } = room.ctx;
  const name = itemById(VISIT_GIFT.itemId)?.name ?? VISIT_GIFT.itemId;
  if (isLive(room.ctx, sim, sim.client.sessionId))
    notice(room, sim.client, `섬 주인에게 방문 기념품(${name})을 두고 왔어요.`, 'social');
  const on = social.online(ownerId);
  if (on) {
    on.send(MESSAGE.notice, {
      text: `${sim.name}님이 내 섬에 처음 놀러 와서 ${name}${josa(name, '을')} 두고 갔어요 (우편함).`,
      kind: 'social',
    } satisfies NoticeMessage);
    const { unread } = await store.countMail(ownerId);
    on.send(MESSAGE.mailbox, { unread } satisfies MailboxMessage);
  }
}

export async function handlePrettyIslands(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const { store } = room.ctx;
  try {
    await settlePrettyWeek(room);
    const now = Date.now();
    // 사진은 내가 갈 수 있는 집 것(내 집·나를 친구로 추가한 사람·섬 구경 공개 중인 섬 — 집 들어가기와 같은 범위)과
    // 주인이 모두에게 공개한 것. 나와 주인 사이에 차단이 있으면 뺌. 거르는 것은 조회 안에서 (앞자리를 못 보는 사진이 채우지 않게)
    // 오늘 나를 내보낸 집은 뺌 (집 들어가기도 오늘은 막힘 — visits는 계정 id라 캐릭터로 바꿈)
    const kickers = await Promise.all(
      room.ctx.visits.kickedBy(sim.accountId).map((a) => store.findCharacterByAccount(a)),
    );
    const kicked = new Set(kickers.flatMap((c) => (c ? [c.id] : [])));
    const owners = new Set(
      [
        sim.characterId,
        ...(await store.friendedBy(sim.characterId)),
        ...room.ctx.openIslands.list().map((o) => o.characterId),
      ].filter((o) => !kicked.has(o)),
    );
    const [top, [last], stamps, photos, photoPublic] = await Promise.all([
      store.prettyIslands(weekKey(now), PRETTY_TOP),
      store.prettyIslands(weekKey(now - WEEK_MS), 1),
      store.countStamps(sim.characterId),
      store.weeklyPhotos(weekKey(now), PHOTO_WEEK_TOP, sim.characterId, [...owners], [...kicked]),
      store.photoPublic(sim.characterId),
    ]);
    // 사진 글이 이상하면 뺌
    const shown = photos.filter((p) => isPhoto(p.label));
    client.send(MESSAGE.prettyIslands, {
      week: weekKey(now),
      top: top.map(({ name, stars, visitors }) => ({ name, stars, visitors })),
      last: last ? { name: last.name, visitors: last.visitors } : null,
      stamps,
      photos: shown
        .slice(0, PHOTO_WEEK_TOP)
        .map((p) => ({ name: p.name, photo: p.label, hearts: p.likes })),
      photoPublic,
    } satisfies PrettyIslandsMessage);
  } catch (err) {
    console.error('[pretty] 목록 실패', err);
  }
}

/** 마지막으로 사진 공개를 켠 때 (캐릭터별 — 끄기는 언제든) */
const photoPublicAt = new Map<string, number>();
/** 캐릭터별 공개 설정 쓰기 차례 (켜기·끄기가 겹쳐도 누른 차례대로 저장) */
const photoPublicChain = new Map<string, Promise<unknown>>();
/** 차례에 마지막으로 넣은 값 (같은 값이 아직 차례에 있으면 또 넣지 않음) */
const photoPublicQueued = new Map<string, boolean>();

/** 내 사진 액자를 마을 게시판에서 모두에게 보이기 켜기·끄기 → 바뀐 게시판을 다시 보냄 */
export async function handlePhotoPublic(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const on = (msg as Partial<PhotoPublicMessage> | null)?.on;
  if (typeof on !== 'boolean') return;
  // 켜기만 간격 제한 (끄기는 보이는 범위를 줄이는 쪽이라 늘 받음)
  const now = Date.now();
  if (on) {
    if (now - (photoPublicAt.get(sim.characterId) ?? 0) < PHOTO_PUBLIC_GAP_MS) return;
    photoPublicAt.set(sim.characterId, now);
  }
  const id = sim.characterId;
  // 같은 값이 아직 차례에 있으면 그 쓰기의 결과를 같이 받음 (실패면 다시 하라고 알림)
  const same = photoPublicChain.get(id);
  if (same && photoPublicQueued.get(id) === on) {
    try {
      await same;
    } catch {
      notice(room, client, '잠시 뒤에 다시 해 주세요.', 'error');
    }
    return;
  }
  photoPublicQueued.set(id, on);
  const write = (photoPublicChain.get(id) ?? Promise.resolve())
    .catch(() => {})
    .then(() => room.ctx.store.setPhotoPublic(id, on));
  photoPublicChain.set(id, write);
  // 차례가 끝나면 (실패해도) 비움
  void write
    .catch(() => {})
    .finally(() => {
      if (photoPublicChain.get(id) !== write) return;
      photoPublicChain.delete(id);
      photoPublicQueued.delete(id);
    });
  try {
    await write;
  } catch (err) {
    console.error('[pretty] 사진 공개 저장 실패', err);
    return notice(room, client, '잠시 뒤에 다시 해 주세요.', 'error');
  }
  if (!isLive(room.ctx, sim, client.sessionId)) return;
  notice(
    room,
    client,
    on
      ? '내 사진 액자를 마을 게시판에서 모두에게 보여요.'
      : '내 사진 액자는 내 집에 들어올 수 있는 사람에게만 보여요.',
    'info',
  );
  await handlePrettyIslands(room, client);
}
