// 단짝이 내 섬에 놀러 오기·기념일 편지 (server features/palVisit.ts, shared residentVisit.ts)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  DAYS_PER_YEAR,
  LETTER_ROOM,
  MAIL_INBOX_MAX,
  MESSAGE,
  PAL_VISIT_DAYS,
  PAL_VISIT_MS,
  PAL_WALK_STEP_MS,
  VISIT_LINES,
  islandInfo,
  tileCenter,
  type MailboxMessage,
  type NoticeMessage,
  type PalProgress,
  type ResidentBonds,
  type ResidentTalkMessage,
} from '@mmo/shared';
import { emptyEconomy } from '../src/store.ts';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import { VISIT_WAIT_MS, cancelPalVisit, tickPalVisit } from '../src/rooms/features/palVisit.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2756;
const HERE = tileCenter(islandInfo(null).spawn);
const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));

describe('단짝이 놀러 오기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let clock: WorldClock;
  let n = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000);
    clock.setTime(10, 0);
    clock.setWeather('sunny');
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.4 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const pal = (o: Partial<PalProgress> = {}): ResidentBonds => ({
    solip: {
      points: 500,
      talkDay: 0,
      gifted: 5,
      chats: [1, 2, 3, 4, 5],
      pal: { n: 4, day: clock.today() - 3, c: 0, g: 1, pick: 'reed', ...o },
    },
  });

  async function user(residents: ResidentBonds) {
    const u = await t.makeUser(`vis${++n}`, { map: 'farm', ...HERE });
    await t.store.saveEconomy(
      u.character.id,
      { ...emptyEconomy(), inventoryReady: true, residents },
      [],
    );
    return u;
  }

  async function join(u: Awaited<ReturnType<typeof user>>, owner = u.account.id) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('farm', { owner });
    const talk: ResidentTalkMessage[] = [];
    const notices: string[] = [];
    const boxes: MailboxMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.mailbox, (m: MailboxMessage) => boxes.push(m));
    room.send(MESSAGE.hello);
    await wait(150);
    const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const sim = core.sims.get(room.sessionId)!;
    return { room, core, sim, talk, notices, boxes };
  }

  const guestOf = (core: RoomCore) => {
    let found: { id: string; x: number; y: number; item: string } | undefined;
    core.state.spawns.forEach((s, id) => {
      if (s.kind === 'resident') found = { id, x: s.x, y: s.y, item: s.item };
    });
    return found;
  };

  /** 시계를 손으로 (걸음마다 0.44초) */
  function clockwork(core: RoomCore) {
    let now = Date.now();
    tickPalVisit(core, now);
    now += VISIT_WAIT_MS;
    return {
      now: () => now,
      run: (ms: number) => {
        for (const until = now + ms; now < until; now += PAL_WALK_STEP_MS) tickPalVisit(core, now);
      },
    };
  }

  it('와서 인사하고, 둘러보며 말하고, 돌아감. 엿새 안에는 다시 오지 않음', async () => {
    clock.setTime(10, 0);
    const s = await join(await user(pal()));
    expect(guestOf(s.core)).toBeUndefined();
    const c = clockwork(s.core);
    c.run(500);
    const came = guestOf(s.core)!;
    expect(came.item).toBe('solip');
    expect(s.sim.eco.residents!.solip!.pal!.visit).toBe(clock.today());
    c.run(45_000);
    await wait();
    expect(s.notices.some((x) => x.includes('섬에 놀러 왔어요'))).toBe(true);
    expect(s.talk[0]!.text).toContain(VISIT_LINES.solip!.hello);
    expect(guestOf(s.core)).not.toMatchObject({ x: came.x, y: came.y });
    // 둘러보는 동안 말 걸기
    const at = guestOf(s.core)!;
    const me = s.core.state.players.get(s.room.sessionId)!;
    Object.assign(me, tileCenter({ tileX: at.x, tileY: at.y }));
    const before = s.talk.length;
    s.room.send(MESSAGE.spawnHit, { id: at.id, slot: 0 });
    await wait();
    expect(s.talk.length).toBe(before + 1);
    expect(s.talk.at(-1)!.chat).toBeUndefined();
    // 머무는 시간이 지나면 인사하고 돌아감
    c.run(PAL_VISIT_MS + 60_000);
    await wait();
    expect(guestOf(s.core)).toBeUndefined();
    expect([...s.talk.map((m) => m.text), ...s.notices].join()).toContain(VISIT_LINES.solip!.bye);
    c.run(30_000);
    expect(guestOf(s.core)).toBeUndefined();
    clock.addDays(PAL_VISIT_DAYS);
    clock.setTime(10, 0);
    clock.setWeather('sunny');
    await wait(1100);
    c.run(500);
    expect(guestOf(s.core)?.item).toBe('solip');
    await s.room.leave();
  });

  it('손님에게는 인사만 하고, 주인이 집에 다녀오면 이어지고, 떠나면 사라짐', async () => {
    clock.setTime(10, 0);
    const u = await user(pal());
    const s = await join(u);
    const pal2 = await user({});
    await t.store.addFriend(u.character.id, pal2.character.id);
    const g = await join(pal2, u.account.id);
    expect(g.core).toBe(s.core);
    const c = clockwork(s.core);
    c.run(14_000);
    await wait();
    expect(g.talk).toHaveLength(0);
    const at = guestOf(s.core)!;
    Object.assign(
      g.core.state.players.get(g.room.sessionId)!,
      tileCenter({ tileX: at.x, tileY: at.y }),
    );
    g.room.send(MESSAGE.spawnHit, { id: at.id, slot: 0 });
    await wait();
    expect(g.talk.at(-1)!.text).toContain(VISIT_LINES.solip!.guest);
    // 손님이 섬에서 하트 대화를 열거나 선물해서 친밀도를 올리지 못함
    g.sim.eco.residents = { solip: { points: 100, talkDay: 0, gifted: 1 } };
    g.sim.eco.inventory[0] = { itemId: 'mushroom', quantity: 2 };
    await wait(400);
    g.room.send(MESSAGE.spawnHit, { id: at.id, slot: 0, call: true });
    g.room.send(MESSAGE.residentGift, { id: at.id, slot: 0, itemId: 'mushroom' });
    await wait();
    expect(g.sim.openChat).toBeFalsy();
    expect(g.talk.every((m) => !m.chat)).toBe(true);
    expect(g.sim.eco.inventory[0]).toEqual({ itemId: 'mushroom', quantity: 2 });
    expect(g.sim.eco.residents!.solip!.points).toBe(100);

    // 떠나는 중에는 새로 오지 않음
    cancelPalVisit(s.core, s.sim, c.now());
    c.run(2_000);
    expect(guestOf(s.core)).toBeUndefined();
    await s.room.leave();
    await wait();
    const back = await join(u);
    expect(back.core).toBe(s.core);
    // 기다리지 않고 바로, 인사는 되풀이하지 않음
    tickPalVisit(back.core, c.now());
    expect(guestOf(back.core)?.item).toBe('solip');
    for (let i = 0, now = c.now(); i < 20; i++) tickPalVisit(back.core, (now += PAL_WALK_STEP_MS));
    await wait();
    expect(back.talk.some((m) => m.text.includes(VISIT_LINES.solip!.hello))).toBe(false);
    expect(back.notices.some((x) => x.includes('놀러 왔어요'))).toBe(false);
    await back.room.leave();
    await g.room.leave();
  });

  it('머무는 동안 꾸미기를 바꿔도 같은 말을 되풀이하지 않고 다음으로 감', async () => {
    clock.setTime(10, 0);
    const s = await join(await user(pal()));
    const c = clockwork(s.core);
    // 늘 곁에 있는 주인: 한 걸음마다 갈 수 있는 칸을 새로 만듦
    const me = s.core.state.players.get(s.room.sessionId)!;
    for (let i = 0; i < 260; i++) {
      const at = guestOf(s.core);
      if (at) Object.assign(me, tileCenter({ tileX: at.x, tileY: at.y }));
      if (i > 40) s.core.grid = { ...s.core.grid };
      c.run(PAL_WALK_STEP_MS);
    }
    await wait();
    const said = s.talk.map((m) => m.text);
    expect(said.length).toBeGreaterThan(1);
    expect(new Set(said).size).toBe(said.length);
    await s.room.leave();
  });

  it('비 오는 날·밤에는 오지 않음', async () => {
    const s = await join(await user(pal()));
    clock.setTime(20, 0);
    const c = clockwork(s.core);
    c.run(2_000);
    expect(guestOf(s.core)).toBeUndefined();
    clock.setTime(10, 0);
    clock.setWeather('rain');
    await wait(1100);
    c.run(2_000);
    expect(guestOf(s.core)).toBeUndefined();
    clock.setWeather('sunny');
    await s.room.leave();
  });

  it('기념일 편지: 한 해에 한 통, 다시 들어와도 또 오지 않음', async () => {
    const u = await user(pal({ day: clock.today() - DAYS_PER_YEAR }));
    const s = await join(u);
    const letters = async () =>
      (await t.store.listMail(u.character.id, false)).filter((m) => m.text.includes('비밀 자리'));
    await vi.waitFor(async () => expect(await letters()).toHaveLength(1));
    await vi.waitFor(() =>
      expect(s.notices.some((x) => x.includes('기념일 편지가 왔어요'))).toBe(true),
    );
    expect(s.sim.eco.residents!.solip!.pal!.year).toBe(1);
    // 저장이 안 된 채 다시 들어와도 (기록이 옛것이어도) 한 통
    s.sim.eco.residents = pal({ day: clock.today() - DAYS_PER_YEAR });
    s.room.send(MESSAGE.hello);
    await wait(200);
    expect(await letters()).toHaveLength(1);
    await s.room.leave();
  });

  it('기념일 편지와 안부 편지가 같은 날이어도 우편함에 남겨 둘 칸은 지킴', async () => {
    // 안부 편지가 오는 날 (사흘에 한 번)
    while (clock.today() % 3) clock.addDays(1);
    const u = await user(pal({ day: clock.today() - DAYS_PER_YEAR }));
    const full = MAIL_INBOX_MAX - LETTER_ROOM;
    await t.store.claimServerState(
      'test-fill',
      true,
      Array.from({ length: full - 1 }, () => ({
        toCharacterId: u.character.id,
        fromCharacterId: 'system',
        fromName: '시험',
        text: '채움',
        quantity: 0,
        gold: 0,
      })),
    );
    const s = await join(u);
    await wait(300);
    expect((await t.store.countMail(u.character.id)).total).toBe(full);
    await s.room.leave();
  });
});
