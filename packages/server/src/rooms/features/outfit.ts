// MapRoom 기능: 캐릭터 옷 (docs/GAME_DATA.md 10장) ── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  MESSAGE,
  type OutfitBuyMessage,
  type WardrobeMessage,
  cleanWardrobe,
  decodeOutfit,
  encodeOutfit,
  outfitFromLook,
  outfitStock,
  wearProblem,
  josa,
} from '@mmo/shared';
import { type Sim, isReq } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 캐릭터 옷 (docs/GAME_DATA.md 10장) ──
/** 옷장 (처음 옷 포함) + 입은 옷. 저장된 옷이 깨졌거나 옷장에 없으면 외형 프리셋 */
export function wardrobeOf(room: RoomCore, sim: Sim): WardrobeMessage {
  const owned = cleanWardrobe(sim.eco.wardrobe, sim.look);
  const stored = decodeOutfit(sim.eco.outfit);
  const ok = stored && !wearProblem(stored, owned, sim.look);
  return { owned, outfit: encodeOutfit(ok ? stored : outfitFromLook(sim.look)) };
}

export function handleOutfitBuy(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<OutfitBuyMessage>;
  if (!sim || !isReq(m.req) || typeof m.itemId !== 'string') return;
  if (room.seen(sim, m.req)) return;
  if (!room.near(client, 'npc_shop'))
    return notice(room, client, '잡화점 주인 가까이에서 살 수 있어요.', 'error');
  const item = outfitStock(room.worldClock.time().season).find((i) => i.id === m.itemId);
  if (!item) return notice(room, client, '이번 계절에는 팔지 않는 옷이에요.', 'error');
  const owned = cleanWardrobe(sim.eco.wardrobe, sim.look);
  if (owned.includes(item.id)) return notice(room, client, '이미 옷장에 있는 옷이에요.', 'error');
  if (sim.eco.gold < item.price)
    return notice(room, client, `골드가 모자라요. (${item.price}G 필요)`, 'error');
  sim.eco.gold -= item.price;
  sim.eco.wardrobe = [...owned, item.id];
  void queueEconomySave(room, sim, [
    { reason: 'outfit', delta: -item.price, balance: sim.eco.gold, detail: item.id },
  ]);
  sendUpdate(room, sim, { gold: true });
  client.send(MESSAGE.wardrobe, wardrobeOf(room, sim) satisfies WardrobeMessage);
  notice(
    room,
    client,
    `${item.name}${josa(item.name, '을')} 샀어요. 옷장(O)에서 입어 보세요. (-${item.price}G)`,
    'info',
  );
}
