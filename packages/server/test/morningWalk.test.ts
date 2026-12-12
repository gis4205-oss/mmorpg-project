// 아침 인사 산책 (shared morningWalk.ts): 맑은 아침 그날의 주민 곁에서 손 흔들기 → 오늘 마을 소식·친밀도 +5 (하루 한 번)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  MORNING_HI_POINTS,
  emptyBag,
  emptyInventory,
  emptySkills,
  morningWalkStop,
  morningWalker,
  tileCenter,
  type NoticeMessage,
  type ResidentTalkMessage,
} from '@mmo/shared';
import type { MapState, RoomCore } from '../src/rooms/MapRoom.ts';
import type { Sim } from '../src/rooms/roomTypes.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2672;

describe('아침 인사 산책', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    clock.setWeather('sunny');
    clock.setTime(7, 0);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('곁(3칸 안)에서 손 흔들면 소식·친밀도, 같은 날 두 번째·멀리서·다른 이모트는 없음', async () => {
    const day = clock.today();
    const walker = morningWalker(day);
    const stop = morningWalkStop(walker, 7, 'sunny', day)!;
    expect(stop).toBeDefined();
    const u = await t.makeUser('mw1', {
      map: 'town',
      ...tileCenter({ tileX: stop.x + 2, tileY: stop.y }),
    });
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
    const talk: ResidentTalkMessage[] = [];
    const notices: NoticeMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m));
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, () => resolve());
      room.send(MESSAGE.inventory);
    });
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore & {
      state: MapState;
      sims: Map<string, Sim>;
    };
    // 산책하는 주민을 산책 자리에 (돌아다니지 않게 rand 0.99)
    const place = (x: number) =>
      server.state.spawns.forEach((s) => {
        if (s.kind === 'resident' && s.item === walker) {
          s.x = x;
          s.y = stop.y;
        }
      });
    const sim = () => server.sims.get(room.sessionId)!;
    const hiNotices = () => notices.filter((n) => n.text.includes('아침 인사'));

    // 멀리서(5칸)는 없음
    place(stop.x - 3);
    room.send(MESSAGE.emote, { id: 'wave' });
    await new Promise((r) => setTimeout(r, 300));
    expect(hiNotices()).toHaveLength(0);
    // 곁에서 다른 이모트는 없음
    place(stop.x);
    await new Promise((r) => setTimeout(r, 1100));
    room.send(MESSAGE.emote, { id: 'heart' });
    await new Promise((r) => setTimeout(r, 300));
    expect(hiNotices()).toHaveLength(0);
    // 손 흔들기 → 인사
    await new Promise((r) => setTimeout(r, 1100));
    room.send(MESSAGE.emote, { id: 'wave' });
    await vi.waitFor(() => expect(hiNotices()).toHaveLength(1));
    expect(talk.at(-1)!.text).toContain('오늘');
    expect(talk.at(-1)!.text).toContain('내일');
    const bond = sim().eco.residents![walker]!;
    expect(bond.hiDay).toBe(day);
    expect(bond.points).toBe(MORNING_HI_POINTS);
    // 같은 날 또 손 흔들면 조용히
    await new Promise((r) => setTimeout(r, 1100));
    room.send(MESSAGE.emote, { id: 'wave' });
    await new Promise((r) => setTimeout(r, 300));
    expect(hiNotices()).toHaveLength(1);
    expect(sim().eco.residents![walker]!.points).toBe(MORNING_HI_POINTS);
    // 저장에도 (다시 접속해 같은 날 또 받지 않게)
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.residents?.[walker]?.hiDay).toBe(day);
    });
    await room.leave();
  }, 20_000);
});
