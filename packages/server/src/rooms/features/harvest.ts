// MapRoom 기능: 가을 수확제 바구니 (shared/src/harvest.ts, 보관은 ../../harvest.ts)
import { type Client } from 'colyseus';
import {
  HARVEST_BATCH,
  HARVEST_GOAL,
  MESSAGE,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  isHarvestCrop,
  isSlotIndex,
  itemById,
  nearHarvest,
  removeAt,
  type HarvestOfferMessage,
} from '@mmo/shared';
import type { ContributionSave } from '../../store.ts';
import { isLive } from '../roomTypes.ts';
import { returnLogs, takeLogs } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 상태 요청(내용 없음) 또는 들고 있는 가을 작물 내기 (마을 광장 바구니 근처, 한 번에 HARVEST_BATCH개까지) */
export async function handleHarvest(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player) return;
  const m = (msg ?? {}) as Partial<HarvestOfferMessage>;
  const { harvest } = room.ctx;
  if (m.slot === undefined) {
    await harvest.ready;
    if (isLive(room.ctx, sim, client.sessionId))
      client.send(MESSAGE.harvest, harvest.message(sim.characterId));
    return;
  }
  if (!isSlotIndex(m.slot) || room.mapId !== 'town') return;
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  if (!nearHarvest(Math.floor(player.x / TILE_SIZE), Math.floor(player.y / TILE_SIZE)))
    return notice(room, client, '광장 수확 바구니 가까이에서 낼 수 있어요.', 'error');
  const slot = sim.eco.inventory[m.slot];
  if (!slot || !isHarvestCrop(slot.itemId))
    return notice(
      room,
      client,
      '가을 작물(당근·고구마·호박·보랏빛 옥수수)을 들고 내 주세요.',
      'error',
    );
  const { itemId } = slot;
  const count = Math.min(HARVEST_BATCH, slot.quantity);
  const r = harvest.offer(sim.characterId, sim.name, count);
  if (!r.ok) return notice(room, client, r.reason, 'error');
  sim.eco.inventory = removeAt(sim.eco.inventory, m.slot, count).inventory;
  // 가방에서 빠진 작물과 기여를 한 트랜잭션으로 (이 플레이어의 이전 저장 뒤에 — 마을 의뢰와 같음)
  const economy = {
    characterId: sim.characterId,
    economy: structuredClone(sim.eco),
    logs: takeLogs(room, sim, []),
  };
  sim.ecoDirty = false;
  let sent: ContributionSave[] = [];
  sim.saveChain = sim.saveChain
    .then(() => {
      // 앞서 저장에 실패한 기여도 같이 (가방 스냅샷에는 이미 빠져 있으니)
      sent = [...sim.pendingContributions.splice(0), r.contribution];
      return room.ctx.store.saveEconomy(economy.characterId, economy.economy, economy.logs, false, {
        contributions: sent,
      });
    })
    .catch((err: unknown) => {
      // 가방·기여 모두 다음 경제 저장에 다시 (5초 안에)
      sim.ecoDirty = true;
      returnLogs(room, sim, economy.logs);
      sim.pendingContributions.unshift(...sent);
      console.error(`[save] 수확제 ${sim.characterId} 저장 실패`, err);
    });
  sendUpdate(room, sim, { slots: [m.slot] });
  const name = itemById(itemId)?.name ?? itemId;
  notice(
    room,
    client,
    `수확 바구니에 ${name} ${count}개를 냈어요. 내가 낸 수 ${r.mine} · 바구니 ${r.total}/${HARVEST_GOAL}`,
    'harvest',
  );
  client.send(MESSAGE.harvest, harvest.message(sim.characterId));
}
