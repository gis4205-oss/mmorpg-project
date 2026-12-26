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
  logGold,
} from '@mmo/shared';
import type { GoldLogEntry } from '../../store.ts';
import { type Sim, isLive, isReq } from '../roomTypes.ts';
import { queueDayLog, returnLogs, takeLogs, dayLog } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';
import { atKeeper } from './shopKeepers.ts';

/** 이사 중인 계정 (확인하는 동안 두 번 내지 않게) */
const moving = new Set<string>();

export async function handleIslandMove(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<IslandMoveMessage>;
  if (!sim || !isReq(m.req) || typeof m.seed !== 'string') return;
  if (room.seen(sim, m.req)) return;
  if (!atKeeper(room, client, 'carpenter')) return;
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
    // 골드·기록·섬 바꾸기·밭 비우기를 한 트랜잭션으로 (하나만 실패해서 돈만 빠지거나 옛 밭이 남지 않게)
    const ok = await saveIslandMove(room, sim, m.seed);
    if (!ok) return notice(room, client, '이사하지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
    // 저장이 됐으면 접속이 바뀌었어도 열린 옛 농장 룸은 닫고(옛 밭을 다시 저장하지 않게) 공개 목록도 새 섬으로
    farms.setIsland(sim.accountId, m.seed);
    room.ctx.openIslands.update(sim.accountId, { island: m.seed });
    if (!isLive(room.ctx, sim, client.sessionId)) return;
    sendUpdate(room, sim, { gold: true });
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

/**
 * 이사 저장: 앞선 저장이 끝난 뒤, 지금 경제(골드를 뺀 것)와 새 섬·빈 밭을 한 트랜잭션으로.
 * 실패하면 골드를 돌려줌 (이사 기록은 버리고, 같이 실었던 다른 골드 기록은 다음 저장에 다시)
 */
async function saveIslandMove(room: RoomCore, sim: Sim, seed: string): Promise<boolean> {
  sim.eco.gold -= ISLAND_MOVE_PRICE;
  const moveLog: GoldLogEntry = {
    reason: 'island',
    delta: -ISLAND_MOVE_PRICE,
    balance: sim.eco.gold,
    detail: seed,
  };
  const day = dayLog(room, sim);
  logGold(day, 'island', -ISLAND_MOVE_PRICE);
  const earlier = takeLogs(room, sim, []);
  const economy = structuredClone(sim.eco);
  const withDecor = sim.decorDirty;
  sim.ecoDirty = false;
  sim.decorDirty = false;
  let ok = false;
  sim.saveChain = sim.saveChain
    .then(() =>
      room.ctx.store.saveEconomy(sim.characterId, economy, [...earlier, moveLog], withDecor, {
        island: seed,
        farm: { ownerId: sim.accountId, tiles: [] },
      }),
    )
    .then(
      () => {
        ok = true;
      },
      (err: unknown) => {
        console.error(`[island] 이사 저장 실패 ${sim.characterId}`, err);
        sim.eco.gold += ISLAND_MOVE_PRICE;
        day.out = (day.out ?? 0) - ISLAND_MOVE_PRICE;
        sim.ecoDirty = true;
        if (withDecor) sim.decorDirty = true;
        returnLogs(room, sim, earlier);
      },
    );
  await sim.saveChain;
  // 저장이 된 뒤에 (실패하면 쓴 골드를 기록에서도 뺐음)
  if (ok) queueDayLog(room, sim);
  return ok;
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
