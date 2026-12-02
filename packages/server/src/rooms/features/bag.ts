// MapRoom 기능: 가방 확장 ───────────────────────────────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  BAG_TICKET_ID,
  giveToQuest,
  inBag,
  ticketProblem,
  ticketsEarned,
  totalLevel,
  widen,
  type BagQuestMessage,
  type BagTicketMessage,
  addItem,
  itemById,
  removeAt,
} from '@mmo/shared';
import { type Sim, isReq } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendInventory, sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 가방 확장 ─────────────────────────────────────────
/** 숙련도 합계가 8·12·16을 넘으면 가방 확장권 (가방이 차 있으면 자리가 생긴 뒤 다음 기회에) */
export function grantTickets(room: RoomCore, sim: Sim) {
  const earned = ticketsEarned(totalLevel(sim.eco.skills));
  const changed: number[] = [];
  while (sim.eco.bag.tickets < earned) {
    const r = addItem(sim.eco.inventory, BAG_TICKET_ID, 1);
    if (!r.ok) {
      notice(
        room,
        sim.client,
        '가방 확장권을 받을 자리가 없어요. 한 칸을 비우면 다음에 레벨이 오르거나 다시 들어올 때 받아요.',
        'error',
      );
      break;
    }
    sim.eco.inventory = r.inventory;
    sim.eco.bag = { ...sim.eco.bag, tickets: sim.eco.bag.tickets + 1 };
    changed.push(...r.changed);
    notice(
      room,
      sim.client,
      `숙련도 합계 보상: 가방 확장권을 받았어요! 툴바에서 고르고 스페이스로 쓰면 가방 +2칸`,
      'town',
    );
  }
  if (changed.length > 0) {
    void queueEconomySave(room, sim, []);
    sendUpdate(room, sim, { slots: changed, bag: true });
  }
}

/** 가방 확장권 쓰기: +2칸 */
export function handleBagTicket(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const slot = (msg as Partial<BagTicketMessage> | null)?.slot;
  if (!sim || !inBag(sim.eco.inventory, slot)) return;
  if (sim.eco.inventory[slot]?.itemId !== BAG_TICKET_ID) return;
  const problem = ticketProblem(sim.eco.bag);
  if (problem) return notice(room, client, problem, 'error');
  const used = removeAt(sim.eco.inventory, slot, 1).inventory;
  const w = widen(used, sim.eco.bag);
  sim.eco.inventory = w.inventory;
  sim.eco.bag = w.bag;
  void queueEconomySave(room, sim, []);
  sendInventory(room, sim);
  notice(room, client, `가방이 ${w.bag.size}칸이 됐어요!`, 'harvest');
}

/** 잡화점 주인 특수 의뢰에 내기 (끝내면 +2칸) */
export function handleBagQuest(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<BagQuestMessage>;
  if (!sim || !isReq(m.req) || typeof m.itemId !== 'string') return;
  if (room.seen(sim, m.req)) return;
  if (!room.near(client, 'npc_shop'))
    return notice(room, client, '잡화점 주인에게 가까이 가세요.', 'error');
  const before = sim.eco.bag.size;
  const r = giveToQuest(sim.eco.bag, sim.eco.skills, sim.eco.inventory, m.itemId);
  if (!r.ok) return notice(room, client, r.reason, 'error');
  sim.eco.inventory = r.inventory;
  sim.eco.bag = r.bag;
  void queueEconomySave(room, sim, []);
  if (r.bag.size > before) {
    sendInventory(room, sim);
    notice(room, client, `특수 의뢰 완료! 가방이 ${r.bag.size}칸이 됐어요.`, 'town');
  } else {
    sendUpdate(room, sim, { slots: r.changed, bag: true });
    notice(room, client, `${itemById(m.itemId)?.name ?? m.itemId} ${r.given}개를 냈어요.`, 'info');
  }
}
