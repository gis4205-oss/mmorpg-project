// MapRoom 기능: 차단·신고 ───────────────────────────────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  NAME_MAX_LENGTH,
  BLOCK_MAX,
  REPORT_GAP_MS,
  cleanReportReason,
  type BlockMessage,
  type BlocksMessage,
  type ReportMessage,
  sortBag,
  type UnshipMessage,
  type DiscardMessage,
  MARKET_KINDS,
  MESSAGE,
  addItem,
  sellPriceFor,
  sellPerkBonus,
  isSlotIndex,
  itemById,
  removeAt,
  discardProblem,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type SellMessage,
  type ShipReportMessage,
} from '@mmo/shared';
import { type Sim, isQty, isReq } from '../roomTypes.ts';
import { marketSaleFor, sendMarket, takeMarketBonus } from './market.ts';
import {
  noteFound,
  noteFurniture,
  queueEconomySave,
  sendCollection,
  takeGains,
} from './collection.ts';
import { notice } from './guestbook.ts';
import { resetConfirms } from './trade.ts';
import type { RoomCore } from '../MapRoom.ts';
import { atBuyerOf } from './shopKeepers.ts';

// ── 차단·신고 ─────────────────────────────────────────
export async function sendBlocks(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const blocked = await room.ctx.store.listBlocks(sim.characterId);
  client.send(MESSAGE.blocks, { blocked } satisfies BlocksMessage);
}

/** 이름으로 차단·풀기. 차단하면 그 사람의 귓속말·채팅·이모트·편지·방명록·거래·선물을 받지 않음 (화면에서는 흐리게 — client ui/people.ts) */
export async function handleBlock(room: RoomCore, client: Client, msg: unknown, on: boolean) {
  const sim = room.sims.get(client.sessionId);
  const name = (msg as Partial<BlockMessage> | null)?.name;
  if (!sim || typeof name !== 'string' || !name.trim()) return;
  const target = await room.ctx.store.findCharacterByName(name.trim().slice(0, NAME_MAX_LENGTH));
  if (!target) return notice(room, client, `'${name}' 이름의 캐릭터가 없어요.`, 'error');
  if (target.id === sim.characterId)
    return notice(room, client, '나를 차단할 수는 없어요.', 'error');
  if (on && (await room.ctx.store.listBlocks(sim.characterId)).length >= BLOCK_MAX)
    return notice(room, client, `차단은 ${BLOCK_MAX}명까지예요.`, 'error');
  try {
    await room.ctx.social.setBlock(sim.characterId, target.id, on);
  } catch (err) {
    console.error('[block] 저장 실패', err);
    return notice(room, client, '바꾸지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
  }
  notice(
    room,
    client,
    on
      ? `${target.name}님을 차단했어요. 귓속말·채팅·이모트·편지·방명록·거래·선물을 받지 않고, 화면에서도 흐리게 보여요. (친구 창에서 풀 수 있어요)`
      : `${target.name}님 차단을 풀었어요.`,
    'social',
  );
  await sendBlocks(room, client);
  // 차단하면 맡긴 밭일이 끝남 → 친구 목록의 표시도
  if (on)
    await Promise.all([
      room.ctx.social.pushFriends(sim.characterId),
      room.ctx.social.pushFriends(target.id),
    ]);
}

/** 운영자에게 신고 (사유와 함께 DB에, 같은 사람은 10분에 한 번) */
export async function handleReport(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<ReportMessage>;
  if (!sim || typeof m.name !== 'string') return;
  const reason = cleanReportReason(m.reason);
  if (!reason) return notice(room, client, '신고 사유를 적어 주세요.', 'error');
  let target: Awaited<ReturnType<typeof room.ctx.store.findCharacterByName>>;
  try {
    target = await room.ctx.store.findCharacterByName(m.name.trim().slice(0, NAME_MAX_LENGTH));
  } catch (err) {
    console.error('[report] 대상 찾기 실패', err);
    return notice(room, client, '신고를 보내지 못했어요. 잠시 뒤 다시 해 주세요.', 'error');
  }
  if (!target || target.id === sim.characterId) return;
  if (!room.ctx.social.reportGate(sim.characterId, target.id, Date.now(), REPORT_GAP_MS))
    return notice(room, client, '이미 신고했어요. 운영자가 확인할게요.', 'info');
  try {
    await room.ctx.store.saveReport({ reporterId: sim.characterId, targetId: target.id, reason });
  } catch (err) {
    console.error('[report] 저장 실패', err);
    room.ctx.social.reportFailed(sim.characterId, target.id);
    return notice(room, client, '신고를 보내지 못했어요. 잠시 뒤 다시 해 주세요.', 'error');
  }
  console.log(`[report] ${sim.name} → ${target.name}: ${reason}`);
  notice(room, client, `${target.name}님을 신고했어요. 운영자가 확인할게요. 고마워요.`, 'social');
}

/** 출하함에 넣은 것을 아침 6시 전에 되찾기 (통째로, 가방에 자리가 있어야) */
export function handleUnship(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<UnshipMessage>;
  if (!sim || !isReq(m.req) || !Number.isInteger(m.index)) return;
  if (room.seen(sim, m.req)) return;
  if (!room.near(client, 'shipping_bin'))
    return notice(room, client, '출하함 가까이에서 꺼낼 수 있어요.', 'error');
  const entry = sim.eco.shipping[m.index!];
  if (!entry) return;
  const r = addItem(sim.eco.inventory, entry.itemId, entry.quantity);
  if (!r.ok) return notice(room, client, '가방에 자리가 없어요.', 'error');
  sim.eco.inventory = r.inventory;
  sim.eco.shipping = sim.eco.shipping.filter((_, i) => i !== m.index);
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: r.changed, shipping: true });
  notice(
    room,
    client,
    `${itemById(entry.itemId)?.name ?? entry.itemId} ${entry.quantity}개를 출하함에서 꺼냈어요.`,
    'info',
  );
}

