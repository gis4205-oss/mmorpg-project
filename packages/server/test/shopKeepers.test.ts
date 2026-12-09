// 마을 상점 가게 주인: 물건 분류마다 그 주인 가까이에서만 사고팖 (shared shops.ts, docs/GAME_DATA.md 12장)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  addItem,
  countItem,
  emptyInventory,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type ShopKeeperId,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { atKeeper, bootTestServer } from './helpers.ts';

const PORT = 2663;

type Booted = Awaited<ReturnType<typeof bootTestServer>>;

interface Session {
  room: Room;
  gold: number;
  slots: Inventory;
  notices: string[];
}

const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

describe('마을 상점 가게 주인', () => {
  let t: Booted;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000),
      saveIntervalMs: 60_000,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function at(keeper: ShopKeeperId, items: [string, number][], gold = 1000) {
    const u = await t.makeUser(`sk${++n}`, atKeeper(keeper));
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    const eco = await t.store.loadEconomy(u.character.id);
    eco.gold = gold;
    eco.inventoryReady = true;
    eco.inventory = inventory;
    await t.store.saveEconomy(u.character.id, eco, [
      { reason: 'admin', delta: gold, balance: gold },
    ]);
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('shops', {});
    const s: Session = { room, gold: -1, slots: [], notices: [] };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      if (m.gold !== undefined) s.gold = m.gold;
      for (const [i, v] of m.slots ?? []) s.slots[i] = v;
    });
    const ready = new Promise<void>((resolve) =>
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.gold = m.gold;
        s.slots = m.slots;
        resolve();
      }),
    );
    room.send(MESSAGE.hello, {});
    room.send(MESSAGE.inventory);
    await ready;
    return s;
  }
  const last = (s: Session) => s.notices.at(-1) ?? '';
  const slotOf = (s: Session, id: string) => s.slots.findIndex((x) => x?.itemId === id);

  it('씨앗은 씨앗 가게에서만, 낚싯대는 낚시 가게에서만 삼', async () => {
    const fish = await at('fish', []);
    fish.room.send(MESSAGE.buy, { req: `b${++req}`, itemId: 'potato_seed', quantity: 1 });
    await wait();
    expect(last(fish)).toContain('씨앗 가게 주인 가까이');
    expect(fish.gold).toBe(1000);
    await fish.room.leave();

    const produce = await at('produce', []);
    // 비료는 계절과 상관없이 씨앗 가게에 있음
    produce.room.send(MESSAGE.buy, { req: `b${++req}`, itemId: 'fertilizer', quantity: 1 });
    await wait();
    expect(countItem(produce.slots, 'fertilizer')).toBe(1);
    produce.room.send(MESSAGE.buy, { req: `b${++req}`, itemId: 'fishing_rod', quantity: 1 });
    await wait();
    expect(last(produce)).toContain('낚시 가게 주인 가까이');
    expect(countItem(produce.slots, 'fishing_rod')).toBe(0);
    await produce.room.leave();
  });

  it('파는 것은 그 물건을 사 주는 가게에서만 (아니면 어디서 사 주는지 알려 줌)', async () => {
    const s = await at('fish', [
      ['potato', 2],
      ['stone', 3],
    ]);
    const before = s.gold;
    s.room.send(MESSAGE.sell, { req: `s${++req}`, slot: slotOf(s, 'potato'), quantity: 1 });
    await wait();
    expect(last(s)).toContain('씨앗 가게에서 사 줘요');
    s.room.send(MESSAGE.sell, { req: `s${++req}`, slot: slotOf(s, 'stone'), quantity: 1 });
    await wait();
    expect(last(s)).toContain('대장간에서 사 줘요');
    expect(s.gold).toBe(before);
    expect(countItem(s.slots, 'potato')).toBe(2);
    await s.room.leave();

    const p = await at('produce', [['potato', 2]]);
    p.room.send(MESSAGE.sell, { req: `s${++req}`, slot: slotOf(p, 'potato'), quantity: 2 });
    await wait();
    expect(countItem(p.slots, 'potato')).toBe(0);
    expect(p.gold).toBeGreaterThan(1000);
    await p.room.leave();
  });

  it('먹거리 가게는 사 주기만 함', async () => {
    const s = await at('grocer', [['bread', 1]]);
    s.room.send(MESSAGE.buy, { req: `b${++req}`, itemId: 'potato_seed', quantity: 1 });
    await wait();
    expect(last(s)).toContain('씨앗 가게 주인 가까이');
    s.room.send(MESSAGE.sell, { req: `s${++req}`, slot: slotOf(s, 'bread'), quantity: 1 });
    await wait();
    expect(countItem(s.slots, 'bread')).toBe(0);
    await s.room.leave();
  });
});
