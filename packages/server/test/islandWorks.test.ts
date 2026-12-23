// 섬 설비 (shared islandWorks.ts, rooms/features/islandWorks.ts): 건조대에 널고 거두기, 벌통 꿀, 옮기기·저장
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  TILE_SIZE,
  addItem,
  countItem,
  emptyInventory,
  type DecorRecord,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { emptyEconomy } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;

const PORT = 2695;
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));
/** 섬 가운데 빈 땅 (islandStars.test와 같은 자리) */
const AT = { x: 22, y: 10 };

describe('섬 설비', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000);
    clock.addDays(9); // 며칠 지난 봄 (심은 날이 0보다 앞서지 않게)
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  type User = Awaited<ReturnType<Booted['makeUser']>>;
  async function connect(u: User, owner?: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('farm', { owner: owner ?? u.account.id });
    const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const s = {
      u,
      room,
      core,
      notices: [] as NoticeMessage[],
      slots: [] as Inventory,
      sim: () => core.sims.get(room.sessionId)!,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => (s.slots = m.slots));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.send(MESSAGE.inventory);
    room.send(MESSAGE.hello);
    await vi.waitFor(() => expect(s.slots.length).toBeGreaterThan(0));
    return s;
  }
  async function join(items: [string, number][], decor: DecorRecord[] = [], full = false) {
    const u = await t.makeUser(`works${++n}`, {
      map: 'farm',
      x: (AT.x + 0.5) * TILE_SIZE,
      y: (AT.y + 1.5) * TILE_SIZE,
    });
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    if (full) inventory = inventory.map((x) => x ?? { itemId: 'hoe', quantity: 1 }) as Inventory;
    await t.store.saveEconomy(
      u.character.id,
      { ...emptyEconomy(), inventoryReady: true, inventory, decor },
      [],
      true,
    );
    return connect(u);
  }
  type Session = Awaited<ReturnType<typeof connect>>;
  /** 이 물건을 들고 (x, y)에 사용 (없으면 빈손 칸) */
  const use = async (s: Session, itemId: string | null, at = AT) => {
    const slot = itemId
      ? s.slots.findIndex((x) => x?.itemId === itemId)
      : s.slots.findIndex((x) => !x);
    await wait(320);
    s.room.send(MESSAGE.useTool, { slot, x: at.x, y: at.y });
    await wait(150);
  };
  const said = (s: Session, text: string) => s.notices.some((x) => x.text.includes(text));
  const here = (s: Session) => [...s.core.decor.values()].find((d) => d.x === AT.x && d.y === AT.y);

  it('건조대: 놓고, 세 개씩 널고, 다시 접속해도 그대로, 다 마르면 거둠', async () => {
    const s = await join([
      ['drying_rack', 1],
      ['spinach', 8],
      ['stone', 1],
    ]);
    await use(s, 'drying_rack');
    expect(here(s)?.kind).toBe('drying_rack');
    // 말릴 수 없는 것
    await use(s, 'stone');
    expect(said(s, '널어 말릴 수 있어요')).toBe(true);
    await use(s, 'spinach');
    expect(countItem(s.slots, 'spinach')).toBe(2);
    expect(here(s)).toMatchObject({ label: 'dried_namul:2', planted: clock.today() });
    const st = [...s.core.state.decor.values()].find((d) => d.kind === 'drying_rack')!;
    expect(st.label).toBe('dried_namul:2');
    expect(st.planted).toBe(clock.today());
    // 마르는 중에 또 널거나 거둘 수 없음
    await use(s, 'spinach');
    expect(countItem(s.slots, 'spinach')).toBe(2);
    expect(said(s, '마르는 중이에요')).toBe(true);
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(s.u.character.id);
      expect(e.decor[0]).toMatchObject({ label: 'dried_namul:2' });
      expect(countItem(e.inventory, 'spinach')).toBe(2);
    });
    await s.room.leave();
    await wait();
    clock.addDays(2);

    const b = await connect(s.u);
    const xp = b.sim().eco.skills.cooking;
    // 다 마른 것이 있으면 낫으로 옮기지 못함
    b.sim().eco.inventory = addItem(b.sim().eco.inventory, 'sickle', 1).inventory;
    b.room.send(MESSAGE.inventory);
    await wait();
    await use(b, 'sickle');
    expect(said(b, '먼저 거둔 뒤에')).toBe(true);
    expect(here(b)?.kind).toBe('drying_rack');
    await use(b, null);
    expect(countItem(b.slots, 'dried_namul')).toBe(2);
    expect(b.sim().eco.skills.cooking).toBe(xp + 8);
    expect(b.sim().eco.collection?.found.dried_namul).toBeGreaterThan(0);
    expect(here(b)?.label).toBeUndefined();
    // 처음 얻은 것이라 도감 저장이 먼저 일어나도, 저장된 건조대는 비어 있음
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(b.u.character.id);
      expect(countItem(e.inventory, 'dried_namul')).toBe(2);
      expect(e.decor[0]?.label).toBeUndefined();
    });
    // 또 거둘 것은 없음
    await use(b, null);
    expect(countItem(b.slots, 'dried_namul')).toBe(2);
    await b.room.leave();
  });

  it('마르는 중에 낫으로 거두면 널었던 것 그대로 (자리가 모자라면 안 됨)', async () => {
    const rack = (): DecorRecord => ({
      ...AT,
      kind: 'drying_rack',
      label: 'dried_mushroom:4',
      planted: clock.today(),
    });
    const s = await join([['sickle', 1]], [rack()]);
    await use(s, 'sickle');
    expect(here(s)).toBeUndefined();
    expect(countItem(s.slots, 'mushroom')).toBe(12);
    expect(countItem(s.slots, 'drying_rack')).toBe(1);
    await s.room.leave();
    const f = await join([['sickle', 1]], [rack()], true);
    await use(f, 'sickle');
    expect(here(f)?.label).toBe('dried_mushroom:4');
    expect(countItem(f.slots, 'mushroom')).toBe(0);
    await f.room.leave();
  });

  it('가방이 가득하면 건조대에 그대로', async () => {
    const s = await join(
      [['sickle', 1]],
      [{ ...AT, kind: 'drying_rack', label: 'dried_laver:5', planted: clock.today() - 2 }],
      true,
    );
    await wait(320);
    s.room.send(MESSAGE.useTool, { slot: 3, x: AT.x, y: AT.y });
    await wait();
    expect(said(s, '가방에 자리가 모자라요')).toBe(true);
    expect(here(s)?.label).toBe('dried_laver:5');
    await s.room.leave();
  });

  it('벌통: 사흘 뒤 꿀, 꽃 화단 셋이면 꽃꿀, 거둔 날부터 다시 셈', async () => {
    const day = clock.today();
    const s = await join([], [{ ...AT, kind: 'beehive', planted: day - 2 }]);
    await use(s, null);
    expect(said(s, '1일 더')).toBe(true);
    here(s)!.planted = day - 3;
    await use(s, null);
    expect(countItem(s.slots, 'honey')).toBe(2);
    expect(here(s)!.planted).toBe(day);
    for (const [i, x] of [20, 21, 23].entries())
      s.core.decor.set(`bed${i}`, { x, y: 9, kind: 'flower_bed' });
    here(s)!.planted = day - 3;
    await use(s, null);
    expect(countItem(s.slots, 'flower_honey')).toBe(2);
    expect(s.sim().eco.skills.foraging).toBe(12);
    await s.room.leave();
  });

  it('종류마다 한도까지만 놓고, 손님은 못 씀', async () => {
    const day = clock.today();
    const hive = (x: number): DecorRecord => ({ x, y: 9, kind: 'beehive', planted: day });
    const s = await join(
      [['beehive', 1]],
      [hive(20), hive(21), hive(23), { x: 24, y: 10, kind: 'beehive', planted: day - 5 }],
    );
    await use(s, 'beehive');
    expect(said(s, '벌통은 섬에 3개까지')).toBe(true);
    expect(here(s)).toBeUndefined();
    const g = await t.makeUser(`works${++n}`, {
      map: 'farm',
      x: (AT.x + 1.5) * TILE_SIZE,
      y: (AT.y + 1.5) * TILE_SIZE,
    });
    await t.store.saveEconomy(
      g.character.id,
      { ...emptyEconomy(), inventoryReady: true, inventory: emptyInventory() },
      [],
    );
    // 놀러 온 친구가 다 찬 벌통을 바라보고 사용
    const target = [...s.core.decor.values()].find((d) => d.x === 24)!;
    await t.store.addFriend(s.u.character.id, g.character.id);
    t.visitAt(g, 'farm', s.u.account.id, {
      x: (AT.x + 1.5) * TILE_SIZE,
      y: (AT.y + 1.5) * TILE_SIZE,
    });
    const v = await connect(g, s.u.account.id);
    await use(v, null, { x: 24, y: 10 });
    expect(said(v, '섬 주인만')).toBe(true);
    expect(countItem(v.slots, 'honey')).toBe(0);
    expect(target.planted).toBe(day - 5);
    await v.room.leave();
    await s.room.leave();
  });
});
