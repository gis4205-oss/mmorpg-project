// 운영자 이벤트 (shared/src/events.ts): 운영자 페이지에서 만들고, 진행 중이면 행운 굴림·XP 배수가 붙음
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  LEGENDARY_ITEM,
  LUCK_ODDS,
  MESSAGE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  tileCenter,
  type EventMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type SkillsMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2629;
const bush = mapInfo('forest').gather.find((p) => p.kind === 'bush')!;
// 보통 채집의 전설 확률보다 크고 2배보다는 작은 값 → 행운 이벤트가 있어야 전설
const ROLL = LUCK_ODDS.normal.legendary * 1.5;

describe('운영자 이벤트', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let gm: Awaited<ReturnType<typeof t.makeUser>>;
  let n = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000), // 봄 1일
      saveIntervalMs: 60_000,
      rand: () => ROLL,
    });
    gm = await t.makeUser('evgm');
    await t.store.setRole(gm.account.id, 'gm');
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const action = (request: unknown) =>
    fetch(`${t.url}/api/admin/action`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${gm.adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: `req-${Date.now()}-${++n}`, reason: '테스트', request }),
    }).then((r) => r.json() as Promise<{ ok: boolean; message: string }>);

  async function picker() {
    const u = await t.makeUser(`evp${++n}`, { map: 'forest', ...tileCenter(bush) });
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
    const room: Room = await sdk.joinOrCreate('forest', {});
    const s = { room, slots: [] as Inventory, xp: 0, event: null as EventMessage | null };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.event, (m: EventMessage) => (s.event = m));
    room.send(MESSAGE.event);
    room.onMessage(MESSAGE.skills, (m: SkillsMessage) => (s.xp = m.xp.foraging));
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
    return s;
  }

  it('이벤트가 없으면 전설 없음, 행운 ×2·XP ×2 이벤트 중에는 전설 + XP 2배', async () => {
    const a = await picker();
    a.room.send(MESSAGE.gather, { pointId: bush.id, slot: 0 });
    await vi.waitFor(() => expect(a.xp).toBeGreaterThan(0));
    const baseXp = a.xp;
    expect(countItem(a.slots, LEGENDARY_ITEM)).toBe(0);
    await a.room.leave();

    // 너무 큰 배수는 거부
    const bad = await action({
      action: 'eventStart',
      name: '너무 큼',
      luck: 10,
      xp: 1,
      startsAt: Date.now(),
      endsAt: Date.now() + 3_600_000,
    });
    expect(bad.ok).toBe(false);

    const r = await action({
      action: 'eventStart',
      name: '행운 축제',
      luck: 2,
      xp: 2,
      startsAt: Date.now() - 1000,
      endsAt: Date.now() + 3_600_000,
    });
    expect(r.ok).toBe(true);

    const b = await picker();
    await vi.waitFor(() => expect(b.event?.events[0]?.name).toBe('행운 축제'));
    b.room.send(MESSAGE.gather, { pointId: bush.id, slot: 0 });
    await vi.waitFor(() => expect(countItem(b.slots, LEGENDARY_ITEM)).toBe(1));
    await vi.waitFor(() => expect(b.xp).toBe(baseXp * 2));

    // 목록에 진행 중으로, 끝내면 바로 배수 없음
    const list = (await (
      await fetch(`${t.url}/api/admin/events`, {
        headers: { Authorization: `Bearer ${gm.adminToken}` },
      })
    ).json()) as { events: { id: string; status: string }[] };
    expect(list.events[0]?.status).toBe('active');
    expect((await action({ action: 'eventEnd', id: list.events[0]!.id })).ok).toBe(true);
    await vi.waitFor(() => expect(b.event?.events).toEqual([]));
    expect(t.events.boost()).toMatchObject({ luck: 1, xp: 1 });
    // 서버를 다시 켜도 남도록 서버 상태에 저장
    expect(await t.store.getServerState('events')).toHaveLength(1);
    await b.room.leave();
  });
});
