// DB가 대답하지 않을 때 입장이 매달리지 않음 (rooms/joinWait.ts)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client } from '@colyseus/sdk';
import { JOIN_WAIT, JOIN_WAIT_TEXT } from '../src/rooms/joinWait.ts';
import { bootTestServer } from './helpers.ts';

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
