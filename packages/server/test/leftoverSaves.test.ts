// 떠날 때 끝내 저장하지 못한 것 (leftoverSaves.ts)과, 손님이 남은 섬의 주인을 스냅샷으로 되돌리기 (farms.onRestore)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  TOOL_COOLDOWN_MS,
  addItem,
  countItem,
  emptyInventory,
  tileCenter,
  type DecorRecord,
  type FarmTileRecord,
} from '@mmo/shared';
import { LEFTOVER_GIVE_UP, LEFTOVER_WAIT_TEXT, LeftoverSaves } from '../src/leftoverSaves.ts';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { MemoryStore, emptyEconomy, type Economy, type EconomySave } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

const PORT = 2698;
const FIELD = tileCenter({ tileX: 20, tileY: 19 });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const saveOf = (o: Partial<EconomySave> = {}): EconomySave => ({
  characterId: 'c',
  economy: emptyEconomy(),
  logs: [],
  ...o,
});
const log = (delta: number) => ({ reason: 'buy' as const, delta, balance: 0 });

describe('맡아 두기 (LeftoverSaves)', () => {
  it('실패하면 그대로 두고, 되면 한 번만 저장하고 비움', async () => {
    const store = new MemoryStore();
    const l = new LeftoverSaves(store);
    const spy = vi.spyOn(store, 'saveEconomies').mockRejectedValueOnce(new Error('DB'));
    vi.spyOn(store, 'getServerState').mockRejectedValueOnce(new Error('DB'));
    l.park('a', saveOf({ economy: { ...emptyEconomy(), gold: 7 }, logs: [log(7)] }));
    expect(await l.flush('a')).toBe(false);
    expect(l.has('a')).toBe(true);
    // 동시에 여럿이 불러도 한 번만
    expect(await Promise.all([l.flush('a'), l.flush('a'), l.flush('a')])).toEqual([
      true,
      true,
      true,
    ]);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(l.has('a')).toBe(false);
    expect((await store.loadEconomy('c')).gold).toBe(7);
    expect(await store.goldLogs('c')).toHaveLength(1);
    expect(await l.flush('a')).toBe(true);
  });

  it('저장하는 사이 새로 맡기면 앞의 골드 기록이 두 번 남지 않음', async () => {
    const store = new MemoryStore();
    const l = new LeftoverSaves(store);
    const real = store.saveEconomies.bind(store);
    vi.spyOn(store, 'saveEconomies').mockImplementationOnce(async (s) => {
      await wait(30);
      return real(s);
    });
    l.park('a', saveOf({ logs: [log(1)] }));
    const first = l.flush('a');
    l.park('a', saveOf({ economy: { ...emptyEconomy(), gold: 3 }, logs: [log(2)] }));
    expect(await first).toBe(false);
    expect(await l.flush('a')).toBe(true);
    expect((await store.goldLogs('c')).map((x) => x.delta).sort()).toEqual([1, 2]);
    expect((await store.loadEconomy('c')).gold).toBe(3);
  });

  it('DB는 되는데 이 저장만 오래 거절되면 포기 (영영 접속하지 못하는 일이 없게), DB가 안 되는 동안은 포기하지 않음', async () => {
    const store = new MemoryStore();
    let now = 0;
    const l = new LeftoverSaves(store, () => now);
    vi.spyOn(store, 'saveEconomies').mockRejectedValue(new Error('거절'));
    const probe = vi.spyOn(store, 'getServerState').mockRejectedValue(new Error('DB'));
    l.park('a', saveOf());
    for (let i = 0; i < 20; i++) {
      now += LEFTOVER_GIVE_UP.ms;
      expect(await l.flush('a')).toBe(false);
    }
    probe.mockResolvedValue(null);
    for (let i = 0; i < LEFTOVER_GIVE_UP.tries + 3; i++) expect(await l.flush('a')).toBe(false);
    now += LEFTOVER_GIVE_UP.ms;
    expect(await l.flush('a')).toBe(true);
    expect(l.has('a')).toBe(false);
  });
});

