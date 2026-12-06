import { emptyBag, emptySkills } from '@mmo/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  GIVE_MIN_XP,
  MESSAGE,
  TOOL_COOLDOWN_MS,
  addItem,
  countItem,
  emptyInventory,
  tileCenter,
  type ActMessage,
  type ChatMessage,
  type FriendsMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type TradeClosedMessage,
  type TradeInviteMessage,
  type TradeStateMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2601;
/** 마을 광장 가운데쯤. 서로 가까운 자리 / 멀리 떨어진 자리 */
const TOWN = (tileX: number, tileY: number) => ({ map: 'town', ...tileCenter({ tileX, tileY }) });
/** 경작지 안 한 칸 (20,19) */
const FIELD = { tileX: 20, tileY: 19 };

type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

interface Session {
  room: Room;
  user: User;
  slots: Inventory;
  gold: number;
  chats: ChatMessage[];
  notices: NoticeMessage[];
  friends: FriendsMessage['friends'];
  invites: TradeInviteMessage[];
  trade: TradeStateMessage | null;
  closed: TradeClosedMessage[];
  acts: ActMessage[];
}

const st = (s: Session) => s.room.state as unknown as MapState;
const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms));
/** 도구 쿨다운이 지나기를 기다림 */
const TOOL_WAIT = TOOL_COOLDOWN_MS + 20;

