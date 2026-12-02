// 든든한 아침 (shared/src/breakfast.ts): 아침에 그날 처음 먹는 요리는 가득해도 먹고 +덤, 최대치를 넘어 참.
// 하루에 한 번이고, 나갔다 들어와도 다시 못 받음
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  BREAKFAST_BONUS,
  ENERGY_MAX,
  MESSAGE,
  MORNING_NOTICE,
  OVERFULL_MAX,
  REAL_MS_PER_GAME_MINUTE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type BreakfastMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2636;
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

describe('든든한 아침', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    // 게임 시각 07:00 (06:00부터 1시간 지남)
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * REAL_MS_PER_GAME_MINUTE),
      saveIntervalMs: 60_000,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(token: string, owner: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('house', { owner });
    const s = {
      room,
      notices: [] as string[],
      breakfast: null as BreakfastMessage | null,
      slots: [] as Inventory,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.breakfast, (m: BreakfastMessage) => (s.breakfast = m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });
    room.send(MESSAGE.hello);
    await wait(200);
    return s;
  }
  const me = (s: { room: Room }) =>
    (s.room.state as unknown as MapState).players.get(s.room.sessionId)!;
  const eat = async (s: Awaited<ReturnType<typeof join>>, id: string) => {
    s.room.send(MESSAGE.eat, { slot: s.slots.findIndex((x) => x?.itemId === id) });
    await wait();
  };

  it('아침 첫 요리는 가득해도 먹고 +덤, 두 번째는 배부름, 다시 들어와도 그대로', async () => {
    const u = await t.makeUser('bf1', { map: 'house', ...tileCenter({ tileX: 5, tileY: 6 }) });
    let inv = emptyInventory();
    inv = addItem(inv, 'baked_potato', 3).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: inv,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    const s = await join(u.token, u.account.id);
    expect(me(s).energy).toBe(ENERGY_MAX);
    // 아침에 새로 접속했고 아직 안 먹음 → 아침 알림
    expect(s.notices).toContain(MORNING_NOTICE);
    // 감자구이 30 + 아침 덤 20 → 최대치 위로 50이지만 OVERFULL_MAX(40)까지
    await eat(s, 'baked_potato');
    expect(s.breakfast?.energy).toBe(ENERGY_MAX + Math.min(OVERFULL_MAX, 30 + BREAKFAST_BONUS));
    expect(me(s).energy).toBe(ENERGY_MAX + OVERFULL_MAX);
    expect(countItem(s.slots, 'baked_potato')).toBe(2);
    expect(s.notices.at(-1)).toContain('든든한 아침');
    // 두 번째 요리: 이미 가득 (보통 먹기)
    await eat(s, 'baked_potato');
    expect(s.notices.at(-1)).toContain('배불러요');
    expect(countItem(s.slots, 'baked_potato')).toBe(2);
    await s.room.leave();
    await wait(400);

    // 다시 들어와도 넘친 기력은 남고, 오늘 아침은 이미 먹음
    const again = await join(u.token, u.account.id);
    expect(me(again).energy).toBe(ENERGY_MAX + OVERFULL_MAX);
    // 이미 먹었으니 아침 알림은 없음
    expect(again.notices).not.toContain(MORNING_NOTICE);
    await eat(again, 'baked_potato');
    expect(again.notices.at(-1)).toContain('배불러요');
    expect(again.breakfast).toBeNull();
    await again.room.leave();
  });
});
