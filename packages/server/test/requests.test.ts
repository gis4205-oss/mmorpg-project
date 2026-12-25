// 주민 부탁 (shared/src/requests.ts): 게시판 앞에서 가방의 물건을 내면 골드, 3개 다 하면 보너스, 저장
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  REQUEST_BONUS_GOLD,
  addChick,
  addItem,
  addStock,
  newBarn,
  newCoop,
  countAny,
  dailyRequests,
  REQUEST_POINTS,
  residentOfKind,
  requestDay,
  starItemId,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  tileCenter,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type RequestsMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2630;
const board = mapInfo('town').points.npc_board!;

describe('주민 부탁', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60 * 5000); // 봄 1일

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('게시판 앞에서 부탁 3개를 들어주면 골드 + 보너스, 같은 부탁은 한 번만', async () => {
    const day = requestDay(Date.now());
    const ask = (id: string) => dailyRequests(id, day, clock.time().season);
    // 부탁은 캐릭터마다 달라서, 작물 부탁이 든 사람이 나올 때까지
    let u = await t.makeUser('crop0', { map: 'town', ...tileCenter(board) });
    for (let i = 1; !ask(u.character.id).some((r) => starItemId(r.itemId)); i++)
      u = await t.makeUser(`crop${i}`, { map: 'town', ...tileCenter(board) });
    const today = ask(u.character.id);
    let inv = emptyInventory();
    // 작물 부탁은 반짝 작물로도 들어줄 수 있음
    for (const r of today)
      inv = addItem(inv, starItemId(r.itemId) ?? r.itemId, r.quantity).inventory;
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
      slots: [] as Inventory,
      gold: 0,
      req: null as RequestsMessage | null,
      notices: [] as string[],
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.requests, (m: RequestsMessage) => (s.req = m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
      if (m.gold !== undefined) s.gold = m.gold;
    });
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });
    room.send(MESSAGE.requests);
    await vi.waitFor(() =>
      expect(s.req?.list.map((x) => x.itemId)).toEqual(today.map((r) => r.itemId)),
    );

    // 지난 날 목록으로 건네면 거절 (오전 6시가 지난 뒤 화면이 오래된 경우)
    room.send(MESSAGE.requestTurnIn, { req: 'old', index: 0, day: day - 1 });
    await vi.waitFor(() =>
      expect(s.notices.some((n) => n.includes('새 부탁이 왔어요'))).toBe(true),
    );
    expect(s.gold).toBe(0);
    today.forEach((_, i) => room.send(MESSAGE.requestTurnIn, { req: `r${i}`, index: i, day }));
    const total = today.reduce((a, r) => a + r.reward, 0) + REQUEST_BONUS_GOLD;
    await vi.waitFor(() => expect(s.gold).toBe(total));
    for (const r of today) expect(countAny(s.slots, r.itemId)).toBe(0);
    await vi.waitFor(() => expect(s.req?.list.every((x) => x.done)).toBe(true));
    expect(s.notices.some((n) => n.includes('모두 들어줬어요'))).toBe(true);

    // 다시 내면 거부 (골드 그대로)
    room.send(MESSAGE.requestTurnIn, { req: 'again', index: 0, day });
    await vi.waitFor(() => expect(s.notices.at(-1)).toContain('이미 들어준'));
    expect(s.gold).toBe(total);

    await room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.gold).toBe(total);
      expect(eco.requests).toMatchObject({ day, done: [0, 1, 2] });
      // 부탁한 주민마다 친밀도 +25
      for (const r of today)
        expect(eco.residents?.[residentOfKind(r.kind)!.id]?.points).toBe(REQUEST_POINTS);
      expect(eco.requests?.list.map((r) => r.itemId)).toEqual(today.map((r) => r.itemId));
    });
  });

  it('소·양·닭을 기르면 오늘의 부탁에 우유·양털·달걀이 섞임', async () => {
    const day = requestDay(Date.now());
    const goods = ['egg', 'milk', 'wool'];
    const today = clock.today();
    const ask = (id: string) => dailyRequests(id, day, clock.time().season, goods);
    let u = await t.makeUser('own0', { map: 'town', ...tileCenter(board) });
    for (let i = 1; !ask(u.character.id).some((r) => goods.includes(r.itemId)); i++)
      u = await t.makeUser(`own${i}`, { map: 'town', ...tileCenter(board) });
    const barn = addStock(
      addStock(newBarn(today), 'cow', '누렁', 'brown', today),
      'sheep',
      '구름',
      'white',
      today,
    );
    await t.store.saveEconomy(
      u.character.id,
      {
        ...(await t.store.loadEconomy(u.character.id)),
        coop: { ...addChick(newCoop(today), '노랑', 'white', today), eggs: 1 },
        barn: { ...barn, animals: barn.animals.map((a) => ({ ...a, ready: 1 })) },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    let req: RequestsMessage | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.requests, (m: RequestsMessage) => (req = m));
    room.send(MESSAGE.requests);
    await vi.waitFor(() =>
      expect(req?.list.map((x) => x.itemId)).toEqual(ask(u.character.id).map((r) => r.itemId)),
    );
    await room.leave();
  });

  it('게시판에서 멀면, 물건이 모자라면 거부', async () => {
    const u = await t.makeUser('req2');
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const notices: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.send(MESSAGE.requestTurnIn, { req: 'far', index: 0, day: requestDay(Date.now()) });
    await vi.waitFor(() => expect(notices.some((n) => n.includes('게시판 앞에서'))).toBe(true));
    await room.leave();
  });
});
