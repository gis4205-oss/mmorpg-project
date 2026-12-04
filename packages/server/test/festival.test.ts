// 마을 축제 (shared/src/festival.ts): 운영자가 열고, 게시판 앞에서 출품, 끝나면 순위대로 편지로 상
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  FESTIVAL_PARTICIPATION,
  FESTIVAL_PRIZES,
  MESSAGE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  tileCenter,
  type FestivalMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2632;
const board = mapInfo('town').points.npc_board!;

describe('마을 축제', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let gm: Awaited<ReturnType<typeof t.makeUser>>;
  let n = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000),
      saveIntervalMs: 60_000,
    });
    gm = await t.makeUser('fsgm');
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

  async function player(name: string, items: [string, number][]) {
    const u = await t.makeUser(name, { map: 'town', ...tileCenter(board) });
    let inv = emptyInventory();
    for (const [id, q] of items) inv = addItem(inv, id, q).inventory;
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
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const s = {
      u,
      room,
      slots: [] as Inventory,
      notices: [] as string[],
      fest: null as FestivalMessage | null,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.festival, (m: FestivalMessage) => (s.fest = m));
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
  const slotOf = (s: { slots: Inventory }, id: string) =>
    s.slots.findIndex((x) => x?.itemId === id);

  it('열기 → 출품(더 좋은 것으로만 바꾸기) → 끝내면 순위대로 편지로 상', async () => {
    const a = await player('fsa', [
      ['potato', 1],
      ['pumpkin', 1],
      ['carp', 1],
    ]);
    const b = await player('fsb', [['corn', 1]]);

    // 축제 전에는 출품 안 됨
    a.room.send(MESSAGE.festivalEnter, { req: 'x0', slot: slotOf(a, 'potato') });
    await vi.waitFor(() => expect(a.notices.at(-1)).toContain('축제 기간이 아니에요'));

    const r = await action({
      action: 'festivalStart',
      name: '봄 축제',
      theme: 'crop',
      startsAt: Date.now() - 1000,
      endsAt: Date.now() + 3_600_000,
    });
    expect(r.ok).toBe(true);
    await vi.waitFor(() => expect(a.fest?.festival?.active).toBe(true));
    // 하나 더 열 수 없음
    expect(
      (
        await action({
          action: 'festivalStart',
          name: '또',
          theme: 'fish',
          startsAt: Date.now(),
          endsAt: Date.now() + 1000,
        })
      ).ok,
    ).toBe(false);

    // 주제가 아닌 것(물고기)은 거절
    a.room.send(MESSAGE.festivalEnter, { req: 'x1', slot: slotOf(a, 'carp') });
    await vi.waitFor(() => expect(a.notices.at(-1)).toContain('주제에 맞지 않는'));
    // 감자 → 호박으로 바꿈, 다시 감자는 거절
    a.room.send(MESSAGE.festivalEnter, { req: 'x2', slot: slotOf(a, 'potato') });
    await vi.waitFor(() => expect(countItem(a.slots, 'potato')).toBe(0));
    a.room.send(MESSAGE.festivalEnter, { req: 'x3', slot: slotOf(a, 'pumpkin') });
    await vi.waitFor(() => expect(countItem(a.slots, 'pumpkin')).toBe(0));
    b.room.send(MESSAGE.festivalEnter, { req: 'y1', slot: slotOf(b, 'corn') });
    await vi.waitFor(() => expect(b.fest?.count).toBe(2));
    expect(b.fest?.top.map((e) => e.name)).toEqual(['fsa', 'fsb']);

    // 끝내기 → 1등 a, 2등 b 편지
    expect((await action({ action: 'festivalEnd' })).ok).toBe(true);
    await vi.waitFor(async () => {
      const ma = await t.store.listMail(a.u.character.id);
      const mb = await t.store.listMail(b.u.character.id);
      expect(ma[0]?.gold).toBe(FESTIVAL_PRIZES[0] + FESTIVAL_PARTICIPATION);
      expect(mb[0]?.gold).toBe(FESTIVAL_PRIZES[1] + FESTIVAL_PARTICIPATION);
    });
    await vi.waitFor(() => expect(a.notices.some((x) => x.includes('1등 fsa'))).toBe(true));
    // 다시 끝내도 두 번 보내지 않음
    expect((await action({ action: 'festivalEnd' })).ok).toBe(false);
    expect(await t.store.listMail(a.u.character.id)).toHaveLength(1);
    await a.room.leave();
    await b.room.leave();
  });

  it('정산 저장이 실패하면 편지도 안 가고, 다음 확인 때 한 번만 감', async () => {
    const c = await player('fsc', [['corn', 1]]);
    expect(
      (
        await action({
          action: 'festivalStart',
          name: '여름 축제',
          theme: 'crop',
          startsAt: Date.now() - 1000,
          endsAt: Date.now() + 3_600_000,
        })
      ).ok,
    ).toBe(true);
    await vi.waitFor(() => expect(c.fest?.festival?.active).toBe(true));
    c.room.send(MESSAGE.festivalEnter, { req: 'z1', slot: slotOf(c, 'corn') });
    await vi.waitFor(() => expect(c.fest?.count).toBe(1));

    // 편지와 함께 저장하는 정산이 실패 (끝내기 안에서 한 번, 끝낸 뒤 바로 다시 확인할 때 한 번)
    const orig = t.store.setServerState.bind(t.store);
    let failed = 0;
    const spy = vi
      .spyOn(t.store, 'setServerState')
      .mockImplementation(async (key, value, mails) => {
        if (mails?.length && failed < 2) {
          failed++;
          throw new Error('DB 잠깐 끊김');
        }
        return orig(key, value, mails);
      });
    try {
      expect((await action({ action: 'festivalEnd' })).ok).toBe(true);
      expect(failed).toBe(2);
      expect(await t.store.listMail(c.u.character.id)).toHaveLength(0);
      // 다음 확인(30초 주기와 같은 것) → 정산 + 편지 한 통
      await t.festival.check();
      await t.festival.check();
      const mail = await t.store.listMail(c.u.character.id);
      expect(mail).toHaveLength(1);
      expect(mail[0]?.gold).toBe(FESTIVAL_PRIZES[0] + FESTIVAL_PARTICIPATION);
    } finally {
      spy.mockRestore();
    }
    await c.room.leave();
  });
});