/** 가방 칸 버리기 (귀속 물건·하나뿐인 농기구는 안 됨 — shared discardProblem). 되돌릴 수 없어서 화면에서 한 번 더 물어봄 */
export function handleDiscard(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<DiscardMessage>;
  if (!sim || !isReq(m.req) || !isSlotIndex(m.slot) || !isQty(m.quantity)) return;
  if (room.seen(sim, m.req)) return;
  const item = itemById(sim.eco.inventory[m.slot]?.itemId);
  if (!item) return;
  const why = discardProblem(sim.eco.inventory, m.slot);
  if (why) return notice(room, client, why, 'error');
  const removed = removeAt(sim.eco.inventory, m.slot, m.quantity);
  if (!removed.ok) return notice(room, client, '개수가 모자라요.', 'error');
  sim.eco.inventory = removed.inventory;
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: [m.slot] });
  notice(room, client, `${item.name} ${m.quantity}개를 버렸어요.`, 'info');
}

/** 가방 정리: 툴바는 그대로, 같은 물건 모으고 종류 순으로 */
export function handleSortBag(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const before = sim.eco.inventory;
  const after = sortBag(before);
  const changed = after.flatMap((s, i) =>
    s?.itemId === before[i]?.itemId && s?.quantity === before[i]?.quantity ? [] : [i],
  );
  // 눌러도 바뀐 게 없으면 고장 난 줄 앎 → 툴바는 정리하지 않는다는 것까지 알려 줌
  if (changed.length === 0)
    return notice(room, client, '이미 정리돼 있어요. (툴바 1~0칸은 자리를 바꾸지 않아요)', 'info');
  sim.eco.inventory = after;
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: changed });
  notice(
    room,
    client,
    '가방을 정리했어요. (툴바 1~0칸은 자리 그대로, 같은 물건은 툴바 칸에 모음)',
    'info',
  );
}

