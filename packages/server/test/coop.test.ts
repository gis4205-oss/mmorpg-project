// 닭장 (shared coop.ts, rooms/features/coop.ts): 목공방에서 짓기, 섬에 놓기, 병아리·모이·알·쓰다듬기·보내기, 손님, 저장
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  BIG_EGG,
  CHICK_DAYS,
  CHICK_PRICE,
  COOP,
  EGG,
  HEN_FEED,
  HEN_GIFT_ITEM,
  HEN_MAX_HEARTS,
  HEN_TITLE,
  MESSAGE,
  TILE_SIZE,
  addChick,
  addItem,
  countItem,
  eggCount,
  emptyCollection,
  emptyInventory,
  newCoop,
  tileCenter,
  type Coop,
  type CoopActMessage,
  type CoopMessage,
  type DecorRecord,
  type Inventory,
  type NoticeMessage,
} from '@mmo/shared';
import { economyFromJson, economyToJson } from '../src/snapshot.ts';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { tickHens } from '../src/rooms/features/coop.ts';
import { emptyEconomy, type Economy } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;

const PORT = 2719;
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));
/** 섬 가운데 빈 땅 (islandWorks.test와 같은 자리) */
const AT = { x: 22, y: 10 };
const PLACED: DecorRecord = { ...AT, kind: COOP };

