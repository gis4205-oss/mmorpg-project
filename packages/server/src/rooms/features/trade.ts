// MapRoom 기능: 소셜: 거래·선물 ────────────────────────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  TRADE_INVITE_MS,
  TRADE_RANGE,
  MESSAGE,
  TILE_SIZE,
  canAfford,
  describeOffer,
  emptyOffer,
  exchange,
  giveProblem,
  validOffer,
  isSlotIndex,
  itemById,
  type GiftMessage,
  type TradeAnswerMessage,
  type TradeClosedMessage,
  type TradeOffer,
  type TradeRequestMessage,
  type TradeStateMessage,
  josa,
} from '@mmo/shared';
import { type Sim, type Trade, isLive, isQty, isReq } from '../roomTypes.ts';
import { queueEconomies } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 소셜: 거래·선물 ──────────────────────────────────
/** 같은 맵에서 TRADE_RANGE칸 안 */
export function closeEnough(room: RoomCore, a: string, b: string): boolean {
  const pa = room.state.players.get(a);
  const pb = room.state.players.get(b);
  if (!pa || !pb) return false;
  const dx = Math.abs(Math.floor(pa.x / TILE_SIZE) - Math.floor(pb.x / TILE_SIZE));
  const dy = Math.abs(Math.floor(pa.y / TILE_SIZE) - Math.floor(pb.y / TILE_SIZE));
  return Math.max(dx, dy) <= TRADE_RANGE;
}

export function handleTradeRequest(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const target = (msg as Partial<TradeRequestMessage> | null)?.target;
  if (!sim || typeof target !== 'string') return;
  const other = room.sims.get(target);
  if (!other || target === client.sessionId || room.entering.has(target))
    return notice(room, client, '거래할 사람이 없어요.', 'error');
  if (room.ctx.social.blocks(other.characterId, sim.characterId))
    return notice(room, client, '그 사람과는 거래할 수 없어요.', 'error');
  if (room.trades.has(client.sessionId))
    return notice(room, client, '이미 거래 중이에요.', 'error');
  if (room.trades.has(target))
    return notice(room, client, `${other.name}님은 다른 사람과 거래 중이에요.`, 'error');
  if (!closeEnough(room, client.sessionId, target))
    return notice(room, client, `${TRADE_RANGE}칸 안으로 다가가서 신청하세요.`, 'error');
  // 답을 기다리는 신청이 있으면 상대 화면에 또 띄우지 않음 (신청 창 도배 막기)
  if ((room.invites.get(`${client.sessionId}>${target}`) ?? 0) > Date.now())
    return notice(room, client, `${other.name}님의 답을 기다리는 중이에요.`, 'error');
  // 받는 사람 화면에는 마지막 신청만 뜨므로, 그 사람에게 온 다른 신청은 없앰 (답할 수 없는 신청이 남아 재신청을 막지 않게)
  for (const key of [...room.invites.keys()])
    if (key.endsWith(`>${target}`)) room.invites.delete(key);
  room.invites.set(`${client.sessionId}>${target}`, Date.now() + TRADE_INVITE_MS);
  other.client.send(MESSAGE.tradeInvite, { from: client.sessionId, name: sim.name });
  notice(room, client, `${other.name}님에게 거래를 신청했어요.`, 'social');
}

export function handleTradeAnswer(room: RoomCore, client: Client, msg: unknown) {
  const m = (msg ?? {}) as Partial<TradeAnswerMessage>;
  if (typeof m.from !== 'string') return;
  const key = `${m.from}>${client.sessionId}`;
  const expires = room.invites.get(key);
  room.invites.delete(key);
  const me = room.sims.get(client.sessionId);
  const from = room.sims.get(m.from);
  if (!me || !from || !expires || expires < Date.now())
    return notice(room, client, '거래 신청이 사라졌어요.', 'error');
  if (!m.accept) return notice(room, from.client, `${me.name}님이 거래를 거절했어요.`, 'social');
  if (room.trades.has(m.from) || room.trades.has(client.sessionId))
    return notice(room, client, '이미 거래 중이에요.', 'error');
  if (!closeEnough(room, m.from, client.sessionId))
    return notice(room, client, '너무 멀어서 거래를 시작할 수 없어요.', 'error');
  const trade: Trade = {
    a: m.from,
    b: client.sessionId,
    offers: { [m.from]: emptyOffer(), [client.sessionId]: emptyOffer() },
    confirmed: { [m.from]: false, [client.sessionId]: false },
  };
  room.trades.set(trade.a, trade);
  room.trades.set(trade.b, trade);
  sendTrade(room, trade);
}

