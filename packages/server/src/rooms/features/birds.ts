// MapRoom 기능: 새 관찰 (shared birds.ts, 날아간 기록은 bugBoard.ts를 하나 더) ───────────
// - 시간대(실제 10분)마다 방에 나올 새를 한 번 정해 두고, 사람마다 아직 안 날아간 것만 보냄
// - 두 칸 안으로 다가가면 그 사람에게서만 날아감 (서버가 0.5초마다 봄)
// - 쌍안경으로 지켜보기(birdWatch): 서버가 거리를 보고 BIRD_WATCH_MS 뒤 같은 칸에 있으면 본 것
import { type Client } from 'colyseus';
import {
  BIRDS,
  BIRDS_PER_MAP,
  BIRD_FEEDER,
  BIRD_GIFTS,
  BIRD_MAPS,
  BIRD_WATCH_MS,
  BIRD_XP,
  MESSAGE,
  TILE_GID,
  TILE_SIZE,
  addItem,
  birdById,
  birdCount,
  birdGiftDue,
  birdRange,
  birdSlot,
  birdsAt,
  emptyCollection,
  groundOf,
  isSlotIndex,
  itemById,
  josa,
  spawnSpots,
  type BirdResultMessage,
  type BirdSeen,
  type BirdSpot,
  type BirdWatchMessage,
  type BirdsMessage,
  type Weather,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import { isLive, type Sim } from '../roomTypes.ts';
import { farmSpots, placeOf } from './bugs.ts';
import { holdFor, queueEconomySave, refreshTitle, sendCollection } from './collection.ts';
import { notice } from './guestbook.ts';
import { gainXp } from './residents.ts';
import { sendUpdate } from './safety.ts';

/** 방마다 지금 시간대의 새 */
export interface RoomBirds {
  slot: number;
  weather: string;
  /** 섬에 모이대가 있는지 */
  feeder: boolean;
  list: BirdSeen[];
}

/** 지켜보는 중 */
interface Watch {
  slot: number;
  i: number;
  x: number;
  y: number;
}
const watching = new WeakMap<Sim, Watch>();

/** 물에서 두 칸 안인지까지 붙인 자리 */
function spotsOf(room: RoomCore): BirdSpot[] {
  const base = room.mapId === 'farm' ? farmSpots(room) : spawnSpots(room.mapId);
  return base.map(({ x, y }) => {
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++)
        if (groundOf(room.mapData, x + dx, y + dy) === TILE_GID.WATER) return { x, y, water: true };
    return { x, y };
  });
}

export function roomBirds(room: RoomCore): RoomBirds {
  const t = room.worldClock.time();
  const slot = birdSlot(t);
  const weather = room.worldClock.weather(t.absoluteDay);
  const cur = room.birds;
  if (cur?.slot === slot && cur.weather === weather) return cur;
  const feeder =
    room.mapId === 'farm' && [...room.decor.values()].some((d) => d.kind === BIRD_FEEDER);
  const list = BIRD_MAPS.has(room.mapId)
    ? birdsAt(
        placeOf(room),
        room.mapId,
        slot,
        { season: t.season, hour: t.hour, weather: weather as Weather },
        spotsOf(room),
        BIRDS_PER_MAP + (feeder ? 1 : 0),
      )
    : [];
  return (room.birds = { slot, weather, feeder, list });
}

const left = (room: RoomCore, sim: Sim, b: RoomBirds) =>
  b.list.filter((s) => !room.ctx.birds.gone(b.slot, sim.characterId, placeOf(room), s.i));

export function sendBirds(room: RoomCore, sim: Sim) {
  if (!BIRD_MAPS.has(room.mapId)) return;
  const b = roomBirds(room);
  sim.client.send(MESSAGE.birds, { slot: b.slot, list: left(room, sim, b) } satisfies BirdsMessage);
}

const tileOf = (room: RoomCore, sim: Sim) => {
  const p = room.state.players.get(sim.client.sessionId);
  return p ? { x: Math.floor(p.x / TILE_SIZE), y: Math.floor(p.y / TILE_SIZE) } : null;
};
const far = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

const result = (sim: Sim, m: BirdResultMessage) => sim.client.send(MESSAGE.birdResult, m);

/** 0.5초마다: 새 시간대면 모두에게 새 목록, 가까이 간 사람에게서는 날아감 */
export function tickBirds(room: RoomCore) {
  const b = roomBirds(room);
  if (room.birdsTold !== b) {
    room.birdsTold = b;
    for (const sim of room.sims.values()) if (sim.helloed) sendBirds(room, sim);
  }
  for (const sim of room.sims.values()) {
    if (!sim.helloed || sim.dead) continue;
    const at = tileOf(room, sim);
    if (!at) continue;
    for (const s of left(room, sim, b)) {
      if (birdRange(far(at, s)) !== 'scared') continue;
      room.ctx.birds.caught(b.slot, sim.characterId, placeOf(room), s.i);
      result(sim, { i: s.i, seen: false, gone: true });
    }
  }
}

