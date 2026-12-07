// 바닷가 모닥불 굽기 (shared crafting.ts CAMPFIRE_RECIPES·campfireBurning, server features/crafting.ts)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2660;
/** 모닥불(33,8) 바로 왼쪽 칸 */
const AT_FIRE = { map: 'beach', ...tileCenter({ tileX: 32, tileY: 9 }) };
/** 모닥불에서 먼 모래밭 */
const FAR = { map: 'beach', ...tileCenter({ tileX: 10, tileY: 10 }) };

type Booted = Awaited<ReturnType<typeof bootTestServer>>;
interface Session {
  room: Room;
  slots: InventoryMessage['slots'];
  notices: NoticeMessage[];
}
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

describe('바닷가 모닥불 굽기', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000); // 봄 1일 맑음
    clock.setTime(19, 0);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.5 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(at: { map: string; x: number; y: number }): Promise<Session> {
    const u = await t.makeUser(`cf${++n}`, at);
    let inventory = emptyInventory();
    for (const [id, q] of [
      ['potato', 3],
      ['seaweed', 2],
      ['clam', 2],
    ] as const)
      inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 100,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: { ...emptySkills(), cooking: 500, fishing: 250 },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: 100, balance: 100 }],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('beach', {});
    const s: Session = { room, slots: [], notices: [] };
    const ready = new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        resolve();
      });
    });
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.send(MESSAGE.inventory);
    await ready;
    await wait(100);
    return s;
  }
  const lastNotice = (s: Session) => s.notices.at(-1)?.text ?? '';
  const craft = async (s: Session, recipeId: string) => {
    s.room.send(MESSAGE.craft, { req: `r${++req}`, recipeId, quantity: 1 });
    await wait();
  };

  it('불 붙은 저녁: 굽는 요리만, 다른 요리·제작은 안 됨', async () => {
    const s = await join(AT_FIRE);
    await craft(s, 'baked_potato');
    expect(countItem(s.slots, 'baked_potato')).toBe(1);
    expect(countItem(s.slots, 'potato')).toBe(2);
    // 미역국(화덕 요리)·미끼(제작)는 모닥불에서 안 됨
    await craft(s, 'seaweed_soup');
    expect(lastNotice(s)).toContain('굽는 요리만');
    expect(countItem(s.slots, 'seaweed')).toBe(2);
    await craft(s, 'bait');
    expect(lastNotice(s)).toContain('굽는 요리만');
    await s.room.leave();
  });

  it('멀리서는 안 되고, 비 오는 날·낮에는 불이 꺼져 안 됨', async () => {
    const far = await join(FAR);
    await craft(far, 'baked_potato');
    expect(lastNotice(far)).toContain('가까이');
    expect(countItem(far.slots, 'baked_potato')).toBe(0);
    await far.room.leave();

    const s = await join(AT_FIRE);
    clock.setWeather('rain');
    await wait(300);
    await craft(s, 'baked_potato');
    expect(lastNotice(s)).toContain('꺼져');
    expect(countItem(s.slots, 'baked_potato')).toBe(0);
    clock.setWeather('sunny');
    clock.setTime(12, 0);
    await wait(300);
    await craft(s, 'baked_potato');
    expect(lastNotice(s)).toContain('꺼져');
    clock.setTime(19, 0);
    await wait(300);
    await craft(s, 'baked_potato');
    expect(countItem(s.slots, 'baked_potato')).toBe(1);
    await s.room.leave();
  });
});
