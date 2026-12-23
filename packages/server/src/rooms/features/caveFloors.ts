// MapRoom 기능: 동굴 층 (shared/src/caveFloors.ts) — 구덩이 앞에서 밧줄을 걸면 그 뒤로 언제든 내려갈 수 있음.
// 밧줄 빼기와 깊이(도감 JSON caveDepth)를 한 저장으로
import { type Client } from 'colyseus';
import {
  CAVE_ROPE,
  MAP_NAMES,
  MESSAGE,
  canGoDown,
  caveHole,
  countItem,
  emptyCollection,
  removeItem,
  type RopeHungMessage,
  type RopeMessage,
} from '@mmo/shared';
import { isReq } from '../roomTypes.ts';
import { queueEconomySave, sendCollection } from './collection.ts';
import { notice } from './guestbook.ts';
import { gainXp } from './residents.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 구덩이에 밧줄 걸기 (MESSAGE.rope) */
export function handleRope(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<RopeMessage>;
  if (!sim || !isReq(m.req) || room.seen(sim, m.req)) return;
  const floor = caveHole(room.mapId);
  if (!floor || !room.near(client, 'rope'))
    return notice(room, client, '동굴 구덩이 앞에서 할 수 있어요.', 'error');
  const c = (sim.eco.collection ??= emptyCollection());
  if (canGoDown(floor.map, c.caveDepth))
    return notice(room, client, '밧줄은 벌써 걸려 있어요. 구덩이로 내려가면 돼요.', 'info');
  if (countItem(sim.eco.inventory, CAVE_ROPE) < floor.ropes)
    return notice(
      room,
      client,
      `밧줄 ${floor.ropes}개가 있어야 바닥까지 닿아요. 밧줄은 작업대에서 만들어요.`,
      'error',
    );
  const paid = removeItem(sim.eco.inventory, CAVE_ROPE, floor.ropes);
  sim.eco.inventory = paid.inventory;
  c.caveDepth = floor.depth;
  gainXp(room, sim, 'foraging', floor.xp, false);
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: paid.changed });
  sendCollection(room, sim);
  client.send(MESSAGE.ropeHung, { map: floor.map } satisfies RopeHungMessage);
  notice(
    room,
    client,
    `밧줄을 단단히 묶었어요. 이제 언제든 ${MAP_NAMES[floor.map]}에 내려갈 수 있어요.`,
    'info',
  );
}
