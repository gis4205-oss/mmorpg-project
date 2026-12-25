// MapRoom 기능: 캐릭터 옷 (docs/GAME_DATA.md 10장) ── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  MESSAGE,
  KNIT_WEAR,
  type KnitWearMessage,
  type OutfitBuyMessage,
  type WardrobeMessage,
  addPetClothes,
  cleanWardrobe,
  decodeOutfit,
  encodeOutfit,
  inBag,
  isKnitWear,
  itemById,
  knitWearProblem,
  outfitFromLook,
  outfitStock,
  removeAt,
  wearProblem,
  josa,
} from '@mmo/shared';
import { type Sim, isReq } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';
import { sendPet } from './pet.ts';
import { atKeeper } from './shopKeepers.ts';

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
  if (!atKeeper(room, client, 'tailor', '살 수 있어요')) return;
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

/** 털실로 짠 입을 것을 옷장에 넣음 (knit.ts): 가방의 물건 하나와 옷장을 한 저장으로 */
export function handleKnitWear(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<KnitWearMessage>;
  if (!sim || !isReq(m.req) || !inBag(sim.eco.inventory, m.slot)) return;
  if (room.seen(sim, m.req)) return;
  const id = sim.eco.inventory[m.slot]?.itemId;
  // 화면이 고른 물건과 다르면 (그사이 칸이 바뀜) 엉뚱한 것을 쓰지 않음
  if (m.itemId !== id) return notice(room, client, '가방이 바뀌었어요. 다시 골라 주세요.', 'error');
  if (!isKnitWear(id)) return;
  const owned = cleanWardrobe(sim.eco.wardrobe, sim.look);
  const problem = knitWearProblem(id, owned, sim.eco.pet);
  if (problem) return notice(room, client, problem, 'info');
  const wear = KNIT_WEAR[id]!;
  const forPet = 'pet' in wear;
  sim.eco.inventory = removeAt(sim.eco.inventory, m.slot, 1).inventory;
  if (forPet) sim.eco.pet = addPetClothes(sim.eco.pet!, wear.pet);
  else sim.eco.wardrobe = [...owned, wear.outfit];
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: [m.slot] });
  if (forPet) sendPet(sim);
  else client.send(MESSAGE.wardrobe, wardrobeOf(room, sim) satisfies WardrobeMessage);
  const name = itemById(id)!.name;
  notice(
    room,
    client,
    forPet
      ? `${name}${josa(name, '을')} 옷장에 넣었어요. 섬에서 ${sim.eco.pet!.name}에게 씌워 봐요.`
      : `${name}${josa(name, '을')} 옷장에 넣었어요. 옷장(O)의 장식에서 해 보세요.`,
    'harvest',
  );
}
