// 외양간 (shared barn.ts, rooms/features/barn.ts): 짓기 조건, 데려오기·여물·거두기·보내기, 빗질과 따라 걷기, 손님, 저장
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  BARN,
  FODDER,
  MESSAGE,
  MILK,
  PET_GREET_MS,
  STOCK,
  STOCK_FOLLOW_MS,
  STOCK_FRIEND_FOLLOW_MS,
  STOCK_MAX_HEARTS,
  TILE_SIZE,
  WOOL,
  YOUNG_DAYS,
  addChick,
  addItem,
  addStock,
  barnReady,
  countItem,
  decorKey,
  emptyInventory,
  newBarn,
  newCoop,
  tileCenter,
  tileKey,
  type Barn,
  type BarnActMessage,
  type BarnMessage,
  type Coop,
  type DecorRecord,
  type Inventory,
  type NoticeMessage,
} from '@mmo/shared';
import { economyFromJson, economyToJson } from '../src/snapshot.ts';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { tickBarn, tickBarnWalk } from '../src/rooms/features/barn.ts';
import { tickPet } from '../src/rooms/features/pet.ts';
import { emptyEconomy, type Economy } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;

const PORT = 2724;
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));
const AT = { x: 22, y: 9 };
const PLACED: DecorRecord = { ...AT, kind: BARN };

