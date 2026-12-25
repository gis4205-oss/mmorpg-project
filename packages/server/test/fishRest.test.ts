// 낚시 쉬엄쉬엄: 물가마다 따로 세고, 다시 접속해도 이어지고, 알림은 단계마다 한 번 (shared fishRest.ts, fishRestBoard.ts)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client } from '@colyseus/sdk';
import {
  CATCH_TICK_MS,
  FISH_REST_MAX,
  FISH_REST_MS,
  FISH_REST_TEXT,
  MESSAGE,
  addItem,
  createCatch,
  emptyInventory,
  tileCenter,
  type CatchParams,
  type FishEndMessage,
  type FishStartMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { FishRestBoard } from '../src/fishRestBoard.ts';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { emptyEconomy } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
const PORT = 2697;
const AT_POND = { map: 'farm', ...tileCenter({ tileX: 31, tileY: 22 }) };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function play(p: CatchParams) {
  const g = createCatch(p);
  const toggles: number[] = [];
  let holding = false;
  while (!g.state.done) {
    const want = g.state.fish > g.state.barPos + p.bar / 2;
    if (want !== holding) {
      holding = want;
      toggles.push(g.state.tick);
    }
    g.step(holding);
  }
  return { toggles, ticks: g.state.tick };
}

describe('이어 낚은 수 (FishRestBoard)', () => {
  it('사람·물가마다 따로, 알림은 단계마다 한 번, 넉넉히 쉬면 다시', () => {
    let now = 0;
    const b = new FishRestBoard(() => now);
    for (let i = 0; i < 30; i++) b.caught('a', 'pond');
    expect(b.news('a', 'pond')).toBe(0);
    b.caught('a', 'pond');
    expect(b.news('a', 'pond')).toBe(1);
    expect(b.news('a', 'pond')).toBe(0);
    expect(b.of('a', 'sea')).toBe(0);
    expect(b.of('b', 'pond')).toBe(0);
    // 경계에서 조금 풀렸다 다시 쌓여도 또 알리지 않음
    now += FISH_REST_MS * 3;
    for (let i = 0; i < 4; i++) b.caught('a', 'pond');
    expect(b.news('a', 'pond')).toBe(0);
    for (let i = 0; i < 40; i++) b.caught('a', 'pond');
    expect(b.news('a', 'pond')).toBe(2);
    expect(b.news('a', 'pond')).toBe(0);
    now += FISH_REST_MS * FISH_REST_MAX;
    expect(b.of('a', 'pond')).toBe(0);
    for (let i = 0; i < 31; i++) b.caught('a', 'pond');
    expect(b.news('a', 'pond')).toBe(1);
  });
});

describe('낚시 쉬엄쉬엄', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  beforeAll(async () => {
    const clock = new WorldClock(Date.now() - 60 * 5000);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.5 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('잡으면 세고, 많이 쌓이면 입질이 늦고, 다시 접속해도 이어짐', async () => {
    const u = await t.makeUser('rest1', AT_POND);
    await t.store.saveEconomy(
      u.character.id,
      {
        ...emptyEconomy(),
        inventoryReady: true,
        inventory: addItem(emptyInventory(), 'fishing_rod', 1).inventory,
      },
      [],
    );
    const join = async () => {
      const sdk = new Client(t.url);
      sdk.auth.token = u.token;
      const room = await sdk.joinOrCreate('farm', { owner: u.account.id });
      const starts: FishStartMessage[] = [];
      const ends: FishEndMessage[] = [];
      const notices: string[] = [];
      room.onMessage('*', () => {});
      room.onMessage(MESSAGE.fishStart, (m: FishStartMessage) => starts.push(m));
      room.onMessage(MESSAGE.fishEnd, (m: FishEndMessage) => ends.push(m));
      room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
      await wait(100);
      const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
      return { room, starts, ends, notices, board: core.ctx.fishRest };
    };
    const a = await join();
    a.room.send(MESSAGE.fishCast, { slot: 0, x: 32, y: 22 });
    await vi.waitFor(() => expect(a.starts).toHaveLength(1));
    const start = a.starts[0]!;
    expect(start.biteMs).toBe(2000);
    // 놓치거나 던지기만 한 것은 세지 않음
    expect(a.board.of(u.character.id, 'pond')).toBe(0);
    const played = play(start);
    await wait(start.biteMs + played.ticks * CATCH_TICK_MS);
    a.room.send(MESSAGE.fishResult, { castId: start.castId, toggles: played.toggles });
    await vi.waitFor(() => expect(a.ends[0]?.caught).toBe(true));
    expect(a.board.of(u.character.id, 'pond')).toBeCloseTo(1, 1);

    for (let i = 0; i < 80; i++) a.board.caught(u.character.id, 'pond');
    await a.room.leave();
    const b = await join();
    b.room.send(MESSAGE.fishCast, { slot: 0, x: 32, y: 22 });
    await vi.waitFor(() => expect(b.starts).toHaveLength(1));
    expect(b.starts[0]!.biteMs).toBeGreaterThan(13_500);
    expect(b.starts[0]!.biteMs).toBeLessThanOrEqual(14_000);
    await vi.waitFor(() => expect(b.notices).toContain(FISH_REST_TEXT[2]));
    await b.room.leave();
  }, 30_000);
});
