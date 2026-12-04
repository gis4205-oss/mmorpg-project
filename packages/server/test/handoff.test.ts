// 접속 인계 (MapRoom.flushLeftovers): 앞선 저장이 실패한 채로 다른 곳에서 접속하면, 끊기 전에 남은 것을 다시 저장
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  type InventoryMessage,
} from '@mmo/shared';
import { bootTestServer } from './helpers.ts';

const PORT = 2653;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('접속 인계 중 저장 실패', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(token: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('town', {});
    let slots: InventoryMessage['slots'] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => (slots = m.slots));
    room.send(MESSAGE.inventory);
    await vi.waitFor(() => expect(slots.length).toBeGreaterThan(0));
    return { room, slots: () => slots };
  }

  it('버린 저장이 느리게 실패하는 사이 새 창으로 접속해도, 끊기 전에 다시 저장해서 새 창이 최신 가방을 읽음', async () => {
    const u = await t.makeUser('hand1', { map: 'town', x: 400, y: 300 });
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: addItem(emptyInventory(), 'wild_berry', 5).inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    const a = await join(u.token);
    const slot = a.slots().findIndex((s) => s?.itemId === 'wild_berry');
    const save = vi.spyOn(t.store, 'saveEconomy').mockImplementationOnce(async () => {
      await wait(300);
      throw new Error('잠깐 실패');
    });
    a.room.send(MESSAGE.discard, { req: 'd1', slot, quantity: 3 });
    await wait(50);
    // 첫 저장이 아직 끝나지 않은 사이 다른 창에서 접속
    const b = await join(u.token);
    save.mockRestore();
    expect(countItem(b.slots(), 'wild_berry')).toBe(2);
    expect(countItem((await t.store.loadEconomy(u.character.id)).inventory, 'wild_berry')).toBe(2);
    await b.room.leave();
  });
});
