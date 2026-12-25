// 곤충 채집 (shared bugs.ts, bugBoard.ts, rooms/features/bugs.ts): 사람마다 따로 잡기, 거리·기력·도구, 놓치면 날아가기, 다시 들어와도 그대로
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  BUG_TRIES,
  BUG_XP,
  MESSAGE,
  NET_ENERGY,
  TILE_SIZE,
  addItem,
  bugById,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type BugResultMessage,
  type BugsMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { BugBoard } from '../src/bugBoard.ts';
import type { MapState, createMapRoom } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2701;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;
type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

describe('잡은 기록 (BugBoard)', () => {
  it('사람·곳마다 따로, 세 번 놓치면 없음, 시간대가 바뀌면 비움', () => {
    const b = new BugBoard();
    for (let i = 1; i < BUG_TRIES; i++) expect(b.missed(1, 'a', 'town', 0)).toBe(false);
    expect(b.gone(1, 'a', 'town', 0)).toBe(false);
    expect(b.missed(1, 'a', 'town', 0)).toBe(true);
    expect(b.gone(1, 'a', 'town', 0)).toBe(true);
    expect(b.gone(1, 'b', 'town', 0)).toBe(false);
    expect(b.gone(1, 'a', 'farm:x', 0)).toBe(false);
    b.caught(1, 'b', 'town', 2);
    expect(b.gone(1, 'b', 'town', 2)).toBe(true);
    expect(b.gone(2, 'a', 'town', 0)).toBe(false);
    expect(b.gone(1, 'b', 'town', 2)).toBe(false);
  });
});

describe('잠자리채', () => {
  let t: Booted;
  let roll = 0;
  let n = 0;

  beforeAll(async () => {
    // 봄 1일 맑은 낮
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000),
      saveIntervalMs: 60_000,
      rand: () => roll,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });
  beforeEach(() => {
    roll = 0;
  });

  async function user(items: [string, number][] = [['bug_net', 1]], bagFull = false) {
    const u = await t.makeUser(`bug${++n}`, {
      map: 'forest',
      ...tileCenter({ tileX: 3, tileY: 3 }),
    });
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    if (bagFull) inventory = inventory.map((s) => s ?? { itemId: 'axe', quantity: 1 });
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
    bugs: BugsMessage[];
    results: BugResultMessage[];
    notices: NoticeMessage[];
    slots: Inventory;
  }

  async function join(u: User): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('forest', {});
    const s: Session = { room, bugs: [], results: [], notices: [], slots: [] };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.bugs, (m: BugsMessage) => s.bugs.push(m));
    room.onMessage(MESSAGE.bugResult, (m: BugResultMessage) => s.results.push(m));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => (s.slots = m.slots));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.send(MESSAGE.hello);
    room.send(MESSAGE.inventory);
    await vi.waitFor(() => {
      expect(s.slots.length).toBeGreaterThan(0);
      expect(s.bugs.length).toBeGreaterThan(0);
    });
    return s;
  }

  const core = (s: Session) => t.colyseus.getRoomById(s.room.roomId) as unknown as RoomCore;
  const me = (s: Session) => (s.room.state as unknown as MapState).players.get(s.room.sessionId)!;
  const sim = (s: Session, u: User) =>
    [...core(s).sims.values()].find((x) => x.characterId === u.character.id)!;
  /** 시험에서는 서버의 자리를 곤충 곁으로 옮김 */
  const goTo = (s: Session, bug: { x: number; y: number }, off = 1) => {
    const p = core(s).state.players.get(s.room.sessionId)!;
    p.x = (bug.x + off) * TILE_SIZE + 8;
    p.y = bug.y * TILE_SIZE + 8;
  };
  const swing = async (s: Session, i: number, at = s.bugs.at(-1)!.slot, slot = 0) => {
    s.room.send(MESSAGE.bugCatch, { slot, at, i });
    await wait(700);
  };

  it('들어오면 곤충 넷이 오고, 다가가 휘두르면 잡혀서 가방·도감·숙련에 남음. 남의 것은 그대로', async () => {
    const [ua, ub] = [await user(), await user()];
    const [a, b] = [await join(ua), await join(ub)];
    expect(a.bugs.at(-1)!.list).toHaveLength(4);
    expect(b.bugs.at(-1)).toEqual(a.bugs.at(-1));
    const bug = a.bugs.at(-1)!.list[0]!;
    // 멀면 안 닿음
    goTo(a, bug, 4);
    const energy = me(a).energy;
    await swing(a, bug.i);
    expect(a.results).toHaveLength(0);
    expect(a.notices.at(-1)!.text).toContain('닿지 않아요');
    expect(me(a).energy).toBe(energy);
    goTo(a, bug);
    await swing(a, bug.i);
    expect(a.results).toEqual([{ i: bug.i, caught: true, gone: true, itemId: bug.id }]);
    expect(countItem(a.slots, bug.id)).toBe(1);
    expect(me(a).energy).toBe(energy - NET_ENERGY);
    expect(sim(a, ua).eco.skills.foraging).toBe(BUG_XP[bugById(bug.id)!.grade]);
    expect(sim(a, ua).eco.collection?.found).toHaveProperty(bug.id);
    // 같은 것을 또 휘두르면 새 목록만
    await swing(a, bug.i);
    expect(a.results).toHaveLength(1);
    expect(a.bugs.at(-1)!.list.map((x) => x.i)).not.toContain(bug.i);
    // 친구는 아직 잡을 수 있음
    goTo(b, bug);
    await swing(b, bug.i);
    expect(b.results.at(-1)!.caught).toBe(true);
    // 나갔다 들어와도 잡은 것은 없음
    await a.room.leave();
    await wait(300);
    const again = await join(ua);
    expect(again.bugs.at(-1)!.list).toHaveLength(3);
    await again.room.leave();
    await b.room.leave();
  }, 20_000);

  it('세 번 놓치면 날아감', async () => {
    const u = await user();
    const s = await join(u);
    const bug = s.bugs.at(-1)!.list[1]!;
    goTo(s, bug);
    roll = 0.999;
    for (let k = 0; k < BUG_TRIES; k++) await swing(s, bug.i);
    expect(s.results.map((r) => [r.caught, r.gone])).toEqual([
      [false, false],
      [false, false],
      [false, true],
    ]);
    expect(s.notices.at(-1)!.text).toContain('멀리 가 버렸어요');
    expect(countItem(s.slots, bug.id)).toBe(0);
    await s.room.leave();
  }, 20_000);

  it('잠자리채가 없거나, 가방이 차거나, 지난 시간대거나, 이상한 요청이면 못 잡음', async () => {
    const none = await join(await user([['axe', 1]]));
    const bug = none.bugs.at(-1)!.list[2]!;
    goTo(none, bug);
    await swing(none, bug.i);
    expect(none.notices.at(-1)!.text).toContain('잠자리채');
    await none.room.leave();

    const full = await join(await user([['bug_net', 1]], true));
    goTo(full, bug);
    const energy = me(full).energy;
    await swing(full, bug.i);
    expect(full.notices.at(-1)!.text).toContain('가방');
    expect(me(full).energy).toBe(energy);
    // 지난 시간대: 판정 없이 새 목록
    const got = full.bugs.length;
    await swing(full, bug.i, 1);
    expect(full.bugs.length).toBe(got + 1);
    for (const bad of [null, {}, { slot: -1, at: 0, i: 0 }, { slot: 0, at: 'x', i: 'y' }]) {
      full.room.send(MESSAGE.bugCatch, bad);
      await wait(700);
    }
    expect(full.results).toHaveLength(0);
    await full.room.leave();
  }, 20_000);
});
