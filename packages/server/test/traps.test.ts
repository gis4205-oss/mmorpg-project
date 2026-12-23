// 통발 (shared traps.ts, rooms/features/traps.ts): 물가 통발 자리에서만, 미끼만큼 놓고 다음 날 건짐.
// 걸린 것은 놓을 때 정해져 저장되고(다시 뽑히지 않음) 건지기 전에는 화면에 알리지 않음
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  addItem,
  countItem,
  emptyCollection,
  emptyInventory,
  mapInfo,
  tileCenter,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type TrapCatchMessage,
  type TrapRecord,
  type TrapsMessage,
} from '@mmo/shared';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { emptyEconomy } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;

const PORT = 2692;
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));

describe('통발', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000); // 봄 1일
    // 0.5: 해변 봄(새우 40·조개 22·꽃게 60·문어 6.5) → 꽃게
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.5 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function connect(u: Awaited<ReturnType<Booted['makeUser']>>, map: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, {});
    const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const s = {
      u,
      room,
      notices: [] as NoticeMessage[],
      traps: [] as TrapsMessage[],
      got: [] as TrapCatchMessage[],
      slots: [] as Inventory,
      sim: () => core.sims.get(room.sessionId)!,
      last: () => s.traps.at(-1)!.traps,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.traps, (m: TrapsMessage) => s.traps.push(m));
    room.onMessage(MESSAGE.trapCatch, (m: TrapCatchMessage) => s.got.push(m));
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => (s.slots = m.slots));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.send(MESSAGE.inventory);
    room.send(MESSAGE.hello);
    room.send(MESSAGE.traps);
    await vi.waitFor(() => {
      expect(s.traps.length).toBeGreaterThan(0);
      expect(s.slots.length).toBeGreaterThan(0);
    });
    return s;
  }

  async function join(
    items: [string, number][],
    over: {
      map?: 'beach' | 'marsh' | 'town';
      far?: boolean;
      fishing?: number;
      traps?: TrapRecord;
      full?: boolean;
    } = {},
  ) {
    const map = over.map ?? 'beach';
    const p = mapInfo(map).points.trap ?? { tileX: 29, tileY: 22 };
    const at = over.far ? { tileX: p.tileX - 5, tileY: p.tileY - 2 } : p;
    const u = await t.makeUser(`traps${++n}`, { map, ...tileCenter(at) });
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    if (over.full)
      inventory = inventory.map((x) => x ?? { itemId: 'hoe', quantity: 1 }) as Inventory;
    const collection = emptyCollection();
    if (over.traps) collection.traps = over.traps;
    const eco = emptyEconomy();
    await t.store.saveEconomy(
      u.character.id,
      {
        ...eco,
        skills: { ...eco.skills, fishing: over.fishing ?? 0 },
        inventoryReady: true,
        inventory,
        collection,
      },
      [],
    );
    return connect(u, map);
  }
  type Session = Awaited<ReturnType<typeof connect>>;
  const send = async (s: Session, type: string, r = `trap-${++req}`) => {
    s.room.send(type, { req: r });
    await wait();
  };
  const said = (s: Session, text: string) => s.notices.some((x) => x.text.includes(text));

  it('미끼만큼(한도까지) 놓고, 오늘은 못 건지고, 다음 날 다시 접속해도 그대로 건짐', async () => {
    const s = await join([['bait', 5]]);
    expect(s.last()).toEqual({});
    await send(s, MESSAGE.trapSet);
    expect(countItem(s.slots, 'bait')).toBe(3);
    // 수와 날짜만 알림 (무엇이 걸렸는지는 안 보냄)
    expect(s.last()).toEqual({ beach: { n: 2, readyDay: clock.today() + 1 } });
    // 이미 놓은 자리에는 더 못 놓음
    await send(s, MESSAGE.trapSet);
    expect(countItem(s.slots, 'bait')).toBe(3);
    await send(s, MESSAGE.trapPull);
    expect(s.got).toEqual([]);
    expect(said(s, '아직 조용해요')).toBe(true);
    // 미끼와 통발이 한 저장에
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(s.u.character.id);
      expect(e.collection?.traps?.beach?.got).toEqual([{ itemId: 'blue_crab', quantity: 2 }]);
      expect(countItem(e.inventory, 'bait')).toBe(3);
    });
    await s.room.leave();
    await wait();
    clock.addDays(1);

    const b = await connect(s.u, 'beach');
    expect(b.last().beach?.n).toBe(2);
    const xp = b.sim().eco.skills.fishing;
    await send(b, MESSAGE.trapPull, 'same');
    await send(b, MESSAGE.trapPull, 'same');
    expect(b.got).toEqual([{ got: [{ itemId: 'blue_crab', quantity: 2 }] }]);
    expect(countItem(b.slots, 'blue_crab')).toBe(2);
    expect(b.sim().eco.skills.fishing).toBe(xp + 10);
    expect(b.sim().eco.collection?.found.blue_crab).toBeGreaterThan(0);
    expect(b.last()).toEqual({});
    // 또 건질 것은 없음
    await send(b, MESSAGE.trapPull);
    expect(countItem(b.slots, 'blue_crab')).toBe(2);
    expect(said(b, '놓아 둔 통발이 없어요')).toBe(true);
    await b.room.leave();
  });

  it('낚시 Lv5면 3개까지, 미끼가 없으면 못 놓음', async () => {
    const s = await join([['bait', 5]], { fishing: 700 });
    await send(s, MESSAGE.trapSet);
    expect(countItem(s.slots, 'bait')).toBe(2);
    expect(s.last().beach?.n).toBe(3);
    const none = await join([['clam', 3]]);
    await send(none, MESSAGE.trapSet);
    expect(none.last()).toEqual({});
    expect(said(none, '미끼가 없어요')).toBe(true);
    // 내 통발은 남에게 보이지 않음
    none.room.send(MESSAGE.traps);
    await wait();
    expect(none.last()).toEqual({});
    await s.room.leave();
    await none.room.leave();
  });

  it('자리에서 멀거나 통발 자리가 없는 맵이면 아무 일도 없음', async () => {
    const far = await join([['bait', 2]], { far: true });
    await send(far, MESSAGE.trapSet);
    expect(countItem(far.slots, 'bait')).toBe(2);
    const town = await join([['bait', 2]], { map: 'town' });
    await send(town, MESSAGE.trapSet);
    expect(countItem(town.slots, 'bait')).toBe(2);
    expect(said(town, '통발 자리 앞에서')).toBe(true);
    // 이상한 요청
    far.room.send(MESSAGE.trapSet, null);
    far.room.send(MESSAGE.trapPull, { req: 7 });
    await wait();
    expect(far.sim().eco.collection?.traps).toBeUndefined();
    await far.room.leave();
    await town.room.leave();
  });

  it('가방이 가득하면 통발에 그대로 (일부만 꺼내거나 다시 뽑히지 않음), 비우면 건짐', async () => {
    const set = {
      n: 2,
      readyDay: clock.today(),
      got: [
        { itemId: 'river_snail', quantity: 2 },
        { itemId: 'mitten_crab', quantity: 1 },
      ],
    };
    const s = await join([['river_snail', 1]], { map: 'marsh', traps: { marsh: set }, full: true });
    await send(s, MESSAGE.trapPull);
    expect(said(s, '가방에 자리가 모자라요')).toBe(true);
    expect(countItem(s.slots, 'river_snail')).toBe(1);
    expect(s.sim().eco.collection?.traps?.marsh).toEqual(set);
    s.sim().eco.inventory = s.sim().eco.inventory.map((x) => (x?.itemId === 'hoe' ? null : x));
    await send(s, MESSAGE.trapPull);
    expect(s.got).toEqual([{ got: set.got }]);
    expect(countItem(s.sim().eco.inventory, 'river_snail')).toBe(3);
    expect(countItem(s.sim().eco.inventory, 'mitten_crab')).toBe(1);
    await s.room.leave();
  });

  it('두 자리는 따로: 해변을 건져도 습지 통발은 남음', async () => {
    const one = (itemId: string, readyDay: number) => ({
      n: 1,
      readyDay,
      got: [{ itemId, quantity: 1 }],
    });
    const s = await join([], {
      traps: { beach: one('clam', clock.today()), marsh: one('loach', clock.today() + 1) },
    });
    await send(s, MESSAGE.trapPull);
    expect(countItem(s.slots, 'clam')).toBe(1);
    expect(s.last()).toEqual({ marsh: { n: 1, readyDay: clock.today() + 1 } });
    await s.room.leave();
  });
});
