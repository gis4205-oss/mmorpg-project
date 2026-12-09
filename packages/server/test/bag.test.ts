import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type BagState,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type SkillXp,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { atKeeper, bootTestServer } from './helpers.ts';

const PORT = 2611;
/** 가방 특수 의뢰는 마을 상점 옷가게 주인 */
const AT_SHOP = atKeeper('tailor');

type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

interface Session {
  room: Room;
  slots: Inventory;
  bag: BagState | null;
  notices: NoticeMessage[];
}

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

describe('가방 확장', () => {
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

  async function user(items: [string, number][], skills: Partial<SkillXp>, bag = emptyBag()) {
    const u = await t.makeUser(`bg${++n}`, AT_SHOP);
    let inventory = emptyInventory();
    while (inventory.length < bag.size) inventory.push(null);
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: { ...emptySkills(), ...skills },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag,
      },
      [],
    );
    return u;
  }

  async function join(u: User, map = 'shops'): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate(map, {});
    const s: Session = { room, slots: [], bag: null, notices: [] };
    for (const type of [MESSAGE.clock, MESSAGE.skills, MESSAGE.gathered, MESSAGE.projects])
      room.onMessage(type, () => {});
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
      s.slots = [...m.slots];
      s.bag = m.bag;
    });
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
      if (m.bag) s.bag = m.bag;
    });
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.send(MESSAGE.inventory);
    await vi.waitFor(() => expect(s.bag).not.toBeNull());
    await wait(150);
    return s;
  }

  const slotOf = (s: Session, id: string) => s.slots.findIndex((x) => x?.itemId === id);
  const lastNotice = (s: Session) => s.notices.at(-1)?.text ?? '';

  it('숙련도 합계 8·12를 넘었으면 확장권 2장 → 쓰면 24 → 28칸, 저장됨', async () => {
    // 농사 Lv6 + 채집 Lv5 + 1 + 1 = 합계 13
    const u = await user([['wood', 3]], { farming: 1000, foraging: 700 });
    const s = await join(u);
    await vi.waitFor(() => expect(countItem(s.slots, 'bag_ticket')).toBe(2));
    expect(s.bag?.tickets).toBe(2);
    expect(s.slots).toHaveLength(24);
    // 확장 전에는 25번째 칸으로 옮길 수 없음
    s.room.send(MESSAGE.moveItem, { from: slotOf(s, 'wood'), to: 25 });
    await wait();
    expect(s.slots).toHaveLength(24);

    s.room.send(MESSAGE.bagTicket, { slot: slotOf(s, 'bag_ticket') });
    await vi.waitFor(() => expect(s.slots).toHaveLength(26));
    s.room.send(MESSAGE.bagTicket, { slot: slotOf(s, 'bag_ticket') });
    await vi.waitFor(() => expect(s.slots).toHaveLength(28));
    expect(countItem(s.slots, 'bag_ticket')).toBe(0);
    s.room.send(MESSAGE.moveItem, { from: slotOf(s, 'wood'), to: 27 });
    await vi.waitFor(() => expect(s.slots[27]?.itemId).toBe('wood'));
    await s.room.leave();
    await wait(300);

    const eco = await t.store.loadEconomy(u.character.id);
    expect(eco.bag).toMatchObject({ size: 28, tickets: 2 });
    expect(eco.inventory).toHaveLength(28);
    expect(eco.inventory[27]?.itemId).toBe('wood');
    // 다시 들어와도 확장권을 또 주지 않음
    const again = await join(u);
    expect(countItem(again.slots, 'bag_ticket')).toBe(0);
    await again.room.leave();
  });

  it('확장권으로는 30칸까지만', async () => {
    const s = await join(
      await user([['bag_ticket', 1]], {}, { size: 30, tickets: 3, questsDone: 0, progress: {} }),
    );
    s.room.send(MESSAGE.bagTicket, { slot: slotOf(s, 'bag_ticket') });
    await wait();
    expect(lastNotice(s)).toContain('특수 의뢰');
    expect(s.slots).toHaveLength(30);
    await s.room.leave();
  });

  it('특수 의뢰: 나눠 내도 진행이 남고, 끝내면 30 → 32칸', async () => {
    // 합계 18: 농사 Lv8(1900) + 채집 Lv6(1000) + 낚시 Lv3(250) + 요리 Lv1
    const u = await user(
      [
        ['wood', 60],
        ['pinecone', 20],
        ['wild_berry', 12],
      ],
      { farming: 1900, foraging: 1000, fishing: 250 },
      { size: 30, tickets: 3, questsDone: 0, progress: {} },
    );
    const s = await join(u);
    const give = async (itemId: string) => {
      s.room.send(MESSAGE.bagQuest, { req: `q${++req}`, itemId });
      await wait();
    };
    await give('wood');
    await give('pinecone');
    await give('wild_berry');
    expect(s.bag?.progress).toEqual({ wood: 60, pinecone: 20, wild_berry: 12 });
    expect(countItem(s.slots, 'wood')).toBe(0);
    await give('wood');
    expect(lastNotice(s)).toContain('이미 다');
    await s.room.leave();
    await wait(300);

    // 나머지 산딸기 8개를 가지고 다시 와서 끝냄
    const eco = await t.store.loadEconomy(u.character.id);
    expect(eco.bag.progress.wild_berry).toBe(12);
    eco.inventory = addItem(eco.inventory, 'wild_berry', 10).inventory;
    await t.store.saveEconomy(u.character.id, eco, []);
    const again = await join(u);
    again.room.send(MESSAGE.bagQuest, { req: `q${++req}`, itemId: 'wild_berry' });
    await vi.waitFor(() => expect(again.slots).toHaveLength(32));
    expect(again.bag).toMatchObject({ size: 32, questsDone: 1, progress: {} });
    expect(countItem(again.slots, 'wild_berry')).toBe(2);
    // 다음 의뢰는 숙련도 합계 22부터
    again.room.send(MESSAGE.bagQuest, { req: `q${++req}`, itemId: 'copper_ore' });
    await wait();
    expect(lastNotice(again)).toContain('22');
    await again.room.leave();
  });

  it('옷가게 주인에게서 멀면 낼 수 없음', async () => {
    const u = await t.makeUser(`bg${++n}`, {
      map: 'town',
      ...tileCenter({ tileX: 40, tileY: 30 }),
    });
    const s = await join(u, 'town');
    s.room.send(MESSAGE.bagQuest, { req: `q${++req}`, itemId: 'wood' });
    await wait();
    expect(lastNotice(s)).toContain('옷가게 주인');
    await s.room.leave();
  });
});
