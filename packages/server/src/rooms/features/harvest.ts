// MapRoom 기능: 계절 축제 — 가을 수확제 바구니·겨울 별빛 트리·봄 꽃수레·여름 모래성 (shared/src/seasonFest.ts, 보관은 ../../seasonFest.ts)
import { type Client } from 'colyseus';
import {
  MESSAGE,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  isSlotIndex,
  itemById,
  josa,
  nearFest,
  removeAt,
  type HarvestOfferMessage,
} from '@mmo/shared';
import type { SeasonFestBoard } from '../../seasonFest.ts';
import type { ContributionSave } from '../../store.ts';
import { isLive } from '../roomTypes.ts';
import { returnLogs, takeLogs } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 가을 수확제 (MESSAGE.harvest) */
export const handleHarvest = (room: RoomCore, client: Client, msg: unknown) =>
  handleFest(room, room.ctx.harvest, client, msg);

/** 겨울 별빛 축제 (MESSAGE.starlight) */
export const handleStarlight = (room: RoomCore, client: Client, msg: unknown) =>
  handleFest(room, room.ctx.starlight, client, msg);

/** 봄 꽃 축제 (MESSAGE.blossom) */
export const handleBlossom = (room: RoomCore, client: Client, msg: unknown) =>
  handleFest(room, room.ctx.blossom, client, msg);

/** 여름 바닷가 축제 (MESSAGE.seaside) */
export const handleSeaside = (room: RoomCore, client: Client, msg: unknown) =>
  handleFest(room, room.ctx.seaside, client, msg);

/** 낸 뒤 알림 말: 한 말·모인 곳 짧은 이름 */
const DID: Record<SeasonFestBoard['fest']['id'], [did: string, short: string]> = {
  harvest: ['냈어요', '바구니'],
  starlight: ['걸었어요', '트리'],
  blossom: ['꽂았어요', '꽃수레'],
  seaside: ['붙였어요', '모래성'],
};

/** 상태 요청(내용 없음) 또는 들고 있는 것 내기 (마을 광장 축제 자리 근처, 한 번에 batch개까지) */
async function handleFest(room: RoomCore, board: SeasonFestBoard, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player) return;
  const f = board.fest;
  const m = (msg ?? {}) as Partial<HarvestOfferMessage>;
  if (m.slot === undefined) {
    await board.ready;
    if (isLive(room.ctx, sim, client.sessionId))
      client.send(MESSAGE[f.id], board.message(sim.characterId));
    return;
  }
  if (!isSlotIndex(m.slot) || room.mapId !== 'town') return;
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  if (!nearFest(f, Math.floor(player.x / TILE_SIZE), Math.floor(player.y / TILE_SIZE)))
    return notice(room, client, `광장 ${f.place} 가까이에서 낼 수 있어요.`, 'error');
  const slot = sim.eco.inventory[m.slot];
  if (!slot || !f.accepts(slot.itemId))
    // 조사는 괄호 앞 낱말에 ("가을 작물(…)을")
    return notice(
      room,
      client,
      `${f.takes}${josa(f.takes.split('(')[0]!, '을')} 들고 내 주세요.`,
      'error',
    );
  const { itemId } = slot;
  const count = Math.min(f.batch, slot.quantity);
  const r = board.offer(sim.characterId, sim.name, count);
  if (!r.ok) return notice(room, client, r.reason, 'error');
  sim.eco.inventory = removeAt(sim.eco.inventory, m.slot, count).inventory;
  // 가방에서 빠진 물건과 기여를 한 트랜잭션으로 (이 플레이어의 이전 저장 뒤에 — 마을 의뢰와 같음)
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
      console.error(`[save] ${f.name} ${sim.characterId} 저장 실패`, err);
    });
  sendUpdate(room, sim, { slots: [m.slot] });
  const name = itemById(itemId)?.name ?? itemId;
  const [did, short] = DID[f.id];
  notice(
    room,
    client,
    `${f.place}에 ${name} ${count}개를 ${did}. 내가 낸 수 ${r.mine} · ${short} ${r.total}/${f.goal}`,
    'harvest',
  );
  client.send(MESSAGE[f.id], board.message(sim.characterId));
}
