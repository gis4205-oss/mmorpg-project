// 악기 연주 (shared instruments.ts, rooms/features/instruments.ts): 근처에만 들림, 차단, 빠르기, 합주 기력은 하루 한 번
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  ENSEMBLE_ENERGY,
  MESSAGE,
  NOTE_BURST,
  TILE_SIZE,
  addItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type NoteMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { EnsembleDay } from '../src/rooms/features/instruments.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2702;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;
type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));

it('합주 기력은 하루 한 번 (EnsembleDay)', () => {
  const d = new EnsembleDay();
  expect(d.has(3, 'a')).toBe(false);
  d.add(3, 'a');
  expect(d.has(3, 'a')).toBe(true);
  expect(d.has(3, 'b')).toBe(false);
  expect(d.has(4, 'a')).toBe(false);
  d.add(4, 'b');
  expect(d.has(3, 'a')).toBe(false);
});

describe('악기 연주', () => {
  let t: Booted;
  let n = 0;
  let skew = 0;
  const realNow = Date.now.bind(Date);

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000),
      saveIntervalMs: 60_000,
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    skew = 0;
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(item = 'ocarina') {
    const u = await t.makeUser(`inst${++n}`, {
      map: 'forest',
      ...tileCenter({ tileX: 3, tileY: 3 }),
    });
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 100,
        inventoryReady: true,
        inventory: addItem(emptyInventory(), item, 1).inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: 100, balance: 100 }],
    );
    return u;
  }

  interface Session {
    room: Room;
    notes: NoteMessage[];
    notices: NoticeMessage[];
  }
  async function join(u: User): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('forest', {});
    const s: Session = { room, notes: [], notices: [] };
    let ready = false;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.inventory, () => (ready = true));
    room.onMessage(MESSAGE.note, (m: NoteMessage) => s.notes.push(m));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.send(MESSAGE.hello);
    room.send(MESSAGE.inventory);
    await vi.waitFor(() => expect(ready).toBe(true));
    return s;
  }
  const core = (s: Session) => t.colyseus.getRoomById(s.room.roomId) as unknown as RoomCore;
  const player = (s: Session) => core(s).state.players.get(s.room.sessionId)!;
  const play = (s: Session, note: unknown = 0, slot: unknown = 0) =>
    s.room.send(MESSAGE.note, { slot, n: note });

  it('가까운 사람에게만 들리고 나에게는 되돌아오지 않음. 악기가 아니거나 이상한 음은 안 들림', async () => {
    const [a, b, c] = [
      await join(await user()),
      await join(await user('axe')),
      await join(await user('kalimba')),
    ];
    player(c).x += 60 * TILE_SIZE;
    play(a, 4);
    await wait();
    expect(b.notes).toEqual([{ session: a.room.sessionId, inst: 'ocarina', n: 4 }]);
    expect(a.notes).toHaveLength(0);
    expect(c.notes).toHaveLength(0);
    play(b, 1);
    for (const bad of [-1, 8, 1.5, 'x', null]) play(a, bad);
    play(a, 1, 5);
    play(a, 1, -1);
    a.room.send(MESSAGE.note, null);
    await wait();
    expect(a.notes).toHaveLength(0);
    expect(b.notes).toHaveLength(1);
    for (const s of [a, b, c]) await s.room.leave();
  }, 15_000);

  it('나를 차단한 사람에게는 안 들림, 너무 빨리 치면 넘친 음은 안 들림', async () => {
    const [a, b, c] = [
      await join(await user()),
      await join(await user()),
      await join(await user()),
    ];
    const now = realNow();
    vi.spyOn(Date, 'now').mockImplementation(() => now + skew);
    const idOf = (s: Session) => core(s).sims.get(s.room.sessionId)!.characterId;
    const [ida, idb] = [idOf(a), idOf(b)];
    const social = core(a).ctx.social;
    vi.spyOn(social, 'blocks').mockImplementation((x: string, y: string) => x === idb && y === ida);
    for (let i = 0; i < NOTE_BURST + 5; i++) play(a, i % 8);
    await wait();
    expect(c.notes).toHaveLength(NOTE_BURST);
    expect(b.notes).toHaveLength(0);
    for (const s of [a, b, c]) await s.room.leave();
  }, 15_000);

  it('가까이서 30초 함께 치면 기력, 하루 한 번. 혼자 치거나 떨어져 치면 없음', async () => {
    const [a, b] = [await join(await user()), await join(await user('ukulele'))];
    const now = realNow();
    vi.spyOn(Date, 'now').mockImplementation(() => now + skew);
    for (const s of [a, b]) player(s).energy = 50;
    const together = async (sec: number, who = [a, b]) => {
      for (let i = 0; i < sec; i++) {
        skew += 1000;
        for (const s of who) play(s, i % 8);
        await wait(25);
      }
      await wait(100);
    };
    await together(40, [a]);
    expect(player(a).energy).toBe(50);
    // 보이지만 합주 거리 밖
    player(b).x += 8 * TILE_SIZE;
    await together(40);
    expect(player(a).energy).toBe(50);
    player(b).x -= 8 * TILE_SIZE;
    await together(36);
    expect(player(a).energy).toBe(50 + ENSEMBLE_ENERGY);
    expect(player(b).energy).toBe(50 + ENSEMBLE_ENERGY);
    expect(a.notices.at(-1)!.text).toContain('함께 연주하니');
    await together(40);
    expect(player(a).energy).toBe(50 + ENSEMBLE_ENERGY);
    for (const s of [a, b]) await s.room.leave();
  }, 30_000);
});
