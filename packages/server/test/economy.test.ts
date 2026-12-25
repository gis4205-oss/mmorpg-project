import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  INVENTORY_SIZE,
  MESSAGE,
  START_GOLD,
  TOOLBAR_SIZE,
  countItem,
  addItem,
  emptyInventory,
  tileCenter,
  type BuyMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type SellMessage,
  type ShipReportMessage,
  itemById,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import type { ShippingRecord } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { atKeeper, bootTestServer } from './helpers.ts';

const PORT = 2596;
/** 마을 상점 씨앗 가게 주인 앞 (씨앗·작물) */
const AT_SHOP = atKeeper('produce');
/** 출하함(14,7) 바로 아래 */
const AT_BIN = { map: 'farm', ...tileCenter({ tileX: 14, tileY: 8 }) };
/** 경작지 입구 (20,17) */
const AT_SOIL = { map: 'farm', ...tileCenter({ tileX: 20, tileY: 17 }) };

type Booted = Awaited<ReturnType<typeof bootTestServer>>;

interface Session {
  room: Room;
  gold: number;
  slots: Inventory;
  shipping: { itemId: string; quantity: number }[];
  notices: NoticeMessage[];
  shipReports: ShipReportMessage[];
}

describe('인벤토리·상점·출하함', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    // 봄 1일 07:00쯤
    clock = new WorldClock(Date.now() - 60 * 5000);
    // 난수 고정: 흙이 포근한 날(boosts.ts)에도 거두는 수가 늘 1개
    t = await bootTestServer(PORT, {
      clock,
      devCommands: true,
      saveIntervalMs: 60_000,
      rand: () => 0.99,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function newUser(at = AT_SHOP) {
    return t.makeUser(`trader${++n}`, at);
  }

  /** 저장된 위치를 바꿔서 다음 입장 때 거기서 시작하게 */
  function moveTo(accountId: string, at: { map: string; x: number; y: number }) {
    const c = [...t.store.characters.values()].find((x) => x.accountId === accountId)!;
    Object.assign(c, { currentMap: at.map, x: at.x, y: at.y });
  }

  async function join(
    u: Awaited<ReturnType<typeof newUser>>,
    map: 'town' | 'farm' | 'shops',
  ): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const session: Session = {
      room: null!,
      gold: -1,
      slots: [],
      shipping: [],
      notices: [],
      shipReports: [],
    };
    const ready = new Promise<void>((resolve) => {
      sdk.joinOrCreate(map, map === 'farm' ? { owner: u.account.id } : {}).then((room) => {
        session.room = room;
        room.onMessage(MESSAGE.clock, () => {});
        room.onMessage(MESSAGE.notice, (m: NoticeMessage) => session.notices.push(m));
        room.onMessage(MESSAGE.shipReport, (m: ShipReportMessage) => session.shipReports.push(m));
        room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
          Object.assign(session, { gold: m.gold, slots: m.slots, shipping: m.shipping });
          resolve();
        });
        room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
          if (m.gold !== undefined) session.gold = m.gold;
          for (const [i, s] of m.slots ?? []) session.slots[i] = s;
          if (m.shipping) session.shipping = m.shipping;
        });
      });
    });
    await ready;
    return session;
  }

  const send = async (s: Session, type: string, msg: object, wait = 120) => {
    s.room.send(type, msg);
    await new Promise((r) => setTimeout(r, wait));
  };
  const buy = (s: Session, itemId: string, quantity: number, r = `r${++req}`) =>
    send(s, MESSAGE.buy, { req: r, itemId, quantity } satisfies BuyMessage);
  const sell = (s: Session, slot: number, quantity: number, r = `r${++req}`) =>
    send(s, MESSAGE.sell, { req: r, slot, quantity } satisfies SellMessage);

  async function goldMatchesLog(accountId: string) {
    const c = [...t.store.characters.values()].find((x) => x.accountId === accountId)!;
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(c.id);
      const logs = await t.store.goldLogs(c.id);
      expect(logs.reduce((sum, l) => sum + l.delta, 0)).toBe(eco.gold);
    });
  }

  function serverSim(s: Session) {
    const server = t.colyseus.getRoomById(s.room.roomId)! as unknown as {
      sims: Map<
        string,
        { eco: { inventory: Inventory; gold: number; shipping: ShippingRecord[] } }
      >;
    };
    return server.sims.get(s.room.sessionId)!;
  }

  it('처음 접속하면 500G와 시작 아이템 (골드 기록에도 남음)', async () => {
    const u = await newUser();
    const s = await join(u, 'shops');
    expect(s.gold).toBe(START_GOLD);
    expect(s.slots.slice(0, 4).map((x) => x?.itemId)).toEqual([
      'hoe',
      'watering_can',
      'sickle',
      'spinach_seed',
    ]);
    expect(s.slots).toHaveLength(INVENTORY_SIZE);
    await s.room.leave();
    // 다시 들어와도 또 받지 않음
    const again = await join(u, 'shops');
    expect(again.gold).toBe(START_GOLD);
    expect(again.slots[3]).toEqual({ itemId: 'spinach_seed', quantity: 15 });
    await again.room.leave();
    await goldMatchesLog(u.account.id);
  });

  it('한 바퀴: 500G로 씨앗 구매 → 심기 → 수확 → 판매 → 골드 증가 → 다시 구매', async () => {
    const u = await newUser();
    let town = await join(u, 'shops');
    await buy(town, 'spinach_seed', 5); // 100G
    expect(town.gold).toBe(400);
    expect(town.slots[3]).toEqual({ itemId: 'spinach_seed', quantity: 20 });
    await town.room.leave();

    moveTo(u.account.id, AT_SOIL);
    const farm = await join(u, 'farm');
    const act = (slot: number) => send(farm, MESSAGE.useTool, { slot, x: 20, y: 18 }, 230);
    await act(0); // 괭이
    await act(3); // 시금치 씨앗
    expect(farm.slots[3]!.quantity).toBe(19);
    for (let d = 0; d < 3; d++) {
      clock.setWeather('sunny');
      await act(1); // 물
      clock.addDays(1);
      await new Promise((r) => setTimeout(r, 120));
    }
    await act(2); // 낫으로 수확
    const spinachSlot = farm.slots.findIndex((x) => x?.itemId === 'spinach');
    expect(farm.slots[spinachSlot]).toEqual({ itemId: 'spinach', quantity: 1 });
    await farm.room.leave();

    moveTo(u.account.id, AT_SHOP);
    town = await join(u, 'shops');
    await sell(town, spinachSlot, 1);
    expect(town.gold).toBe(435);
    await buy(town, 'spinach_seed', 1);
    expect(town.gold).toBe(415);
    await town.room.leave();
    await goldMatchesLog(u.account.id);
  });

  it('같은 판매·구매 요청을 빠르게 여러 번 보내도 한 번만 처리', async () => {
    const u = await newUser();
    const s = await join(u, 'shops');
    const sim = serverSim(s);
    sim.eco.inventory = addItem(sim.eco.inventory, 'potato', 10).inventory;
    const slot = sim.eco.inventory.findIndex((x) => x?.itemId === 'potato');
    for (let i = 0; i < 5; i++) s.room.send(MESSAGE.sell, { req: 'same-sell', slot, quantity: 1 });
    for (let i = 0; i < 5; i++)
      s.room.send(MESSAGE.buy, { req: 'same-buy', itemId: 'spinach_seed', quantity: 1 });
    await new Promise((r) => setTimeout(r, 300));
    expect(s.gold).toBe(START_GOLD + 80 - 20);
    expect(sim.eco.inventory[slot]).toEqual({ itemId: 'potato', quantity: 9 });
    await s.room.leave();
    await goldMatchesLog(u.account.id);
  });

  it('경제 저장이 한 번 실패해도 그때의 골드 기록은 다음 저장에 실려 합계가 맞음', async () => {
    const u = await newUser();
    const s = await join(u, 'shops');
    await vi.waitFor(async () =>
      expect(await t.store.goldLogs(u.character.id)).not.toHaveLength(0),
    );
    const orig = t.store.saveEconomy.bind(t.store);
    let failed = 0;
    const spy = vi.spyOn(t.store, 'saveEconomy').mockImplementation(async (...args) => {
      if (args[0] === u.character.id && failed === 0) {
        failed++;
        throw new Error('DB 잠깐 끊김');
      }
      return orig(...args);
    });
    try {
      await buy(s, 'spinach_seed', 2); // -40G, 이 저장이 실패
      expect(failed).toBe(1);
      expect(s.gold).toBe(START_GOLD - 40);
      // 다음 저장(바로 저장 주기 또는 다음 구매)에 실패한 기록까지 함께
      await buy(s, 'spinach_seed', 1); // -20G
      await vi.waitFor(async () => {
        const logs = await t.store.goldLogs(u.character.id);
        expect(logs.filter((l) => l.reason === 'buy').map((l) => l.delta)).toEqual([-40, -20]);
      });
    } finally {
      spy.mockRestore();
    }
    await s.room.leave();
    await goldMatchesLog(u.account.id);
  });

  it('잡화점에서 멀면 사고팔 수 없고, 도구는 팔 수 없고, 골드가 모자라면 못 삼', async () => {
    const u = await newUser({ map: 'town', ...tileCenter({ tileX: 29, tileY: 22 }) });
    const far = await join(u, 'town');
    await buy(far, 'spinach_seed', 1);
    expect(far.gold).toBe(START_GOLD);
    expect(far.notices.at(-1)!.text).toContain('가까이');
    await far.room.leave();

    moveTo(u.account.id, AT_SHOP);
    const s = await join(u, 'shops');
    await sell(s, 0, 1); // 괭이
    expect(s.notices.at(-1)!.text).toContain('팔 수 없는');
    await buy(s, 'potato_seed', 13); // 520G > 500G
    expect(s.gold).toBe(START_GOLD);
    expect(s.notices.at(-1)!.text).toContain('모자라요');
    await buy(s, 'strawberry_seed', 1); // 고급 씨앗은 농사 Lv2부터
    expect(s.notices.at(-1)!.text).toContain('팔지 않는');
    await buy(s, 'pumpkin_seed', 1); // 가을 씨앗
    expect(s.notices.at(-1)!.text).toContain('팔지 않는');
    await s.room.leave();
    await goldMatchesLog(u.account.id);
  });

  it('가방이 가득 차면 구매·수확이 막히고 아무것도 사라지지 않음', async () => {
    const u = await newUser(AT_SOIL);
    const farm = await join(u, 'farm');
    const sim = serverSim(farm);
    // 다 자란 시금치 한 칸 만들기
    await send(farm, MESSAGE.useTool, { slot: 0, x: 20, y: 18 }, 230);
    await send(farm, MESSAGE.useTool, { slot: 3, x: 20, y: 18 }, 230);
    const tile = (farm.room.state as unknown as MapState).tiles;
    const server = t.colyseus.getRoomById(farm.room.roomId)! as unknown as {
      farm: Map<string, { growth: number }>;
    };
    server.farm.get('20,18')!.growth = 3;
    // 가방을 꽉 채움
    let inv: Inventory = emptyInventory();
    inv[0] = { itemId: 'sickle', quantity: 1 };
    for (let i = 1; i < INVENTORY_SIZE; i++) inv = addItem(inv, 'hoe', 1).inventory;
    sim.eco.inventory = inv;
    await send(farm, MESSAGE.useTool, { slot: 0, x: 20, y: 18 }, 230);
    expect(farm.notices.at(-1)!.text).toContain('가득');
    expect(server.farm.get('20,18')!.growth).toBe(3); // 작물 그대로
    expect(tile).toBeDefined();
    await farm.room.leave();

    moveTo(u.account.id, AT_SHOP);
    const town = await join(u, 'shops');
    const goldBefore = town.gold;
    await buy(town, 'spinach_seed', 1);
    expect(town.gold).toBe(goldBefore);
    expect(town.notices.at(-1)!.text).toContain('자리가 없어요');
    await town.room.leave();
    await goldMatchesLog(u.account.id);
  });

  it('출하함에 넣은 작물은 다음 날 06:00에 골드로 (접속 중)', async () => {
    const u = await newUser(AT_BIN);
    const s = await join(u, 'farm');
    await send(s, MESSAGE.hello, {});
    const sim = serverSim(s);
    sim.eco.inventory = addItem(sim.eco.inventory, 'spinach', 3).inventory;
    const slot = sim.eco.inventory.findIndex((x) => x?.itemId === 'spinach');
    await send(s, MESSAGE.ship, { req: `r${++req}`, slot, quantity: 3 } satisfies SellMessage);
    // 넣은 때 값으로 고정 (market.ts — 테스트 서버는 귀한 것이 없어 기준가)
    expect(s.shipping).toEqual([
      { itemId: 'spinach', quantity: 3, value: itemById('spinach')!.sellPrice! * 3 },
    ]);
    expect(s.gold).toBe(START_GOLD);
    clock.addDays(1);
    await vi.waitFor(() => expect(s.gold).toBe(START_GOLD + 105));
    expect(s.shipping).toEqual([]);
    await vi.waitFor(() =>
      expect(s.notices.filter((x) => x.text.includes('출하 정산'))).toHaveLength(1),
    );
    expect(s.shipReports).toEqual([
      { gold: 105, entries: [{ itemId: 'spinach', quantity: 3, value: 105 }], late: false },
    ]);
    await s.room.leave();
    await goldMatchesLog(u.account.id);
  });

  it('접속하지 않은 사이 정산된 출하: 다시 들어오면 무엇이 팔렸는지 한 번 (같은 물건은 합침)', async () => {
    const u = await newUser(AT_BIN);
    const eco = await t.store.loadEconomy(u.character.id);
    const day = clock.today();
    await t.store.saveEconomy(
      u.character.id,
      {
        ...eco,
        inventoryReady: true,
        shipping: [
          { itemId: 'spinach', quantity: 3, day: day - 2, value: 105 },
          { itemId: 'potato', quantity: 1, day: day - 1, value: 77 },
          { itemId: 'spinach', quantity: 2, day: day - 1, value: 70 },
          { itemId: 'potato', quantity: 5, day, value: 385 },
        ],
      },
      [],
    );
    const s = await join(u, 'farm');
    // 화면이 준비됐다고(hello) 하기 전에는 보내지 않음
    expect(s.gold).toBe(eco.gold + 252);
    expect(s.shipReports).toHaveLength(0);
    s.room.send(MESSAGE.hello);
    await vi.waitFor(() => expect(s.shipReports).toHaveLength(1));
    expect(s.shipReports[0]).toEqual({
      gold: 252,
      entries: [
        { itemId: 'spinach', quantity: 5, value: 175 },
        { itemId: 'potato', quantity: 1, value: 77 },
      ],
      late: true,
    });
    expect(serverSim(s).eco.gold).toBe(eco.gold + 252);
    // 오늘 넣은 것은 그대로, 다시 hello 해도 또 오지 않음
    expect(serverSim(s).eco.shipping).toHaveLength(1);
    s.room.send(MESSAGE.hello);
    await new Promise((r) => setTimeout(r, 200));
    expect(s.shipReports).toHaveLength(1);
    expect(s.notices.filter((x) => x.text.includes('출하 정산'))).toHaveLength(1);
    await s.room.leave();
    await goldMatchesLog(u.account.id);
  });

  it('화면이 준비되기 전에 접속이 끊긴 정산: 다음 접속에서 한 번 (골드는 한 번만), 가구는 웃돈으로 안 셈', async () => {
    const u = await newUser(AT_BIN);
    const eco = await t.store.loadEconomy(u.character.id);
    const day = clock.today() - 1;
    await t.store.saveEconomy(
      u.character.id,
      {
        ...eco,
        inventoryReady: true,
        shipping: [
          { itemId: 'spinach', quantity: 3, day, value: 105 },
          // 값을 내리기 전에 넣은 가구 (지금 기준가보다 비쌈)
          { itemId: 'fish_tank', quantity: 1, day, value: 400 },
        ],
      },
      [],
    );
    const first = await join(u, 'farm');
    expect(first.gold).toBe(eco.gold + 505);
    await first.room.leave();
    expect(first.shipReports).toHaveLength(0);
    const again = await join(u, 'farm');
    expect(again.gold).toBe(eco.gold + 505);
    again.room.send(MESSAGE.hello);
    await vi.waitFor(() => expect(again.shipReports).toHaveLength(1));
    expect(again.shipReports[0]).toMatchObject({ gold: 505, late: true });
    await again.room.leave();
    await goldMatchesLog(u.account.id);
    const ship = (await t.store.goldLogs(u.character.id)).filter((x) => x.reason === 'ship');
    expect(ship).toHaveLength(1);
    expect(ship[0]!.detail).toBe('spinach x3 =105, fish_tank x1 =400');
  });

  it('출하함에서 꺼내기 · 가방 버리기(귀속은 안 됨) · 가방 정리', async () => {
    const u = await newUser(AT_BIN);
    const s = await join(u, 'farm');
    const sim = serverSim(s);
    sim.eco.inventory = addItem(sim.eco.inventory, 'spinach', 3).inventory;
    sim.eco.inventory = addItem(sim.eco.inventory, 'bag_ticket', 1).inventory;
    const slotOf = (id: string) => sim.eco.inventory.findIndex((x) => x?.itemId === id);
    await send(s, MESSAGE.ship, {
      req: `r${++req}`,
      slot: slotOf('spinach'),
      quantity: 3,
    } satisfies SellMessage);
    // 넣은 때 값으로 고정 (market.ts — 테스트 서버는 귀한 것이 없어 기준가)
    expect(s.shipping).toEqual([
      { itemId: 'spinach', quantity: 3, value: itemById('spinach')!.sellPrice! * 3 },
    ]);
    // 아침 6시 전에는 되찾을 수 있음
    await send(s, MESSAGE.unship, { req: `r${++req}`, index: 0 });
    expect(s.shipping).toEqual([]);
    expect(countItem(sim.eco.inventory, 'spinach')).toBe(3);
    // 되찾은 것은 새로 얻은 것이 아니라 도감에 적지 않음 (받은 것을 넣었다 꺼내는 길)
    const { collection } = sim.eco as { collection?: { found: object } };
    expect(collection?.found ?? {}).not.toHaveProperty('spinach');
    // 버리기: 시금치 2개, 확장권(귀속)은 안 됨
    await send(s, MESSAGE.discard, { req: `r${++req}`, slot: slotOf('spinach'), quantity: 2 });
    expect(countItem(sim.eco.inventory, 'spinach')).toBe(1);
    await send(s, MESSAGE.discard, { req: `r${++req}`, slot: slotOf('bag_ticket'), quantity: 1 });
    expect(s.notices.at(-1)?.text).toContain('버릴 수 없어요');
    expect(countItem(sim.eco.inventory, 'bag_ticket')).toBe(1);
    // 정리: 흩어진 시금치를 모음, 툴바는 그대로, 물건 수는 그대로
    const bar = sim.eco.inventory.slice(0, TOOLBAR_SIZE);
    sim.eco.inventory[TOOLBAR_SIZE + 5] = { itemId: 'spinach', quantity: 4 };
    await send(s, MESSAGE.sortBag, {});
    // 툴바는 자리·물건 그대로 (같은 물건이면 개수만 채워짐)
    expect(sim.eco.inventory.slice(0, TOOLBAR_SIZE).map((x) => x?.itemId)).toEqual(
      bar.map((x) => x?.itemId),
    );
    expect(sim.eco.inventory.filter((x) => x?.itemId === 'spinach')).toHaveLength(1);
    expect(s.notices.some((x) => x.text.includes('가방을 정리했어요'))).toBe(true);
    await send(s, MESSAGE.sortBag, {});
    expect(s.notices.at(-1)?.text).toContain('이미 정리돼 있어요');
    expect(countItem(sim.eco.inventory, 'spinach')).toBe(5);
    await s.room.leave();
    await goldMatchesLog(u.account.id);
  });

  it('출하하고 로그아웃해도, 다음 날 다시 들어오면 정산됨', async () => {
    const u = await newUser(AT_BIN);
    const s = await join(u, 'farm');
    const sim = serverSim(s);
    sim.eco.inventory = addItem(sim.eco.inventory, 'potato', 2).inventory;
    const slot = sim.eco.inventory.findIndex((x) => x?.itemId === 'potato');
    await send(s, MESSAGE.ship, { req: `r${++req}`, slot, quantity: 2 } satisfies SellMessage);
    await s.room.leave();
    clock.addDays(1);
    const again = await join(u, 'farm');
    expect(again.gold).toBe(START_GOLD + 160);
    await again.room.leave();
    await goldMatchesLog(u.account.id);
  });

  it('칸 옮기기는 저장되어 다시 들어와도 그대로', async () => {
    const u = await newUser();
    const s = await join(u, 'shops');
    await send(s, MESSAGE.moveItem, { from: 3, to: 9 });
    expect(s.slots[3]).toBeNull();
    expect(s.slots[9]).toEqual({ itemId: 'spinach_seed', quantity: 15 });
    await s.room.leave();
    const again = await join(u, 'shops');
    expect(again.slots[9]).toEqual({ itemId: 'spinach_seed', quantity: 15 });
    await again.room.leave();
  });
});