describe('손님이 있는 섬', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(eco: Partial<Economy> = {}) {
    const u = await t.makeUser(`left${++n}`, { map: 'farm', ...FIELD });
    await t.store.saveEconomy(
      u.character.id,
      { ...emptyEconomy(), inventoryReady: true, inventory: emptyInventory(), ...eco },
      [],
      true,
    );
    return u;
  }
  async function join(
    u: User,
    map: string,
    owner?: string,
  ): Promise<{ room: Room; core: RoomCore }> {
    if (owner && owner !== u.account.id) t.visitAt(u, map as 'farm', owner, FIELD);
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate(map, owner ? { owner } : {});
    room.onMessage('*', () => {});
    room.send(MESSAGE.hello);
    await wait(120);
    return { room, core: t.colyseus.getRoomById(room.roomId) as unknown as RoomCore };
  }
  async function pair(eco: Partial<Economy>, farm: FarmTileRecord[] = []) {
    const ownerU = await user(eco);
    const guestU = await user();
    await t.store.saveFarm(ownerU.account.id, farm);
    await t.store.addFriend(ownerU.character.id, guestU.character.id);
    const owner = await join(ownerU, 'farm', ownerU.account.id);
    const guest = await join(guestU, 'farm', ownerU.account.id);
    return { ownerU, guestU, owner, guest };
  }

  it('주인이 거둔 뒤 DB가 끊긴 채 나가면: 밭만 따로 저장하지 않고, 접속도 미루고, 되살아나면 밭과 가방이 같이', async () => {
    const ripe: FarmTileRecord = {
      x: 20,
      y: 19,
      crop: 'potato',
      growth: 99,
      wateredDay: -1,
      withered: false,
      day: clock.today(),
    };
    const { ownerU, owner, guest } = await pair(
      { inventory: addItem(emptyInventory(), 'sickle', 1).inventory },
      [ripe],
    );
    const id = ownerU.character.id;
    const down = async () => {
      throw new Error('DB 끊김');
    };
    const spies = [
      vi.spyOn(t.store, 'saveEconomy').mockImplementation(down),
      vi.spyOn(t.store, 'saveEconomies').mockImplementation(down),
      vi.spyOn(t.store, 'getServerState').mockImplementation(down),
    ];
    const farmSave = vi.spyOn(t.store, 'saveFarm');
    owner.room.send(MESSAGE.useTool, { slot: 0, x: 20, y: 19 });
    await wait(TOOL_COOLDOWN_MS + 60);
    expect(countItem([...owner.core.sims.values()][0]!.eco.inventory, 'potato')).toBe(1);
    await owner.room.leave();
    const { leftovers } = guest.core.ctx;
    await vi.waitFor(() => expect(leftovers.has(ownerU.account.id)).toBe(true), { timeout: 5000 });

    // 손님이 남은 룸이 밭을 저장하려 해도 가방보다 먼저 저장하지 않음
    guest.core.farmDirty = true;
    await guest.core.saveFarm();
    expect(farmSave).not.toHaveBeenCalled();
    expect(guest.core.farmDirty).toBe(true);
    expect((await t.store.loadFarm(ownerU.account.id))[0]?.crop).toBe('potato');
    // 옛 가방으로 이어 하지 못하게 접속도, 운영자 고치기도 미룸
    await expect(join(ownerU, 'town')).rejects.toThrow(LEFTOVER_WAIT_TEXT);
    const edit = await t.adminService.run(
      { accountId: 'x', name: 'gm', source: 'cli' },
      { action: 'smeltFinish', target: ownerU.character.name } as never,
      '시험',
    );
    expect(edit.ok).toBe(false);
    expect(edit.lines.join()).toContain('저장이 밀려');

    for (const s of spies) s.mockRestore();
    const back = await join(ownerU, 'farm', ownerU.account.id);
    expect(leftovers.has(ownerU.account.id)).toBe(false);
    expect(countItem((await t.store.loadEconomy(id)).inventory, 'potato')).toBe(1);
    expect((await t.store.loadFarm(ownerU.account.id))[0]?.crop ?? null).toBeNull();
    const sim = [...back.core.sims.values()].find((s) => s.accountId === ownerU.account.id)!;
    expect(countItem(sim.eco.inventory, 'potato')).toBe(1);
    farmSave.mockRestore();
    await guest.room.leave();
    await back.room.leave();
  }, 20_000);

  it('손님만 남은 섬의 주인을 스냅샷으로 되돌리면 룸의 꾸미기도 그때로 — 돌아온 주인의 물건이 둘이 되지 않음', async () => {
    const bench: DecorRecord = { x: 24, y: 14, kind: 'bench' };
    const { ownerU, owner, guest } = await pair({ decor: [bench], farmLevel: 1 });
    const cid = ownerU.character.id;
    expect(guest.core.decor.size).toBe(1);
    await owner.room.leave();
    // 벤치를 거둬 가방에 넣어 둔 때의 스냅샷
    const snap = await t.store.addSnapshot({
      characterId: cid,
      characterName: ownerU.character.name,
      kind: 'manual',
      takenBy: 'gm',
      note: '',
      economy: {
        ...emptyEconomy(),
        inventoryReady: true,
        inventory: addItem(emptyInventory(), 'bench', 1).inventory,
      },
    });
    await vi.waitFor(() =>
      expect(t.adminService['deps'].hub.get(ownerU.account.id)).toBeUndefined(),
    );
    const r = await t.adminService.run(
      { accountId: 'x', name: 'gm', source: 'cli' },
      { action: 'restore', id: snap } as never,
      '시험',
    );
    expect(r.ok, r.lines.join()).toBe(true);
    await vi.waitFor(() => expect(guest.core.decor.size).toBe(0));
    expect(guest.core.state.decor.size).toBe(0);
    expect(guest.core.state.farmLevel).toBe(0);

    const back = await join(ownerU, 'farm', ownerU.account.id);
    await back.room.leave();
    await wait(100);
    const eco = await t.store.loadEconomy(cid);
    expect(eco.decor).toEqual([]);
    expect(countItem(eco.inventory, 'bench')).toBe(1);
    await guest.room.leave();
  }, 20_000);
});
