// MapRoom 기능: 섬 이사 (island.ts ISLAND_MOVE_PRICE, docs/ISLAND_DESIGN.md 8장) — 잡화점에서 골드를 내고 새 섬으로.
// 농장의 꾸미기·작물·스프링클러를 다 치운 뒤에만 (좌표가 새 섬에서 물·나무 위가 될 수 있어서). 갈아 둔 흙은 사라짐
import { type Client } from 'colyseus';
import {
  CLASSIC_ISLAND,
  ISLAND_MOVE_PRICE,
  MESSAGE,
  decorMapOf,
  islandLayout,
  islandMoveProblem,
  type IslandMoveMessage,
} from '@mmo/shared';
import { isLive, isReq } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 이사 중인 계정 (확인하는 동안 두 번 내지 않게) */
const moving = new Set<string>();

export async function handleIslandMove(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<IslandMoveMessage>;
  if (!sim || !isReq(m.req) || typeof m.seed !== 'string') return;
  if (room.seen(sim, m.req)) return;
  if (!room.near(client, 'npc_shop'))
    return notice(room, client, '잡화점 주인 가까이에서 할 수 있어요.', 'error');
  const { store, farms } = room.ctx;
  if (moving.has(sim.accountId)) return;
  moving.add(sim.accountId);
  try {
    const character = await store.findCharacterByAccount(sim.accountId);
    if (!character) return;
    const tiles = await store.loadFarm(sim.accountId);
    // 기다리는 사이 다른 곳에서 새로 접속했으면 그만 (밀려난 접속에서 골드를 빼면 공짜 이사)
    if (!isLive(room.ctx, sim, client.sessionId)) return;
    const problem = islandMoveProblem({
      gold: sim.eco.gold,
      current: character.island ?? CLASSIC_ISLAND,
      seed: m.seed,
      farmDecor: sim.eco.decor.filter((d) => decorMapOf(d) === 'farm').length,
      crops: tiles.filter((t) => t.crop).length,
      sprinklers: tiles.filter((t) => t.sprinkler).length,
    });
    if (problem) return notice(room, client, problem, 'error');
    // 골드 먼저 (한 트랜잭션으로 기록과 함께), 그다음 섬·밭
    sim.eco.gold -= ISLAND_MOVE_PRICE;
    await queueEconomySave(room, sim, [
      { reason: 'island', delta: -ISLAND_MOVE_PRICE, balance: sim.eco.gold, detail: m.seed },
    ]);
    await store.setCharacterIsland(character.id, m.seed);
    await store.saveFarm(sim.accountId, []);
    sendUpdate(room, sim, { gold: true });
    farms.setIsland(sim.accountId, m.seed);
    // 오늘 공개 중이면 섬 구경 목록의 섬도 새 섬으로
    room.ctx.openIslands.update(sim.accountId, { island: m.seed });
    client.send(MESSAGE.islandMoved, { island: m.seed });
    notice(
      room,
      client,
      `${islandLayout(m.seed).name}으로 이사했어요! 내 농장에 가 보세요. (-${ISLAND_MOVE_PRICE.toLocaleString('ko-KR')}G)`,
      'info',
    );
  } catch (err) {
    console.error('[island] 이사 실패', err);
    notice(room, client, '이사하지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
  } finally {
    moving.delete(sim.accountId);
  }
}

/** 열려 있는 내 농장 룸: 주인이 이사하면 손님을 마을로 (룸은 비면 닫히고, 다음에 새 섬으로 열림) */
export function onOwnerMoved(room: RoomCore) {
  // 옛 섬의 밭을 다시 저장하지 않게 (이사하면서 DB의 밭을 비움)
  room.farm.clear();
  room.state.tiles.clear();
  room.farmDirty = false;
  for (const s of room.sims.values()) {
    notice(room, s.client, '섬 주인이 이사했어요. 마을로 돌아가요.', 'info');
    s.client.send(MESSAGE.adminMove, { map: 'town' });
  }
}
