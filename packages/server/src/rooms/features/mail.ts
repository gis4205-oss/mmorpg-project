// MapRoom 기능: 우편함 ─────────────────────────────────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  MAIL_GOLD_MAX,
  MAIL_INBOX_MAX,
  attachProblem,
  giveProblem,
  cleanLetter,
  describeAttachment,
  hasAttachment,
  mailCost,
  type MailClaimMessage,
  type MailDeleteMessage,
  type MailInfo,
  type MailMessage,
  type MailSendMessage,
  type MailboxMessage,
  type Inventory,
  inBag,
  NAME_MAX_LENGTH,
  MESSAGE,
  addItem,
  removeItem,
  itemById,
  removeAt,
  josa,
  canReply,
  letterResident,
} from '@mmo/shared';
import { ADMIN_MAIL_FROM, type EconomySave, type GoldLogEntry } from '../../store.ts';
import { type Sim, isLive, isQty, isReq } from '../roomTypes.ts';
import { holdFor, noteFurniture, sendCollection } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 우편함 ───────────────────────────────────────────
/** 안 읽은 편지 수 (우편함 깃발·접속 알림) */
export async function sendMailbox(room: RoomCore, sim: Sim) {
  try {
    const { unread } = await room.ctx.store.countMail(sim.characterId);
    sim.client.send(MESSAGE.mailbox, { unread } satisfies MailboxMessage);
  } catch (err) {
    console.error('[mail] count failed', err);
  }
}

/** 주민 편지이고 아직 답장하지 않았으면 (residentLetters.ts canReply) */
function replyable(sim: Sim, from: string, id: number): boolean {
  const resident = letterResident(from);
  return !!resident && canReply(sim.eco.residents?.[resident]?.replied, id);
}

export async function sendMail(room: RoomCore, sim: Sim, markRead = false) {
  const rows = await room.ctx.store.listMail(sim.characterId, markRead);
  const letters: MailInfo[] = rows.map((m) => ({
    id: m.id,
    from: m.fromName,
    text: m.text,
    ...(m.itemId ? { itemId: m.itemId } : {}),
    quantity: m.quantity,
    gold: m.gold,
    sentAt: m.createdAt.getTime(),
    claimed: !!m.claimedAt,
    ...(replyable(sim, m.fromCharacterId, m.id) ? { reply: true } : {}),
  }));
  sim.client.send(MESSAGE.mail, { letters } satisfies MailMessage);
  if (markRead) sim.client.send(MESSAGE.mailbox, { unread: 0 } satisfies MailboxMessage);
}

/** 우편함 앞에서만 (이유를 알려 주고 false) */
export function atMailbox(room: RoomCore, client: Client): boolean {
  if (room.near(client, 'mailbox')) return true;
  notice(room, client, '광장 우편함 가까이에서 할 수 있어요.', 'error');
  return false;
}

/** 앞뒤 가방을 비교해 바뀐 칸 번호 */
export function changedSlots(room: RoomCore, before: Inventory, after: Inventory): number[] {
  return after.map((s, i) => (s === before[i] ? -1 : i)).filter((i) => i >= 0);
}