/** C→S 지켜보기 시작 */
export function handleBirdWatch(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<BirdWatchMessage>;
  if (!sim || !isSlotIndex(m.slot) || !BIRD_MAPS.has(room.mapId)) return;
  if (!itemById(sim.eco.inventory[m.slot]?.itemId)?.binoculars)
    return notice(room, client, '툴바에서 쌍안경을 고르세요.', 'error');
  const b = roomBirds(room);
  const bird = left(room, sim, b).find((s) => s.i === m.i);
  const at = tileOf(room, sim);
  // 막 시간대가 바뀌었거나 이미 날아간 것: 새 목록을 보내 화면을 맞춤
  if (m.at !== b.slot || !bird || !at) return sendBirds(room, sim);
  if (birdRange(far(at, bird)) !== 'ok')
    return result(sim, { i: bird.i, seen: false, gone: false });
  // 이미 지켜보는 중이면 처음 것이 끝날 때까지
  if (watching.has(sim)) return;
  const w: Watch = { slot: b.slot, i: bird.i, ...at };
  watching.set(sim, w);
  const end = () => finish(room, sim, w);
  room.clock.setTimeout(() => {
    // 우편처럼 저장이 끝나야 확정되는 일이 진행 중이면 그 뒤에 (선물이 우편이 되돌려 놓을 칸을 차지하지 않게)
    if (sim.hold) holdFor(sim, end);
    else end();
  }, BIRD_WATCH_MS);
}

function finish(room: RoomCore, sim: Sim, w: Watch) {
  if (watching.get(sim) !== w) return;
  watching.delete(sim);
  const id = sim.client.sessionId;
  if (room.sims.get(id) !== sim || !isLive(room.ctx, sim, id)) return;
  const b = roomBirds(room);
  const at = tileOf(room, sim);
  const bird = b.slot === w.slot ? left(room, sim, b).find((s) => s.i === w.i) : undefined;
  if (!bird || !at) return sendBirds(room, sim);
  if (at.x !== w.x || at.y !== w.y) return result(sim, { i: w.i, seen: false, gone: false });
  // 실컷 보여 준 새는 천천히 날아감 (같은 새를 되풀이해 보지 않게)
  room.ctx.birds.caught(b.slot, sim.characterId, placeOf(room), bird.i);
  const def = birdById(bird.id)!;
  const c = (sim.eco.collection ??= emptyCollection());
  const isNew = c.birds?.[def.id] === undefined;
  if (isNew) (c.birds ??= {})[def.id] = Date.now();
  gainXp(room, sim, 'foraging', BIRD_XP[def.grade], false);
  const due = birdGiftDue(c.birds, c.birdGifts ?? 0);
  const gift = !!due && addItem(sim.eco.inventory, due, 1).ok;
  result(sim, {
    i: bird.i,
    seen: true,
    gone: true,
    id: def.id,
    isNew,
    ...(gift ? { gift } : {}),
  });
  const n = birdCount(c.birds);
  if (isNew)
    notice(
      room,
      sim.client,
      `새 도감: ${def.name}${josa(def.name, '을')} 처음 봤어요! (${n}/${BIRDS.length})`,
      'town',
    );
  giveBirdGift(room, sim);
  if (isNew) {
    sendCollection(room, sim);
    refreshTitle(room, sim);
  }
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
}

/** 여덟·열여섯 종을 보면 꾸미기 하나씩 (가방이 차면 다음에 새를 볼 때·접속할 때) */
export function giveBirdGift(room: RoomCore, sim: Sim): boolean {
  const c = sim.eco.collection;
  const item = birdGiftDue(c?.birds, c?.birdGifts ?? 0);
  if (!c || !item) return false;
  const name = itemById(item)?.name ?? item;
  const r = addItem(sim.eco.inventory, item, 1);
  if (!r.ok) {
    notice(
      room,
      sim.client,
      `새를 ${BIRD_GIFTS[c.birdGifts ?? 0]!.count}종이나 봤어요! 가방에 한 칸을 비우고 다시 새를 보면 ${name}${josa(name, '을')} 받아요.`,
      'error',
    );
    return false;
  }
  sim.eco.inventory = r.inventory;
  c.birdGifts = (c.birdGifts ?? 0) + 1;
  sim.ecoDirty = true;
  sendUpdate(room, sim, { slots: r.changed });
  notice(
    room,
    sim.client,
    `새를 ${BIRD_GIFTS[c.birdGifts - 1]!.count}종 본 기념으로 ${name}${josa(name, '을')} 받았어요.`,
    'town',
  );
  return true;
}
