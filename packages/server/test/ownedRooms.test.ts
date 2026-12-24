// 섬·집 룸은 주인마다 하나 (ownedRooms.ts): 가득 차도 두 번째 룸이 열리지 않고, 닫히는 룸의 저장이 끝난 뒤에 새 룸이 읽음
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import { matchMaker } from 'colyseus';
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
import { LEFTOVER_WAIT } from '../src/leftoverSaves.ts';
import {
  OWNED_FARM_RETRY,
  OWNED_FULL_TEXT,
  OWNED_GUEST_MAX as GUESTS,
  OwnedRooms,
} from '../src/ownedRooms.ts';
import { closeReason } from '../src/rooms/refusal.ts';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { emptyEconomy, type Economy } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;
type Joined = { room: Room; core: RoomCore };

const PORT = 2700;
const FIELD = tileCenter({ tileX: 20, tileY: 19 });
const BENCH: DecorRecord = { x: 21, y: 19, kind: 'bench' };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('룸 자리 (OwnedRooms)', () => {
  it('열려 있으면 하나만, 닫히는 중이면 앞의 룸이 모두 끝나야 준비됨, 다 끝나면 비움', async () => {
    const rooms = new OwnedRooms();
    let closing = false;
    const a = rooms.open('farm:a', () => closing)!;
    expect(rooms.open('farm:a', () => false)).toBeNull();
    expect(await rooms.open('house:a', () => false)!.ready(20)).toBe(true);
    closing = true;
    const b = rooms.open('farm:a', () => true)!;
    expect(await b.ready(20)).toBe(false);
    // 기다리다 먼저 닫힌 룸 뒤에 열려도 맨 앞 룸까지 기다림
    b.closed();
    const c = rooms.open('farm:a', () => false)!;
    expect(await c.ready(20)).toBe(false);
    a.closed();
    expect(await c.ready(20)).toBe(true);
    expect(rooms.open('farm:a', () => false)).toBeNull();
    c.closed();
    await wait(0);
    expect(rooms.size).toBe(1);
  });
});

describe('거절 까닭 (closeReason)', () => {
  it('닫는 이유는 123바이트까지, 글자 중간에서 끊지 않음', () => {
    for (const text of Object.values(OWNED_FULL_TEXT)) expect(closeReason(text)).toBe(text);
    const long = closeReason('가'.repeat(100));
    expect(long).toBe('가'.repeat(41));
  });
});

