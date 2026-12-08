// 우산 산책 함께 걷기 (server features/walkTogether.ts, shared rainWalk.ts)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  RESIDENT_TOPICS,
  TALK_POINTS,
  WALK_TOGETHER_POINTS,
  emptyBag,
  emptyInventory,
  emptySkills,
  rainWalkStop,
  tileCenter,
  type NoticeMessage,
  type ResidentTalkMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import { wanderCritters } from '../src/rooms/features/spawns.ts';
import { tickWalkTogether, walkOf } from '../src/rooms/features/walkTogether.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2662;
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

describe('우산 산책 함께 걷기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let clock: WorldClock;
  let n = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000);
    clock.setTime(12, 0);
    clock.setWeather('rain');
    // 주민이 제자리에서 돌아다니지 않게
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(at: { x: number; y: number }) {
    const u = await t.makeUser(`walk${++n}`, { map: 'town', ...at });
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: emptyInventory(),
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const notices: string[] = [];
    const talk: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m.text));
    await wait(150);
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const me = server.state.players.get(room.sessionId)!;
    const sim = server.sims.get(room.sessionId)!;
    return { u, room, notices, talk, me, sim, server };
  }

  /** 서버 쪽 주민 (id·상태) */
  function resident(server: RoomCore, residentId: string) {
    let found: { id: string; s: { x: number; y: number } } | undefined;
    server.state.spawns.forEach((s, id) => {
      if (s.kind === 'resident' && s.item === residentId) found = { id, s };
    });
    return found!;
  }

  /** 주민을 지금 산책 자리에 두고, 나를 그 옆에 세워 말을 걺 */
  async function talkAtStand(s: Awaited<ReturnType<typeof join>>, residentId: string) {
    const stand = rainWalkStop(residentId, clock.time().hour, 'rain')!.stand;
    const r = resident(s.server, residentId);
    r.s.x = stand.x;
    r.s.y = stand.y;
    const c = tileCenter({ tileX: stand.x, tileY: stand.y });
    s.me.x = c.x;
    s.me.y = c.y;
    s.room.send(MESSAGE.spawnHit, { id: r.id, slot: 0 });
    await wait();
    return r;
  }

  it('산책 자리에서 말을 걸면 약속, 다음 시각에 곁에 붙어 따라가면 친밀도 +20 (하루 한 번, 저장)', async () => {
    clock.setTime(12, 0);
    const s = await join(tileCenter({ tileX: 12, tileY: 18 }));
    await talkAtStand(s, 'solip');
    expect(s.talk.at(-1)).toContain(RESIDENT_TOPICS.solip!.walkAsk!);
    expect(s.notices.some((x) => x.includes('13시에 다음 웅덩이까지'))).toBe(true);
    expect(walkOf(s.sim)?.residentId).toBe('solip');
    const before = s.sim.eco.residents!.solip!.points;
    expect(before).toBe(TALK_POINTS);
    // 출발 전엔 멀리 가도 괜찮음
    tickWalkTogether(s.server);
    expect(walkOf(s.sim)).toBeDefined();

    // 13시: 주민이 다음 웅덩이로 — 나는 한 걸음씩 곁에서
    clock.setTime(13, 0);
    const next = rainWalkStop('solip', 13, 'rain')!.stand;
    const r = resident(s.server, 'solip');
    for (let i = 0; i < 300 && walkOf(s.sim); i++) {
      wanderCritters(s.server);
      const c = tileCenter({ tileX: r.s.x, tileY: r.s.y });
      s.me.x = c.x;
      s.me.y = c.y;
      tickWalkTogether(s.server);
    }
    expect(Math.max(Math.abs(r.s.x - next.x), Math.abs(r.s.y - next.y))).toBeLessThanOrEqual(1);
    await wait();
    expect(s.sim.eco.residents!.solip!.points).toBe(before + WALK_TOGETHER_POINTS);
    expect(s.sim.eco.residents!.solip!.walkDay).toBe(clock.today());
    expect(s.talk.at(-1)).toContain(RESIDENT_TOPICS.solip!.walkThanks!);
    expect(s.notices.at(-1)).toContain(`+${WALK_TOGETHER_POINTS}`);

    // 같은 날 다시 말을 걸면 평소 산책 이야기 (약속 없음)
    await talkAtStand(s, 'solip');
    expect(s.talk.at(-1)).not.toContain(RESIDENT_TOPICS.solip!.walkAsk!);
    expect(walkOf(s.sim)).toBeUndefined();

    // 저장됨 (다시 접속해도 같은 날 또 받지 못함)
    const id = s.sim.characterId;
    await s.room.leave();
    await wait(400);
    const eco = await t.store.loadEconomy(id);
    expect(eco.residents?.solip?.walkDay).toBe(clock.today());
    expect(eco.residents?.solip?.points).toBe(before + WALK_TOGETHER_POINTS);
  });

  it('걸어가는 동안 멀어지면 헤어짐 (친밀도 없음), 16시대엔 약속하지 않음', async () => {
    clock.setTime(12, 0);
    const s = await join(tileCenter({ tileX: 44, tileY: 18 }));
    await talkAtStand(s, 'morak');
    expect(walkOf(s.sim)?.residentId).toBe('morak');
    const before = s.sim.eco.residents!.morak!.points;
    clock.setTime(13, 0);
    // 나는 제자리, 주민만 걸어감
    const r = resident(s.server, 'morak');
    for (let i = 0; i < 300 && walkOf(s.sim); i++) {
      wanderCritters(s.server);
      tickWalkTogether(s.server);
    }
    expect(walkOf(s.sim)).toBeUndefined();
    await wait();
    expect(s.notices.at(-1)).toContain('떨어졌어요');
    expect(s.sim.eco.residents!.morak!.points).toBe(before);
    expect(s.sim.eco.residents!.morak!.walkDay).toBeUndefined();

    // 다음 자리에서는 시작할 수 있지만, 16시대(다음 자리가 없음)엔 평소 이야기
    clock.setTime(16, 0);
    await talkAtStand(s, 'morak');
    expect(walkOf(s.sim)).toBeUndefined();
    expect(s.talk.at(-1)).not.toContain(RESIDENT_TOPICS.morak!.walkAsk!);
    void r;
    await s.room.leave();
  });

  it('비가 그치면 약속은 미뤄짐', async () => {
    clock.setTime(12, 0);
    clock.setWeather('rain');
    const s = await join(tileCenter({ tileX: 12, tileY: 18 }));
    await talkAtStand(s, 'solip');
    expect(walkOf(s.sim)).toBeDefined();
    clock.setWeather('sunny');
    s.server.state.weather = 'sunny';
    tickWalkTogether(s.server);
    expect(walkOf(s.sim)).toBeUndefined();
    await wait();
    expect(s.notices.at(-1)).toContain('미뤘어요');
    clock.setWeather('rain');
    s.server.state.weather = 'rain';
    await s.room.leave();
  });

  it('걷는 중에 다시 말을 걸어도 약속은 그대로, 제자리에 서 있으면 친밀도 없음', async () => {
    clock.setTime(12, 0);
    clock.setWeather('rain');
    s0: {
      const s = await join(tileCenter({ tileX: 12, tileY: 18 }));
      await talkAtStand(s, 'solip');
      const promise = walkOf(s.sim);
      expect(promise?.hour).toBe(12);
      clock.setTime(13, 0);
      tickWalkTogether(s.server); // 출발: 곁에 있음
      // 걷는 중 다시 말을 걸면 (13시 약속으로 바뀌지 않음)
      const r = resident(s.server, 'solip');
      const c = tileCenter({ tileX: r.s.x, tileY: r.s.y });
      s.me.x = c.x;
      s.me.y = c.y;
      s.room.send(MESSAGE.spawnHit, { id: r.id, slot: 0 });
      await wait();
      expect(walkOf(s.sim)?.hour).toBe(12);
      await s.room.leave();
      break s0;
    }
    // 제자리: 주민을 다음 자리 바로 옆으로 옮겨 도착시켜도, 나는 출발한 칸에서 움직이지 않았으면 없음
    clock.setTime(12, 0);
    const s = await join(tileCenter({ tileX: 12, tileY: 18 }));
    await talkAtStand(s, 'solip');
    const before = s.sim.eco.residents!.solip!.points;
    clock.setTime(13, 0);
    tickWalkTogether(s.server);
    const next = rainWalkStop('solip', 13, 'rain')!.stand;
    const r = resident(s.server, 'solip');
    // 내 곁(2칸 안)에 다음 자리가 있는 것처럼: 나를 다음 자리 2칸 옆에 두되 출발 칸은 그대로
    const w = walkOf(s.sim)!;
    w.from = { x: next.x + 2, y: next.y };
    const c = tileCenter({ tileX: next.x + 2, tileY: next.y });
    s.me.x = c.x;
    s.me.y = c.y;
    r.s.x = next.x;
    r.s.y = next.y;
    tickWalkTogether(s.server);
    expect(walkOf(s.sim)).toBeUndefined();
    expect(s.sim.eco.residents!.solip!.points).toBe(before);
    await wait();
    expect(s.notices.at(-1)).toContain('먼저 도착');
    await s.room.leave();
  });

  it('짧은 구간: 출발한 칸에서 딱 2칸 걸어 곁에 있으면 친밀도, 떠나면 약속이 끝남', async () => {
    clock.setTime(12, 0);
    clock.setWeather('rain');
    const s = await join(tileCenter({ tileX: 44, tileY: 18 }));
    await talkAtStand(s, 'morak');
    const before = s.sim.eco.residents!.morak!.points;
    clock.setTime(13, 0);
    tickWalkTogether(s.server); // 출발 (곁에 있음)
    const next = rainWalkStop('morak', 13, 'rain')!.stand;
    const w = walkOf(s.sim)!;
    w.from = { x: next.x + 3, y: next.y };
    const c = tileCenter({ tileX: next.x + 1, tileY: next.y });
    s.me.x = c.x;
    s.me.y = c.y;
    const r = resident(s.server, 'morak');
    r.s.x = next.x;
    r.s.y = next.y;
    tickWalkTogether(s.server);
    expect(walkOf(s.sim)).toBeUndefined();
    await wait();
    expect(s.sim.eco.residents!.morak!.points).toBe(before + WALK_TOGETHER_POINTS);
    await s.room.leave();

    // 다른 사람: 약속한 뒤 떠나면 약속은 바로 사라짐
    clock.setTime(12, 0);
    const s2 = await join(tileCenter({ tileX: 12, tileY: 18 }));
    await talkAtStand(s2, 'solip');
    expect(walkOf(s2.sim)).toBeDefined();
    await s2.room.leave();
    await wait();
    expect(walkOf(s2.sim)).toBeUndefined();
  });
});
