// DB가 대답하지 않을 때 입장이 매달리지 않음 (rooms/joinWait.ts)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client } from '@colyseus/sdk';
import { START_GOLD } from '@mmo/shared';
import { matchMaker } from 'colyseus';
import { JOIN_WAIT, JOIN_WAIT_TEXT } from '../src/rooms/joinWait.ts';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { farmHelpFor } from '../src/rooms/features/farmHelp.ts';
import { handleGift } from '../src/rooms/features/trade.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;

type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

const PORT = 2741;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** 놓아 줄 때까지 대답하지 않는 문 */
function gate() {
  let open = () => {};
  const opened = new Promise<void>((r) => (open = r));
  return { open, opened };
}

describe('입장을 기다려 주는 시간', () => {
  let t: Booted;
  const was = JOIN_WAIT.ms;
  let n = 0;
  const user = () => t.makeUser(`joinwait${++n}`);

  beforeAll(async () => {
    t = await bootTestServer(PORT);
  });
  afterAll(async () => {
    JOIN_WAIT.ms = was;
    await t.colyseus.shutdown();
  });

  const join = async (u: User) => {
    const c = new Client(t.url);
    c.auth.token = u.token;
    const room = await c.joinOrCreate('town', {});
    room.onMessage('*', () => {});
    return room;
  };
  /** 이 시간만 짧게 (다른 시험의 느린 입장까지 끊지 않게) */
  async function short<T>(fn: () => Promise<T>): Promise<T> {
    JOIN_WAIT.ms = 400;
    try {
      return await fn();
    } finally {
      JOIN_WAIT.ms = was;
    }
  }

  it('가방을 읽다 멈추면 까닭을 알려 주며 거절하고, 늦게 읽혀도 들어온 것이 되지 않음', async () => {
    const u = await user();
    const keep = await join(await user()); // 룸을 열어 둠
    const g = gate();
    const real = t.store.loadEconomy.bind(t.store);
    const spy = vi.spyOn(t.store, 'loadEconomy').mockImplementationOnce(async (id) => {
      await g.opened;
      return real(id);
    });
    await short(() => expect(join(u)).rejects.toThrow(JOIN_WAIT_TEXT));
    expect(spy).toHaveBeenCalled();
    const core = t.colyseus.getRoomById(keep.roomId) as unknown as { sims: Map<string, unknown> };
    expect(t.sessions.size).toBe(1);
    g.open();
    await wait(100);
    expect(core.sims.size).toBe(1);
    expect(t.sessions.size).toBe(1);
    spy.mockRestore();
    const again = await join(u);
    expect(core.sims.size).toBe(2);
    await again.leave();
    await keep.leave();
  });

  it.each(['town', 'farm'] as const)(
    '%s: 캐릭터를 읽다 멈춰 거절된 입장이 늦게 이어져도, 다시 들어온 접속을 밀어내지 않음',
    async (map) => {
      const u = await user();
      const owner = map === 'farm' ? await user() : null;
      if (owner) vi.spyOn(t.store, 'canVisitFarm').mockResolvedValue(true);
      const enter = async (who: User) => {
        const c = new Client(t.url);
        c.auth.token = who.token;
        const room = await c.joinOrCreate(map, owner ? { owner: owner.account.id } : {});
        room.onMessage('*', () => {});
        return room;
      };
      const keep = await enter(owner ?? (await user())); // 룸을 열어 둠
      const core = t.colyseus.getRoomById(keep.roomId) as unknown as {
        sims: Map<string, unknown>;
        state: { players: Map<string, unknown> };
      };
      const g = gate();
      const real = t.store.findCharacterByAccount.bind(t.store);
      const spy = vi.spyOn(t.store, 'findCharacterByAccount').mockImplementationOnce(async (id) => {
        await g.opened;
        return real(id);
      });
      await short(() => expect(enter(u)).rejects.toThrow(JOIN_WAIT_TEXT));
      const again = await enter(u);
      const left = vi.fn();
      again.onLeave(left);
      g.open();
      await wait(200);
      expect(left).not.toHaveBeenCalled();
      expect(t.sessions.isActive(u.account.id, again.sessionId)).toBe(true);
      expect(core.sims.size).toBe(2);
      expect(core.state.players.size).toBe(2);
      spy.mockRestore();
      await again.leave();
      await keep.leave();
      vi.restoreAllMocks();
    },
  );

  it('등록한 뒤 첫 저장이 멈춰도 손님 자리는 비고, 저장이 끝나기 전에는 다시 읽지 않음', async () => {
    const owner = await user();
    const u = await user();
    vi.spyOn(t.store, 'canVisitFarm').mockResolvedValue(true);
    const enter = async (who: User) => {
      const c = new Client(t.url);
      c.auth.token = who.token;
      const room = await c.joinOrCreate('farm', { owner: owner.account.id });
      room.onMessage('*', () => {});
      return room;
    };
    const keep = await enter(owner);
    const core = t.colyseus.getRoomById(keep.roomId) as unknown as {
      sims: Map<string, unknown>;
      entering: Map<string, unknown>;
      clients: unknown[];
    };
    const g = gate();
    const real = t.store.savePositions.bind(t.store);
    const save = vi.spyOn(t.store, 'savePositions').mockImplementationOnce(async (list) => {
      await g.opened;
      return real(list);
    });
    await short(() => expect(enter(u)).rejects.toThrow(JOIN_WAIT_TEXT));
    expect(save).toHaveBeenCalled();
    // 접속 기록은 하던 입장이 끝난 뒤에만 놓음
    let early = false;
    const release = t.sessions.release.bind(t.sessions);
    vi.spyOn(t.sessions, 'release').mockImplementation((acc, id) => {
      if (acc === u.account.id && core.entering.has(id) && core.sims.has(id)) early = true;
      release(acc, id);
    });
    expect(core.clients.length).toBe(1); // 자리는 비었고
    expect(t.sessions.size).toBe(2); // 접속 기록은 저장이 끝날 때까지
    const load = vi.spyOn(t.store, 'loadEconomy');
    await short(() => expect(enter(u)).rejects.toThrow(JOIN_WAIT_TEXT));
    expect(load).not.toHaveBeenCalled();
    g.open();
    await vi.waitFor(() => expect(t.sessions.size).toBe(1));
    await vi.waitFor(() => expect(core.sims.size).toBe(1));
    expect(core.entering.size).toBe(0);
    expect(early).toBe(false);
    const again = await enter(u);
    expect(t.sessions.isActive(u.account.id, again.sessionId)).toBe(true);
    // 처음 받는 골드는 한 번만
    expect((await t.store.loadEconomy(u.character.id)).gold).toBe(START_GOLD);
    await again.leave();
    await keep.leave();
    vi.restoreAllMocks();
  });

  it('첫 저장이 멈춘 접속이 있어도 방의 주기 저장은 되고, 덜 들어온 주인과는 밭일을 묶지 않음', async () => {
    const owner = await user();
    const guest = await user();
    vi.spyOn(t.store, 'canVisitFarm').mockResolvedValue(true);
    const enter = async (who: User) => {
      const c = new Client(t.url);
      c.auth.token = who.token;
      const room = await c.joinOrCreate('farm', { owner: owner.account.id });
      room.onMessage('*', () => {});
      return room;
    };
    const keep = await enter(guest);
    const core = t.colyseus.getRoomById(keep.roomId) as unknown as RoomCore;
    vi.spyOn(core.ctx.social, 'helps').mockReturnValue(true);
    const friend = core.sims.get(keep.sessionId)!;
    const g = gate();
    const real = t.store.savePositions.bind(t.store);
    const save = vi.spyOn(t.store, 'savePositions').mockImplementationOnce(async (list) => {
      await g.opened;
      return real(list);
    });
    await short(() => expect(enter(owner)).rejects.toThrow(JOIN_WAIT_TEXT));
    expect(core.sims.size).toBe(2); // 저장이 끝날 때까지 남아 있음
    expect(farmHelpFor(core, friend, 'sickle', undefined, true)).toBeTypeOf('string');
    const said = vi.spyOn(friend.client, 'send');
    const ownerId = [...core.sims.keys()].find((id) => id !== keep.sessionId)!;
    handleGift(core, friend.client, { req: 'gift-1', target: ownerId, slot: 0, quantity: 1 });
    expect(said).toHaveBeenLastCalledWith(
      'notice',
      expect.objectContaining({ text: '선물할 사람이 없어요.' }),
    );
    save.mockClear();
    core.farmDirty = true; // 그사이 밭이 바뀌었어도
    const done = vi.fn();
    void core.saveAll().then(done);
    await vi.waitFor(() => expect(done).toHaveBeenCalled());
    expect(save.mock.calls.flatMap(([list]) => list.map((p) => p.characterId))).toEqual([
      guest.character.id,
    ]);
    expect(core.farmDirty).toBe(true); // 잊지 않고 주인의 저장에 함께
    g.open();
    await vi.waitFor(() => expect(core.sims.size).toBe(1));
    expect(core.farmDirty).toBe(false);
    const back = await enter(owner);
    expect(farmHelpFor(core, friend, 'sickle', undefined, true)).toBe(
      core.sims.get(back.sessionId),
    );
    await back.leave();
    await keep.leave();
    vi.restoreAllMocks();
  });

  it('섬을 읽다 멈춰 룸이 닫혔으면 늦게 읽힌 옛 밭을 버림', async () => {
    const u = await user();
    const enter = async () => {
      const c = new Client(t.url);
      c.auth.token = u.token;
      const room = await c.joinOrCreate('farm', { owner: u.account.id });
      room.onMessage('*', () => {});
      return room;
    };
    // 하루 지난 밭이라 읽으면 저장할 것이 생김
    const old = { x: 5, y: 5, crop: null, growth: 0, wateredDay: -1, withered: false, day: 0 };
    t.store.farms.set(u.account.id, [old]);
    const g = gate();
    vi.spyOn(t.store, 'loadFarm').mockImplementationOnce(async () => {
      await g.opened;
      return [old];
    });
    const saved = vi.spyOn(t.store, 'saveFarm');
    let closed: { farm: Map<string, unknown> } | undefined;
    await short(async () => {
      const refused = expect(enter()).rejects.toThrow(JOIN_WAIT_TEXT);
      await vi.waitFor(async () => {
        const [listing] = await matchMaker.query({ name: 'farm' });
        closed = matchMaker.getLocalRoomById(listing!.roomId) as unknown as typeof closed;
        expect(closed).toBeTruthy();
      });
      await refused;
    });
    const again = await enter();
    const core = t.colyseus.getRoomById(again.roomId) as unknown as { farm: Map<string, unknown> };
    expect(core.farm.size).toBe(1);
    await again.leave();
    t.store.farms.set(u.account.id, []); // 그 뒤로 바뀐 밭
    saved.mockClear();
    g.open();
    await wait(300);
    expect(saved).not.toHaveBeenCalled();
    expect(await t.store.loadFarm(u.account.id)).toEqual([]);
    expect(closed!.farm.size).toBe(0);
    vi.restoreAllMocks();
  });

  it('계정을 확인하다 멈춰도 거절', async () => {
    const u = await user();
    const g = gate();
    const real = t.store.findAccount.bind(t.store);
    const spy = vi.spyOn(t.store, 'findAccount').mockImplementationOnce(async (id) => {
      await g.opened;
      return real(id);
    });
    await short(() => expect(join(u)).rejects.toThrow(JOIN_WAIT_TEXT));
    g.open();
    spy.mockRestore();
    await (await join(u)).leave();
  });

  it('앞 접속의 저장이 멈추면 새 접속은 거절하되, 저장이 끝나기 전에는 누구도 옛 값을 읽지 않음', async () => {
    const u = await user();
    const first = await join(u);
    const closed = new Promise<number>((r) => first.onLeave((code) => r(code)));
    const g = gate();
    const core = t.colyseus.getRoomById(first.roomId) as unknown as {
      savePlayers(ids: string[], o?: unknown): Promise<void>;
    };
    const real = core.savePlayers.bind(core);
    const save = vi.spyOn(core, 'savePlayers').mockImplementationOnce(async (ids, o) => {
      await g.opened;
      return real(ids, o);
    });
    const load = vi.spyOn(t.store, 'loadEconomy');
    await short(() => expect(join(u)).rejects.toThrow(JOIN_WAIT_TEXT));
    await short(() => expect(join(u)).rejects.toThrow(JOIN_WAIT_TEXT));
    expect(load).not.toHaveBeenCalled();
    g.open();
    await closed;
    save.mockRestore();
    load.mockRestore();
    const again = await join(u);
    expect(t.sessions.isActive(u.account.id, again.sessionId)).toBe(true);
    await again.leave();
  });
});
