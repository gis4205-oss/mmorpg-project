// 주민과 친해지기 (shared/src/residents.ts): 마을의 주민에게 하루 한 번 말 걸기 +10, 하트가 오르면 선물
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  RESIDENTS,
  RESIDENT_SCHEDULES,
  WANDER_RADIUS,
  nearestSpot,
  reachableFrom,
  spawnSpots,
  TALK_POINTS,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  requestDay,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type ResidentsMessage,
  type ResidentTalkMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2631;
const town = mapInfo('town');
const solip = RESIDENTS[0]!;

describe('주민과 친해지기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock,
      saveIntervalMs: 60_000,
      rand: () => 0.99, // 주민이 돌아다니지 않게
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('마을에 주민 4명, 말을 걸면 말풍선 + 하루 한 번 친밀도, 하트가 오르면 선물', async () => {
    const u = await t.makeUser('rs1');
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
        // 하트 1까지 5 남음
        residents: { [solip.id]: { points: 95, talkDay: -1, gifted: 0 } },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const s = {
      slots: [] as Inventory,
      talk: [] as ResidentTalkMessage[],
      bonds: null as ResidentsMessage | null,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => s.talk.push(m));
    room.onMessage(MESSAGE.residents, (m: ResidentsMessage) => (s.bonds = m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });

    // 서버 쪽 주민을 내 발밑으로 (자리가 무작위라서)
    const server = t.colyseus.getRoomById(room.roomId) as unknown as { state: MapState };
    const kinds: string[] = [];
    let solipId = '';
    server.state.spawns.forEach((sp, id) => {
      if (sp.kind !== 'resident') return;
      kinds.push(sp.item);
      if (sp.item === solip.id) {
        solipId = id;
        sp.x = town.spawn.tileX;
        sp.y = town.spawn.tileY - 1;
      }
    });
    expect(kinds.sort()).toEqual(RESIDENTS.map((r) => r.id).sort());

    room.send(MESSAGE.spawnHit, { id: solipId, slot: 0 });
    await vi.waitFor(() => expect(s.talk[0]?.text).toContain(solip.name));
    await vi.waitFor(() =>
      expect(countItem(s.slots, solip.gifts[0].itemId)).toBe(solip.gifts[0].quantity),
    );
    await vi.waitFor(() =>
      expect(s.bonds?.bonds[solip.id]).toEqual({
        points: 95 + TALK_POINTS,
        talkDay: requestDay(Date.now()),
        gifted: 1,
      }),
    );

    // 같은 날 다시: 말은 하지만 친밀도는 그대로
    await new Promise((r) => setTimeout(r, 300));
    room.send(MESSAGE.spawnHit, { id: solipId, slot: 0 });
    await vi.waitFor(() => expect(s.talk).toHaveLength(2));
    expect(s.bonds?.bonds[solip.id]?.points).toBe(95 + TALK_POINTS);

    await room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.residents?.[solip.id]?.gifted).toBe(1);
    });
  });

  it('하루 일과: 시간대가 바뀌면 그 자리로 한 칸씩 걸어가서 근처에 머묾', async () => {
    const u = await t.makeUser('rs-sched');
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    room.onMessage('*', () => {});
    const server = t.colyseus.getRoomById(room.roomId) as unknown as {
      wanderCritters(): void;
      state: MapState;
    };
    const reach = reachableFrom(spawnSpots('town'), { x: town.spawn.tileX, y: town.spawn.tileY });
    const bori = () => {
      let at: { x: number; y: number } | undefined;
      server.state.spawns.forEach((s) => {
        if (s.kind === 'resident' && s.item === 'bori') at = { x: s.x, y: s.y };
      });
      return at!;
    };
    const walkTo = (anchor: { x: number; y: number }) => {
      const target = nearestSpot(reach, anchor)!;
      const dist = () => Math.abs(bori().x - target.x) + Math.abs(bori().y - target.y);
      let steps = 0;
      while (dist() > WANDER_RADIUS && steps < 300) {
        const before = bori();
        server.wanderCritters();
        const after = bori();
        // 멀 때는 한 번에 한 칸씩만
        expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
        steps++;
      }
      return { dist: dist(), steps };
    };
    clock.setWeather('sunny');
    clock.setTime(12, 0); // 낮: 장터
    const day = walkTo(RESIDENT_SCHEDULES.bori!.day);
    expect(day.dist).toBeLessThanOrEqual(WANDER_RADIUS);
    clock.setTime(18, 0); // 저녁: 게시판
    const evening = walkTo(RESIDENT_SCHEDULES.bori!.evening);
    expect(evening.dist).toBeLessThanOrEqual(WANDER_RADIUS);
    expect(evening.steps).toBeGreaterThan(5); // 장터에서 게시판까지 실제로 걸어감
    // 도착하면 그 근처에만 (rand 0.99라 제자리)
    const here = bori();
    for (let i = 0; i < 10; i++) server.wanderCritters();
    expect(bori()).toEqual(here);
    await room.leave();
  });
});
