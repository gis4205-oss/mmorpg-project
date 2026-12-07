// 처마 찻집 (shared teaStall.ts, server features/teaStall.ts): 비 오는 저녁 차 한 잔 — 골드 → 기력, 하루 한 번
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  TEA_ENERGY,
  TEA_PRICE,
  TEA_STALL,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type NoticeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2661;
/** 찻집 바로 아래 칸 */
const AT_STALL = tileCenter({ tileX: TEA_STALL.tileX, tileY: TEA_STALL.tileY + 1 });
const FAR = tileCenter({ tileX: TEA_STALL.tileX + 8, tileY: TEA_STALL.tileY + 4 });
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

describe('처마 찻집', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let clock: WorldClock;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000);
    clock.setTime(18, 0);
    clock.setWeather('rain');
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.5 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(at: { x: number; y: number }, gold = 100) {
    const u = await t.makeUser(`tea${++n}`, { map: 'town', ...at });
    await t.store.saveEconomy(
      u.character.id,
      {
        gold,
        inventoryReady: true,
        inventory: emptyInventory(),
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: gold, balance: gold }],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const notices: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    await wait(150);
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const me = server.state.players.get(room.sessionId)!;
    const sim = server.sims.get(room.sessionId)!;
    return { u, room, notices, me, sim };
  }
  const drink = async (room: Room) => {
    room.send(MESSAGE.drinkTea, { req: `t${++req}` });
    await wait();
  };

  it('비 오는 저녁 찻집 앞: 골드 −30, 기력 +15, 하루 한 잔 (저장됨)', async () => {
    const s = await join(AT_STALL);
    s.me.energy = 100;
    await drink(s.room);
    expect(s.sim.eco.gold).toBe(100 - TEA_PRICE);
    expect(s.me.energy).toBe(100 + TEA_ENERGY);
    expect(s.notices.at(-1)).toContain('보리차');
    // 같은 날 두 번째는 안 됨
    await drink(s.room);
    expect(s.notices.at(-1)).toContain('벌써');
    expect(s.sim.eco.gold).toBe(100 - TEA_PRICE);
    const id = s.sim.characterId;
    await s.room.leave();
    await wait(300);
    const saved = t.store.characters.get(id)!;
    expect(saved.teaDay).toBe(clock.time().absoluteDay);
    expect(saved.energy).toBe(100 + TEA_ENERGY);
    const eco = await t.store.loadEconomy(id);
    expect(eco.gold).toBe(100 - TEA_PRICE);
  });

  it('멀리서·맑은 날·낮·골드 부족·기력 가득이면 안 마심', async () => {
    const far = await join(FAR);
    far.me.energy = 50;
    await drink(far.room);
    expect(far.notices.at(-1)).toContain('가까이');
    await far.room.leave();

    const poor = await join(AT_STALL, TEA_PRICE - 1);
    poor.me.energy = 50;
    await drink(poor.room);
    expect(poor.notices.at(-1)).toContain('골드');
    poor.me.energy = poor.me.energyMax;
    poor.sim.eco.gold = 100;
    await drink(poor.room);
    expect(poor.notices.at(-1)).toContain('가득');
    poor.me.energy = 50;
    clock.setWeather('sunny');
    await drink(poor.room);
    expect(poor.notices.at(-1)).toContain('저녁');
    clock.setWeather('rain');
    clock.setTime(12, 0);
    await drink(poor.room);
    expect(poor.notices.at(-1)).toContain('저녁');
    clock.setTime(18, 0);
    expect(poor.sim.eco.gold).toBe(100);
    await poor.room.leave();
  });
});
