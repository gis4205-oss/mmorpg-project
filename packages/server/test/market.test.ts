// 오늘의 귀한 것: 팔기 값, 하루 웃돈 상한, 06시가 지나 값이 내려가면 다시 물음, 출하함은 넣은 때 값 (shared market.ts)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MARKET_BONUS_CAP,
  MESSAGE,
  addItem,
  marketUnit,
  countItem,
  emptyInventory,
  itemById,
  tileCenter,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type MarketMessage,
  type MarketPick,
  type NoticeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2659;
/** 잡화점 주인(18,11) 바로 아래 길 */
const AT_SHOP = { map: 'town', ...tileCenter({ tileX: 17, tileY: 12 }) };

interface Session {
  room: Room;
  gold: number;
  market: MarketMessage | null;
  notices: string[];
}

describe('오늘의 귀한 것', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60 * 5000);
  let n = 0;
  let req = 0;
  let crop: MarketPick;
  let base = 0;
  let unit = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000, clock });
    await t.market.load();
    crop = t.market.picks().find((p) => p.kind === 'crop')!;
    base = itemById(crop.itemId)!.sellPrice!;
    unit = marketUnit(base, crop.mult);
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const charOf = (u: { account: { id: string } }) =>
    [...t.store.characters.values()].find((x) => x.accountId === u.account.id)!;

  async function setup(u: { account: { id: string } }, quantity: number) {
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    eco.inventoryReady = true;
    eco.inventory = addItem(emptyInventory(), crop.itemId, quantity).inventory;
    await t.store.saveEconomy(c.id, eco, []);
    return c;
  }

  async function join(u: Awaited<ReturnType<typeof t.makeUser>>): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('town', {});
    const s: Session = { room, gold: -1, market: null, notices: [] };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.market, (m: MarketMessage) => (s.market = m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      if (m.gold !== undefined) s.gold = m.gold;
    });
    const ready = new Promise<void>((resolve) =>
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.gold = m.gold;
        resolve();
      }),
    );
    room.send(MESSAGE.inventory);
    room.send(MESSAGE.hello);
    await ready;
    await vi.waitFor(() => expect(s.market).not.toBeNull());
    return s;
  }

  async function sell(s: Session, quantity: number, expected?: number) {
    const before = s.notices.length;
    s.room.send(MESSAGE.sell, {
      req: `m${++req}`,
      slot: 0,
      quantity,
      ...(expected !== undefined ? { expect: expected } : {}),
    });
    await vi.waitFor(() => expect(s.notices.length).toBeGreaterThan(before));
    return s.notices.at(-1)!;
  }

  it('셋을 고르고, 들어오면(hello) 오늘 시세·남은 웃돈·주민 한마디를 받음', async () => {
    const picks = t.market.picks();
    expect(picks.map((p) => p.kind)).toEqual(['crop', 'fish', 'forage']);
    const u = await t.makeUser(`mk${++n}`, AT_SHOP);
    await setup(u, 1);
    const s = await join(u);
    expect(s.market!.picks.map((p) => p.itemId)).toEqual(picks.map((p) => p.itemId));
    expect(s.market!.bonusLeft).toBe(MARKET_BONUS_CAP);
    expect(s.market!.picks[0]!.line).toContain(itemById(crop.itemId)!.name);
    expect(s.market!.picks[0]!.teller).toBe('빵집 보리');
    await s.room.leave();
  });

  it('귀한 것을 팔면 웃돈, 골드 기록에 개당 값, 남은 웃돈이 줄어듦', async () => {
    const u = await t.makeUser(`mk${++n}`, AT_SHOP);
    const c = await setup(u, 5);
    const s = await join(u);
    const text = await sell(s, 2, unit * 2);
    expect(text).toContain('귀한 값');
    await vi.waitFor(() => expect(s.gold).toBe(unit * 2));
    await vi.waitFor(() => expect(s.market!.bonusLeft).toBe(MARKET_BONUS_CAP - (unit - base) * 2));
    await vi.waitFor(async () => {
      const logs = await t.store.goldLogs(c.id);
      expect(logs.some((l) => l.reason === 'sell' && l.detail?.includes(`@${unit}`))).toBe(true);
      const e = await t.store.loadEconomy(c.id);
      expect(e.market?.bonus).toBe((unit - base) * 2);
      expect(e.gold).toBe(unit * 2);
    });
    await s.room.leave();
  });

  it('하루 웃돈 상한을 넘는 것은 기준가 (아래로는 안 내려감)', async () => {
    const u = await t.makeUser(`mk${++n}`, AT_SHOP);
    const c = await setup(u, 3);
    const eco = await t.store.loadEconomy(c.id);
    eco.market = { day: t.market.day(), bonus: MARKET_BONUS_CAP - 1 };
    await t.store.saveEconomy(c.id, eco, []);
    const s = await join(u);
    expect(s.market!.bonusLeft).toBe(1);
    // 귀한 값을 다 받은 줄 모르는 옛 화면의 합으로는 팔지 않음
    expect(await sell(s, 3, unit * 3)).toContain('값이 바뀌었어요');
    await sell(s, 3, base * 3 + 1);
    await vi.waitFor(() => expect(s.gold).toBe(base * 3 + 1));
    await vi.waitFor(() => expect(s.market!.bonusLeft).toBe(0));
    await s.room.leave();
  });

  it('지난 날 웃돈 기록은 오늘 상한에 들어가지 않음', async () => {
    const u = await t.makeUser(`mk${++n}`, AT_SHOP);
    const c = await setup(u, 1);
    const eco = await t.store.loadEconomy(c.id);
    eco.market = { day: t.market.day() - 1, bonus: MARKET_BONUS_CAP };
    await t.store.saveEconomy(c.id, eco, []);
    const s = await join(u);
    expect(s.market!.bonusLeft).toBe(MARKET_BONUS_CAP);
    await s.room.leave();
  });

  it('화면이 본 값보다 낮으면 팔지 않고 다시 물음, 높으면 그냥 팖', async () => {
    const u = await t.makeUser(`mk${++n}`, AT_SHOP);
    const c = await setup(u, 2);
    const s = await join(u);
    expect(await sell(s, 1, unit + 1)).toContain('값이 바뀌었어요');
    expect(countItem((await t.store.loadEconomy(c.id)).inventory, crop.itemId)).toBe(2);
    expect(await sell(s, 1, unit - 5)).toContain('팔았어요');
    await s.room.leave();
  });

  it('출하함 정산: 값이 붙은 줄은 그 값, 예전 기록(값 없음)은 기준가', async () => {
    const u = await t.makeUser(`mk${++n}`, AT_SHOP);
    const c = await setup(u, 0);
    const eco = await t.store.loadEconomy(c.id);
    const today = clock.today();
    eco.shipping = [
      { itemId: 'stone', quantity: 10, day: today },
      { itemId: crop.itemId, quantity: 4, day: today, value: unit * 4 },
    ];
    await t.store.saveEconomy(c.id, eco, []);
    clock.addDays(1);
    const s = await join(u);
    await vi.waitFor(() => expect(s.gold).toBe(unit * 4 + itemById('stone')!.sellPrice! * 10));
    await vi.waitFor(async () => {
      const logs = await t.store.goldLogs(c.id);
      expect(logs.some((l) => l.reason === 'ship' && l.detail?.includes(`=${unit * 4}`))).toBe(
        true,
      );
    });
    await s.room.leave();
  });
});
