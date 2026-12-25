// 섬 이사: 잡화점에서 골드를 내고 새 섬으로, 꾸미기·작물이 남아 있으면 안 됨, 열려 있는 농장의 손님은 마을로
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  ISLAND_MOVE_PRICE,
  MESSAGE,
  tileCenter,
  type AdminMoveMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { atKeeper, bootTestServer } from './helpers.ts';

const PORT = 2645;
/** 잡화점 주인(18,11) 바로 아래 길 */
/** 섬 이사는 마을 상점 목수 */
const AT_SHOP = atKeeper('carpenter');
const SEED = 'abc12345';

describe('섬 이사', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let n = 0;
  let req = 0;
  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  type User = Awaited<ReturnType<typeof t.makeUser>>;
  async function rich(u: User, gold: number, decor: { x: number; y: number }[] = []) {
    const eco = await t.store.loadEconomy(u.character.id);
    eco.gold = gold;
    eco.inventoryReady = true;
    eco.decor = decor.map((d) => ({ ...d, kind: 'flower_pot', items: [] })) as typeof eco.decor;
    await t.store.saveEconomy(
      u.character.id,
      eco,
      [{ reason: 'admin', delta: gold, balance: gold }],
      true,
    );
  }
  async function join(u: User, map: string, options: Record<string, unknown> = {}) {
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, options);
    const notices: string[] = [];
    let moved: AdminMoveMessage | null = null;
    let island: string | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.adminMove, (m: AdminMoveMessage) => (moved = m));
    room.onMessage(MESSAGE.islandMoved, (m: { island: string }) => (island = m.island));
    room.send(MESSAGE.hello, {});
    room.send(MESSAGE.inventory);
    await new Promise((r) => setTimeout(r, 300));
    return {
      room,
      notices,
      moved: () => moved as AdminMoveMessage | null,
      island: () => island as string | null,
      move: (seed: string) => room.send(MESSAGE.islandMove, { req: `mv${++req}`, seed }),
    };
  }

  it('골드를 내고 새 섬으로, 밭은 비워지고 골드 기록이 남음', async () => {
    const u = await t.makeUser(`move${++n}`, AT_SHOP);
    await rich(u, ISLAND_MOVE_PRICE + 100);
    await t.store.saveFarm(u.account.id, [
      { x: 15, y: 19, crop: null, growth: 0, wateredDay: -1, withered: false, day: 0 },
    ]);
    const s = await join(u, 'shops');
    s.move('classic');
    await vi.waitFor(() => expect(s.notices).toContain('고를 수 없는 섬이에요.'));
    s.move(SEED);
    await vi.waitFor(() => expect(s.island()).toBe(SEED));
    expect(t.store.characters.get(u.character.id)!.island).toBe(SEED);
    expect(await t.store.loadFarm(u.account.id)).toEqual([]);
    await s.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(u.character.id)).gold).toBe(100),
    );
    const logs = t.store.logs.get(u.character.id) ?? [];
    expect(logs.some((l) => l.reason === 'island' && l.delta === -ISLAND_MOVE_PRICE)).toBe(true);
    // 「오늘 하루」의 쓴 골드에도
    const eco = await t.store.loadEconomy(u.character.id);
    expect(eco.collection?.day?.out).toBe(ISLAND_MOVE_PRICE);
  });

  it('이사 저장이 실패하면 골드도 섬도 밭도 그대로 (한 트랜잭션)', async () => {
    const u = await t.makeUser(`move${++n}`, AT_SHOP);
    await rich(u, ISLAND_MOVE_PRICE + 100);
    const tilled = [
      { x: 15, y: 19, crop: null, growth: 0, wateredDay: -1, withered: false, day: 0 },
    ];
    await t.store.saveFarm(u.account.id, tilled);
    const s = await join(u, 'shops');
    const save = vi
      .spyOn(t.store, 'saveEconomy')
      .mockRejectedValueOnce(new Error('이사 저장 실패'));
    s.move(SEED);
    await vi.waitFor(() => expect(s.notices.at(-1)).toContain('이사하지 못했어요'));
    save.mockRestore();
    expect(s.island()).toBeNull();
    expect(t.store.characters.get(u.character.id)!.island ?? 'classic').toBe('classic');
    expect(await t.store.loadFarm(u.account.id)).toEqual(tilled);
    await s.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(u.character.id)).gold).toBe(ISLAND_MOVE_PRICE + 100),
    );
    const logs = t.store.logs.get(u.character.id) ?? [];
    expect(logs.some((l) => l.reason === 'island')).toBe(false);
    const eco = await t.store.loadEconomy(u.character.id);
    expect(eco.collection?.day?.out ?? 0).toBe(0);
  });

  it('골드가 모자라거나, 꾸미기·작물이 남아 있으면 안 됨', async () => {
    const poor = await t.makeUser(`move${++n}`, AT_SHOP);
    await rich(poor, 100);
    const a = await join(poor, 'shops');
    a.move(SEED);
    await vi.waitFor(() => expect(a.notices.at(-1)).toContain('골드가 모자라요'));
    await a.room.leave();

    const deco = await t.makeUser(`move${++n}`, AT_SHOP);
    await rich(deco, ISLAND_MOVE_PRICE, [{ x: 20, y: 9 }]);
    const b = await join(deco, 'shops');
    b.move(SEED);
    await vi.waitFor(() => expect(b.notices.at(-1)).toContain('꾸미기'));
    await b.room.leave();

    const crop = await t.makeUser(`move${++n}`, AT_SHOP);
    await rich(crop, ISLAND_MOVE_PRICE);
    await t.store.saveFarm(crop.account.id, [
      { x: 15, y: 19, crop: 'potato', growth: 1, wateredDay: -1, withered: false, day: 0 },
    ]);
    const c = await join(crop, 'shops');
    c.move(SEED);
    await vi.waitFor(() => expect(c.notices.at(-1)).toContain('작물'));
    await c.room.leave();
    expect(t.store.characters.get(crop.character.id)!.island ?? 'classic').toBe('classic');
  });

  it('주인이 이사하면 열려 있는 농장의 손님은 마을로', async () => {
    const owner = await t.makeUser(`move${++n}`, AT_SHOP);
    const guest = await t.makeUser(`move${++n}`, {
      map: 'farm',
      ...tileCenter({ tileX: 9, tileY: 9 }),
    });
    await rich(owner, ISLAND_MOVE_PRICE);
    await t.store.addFriend(owner.character.id, guest.character.id);
    const o = await join(owner, 'shops');
    const g = await join(guest, 'farm', { owner: owner.account.id });
    o.move(SEED);
    await vi.waitFor(() => expect(g.moved()?.map).toBe('town'));
    expect(g.notices).toContain('섬 주인이 이사했어요. 마을로 돌아가요.');
    await g.room.leave();
    await o.room.leave();
  });
});
