// MapRoom 기능: 마을 축제 (shared/src/festival.ts) ────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  MESSAGE,
  addItem,
  isSlotIndex,
  itemById,
  removeAt,
  type FestivalMessage,
  type FestivalEnterMessage,
  festivalScore,
  josa,
} from '@mmo/shared';
import { isLive, isReq } from '../roomTypes.ts';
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
  if (!isLive(room.ctx, sim, client.sessionId)) return;
  const f = room.ctx.festival.active();
  if (!f) return notice(room, client, '지금은 축제 기간이 아니에요.', 'error');
  const s = sim.eco.inventory[m.slot!];
  if (!s) return;
  const score = festivalScore(s.itemId, f.theme);
  if (score <= 0) return notice(room, client, '이번 축제 주제에 맞지 않는 물건이에요.', 'error');
  const itemId = s.itemId;
  // 먼저 가방에서 하나 빼서 저장 (기다리는 사이 팔거나 버려서 물건을 지키고 출품만 남는 일이 없게)
  const before = sim.eco.inventory;
  sim.eco.inventory = removeAt(sim.eco.inventory, m.slot!, 1).inventory;
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: changedSlots(room, before, sim.eco.inventory), collect: false });
  const r = await room.ctx.festival.enter({
    characterId: sim.characterId,
    name: sim.name,
    itemId,
    score,
  });
  if (!r.ok) {
    // 출품이 안 됐으면 돌려줌 (자리가 없으면 그대로 잃지 않게 아무 칸에)
    const back = addItem(sim.eco.inventory, itemId, 1);
    if (back.ok) {
      const prev = sim.eco.inventory;
      sim.eco.inventory = back.inventory;
      void queueEconomySave(room, sim, []);
      sendUpdate(room, sim, { slots: changedSlots(room, prev, sim.eco.inventory), collect: false });
    }
    return notice(room, client, r.reason, 'error');
  }
  notice(
    room,
    client,
    `${itemById(itemId)?.name ?? itemId}${josa(itemById(itemId)?.name ?? itemId, '을')} 출품했어요! ${score}점, 지금 ${r.rank}등`,
    'town',
  );
  client.send(
    MESSAGE.festival,
    room.ctx.festival.message(sim.characterId) satisfies FestivalMessage,
  );
}
