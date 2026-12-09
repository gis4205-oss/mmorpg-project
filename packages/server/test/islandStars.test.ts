// 섬 별점: 내 농장의 꾸미기·작물로 별 1~5, 처음 오른 별만 골드 보상 (다시 들어와도 두 번 안 받음)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  type TreeShakenMessage,
  STAR_REWARDS,
  STAR_REWARD_MIN_XP,
  decorAllowed,
  islandRating,
  outdoorDecorStock,
  starRewards,
  tileCenter,
  type NoticeMessage,
  WEEKLY_DECOR,
  WEEKLY_DECOR_PRICE,
  weeklyDecorId,
  DAILY_FURNITURE_IDS,
  DAILY_FURNITURE_PRICE,
  dailyFurnitureDay,
  dailyFurnitureSeason,
  dailyFurnitureIds,
  furnitureSeason,
  rebuyPrice,
  setHelperPick,
} from '@mmo/shared';
import type { MapState, RoomCore } from '../src/rooms/MapRoom.ts';
import { atKeeper, bootTestServer } from './helpers.ts';

const PORT = 2646;

describe('islandRating', () => {
  it('꾸미기 점수 + 종류 덤 + 작물, 별 경계', () => {
    expect(islandRating([], 0)).toEqual({ points: 0, stars: 1, toNext: 25 });
    const pots = Array.from({ length: 6 }, () => ({ kind: 'flower_pot' }));
    // 4 × 6 + 종류 1 × 4 = 28 → 별 2개
    expect(islandRating(pots, 0)).toMatchObject({ points: 28, stars: 2 });
    expect(islandRating([{ kind: 'chest' }], 0).points).toBe(0);
    expect(islandRating([], 300).points).toBe(30);
    expect(starRewards(0, 3)).toEqual([
      { stars: 2, gold: STAR_REWARDS[2] },
      { stars: 3, gold: STAR_REWARDS[3] },
    ]);
    expect(starRewards(3, 3)).toEqual([]);
    // 섬 꾸미기는 밖에만, 별점에 들어감
    expect(decorAllowed('well', 'farm')).toBe(true);
    expect(decorAllowed('well', 'house')).toBe(false);
    expect(islandRating([{ kind: 'well' }], 0).points).toBe(9 + 4);
    expect(outdoorDecorStock().map((i) => i.id)).toEqual([
      'flower_bed',
      'young_tree',
      'signpost',
      'bird_bath',
      'well',
      'apple_tree',
      'peach_tree',
      'chestnut_tree',
    ]);
  });
});