export function handleTradeOffer(room: RoomCore, client: Client, msg: unknown) {
  const trade = room.trades.get(client.sessionId);
  const sim = room.sims.get(client.sessionId);
  if (!trade || !sim) return;
  if (!validOffer(msg)) return notice(room, client, '올릴 수 없는 내용이에요.', 'error');
  const offer: TradeOffer = {
    items: msg.items.map(({ itemId, quantity }) => ({ itemId, quantity })),
    gold: msg.gold,
  };
  const cant = (offer.items.length > 0 || offer.gold > 0) && giveProblem(sim.eco.skills);
  if (cant) {
    notice(room, client, cant, 'error');
    return sendTrade(room, trade);
  }
  const short = canAfford(sim.eco.inventory, sim.eco.gold, offer);
  if (short) {
    notice(room, client, short, 'error');
    return sendTrade(room, trade);
  }
  trade.offers[client.sessionId] = offer;
  resetConfirms(room, trade);
}

export function handleTradeConfirm(room: RoomCore, client: Client) {
  const trade = room.trades.get(client.sessionId);
  if (!trade) return;
  trade.confirmed[client.sessionId] = true;
  if (!trade.confirmed[trade.a] || !trade.confirmed[trade.b]) return sendTrade(room, trade);

  // 양쪽 다 확인 → 서버가 지금 가진 것으로 다시 확인하고 한 번에 교환
  const a = room.sims.get(trade.a);
  const b = room.sims.get(trade.b);
  // 둘 다 살아 있는 접속이어야 (한쪽이 다른 곳에서 새로 접속하는 중이면 교환하지 않음 → 복제 방지)
  // 섬 주인이 내보낸 손님(evicted)도 거래하지 않음 (끊기기 전 유예 동안)
  if (
    !a ||
    !b ||
    !isLive(room.ctx, a, trade.a) ||
    !isLive(room.ctx, b, trade.b) ||
    a.evicted ||
    b.evicted
  )
    return closeTrade(room, client.sessionId, '상대가 자리를 떠나서 거래가 취소됐어요.');
  // 한쪽이 우편을 주고받는 저장을 기다리는 중이면(mailPending) 그 확정되지 않은 골드·물건이 거래 저장에 실리지 않게 다시 확인
  if (a.mailPending || b.mailPending) {
    trade.confirmed[trade.a] = false;
    trade.confirmed[trade.b] = false;
    for (const s of [a, b])
      notice(room, s.client, '우편을 정리하는 중이에요. 잠시 뒤에 다시 확인해 주세요.', 'error');
    return sendTrade(room, trade);
  }
  const offerA = trade.offers[trade.a]!;
  const offerB = trade.offers[trade.b]!;
  const r = exchange(
    { inventory: a.eco.inventory, gold: a.eco.gold },
    offerA,
    { inventory: b.eco.inventory, gold: b.eco.gold },
    offerB,
  );
  if (!r.ok) {
    for (const s of [a, b]) notice(room, s.client, `거래 실패: ${r.reason}`, 'error');
    trade.confirmed[trade.a] = false;
    trade.confirmed[trade.b] = false;
    return sendTrade(room, trade);
  }
  // 먼저 거래를 닫고(확인 풀기 훅이 다시 안 돌게) 적용
  room.trades.delete(trade.a);
  room.trades.delete(trade.b);
  const goldA = a.eco.gold;
  const goldB = b.eco.gold;
  a.eco.inventory = r.a.inventory;
  a.eco.gold = r.a.gold;
  b.eco.inventory = r.b.inventory;
  b.eco.gold = r.b.gold;
  const detail = (gave: TradeOffer, got: TradeOffer, partner: Sim) =>
    `${partner.name}${josa(partner.name, '와')} 거래: 줌 ${describeOffer(gave)} / 받음 ${describeOffer(got)}`.slice(
      0,
      190,
    );
  void queueEconomies(room, [
    [
      a,
      [
        {
          reason: 'trade',
          delta: a.eco.gold - goldA,
          balance: a.eco.gold,
          detail: detail(offerA, offerB, b),
        },
      ],
    ],
    [
      b,
      [
        {
          reason: 'trade',
          delta: b.eco.gold - goldB,
          balance: b.eco.gold,
          detail: detail(offerB, offerA, a),
        },
      ],
    ],
  ]);
  sendUpdate(room, a, { slots: r.changedA, gold: true, collect: false });
  sendUpdate(room, b, { slots: r.changedB, gold: true, collect: false });
  const closed = { done: true, reason: '거래 완료!' } satisfies TradeClosedMessage;
  a.client.send(MESSAGE.tradeClosed, closed);
  b.client.send(MESSAGE.tradeClosed, closed);
  notice(room, a.client, `${b.name}님과 거래했어요. 받음: ${describeOffer(offerB)}`, 'social');
  notice(room, b.client, `${a.name}님과 거래했어요. 받음: ${describeOffer(offerA)}`, 'social');
}

