// 겨울 밤 별자리 보기: 등대언덕 등대 옆, 겨울 맑은 밤에만. 처음 본 별자리는 도감에, 다 보면 망원경 한 번
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  CONSTELLATIONS,
  MESSAGE,
  STACK_MAX,
  STAR_REWARD,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  tileCenter,
  tonightConstellation,
  type Collection,
  type NoticeMessage,
  type StargazeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2657;
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

describe('겨울 밤 별자리 보기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60_000);
  const lh = mapInfo('hill').points.lighthouse!;
  const NEAR = { map: 'hill', ...tileCenter({ tileX: lh.tileX, tileY: lh.tileY + 2 }) };
  const FAR = { map: 'hill', ...tileCenter(mapInfo('hill').spawn) };

  beforeAll(async () => {
    while (clock.time().season !== 'winter') clock.nextSeason();
    clock.setTime(22, 0);
    clock.setWeather('sunny');
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function seed(characterId: string, collection: Collection, full = false) {
    let inventory = emptyInventory();
    if (full) inventory = inventory.map(() => ({ itemId: 'wood', quantity: STACK_MAX }));
    await t.store.saveEconomy(
      characterId,
      {
        gold: 0,
        inventoryReady: true,
        inventory,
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
    const room: Room = await sdk.joinOrCreate('hill', {});
    const notices: string[] = [];
    const seen: StargazeMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.stargaze, (m: StargazeMessage) => seen.push(m));
    room.send(MESSAGE.hello, {});
    room.send(MESSAGE.inventory);
    await wait();
    const sim = () =>
      [...(t.colyseus.getRoomById(room.roomId) as unknown as RoomCore).sims.values()].find(
        (s) => s.client.sessionId === room.sessionId,
      )!;
    return { room, notices, seen, sim };
  }

  const tonight = () => tonightConstellation(clock.today(), clock.weather);

  it('등대에서 멀면 안 보이고, 등대 옆 맑은 겨울밤이면 오늘 밤 별자리를 도감에 (두 번째는 새로 아님)', async () => {
    const far = await t.makeUser('sg-far', FAR);
    const f = await join(far.token);
    f.room.send(MESSAGE.stargaze, {});
    await vi.waitFor(() => expect(f.notices.at(-1)).toContain('등대 옆'));
    expect(f.seen).toHaveLength(0);
    await f.room.leave();

    const u = await t.makeUser('sg-near', NEAR);
    const s = await join(u.token);
    s.room.send(MESSAGE.stargaze, {});
    await vi.waitFor(() => expect(s.seen).toHaveLength(1));
    expect(s.seen[0]).toEqual({ id: tonight().id, isNew: true, count: 1 });
    expect(s.sim().eco.collection?.stars?.[tonight().id]).toBeTypeOf('number');
    await wait(600);
    s.room.send(MESSAGE.stargaze, {});
    await vi.waitFor(() => expect(s.seen).toHaveLength(2));
    expect(s.seen[1]!.isNew).toBe(false);
    await s.room.leave();
    await wait();
    const saved = await t.store.loadEconomy(u.character.id);
    expect(saved.collection?.stars?.[tonight().id]).toBeTypeOf('number');
  });

  it('여섯 번째를 보면 망원경 한 번 (가방이 차 있으면 자리가 생긴 뒤 다시 보면)', async () => {
    const others = Object.fromEntries(
      CONSTELLATIONS.filter((c) => c.id !== tonight().id).map((c) => [c.id, 1]),
    );
    const u = await t.makeUser('sg-full', NEAR);
    await seed(u.character.id, { found: {}, rewarded: 0, filled: true, stars: others }, true);
    const s = await join(u.token);
    s.room.send(MESSAGE.stargaze, {});
    await vi.waitFor(() => expect(s.notices.join()).toContain('한 칸을 비우고'));
    expect(s.sim().eco.collection?.starsRewarded).toBeFalsy();
    // 한 칸 비움
    s.sim().eco.inventory[0] = null;
    await wait(600);
    s.room.send(MESSAGE.stargaze, {});
    await vi.waitFor(() => expect(s.notices.join()).toContain('선물로'));
    expect(s.sim().eco.inventory.filter((x) => x?.itemId === STAR_REWARD)).toHaveLength(1);
    expect(s.sim().eco.collection?.starsRewarded).toBe(true);
    // 또 봐도 다시 주지 않음
    await wait(600);
    s.room.send(MESSAGE.stargaze, {});
    await vi.waitFor(() => expect(s.seen.length).toBeGreaterThanOrEqual(3));
    expect(s.sim().eco.inventory.filter((x) => x?.itemId === STAR_REWARD)).toHaveLength(1);
    await s.room.leave();
    await wait();
    const saved = await t.store.loadEconomy(u.character.id);
    expect(saved.collection?.starsRewarded).toBe(true);
    expect(saved.inventory.filter((x) => x?.itemId === STAR_REWARD)).toHaveLength(1);
  });

  it('눈 오는 밤·낮에는 안 보임', async () => {
    const u = await t.makeUser('sg-snow', NEAR);
    const s = await join(u.token);
    clock.setWeather('snow');
    await wait();
    s.room.send(MESSAGE.stargaze, {});
    await vi.waitFor(() => expect(s.notices.at(-1)).toContain('구름'));
    clock.setWeather('sunny');
    clock.setTime(12, 0);
    await wait(600);
    s.room.send(MESSAGE.stargaze, {});
    await vi.waitFor(() => expect(s.notices.at(-1)).toContain('밤'));
    expect(s.seen).toHaveLength(0);
    clock.setTime(22, 0);
    await s.room.leave();
  });
});