describe('섬 별점 (룸)', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(token: string, owner: string) {
    const sdk = new Client(t.url);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('farm', { owner });
    const notices: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.send(MESSAGE.hello, {});
    room.send(MESSAGE.inventory);
    return { room, notices, state: () => t.colyseus.getRoomById(room.roomId)!.state as MapState };
  }

  it('처음 별이 오르면 골드, 다시 들어와도 한 번만', async () => {
    const u = await t.makeUser('star1', { map: 'farm', ...tileCenter({ tileX: 9, tileY: 9 }) });
    const eco = await t.store.loadEconomy(u.character.id);
    eco.inventoryReady = true;
    eco.gold = 0;
    eco.skills = { ...eco.skills, farming: STAR_REWARD_MIN_XP };
    eco.decor = Array.from({ length: 6 }, (_, i) => ({ x: 20 + i, y: 10, kind: 'flower_pot' }));
    await t.store.saveEconomy(u.character.id, eco, [], true);
    const a = await join(u.token, u.account.id);
    await vi.waitFor(() => expect(a.state().islandStars).toBe(2), { timeout: 3000 });
    expect(a.state().islandPoints).toBe(28);
    await vi.waitFor(() => expect(a.notices.some((s) => s.includes('섬 별점'))).toBe(true));
    await a.room.leave();
    await vi.waitFor(async () => {
      const saved = await t.store.loadEconomy(u.character.id);
      expect(saved.gold).toBe(STAR_REWARDS[2]);
      expect(saved.islandStars).toBe(2);
    });
    const b = await join(u.token, u.account.id);
    await vi.waitFor(() => expect(b.state().islandStars).toBe(2), { timeout: 3000 });
    await new Promise((r) => setTimeout(r, 1200));
    expect(b.notices.some((s) => s.includes('섬 별점'))).toBe(false);
    await b.room.leave();
    expect((await t.store.loadEconomy(u.character.id)).gold).toBe(STAR_REWARDS[2]);
  });

  it('갓 만든 캐릭터는 별 보상을 미루고, 숙련도를 쌓으면 받음 (부캐 별 골드 막기)', async () => {
    const u = await t.makeUser('star3', { map: 'farm', ...tileCenter({ tileX: 9, tileY: 9 }) });
    const eco = await t.store.loadEconomy(u.character.id);
    eco.inventoryReady = true;
    eco.gold = 0;
    eco.decor = Array.from({ length: 6 }, (_, i) => ({ x: 20 + i, y: 10, kind: 'flower_pot' }));
    await t.store.saveEconomy(u.character.id, eco, [], true);
    const a = await join(u.token, u.account.id);
    await vi.waitFor(() => expect(a.state().islandStars).toBe(2), { timeout: 3000 });
    await vi.waitFor(() =>
      expect(a.notices.some((s) => s.includes('숙련도를 조금 더'))).toBe(true),
    );
    const sim = () =>
      [...(t.colyseus.getRoomById(a.room.roomId) as unknown as RoomCore).sims.values()][0]!;
    expect(sim().eco.gold).toBe(0);
    expect(sim().eco.islandStars ?? 0).toBe(0);
    // 숙련도가 쌓이면 다음 매김에 보상
    sim().eco.skills = { ...sim().eco.skills, farming: STAR_REWARD_MIN_XP };
    await vi.waitFor(() => expect(sim().eco.gold).toBe(STAR_REWARDS[2]), { timeout: 3000 });
    await a.room.leave();
  });

  it('마을 상점 목공방에서 섬 꾸미기를 삼', async () => {
    const u = await t.makeUser('star2', atKeeper('carpenter'));
    const eco = await t.store.loadEconomy(u.character.id);
    eco.inventoryReady = true;
    eco.gold = 2000;
    await t.store.saveEconomy(u.character.id, eco, [
      { reason: 'admin', delta: 2000, balance: 2000 },
    ]);
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('shops', {});
    room.onMessage('*', () => {});
    room.send(MESSAGE.hello, {});
    room.send(MESSAGE.inventory);
    await new Promise((r) => setTimeout(r, 300));
    room.send(MESSAGE.buy, { req: 'b1', itemId: 'well', quantity: 1 });
    await vi.waitFor(() => {
      const sim = [
        ...(t.colyseus.getRoomById(room.roomId) as unknown as RoomCore).sims.values(),
      ][0]!;
      expect(sim.eco.gold).toBe(500);
      expect(sim.eco.inventory.some((s) => s?.itemId === 'well')).toBe(true);
    });
    await room.leave();
  });

  it('이번 주 꾸미기는 이번 주 것만 1000G에, 다른 주 것은 안 팖', async () => {
    const u = await t.makeUser('wkdecor1', atKeeper('carpenter'));
    const eco = await t.store.loadEconomy(u.character.id);
    eco.inventoryReady = true;
    eco.gold = 2500;
    await t.store.saveEconomy(u.character.id, eco, [
      { reason: 'admin', delta: 2500, balance: 2500 },
    ]);
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('shops', {});
    room.onMessage('*', () => {});
    room.send(MESSAGE.hello, {});
    room.send(MESSAGE.inventory);
    await new Promise((r) => setTimeout(r, 300));
    const sim = () =>
      [...(t.colyseus.getRoomById(room.roomId) as unknown as RoomCore).sims.values()][0]!;
    const now = weeklyDecorId(
      (t.colyseus.getRoomById(room.roomId) as unknown as RoomCore).ctx.clock.now(),
    );
    const other = WEEKLY_DECOR.find((id) => id !== now)!;
    room.send(MESSAGE.buy, { req: 'w1', itemId: other, quantity: 1 });
    await new Promise((r) => setTimeout(r, 300));
    expect(sim().eco.gold).toBe(2500);
    room.send(MESSAGE.buy, { req: 'w2', itemId: now, quantity: 1 });
    await vi.waitFor(() => {
      expect(sim().eco.gold).toBe(2500 - WEEKLY_DECOR_PRICE);
      expect(sim().eco.inventory.some((s) => s?.itemId === now)).toBe(true);
    });
    await room.leave();
  });

  it('오늘의 가구: 오늘 것은 그 값에, 화면이 본 값이 다르면 안 팖, 도감에 있는 것은 +20%로 다시 삼', async () => {
    const u = await t.makeUser('daily1', atKeeper('carpenter'));
    const eco = await t.store.loadEconomy(u.character.id);
    eco.inventoryReady = true;
    eco.gold = 5000;
    await t.store.saveEconomy(u.character.id, eco, [
      { reason: 'admin', delta: 5000, balance: 5000 },
    ]);
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('shops', {});
    const notices: string[] = [];
    let markets = 0;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.market, () => markets++);
    room.send(MESSAGE.hello, {});
    room.send(MESSAGE.inventory);
    await new Promise((r) => setTimeout(r, 300));
    const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const sim = () => [...core.sims.values()][0]!;
    const now = core.ctx.clock.now();
    // 그날 06시 계절로 고름, 지금 계절 잡화점 가구는 잡화점 값이 먼저
    const season = dailyFurnitureSeason(now, core.ctx.clock.epochMs);
    const live = core.ctx.clock.time().season;
    const today = dailyFurnitureIds(dailyFurnitureDay(now), season).filter(
      (id) => furnitureSeason(id) !== live,
    );
    const first = today[0]!;
    const price = DAILY_FURNITURE_PRICE[first]!;
    // 화면이 본 값이 다르면 (06시에 바뀐 순간 등) 사지 않고, 열린 잡화점이 다시 그리게 시세를 보냄
    const before = markets;
    room.send(MESSAGE.buy, { req: 'd0', itemId: first, quantity: 1, price: price + 10 });
    await vi.waitFor(() => expect(notices.some((n) => n.includes('값이 바뀌었어요'))).toBe(true));
    expect(sim().eco.gold).toBe(5000);
    await vi.waitFor(() => expect(markets).toBeGreaterThan(before));
    room.send(MESSAGE.buy, { req: 'd1', itemId: first, quantity: 1, price });
    await vi.waitFor(() => expect(sim().eco.gold).toBe(5000 - price));
    // 산 오늘의 가구는 가구 도감에 남음
    await vi.waitFor(() => expect(sim().eco.collection?.furniture?.[first]).toBeDefined());
    // 세트 맞추기 도움: 그 가구의 세트를 (어제까지) 모으기 시작했으니 빠진 조각 하나를 오늘의 가구 값으로 (나에게만).
    // 도움 칸은 그날 06시의 도감으로 고르니 산 시각을 어제로
    sim().eco.collection!.furniture![first] = 1;
    const helper = setHelperPick(sim().eco.collection?.furniture, dailyFurnitureDay(now), season);
    let spent = price;
    if (helper && furnitureSeason(helper.id) !== live) {
      const hp = DAILY_FURNITURE_PRICE[helper.id]!;
      room.send(MESSAGE.buy, { req: 'd1h', itemId: helper.id, quantity: 1, price: hp });
      spent += hp;
      await vi.waitFor(() => expect(sim().eco.gold).toBe(5000 - spent));
      await vi.waitFor(() => expect(sim().eco.collection?.furniture?.[helper.id]).toBeDefined());
      // 산 뒤엔 그날의 도움 칸이 끝남 (다른 조각으로 바뀌지 않음)
      expect(
        setHelperPick(sim().eco.collection?.furniture, dailyFurnitureDay(now), season),
      ).toBeNull();
    }
    // 오늘 것이 아니고 도감에도 없고 세트 도움도 아니면 안 팖
    const helperNow = setHelperPick(
      sim().eco.collection?.furniture,
      dailyFurnitureDay(now),
      season,
    );
    const other = DAILY_FURNITURE_IDS.find(
      (id) =>
        !dailyFurnitureIds(dailyFurnitureDay(now), season).includes(id) &&
        furnitureSeason(id) !== season &&
        furnitureSeason(id) !== live &&
        id !== helperNow?.id &&
        !(id in (sim().eco.collection?.furniture ?? {})),
    )!;
    room.send(MESSAGE.buy, { req: 'd2', itemId: other, quantity: 1 });
    await vi.waitFor(() =>
      expect(notices.some((n) => n.includes('지금은 팔지 않는 물건'))).toBe(true),
    );
    expect(sim().eco.gold).toBe(5000 - spent);
    // 도감에 있으면 +20%
    sim().eco.collection = {
      ...(sim().eco.collection ?? { found: {}, rewarded: 0, filled: true }),
      furniture: { ...(sim().eco.collection?.furniture ?? {}), [other]: 1 },
    };
    room.send(MESSAGE.buy, { req: 'd3', itemId: other, quantity: 1, price: rebuyPrice(other) });
    await vi.waitFor(() => expect(sim().eco.gold).toBe(5000 - spent - rebuyPrice(other)));
    expect(sim().eco.inventory.some((s) => s?.itemId === other)).toBe(true);
    await room.leave();
  });

  it('어린 나무: 다 자라면 하루 한 번 흔들어 열매, 자라는 중이면 남은 날', async () => {
    const u = await t.makeUser('tree1', { map: 'farm', ...tileCenter({ tileX: 9, tileY: 9 }) });
    const eco = await t.store.loadEconomy(u.character.id);
    eco.inventoryReady = true;
    // 심은 날을 모르는 나무 = 다 자람, 아주 먼 날 심은 나무 = 자라는 중
    eco.decor = [
      { x: 9, y: 11, kind: 'young_tree', planted: -1 },
      { x: 10, y: 11, kind: 'young_tree', planted: 1_000_000 },
    ];
    await t.store.saveEconomy(u.character.id, eco, [], true);
    const a = await join(u.token, u.account.id);
    const shakes: TreeShakenMessage[] = [];
    a.room.onMessage(MESSAGE.treeShaken, (m: TreeShakenMessage) => shakes.push(m));
    await new Promise((r) => setTimeout(r, 300));
    a.room.send(MESSAGE.useTool, { slot: 9, x: 9, y: 11 });
    await vi.waitFor(() => expect(a.notices.some((s) => s.includes('떨어졌어요!'))).toBe(true));
    // 흔든 모습은 열매와 함께 (손맛 효과)
    await vi.waitFor(() => expect(shakes[0]).toMatchObject({ x: 9, y: 11 }));
    expect(shakes[0]!.quantity ?? 0).toBeGreaterThan(0);
    await new Promise((r) => setTimeout(r, 400));
    a.room.send(MESSAGE.useTool, { slot: 9, x: 9, y: 11 });
    await vi.waitFor(() =>
      expect(a.notices.some((s) => s.includes('오늘은 열매가 다 떨어졌어요'))).toBe(true),
    );
    // 오늘 이미 땄으면 잎만 흔들림
    await vi.waitFor(() => expect(shakes.length).toBe(2));
    expect(shakes[1]!.itemId).toBeUndefined();
    await new Promise((r) => setTimeout(r, 400));
    a.room.send(MESSAGE.useTool, { slot: 9, x: 10, y: 11 });
    await vi.waitFor(() => expect(a.notices.some((s) => s.includes('자라는 중'))).toBe(true));
    await a.room.leave();
  });

  it('열매나무를 밀어도 오늘 흔든 기록이 따라감 (밀어서 또 흔들기 막기)', async () => {
    const u = await t.makeUser('tree2', { map: 'farm', ...tileCenter({ tileX: 9, tileY: 9 }) });
    const eco = await t.store.loadEconomy(u.character.id);
    eco.inventoryReady = true;
    eco.decor = [{ x: 9, y: 11, kind: 'young_tree', planted: -1 }];
    await t.store.saveEconomy(u.character.id, eco, [], true);
    const a = await join(u.token, u.account.id);
    await new Promise((r) => setTimeout(r, 300));
    a.room.send(MESSAGE.useTool, { slot: 9, x: 9, y: 11 });
    await vi.waitFor(() =>
      expect(
        a.notices.some(
          (s) => s.includes('주웠어요') || s.includes('떨어졌어요!') || s.includes('탐스러워요'),
        ),
      ).toBe(true),
    );
    // 흔든 날이 상태에도 (떨어진 열매 그림)
    await vi.waitFor(() => {
      const st = [
        ...(a.room.state as { decor: Map<string, { shaken: number }> }).decor.values(),
      ][0];
      expect(st?.shaken).toBeGreaterThanOrEqual(0);
    });
    await new Promise((r) => setTimeout(r, 400));
    a.room.send(MESSAGE.decorPush, { x: 9, y: 11, dir: 'right' });
    await vi.waitFor(() => {
      const d = [
        ...(a.room.state as { decor: Map<string, { x: number; shaken: number }> }).decor.values(),
      ][0];
      expect(d?.x).toBe(10);
      expect(d?.shaken).toBeGreaterThanOrEqual(0);
    });
    await new Promise((r) => setTimeout(r, 400));
    a.room.send(MESSAGE.useTool, { slot: 9, x: 10, y: 11 });
    await vi.waitFor(() =>
      expect(a.notices.some((s) => s.includes('오늘은 열매가 다 떨어졌어요'))).toBe(true),
    );
    await a.room.leave();
  });
});