describe('외양간', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;
  let seq = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000);
    clock.addDays(20);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterEach(() => void vi.restoreAllMocks());
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  type User = Awaited<ReturnType<Booted['makeUser']>>;
  async function user(eco: Partial<Economy>, items: [string, number][] = [], map = 'farm') {
    const at = { x: (AT.x + 0.5) * TILE_SIZE, y: (AT.y + 3.5) * TILE_SIZE };
    const u = await t.makeUser(`barn${++n}`, { map, ...at });
    let inventory: Inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      { ...emptyEconomy(), inventoryReady: true, inventory, ...eco },
      [],
      true,
    );
    return u;
  }
  async function connect(u: User, map = 'farm', owner = u.account.id) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, map === 'farm' ? { owner } : {});
    const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const s = {
      u,
      room,
      core,
      notices: [] as string[],
      barns: [] as (Barn | null)[],
      happy: [] as string[],
      eco: () => core.sims.get(room.sessionId)!.eco,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.barn, (m: BarnMessage) => s.barns.push(m.barn));
    room.onMessage(MESSAGE.petHappy, (m: { id: string }) => s.happy.push(m.id));
    if (map === 'shops')
      Object.assign(
        core.state.players.get(room.sessionId)!,
        tileCenter(core.info.points.npc_carpenter!),
      );
    room.send(MESSAGE.hello);
    room.send(MESSAGE.barn);
    await vi.waitFor(() => expect(s.barns.length).toBeGreaterThan(0));
    return s;
  }
  type Session = Awaited<ReturnType<typeof connect>>;
  const act = async (s: Session, m: Omit<BarnActMessage, 'req'>, req = `r${++seq}`) => {
    s.room.send(MESSAGE.barnAct, { req, ...m });
    await wait();
  };
  /** 이 물건(없으면 빈손)으로 외양간에 사용 */
  const use = async (s: Session, itemId: string | null) => {
    const slot = s.eco().inventory.findIndex((x) => (itemId ? x?.itemId === itemId : x === null));
    await wait(320);
    s.room.send(MESSAGE.useTool, { slot, x: AT.x + 1, y: AT.y + 2 });
    await wait(150);
  };
  const has = (s: Session, id: string) => countItem(s.eco().inventory, id);
  const said = (s: Session, text: string) => s.notices.some((x) => x.includes(text));
  const friendly = (hearts: number): Coop => {
    const c = addChick(newCoop(clock.today()), '콩이', 'white', 0);
    return { ...c, hens: c.hens.map((h) => ({ ...h, hearts })) };
  };
  /** 다 자란 소 둘 */
  const herd = (over: Partial<Barn> = {}): Barn => {
    const born = clock.today() - YOUNG_DAYS;
    const b = addStock(newBarn(clock.today()), 'cow', '별이', 'spotted', born);
    return { ...addStock(b, 'cow', '달이', 'brown', born), ...over };
  };
  const stock = (s: Session) =>
    [...s.core.state.spawns.entries()].filter(([, v]) => v.kind === 'livestock');
  /** 맑은 낮으로 */
  const noon = (s: Session) => {
    vi.spyOn(clock, 'time').mockReturnValue({ ...clock.time(), hour: 12 });
    s.core.state.weather = 'sunny';
    tickBarn(s.core);
  };
  const stand = (s: Session, x: number, y: number) =>
    Object.assign(s.core.state.players.get(s.room.sessionId)!, tileCenter({ tileX: x, tileY: y }));
  const brush = async (s: Session, id: string) => {
    await wait(320);
    s.room.send(MESSAGE.spawnHit, { id, slot: 5 });
    await wait(150);
  };

  it('짓기: 닭과 하트 5가 되어야, 골드·재료가 있어야, 한 번만', async () => {
    const items: [string, number][] = [
      ['wood', 160],
      ['stone', 120],
    ];
    const no = await connect(await user({ gold: 40_000 }, items, 'shops'), 'shops');
    await act(no, { act: 'build' });
    expect(said(no, '먼저 닭장')).toBe(true);
    no.eco().coop = friendly(4);
    await act(no, { act: 'build' });
    expect(said(no, '하트 5')).toBe(true);
    expect([no.eco().gold, no.eco().barn, has(no, BARN)]).toEqual([40_000, null, 0]);
    no.eco().coop = friendly(5);
    no.eco().gold = 29_999;
    await act(no, { act: 'build' });
    expect(said(no, '골드가 모자라요')).toBe(true);
    no.eco().gold = 40_000;
    await act(no, { act: 'build' }, 'same');
    await act(no, { act: 'build' }, 'same');
    await act(no, { act: 'build' });
    expect(said(no, '이미 있어요')).toBe(true);
    expect([no.eco().gold, has(no, 'wood'), has(no, 'stone'), has(no, BARN)]).toEqual([
      10_000, 10, 20, 1,
    ]);
    expect(no.barns.at(-1)).toMatchObject({ level: 1, animals: [] });
    await no.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(no.u.character.id)).barn).toMatchObject({ level: 1 }),
    );
  });

  it('건물만 잃었으면 값 없이, 닭 조건도 묻지 않고 다시 세워 줌', async () => {
    const s = await connect(await user({ gold: 10, barn: herd() }, [], 'shops'), 'shops');
    await act(s, { act: 'build' });
    expect([s.eco().gold, has(s, BARN), s.eco().barn!.animals.length]).toEqual([10, 1, 2]);
    await s.room.leave();
  });

  it('넓히기: 본 단계만, 값이 있어야, 동물·여물은 그대로, 손님만 남은 섬에서도 단계가 보임', async () => {
    const b = herd({ feed: 5 });
    b.animals[0]!.ready = 2;
    const items: [string, number][] = [
      ['wood', 210],
      ['silver_bar', 5],
    ];
    const u = await user({ gold: 80_000, barn: b, decor: [PLACED] }, items, 'shops');
    const friend = await user({});
    await t.store.addFriend(u.character.id, friend.character.id);
    const g = await connect(friend, 'farm', u.account.id);
    const key = decorKey(PLACED);
    await vi.waitFor(() => expect(g.core.state.decor.get(key)?.paint).toBe(1));
    const s = await connect(u, 'shops');
    await act(s, { act: 'upgrade', level: 3 });
    expect([s.eco().gold, s.eco().barn!.level]).toEqual([80_000, 1]);
    s.eco().gold = 69_999;
    await act(s, { act: 'upgrade', level: 2 });
    expect([said(s, '골드가 모자라요'), s.eco().barn!.level]).toEqual([true, 1]);
    s.eco().gold = 80_000;
    await act(s, { act: 'upgrade', level: 2 }, 'wide');
    await act(s, { act: 'upgrade', level: 2 }, 'wide');
    await act(s, { act: 'upgrade', level: 2 });
    expect([s.eco().gold, has(s, 'wood'), has(s, 'silver_bar')]).toEqual([10_000, 10, 0]);
    expect(s.eco().barn).toMatchObject({ level: 2, feed: 5 });
    expect([barnReady(s.eco().barn!), s.eco().barn!.animals.length]).toEqual([2, 2]);
    expect(said(s, '넓은 외양간이 됐어요! 소와 양을 4마리까지')).toBe(true);
    await act(s, { act: 'upgrade', level: 3 });
    expect(said(s, '더 넓힐 곳이 없어요')).toBe(true);
    await vi.waitFor(() => {
      tickBarn(g.core);
      expect(g.core.state.decor.get(key)?.paint).toBe(2);
    });
    await g.room.leave();
    await s.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(u.character.id)).barn).toMatchObject({ level: 2 }),
    );
  });

  it('짓지 않았거나 가게 밖이면 넓힐 수 없음', async () => {
    const no = await connect(await user({ gold: 90_000 }, [], 'shops'), 'shops');
    await act(no, { act: 'upgrade', level: 2 });
    expect([said(no, '먼저 외양간을'), no.eco().gold]).toEqual([true, 90_000]);
    await no.room.leave();
    const s = await connect(await user({ gold: 90_000, barn: herd(), decor: [PLACED] }));
    await act(s, { act: 'upgrade', level: 2 });
    expect([s.eco().gold, s.eco().barn!.level]).toEqual([90_000, 1]);
    await s.room.leave();
  });

  it('하트 10 선물: 가방이 꽉 찼으면 미루고, 비우면 워낭과 칭호, 둘째 소는 하트만, 더 오래 따라옴', async () => {
    const b = herd();
    for (const a of b.animals) Object.assign(a, { hearts: 9, brushDay: clock.today() - 6 });
    const s = await connect(await user({ barn: b, decor: [PLACED] }));
    noon(s);
    const [one, a] = stock(s)[0]!;
    const [two, c] = stock(s)[1]!;
    const keep = s.eco().inventory;
    s.eco().inventory = keep.map(() => ({ itemId: 'hoe', quantity: 1 }));
    stand(s, a.x, a.y);
    await brush(s, one);
    expect(said(s, '가방을 한 칸 비우고')).toBe(true);
    expect([s.eco().barn!.animals[0]!.hearts, s.eco().barn!.gifts]).toEqual([9, undefined]);
    s.eco().inventory = keep;
    await brush(s, one);
    const gift = STOCK.cow.gift;
    expect([a.maxHp, has(s, gift), s.eco().barn!.gifts]).toEqual([STOCK_MAX_HEARTS, 1, ['cow']]);
    expect([said(s, '꽃 화관'), said(s, '워낭 걸이를'), said(s, '새 칭호: "목장지기"')]).toEqual([
      true,
      true,
      true,
    ]);
    // 하트 10이면 두 배 오래 따라 걸음
    const far = { x: AT.x - 6, y: AT.y + 5 };
    stand(s, far.x, far.y);
    const late = Date.now() + STOCK_FOLLOW_MS + 2000;
    for (let i = 0; i < 60; i++) tickBarnWalk(s.core, late);
    expect(Math.abs(a.x - far.x) + Math.abs(a.y - far.y)).toBe(2);
    for (let i = 0; i < 60; i++) tickBarnWalk(s.core, Date.now() + STOCK_FRIEND_FOLLOW_MS + 1);
    expect(Math.abs(a.x - far.x) + Math.abs(a.y - far.y)).toBeGreaterThan(2);
    stand(s, c.x, c.y);
    await brush(s, two);
    expect([c.maxHp, has(s, gift)]).toEqual([STOCK_MAX_HEARTS, 1]);
    await s.room.leave();
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(s.u.character.id);
      expect([countItem(e.inventory, gift), e.barn!.gifts]).toEqual([1, ['cow']]);
    });
  });

  it('섬에 놓고 데려옴: 두 마리까지, 이름·골드 확인, 비가 오면 안으로, 보내기', async () => {
    const s = await connect(await user({ gold: 9000, barn: newBarn(clock.today()) }, [[BARN, 1]]));
    const bring = (name: string, coat = 'spotted', kind = 'cow') =>
      act(s, { act: 'bring', kind, name, coat });
    await bring('별이');
    expect(said(s, '외양간 가까이로')).toBe(true);
    const slot = s.eco().inventory.findIndex((x) => x?.itemId === BARN);
    s.room.send(MESSAGE.useTool, { slot, x: AT.x, y: AT.y });
    await wait();
    expect([...s.core.decor.values()].map((d) => d.kind)).toEqual([BARN]);
    await bring('');
    await bring('별이', 'gold');
    await bring('별이', 'spotted', 'sheep');
    await bring('별이', 'white', 'goat');
    expect([s.eco().gold, s.eco().barn!.animals.length]).toEqual([9000, 0]);
    await bring('별이');
    await bring('별이', 'brown');
    expect(said(s, '이미 그 이름')).toBe(true);
    await bring('달이', 'brown');
    await bring('해');
    expect(said(s, '2마리까지')).toBe(true);
    expect(s.eco().gold).toBe(9000 - 2 * STOCK.cow.price);
    noon(s);
    expect(stock(s).map(([, v]) => v.item)).toEqual(['cow:spotted:0:별이', 'cow:brown:0:달이']);
    const seats = stock(s).map(([, v]) => tileKey(v.x, v.y));
    expect(new Set(seats).size).toBe(2);
    for (const [, v] of stock(s))
      expect(s.core.grid.blocked[v.y * s.core.grid.width + v.x]).toBe(0);
    s.core.state.weather = 'rain';
    tickBarn(s.core);
    expect(stock(s)).toEqual([]);
    await act(s, { act: 'send', animal: 1 });
    await act(s, { act: 'send', animal: 1 });
    expect(s.eco().barn!.animals.map((a) => a.name)).toEqual(['달이']);
    expect(s.eco().gold).toBe(1000);
    await s.room.leave();
  });

  it('여물과 거두기: 들고 사용하면 채우고, 가득 차면 거둠. 가방이 차면 그대로, 우유가 있으면 못 보내고 못 옮김', async () => {
    const b = herd();
    b.animals[0]!.ready = 3;
    const s = await connect(
      await user({ barn: b, decor: [PLACED] }, [
        [FODDER, 5],
        ['sickle', 1],
      ]),
    );
    await use(s, FODDER);
    expect([has(s, FODDER), s.eco().barn!.feed]).toEqual([3, 6]);
    await act(s, { act: 'send', animal: 1 });
    expect([said(s, '먼저 거둔 뒤에'), s.eco().barn!.animals.length]).toEqual([true, 2]);
    await use(s, 'sickle');
    expect([s.core.decor.size, has(s, BARN)]).toEqual([1, 0]);
    const keep = s.eco().inventory;
    s.eco().inventory = keep.map(() => ({ itemId: 'hoe', quantity: 1 }));
    await act(s, { act: 'collect' });
    expect([said(s, '자리가 모자라요'), barnReady(s.eco().barn!)]).toEqual([true, 3]);
    s.eco().inventory = keep;
    const xp = s.eco().skills.foraging;
    await use(s, null);
    expect([has(s, MILK), barnReady(s.eco().barn!)]).toEqual([3, 0]);
    expect(s.eco().skills.foraging).toBe(xp + 12);
    expect(s.eco().collection!.found[MILK]).toBeTruthy();
    await use(s, null);
    expect(said(s, '일 뒤면 우유가')).toBe(true);
    // 작물도 됨, 반짝 작물·아무 물건은 안 됨
    s.eco().inventory = addItem(s.eco().inventory, 'carrot', 1).inventory;
    s.eco().barn = { ...s.eco().barn!, feed: 0 };
    await act(s, { act: 'feed', itemId: 'sickle' });
    await act(s, { act: 'feed', itemId: 'carrot' });
    expect([has(s, 'carrot'), has(s, 'sickle'), s.eco().barn!.feed]).toEqual([0, 1, 4]);
    // 거둬서 옮겨도 소와 여물은 그대로
    await use(s, 'sickle');
    expect([s.core.decor.size, has(s, BARN), s.eco().barn!.animals.length]).toEqual([0, 1, 2]);
    await s.room.leave();
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(s.u.character.id);
      expect([countItem(e.inventory, MILK), e.barn!.feed, barnReady(e.barn!)]).toEqual([3, 4, 0]);
    });
  });

  it('양과 소를 함께: 새끼 양 값, 거두기·여물·옮기기 글이 가진 동물에 맞음', async () => {
    const s = await connect(
      await user({ gold: 5000, barn: newBarn(clock.today()), decor: [PLACED] }, [
        [FODDER, 4],
        ['sickle', 1],
      ]),
    );
    await use(s, null);
    expect(s.notices.at(-1)).toContain('송아지나 새끼 양');
    await act(s, { act: 'bring', kind: 'sheep', name: '솜이', coat: 'black' });
    expect(s.notices.at(-1)).toContain('새끼 양 솜이가 왔어요');
    expect(s.eco().gold).toBe(5000 - STOCK.sheep.price);
    await use(s, null);
    expect(s.notices.at(-1)).toContain('새끼 양이 매애 하고 울어요');
    noon(s);
    expect(stock(s).map(([, v]) => v.item)).toEqual(['sheep:black:0:솜이']);

    const born = clock.today() - YOUNG_DAYS;
    let b = addStock(newBarn(clock.today()), 'cow', '별이', 'spotted', born);
    b = addStock(b, 'sheep', '솜이', 'white', born);
    b.animals[0]!.ready = 1;
    b.animals[1]!.ready = 2;
    s.eco().barn = b;
    await use(s, 'sickle');
    expect(s.notices.at(-1)).toContain('모아 둔 우유·양털이 있어요');
    await act(s, { act: 'feed', itemId: FODDER });
    expect(s.notices.at(-1)).toContain('우유·양털 6개 몫');
    await use(s, null);
    expect(s.notices.at(-1)).toBe('우유 1개와 양털 2개를 거뒀어요!');
    expect([has(s, MILK), has(s, WOOL)]).toEqual([1, 2]);
    expect(s.eco().collection!.found[WOOL]).toBeTruthy();
    s.eco().barn!.animals[1]!.prog = 5;
    await use(s, null);
    expect(s.notices.at(-1)).toContain('양이 여물을 되새기고 있어요. 3일 뒤면 양털이 나와요');
    await s.room.leave();
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(s.u.character.id);
      expect(countItem(e.inventory, WOOL)).toBe(2);
    });
  });

  it('빗질하면 하트가 오르고 뒤를 따라 걷다가 외양간으로 돌아감. 한 마리만', async () => {
    const s = await connect(await user({ barn: herd(), decor: [PLACED] }));
    noon(s);
    const [one, a] = stock(s)[0]!;
    const [two, b] = stock(s)[1]!;
    stand(s, a.x, a.y);
    await brush(s, one);
    expect([s.eco().barn!.animals[0]!.hearts, a.maxHp, s.happy]).toEqual([1, 1, [one]]);
    expect(said(s, '뒤를 따라와요. ♥ 1/10')).toBe(true);
    await brush(s, one);
    expect(s.eco().barn!.animals[0]!.hearts).toBe(1);
    // 멀리 걸어가면 두 칸 뒤까지 따라옴 (밭·막힌 칸은 밟지 않음)
    const far = { x: AT.x - 6, y: AT.y + 5 };
    stand(s, far.x, far.y);
    const now = Date.now();
    const gap = (v: { x: number; y: number }, w: { x: number; y: number }) =>
      Math.abs(v.x - w.x) + Math.abs(v.y - w.y);
    for (let i = 0; i < 60; i++) {
      tickBarnWalk(s.core, now);
      expect(s.core.grid.blocked[a.y * s.core.grid.width + a.x]).toBe(0);
    }
    expect(gap(a, far)).toBe(2);
    tickBarn(s.core);
    expect(gap(a, far)).toBe(2);
    // 다른 소를 빗질하면 그쪽이 따라오고 앞의 소는 돌아감
    stand(s, b.x, b.y);
    await brush(s, two);
    stand(s, far.x, far.y);
    const door = { x: AT.x + 1, y: AT.y + 3 };
    for (let i = 0; i < 60; i++) tickBarnWalk(s.core, now);
    expect([gap(a, door) <= 2, gap(b, far)]).toEqual([true, 2]);
    // 때가 지나면 돌아감
    for (let i = 0; i < 60; i++) tickBarnWalk(s.core, Date.now() + STOCK_FOLLOW_MS + 1);
    expect(gap(b, door)).toBeLessThanOrEqual(2);
    await s.room.leave();
  });

  it('반려동물이 따라다니는 동안에는 제자리에서', async () => {
    const pet = {
      kind: 'cat' as const,
      coat: 'calico',
      name: '나비',
      hearts: 4,
      petDay: 7,
      fedDay: 6,
      giftDay: 9999,
    };
    const s = await connect(await user({ barn: herd(), decor: [PLACED], pet }));
    noon(s);
    tickPet(s.core);
    const [id, a] = stock(s)[0]!;
    const at = { x: a.x, y: a.y };
    stand(s, a.x, a.y);
    await brush(s, id);
    expect(said(s, '고개를 끄덕여요. ♥ 1/10')).toBe(true);
    stand(s, AT.x - 6, AT.y + 5);
    for (let i = 0; i < 20; i++) tickBarnWalk(s.core);
    expect({ x: a.x, y: a.y }).toEqual(at);
    expect(PET_GREET_MS).toBeGreaterThan(1000);
    await s.room.leave();
  });

  it('손님: 보이고 인사만, 돌보기·거두기는 못 함', async () => {
    const barn = herd();
    barn.animals[0]!.ready = 2;
    const owner = await user({ barn, decor: [PLACED] });
    const friend = await user({}, [[FODDER, 3]]);
    await t.store.addFriend(owner.character.id, friend.character.id);
    const s = await connect(owner);
    const g = await connect(friend, 'farm', owner.account.id);
    noon(g);
    const [id, a] = stock(g)[0]!;
    stand(g, a.x, a.y);
    await brush(g, id);
    expect([said(g, '인사해요'), g.happy]).toEqual([true, [id]]);
    stand(g, AT.x + 1, AT.y + 3);
    await act(g, { act: 'feed', itemId: FODDER });
    await act(g, { act: 'collect' });
    await use(g, FODDER);
    expect(said(g, '섬 주인만')).toBe(true);
    expect([has(g, FODDER), has(g, MILK), g.eco().barn]).toEqual([3, 0, null]);
    expect(s.eco().barn!.animals[0]).toMatchObject({ hearts: 0, ready: 2 });
    await g.room.leave();
    // 주인이 나가면 소는 그대로 보임
    await s.room.leave();
  });

  it('읽을 수 없는 외양간은 건드리지도 저장하지도 않음, 되돌리기 값', async () => {
    const s = await connect(await user({ barn: herd(), decor: [PLACED], gold: 9000 }));
    s.eco().barn = undefined;
    await act(s, { act: 'collect' });
    expect(said(s, '지금은 외양간을 볼 수 없어요')).toBe(true);
    expect([s.eco().barn, s.eco().gold]).toEqual([undefined, 9000]);
    await s.room.leave();
    await wait();
    expect((await t.store.loadEconomy(s.u.character.id)).barn!.animals.length).toBe(2);

    const eco = { ...emptyEconomy(), barn: herd() };
    const json = JSON.parse(JSON.stringify(economyToJson(eco)));
    expect(economyFromJson(json)!.barn).toEqual(eco.barn);
    delete json.barn;
    expect(economyFromJson(json)!.barn).toBeNull();
    // 선물 기록이 깨진 스냅샷도 읽지 않음 (또 주지 않게)
    json.barn = { ...eco.barn, v: 2 };
    expect(economyFromJson(json)!.barn).toBeUndefined();
    json.barn = { ...eco.barn, v: 2, gifts: ['cow'] };
    expect(economyFromJson(json)!.barn!.gifts).toEqual(['cow']);
    const odd = JSON.parse(JSON.stringify(economyToJson({ ...eco, barn: undefined })));
    expect(economyFromJson(odd)!.barn).toBeUndefined();
  });
});
