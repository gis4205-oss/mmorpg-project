// 처마 찻집 (shared teaStall.ts, server features/teaStall.ts): 비 오는 저녁 차 한 잔 — 골드 → 기력, 하루 한 번
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  EAVES_BENCH,
  FIRE_WARM_DAILY,
  FIRE_WARM_ENERGY,
  FIRE_WARM_EVERY_MS,
  MESSAGE,
  SEASONS,
  SEASON_TEAS,
  STACK_MAX,
  TEA_ENERGY,
  TEA_STAMP_REWARD,
  countItem,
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
import { restUnderEaves } from '../src/rooms/features/teaStall.ts';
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
    return { u, room, notices, me, sim, server };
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
    expect(s.notices.at(-1)).toContain(SEASON_TEAS[clock.time().season].name);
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

  it('단골 수첩: 계절 첫 잔마다 도장, 네 도장이면 작은 찻상 한 번 (가방이 차면 비운 뒤 다시 골라 받음, 저장됨)', async () => {
    const s = await join(AT_STALL);
    const season = clock.time().season;
    s.me.energy = 50;
    await drink(s.room);
    expect(s.sim.eco.collection?.teas).toEqual([season]);
    expect(s.notices.some((x) => x.includes('도장') && x.includes('1/4'))).toBe(true);
    // 다른 세 계절은 이미 찍은 것으로 하고, 가방을 꽉 채운 채 다음 날 이 계절 차를 또 마셔도 도장은 그대로
    s.sim.eco.collection!.teas = [...SEASONS];
    s.sim.eco.inventory = s.sim.eco.inventory.map(() => ({ itemId: 'wood', quantity: STACK_MAX }));
    s.sim.teaDay = -1;
    await drink(s.room);
    expect(s.notices.some((x) => x.includes('가방에 한 칸'))).toBe(true);
    expect(s.sim.eco.collection!.teaRewarded).toBeUndefined();
    // 다른 날 한 칸 비우고 다시 고르면: 차를 사지 않고 찻상만 (무료, 그날 차는 그대로 마실 수 있음)
    s.sim.teaDay = -1;
    s.sim.eco.inventory[0] = null;
    const gold = s.sim.eco.gold;
    await drink(s.room);
    expect(countItem(s.sim.eco.inventory, TEA_STAMP_REWARD)).toBe(1);
    expect(s.sim.eco.collection!.teaRewarded).toBe(true);
    expect(s.sim.eco.gold).toBe(gold);
    expect(s.sim.teaDay).toBe(-1);
    // 받기를 한 번 더 눌러도 (창이 늦게 닫혀) 차 값을 내지 않고 끝
    s.room.send(MESSAGE.drinkTea, { req: `t${++req}`, claim: true });
    await wait();
    expect(s.sim.eco.gold).toBe(gold);
    expect(s.sim.teaDay).toBe(-1);
    expect(s.notices.at(-1)).toContain('벌써 받았어요');
    // 그 뒤엔 보통 차 한 잔 (두 번 받지 않음)
    await drink(s.room);
    expect(countItem(s.sim.eco.inventory, TEA_STAMP_REWARD)).toBe(1);
    expect(s.sim.eco.gold).toBe(gold - TEA_PRICE);
    // 오늘 이미 마셨으면 안내
    await drink(s.room);
    expect(s.notices.at(-1)).toContain('벌써');
    const id = s.sim.characterId;
    await s.room.leave();
    await wait(300);
    const eco = await t.store.loadEconomy(id);
    expect(eco.collection?.teas).toEqual([...SEASONS]);
    expect(eco.collection?.teaRewarded).toBe(true);
    expect(countItem(eco.inventory, TEA_STAMP_REWARD)).toBe(1);
  });

  it('네 번째 도장을 찍는 잔에 바로 찻상', async () => {
    const s = await join(AT_STALL);
    const season = clock.time().season;
    s.me.energy = 50;
    s.sim.eco.collection = {
      ...(s.sim.eco.collection ?? { found: {}, rewarded: 0, filled: false }),
      teas: SEASONS.filter((x) => x !== season),
    };
    await drink(s.room);
    expect(s.sim.eco.collection!.teas).toEqual([...SEASONS]);
    expect(countItem(s.sim.eco.inventory, TEA_STAMP_REWARD)).toBe(1);
    expect(s.notices.at(-1)).toContain('작은 찻상');
    await s.room.leave();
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

  it('처마 밑 빈 의자: 가까운 의자로 옮겨 앉고, 쉬며 기력 (모닥불과 하루 한도를 함께), 모임이 끝나면 일어남', async () => {
    const a = await join(AT_STALL);
    const b = await join(AT_STALL);
    a.me.energy = 50;
    // 앉기 전에 밀려 있던 이동 입력은 버려지고 그 차례까지 처리한 것으로 (의자에서 바로 일어나지 않게)
    a.sim.queue.push({ seq: 77, input: 1 } as (typeof a.sim.queue)[number]);
    a.room.send(MESSAGE.sitEaves, {});
    await wait();
    expect(a.me.seated).toBe(true);
    expect(a.me.facing).toBe('down');
    expect(a.sim.queue.length).toBe(0);
    expect(a.me.seq).toBe(77);
    const bench0 = tileCenter({ tileX: 19, tileY: 11 });
    expect({ x: a.me.x, y: a.me.y }).toEqual(bench0);
    // 둘째는 그다음 가까운 의자
    b.room.send(MESSAGE.sitEaves, {});
    await wait();
    expect(b.me.seated).toBe(true);
    expect(b.me.x).toBe(tileCenter({ tileX: 18, tileY: 11 }).x);
    // 쉼: 25초마다 +5, 모닥불 온기와 같은 하루 한도
    const room = a.server;
    let now = Date.now() + 1000;
    restUnderEaves(room, now);
    a.sim.fireDay = clock.time().absoluteDay;
    a.sim.fireWarmth = FIRE_WARM_DAILY - FIRE_WARM_ENERGY - 1;
    now += FIRE_WARM_EVERY_MS;
    restUnderEaves(room, now);
    expect(a.me.energy).toBe(50 + FIRE_WARM_ENERGY);
    now += FIRE_WARM_EVERY_MS;
    restUnderEaves(room, now);
    expect(a.me.energy).toBe(50 + FIRE_WARM_ENERGY + 1);
    now += FIRE_WARM_EVERY_MS;
    restUnderEaves(room, now);
    expect(a.me.energy).toBe(50 + FIRE_WARM_ENERGY + 1);
    expect(a.sim.fireWarmth).toBe(FIRE_WARM_DAILY);
    // 의자 둘이 다 차면 셋째는 못 앉음, 잡화점 벽 뒤에서도 못 앉음
    const c = await join(AT_STALL);
    c.room.send(MESSAGE.sitEaves, {});
    await wait();
    expect(c.me.seated).toBe(false);
    expect(c.notices.at(-1)).toContain('빈 의자');
    const d = await join(tileCenter({ tileX: 21, tileY: 9 }));
    d.room.send(MESSAGE.sitEaves, {});
    await wait();
    expect(d.me.seated).toBe(false);
    expect(d.notices.at(-1)).toContain('찻집 앞');
    // 맑아지면 모임이 끝나 모두 일어남
    clock.setWeather('sunny');
    restUnderEaves(room, now + 1000);
    await wait();
    expect(a.me.seated).toBe(false);
    expect(b.me.seated).toBe(false);
    expect(a.notices.at(-1)).toContain('끝났어요');
    // 맑은 날엔 못 앉음
    a.room.send(MESSAGE.sitEaves, {});
    await wait();
    expect(a.me.seated).toBe(false);
    expect(a.notices.at(-1)).toContain('저녁');
    clock.setWeather('rain');
    expect(EAVES_BENCH.length).toBe(2);
    for (const s of [a, b, c, d]) await s.room.leave();
  });
});
