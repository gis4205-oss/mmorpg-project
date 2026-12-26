// 새 관찰 (shared birds.ts, rooms/features/birds.ts): 지켜보기·움직이면 그만·다가가면 그 사람에게서만 날아감·선물
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  BIRDS,
  BIRDS_PER_MAP,
  BIRD_WATCH_MS,
  BIRD_XP,
  MESSAGE,
  TILE_SIZE,
  addItem,
  birdById,
  countItem,
  emptyBag,
  emptyCollection,
  emptyInventory,
  emptySkills,
  tileCenter,
  type BirdResultMessage,
  type BirdsMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { giveBirdGift } from '../src/rooms/features/birds.ts';
import { holdFor } from '../src/rooms/features/collection.ts';
import { LOOK_ONLY_BLOCKED } from '../src/rooms/features/invites.ts';
import type { MapState, createMapRoom } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2704;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;
type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

describe('쌍안경', () => {
  let t: Booted;
  let n = 0;
  beforeAll(async () => {
    // 봄 1일 맑은 낮
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000),
      saveIntervalMs: 60_000,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(items: [string, number][] = [['binoculars', 1]]) {
    const u = await t.makeUser(`bird${++n}`, {
      map: 'forest',
      ...tileCenter({ tileX: 3, tileY: 3 }),
    });
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 100,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: 100, balance: 100 }],
    );
    return u;
  }

  interface Session {
    room: Room;
    birds: BirdsMessage[];
    results: BirdResultMessage[];
    notices: NoticeMessage[];
    slots: Inventory;
  }
  async function join(u: User): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('forest', {});
    const s: Session = { room, birds: [], results: [], notices: [], slots: [] };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.birds, (m: BirdsMessage) => s.birds.push(m));
    room.onMessage(MESSAGE.birdResult, (m: BirdResultMessage) => s.results.push(m));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => (s.slots = m.slots));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    // 들어오는 자리가 새와 가까우면 바로 날아가므로 구석으로
    const c = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const p = c.state.players.get(room.sessionId)!;
    p.x = 0;
    p.y = 0;
    room.send(MESSAGE.hello);
    room.send(MESSAGE.inventory);
    await vi.waitFor(() => {
      expect(s.slots.length).toBeGreaterThan(0);
      expect(s.birds.length).toBeGreaterThan(0);
    });
    return s;
  }
  const core = (s: Session) => t.colyseus.getRoomById(s.room.roomId) as unknown as RoomCore;
  const simOf = (s: Session, u: User) =>
    [...core(s).sims.values()].find((x) => x.characterId === u.character.id)!;
  const goTo = (s: Session, at: { x: number; y: number }, off: number) => {
    const p = (core(s).state as MapState).players.get(s.room.sessionId)!;
    p.x = (at.x + off) * TILE_SIZE + 8;
    p.y = at.y * TILE_SIZE + 8;
  };
  const watch = (s: Session, i: number, at = s.birds.at(-1)!.slot, slot = 0) =>
    s.room.send(MESSAGE.birdWatch, { slot, at, i });

  it('가만히 지켜보면 도감·숙련에 남고 날아감. 남에게는 그대로, 나갔다 와도 그대로', async () => {
    const [ua, ub] = [await user(), await user()];
    const [a, b] = [await join(ua), await join(ub)];
    expect(a.birds.at(-1)!.list).toHaveLength(BIRDS_PER_MAP);
    expect(b.birds.at(-1)).toEqual(a.birds.at(-1));
    const bird = a.birds.at(-1)!.list[0]!;
    // 멀면 안 보임
    goTo(a, bird, 9);
    watch(a, bird.i);
    await vi.waitFor(() => expect(a.results).toEqual([{ i: bird.i, seen: false, gone: false }]));
    goTo(a, bird, 4);
    watch(a, bird.i);
    watch(a, bird.i);
    await wait(BIRD_WATCH_MS - 700);
    expect(a.results).toHaveLength(1);
    await vi.waitFor(() => expect(a.results).toHaveLength(2), { timeout: 3000 });
    expect(a.results[1]).toEqual({ i: bird.i, seen: true, gone: true, id: bird.id, isNew: true });
    const sim = simOf(a, ua);
    expect(Object.keys(sim.eco.collection!.birds!)).toEqual([bird.id]);
    expect(sim.eco.skills.foraging).toBe(BIRD_XP[birdById(bird.id)!.grade]);
    expect(a.notices.at(-1)!.text).toContain(`(1/${BIRDS.length})`);
    // 같은 새는 이제 없음, 친구에게는 있음
    watch(a, bird.i);
    await vi.waitFor(() => expect(a.birds.at(-1)!.list.map((x) => x.i)).not.toContain(bird.i));
    expect(a.results).toHaveLength(2);
    goTo(b, bird, 4);
    watch(b, bird.i);
    await vi.waitFor(() => expect(b.results.at(-1)?.seen).toBe(true), { timeout: 4000 });
    await a.room.leave();
    await wait(300);
    const again = await join(ua);
    expect(again.birds.at(-1)!.list).toHaveLength(BIRDS_PER_MAP - 1);
    await again.room.leave();
    await b.room.leave();
  }, 25_000);

  it('지켜보다 움직이면 그만, 두 칸 안으로 가면 날아감', async () => {
    const s = await join(await user());
    const bird = s.birds.at(-1)!.list[1]!;
    goTo(s, bird, 5);
    watch(s, bird.i);
    await wait(500);
    goTo(s, bird, 4);
    await vi.waitFor(() => expect(s.results).toEqual([{ i: bird.i, seen: false, gone: false }]), {
      timeout: 4000,
    });
    goTo(s, bird, 2);
    await vi.waitFor(
      () => expect(s.results.at(-1)).toEqual({ i: bird.i, seen: false, gone: true }),
      { timeout: 2000 },
    );
    await s.room.leave();
  }, 15_000);

  it('쌍안경이 없거나 이상한 요청이면 못 봄', async () => {
    const s = await join(await user([['axe', 1]]));
    const bird = s.birds.at(-1)!.list[0]!;
    goTo(s, bird, 4);
    watch(s, bird.i);
    await vi.waitFor(() => expect(s.notices.at(-1)?.text).toContain('쌍안경'));
    for (const bad of [null, {}, { slot: -1, at: 0, i: 0 }, { slot: 'x', at: 'x', i: 'y' }])
      s.room.send(MESSAGE.birdWatch, bad);
    await wait(500);
    expect(s.results).toHaveLength(0);
    await s.room.leave();
    expect(LOOK_ONLY_BLOCKED.has(MESSAGE.birdWatch)).toBe(true);
  });

  it('우편 저장을 기다리는 동안 다 지켜보면 저장이 끝난 뒤에 (선물이 먼저 칸을 차지하지 않음)', async () => {
    const u = await user();
    const s = await join(u);
    const sim = simOf(s, u);
    const bird = s.birds.at(-1)!.list[2]!;
    const others = BIRDS.filter((b) => b.id !== bird.id).slice(0, 7);
    sim.eco.collection = {
      ...emptyCollection(),
      birds: Object.fromEntries(others.map((b) => [b.id, 1])),
    };
    goTo(s, bird, 5);
    watch(s, bird.i);
    await wait(300);
    let saved = () => {};
    holdFor(sim, new Promise<void>((r) => (saved = r)));
    await wait(BIRD_WATCH_MS + 200);
    expect(s.results).toHaveLength(0);
    expect(countItem(sim.eco.inventory, 'bird_feeder')).toBe(0);
    saved();
    await vi.waitFor(() =>
      expect(s.results).toEqual([
        { i: bird.i, seen: true, gone: true, id: bird.id, isNew: true, gift: true },
      ]),
    );
    await vi.waitFor(() => expect(countItem(s.slots, 'bird_feeder')).toBe(1));
    await s.room.leave();
  }, 15_000);

  it('여덟 종이면 모이대 하나 (한 번만), 가방이 차면 비운 뒤에', async () => {
    const u = await user();
    const s = await join(u);
    const sim = simOf(s, u);
    sim.eco.collection = {
      ...emptyCollection(),
      birds: Object.fromEntries(BIRDS.slice(0, 8).map((b) => [b.id, 1])),
    };
    const bag = sim.eco.inventory;
    sim.eco.inventory = bag.map((x) => x ?? { itemId: 'axe', quantity: 1 });
    expect(giveBirdGift(core(s), sim)).toBe(false);
    expect(sim.eco.collection.birdGifts).toBeUndefined();
    sim.eco.inventory = bag;
    expect(giveBirdGift(core(s), sim)).toBe(true);
    expect(giveBirdGift(core(s), sim)).toBe(false);
    expect(countItem(sim.eco.inventory, 'bird_feeder')).toBe(1);
    await s.room.leave();
  });
});