describe('닭장', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;
  let seq = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000);
    clock.addDays(9);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  type User = Awaited<ReturnType<Booted['makeUser']>>;
  async function user(eco: Partial<Economy>, items: [string, number][] = [], map = 'farm') {
    const at = { x: (AT.x + 0.5) * TILE_SIZE, y: (AT.y + 2.5) * TILE_SIZE };
    const u = await t.makeUser(`coop${++n}`, { map, ...at });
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
      coops: [] as (Coop | null)[],
      happy: [] as string[],
      eco: () => core.sims.get(room.sessionId)!.eco,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.coop, (m: CoopMessage) => s.coops.push(m.coop));
    room.onMessage(MESSAGE.petHappy, (m: { id: string }) => s.happy.push(m.id));
    if (map === 'shops')
      Object.assign(
        core.state.players.get(room.sessionId)!,
        tileCenter(core.info.points.npc_carpenter!),
      );
    room.send(MESSAGE.hello);
    room.send(MESSAGE.coop);
    await vi.waitFor(() => expect(s.coops.length).toBeGreaterThan(0));
    return s;
  }
  type Session = Awaited<ReturnType<typeof connect>>;
  const act = async (s: Session, m: Omit<CoopActMessage, 'req'>, req = `r${++seq}`) => {
    s.room.send(MESSAGE.coopAct, { req, ...m });
    await wait();
  };
  /** 이 물건(없으면 빈손)으로 닭장에 사용 */
  const use = async (s: Session, itemId: string | null) => {
    const slot = s.eco().inventory.findIndex((x) => (itemId ? x?.itemId === itemId : x === null));
    await wait(320);
    s.room.send(MESSAGE.useTool, { slot, x: AT.x + 1, y: AT.y + 1 });
    await wait(150);
  };
  const has = (s: Session, id: string) => countItem(s.eco().inventory, id);
  const said = (s: Session, text: string) => s.notices.some((x) => x.includes(text));
  /** 다 자란 닭 둘 */
  const flock = (over: Partial<Coop> = {}): Coop => {
    const born = clock.today() - CHICK_DAYS;
    const c = addChick(newCoop(clock.today()), '콩이', 'white', born);
    return { ...addChick(c, '팥이', 'brown', born), ...over };
  };
  const hens = (s: Session) =>
    [...s.core.state.spawns.entries()].filter(([, v]) => v.kind === 'hen');

  it('목공방에서 짓기: 골드·재료·자리가 있어야, 한 번만, 골드 기록', async () => {
    const poor = await connect(await user({ gold: 4999 }, [['wood', 60]], 'shops'), 'shops');
    await act(poor, { act: 'build' });
    expect(said(poor, '골드가 모자라요')).toBe(true);
    poor.eco().gold = 6000;
    await act(poor, { act: 'build' });
    expect(said(poor, '돌 40개')).toBe(true);
    expect([poor.eco().gold, poor.eco().coop]).toEqual([6000, null]);
    await poor.room.leave();

    const u = await user(
      { gold: 11_000 },
      [
        ['wood', 130],
        ['stone', 90],
      ],
      'shops',
    );
    const s = await connect(u, 'shops');
    await act(s, { act: 'build' }, 'same');
    await act(s, { act: 'build' }, 'same');
    await act(s, { act: 'build' });
    expect(said(s, '이미 있어요')).toBe(true);
    expect([s.eco().gold, has(s, 'wood'), has(s, 'stone'), has(s, COOP)]).toEqual([
      6000, 70, 50, 1,
    ]);
    expect(s.coops.at(-1)).toMatchObject({ level: 1, hens: [] });
    await s.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(u.character.id)).coop).toMatchObject({ level: 1 }),
    );
  });

  it('건물만 잃었으면 (되돌리기 등) 값 없이 다시 세워 줌', async () => {
    const s = await connect(await user({ gold: 10, coop: flock() }, [], 'shops'), 'shops');
    await act(s, { act: 'build' });
    expect([s.eco().gold, has(s, COOP), s.eco().coop!.hens.length]).toEqual([10, 1, 2]);
    await s.room.leave();
  });

  it('넓히기: 본 단계만, 값이 있어야, 닭·모이는 그대로, 섬에서 단계가 보임', async () => {
    const owner = await user(
      { gold: 40_000, coop: flock({ feed: 3 }), decor: [PLACED] },
      [
        ['wood', 260],
        ['iron_bar', 2],
      ],
      'shops',
    );
    const s = await connect(owner, 'shops');
    // 주인이 없는 섬에 남아 있는 손님
    const friend = await user({});
    await t.store.addFriend(owner.character.id, friend.character.id);
    const guest = await connect(friend, 'farm', owner.account.id);
    tickHens(guest.core);
    const seen = () => {
      tickHens(guest.core);
      return guest.core.state.decor.get(`${AT.x},${AT.y}`)?.paint;
    };
    expect(seen()).toBe(1);
    // 본 단계가 아니면 (늦게 온 요청) 아무 일도 없음
    await act(s, { act: 'upgrade', level: 3 });
    await act(s, { act: 'upgrade' });
    expect([s.eco().gold, s.eco().coop!.level]).toEqual([40_000, 1]);
    await act(s, { act: 'upgrade', level: 2 });
    await act(s, { act: 'upgrade', level: 2 });
    expect([s.eco().gold, s.eco().coop!.level, has(s, 'wood'), has(s, 'iron_bar')]).toEqual([
      28_000, 2, 160, 0,
    ]);
    expect(s.eco().coop!.hens.map((h) => h.name)).toEqual(['콩이', '팥이']);
    expect(said(s, '4마리까지')).toBe(true);
    expect(seen()).toBe(2);
    await guest.room.leave();
    // 은 주괴가 없으면 그대로
    await act(s, { act: 'upgrade', level: 3 });
    expect([s.eco().gold, s.eco().coop!.level]).toEqual([28_000, 2]);
    s.eco().inventory = addItem(s.eco().inventory, 'silver_bar', 3).inventory;
    await act(s, { act: 'upgrade', level: 3 });
    expect([s.eco().gold, s.eco().coop!.level]).toEqual([3000, 3]);
    await act(s, { act: 'upgrade', level: 4 });
    expect(said(s, '더 넓힐 곳이 없어요')).toBe(true);
    await s.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(owner.character.id)).coop).toMatchObject({ level: 3 }),
    );
    const f = await connect(await user({ coop: flock({ level: 3 }), decor: [PLACED] }));
    tickHens(f.core);
    expect(f.core.state.decor.get(`${AT.x},${AT.y}`)!.paint).toBe(3);
    await f.room.leave();
  });

  it('짓지 않았거나 가게 밖이면 넓힐 수 없음', async () => {
    const s = await connect(await user({ gold: 40_000 }, [['wood', 200]], 'shops'), 'shops');
    await act(s, { act: 'upgrade', level: 2 });
    expect(said(s, '먼저 닭장을')).toBe(true);
    expect([s.eco().gold, s.eco().coop]).toEqual([40_000, null]);
    await s.room.leave();
    const f = await connect(await user({ gold: 40_000, coop: flock(), decor: [PLACED] }));
    await act(f, { act: 'upgrade', level: 2 });
    expect([f.eco().gold, f.eco().coop!.level]).toEqual([40_000, 1]);
    await f.room.leave();
  });

  it('하트 10 선물: 가방이 꽉 찼으면 미루고, 비우면 깃털 꽂이와 칭호', async () => {
    const inventory = emptyInventory().map(() => ({ itemId: 'hoe', quantity: 1 })) as Inventory;
    const coop = flock();
    coop.hens = coop.hens.slice(0, 1).map((h) => ({ ...h, hearts: HEN_MAX_HEARTS - 1 }));
    const owner = await user({ inventory, coop, decor: [PLACED] });
    const s = await connect(owner);
    vi.spyOn(clock, 'time').mockReturnValue({ ...clock.time(), hour: 12 });
    s.core.state.weather = 'sunny';
    tickHens(s.core);
    const pat = async () => {
      const [id, v] = hens(s)[0]!;
      const c = tileCenter({ tileX: v.x, tileY: v.y });
      Object.assign(s.core.state.players.get(s.room.sessionId)!, c);
      await wait(320);
      s.room.send(MESSAGE.spawnHit, { id, slot: 5 });
      await wait(150);
    };
    await pat();
    expect(said(s, '한 칸 비우고')).toBe(true);
    expect([s.eco().coop!.hens[0]!.hearts, s.eco().coop!.friend]).toEqual([9, undefined]);
    s.eco().inventory[0] = null;
    await pat();
    await pat();
    expect([s.eco().coop!.hens[0]!.hearts, s.eco().coop!.friend]).toEqual([10, true]);
    expect(has(s, HEN_GIFT_ITEM)).toBe(1);
    expect(s.core.state.players.get(s.room.sessionId)!.title).toBe(HEN_TITLE);
    vi.restoreAllMocks();
    await s.room.leave();
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(owner.character.id);
      expect([e.coop!.friend, countItem(e.inventory, HEN_GIFT_ITEM)]).toEqual([true, 1]);
    });
  });

  it('섬에 놓고 병아리를 데려옴: 두 마리까지, 이름·골드 확인, 마당에 보임', async () => {
    const s = await connect(await user({ gold: 2000, coop: newCoop(clock.today()) }, [[COOP, 1]]));
    await act(s, { act: 'chick', name: '콩이', coat: 'white' });
    expect(said(s, '닭장 가까이로')).toBe(true);
    const slot = s.eco().inventory.findIndex((x) => x?.itemId === COOP);
    s.room.send(MESSAGE.useTool, { slot, x: AT.x, y: AT.y });
    await wait();
    expect([...s.core.decor.values()].map((d) => d.kind)).toEqual([COOP]);
    await act(s, { act: 'chick', name: '', coat: 'white' });
    await act(s, { act: 'chick', name: '콩이', coat: 'gold' });
    expect([s.eco().gold, s.eco().coop!.hens.length]).toEqual([2000, 0]);
    await act(s, { act: 'chick', name: '콩이', coat: 'white' });
    await act(s, { act: 'chick', name: '콩이', coat: 'brown' });
    expect(said(s, '이미 그 이름')).toBe(true);
    await act(s, { act: 'chick', name: '팥이', coat: 'brown' });
    await act(s, { act: 'chick', name: '녹두', coat: 'brown' });
    expect(said(s, '2마리까지')).toBe(true);
    expect(s.eco().gold).toBe(2000 - 2 * CHICK_PRICE);
    expect(s.eco().coop!.hens.map((h) => [h.id, h.name])).toEqual([
      [1, '콩이'],
      [2, '팥이'],
    ]);
    s.core.state.weather = 'sunny';
    vi.spyOn(clock, 'time').mockReturnValue({ ...clock.time(), hour: 12 });
    tickHens(s.core);
    expect(hens(s).map(([, v]) => v.item)).toEqual(['white:0:콩이', 'brown:0:팥이']);
    for (const [, v] of hens(s)) expect(s.core.grid.blocked[v.y * s.core.grid.width + v.x]).toBe(0);
    // 비가 오면 안으로
    s.core.state.weather = 'rain';
    tickHens(s.core);
    expect(hens(s)).toEqual([]);
    vi.restoreAllMocks();
    // 보내기
    await act(s, { act: 'send', hen: 1 });
    await act(s, { act: 'send', hen: 1 });
    expect(s.eco().coop!.hens.map((h) => h.name)).toEqual(['팥이']);
    expect(s.eco().gold).toBe(2000 - 2 * CHICK_PRICE);
    await s.room.leave();
  });

  it('모이를 들고 사용하면 들어가는 만큼만, 빈손이면 알을 거둠, 알이 있으면 못 옮김', async () => {
    const u = await user({ coop: flock(), decor: [PLACED] }, [
      [HEN_FEED, 5],
      ['carrot', 3],
      ['sickle', 1],
    ]);
    const s = await connect(u);
    await use(s, null);
    expect(said(s, '모이통이 비었어요')).toBe(true);
    await use(s, HEN_FEED);
    expect([has(s, HEN_FEED), s.eco().coop!.feed]).toEqual([3, 6]);
    // 6몫 남음 → 한 개 더 들어감 (작물도)
    await use(s, 'carrot');
    expect([has(s, 'carrot'), s.eco().coop!.crop]).toEqual([2, 4]);
    await act(s, { act: 'feed', itemId: HEN_FEED });
    expect(said(s, '모이통이 가득해요')).toBe(true);
    await act(s, { act: 'feed', itemId: 'sickle' });
    expect([has(s, HEN_FEED), has(s, 'sickle')]).toEqual([3, 1]);

    clock.addDays(3);
    await use(s, 'sickle');
    expect(said(s, '알을 먼저 거둔')).toBe(true);
    const xp = s.eco().skills.foraging;
    await use(s, null);
    expect(has(s, EGG) + has(s, BIG_EGG)).toBe(2);
    expect(s.eco().skills.foraging).toBe(xp + 4);
    expect(eggCount(s.eco().coop!)).toBe(0);
    expect(eggCount(s.coops.at(-1)!)).toBe(0);
    // 빈 둥지면 낫으로 거둬 옮길 수 있고, 닭과 모이는 그대로
    const before = s.eco().coop!;
    await use(s, 'sickle');
    expect([has(s, COOP), s.core.decor.size]).toEqual([1, 0]);
    expect(s.eco().coop).toEqual(before);
    tickHens(s.core);
    expect(hens(s)).toEqual([]);
    await s.room.leave();
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(u.character.id);
      expect(e.coop).toEqual(before);
      expect(countItem(e.inventory, EGG) + countItem(e.inventory, BIG_EGG)).toBe(2);
    });
  });

  it('가방이 꽉 차면 알은 둥지에 그대로', async () => {
    const inventory = emptyInventory().map(() => ({ itemId: 'hoe', quantity: 1 })) as Inventory;
    const s = await connect(
      await user({ inventory, coop: flock({ eggs: 2, bigs: 1 }), decor: [PLACED] }),
    );
    await act(s, { act: 'collect' });
    expect(said(s, '자리가 모자라요')).toBe(true);
    expect(s.eco().coop).toMatchObject({ eggs: 2, bigs: 1 });
    // 한 칸만 비면 두 가지가 다 들어가지 않으므로 그대로
    s.eco().inventory[0] = null;
    await act(s, { act: 'collect' });
    expect([has(s, EGG), s.eco().coop!.eggs]).toEqual([0, 2]);
    s.eco().inventory[1] = null;
    await act(s, { act: 'collect' });
    expect([has(s, EGG), has(s, BIG_EGG), eggCount(s.eco().coop!)]).toEqual([2, 1, 0]);
    await s.room.leave();
  });

  it('쓰다듬기: 사흘에 한 번 하트, 손님은 인사만, 손님은 돌볼 수 없음', async () => {
    const owner = await user({ coop: flock({ eggs: 2 }), decor: [PLACED] });
    const s = await connect(owner);
    const friend = await user({}, [[HEN_FEED, 3]]);
    await t.store.addFriend(owner.character.id, friend.character.id);
    const g = await connect(friend, 'farm', owner.account.id);
    vi.spyOn(clock, 'time').mockReturnValue({ ...clock.time(), hour: 12 });
    s.core.state.weather = 'sunny';
    tickHens(s.core);
    const pat = async (who: Session) => {
      const [id, v] = hens(s)[0]!;
      const p = s.core.state.players.get(who.room.sessionId)!;
      const c = tileCenter({ tileX: v.x, tileY: v.y });
      p.x = c.x;
      p.y = c.y;
      await wait(320);
      who.room.send(MESSAGE.spawnHit, { id, slot: 5 });
      await wait(150);
      return id;
    };
    const id = await pat(s);
    await pat(s);
    expect(s.eco().coop!.hens.map((h) => h.hearts)).toEqual([1, 0]);
    expect(s.happy).toEqual([id, id]);
    expect(hens(s)[0]![1].maxHp).toBe(1);
    await pat(g);
    expect(g.happy.length).toBe(3);
    expect(s.eco().coop!.hens[0]!.hearts).toBe(1);
    expect(g.eco().coop).toBeNull();
    // 손님의 모이·알
    await act(g, { act: 'collect' });
    await act(g, { act: 'feed', itemId: HEN_FEED });
    await use(g, HEN_FEED);
    expect(said(g, '섬 주인만')).toBe(true);
    expect([has(g, HEN_FEED), has(g, EGG), s.eco().coop!.eggs]).toEqual([3, 0, 2]);
    vi.restoreAllMocks();
    await g.room.leave();
    await s.room.leave();
  });

  it('읽을 수 없는 닭장(새 버전)이면 건드리지 않음', async () => {
    const s = await connect(await user({ decor: [PLACED], gold: 9000 }, [[HEN_FEED, 2]]));
    s.eco().coop = undefined;
    await use(s, HEN_FEED);
    await act(s, { act: 'chick', name: '콩이', coat: 'white' });
    s.eco().inventory[5] = { itemId: 'sickle', quantity: 1 };
    await use(s, 'sickle');
    expect(s.notices.filter((x) => x.includes('지금은 닭장을 볼 수 없어요')).length).toBe(3);
    expect([has(s, COOP), s.core.decor.size]).toEqual([0, 1]);
    expect([s.eco().coop, has(s, HEN_FEED), s.eco().gold]).toEqual([undefined, 2, 9000]);
    await s.room.leave();
  });

  it('도감에 이미 있는 알을 거두고 바로 나가도 경험치가 저장됨', async () => {
    const u = await user({
      coop: flock({ eggs: 2 }),
      decor: [PLACED],
      collection: { ...emptyCollection(), found: { [EGG]: 1 } },
    });
    const s = await connect(u);
    await act(s, { act: 'collect' });
    expect(s.eco().skills.foraging).toBe(4);
    await s.room.leave();
    await wait(400);
    const e = await t.store.loadEconomy(u.character.id);
    expect([countItem(e.inventory, EGG), eggCount(e.coop!), e.skills.foraging]).toEqual([2, 0, 4]);
  });

  it('스냅샷: 닭장도 담고, 닭장이 생기기 전 스냅샷이면 닭장도 없던 때로, 읽을 수 없던 것은 그대로 둠', () => {
    const coop = flock({ eggs: 1 });
    const json = JSON.parse(JSON.stringify(economyToJson({ ...emptyEconomy(), coop }))) as object;
    expect(economyFromJson(json)!.coop).toEqual(coop);
    // 지은 값이 골드로 돌아오므로 닭장이 남으면 안 됨
    expect(economyFromJson({ ...json, coop: undefined })!.coop).toBeNull();
    const odd = JSON.parse(
      JSON.stringify(economyToJson({ ...emptyEconomy(), coop: undefined })),
    ) as object;
    expect(economyFromJson(odd)!.coop).toBeUndefined();
    expect(economyFromJson({ ...json, coop: null })!.coop).toBeNull();
  });
});