export function handleSell(room: RoomCore, client: Client, msg: unknown, mode: 'sell' | 'ship') {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<SellMessage>;
  if (!sim || !isReq(m.req) || !isSlotIndex(m.slot) || !isQty(m.quantity)) return;
  if (room.seen(sim, m.req)) return;
  if (mode === 'ship' && !room.near(client, 'shipping_bin'))
    return notice(room, client, '출하함 가까이에서 넣을 수 있어요.', 'error');
  const slot = sim.eco.inventory[m.slot];
  const item = itemById(slot?.itemId);
  if (!slot || !item?.sellPrice) return notice(room, client, '팔 수 없는 물건이에요.', 'error');
  // 마을 상점: 그 물건을 사 주는 가게 주인 곁에서만 (shared shops.ts buyerOf)
  if (mode === 'sell' && !atBuyerOf(room, client, item)) return;
  // 오늘의 귀한 것 (market.ts): 기준가 + 오늘 남은 만큼의 웃돈
  const baseUnit = sellPriceFor(
    item.id,
    item.sellPrice,
    sim.eco.skills,
    sellPerkBonus(item.id, sim.eco.perks),
  );
  const sale = marketSaleFor(room, sim, item.id, baseUnit, m.quantity);
  // 화면이 본 합보다 낮아졌으면(06시가 지나 귀한 것이 바뀜·앞선 판매로 오늘 귀한 값을 다 받음) 팔지 않고 다시 물음
  // (올랐으면 그냥 팖)
  if (typeof m.expect === 'number' && Number.isFinite(m.expect) && sale.total < m.expect) {
    sendMarket(room, sim);
    return notice(
      room,
      client,
      `값이 바뀌었어요. 지금 ${item.name} ${m.quantity}개는 ${sale.total}G예요. 다시 확인해 주세요.`,
      'error',
    );
  }
  const removed = removeAt(sim.eco.inventory, m.slot, m.quantity);
  if (!removed.ok) return notice(room, client, '개수가 모자라요.', 'error');
  sim.eco.inventory = removed.inventory;
  takeMarketBonus(sim, sale);
  const total = sale.total;
  const extra = sale.bonus > 0 ? ` (귀한 값 +${sale.bonus}G)` : '';

  if (mode === 'sell') {
    sim.eco.gold += total;
    void queueEconomySave(room, sim, [
      {
        reason: 'sell',
        delta: total,
        balance: sim.eco.gold,
        // 귀한 값으로 판 것만 개당 값·웃돈을 같이 (경제 탭에서 "시세로 더 번 골드")
        detail: `${item.id} x${m.quantity}${sale.bonus > 0 ? ` @${sale.unit} +${sale.bonus}` : ''}`,
      },
    ]);
    sendUpdate(room, sim, { slots: [m.slot], gold: true });
    notice(
      room,
      client,
      `${item.name} ${m.quantity}개를 팔았어요. (+${total}G${extra})`,
      'harvest',
    );
  } else {
    const today = room.worldClock.today();
    const same = sim.eco.shipping.find((e) => e.itemId === item.id && e.day === today);
    // 넣은 때 값으로 고정: 그 줄의 골드 합 (예전 기록에 값이 없으면 지금 기준가로 채움)
    if (same) {
      same.value = (same.value ?? baseUnit * same.quantity) + total;
      same.quantity += m.quantity;
    } else
      sim.eco.shipping.push({ itemId: item.id, quantity: m.quantity, day: today, value: total });
    void queueEconomySave(room, sim, []);
    sendUpdate(room, sim, { slots: [m.slot], shipping: true });
    notice(
      room,
      client,
      `${item.name} ${m.quantity}개를 출하함에 넣었어요. 내일 아침 ${total}G${extra}`,
      'info',
    );
  }
  // 남은 웃돈이 바뀌었으면 화면에도
  if (sale.bonus > 0) sendMarket(room, sim);
}

