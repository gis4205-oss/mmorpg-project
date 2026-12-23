// 마을 전시실 (shared museum.ts, museumBoard.ts, rooms/features/museum.ts):
// 마을회관 앞에서만, 종류마다 하나, 처음 맡긴 사람이 마을에 남고, 서버를 다시 켜도 저마다의 기록에서 되살아남
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  EXHIBITS,
  MESSAGE,
  MUSEUM_FRIEND_TITLE,
  MUSEUM_STYLE,
  MUSEUM_STYLE_AT,
  addItem,
  countItem,
  emptyCollection,
  emptyInventory,
  tileCenter,
  type CollectionMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type MuseumMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { MuseumBoard } from '../src/museumBoard.ts';
import type { createMapRoom, MapState } from '../src/rooms/MapRoom.ts';
import { MemoryStore, emptyEconomy } from '../src/store.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;

const PORT = 2691;
const DOOR = { tileX: 42, tileY: 11 };
const FAR = { tileX: 42, tileY: 16 };
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));

describe('마을 전시실', () => {
  let t: Booted;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(
    items: [string, number][],
    at: { tileX: number; tileY: number } = DOOR,
    given: string[] = [],
  ) {
    const u = await t.makeUser(`museum${++n}`, { map: 'town', ...tileCenter(at) });
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    const collection = emptyCollection();
    if (given.length) collection.museum = Object.fromEntries(given.map((id) => [id, Date.now()]));
    await t.store.saveEconomy(
      u.character.id,
      { ...emptyEconomy(), inventoryReady: true, inventory, collection },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const s = {
      u,
      room,
      notices: [] as NoticeMessage[],
      museum: [] as MuseumMessage[],
      collection: [] as CollectionMessage[],
      slots: [] as Inventory,
      me: () => (core.state as MapState).players.get(room.sessionId)!,
      sim: () => core.sims.get(room.sessionId)!,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.museum, (m: MuseumMessage) => s.museum.push(m));
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => s.collection.push(m));
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => (s.slots = m.slots));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.send(MESSAGE.inventory);
    room.send(MESSAGE.hello);
    room.send(MESSAGE.museum);
    await vi.waitFor(() => {
      expect(s.museum.length).toBeGreaterThan(0);
      expect(s.slots.length).toBeGreaterThan(0);
    });
    return s;
  }
  type Session = Awaited<ReturnType<typeof join>>;
  const give = async (s: Session, id: string, over: Record<string, unknown> = {}) => {
    const slot = s.slots.findIndex((x) => x?.itemId === id);
    s.room.send(MESSAGE.exhibit, { req: `museum-${++req}`, slot, itemId: id, ...over });
    await wait();
  };
  const town = (s: Session) =>
    s.notices.filter((x) => x.kind === 'town' && x.text.includes('처음 맡겼어요'));

  it('맡기면 하나 빠지고 기록되며, 처음이면 마을 모두에게 알리고 이름이 남음', async () => {
    const a = await join([
      ['old_coin', 3],
      ['wood', 5],
    ]);
    const b = await join([['old_coin', 1]]);
    await give(a, 'old_coin');
    expect(countItem(a.slots, 'old_coin')).toBe(2);
    expect(a.collection.at(-1)!.museum).toHaveProperty('old_coin');
    expect(a.museum.at(-1)!.shown.old_coin!.name).toBe(a.u.character.name);
    expect(b.museum.at(-1)!.shown.old_coin!.name).toBe(a.u.character.name);
    expect(town(b)).toHaveLength(1);

    // 또 맡기기·전시품이 아닌 것은 거절, 물건은 그대로
    await give(a, 'old_coin');
    expect(a.notices.at(-1)!.text).toContain('이미 하나 맡겼어요');
    expect(countItem(a.slots, 'old_coin')).toBe(2);
    await give(a, 'wood');
    expect(a.notices.at(-1)!.text).toContain('맡는 물건이 아니');
    expect(countItem(a.slots, 'wood')).toBe(5);

    // 나중 사람도 자기 칸을 채움 (이름은 처음 사람 그대로, 마을 알림 없음)
    await give(b, 'old_coin');
    expect(countItem(b.slots, 'old_coin')).toBe(0);
    expect(b.collection.at(-1)!.museum).toHaveProperty('old_coin');
    expect(b.museum.at(-1)!.shown.old_coin!.name).toBe(a.u.character.name);
    expect(town(a)).toHaveLength(1);

    // 가방과 기록이 같이 저장됨 → 다시 켠 서버도 처음 맡긴 사람을 앎
    await vi.waitFor(async () => {
      const saved = await t.store.loadEconomy(b.u.character.id);
      expect(saved.collection?.museum).toHaveProperty('old_coin');
      expect(countItem(saved.inventory, 'old_coin')).toBe(0);
    });
    const again = new MuseumBoard(t.store);
    await again.ready;
    expect(again.view().old_coin!.name).toBe(a.u.character.name);
    await a.room.leave();
    await b.room.leave();
  });

  it('멀거나, 같은 요청이거나, 칸의 물건이 바뀌었으면 맡기지 않음', async () => {
    const far = await join([['carp', 1]], FAR);
    await give(far, 'carp');
    expect(far.notices.at(-1)!.text).toContain('마을회관');
    expect(countItem(far.slots, 'carp')).toBe(1);
    await far.room.leave();

    const s = await join([
      ['carp', 2],
      ['pearl', 1],
    ]);
    await give(s, 'pearl', { itemId: 'carp' });
    expect(s.notices.at(-1)!.text).toContain('가방이 바뀌었어요');
    expect(countItem(s.slots, 'pearl')).toBe(1);
    await give(s, 'carp', { req: 'museum-same' });
    const count = s.notices.length;
    await give(s, 'carp', { req: 'museum-same' });
    expect(s.notices).toHaveLength(count);
    for (const bad of [null, {}, { req: 'museum-x', slot: -1 }, { req: 5, slot: 0 }])
      s.room.send(MESSAGE.exhibit, bad);
    await wait();
    expect(countItem(s.slots, 'carp')).toBe(1);
    await s.room.leave();
  });

  it('다섯 종에 칭호, 열두 종에 한정 벽지, 칸이 다 차면 알림', async () => {
    const four = EXHIBITS.filter((id) => id !== 'shell_fossil').slice(4, 8);
    const s = await join([['shell_fossil', 1]], DOOR, four);
    expect(s.me().title).toBe('');
    await give(s, 'shell_fossil');
    expect(s.me().title).toBe(MUSEUM_FRIEND_TITLE);
    expect(s.sim().eco.house?.owned ?? []).not.toContain(MUSEUM_STYLE);
    await s.room.leave();

    const old = await join(
      [
        ['pottery_shard', 1],
        ['arrowhead', 1],
        ['old_coin', 1],
        ['shell_fossil', 1],
      ],
      DOOR,
      EXHIBITS.slice(-(MUSEUM_STYLE_AT - 1)),
    );
    await give(old, 'pottery_shard');
    expect(old.sim().eco.house?.owned ?? []).toContain(MUSEUM_STYLE);
    expect(old.notices.some((x) => x.text.includes('진열장 벽지'))).toBe(true);
    // 땅속의 옛것 네 칸이 모두 참 (앞 시험이 남긴 전시와 상관없이 마지막에 처음 맡긴 것이 화살촉)
    await give(old, 'old_coin');
    await give(old, 'shell_fossil');
    await give(old, 'arrowhead');
    expect(town(old).at(-1)!.text).toContain("'땅속의 옛것' 칸이 모두 찼어요");
    await old.room.leave();
  });
});

