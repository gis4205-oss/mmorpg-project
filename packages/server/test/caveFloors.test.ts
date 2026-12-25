// 동굴 층 (shared caveFloors.ts, rooms/features/caveFloors.ts): 구덩이 앞에서 밧줄을 걸어야 내려갈 수 있음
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
  type CollectionMessage,
  type Inventory,
  type MapId,
  type NoticeMessage,
  type RopeHungMessage,
} from '@mmo/shared';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { emptyEconomy } from '../src/store.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;

const PORT = 2694;
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));

describe('동굴 층', () => {
  let t: Booted;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  type User = Awaited<ReturnType<Booted['makeUser']>>;
  async function user(map: MapId, at: { tileX: number; tileY: number }, ropes = 0, depth?: number) {
    const u = await t.makeUser(`cave${++n}`, { map, ...tileCenter(at) });
    const eco = emptyEconomy();
    const collection = emptyCollection();
    if (depth) collection.caveDepth = depth;
    let inventory = emptyInventory();
    if (ropes) inventory = addItem(inventory, 'rope', ropes).inventory;
    await t.store.saveEconomy(
      u.character.id,
      { ...eco, inventoryReady: true, inventory, collection },
      [],
    );
    return u;
  }
  async function enter(u: User, map: MapId, from?: MapId) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, from ? { from } : {});
    const s = {
      room,
      notices: [] as string[],
      hung: [] as RopeHungMessage[],
      depth: undefined as number | undefined,
      sim: () =>
        (t.colyseus.getRoomById(room.roomId) as unknown as RoomCore).sims.get(room.sessionId)!,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.ropeHung, (m: RopeHungMessage) => s.hung.push(m));
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => (s.depth = m.caveDepth));
    room.send(MESSAGE.hello);
    await wait();
    return s;
  }
  const hang = async (s: Awaited<ReturnType<typeof enter>>, id = `rope-${++req}`) => {
    s.room.send(MESSAGE.rope, { req: id });
    await wait();
  };
  const ropesOf = (inv: Inventory) => countItem(inv, 'rope');
  const rope = (m: MapId) => mapInfo(m).points.rope!;

  it('밧줄을 걸면 저장되고, 구덩이 옆에서 떠난 사람만 아래층에 들어감', async () => {
    const u = await user('cave', rope('cave'), 3);
    const s = await enter(u, 'cave');
    // 아직 안 걸었으면 구덩이 옆에서도 거절
    await expect(enter(u, 'cave2', 'cave')).rejects.toThrow(/밧줄/);
    // 거절된 접속도 앞 접속을 끊음 → 끊긴 것이 닿기를 기다렸다가 다시 들어감 (죽은 연결로 보내지 않게)
    await vi.waitFor(() => expect(s.room.connection.isOpen).toBe(false));
    const s2 = await enter(u, 'cave');
    await hang(s2, 'same');
    // 같은 요청이 두 번 와도 한 번만
    await hang(s2, 'same');
    expect(s2.hung).toEqual([{ map: 'cave2' }]);
    expect(s2.depth).toBe(2);
    expect(ropesOf(s2.sim().eco.inventory)).toBe(2);
    // 이미 걸었으면 더 쓰지 않음
    await hang(s2);
    expect(ropesOf(s2.sim().eco.inventory)).toBe(2);
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(u.character.id);
      expect(e.collection?.caveDepth).toBe(2);
      expect(ropesOf(e.inventory)).toBe(2);
      expect(e.skills.foraging).toBeGreaterThan(0);
    });
    const down = await enter(u, 'cave2', 'cave');
    expect(down.sim().eco.collection?.caveDepth).toBe(2);
    // 다시 접속해도 그 자리에서
    await down.room.leave();
    await wait();
    const again = await enter(u, 'cave2');
    expect(again.room.connection.isOpen).toBe(true);
    await again.room.leave();
  });

  it('2층 구덩이는 밧줄 둘, 모자라면 그대로. 멀거나 구덩이가 없는 맵에서는 안 됨', async () => {
    const poor = await enter(await user('cave2', rope('cave2'), 1, 2), 'cave2');
    await hang(poor);
    expect(poor.notices.join()).toContain('밧줄 2개');
    expect(ropesOf(poor.sim().eco.inventory)).toBe(1);
    expect(poor.sim().eco.collection?.caveDepth).toBe(2);
    await poor.room.leave();

    const rich = await enter(await user('cave2', rope('cave2'), 2, 2), 'cave2');
    await hang(rich);
    expect(rich.hung).toEqual([{ map: 'cave3' }]);
    expect(rich.sim().eco.collection?.caveDepth).toBe(3);
    expect(ropesOf(rich.sim().eco.inventory)).toBe(0);
    await rich.room.leave();

    const far = await enter(await user('cave', mapInfo('cave').spawn, 1), 'cave');
    await hang(far);
    expect(far.hung).toEqual([]);
    expect(ropesOf(far.sim().eco.inventory)).toBe(1);
    await far.room.leave();
    const bottom = await enter(await user('cave3', mapInfo('cave3').spawn, 5, 3), 'cave3');
    await hang(bottom);
    expect(bottom.hung).toEqual([]);
    await bottom.room.leave();
  });

  it('한 층만 연 사람은 저장된 자리가 3층이어도 들어가지 못함', async () => {
    const u = await user('cave3', mapInfo('cave3').spawn, 0, 2);
    await expect(enter(u, 'cave3')).rejects.toThrow(/밧줄/);
  });
});