/** 넣은 날보다 날짜가 지난 출하함 아이템을 골드로 */
export async function settleShipping(room: RoomCore, sim: Sim, today: number) {
  const due = sim.eco.shipping.filter((e) => e.day < today);
  if (due.length === 0) return;
  // 넣은 때 정해진 값 (오늘의 귀한 것). 예전 기록(값 없음)은 기준가
  const valueOf = (e: (typeof due)[number]) =>
    e.value ??
    sellPriceFor(
      e.itemId,
      itemById(e.itemId)?.sellPrice ?? 0,
      sim.eco.skills,
      sellPerkBonus(e.itemId, sim.eco.perks),
    ) * e.quantity;
  const total = due.reduce((sum, e) => sum + valueOf(e), 0);
  // 귀한 값으로 더 받은 것 (경제 탭 "시세로 더 번 골드" — 넣은 때 값 − 지금 기준가)
  // 시세가 붙지 않는 것(가구 등)은 값이 바뀌어도 웃돈이 아님
  const bonusOf = (e: (typeof due)[number]) =>
    e.value === undefined || !isMarketKind(itemById(e.itemId)?.kind)
      ? 0
      : Math.max(
          0,
          e.value -
            sellPriceFor(
              e.itemId,
              itemById(e.itemId)?.sellPrice ?? 0,
              sim.eco.skills,
              sellPerkBonus(e.itemId, sim.eco.perks),
            ) *
              e.quantity,
        );
  sim.eco.shipping = sim.eco.shipping.filter((e) => e.day >= today);
  sim.eco.gold += total;
  const detail = due
    .map((e) => {
      const bonus = bonusOf(e);
      return `${e.itemId} x${e.quantity} =${valueOf(e)}${bonus > 0 ? ` +${bonus}` : ''}`;
    })
    .join(', ');
  const save = queueEconomySave(room, sim, [
    { reason: 'ship', delta: total, balance: sim.eco.gold, detail },
  ]);
  sendUpdate(room, sim, { gold: true, shipping: true });
  // 팔린 것: 화면이 아직 준비되지 않았으면 모아 두었다가 hello에서 (sendShipReport)
  const waiting = waitingReports(room);
  const mine =
    waiting.get(sim.characterId) ?? new Map<string, ShipReportMessage['entries'][number]>();
  // 넣은 날·물건으로 적음: 저장되기 전에 접속이 바뀌어 같은 출하를 다시 정산해도 두 번 세지 않음
  for (const e of due)
    mine.set(`${e.day}:${e.itemId}`, {
      itemId: e.itemId,
      quantity: e.quantity,
      value: valueOf(e),
    });
  waiting.set(sim.characterId, mine);
  if (sim.helloed && !sim.dead) sendShipReport(room, sim, false);
  await save;
}

const isMarketKind = (kind: string | undefined) =>
  (MARKET_KINDS as readonly (string | undefined)[]).includes(kind);

/** 아직 화면에 알리지 못한 출하 정산 (캐릭터 → "넣은 날:물건" → 팔린 것). 접속이 아니라 캐릭터마다 —
 * 화면이 준비되기 전에 다른 접속으로 바뀌거나 맵을 떠나는 사이 정산돼도 다음 접속의 hello에서 알림 */
type Waiting = Map<string, Map<string, ShipReportMessage['entries'][number]>>;
const waitingByServer = new WeakMap<RoomCore['ctx'], Waiting>();
function waitingReports(room: RoomCore): Waiting {
  let w = waitingByServer.get(room.ctx);
  if (!w) waitingByServer.set(room.ctx, (w = new Map()));
  return w;
}