describe('소셜: 채팅·친구·농장 방문·거래·선물', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000); // 봄 1일 07:00쯤
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  /** 시작 아이템 대신 이 가방·골드로 시작 */
  async function user(
    at: { map: string; x: number; y: number },
    items: [string, number][] = [],
    gold = 0,
  ) {
    const u = await t.makeUser(`soc${++n}`, at);
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold,
        inventoryReady: true,
        inventory,
        shipping: [],
        // 물건·골드를 주려면 숙련도가 조금 있어야 함 (GIVE_MIN_XP)
        skills: { ...emptySkills(), cooking: GIVE_MIN_XP },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: gold, balance: gold }],
    );
    return u;
  }

  async function join(u: User, map: 'town' | 'farm', owner = u.account.id): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const s = {
      user: u,
      slots: [],
      gold: -1,
      chats: [],
      notices: [],
      friends: [],
      invites: [],
      trade: null,
      closed: [],
      acts: [],
    } as unknown as Session;
    const room = await sdk.joinOrCreate(map, map === 'farm' ? { owner } : {});
    s.room = room;
    const ready = new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        s.gold = m.gold;
        resolve();
      });
    });
    room.onMessage(MESSAGE.clock, () => {});
    room.onMessage(MESSAGE.emote, () => {});
    room.onMessage(MESSAGE.act, (m: ActMessage) => s.acts.push(m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      if (m.gold !== undefined) s.gold = m.gold;
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.onMessage(MESSAGE.chat, (m: ChatMessage) => s.chats.push(m));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.friends, (m: FriendsMessage) => (s.friends = m.friends));
    room.onMessage(MESSAGE.tradeInvite, (m: TradeInviteMessage) => s.invites.push(m));
    room.onMessage(MESSAGE.tradeState, (m: TradeStateMessage) => (s.trade = m));
    room.onMessage(MESSAGE.tradeClosed, (m: TradeClosedMessage) => {
      s.closed.push(m);
      s.trade = null;
    });
    room.send(MESSAGE.inventory);
    await ready;
    return s;
  }

  const send = async (s: Session, type: string, msg?: object, ms = 150) => {
    s.room.send(type, msg);
    await wait(ms);
  };
  // 도감 기록 알림은 얻은 알림 뒤에 따로 옴 → 빼고 봄
  const lastNotice = (s: Session) =>
    s.notices.filter((n) => !n.text.startsWith('도감')).at(-1)?.text ?? '';

  async function savedEconomy(u: User) {
    return t.store.loadEconomy(u.character.id);
  }

  it('근처 채팅은 화면 안 사람에게만, 전체 채팅은 모든 맵에, 귓속말은 그 사람에게만', async () => {
    const a = await join(await user(TOWN(20, 15)), 'town');
    const near = await join(await user(TOWN(22, 16)), 'town');
    const far = await join(await user(TOWN(20 + 20, 15)), 'town'); // 320px 떨어짐 (화면 밖)
    const farm = await join(await user({ map: 'farm', ...tileCenter(FIELD) }), 'farm');

    await send(a, MESSAGE.chat, { channel: 'near', text: '  안녕하세요  ' });
    expect(a.chats.at(-1)).toMatchObject({
      channel: 'near',
      text: '안녕하세요',
      session: a.room.sessionId,
    });
    expect(near.chats.at(-1)?.text).toBe('안녕하세요');
    expect(far.chats).toHaveLength(0);
    expect(farm.chats).toHaveLength(0);

    await send(a, MESSAGE.chat, { channel: 'all', text: '모두 안녕' });
    for (const s of [a, near, far, farm])
      expect(s.chats.at(-1)).toMatchObject({ channel: 'all', text: '모두 안녕' });

    await send(a, MESSAGE.chat, {
      channel: 'whisper',
      to: farm.user.character.name.toUpperCase(),
      text: '쉿',
    });
    expect(farm.chats.at(-1)).toMatchObject({
      channel: 'whisper',
      from: a.user.character.name,
      text: '쉿',
    });
    expect(a.chats.at(-1)).toMatchObject({ channel: 'whisper', to: farm.user.character.name });
    expect(near.chats.at(-1)?.text).toBe('모두 안녕');

    await send(a, MESSAGE.chat, { channel: 'whisper', to: '없는사람', text: '여보세요' });
    expect(lastNotice(a)).toContain('접속해 있지 않아요');

    for (const s of [a, near, far, farm]) await s.room.leave();
  });

  it('금칙어는 가려지고, 도배는 막힘', async () => {
    const a = await join(await user(TOWN(20, 15)), 'town');
    await send(a, MESSAGE.chat, { channel: 'near', text: '아 시발' });
    expect(a.chats.at(-1)?.text).toBe('아 **');
    for (let i = 0; i < 6; i++) a.room.send(MESSAGE.chat, { channel: 'near', text: `도배${i}` });
    await wait(200);
    expect(a.chats.filter((c) => c.text.startsWith('도배')).length).toBeLessThan(6);
    expect(lastNotice(a)).toContain('너무 빨라요');
    await a.room.leave();
  });

  it('친구로 추가해 준 사람의 농장에만 갈 수 있고, 손님이 준 물은 주인이 들어왔을 때 남아 있음', async () => {
    const ownerU = await user(TOWN(20, 15));
    const guestU = await user({ map: 'farm', ...tileCenter(FIELD) }, [['watering_can', 1]]);
    const strangerU = await user(TOWN(21, 15));
    const today = clock.today();
    // 주인 농장: (20,19)에 오늘 심은 감자 (물 안 줌), (21,19)에 다 자란 감자
    await t.store.saveFarm(ownerU.account.id, [
      { x: 20, y: 19, crop: 'potato', growth: 0, wateredDay: -1, withered: false, day: today },
      { x: 21, y: 19, crop: 'potato', growth: 99, wateredDay: -1, withered: false, day: today },
    ]);

    const owner = await join(ownerU, 'town');
    const guestTown = await join(guestU, 'town');

    // 아직 친구가 아니면 못 들어감
    await guestTown.room.leave();
    await expect(join(guestU, 'farm', ownerU.account.id)).rejects.toThrow();

    // 주인이 손님을 친구로 추가 → 손님에게 알림·목록
    const guestBack = await join(guestU, 'town');
    await send(owner, MESSAGE.friendAdd, { name: guestU.character.name });
    expect(lastNotice(owner)).toContain('친구로 추가했어요');
    await vi.waitFor(() =>
      expect(guestBack.friends.find((f) => f.name === ownerU.character.name)).toMatchObject({
        addedMe: true,
        added: false,
        online: true,
      }),
    );
    expect(lastNotice(guestBack)).toContain('놀러 갈 수 있어요');
    await guestBack.room.leave();

    // 모르는 사람은 여전히 못 들어감
    await expect(join(strangerU, 'farm', ownerU.account.id)).rejects.toThrow();

    // 손님: 물주기는 되고, 수확·괭이는 안 됨
    t.visitAt(guestU, 'farm', ownerU.account.id, tileCenter(FIELD));
    const guest = await join(guestU, 'farm', ownerU.account.id);
    expect(st(guest).ownerName).toBe(ownerU.character.name);
    await send(guest, MESSAGE.useTool, { slot: 0, x: 20, y: 19 }, 300);
    expect(st(guest).tiles.get('20,19')?.watered).toBe(true);
    await send(guest, MESSAGE.useTool, { slot: 0, x: 21, y: 19 }, 300);
    expect(lastNotice(guest)).toContain('주인만');
    expect(st(guest).tiles.get('21,19')?.crop).toBe('potato');
    await guest.room.leave();
    await wait(300);

    // 주인이 농장에 들어오면 물 준 칸이 그대로
    const saved = await t.store.loadFarm(ownerU.account.id);
    expect(saved.find((x) => x.x === 20 && x.y === 19)?.wateredDay).toBe(today);
    await owner.room.leave();
    const ownerFarm = await join(ownerU, 'farm');
    expect(st(ownerFarm).tiles.get('20,19')?.watered).toBe(true);
    // 주인은 수확할 수 있음
    await ownerFarm.room.leave();
  });

  it('도구를 휘두르면 근처 사람에게 동작 알림 (본인에게는 안 보냄)', async () => {
    const ownerU = await user({ map: 'farm', ...tileCenter({ tileX: 22, tileY: 19 }) });
    const guestU = await user({ map: 'farm', ...tileCenter(FIELD) }, [['watering_can', 1]]);
    await t.store.addFriend(ownerU.character.id, guestU.character.id);
    const owner = await join(ownerU, 'farm');
    t.visitAt(guestU, 'farm', ownerU.account.id, tileCenter(FIELD));
    const guest = await join(guestU, 'farm', ownerU.account.id);
    await send(guest, MESSAGE.useTool, { slot: 0, x: 20, y: 19 }, 300);
    // 든 아이템도 같이 (보는 사람 화면의 동작 모양)
    expect(owner.acts).toEqual([{ session: guest.room.sessionId, pose: 'water' }]);
    expect(guest.acts).toEqual([]);
    // 너무 멀어서 거절된 요청은 알리지 않음
    await wait(TOOL_WAIT);
    await send(guest, MESSAGE.useTool, { slot: 0, x: 26, y: 19 }, 300);
    expect(owner.acts).toHaveLength(1);
    await guest.room.leave();
    await owner.room.leave();
  });

  it('손님은 괭이·씨앗을 쓸 수 없음', async () => {
    const ownerU = await user(TOWN(20, 15));
    const guestU = await user({ map: 'farm', ...tileCenter(FIELD) }, [
      ['hoe', 1],
      ['potato_seed', 3],
    ]);
    const owner = await join(ownerU, 'town');
    await send(owner, MESSAGE.friendAdd, { name: guestU.character.name });
    // 주인이 접속해 있을 때 (없으면 구경만 — invites.test.ts)
    t.visitAt(guestU, 'farm', ownerU.account.id, tileCenter(FIELD));
    const guest = await join(guestU, 'farm', ownerU.account.id);
    await send(guest, MESSAGE.useTool, { slot: 0, x: 20, y: 19 }, 300);
    expect(lastNotice(guest)).toContain('물주기만');
    expect(st(guest).tiles.size).toBe(0);
    await guest.room.leave();
    await owner.room.leave();
  });

  /** 마을에서 가까이 선 두 사람이 거래를 엶 */
  async function openTrade(
    aItems: [string, number][],
    aGold: number,
    bItems: [string, number][],
    bGold: number,
  ) {
    const a = await join(await user(TOWN(20, 15), aItems, aGold), 'town');
    const b = await join(await user(TOWN(21, 15), bItems, bGold), 'town');
    await send(a, MESSAGE.tradeRequest, { target: b.room.sessionId });
    expect(b.invites.at(-1)?.from).toBe(a.room.sessionId);
    await send(b, MESSAGE.tradeAnswer, { from: a.room.sessionId, accept: true });
    expect(a.trade?.partner).toBe(b.user.character.name);
    expect(b.trade?.partner).toBe(a.user.character.name);
    return { a, b };
  }

  async function goldMatchesLog(u: User) {
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      const logs = await t.store.goldLogs(u.character.id);
      expect(logs.reduce((sum, l) => sum + l.delta, 0)).toBe(eco.gold);
    });
  }

  it('거래: 양쪽 다 확인하면 한 번에 교환하고 DB에도 저장', async () => {
    const { a, b } = await openTrade([['potato', 5]], 100, [['strawberry', 3]], 50);
    await send(a, MESSAGE.tradeOffer, { items: [{ itemId: 'potato', quantity: 5 }], gold: 20 });
    await send(b, MESSAGE.tradeOffer, { items: [{ itemId: 'strawberry', quantity: 2 }], gold: 0 });
    expect(a.trade?.theirs.items).toEqual([{ itemId: 'strawberry', quantity: 2 }]);

    await send(a, MESSAGE.tradeConfirm);
    expect(b.trade?.theirConfirm).toBe(true);
    // 확인한 뒤 상대가 내용을 바꾸면 확인이 풀림
    await send(b, MESSAGE.tradeOffer, { items: [{ itemId: 'strawberry', quantity: 3 }], gold: 0 });
    expect(a.trade?.myConfirm).toBe(false);
    await send(a, MESSAGE.tradeConfirm);
    await send(b, MESSAGE.tradeConfirm);

    expect(a.closed.at(-1)?.done).toBe(true);
    expect(countItem(a.slots, 'strawberry')).toBe(3);
    expect(countItem(a.slots, 'potato')).toBe(0);
    expect(countItem(b.slots, 'potato')).toBe(5);
    expect(a.gold).toBe(80);
    expect(b.gold).toBe(70);
    await vi.waitFor(async () => {
      expect(countItem((await savedEconomy(b.user)).inventory, 'potato')).toBe(5);
      expect((await savedEconomy(a.user)).gold).toBe(80);
    });
    await goldMatchesLog(a.user);
    await goldMatchesLog(b.user);
    await a.room.leave();
    await b.room.leave();
  });

  it('거래 도중 한쪽이 접속을 끊으면 아무것도 교환되지 않음', async () => {
    const { a, b } = await openTrade([['potato', 5]], 100, [], 50);
    await send(a, MESSAGE.tradeOffer, { items: [{ itemId: 'potato', quantity: 5 }], gold: 100 });
    await send(b, MESSAGE.tradeOffer, { items: [], gold: 50 });
    await send(a, MESSAGE.tradeConfirm);
    await b.room.leave();
    await wait(200);
    expect(a.closed.at(-1)).toMatchObject({ done: false });
    // 상대가 떠난 뒤 확인을 눌러도 아무 일 없음
    await send(a, MESSAGE.tradeConfirm);
    expect(countItem(a.slots, 'potato')).toBe(5);
    expect(a.gold).toBe(100);
    await a.room.leave();
    await wait(200);
    expect(countItem((await savedEconomy(a.user)).inventory, 'potato')).toBe(5);
    expect((await savedEconomy(b.user)).gold).toBe(50);
    expect(countItem((await savedEconomy(b.user)).inventory, 'potato')).toBe(0);
  });

  it('상대가 다른 곳에서 새로 접속하는 중이면 확인해도 교환되지 않음 (복제 방지)', async () => {
    const { a, b } = await openTrade([['potato', 5]], 100, [], 50);
    await send(a, MESSAGE.tradeOffer, { items: [{ itemId: 'potato', quantity: 5 }], gold: 0 });
    await send(b, MESSAGE.tradeOffer, { items: [], gold: 50 });
    await send(b, MESSAGE.tradeConfirm);
    // B의 새 접속이 막 등록됨 (이전 접속은 아직 룸에 있지만 살아 있는 접속이 아님)
    await t.sessions.claim(b.user.account.id, {
      sessionId: 'new-window',
      save: async () => {},
      kick: () => {},
    });
    await send(a, MESSAGE.tradeConfirm);
    expect(a.closed.at(-1)).toMatchObject({ done: false });
    expect(countItem(a.slots, 'potato')).toBe(5);
    expect(a.gold).toBe(100);
    t.sessions.release(b.user.account.id, 'new-window');
    await a.room.leave();
    await b.room.leave();
  });

  it('거래 중 아이템을 다른 칸으로 옮겨도 복사되지 않음', async () => {
    const { a, b } = await openTrade([['potato', 10]], 0, [], 0);
    await send(a, MESSAGE.tradeOffer, { items: [{ itemId: 'potato', quantity: 10 }], gold: 0 });
    await send(b, MESSAGE.tradeConfirm);
    await send(a, MESSAGE.tradeConfirm);
    // 이미 끝났으면 다시 열어서 확인 직전에 칸 옮기기를 시험
    expect(a.closed.at(-1)?.done).toBe(true);
    expect(countItem(a.slots, 'potato') + countItem(b.slots, 'potato')).toBe(10);

    const t2 = await openTrade([['potato', 10]], 0, [], 0);
    await send(t2.a, MESSAGE.tradeOffer, { items: [{ itemId: 'potato', quantity: 10 }], gold: 0 });
    await send(t2.b, MESSAGE.tradeConfirm);
    // 확인한 뒤 칸을 옮김 → 양쪽 확인이 풀리고, 교환해도 개수는 그대로
    const from = t2.a.slots.findIndex((x) => x?.itemId === 'potato');
    await send(t2.a, MESSAGE.moveItem, { from, to: 20 });
    expect(t2.b.trade?.myConfirm).toBe(false);
    await send(t2.a, MESSAGE.tradeConfirm);
    await send(t2.b, MESSAGE.tradeConfirm);
    expect(countItem(t2.a.slots, 'potato')).toBe(0);
    expect(countItem(t2.b.slots, 'potato')).toBe(10);
    await vi.waitFor(async () => {
      const total =
        countItem((await savedEconomy(t2.a.user)).inventory, 'potato') +
        countItem((await savedEconomy(t2.b.user)).inventory, 'potato');
      expect(total).toBe(10);
    });
    for (const s of [a, b, t2.a, t2.b]) await s.room.leave();
  });

  it('가진 것보다 많이 올리면 거절', async () => {
    const { a, b } = await openTrade([['potato', 2]], 10, [], 0);
    await send(a, MESSAGE.tradeOffer, { items: [{ itemId: 'potato', quantity: 3 }], gold: 0 });
    expect(lastNotice(a)).toContain('모자라요');
    expect(a.trade?.mine.items).toEqual([]);
    await send(a, MESSAGE.tradeOffer, { items: [], gold: 11 });
    expect(a.trade?.mine.gold).toBe(0);
    await send(a, MESSAGE.tradeCancel);
    expect(b.closed.at(-1)?.done).toBe(false);
    await a.room.leave();
    await b.room.leave();
  });

  it('선물: 가까이 있는 사람에게 아이템을 줌 (같은 요청은 한 번만)', async () => {
    const a = await join(
      await user(TOWN(20, 15), [
        ['potato', 5],
        ['hoe', 1],
      ]),
      'town',
    );
    const b = await join(await user(TOWN(21, 15)), 'town');
    const slot = a.slots.findIndex((x) => x?.itemId === 'potato');
    const msg = { req: 'gift-1', target: b.room.sessionId, slot, quantity: 2 };
    a.room.send(MESSAGE.gift, msg);
    a.room.send(MESSAGE.gift, msg);
    await wait(200);
    expect(countItem(a.slots, 'potato')).toBe(3);
    expect(countItem(b.slots, 'potato')).toBe(2);
    expect(lastNotice(b)).toContain('선물');
    // 도구는 선물 안 됨
    const hoe = a.slots.findIndex((x) => x?.itemId === 'hoe');
    await send(a, MESSAGE.gift, {
      req: 'gift-2',
      target: b.room.sessionId,
      slot: hoe,
      quantity: 1,
    });
    expect(lastNotice(a)).toContain('도구');
    await vi.waitFor(async () =>
      expect(countItem((await savedEconomy(b.user)).inventory, 'potato')).toBe(2),
    );
    await a.room.leave();
    await b.room.leave();
  });

  it('선물 저장이 잠깐 실패하면 두 사람을 같이 다시 저장 (한쪽만 따로 저장되지 않음)', async () => {
    const a = await join(await user(TOWN(20, 15), [['potato', 5]]), 'town');
    const b = await join(await user(TOWN(21, 15)), 'town');
    const joint = vi.spyOn(t.store, 'saveEconomies').mockRejectedValueOnce(new Error('잠깐 실패'));
    const slot = a.slots.findIndex((x) => x?.itemId === 'potato');
    a.room.send(MESSAGE.gift, { req: 'gift-retry', target: b.room.sessionId, slot, quantity: 2 });
    await vi.waitFor(() => expect(joint).toHaveBeenCalledTimes(2), { timeout: 4000 });
    await vi.waitFor(async () =>
      expect(countItem((await savedEconomy(b.user)).inventory, 'potato')).toBe(2),
    );
    expect(countItem((await savedEconomy(a.user)).inventory, 'potato')).toBe(3);
    // 다시 저장할 때도 두 사람이 한 번에 (한쪽만 따로 저장하지 않음)
    expect(joint.mock.calls[1]![0].map((x) => x.characterId).sort()).toEqual(
      [a.user.character.id, b.user.character.id].sort(),
    );
    joint.mockRestore();
    await a.room.leave();
    await b.room.leave();
  });
});