describe('전시 기록 읽기', () => {
  it('읽지 못하면 받지 않다가 다시 읽음', async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const store = new MemoryStore();
      const rows = vi.spyOn(store, 'museumRows').mockRejectedValueOnce(new Error('db'));
      const b = new MuseumBoard(store);
      const changed = vi.fn();
      b.onChange(changed);
      await b.ready;
      expect(b.loaded).toBe(false);
      rows.mockResolvedValueOnce([{ characterId: 'a', name: '가', museum: { carp: 3 } }]);
      await vi.advanceTimersByTimeAsync(5000);
      expect(b.loaded).toBe(true);
      expect(b.view()).toEqual({ carp: { name: '가', at: 3 } });
      expect(changed).toHaveBeenCalledTimes(1);
      expect(b.add('carp', '나', 9)).toBe(false);
      expect(b.timeFor('pearl', 9)).toBe(9);
      expect(b.add('pearl', '나', 9)).toBe(true);
      // 같은 밀리초에 맡긴 다음 사람은 뒤로 적힘 → 다시 읽어도 처음 사람 그대로
      expect(b.timeFor('pearl', 9)).toBe(10);
      expect(b.timeFor('pearl', 50)).toBe(50);
    } finally {
      log.mockRestore();
      vi.useRealTimers();
    }
  });
});