/** 아침 출하 정산에서 팔린 것과 알림 (한 번). late = 화면이 준비되기 전에 정산된 것 */
export function sendShipReport(room: RoomCore, sim: Sim, late: boolean) {
  const waiting = waitingReports(room);
  const mine = waiting.get(sim.characterId);
  if (!mine) return;
  waiting.delete(sim.characterId);
  const sold = new Map<string, ShipReportMessage['entries'][number]>();
  for (const e of mine.values()) {
    const s = sold.get(e.itemId) ?? { itemId: e.itemId, quantity: 0, value: 0 };
    s.quantity += e.quantity;
    s.value += e.value;
    sold.set(e.itemId, s);
  }
  const entries = [...sold.values()];
  const gold = entries.reduce((sum, e) => sum + e.value, 0);
  sim.client.send(MESSAGE.shipReport, { gold, entries, late } satisfies ShipReportMessage);
  notice(room, sim.client, `출하 정산: +${gold}G`, 'harvest');
}

/** 출하함 한 줄 (넣은 때 정해진 골드 합도) */
const shippingView = ({ itemId, quantity, value }: Sim['eco']['shipping'][number]) => ({
  itemId,
  quantity,
  ...(value !== undefined ? { value } : {}),
});

export function sendInventory(room: RoomCore, sim: Sim) {
  takeGains(room, sim);
  sim.client.send(MESSAGE.inventory, {
    gold: sim.eco.gold,
    slots: sim.eco.inventory,
    shipping: sim.eco.shipping.map(shippingView),
    farmLevel: sim.eco.farmLevel,
    bag: sim.eco.bag,
  } satisfies InventoryMessage);
}

/** 바뀐 칸·골드·출하함만 보냄 (inventoryUpdate) */
export function sendUpdate(
  room: RoomCore,
  sim: Sim,
  what: {
    slots?: number[];
    gold?: boolean;
    shipping?: boolean;
    farm?: boolean;
    bag?: boolean;
    /** false: 늘어난 아이템을 도감에 기록하지 않음 (거래·선물·편지·상자에서 꺼냄) */
    collect?: boolean;
    /** false: 가구 도감에도 기록하지 않음 (우편 받기 — 저장이 확정된 뒤에 따로 기록) */
    furniture?: boolean;
  },
) {
  const msg: InventoryUpdateMessage = {};
  if (what.slots?.length) {
    msg.slots = [...new Set(what.slots)].map((i) => [i, sim.eco.inventory[i] ?? null]);
  }
  if (what.gold) msg.gold = sim.eco.gold;
  if (what.farm) msg.farmLevel = sim.eco.farmLevel;
  if (what.bag) msg.bag = sim.eco.bag;
  if (what.shipping) msg.shipping = sim.eco.shipping.map(shippingView);
  sim.client.send(MESSAGE.inventoryUpdate, msg);
  // 거래 중에 가방·골드가 바뀌면 양쪽 확인을 풀고 다시 보여 줌
  const trade = room.trades.get(sim.client.sessionId);
  if (trade && (what.slots?.length || what.gold)) resetConfirms(room, trade);
  // 늘어난 아이템 → 도감 (내가 채집·낚시·수확·요리·땅 파기로 얻은 것만, 거래·선물·편지·상자는 빼고).
  // 얻은 알림("+1 산딸기")이 먼저 보이도록 지금 처리가 끝난 뒤에
  const gained = takeGains(room, sim);
  if (what.collect !== false && gained.length)
    queueMicrotask(() => {
      if (room.sims.get(sim.client.sessionId) === sim) noteFound(room, sim, gained);
    });
  // 가구 도감은 보상이 없어서 거래·선물·편지·상자로 받은 가구도 기록 (도감 아이템은 위에서 빠짐)
  else if (gained.length && what.furniture !== false)
    queueMicrotask(() => {
      if (room.sims.get(sim.client.sessionId) !== sim) return;
      const added = noteFurniture(room, sim, gained);
      if (added.length) sendCollection(room, sim, added);
    });
}
