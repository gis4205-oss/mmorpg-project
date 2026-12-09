// 주민끼리 심부름 (shared residentRelay.ts): 부탁하는 주민에게 말 걸면 부탁 → 받을 주민에게 말 걸면 대답, 두 사람 +15
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  RELAY_POINTS,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  relayOfDay,
  requestDay,
  tileCenter,
  type NoticeMessage,
  type ResidentsMessage,
  type ResidentTalkMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2665;
const town = mapInfo('town');

describe('주민끼리 심부름', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  // 게임 07시 (주민이 모두 마을에 있게)
  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('부탁 → 전하기 → 두 주민 친밀도, 같은 날 다시 부탁하지 않음, 하트가 모자라면 평소 말', async () => {
    const day = requestDay(Date.now());
    const r = relayOfDay(day);
    const u = await t.makeUser('rl1', tileCenter(town.spawn));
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
        // 부탁하는 주민과 하트 1, 받을 주민과는 처음 (오늘 말 걸기 +10은 이미 받음 — 숫자를 똑똑히 보게)
        residents: {
          [r.from]: { points: 100, talkDay: day, gifted: 1, chats: [1] },
          [r.to]: { points: 0, talkDay: day, gifted: 0 },
        },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const talk: string[] = [];
    const notices: string[] = [];
    let bonds: ResidentsMessage | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m.text));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.residents, (m: ResidentsMessage) => (bonds = m));
    const server = t.colyseus.getRoomById(room.roomId) as unknown as { state: MapState };
    const say = async (resident: string) => {
      let spawnId = '';
      server.state.spawns.forEach((sp, id) => {
        if (sp.kind === 'resident' && sp.item === resident) {
          spawnId = id;
          sp.x = town.spawn.tileX;
          sp.y = town.spawn.tileY - 1;
        }
      });
      expect(spawnId, resident).not.toBe('');
      const n = talk.length;
      await new Promise((res) => setTimeout(res, 300));
      room.send(MESSAGE.spawnHit, { id: spawnId, slot: 0 });
      await vi.waitFor(() => expect(talk.length).toBe(n + 1));
      return talk[n]!;
    };
    const pts = (id: string) => (bonds as ResidentsMessage | null)?.bonds[id]?.points ?? Number.NaN;

    // 받을 주민에게 먼저 가면 평소 말
    expect(await say(r.to)).not.toContain(r.reply);
    expect(await say(r.from)).toContain(r.ask);
    expect(notices.some((n) => n.includes(r.carry))).toBe(true);
    // 다시 말을 걸어도 같은 부탁을 또 하지 않음
    expect(await say(r.from)).not.toContain(r.ask);
    expect(await say(r.to)).toContain(r.reply);
    await vi.waitFor(() => expect(pts(r.to)).toBe(RELAY_POINTS));
    expect(pts(r.from)).toBe(100 + RELAY_POINTS);
    expect(bonds!.bonds[r.from]).toMatchObject({ relay: day, relayDone: day });
    // 한 번만
    expect(await say(r.to)).not.toContain(r.reply);
    expect(await say(r.from)).not.toContain(r.ask);
    expect(pts(r.to)).toBe(RELAY_POINTS);
    await room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.residents?.[r.from]).toMatchObject({ relay: day, relayDone: day });
    });
  });

  it('부탁하는 주민과 하트가 모자라면 부탁하지 않음', async () => {
    const day = requestDay(Date.now());
    const r = relayOfDay(day);
    const u = await t.makeUser('rl2', tileCenter(town.spawn));
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const talk: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m.text));
    const server = t.colyseus.getRoomById(room.roomId) as unknown as { state: MapState };
    let spawnId = '';
    server.state.spawns.forEach((sp, id) => {
      if (sp.kind === 'resident' && sp.item === r.from) {
        spawnId = id;
        sp.x = town.spawn.tileX;
        sp.y = town.spawn.tileY - 1;
      }
    });
    room.send(MESSAGE.spawnHit, { id: spawnId, slot: 0 });
    await vi.waitFor(() => expect(talk).toHaveLength(1));
    expect(talk[0]).not.toContain(r.ask);
    await room.leave();
  });
});
