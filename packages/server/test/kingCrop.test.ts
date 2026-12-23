// 왕 작물 (shared kingCrop.ts, rooms/features/kingCrop.ts): 비운 사이 합쳐지고, 세 칸을 한꺼번에 거둠, 기록·알림·저장
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  KING_GROWTH,
  KING_XP_TIMES,
  MESSAGE,
  TOOL_COOLDOWN_MS,
  addItem,
  advanceFarm,
  countItem,
  cropById,
  emptyInventory,
  helpXp,
  tileCenter,
  tileKey,
  type CollectionMessage,
  type FarmTileRecord,
  type NoticeMessage,
} from '@mmo/shared';
import { emptyEconomy } from '../src/store.ts';
import type { createMapRoom, MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

const PORT = 2693;
const FIELD = { tileX: 20, tileY: 19 };
const DAY = 20;
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));

describe('왕 작물', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;

  beforeAll(async () => {
    // 봄 21일 07:00쯤 (감자 철)
    clock = new WorldClock(Date.now() - DAY * 24 * 60 * 5000 - 60 * 5000);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const potato = (x: number, y: number, o: Partial<FarmTileRecord> = {}): FarmTileRecord => ({
    x,
    y,
    crop: 'potato',
    growth: 5,
    wateredDay: -1,
    withered: false,
    day: DAY,
    ...o,
  });
  const king = (x = 19, y = 19) =>
    [0, 1, 2].map((i) => potato(x + i, y, { growth: KING_GROWTH + i, fertilized: i === 0 }));

  async function user(farm: FarmTileRecord[], items: [string, number][] = [['watering_can', 1]]) {
    const u = await t.makeUser(`king${++n}`, { map: 'farm', ...tileCenter(FIELD) });
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      { ...emptyEconomy(), inventoryReady: true, inventory },
      [],
    );
    await t.store.saveFarm(u.account.id, farm);
    return u;
  }

  async function join(u: User, map: 'farm' | 'town' = 'farm', owner = u.account.id) {
    if (map === 'farm' && owner !== u.account.id) t.visitAt(u, 'farm', owner, tileCenter(FIELD));
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, map === 'farm' ? { owner } : {});
    const notices: string[] = [];
    const books: CollectionMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => books.push(m));
    room.send(MESSAGE.hello);
    await wait(120);
    const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const sim = () => core.sims.get(room.sessionId)!;
    return {
      room,
      notices,
      books,
      core,
      sim,
      tile: (x: number, y: number) => (room.state as unknown as MapState).tiles.get(tileKey(x, y)),
      bag: (id: string) => countItem(sim().eco.inventory, id),
      use: async (x: number, y: number, slot = 0) => {
        room.send(MESSAGE.useTool, { slot, x, y });
        await wait(TOOL_COOLDOWN_MS + 60);
      },
    };
  }

  it('비운 사이의 아침마다 굴려서 들어오면 합쳐져 있음 (규칙 함수와 같은 결과, 저장됨)', async () => {
    const farm = Array.from({ length: 6 }, (_, y) =>
      Array.from({ length: 9 }, (_, x) => potato(16 + x, 18 + y, { day: 0 })),
    ).flat();
    const grown = (seed: string) =>
      advanceFarm(new Map(farm.map((r) => [tileKey(r.x, r.y), r])), DAY, clock.weather, seed);
    const hasKing = (m: ReturnType<typeof grown>) =>
      [...m.values()].some((r) => r.growth === KING_GROWTH);
    // 계정 id는 실행마다 달라서, 드물게(0.3%) 한 번도 안 생기는 주인이면 다른 주인으로
    let u = await user(farm);
    for (let i = 0; i < 9 && !hasKing(grown(u.account.id)); i++) u = await user(farm);
    const want = grown(u.account.id);
    const s = await join(u);
    for (const [k, r] of want) expect(s.core.farm.get(k)).toEqual(r);
    expect(hasKing(want)).toBe(true);
    await s.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadFarm(u.account.id)).every((r) => r.day === DAY)).toBe(true),
    );
  });

  it('어느 칸에서든 한 번에 세 칸을 거두고, 기록·XP·마을 알림이 한 번', async () => {
    const other = await join(await user([]), 'town');
    const u = await user([...king(), potato(22, 19)], [['copper_can', 1]]);
    const s = await join(u);
    expect(s.tile(21, 19)?.growth).toBe(KING_GROWTH + 2);
    await s.use(21, 19);
    expect(s.bag('potato')).toBe(9);
    for (const x of [19, 20, 21])
      expect(s.tile(x, 19)).toMatchObject({ crop: '', growth: 0, fertilized: false });
    // 여러 칸 도구도 왕 작물에서 멈춤: 옆 감자는 그대로
    expect(s.tile(22, 19)?.crop).toBe('potato');
    expect(s.sim().eco.skills.farming).toBe(cropById('potato')!.xp * KING_XP_TIMES);
    expect(s.books.at(-1)?.kings).toEqual({ potato: 1 });
    expect(s.notices).toContain('왕감자를 거뒀어요! 감자 9개가 나왔어요.');
    const told = (list: string[]) => list.filter((x) => x.includes('밭에서 왕감자가')).length;
    expect(told(other.notices)).toBe(1);

    await s.use(20, 19);
    expect(s.bag('potato')).toBe(9);
    // 두 번째부터는 마을에 알리지 않음
    for (const r of king()) s.core.farm.set(tileKey(r.x, r.y), r);
    await s.use(19, 19);
    expect(s.books.at(-1)?.kings).toEqual({ potato: 2 });
    expect(told(other.notices)).toBe(1);

    await s.room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco?.collection?.kings).toEqual({ potato: 2 });
      expect(countItem(eco!.inventory, 'potato')).toBe(18);
      const saved = await t.store.loadFarm(u.account.id);
      expect(saved.filter((r) => r.crop).map((r) => r.x)).toEqual([22]);
    });
    await other.room.leave();
  });

  it('가방에 다 들어갈 자리가 없으면 그대로 둠', async () => {
    const u = await user(king());
    const s = await join(u);
    const inv = s.sim().eco.inventory;
    s.sim().eco.inventory = inv.map((slot, i) =>
      i === inv.length - 1
        ? { itemId: 'potato', quantity: 95 }
        : (slot ?? { itemId: 'watering_can', quantity: 1 }),
    );
    await s.use(20, 19);
    expect(s.notices.at(-1)).toContain('왕감자는 9개가 나와요');
    expect(s.tile(20, 19)?.growth).toBe(KING_GROWTH + 1);
    expect(s.bag('potato')).toBe(95);
    await s.room.leave();
  });

  it('밭일을 맡은 친구가 거두면 주인 가방·주인 기록, 맡지 않은 친구는 못 거둠', async () => {
    const ownerU = await user(king());
    const guestU = await user([], [['sickle', 1]]);
    await t.store.addFriend(ownerU.character.id, guestU.character.id);
    const owner = await join(ownerU);
    const guest = await join(guestU, 'farm', ownerU.account.id);
    await guest.use(20, 19);
    expect(guest.tile(20, 19)?.crop).toBe('potato');
    owner.room.send(MESSAGE.friendHelper, { characterId: guestU.character.id, on: true });
    await wait();
    const save = vi.spyOn(t.store, 'saveEconomies');
    await guest.use(20, 19);
    expect(owner.bag('potato')).toBe(9);
    expect(guest.bag('potato')).toBe(0);
    expect(owner.notices.some((x) => x.includes('왕감자를 거둬 줬어요'))).toBe(true);
    expect(owner.sim().eco.collection?.kings).toEqual({ potato: 1 });
    const xp = cropById('potato')!.xp * KING_XP_TIMES;
    expect(owner.sim().eco.skills.farming).toBe(xp);
    expect(guest.sim().eco.skills.farming).toBe(helpXp(xp));
    expect(guest.sim().eco.collection?.kings).toBeUndefined();
    const [mine] = save.mock.calls.at(-1)![0];
    expect(mine!.farm?.tiles.every((r) => !r.crop)).toBe(true);
    expect(mine!.economy.collection?.kings).toEqual({ potato: 1 });
    save.mockRestore();
    await guest.room.leave();
    await owner.room.leave();
  });
});