/** 거래 내용이 바뀜 → 양쪽 확인 풀기 */
export function resetConfirms(room: RoomCore, trade: Trade) {
  trade.confirmed[trade.a] = false;
  trade.confirmed[trade.b] = false;
  sendTrade(room, trade);
}

export function sendTrade(room: RoomCore, trade: Trade) {
  for (const [me, them] of [
    [trade.a, trade.b],
    [trade.b, trade.a],
  ] as const) {
    const sim = room.sims.get(me);
    if (!sim) continue;
    sim.client.send(MESSAGE.tradeState, {
      partner: room.sims.get(them)?.name ?? '',
      mine: trade.offers[me]!,
      theirs: trade.offers[them]!,
      myConfirm: trade.confirmed[me]!,
      theirConfirm: trade.confirmed[them]!,
    } satisfies TradeStateMessage);
  }
}

/** 거래 끝내기 (아무것도 교환하지 않음). reason은 상대에게 보여 줄 말 */
export function closeTrade(room: RoomCore, sessionId: string, reason: string) {
  const trade = room.trades.get(sessionId);
  if (!trade) return;
  room.trades.delete(trade.a);
  room.trades.delete(trade.b);
  for (const id of [trade.a, trade.b]) {
    const msg: TradeClosedMessage = {
      done: false,
      reason: id === sessionId ? '거래를 그만뒀어요.' : reason,
    };
    room.sims.get(id)?.client.send(MESSAGE.tradeClosed, msg);
  }
}

export function handleGift(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<GiftMessage>;
  if (
    !sim ||
    !isReq(m.req) ||
    typeof m.target !== 'string' ||
    !isSlotIndex(m.slot) ||
    !isQty(m.quantity)
  )
    return;
  if (room.seen(sim, m.req)) return;
  const to = room.sims.get(m.target);
  // 아직 다 들어오지 않은 사람(첫 저장을 기다리는 중)과 저장을 묶으면 주는 사람의 저장까지 기다리게 됨
  if (
    !to ||
    m.target === client.sessionId ||
    !isLive(room.ctx, to, m.target) ||
    room.entering.has(m.target)
  )
    return notice(room, client, '선물할 사람이 없어요.', 'error');
  if (room.ctx.social.blocks(to.characterId, sim.characterId))
    return notice(room, client, '그 사람에게는 선물할 수 없어요.', 'error');
  // 받는 사람이 우편 저장을 기다리는 중(mailPending)이면 나중에 (확정되지 않은 것이 선물 저장에 실리지 않게)
  if (to.mailPending)
    return notice(room, client, '상대가 우편을 정리하는 중이에요. 잠시 뒤에 주세요.', 'error');
  if (!closeEnough(room, client.sessionId, m.target))
    return notice(room, client, `${TRADE_RANGE}칸 안으로 다가가서 주세요.`, 'error');
  const slot = sim.eco.inventory[m.slot];
  const item = itemById(slot?.itemId);
  if (!slot || !item) return notice(room, client, '선물할 물건을 골라 주세요.', 'error');
  if (item.kind === 'tool') return notice(room, client, '도구는 선물할 수 없어요.', 'error');
  if (item.bound) return notice(room, client, '남에게 줄 수 없는 물건이에요.', 'error');
  if (slot.quantity < m.quantity) return notice(room, client, '개수가 모자라요.', 'error');
  const cant = giveProblem(sim.eco.skills);
  if (cant) return notice(room, client, cant, 'error');
  const gift: TradeOffer = { items: [{ itemId: item.id, quantity: m.quantity }], gold: 0 };
  const r = exchange(
    { inventory: sim.eco.inventory, gold: sim.eco.gold },
    gift,
    { inventory: to.eco.inventory, gold: to.eco.gold },
    emptyOffer(),
  );
  if (!r.ok) {
    return notice(
      room,
      client,
      r.who === 'b' ? `${to.name}님의 가방에 자리가 없어요.` : r.reason,
      'error',
    );
  }
  sim.eco.inventory = r.a.inventory;
  to.eco.inventory = r.b.inventory;
  const what = describeOffer(gift);
  void queueEconomies(room, [
    [
      sim,
      [
        {
          reason: 'gift',
          delta: 0,
          balance: sim.eco.gold,
          detail: `${to.name}에게 선물: ${what}`,
        },
      ],
    ],
    [
      to,
      [
        {
          reason: 'gift',
          delta: 0,
          balance: to.eco.gold,
          detail: `${sim.name}의 선물: ${what}`,
        },
      ],
    ],
  ]);
  sendUpdate(room, sim, { slots: r.changedA, collect: false });
  sendUpdate(room, to, { slots: r.changedB, collect: false });
  notice(room, client, `${to.name}님에게 ${what}${josa(what, '을')} 선물했어요.`, 'social');
  notice(room, to.client, `${sim.name}님이 ${what}${josa(what, '을')} 선물했어요!`, 'social');
}
