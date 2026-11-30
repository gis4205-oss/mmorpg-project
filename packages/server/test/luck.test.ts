// 행운 굴림 (shared/src/rarity.ts): 채집·낚시·반짝이는 자리·큰 나무 뒤에 사람마다 따로
// 난수를 0으로 고정 → 언제나 가장 드문 등급(전설)이 나오는지, 서버 전체에 알리는지 확인
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  LEGENDARY_ITEM,
  MESSAGE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  tileCenter,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2627;
const bush = mapInfo('forest').gather.find((p) => p.kind === 'bush')!;

interface Session {
  room: Room;
  slots: Inventory;
  notices: NoticeMessage[];
}

describe('행운 굴림', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let n = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000), // 봄 1일
      saveIntervalMs: 60_000,
      rand: () => 0,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(map: 'forest' | 'town', at: { x: number; y: number }) {
    const u = await t.makeUser(`luck${++n}`, { map, ...at });
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: addItem(emptyInventory(), 'hoe', 1).inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const s: Session = { room: null!, slots: [], notices: [] };
    s.room = await sdk.joinOrCreate(map, {});
    for (const type of [
      MESSAGE.clock,
      MESSAGE.gathered,
      MESSAGE.skills,
      MESSAGE.act,
      MESSAGE.wardrobe,
      MESSAGE.spawnPicked,
    ])
      s.room.onMessage(type, () => {});
    s.room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    s.room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    const ready = new Promise<void>((resolve) =>
      s.room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        resolve();
      }),
    );
    s.room.send(MESSAGE.inventory);
    await ready;
    return s;
  }

  it('채집하면 기본 보상과 따로 행운 굴림, 전설은 다른 맵 사람에게도 알림', async () => {
    const picker = await user('forest', tileCenter(bush));
    const elsewhere = await user('town', tileCenter(mapInfo('town').spawn));
    picker.room.send(MESSAGE.gather, { pointId: bush.id, slot: 0 });
    await vi.waitFor(() => expect(countItem(picker.slots, LEGENDARY_ITEM)).toBe(1));
    expect(countItem(picker.slots, 'wild_berry')).toBeGreaterThan(0);
    await vi.waitFor(() =>
      expect(
        elsewhere.notices.some((x) => x.text.includes('전설') && x.text.includes('무지개 깃털')),
      ).toBe(true),
    );
    await picker.room.leave();
    await elsewhere.room.leave();
  });
});
