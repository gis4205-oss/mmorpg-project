// MapRoom 기능: 마을 축제 (shared/src/festival.ts) ────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  MESSAGE,
  removeItem,
  isSlotIndex,
  itemById,
  removeAt,
  type FestivalMessage,
  type FestivalEnterMessage,
  festivalScore,
} from '@mmo/shared';
import { isReq } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { changedSlots } from './mail.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 마을 축제 (shared/src/festival.ts) ──────────────
/** 게시판에서 출품: 주제에 맞는 물건 하나 (점수 = 판매가). 더 좋은 것으로만 바꿀 수 있음 */
export async function handleFestivalEnter(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<FestivalEnterMessage>;
  if (!sim || !isReq(m.req) || !isSlotIndex(m.slot)) return;
  if (room.seen(sim, m.req)) return;
  if (!room.near(client, 'npc_board'))
    return notice(room, client, '마을 게시판 앞에서 출품할 수 있어요.', 'error');
  await room.ctx.festival.ready;
  const f = room.ctx.festival.active();
  if (!f) return notice(room, client, '지금은 축제 기간이 아니에요.', 'error');
  const s = sim.eco.inventory[m.slot!];
  if (!s) return;
  const score = festivalScore(s.itemId, f.theme);
  if (score <= 0) return notice(room, client, '이번 축제 주제에 맞지 않는 물건이에요.', 'error');
  const itemId = s.itemId;
  const r = await room.ctx.festival.enter({
    characterId: sim.characterId,
    name: sim.name,
    itemId,
    score,
  });
  if (!r.ok) return notice(room, client, r.reason, 'error');
  // 출품이 저장된 뒤 가방에서 하나 뺌 (그 사이 칸이 바뀌었으면 같은 아이템을 아무 칸에서)
  const slotNow = sim.eco.inventory[m.slot!]?.itemId === itemId ? m.slot! : -1;
  const before = sim.eco.inventory;
  sim.eco.inventory =
    slotNow >= 0
      ? removeAt(sim.eco.inventory, slotNow, 1).inventory
      : removeItem(sim.eco.inventory, itemId, 1).inventory;
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: changedSlots(room, before, sim.eco.inventory), collect: false });
  notice(
    room,
    client,
    `${itemById(itemId)?.name ?? itemId}을(를) 출품했어요! ${score}점, 지금 ${r.rank}등`,
    'town',
  );
  client.send(
    MESSAGE.festival,
    room.ctx.festival.message(sim.characterId) satisfies FestivalMessage,
  );
}