describe('주인마다 섬·집 룸 하나', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;
  let open: Room[] = [];

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(open.map((r) => r.leave().catch(() => {})));
    open = [];
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(eco: Partial<Economy> = {}) {
    const u = await t.makeUser(`one${++n}`, { map: 'farm', ...FIELD });
    await t.store.saveEconomy(
      u.character.id,
      { ...emptyEconomy(), inventoryReady: true, inventory: emptyInventory(), ...eco },
      [],
      true,
    );
    return u;
  }
  async function friends(owner: User, count: number) {
    const out: User[] = [];
    for (let i = 0; i < count; i++) {
      const u = await user();
      await t.store.addFriend(owner.character.id, u.character.id);
      out.push(u);
    }
    return out;
  }
  async function join(
    u: User,
    map: string,
    owner: string,
    how: 'joinOrCreate' | 'create' = 'joinOrCreate',
  ): Promise<Joined> {
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room = await sdk[how](map, { owner });
    open.push(room);
    room.onMessage('*', () => {});
    room.send(MESSAGE.hello);
    await wait(60);
    return { room, core: t.colyseus.getRoomById(room.roomId) as unknown as RoomCore };
  }
  /** 룸을 찾아 자리만 잡음 */
  async function reserve(map: string, owner: string) {
    const res = await fetch(`${t.url}/matchmake/joinOrCreate/${map}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ owner }),
    });
    return (await res.json()) as { roomId: string; processId: string; sessionId: string };
  }
  /** SDK 없이 룸에 붙음 */
  async function socket(u: User, map: string, owner: string) {
    const seat = await reserve(map, owner);
    return new WebSocket(
      `${t.url.replace('http', 'ws')}/${seat.processId}/${seat.roomId}?sessionId=${seat.sessionId}&_authToken=${u.token}`,
    );
  }
  async function closedWith(u: User, map: string, owner: string) {
    const ws = await socket(u, map, owner);
    return new Promise((r) =>
      ws.addEventListener('close', (e) => r({ code: e.code, reason: e.reason })),
    );
  }
  const roomsOf = async (map: string, owner: string) =>
    (await matchMaker.query({ name: map })).filter(
      (r) => (r.metadata as { owner?: string } | undefined)?.owner === owner,
    );
  const benches = (e: Economy) =>
    countItem(e.inventory, 'bench') + e.decor.filter((d) => d.kind === 'bench').length;

  it('손님으로 가득 차도 주인은 같은 룸에 — 거둔 꾸미기가 둘이 되지 않음', async () => {
    const owner = await user({
      decor: [BENCH],
      inventory: addItem(emptyInventory(), 'sickle', 1).inventory,
    });
    const id = owner.account.id;
    const guests: Joined[] = [];
    for (const g of await friends(owner, 8)) {
      const j = await join(g, 'farm', id).catch(() => null);
      if (j) guests.push(j);
    }
    const mine = await join(owner, 'farm', id);
    const opened = (await roomsOf('farm', id)).length;

    // 벤치를 거둬 가방에
    mine.room.send(MESSAGE.useTool, { slot: 0, x: BENCH.x, y: BENCH.y });
    await wait(TOOL_COOLDOWN_MS + 100);
    await mine.room.leave();
    await vi.waitFor(() => expect(t.sessions.isActive(id, mine.room.sessionId)).toBe(false));
    expect(benches(await t.store.loadEconomy(owner.character.id))).toBe(1);

    // 자리가 난 뒤 다시 들어왔다 나감
    await guests[0]!.room.leave();
    await wait(100);
    const again = await join(owner, 'farm', id);
    const sim = [...again.core.sims.values()].find((s) => s.accountId === id)!;
    const total = benches(sim.eco);
    expect({ opened, total }).toEqual({ opened: 1, total: 1 });
  }, 20_000);

  it.each(['farm', 'house'] as const)(
    '%s: 손님 자리가 다 차면 손님은 안내와 함께 거절, 자리가 나면 들어감',
    async (map) => {
      const owner = await user();
      const id = owner.account.id;
      const all = await friends(owner, GUESTS + 1);
      const last = all.pop()!;
      const inside: Joined[] = [];
      for (const g of all) inside.push(await join(g, map, id));
      const err = await join(last, map, id).catch((e: Error & { code?: number }) => e);
      expect(err).toMatchObject({ code: 403, message: expect.stringContaining('가득') });
      // Godot은 닫기와 함께 온 오류 메시지를 버리므로 닫는 이유에도 같은 글
      expect(await closedWith(last, map, id)).toEqual({ code: 4002, reason: OWNED_FULL_TEXT[map] });
      // 이미 들어와 있는 손님이 다시 접속하는 것은 자리를 더 쓰지 않음
      const re = await join(all[1]!, map, id);
      expect(re.room.roomId).toBe(inside[0]!.room.roomId);
      const mine = await join(owner, map, id);
      expect(mine.room.roomId).toBe(inside[0]!.room.roomId);
      expect(await roomsOf(map, id)).toHaveLength(1);
      await inside[0]!.room.leave();
      await wait(60);
      const late = await join(last, map, id);
      expect(late.room.roomId).toBe(mine.room.roomId);
      // 운영자가 옮긴 사람은 가득 차도 같은 룸에
      const [moved] = await friends(owner, 1);
      t.visitAt(moved!, map, id, FIELD);
      expect((await join(moved!, map, id)).room.roomId).toBe(mine.room.roomId);
    },
    20_000,
  );

  it('마지막 한 자리에 여럿이 한꺼번에 와도 손님 자리만큼만, 룸은 하나', async () => {
    const owner = await user();
    const id = owner.account.id;
    const all = await friends(owner, GUESTS + 3);
    const got = await Promise.allSettled(all.map((g) => join(g, 'farm', id)));
    expect(got.filter((g) => g.status === 'fulfilled')).toHaveLength(GUESTS);
    expect(await roomsOf('farm', id)).toHaveLength(1);
  }, 20_000);

  it('클라이언트가 create로 직접 열어도 두 번째 룸은 안 열림', async () => {
    const owner = await user({ decor: [BENCH] });
    const id = owner.account.id;
    const [guest] = await friends(owner, 1);
    const first = await join(guest!, 'farm', id);
    await expect(join(owner, 'farm', id, 'create')).rejects.toThrow('이미 열려');
    expect(await roomsOf('farm', id)).toHaveLength(1);
    // 막힌 두 번째 룸이 정리되면서 첫 룸의 자리를 지우지 않음
    await wait(50);
    await expect(join(owner, 'farm', id, 'create')).rejects.toThrow('이미 열려');
    const mine = await join(owner, 'farm', id);
    expect(mine.room.roomId).toBe(first.room.roomId);
  }, 20_000);

  const tile = (growth: number): FarmTileRecord => ({
    x: 20,
    y: 19,
    crop: 'potato',
    growth,
    wateredDay: -1,
    withered: false,
    day: clock.today(),
  });
  /** 손님만 있는 섬 (밭은 옛 것) */
  async function guestOnly() {
    const owner = await user();
    const id = owner.account.id;
    await t.store.saveFarm(id, [tile(1)]);
    const [guest] = await friends(owner, 1);
    const old = await join(guest!, 'farm', id);
    old.core.farm.set('20,19', tile(2));
    old.core.farmDirty = true;
    return { owner, id, old };
  }
  /** saveFarm 한 번을 go()까지 붙잡아 둠 */
  function holdFarmSave() {
    const real = t.store.saveFarm.bind(t.store);
    let go = () => {};
    const gate = new Promise<void>((r) => (go = r));
    const spy = vi.spyOn(t.store, 'saveFarm').mockImplementationOnce(async (...a) => {
      await gate;
      return real(...a);
    });
    return { spy, go };
  }
  /** 손님만 있던 룸이 닫히며 밭을 저장하는데 그 저장이 go()까지 끝나지 않음 */
  async function closing() {
    const { owner, id, old } = await guestOnly();
    const { spy, go } = holdFarmSave();
    await old.room.leave();
    await vi.waitFor(() => expect(spy).toHaveBeenCalled(), { timeout: 5000 });
    return { owner, id, old, go };
  }

  it('주기 저장이 아직 진행 중일 때 룸이 닫혀도 그 저장이 끝난 뒤에 읽음', async () => {
    const { owner, id, old } = await guestOnly();
    const { spy, go } = holdFarmSave();
    void old.core.saveAll();
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    await old.room.leave();
    await vi.waitFor(async () => expect(await roomsOf('farm', id)).toHaveLength(0), {
      timeout: 5000,
    });
    const coming = join(owner, 'farm', id);
    await wait(200);
    go();
    expect((await coming).core.farm.get('20,19')?.growth).toBe(2);
  }, 20_000);

  it('닫힐 때 밭 저장이 실패하면 자리를 쥐고 다시 저장한 뒤에 새 룸이 읽음', async () => {
    const { owner, id, old } = await guestOnly();
    const spy = vi.spyOn(t.store, 'saveFarm').mockRejectedValueOnce(new Error('DB 끊김'));
    const was = OWNED_FARM_RETRY.ms;
    OWNED_FARM_RETRY.ms = 300;
    try {
      await old.room.leave();
      await vi.waitFor(() => expect(spy).toHaveBeenCalled(), { timeout: 5000 });
      const mine = await join(owner, 'farm', id);
      expect(mine.core.farm.get('20,19')?.growth).toBe(2);
      expect((await t.store.loadFarm(id))[0]?.growth).toBe(2);
    } finally {
      OWNED_FARM_RETRY.ms = was;
    }
  }, 20_000);

  it('저장을 기다리다 넘긴 룸이 남아 있어도 다음에 들어오면 다시 읽음', async () => {
    const { owner, id, go } = await closing();
    const was = LEFTOVER_WAIT.ms;
    LEFTOVER_WAIT.ms = 80;
    try {
      // 자리만 잡고 붙지 않은 접속이 룸을 열어 둠
      const seat = await reserve('farm', id);
      await wait(200);
      go();
      await wait(50);
      const mine = await join(owner, 'farm', id);
      expect(mine.room.roomId).toBe(seat.roomId);
      expect(mine.core.farm.get('20,19')?.growth).toBe(2);
    } finally {
      LEFTOVER_WAIT.ms = was;
    }
  }, 20_000);

  it('밭 읽기만 실패한 룸에 다시 들어올 때, 그사이 되돌린 꾸미기가 둘이 되지 않음', async () => {
    const owner = await user({ decor: [BENCH] });
    const id = owner.account.id;
    vi.spyOn(t.store, 'loadFarm').mockRejectedValueOnce(new Error('DB 끊김'));
    const seat = await reserve('farm', id);
    const core = t.colyseus.getRoomById(seat.roomId) as unknown as RoomCore;
    await vi.waitFor(() => expect(core.farmFailed).toBe(true));
    expect(core.decor.size).toBe(1);
    // 벤치를 가방에 넣어 둔 때로 되돌림
    await t.store.saveEconomy(
      owner.character.id,
      {
        ...emptyEconomy(),
        inventoryReady: true,
        inventory: addItem(emptyInventory(), 'bench', 1).inventory,
      },
      [],
      true,
    );
    const mine = await join(owner, 'farm', id);
    expect(mine.room.roomId).toBe(seat.roomId);
    expect(benches([...mine.core.sims.values()][0]!.eco)).toBe(1);
  }, 20_000);

  it('손님만 있을 때 시작한 밭 저장이 끝난 뒤에 주인이 같은 룸에 들어옴', async () => {
    const { owner, id, old } = await guestOnly();
    const { spy, go } = holdFarmSave();
    void old.core.saveAll();
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    let entered = false;
    const coming = join(owner, 'farm', id).then((j) => ((entered = true), j));
    await wait(300);
    expect(entered).toBe(false);
    go();
    expect((await coming).room.roomId).toBe(old.room.roomId);
  }, 20_000);

  it('룸 번호로 바로 들어와도(joinById) 다른 주인의 자격으로는 못 들어옴', async () => {
    const owner = await user();
    const mine = await join(owner, 'farm', owner.account.id);
    const other = await user();
    const sdk = new Client(t.url);
    sdk.auth.token = other.token;
    await expect(sdk.joinById(mine.room.roomId, { owner: other.account.id })).rejects.toThrow(
      '그곳으로 갈 수 없어요.',
    );
    expect(mine.core.clients).toHaveLength(1);
  });

  it('출입을 확인하는 사이 끊긴 접속만 있던 룸도 닫힘', async () => {
    const owner = await user();
    const id = owner.account.id;
    const real = t.store.findAccount.bind(t.store);
    let go = () => {};
    const gate = new Promise<void>((r) => (go = r));
    const spy = vi.spyOn(t.store, 'findAccount').mockImplementationOnce(async (a) => {
      await gate;
      return real(a);
    });
    const ws = await socket(owner, 'farm', id);
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    ws.close();
    await wait(100);
    go();
    await vi.waitFor(async () => expect(await roomsOf('farm', id)).toHaveLength(0), {
      timeout: 5000,
    });
  }, 20_000);

  it('닫히는 룸의 마지막 저장이 끝난 뒤에 새 룸이 밭을 읽음', async () => {
    const { owner, id, old, go } = await closing();
    let entered = false;
    const coming = join(owner, 'farm', id).then((j) => ((entered = true), j));
    await wait(300);
    expect(entered).toBe(false);
    go();
    const mine = await coming;
    expect(mine.room.roomId).not.toBe(old.room.roomId);
    expect(mine.core.farm.get('20,19')?.growth).toBe(2);
  }, 20_000);

  it('마지막 저장이 너무 오래 걸리면 안내하고, 끝나기 전에는 몇 번을 와도 옛 밭을 읽지 않음', async () => {
    const { owner, id, go } = await closing();
    const was = LEFTOVER_WAIT.ms;
    LEFTOVER_WAIT.ms = 80;
    try {
      for (let i = 0; i < 2; i++) {
        await expect(join(owner, 'farm', id)).rejects.toThrow('아직 저장하는 중');
        await vi.waitFor(async () => expect(await roomsOf('farm', id)).toHaveLength(0), {
          timeout: 5000,
        });
      }
    } finally {
      LEFTOVER_WAIT.ms = was;
    }
    go();
    const mine = await join(owner, 'farm', id);
    expect(mine.core.farm.get('20,19')?.growth).toBe(2);
  }, 20_000);
});