export async function handleMailOpen(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (!sim || !atMailbox(room, client)) return;
  await sendMail(room, sim, true).catch((err: unknown) => {
    console.error('[mail] list failed', err);
    notice(room, client, '우편함을 열지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
  });
}

/**
 * 우편 보내기·받기: 시작부터 저장이 확정될 때까지 그 사람의 다른 요청은 뒤로 미룸 (sim.hold).
 * 확정되지 않은 골드·물건이 다른 저장(다른 편지·먹기 …)에 실리거나 써 버리면 실패했을 때 온전히 되돌릴 수 없음.
 * 그동안 남이 이 사람에게 선물·거래를 확정하지 못하게 mailPending도 셈
 */
export function mailWork(sim: Sim, run: Promise<unknown>) {
  sim.mailPending = (sim.mailPending ?? 0) + 1;
  const done = run.finally(() => {
    sim.mailPending = (sim.mailPending ?? 1) - 1;
  });
  holdFor(sim, done);
  return done.then(
    () => {},
    () => {},
  );
}

/** 이름으로 편지 보내기: 우표 10G + 넣은 골드, 물건 한 묶음까지 */
export function handleMailSend(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  // 저장(sim.saveChain)이 끝날 때까지가 한 일
  return mailWork(
    sim,
    sendNow(room, client, msg).then(() => sim.saveChain),
  );
}

async function sendNow(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<MailSendMessage>;
  if (!sim || !isReq(m.req) || typeof m.to !== 'string') return;
  const gold = m.gold ?? 0;
  const withItem = m.slot !== undefined;
  if (!Number.isInteger(gold) || gold < 0 || gold > MAIL_GOLD_MAX) return;
  if (withItem && (!inBag(sim.eco.inventory, m.slot) || !isQty(m.quantity))) return;
  if (room.seen(sim, m.req) || !atMailbox(room, client)) return;
  const text = cleanLetter(m.text);
  if (!text) return notice(room, client, '편지 내용을 적어 주세요.', 'error');
  const name = m.to.trim().slice(0, NAME_MAX_LENGTH);
  if (!name) return notice(room, client, '받는 사람 이름을 적어 주세요.', 'error');
  if (gold > 0 || withItem) {
    const cant = giveProblem(sim.eco.skills);
    if (cant) return notice(room, client, cant, 'error');
  }
  const why = room.ctx.mail.check(sim.accountId, Date.now());
  if (why) return notice(room, client, why, 'error');

  let to: { id: string; name: string } | null;
  let inbox: { total: number; unread: number };
  try {
    to = await room.ctx.store.findCharacterByName(name);
    if (!to) return notice(room, client, `'${name}' 이름의 캐릭터가 없어요.`, 'error');
    if (to.id === sim.characterId) return notice(room, client, '나에게는 보낼 수 없어요.', 'error');
    if (await room.ctx.social.blocksAsync(to.id, sim.characterId))
      return notice(room, client, '그 사람에게는 편지를 보낼 수 없어요.', 'error');
    inbox = await room.ctx.store.countMail(to.id);
  } catch (err) {
    console.error('[mail] lookup failed', err);
    return notice(room, client, '편지를 보내지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
  }
  if (inbox.total >= MAIL_INBOX_MAX)
    return notice(room, client, `${to.name}님의 우편함이 가득 찼어요.`, 'error');
  // 기다리는 동안 나갔거나 가방·골드가 바뀌었을 수 있으니 지금 값으로 다시 확인
  if (!isLive(room.ctx, room.sims.get(client.sessionId), client.sessionId)) return;
  const cost = mailCost(gold);
  if (sim.eco.gold < cost)
    return notice(room, client, `골드가 모자라요. (우표 포함 ${cost}G 필요)`, 'error');
  let itemId: string | undefined;
  let quantity = 0;
  if (withItem) {
    const slot = sim.eco.inventory[m.slot!];
    const problem = attachProblem(itemById(slot?.itemId));
    if (problem) return notice(room, client, problem, 'error');
    if (slot!.quantity < m.quantity!) return notice(room, client, '개수가 모자라요.', 'error');
    itemId = slot!.itemId;
    quantity = m.quantity!;
  }

  const before = sim.eco.inventory;
  if (itemId) sim.eco.inventory = removeAt(sim.eco.inventory, m.slot!, quantity).inventory;
  sim.eco.gold -= cost;
  const what = describeAttachment({ itemId, quantity, gold });
  const logs: GoldLogEntry[] = [
    {
      reason: 'mail',
      delta: -cost,
      balance: sim.eco.gold,
      detail: `${to.name}에게 편지${what ? `: ${what}` : ''}`,
    },
  ];
  const withDecor = sim.decorDirty;
  const sender: EconomySave = {
    characterId: sim.characterId,
    economy: structuredClone(sim.eco),
    logs,
    withDecor,
  };
  sim.ecoDirty = false;
  sim.decorDirty = false;
  const recipient = to;
  // 편지 저장(트랜잭션)만 실패로 봄. 저장 뒤 알림·우편함 수 조회가 실패해도 보낸 것은 그대로
  // (조회 실패로 되돌리면 편지는 가고 물건·골드도 돌아와 복제됨)
  const saved = sim.saveChain.then(() =>
    room.ctx.store.sendMail(
      {
        toCharacterId: recipient.id,
        fromCharacterId: sim.characterId,
        fromName: sim.name,
        text,
        itemId,
        quantity,
        gold,
      },
      sender,
    ),
  );
  sim.saveChain = saved.then(
    () => {},
    (err: unknown) => {
      // 저장이 안 됐으면 보낸 것도 없던 일로 (물건·골드를 돌려줌)
      console.error(`[mail] send ${sim.characterId} 실패`, err);
      const prev = sim.eco.inventory;
      if (itemId) sim.eco.inventory = addItem(sim.eco.inventory, itemId, quantity).inventory;
      sim.eco.gold += cost;
      sim.ecoDirty = true;
      if (withDecor) sim.decorDirty = true;
      sendUpdate(room, sim, {
        slots: changedSlots(room, prev, sim.eco.inventory),
        gold: true,
        collect: false,
      });
      notice(room, client, '편지를 보내지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
    },
  );
  void saved.then(
    async () => {
      notice(room, client, `${recipient.name}님에게 편지를 보냈어요. (-${cost}G)`, 'social');
      client.send(MESSAGE.mail, { sent: true } satisfies MailMessage);
      const on = room.ctx.social.online(recipient.id);
      if (!on) return;
      try {
        const { unread } = await room.ctx.store.countMail(recipient.id);
        on.send(MESSAGE.mailbox, { unread } satisfies MailboxMessage);
      } catch (err) {
        console.error('[mail] 받는 사람 우편함 수 알리기 실패', err);
      }
    },
    () => {},
  );
  sendUpdate(room, sim, {
    slots: changedSlots(room, before, sim.eco.inventory),
    gold: true,
    collect: false,
  });
}

/** 편지에 든 물건·골드를 가방으로 */
export async function handleMailClaim(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<MailClaimMessage>;
  if (!sim || !isReq(m.req) || !Number.isInteger(m.id)) return;
  const id = m.id!;
  if (room.seen(sim, m.req) || !atMailbox(room, client) || room.ctx.mailClaims.has(id)) return;
  room.ctx.mailClaims.add(id);
  // 편지를 읽는 것부터 저장이 확정될 때까지 (mailWork)
  await mailWork(
    sim,
    claimNow(room, client, sim, id).finally(() => room.ctx.mailClaims.delete(id)),
  );
}

async function claimNow(room: RoomCore, client: Client, sim: Sim, id: number) {
  try {
    const mail = await room.ctx.store.getMail(id, sim.characterId);
    if (!mail || mail.claimedAt || !hasAttachment(mail))
      return notice(room, client, '받을 것이 없는 편지예요.', 'error');
    if (!isLive(room.ctx, room.sims.get(client.sessionId), client.sessionId)) return;
    const before = sim.eco.inventory;
    if (mail.itemId && mail.quantity > 0) {
      const r = addItem(before, mail.itemId, mail.quantity);
      if (!r.ok) return notice(room, client, '가방에 자리가 없어요.', 'error');
      sim.eco.inventory = r.inventory;
    }
    sim.eco.gold += mail.gold;
    const what = describeAttachment(mail);
    const logs: GoldLogEntry[] = [
      {
        // 접속하지 않은 사람에게 준 운영자 지급은 접속 중 지급과 같은 이유로 (번 골드·선물로 세지 않게)
        reason:
          mail.fromCharacterId === 'system' && mail.fromName === ADMIN_MAIL_FROM ? 'admin' : 'mail',
        delta: mail.gold,
        balance: sim.eco.gold,
        detail: `${mail.fromName}의 편지: ${what}`,
      },
    ];
    const withDecor = sim.decorDirty;
    const receiver: EconomySave = {
      characterId: sim.characterId,
      economy: structuredClone(sim.eco),
      logs,
      withDecor,
    };
    sim.ecoDirty = false;
    sim.decorDirty = false;
    // 저장이 안 됐거나 이미 받은 편지면 가방에 넣은 것을 되돌림
    const undo = () => {
      const prev = sim.eco.inventory;
      if (mail.itemId && mail.quantity > 0)
        sim.eco.inventory = removeItem(sim.eco.inventory, mail.itemId, mail.quantity).inventory;
      // 그 사이 써 버렸어도 골드가 0 아래로 내려가지 않게
      sim.eco.gold = Math.max(0, sim.eco.gold - mail.gold);
      sim.ecoDirty = true;
      if (withDecor) sim.decorDirty = true;
      sendUpdate(room, sim, {
        slots: changedSlots(room, prev, sim.eco.inventory),
        gold: true,
        collect: false,
      });
    };
    sendUpdate(room, sim, {
      slots: changedSlots(room, before, sim.eco.inventory),
      gold: true,
      collect: false,
      furniture: false,
    });
    const claimed = sim.saveChain.then(() =>
      room.ctx.store.claimMail(id, sim.characterId, receiver),
    );
    sim.saveChain = claimed.then(
      (ok) => {
        if (ok) {
          // 받은 가구는 저장이 확정된 뒤에 가구 도감에 (실패해 되돌린 가구로 도감 보상을 받지 않게)
          if (mail.itemId && room.sims.get(client.sessionId) === sim) {
            const added = noteFurniture(room, sim, [mail.itemId]);
            if (added.length) sendCollection(room, sim, added);
          }
          return;
        }
        undo();
        notice(room, client, '이미 받은 편지예요.', 'error');
      },
      (err: unknown) => {
        console.error(`[mail] claim ${sim.characterId} 실패`, err);
        undo();
        notice(room, client, '받지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
      },
    );
    await sim.saveChain;
    // 저장 뒤 목록 다시 보내기는 실패해도 받은 것은 그대로 (되돌리면 편지는 받음 표시인데 물건이 사라짐)
    if (!(await claimed.catch(() => false))) return;
    notice(room, client, `${what}${josa(what, '을')} 받았어요.`, 'harvest');
    try {
      await sendMail(room, sim);
    } catch (err) {
      console.error('[mail] 받은 뒤 우편함 목록 보내기 실패', err);
    }
  } catch (err) {
    console.error('[mail] claim failed', err);
    notice(room, client, '받지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
  }
}

export async function handleMailDelete(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<MailDeleteMessage>;
  if (!sim || !Number.isInteger(m.id) || !atMailbox(room, client)) return;
  try {
    if (!(await room.ctx.store.deleteMail(m.id!, sim.characterId)))
      return notice(room, client, '받을 것이 남은 편지는 받은 뒤에 지울 수 있어요.', 'error');
    await sendMail(room, sim);
  } catch (err) {
    console.error('[mail] delete failed', err);
  }
}
