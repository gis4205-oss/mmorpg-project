// MapRoom 기능: 통발 (shared/src/traps.ts) — 물가 통발 자리에 미끼를 넣어 두고 다음 날 건짐.
// 미끼 빼기·걸린 것(도감 JSON traps)과, 건진 것 넣기·기록 지우기를 저마다 한 저장으로
import { type Client } from 'colyseus';
import {
  MESSAGE,
  TRAP_BAIT,
  TRAP_XP,
  addItem,
  countItem,
  emptyCollection,
  removeItem,
  setTraps,
  smeltText,
  trapLimit,
  trapSpot,
  trapView,
  type TrapCatchMessage,
  type TrapMessage,
  type TrapsMessage,
} from '@mmo/shared';
import { type Sim, isReq } from '../roomTypes.ts';
import { noteFound, queueEconomySave, noteDid } from './collection.ts';
import { notice } from './guestbook.ts';
import { gainXp } from './residents.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 내 통발 (수와 건질 수 있는 날만 — 무엇이 걸렸는지는 보내지 않음) */
export function sendTraps(room: RoomCore, sim: Sim) {
  sim.client.send(MESSAGE.traps, {
    traps: trapView(sim.eco.collection?.traps),
  } satisfies TrapsMessage);
}

/** 이 요청을 해도 되는 자리인지 (통발 자리 앞) */
function at(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<TrapMessage>;
  if (!sim || !isReq(m.req) || room.seen(sim, m.req)) return null;
  const spot = trapSpot(room.mapId);
  if (!spot || !room.near(client, 'trap')) {
    notice(room, client, '물가의 통발 자리 앞에서 할 수 있어요.', 'error');
    return null;
  }
  return { sim, spot };
}

/** 놓기: 가진 미끼만큼, 한 자리 한도까지 (MESSAGE.trapSet) */
export function handleTrapSet(room: RoomCore, client: Client, msg: unknown) {
  const ok = at(room, client, msg);
  if (!ok) return;
  const { sim, spot } = ok;
  const c = (sim.eco.collection ??= emptyCollection());
  if (c.traps?.[spot.id])
    return notice(room, client, '여기엔 벌써 통발을 놓아 뒀어요. 건진 뒤에 다시 놓아요.', 'info');
  const n = Math.min(trapLimit(sim.eco.skills.fishing), countItem(sim.eco.inventory, TRAP_BAIT));
  if (n <= 0)
    return notice(room, client, '통발에 넣을 미끼가 없어요. 미끼는 작업대에서 만들어요.', 'error');
  const paid = removeItem(sim.eco.inventory, TRAP_BAIT, n);
  sim.eco.inventory = paid.inventory;
  const clock = room.worldClock;
  c.traps = {
    ...c.traps,
    [spot.id]: setTraps(
      spot,
      n,
      clock.today(),
      clock.time().season,
      sim.eco.skills.fishing,
      room.ctx.rand,
    ),
  };
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: paid.changed });
  sendTraps(room, sim);
  notice(room, client, `통발 ${n}개를 물에 내렸어요. 내일 아침에 건지러 와요.`, 'harvest');
}

/** 건지기: 다 들어갈 때만 (MESSAGE.trapPull) */
export function handleTrapPull(room: RoomCore, client: Client, msg: unknown) {
  const ok = at(room, client, msg);
  if (!ok) return;
  const { sim, spot } = ok;
  const c = sim.eco.collection;
  const set = c?.traps?.[spot.id];
  if (!c || !set) return notice(room, client, '여기에 놓아 둔 통발이 없어요.', 'error');
  if (set.readyDay > room.worldClock.today())
    return notice(room, client, '아직 조용해요. 내일 아침에 건지면 돼요.', 'info');
  let inventory = sim.eco.inventory;
  const changed = new Set<number>();
  for (const g of set.got) {
    const r = addItem(inventory, g.itemId, g.quantity);
    if (!r.ok)
      return notice(
        room,
        client,
        '가방에 자리가 모자라요. 비우고 오면 그대로 건질 수 있어요.',
        'error',
      );
    inventory = r.inventory;
    for (const i of r.changed) changed.add(i);
  }
  sim.eco.inventory = inventory;
  noteDid(
    room,
    sim,
    set.got.map((g) => [g.itemId, g.quantity] as const),
  );
  const rest = { ...c.traps };
  delete rest[spot.id];
  if (Object.keys(rest).length) c.traps = rest;
  else delete c.traps;
  gainXp(room, sim, 'fishing', TRAP_XP * set.n, false);
  noteFound(
    room,
    sim,
    set.got.map((g) => g.itemId),
    false,
  );
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: [...changed] });
  sendTraps(room, sim);
  client.send(MESSAGE.trapCatch, { got: set.got } satisfies TrapCatchMessage);
  notice(room, client, `통발을 건졌어요! ${smeltText(set.got)}`, 'harvest');
}
