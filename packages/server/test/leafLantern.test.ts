// 등불나무 밤마실·잎등 띄우기 (shared leafLantern.ts): 잎등 밤 21시부터 광장 나무 2칸 안에서 하루 한 번,
// 기력·도감 기록·둘레 주민 친밀도, 네 번째면 너울 편지(잎등 줄) 한 번, 열두 번째면 잎등 벽지
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  DAYS_PER_SEASON,
  LANTERN_TREE_SPOT,
  LEAF_DAYS,
  LEAF_ENERGY,
  LEAF_GARLAND,
  LEAF_GARLAND_LETTER,
  LEAF_STYLE,
  MESSAGE,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type Collection,
  type LeafLanternMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import { LEAF_GARLAND_KEY } from '../src/rooms/features/leafLantern.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2669;
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));
const NEAR = {
  map: 'town',
  ...tileCenter({ tileX: LANTERN_TREE_SPOT.tileX + 1, tileY: LANTERN_TREE_SPOT.tileY + 1 }),
};
const FAR = {
  map: 'town',
  ...tileCenter({ tileX: LANTERN_TREE_SPOT.tileX + 6, tileY: LANTERN_TREE_SPOT.tileY + 4 }),
};

describe('잎등 띄우기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60_000);

  beforeAll(async () => {
    // 다음 잎등 날(7·14·21·28일) 밤 21시, 맑음
    while (!LEAF_DAYS.includes((clock.today() % DAYS_PER_SEASON) + 1)) clock.addDays(1);
    clock.setWeather('sunny');
    clock.setTime(21, 30);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function seed(characterId: string, collection: Collection) {
    await t.store.saveEconomy(
      characterId,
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
        collection,
      },
      [],
    );
  }

  async function join(token: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const notices: string[] = [];
    const seen: LeafLanternMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.leafLantern, (m: LeafLanternMessage) => seen.push(m));
    room.send(MESSAGE.hello, {});
    await wait();
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const sim = () => [...server.sims.values()].find((s) => s.client.sessionId === room.sessionId)!;
    return { room, notices, seen, sim, server };
  }

  it('나무에 등불이 없으면 못 띄움, 생기면 2칸 안에서 하루 한 번 (기력·기록·방송), 멀면 안 됨', async () => {
    const u = await t.makeUser('lf1', NEAR);
    await seed(u.character.id, { found: {}, rewarded: 0, filled: true });
    const s = await join(u.token);
    expect(s.server.state.leafNight).toBe(true);
    s.room.send(MESSAGE.leafLantern, {});
    await vi.waitFor(() => expect(s.notices.some((n) => n.includes('등불이 하나라도'))).toBe(true));
    // 누군가 마을 이야기를 마침 → 등불 하나
    await t.store.claimServerState('town-story:someone', true);
    s.server.ctx.lanterns.add();
    await vi.waitFor(() => expect(s.server.state.lanterns).toBe(1));
    const player = s.server.state.players.get(s.room.sessionId)!;
    player.energy = player.energyMax - 40;
    const before = player.energy;
    await wait(700);
    s.room.send(MESSAGE.leafLantern, {});
    await vi.waitFor(() => expect(s.seen).toHaveLength(1));
    expect(s.seen[0]!.tonight).toBe(1);
    expect(player.energy).toBe(before + LEAF_ENERGY);
    expect(s.sim().eco.collection?.leaf).toEqual({
      n: 1,
      first: clock.today(),
      day: clock.today(),
    });
    // 같은 날 두 번은 안 됨
    await wait(700);
    s.room.send(MESSAGE.leafLantern, {});
    await vi.waitFor(() => expect(s.notices.some((n) => n.includes('벌써'))).toBe(true));
    expect(s.seen).toHaveLength(1);
    await s.room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.leaf?.n).toBe(1);
    });
    // 먼 곳
    const far = await t.makeUser('lf2', FAR);
    await seed(far.character.id, { found: {}, rewarded: 0, filled: true });
    const f = await join(far.token);
    f.room.send(MESSAGE.leafLantern, {});
    await vi.waitFor(() => expect(f.notices.some((n) => n.includes('가까이에서'))).toBe(true));
    await f.room.leave();
  });

  it('네 번째면 너울 편지로 잎등 줄 한 번, 열두 번째면 잎등 벽지', async () => {
    const u = await t.makeUser('lf3', NEAR);
    await seed(u.character.id, {
      found: {},
      rewarded: 0,
      filled: true,
      leaf: { n: 11, first: 1, day: clock.today() - 7, garland: true },
    });
    // 잎등 줄 편지를 이미 받은 사람은 다시 받지 않음 — 받지 않은 사람으로
    const v = await t.makeUser('lf4', NEAR);
    await seed(v.character.id, {
      found: {},
      rewarded: 0,
      filled: true,
      leaf: { n: 3, first: 1, day: clock.today() - 7 },
    });
    const s = await join(u.token);
    s.room.send(MESSAGE.leafLantern, {});
    await vi.waitFor(() => expect(s.sim().eco.collection?.leaf?.n).toBe(12));
    await vi.waitFor(() => expect(s.sim().eco.house?.owned ?? []).toContain(LEAF_STYLE));
    await s.room.leave();
    const w = await join(v.token);
    w.room.send(MESSAGE.leafLantern, {});
    await vi.waitFor(() => expect(w.sim().eco.collection?.leaf?.garland).toBe(true));
    expect(await t.store.getServerState(LEAF_GARLAND_KEY(v.character.id))).toBeTruthy();
    const box = await t.store.listMail(v.character.id);
    const letters = box.filter((m) => m.text === LEAF_GARLAND_LETTER);
    expect(letters).toHaveLength(1);
    expect(letters[0]).toMatchObject({ itemId: LEAF_GARLAND, quantity: 1 });
    await w.room.leave();
  });

  it('잎등 밤 알림: 접속할 때 21시 전이면 예고, 21시가 되면 그 맵 사람에게 (모든 맵)', async () => {
    clock.setTime(20, 0);
    const u = await t.makeUser('lf9', FAR);
    await seed(u.character.id, { found: {}, rewarded: 0, filled: true });
    const s = await join(u.token);
    await vi.waitFor(() =>
      expect(s.notices.some((n) => n.includes('오늘 밤은 잎등 밤'))).toBe(true),
    );
    // 방이 20시를 한 번 본 뒤 21시로
    await wait(1300);
    clock.setTime(21, 1);
    await vi.waitFor(
      () => expect(s.notices.some((n) => n.includes('잎등 밤이 시작됐어요'))).toBe(true),
      {
        timeout: 4000,
      },
    );
    await s.room.leave();
    clock.setTime(21, 30);
  });
});
