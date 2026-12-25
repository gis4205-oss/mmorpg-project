// 유리 온실 (shared greenhouse.ts, rooms/features/greenhouse.ts): 목공방에서 짓기, 심기·물통·거두기·뽑기, 손님, 저장
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  GREENHOUSE,
  GREENHOUSE_TITLE,
  GREENHOUSE_WATER_DAYS,
  MESSAGE,
  TILE_SIZE,
  addItem,
  cleanGreenhouse,
  countItem,
  emptyInventory,
  newGreenhouse,
  plantBeds,
  tileCenter,
  widenGreenhouse,
  type DecorRecord,
  type Greenhouse,
  type GreenhouseActMessage,
  type GreenhouseMessage,
  type Inventory,
  type NoticeMessage,
} from '@mmo/shared';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { tickGreenhouse } from '../src/rooms/features/greenhouse.ts';
import { economyFromJson, economyToJson } from '../src/snapshot.ts';
import { emptyEconomy, type Economy } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;

const PORT = 2742;
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));
const AT = { x: 22, y: 10 };
const PLACED: DecorRecord = { ...AT, kind: GREENHOUSE };

describe('유리 온실', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;
  let seq = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000);
    clock.addDays(40);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  type User = Awaited<ReturnType<Booted['makeUser']>>;
  async function user(eco: Partial<Economy>, items: [string, number][] = [], map = 'farm') {
    const at = { x: (AT.x + 0.5) * TILE_SIZE, y: (AT.y + 3.5) * TILE_SIZE };
    const u = await t.makeUser(`gh${++n}`, { map, ...at });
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
      got: [] as (Greenhouse | null)[],
      eco: () => core.sims.get(room.sessionId)!.eco,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.greenhouse, (m: GreenhouseMessage) => s.got.push(m.greenhouse));
    if (map === 'shops')
      Object.assign(
        core.state.players.get(room.sessionId)!,
        tileCenter(core.info.points.npc_carpenter!),
      );
    room.send(MESSAGE.hello);
    room.send(MESSAGE.greenhouse);
    await vi.waitFor(() => expect(s.got.length).toBeGreaterThan(0));
    return s;
  }
  type Session = Awaited<ReturnType<typeof connect>>;
  const act = async (s: Session, m: Omit<GreenhouseActMessage, 'req'>, req = `r${++seq}`) => {
    s.room.send(MESSAGE.greenhouseAct, { req, ...m });
    await wait();
  };
  const use = async (s: Session, itemId: string | null) => {
    const slot = s.eco().inventory.findIndex((x) => (itemId ? x?.itemId === itemId : x === null));
    await wait(320);
    s.room.send(MESSAGE.useTool, { slot, x: AT.x + 1, y: AT.y + 2 });
    await wait(150);
  };
  const has = (s: Session, id: string) => countItem(s.eco().inventory, id);
  const said = (s: Session, text: string) => s.notices.some((x) => x.includes(text));
  /** 오늘 다 자란 것 n개와 빈 자리 */
  const ripe = (crop: string, k = 6): Greenhouse => {
    const g = plantBeds(newGreenhouse(clock.today()), crop, k).greenhouse;
    return { ...g, beds: g.beds.map((b) => (b.crop ? { ...b, growth: 99 } : b)) };
  };
  const clean = (g: Greenhouse) => cleanGreenhouse(g)!;

  it('목공방에서 짓기: 골드·재료가 있어야, 같은 요청·두 번째는 안 됨', async () => {
    const s = await connect(
      await user(
        { gold: 39_999 },
        [
          ['wood', 230],
          ['iron_bar', 4],
        ],
        'shops',
      ),
      'shops',
    );
    await act(s, { act: 'build' });
    s.eco().gold = 90_000;
    await act(s, { act: 'build' });
    expect([s.eco().gold, s.eco().greenhouse, has(s, 'wood')]).toEqual([90_000, null, 230]);
    s.eco().inventory = addItem(s.eco().inventory, 'iron_bar', 6).inventory;
    await act(s, { act: 'build' }, 'same');
    await act(s, { act: 'build' }, 'same');
    await act(s, { act: 'build' });
    expect(said(s, '이미 있어요')).toBe(true);
    expect([s.eco().gold, has(s, 'wood'), has(s, 'iron_bar'), has(s, GREENHOUSE)]).toEqual([
      50_000, 130, 5, 1,
    ]);
    await s.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(s.u.character.id)).greenhouse).toMatchObject({
        level: 1,
        water: GREENHOUSE_WATER_DAYS,
      }),
    );
  });

  it('건물만 잃었으면 값 없이 다시, 가게 밖이면 지을 수 없음', async () => {
    const s = await connect(
      await user({ gold: 10, greenhouse: ripe('corn', 2) }, [], 'shops'),
      'shops',
    );
    await act(s, { act: 'build' });
    expect([s.eco().gold, has(s, GREENHOUSE), s.eco().greenhouse!.beds[1]!.crop]).toEqual([
      10,
      1,
      'corn',
    ]);
    await s.room.leave();
    const f = await connect(
      await user({ gold: 90_000 }, [
        ['wood', 200],
        ['iron_bar', 9],
      ]),
    );
    await act(f, { act: 'build' });
    expect([f.eco().gold, f.eco().greenhouse]).toEqual([90_000, null]);
    await f.room.leave();
  });

  it('넓히기: 재료와 골드로 한 단계씩, 심은 것은 그대로, 손님만 있는 섬에도 바로 보임, 마지막은 칭호', async () => {
    const u = await user(
      { gold: 230_100, greenhouse: ripe('corn', 2), decor: [PLACED] },
      [
        ['wood', 150],
        ['silver_bar', 4],
        ['moon_bar', 5],
        ['crystal', 10],
      ],
      'shops',
    );
    const friend = await user({});
    await t.store.addFriend(u.character.id, friend.character.id);
    const guest = await connect(friend, 'farm', u.account.id);
    const s = await connect(u, 'shops');
    await act(s, { act: 'upgrade', level: 2 });
    expect([s.eco().gold, s.eco().greenhouse!.level]).toEqual([230_100, 1]);
    s.eco().inventory = addItem(s.eco().inventory, 'silver_bar', 1).inventory;
    // 화면이 본 단계와 다르면 사지 않음, 같은 단계를 두 번 눌러도 한 번
    await act(s, { act: 'upgrade', level: 3 });
    await act(s, { act: 'upgrade', level: 2 });
    await act(s, { act: 'upgrade', level: 2 });
    expect([s.eco().gold, has(s, 'wood'), has(s, 'silver_bar'), has(s, 'moon_bar')]).toEqual([
      150_100, 0, 0, 5,
    ]);
    expect(s.eco().greenhouse!.beds.length).toBe(12);
    expect(s.eco().greenhouse!.beds[1]!.crop).toBe('corn');
    tickGreenhouse(guest.core);
    const seen = guest.core.state.decor.get(`${AT.x},${AT.y}`)!;
    expect([seen.paint, seen.label]).toEqual([2, 'corn:3,corn:3,,,,,,,,,,']);
    expect(said(s, GREENHOUSE_TITLE)).toBe(false);
    await act(s, { act: 'upgrade', level: 3 });
    expect([s.eco().gold, s.eco().greenhouse!.beds.length]).toEqual([100, 20]);
    expect(said(s, GREENHOUSE_TITLE)).toBe(true);
    await act(s, { act: 'upgrade', level: 4 });
    expect(said(s, '더 넓힐 곳이')).toBe(true);
    await s.room.leave();
    await guest.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(u.character.id)).greenhouse).toMatchObject({ level: 3 }),
    );
  });

  it('과일나무 화분: 넓은 온실부터 골드로 하나씩, 거두면 다시 열리고, 치우면 빈 자리', async () => {
    const small = newGreenhouse(clock.today());
    const s = await connect(await user({ gold: 4_600, greenhouse: small, decor: [PLACED] }));
    await act(s, { act: 'pot', itemId: 'tangerine', bed: 1 });
    expect([s.eco().gold, said(s, '넓은 온실부터')]).toEqual([4_600, true]);
    s.eco().greenhouse = widenGreenhouse(s.eco().greenhouse!);
    await act(s, { act: 'pot', itemId: 'corn' });
    await act(s, { act: 'pot', itemId: 'tangerine', bed: 8 }, 'pot1');
    await act(s, { act: 'pot', itemId: 'tangerine', bed: 8 }, 'pot1');
    await act(s, { act: 'pot', itemId: 'tangerine', bed: 8 });
    expect(said(s, '빈 자리가 없어요')).toBe(true);
    // 자리를 정하지 않으면 사지 않음, 같은 자리로 다시 와도(다시 접속해 보낸 늦은 요청) 한 번만
    await act(s, { act: 'pot', itemId: 'lemon' });
    expect(s.eco().gold).toBe(2_600);
    await act(s, { act: 'pot', itemId: 'lemon', bed: 0 });
    await act(s, { act: 'pot', itemId: 'lemon', bed: 0 });
    expect(s.eco().gold).toBe(100);
    const beds = () => s.eco().greenhouse!.beds;
    expect([beds()[8], beds()[0], beds()[1]]).toEqual([
      { crop: 'tangerine', growth: 0 },
      { crop: 'lemon', growth: 0 },
      { crop: null, growth: 0 },
    ]);
    beds()[8]!.growth = 8;
    await use(s, null);
    expect([has(s, 'tangerine'), beds()[8]]).toEqual([1, { crop: 'tangerine', growth: 4 }]);
    expect(s.eco().collection!.found.tangerine).toBeGreaterThan(0);
    await act(s, { act: 'clear', bed: 8, crop: 'tangerine' });
    expect(beds()[8]!.crop).toBeNull();
    expect(said(s, '귤나무 화분을 치우고')).toBe(true);
    await s.room.leave();
  });

  it('심기: 제철이 아니어도 가진 만큼, 희귀 씨앗·없는 씨앗은 안 됨, 유리 너머로 보임', async () => {
    const g = newGreenhouse(clock.today());
    const s = await connect(
      await user({ greenhouse: g, decor: [PLACED] }, [
        ['pumpkin_seed', 4],
        ['spinach_seed', 5],
        ['star_melon_seed', 1],
      ]),
    );
    await act(s, { act: 'plant', itemId: 'star_melon_seed' });
    expect(said(s, '제철 밭에')).toBe(true);
    await act(s, { act: 'plant', itemId: 'corn_seed' });
    await act(s, { act: 'plant', itemId: 'spinach' });
    expect(s.eco().greenhouse!.beds.every((b) => !b.crop)).toBe(true);
    await act(s, { act: 'plant', itemId: 'spinach_seed', bed: 5 });
    await act(s, { act: 'plant', itemId: 'pumpkin_seed' });
    await use(s, 'spinach_seed');
    expect(s.eco().greenhouse!.beds.map((b) => b.crop)).toEqual([
      'pumpkin',
      'pumpkin',
      'pumpkin',
      'pumpkin',
      'spinach',
      'spinach',
    ]);
    expect([has(s, 'pumpkin_seed'), has(s, 'spinach_seed'), has(s, 'star_melon_seed')]).toEqual([
      0, 3, 1,
    ]);
    await act(s, { act: 'plant', itemId: 'spinach_seed' });
    expect(said(s, '빈 자리가 없어요')).toBe(true);
    expect(s.core.state.decor.get(`${AT.x},${AT.y}`)!.label).toBe(
      'pumpkin:0,pumpkin:0,pumpkin:0,pumpkin:0,spinach:0,spinach:0',
    );
    // 저장하는 꾸미기 기록에는 적지 않음
    expect([...s.core.decor.values()][0]!.label).toBeUndefined();
    await s.room.leave();
  });

  it('거두기: 다 자란 것 모두, 다시 열리는 것은 남음, 농사 경험치·도감', async () => {
    const g = clean(ripe('strawberry', 2));
    const beds = g.beds.map((b, i) => (i === 3 ? { crop: 'pumpkin', growth: 10 } : b));
    const s = await connect(await user({ greenhouse: { ...g, beds }, decor: [PLACED] }));
    const xp = s.eco().skills.farming;
    await use(s, null);
    expect([has(s, 'strawberry'), has(s, 'pumpkin')]).toEqual([2, 1]);
    expect(s.eco().greenhouse!.beds.slice(0, 4)).toEqual([
      { crop: 'strawberry', growth: 4 },
      { crop: 'strawberry', growth: 4 },
      { crop: null, growth: 0 },
      { crop: null, growth: 0 },
    ]);
    expect(s.eco().skills.farming).toBeGreaterThan(xp);
    expect(Object.keys(s.eco().collection!.found)).toEqual(
      expect.arrayContaining(['strawberry', 'pumpkin']),
    );
    await act(s, { act: 'harvest' });
    expect(said(s, '3일 뒤면')).toBe(true);
    expect(has(s, 'strawberry')).toBe(2);
    await s.room.leave();
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(s.u.character.id);
      expect(countItem(e.inventory, 'pumpkin')).toBe(1);
      expect(e.greenhouse!.beds[3]!.crop).toBeNull();
    });
  });

  it('가방이 꽉 차면 거두지 않고 그대로 둠', async () => {
    const full = emptyInventory().map(() => ({ itemId: 'hoe', quantity: 1 })) as Inventory;
    const s = await connect(
      await user({ greenhouse: clean(ripe('pumpkin', 6)), decor: [PLACED], inventory: full }),
    );
    await act(s, { act: 'harvest' });
    expect(said(s, '가방에 자리가')).toBe(true);
    expect(s.eco().greenhouse!.beds.filter((b) => b.crop === 'pumpkin').length).toBe(6);
    await s.room.leave();
  });

  it('물통: 빈손으로 사용하면 채움, 비면 멈춤 / 뽑기는 본 작물만', async () => {
    const g = plantBeds(newGreenhouse(clock.today() - 5), 'pumpkin', 2).greenhouse;
    const s = await connect(await user({ greenhouse: { ...g, water: 2 }, decor: [PLACED] }));
    // 접속하면 지난 닷새를 셈함: 물이 이틀치뿐이라 이틀만 자람
    expect(s.eco().greenhouse).toMatchObject({ day: clock.today(), water: 0 });
    expect(s.eco().greenhouse!.beds[0]).toEqual({ crop: 'pumpkin', growth: 2 });
    await use(s, null);
    expect(s.eco().greenhouse!.water).toBe(GREENHOUSE_WATER_DAYS);
    await act(s, { act: 'clear', bed: 0, crop: 'corn' });
    await act(s, { act: 'clear', bed: 9, crop: 'pumpkin' });
    expect(s.eco().greenhouse!.beds[0]!.crop).toBe('pumpkin');
    await act(s, { act: 'clear', bed: 0, crop: 'pumpkin' });
    expect(s.eco().greenhouse!.beds.map((b) => b.crop)).toEqual([
      null,
      'pumpkin',
      null,
      null,
      null,
      null,
    ]);
    await s.room.leave();
  });

  it('멀리 있거나 손님이면 돌볼 수 없고, 주인이 없어도 자라는 모습이 보임', async () => {
    const owner = await user({ greenhouse: clean(ripe('corn', 1)), decor: [PLACED] });
    const friend = await user({}, [['corn_seed', 3]]);
    await t.store.addFriend(owner.character.id, friend.character.id);
    const guest = await connect(friend, 'farm', owner.account.id);
    tickGreenhouse(guest.core);
    expect(guest.core.state.decor.get(`${AT.x},${AT.y}`)!.label).toBe('corn:3,,,,,');
    // 주인이 없으면 구경만, 와 있어도 돌보기는 주인만
    const far = await connect(owner);
    await vi.waitFor(() => expect(guest.core.sims.size).toBe(2));
    Object.assign(guest.core.state.players.get(guest.room.sessionId)!, {
      x: (AT.x + 0.5) * TILE_SIZE,
      y: (AT.y + 3.5) * TILE_SIZE,
    });
    await use(guest, 'corn_seed');
    expect(said(guest, '섬 주인만')).toBe(true);
    await act(guest, { act: 'harvest' });
    await act(guest, { act: 'plant', itemId: 'corn_seed' });
    expect([has(guest, 'corn'), has(guest, 'corn_seed')]).toEqual([0, 3]);
    await guest.room.leave();

    Object.assign(far.core.state.players.get(far.room.sessionId)!, {
      x: (AT.x + 12) * TILE_SIZE,
      y: (AT.y + 3) * TILE_SIZE,
    });
    await act(far, { act: 'harvest' });
    expect(said(far, '가까이로')).toBe(true);
    expect(has(far, 'corn')).toBe(0);
    await far.room.leave();
  });

  it('낫으로 거둬도 심은 것은 그대로, 읽을 수 없는 온실은 건드리지 않음', async () => {
    const s = await connect(
      await user({ greenhouse: clean(ripe('corn', 2)), decor: [PLACED] }, [['sickle', 1]]),
    );
    await use(s, 'sickle');
    expect([has(s, GREENHOUSE), s.core.decor.size]).toEqual([1, 0]);
    expect(s.eco().greenhouse!.beds[1]!.crop).toBe('corn');
    s.eco().greenhouse = undefined;
    await act(s, { act: 'build' });
    s.room.send(MESSAGE.greenhouse);
    await wait();
    expect([s.eco().greenhouse, has(s, GREENHOUSE)]).toEqual([undefined, 1]);
    await s.room.leave();
  });

  it('스냅샷: 온실도 담고, 온실이 생기기 전 것은 없음, 읽을 수 없던 것은 undefined', () => {
    const eco = { ...emptyEconomy(), greenhouse: clean(ripe('corn', 2)) };
    const json = JSON.parse(JSON.stringify(economyToJson(eco)));
    expect(economyFromJson(json)!.greenhouse).toEqual(eco.greenhouse);
    delete json.greenhouse;
    expect(economyFromJson(json)!.greenhouse).toBeNull();
    const odd = JSON.parse(JSON.stringify(economyToJson({ ...eco, greenhouse: undefined })));
    expect(economyFromJson(odd)!.greenhouse).toBeUndefined();
  });
});
