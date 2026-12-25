// 숙련도 Lv10 두 번째 특기 (shared perks.ts): 고르기, 기력 아끼기, 씨앗·요리 덤, 미끼, 40분 덤
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  CATCH_TICK_MS,
  LEVEL_XP,
  MEAL_BOOST_MS,
  MESSAGE,
  TILE_SIZE,
  addItem,
  countItem,
  createCatch,
  emptyInventory,
  emptySkills,
  mapInfo,
  tileKey,
  type BoostsMessage,
  type CatchParams,
  type FishEndMessage,
  type FishStartMessage,
  type NoticeMessage,
  type Perks,
  type Skill,
  type SkillsMessage,
} from '@mmo/shared';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { spend } from '../src/rooms/features/residents.ts';
import { emptyEconomy } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
const PORT = 2696;
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));
const LV10 = LEVEL_XP[9]!;

/** 물고기를 따라가며 누르고 뗀 틱 (화면에서 사람이 하듯) */
function play(p: CatchParams) {
  const g = createCatch(p);
  const toggles: number[] = [];
  let holding = false;
  while (!g.state.done) {
    const want = g.state.fish > g.state.barPos + p.bar / 2;
    if (want !== holding) toggles.push(g.state.tick);
    holding = want;
    g.step(holding);
  }
  return { toggles, caught: g.state.done === 'caught', ticks: g.state.tick };
}

describe('숙련도 Lv10 특기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let roll = 0.99;
  let n = 0;

  beforeAll(async () => {
    // 낮 12시 (아침 덤이 섞이지 않게)
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 6 * 60 * 5000),
      rand: () => roll,
      saveIntervalMs: 60_000,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(
    perks: Perks,
    skill: Skill,
    items: [string, number][] = [],
    map = 'farm',
    at = { x: 12, y: 12 },
  ) {
    roll = 0.99;
    const u = await t.makeUser(`perkten${++n}`, {
      map: map as 'farm',
      x: (at.x + 0.5) * TILE_SIZE,
      y: (at.y + 0.5) * TILE_SIZE,
    });
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        ...emptyEconomy(),
        inventoryReady: true,
        inventory,
        skills: { ...emptySkills(), [skill]: LV10 },
        perks,
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, map === 'farm' ? { owner: u.account.id } : {});
    const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const s = {
      u,
      room,
      core,
      skills: null as SkillsMessage | null,
      boosts: null as BoostsMessage | null,
      notices: [] as string[],
      starts: [] as FishStartMessage[],
      ends: [] as FishEndMessage[],
      sim: () => core.sims.get(room.sessionId)!,
      player: () => core.state.players.get(room.sessionId)!,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.skills, (m: SkillsMessage) => (s.skills = m));
    room.onMessage(MESSAGE.boosts, (m: BoostsMessage) => (s.boosts = m));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.fishStart, (m: FishStartMessage) => s.starts.push(m));
    room.onMessage(MESSAGE.fishEnd, (m: FishEndMessage) => s.ends.push(m));
    room.send(MESSAGE.hello);
    room.send(MESSAGE.skills);
    await vi.waitFor(() => expect(s.skills).not.toBeNull());
    return s;
  }

  it('Lv5와 Lv10을 따로 고르고, 나갔다 와도 그대로', async () => {
    const s = await join({ farming5: 'bumper' }, 'farming');
    s.room.send(MESSAGE.skillPerk, { perk: 'keeneye' });
    await vi.waitFor(() => expect(s.notices.some((x) => x.includes('Lv10부터'))).toBe(true));
    s.room.send(MESSAGE.skillPerk, { perk: 'easytill' });
    const want = { farming5: 'bumper', farming10: 'easytill' };
    await vi.waitFor(() => expect(s.skills!.perks).toEqual(want));
    await vi.waitFor(() =>
      expect(s.notices.some((x) => x.includes('「가벼운 밭일」을'))).toBe(true),
    );
    s.room.send(MESSAGE.skillPerk, { perk: 'seedkeeper' });
    await vi.waitFor(() => expect(s.notices.some((x) => x.includes('이미'))).toBe(true));
    expect(s.skills!.perks).toEqual(want);
    await s.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(s.u.character.id)).perks).toEqual(want),
    );
  });

  it('기력: 고른 숙련도의 일만 절반은 안 듦', async () => {
    const s = await join({ farming10: 'easytill' }, 'farming');
    const p = s.player();
    const e = p.energy;
    roll = 0.49;
    spend(s.core, s.sim(), p, 'farming', 2);
    expect(p.energy).toBe(e);
    spend(s.core, s.sim(), p, 'foraging', 2);
    expect(p.energy).toBe(e - 2);
    roll = 0.5;
    spend(s.core, s.sim(), p, 'farming', 2);
    expect(p.energy).toBe(e - 4);
    await s.room.leave();
  });

  it('씨앗 갈무리: 거둘 때 씨앗 하나도 (특기가 없으면 안 나옴)', async () => {
    for (const has of [true, false]) {
      const s = await join(has ? { farming10: 'seedkeeper' } : {}, 'farming', [['sickle', 1]]);
      const at = { x: 12, y: 13 };
      const day = s.core.state.day;
      // 물을 거른 칸 (반짝 12%가 굴림보다 낮게)
      const crop = { crop: 'spinach', growth: 99, missed: 1 };
      const tile = { ...at, ...crop, wateredDay: -1, withered: false, day };
      s.core.farm.set(tileKey(at.x, at.y), tile);
      roll = 0.14;
      await wait(320);
      s.room.send(MESSAGE.useTool, { slot: 0, ...at });
      await vi.waitFor(() =>
        expect(countItem(s.sim().eco.inventory, 'spinach')).toBeGreaterThan(0),
      );
      expect(countItem(s.sim().eco.inventory, 'spinach_seed')).toBe(has ? 1 : 0);
      await s.room.leave();
    }
  });

  it('오래가는 온기: 요리 덤이 40분', async () => {
    const s = await join({ cooking10: 'lasting' }, 'cooking', [['baked_potato', 1]]);
    s.player().energy = 50;
    s.room.send(MESSAGE.eat, { slot: 0 });
    await vi.waitFor(() => expect(s.boosts?.meal?.itemId).toBe('baked_potato'));
    expect(s.boosts!.meal!.leftMs).toBeGreaterThan(MEAL_BOOST_MS * 2 - 5000);
    await vi.waitFor(() => expect(s.notices.some((x) => x.includes('(40분)'))).toBe(true));
    await s.room.leave();
  });

  it('넉넉한 솥: 요리에 덤, 만든 수만큼 따로 굴림', async () => {
    const s = await join({ cooking10: 'bigpot' }, 'cooking', [['potato', 3]]);
    const near = s.core.near.bind(s.core);
    s.core.near = (c, point) => point === 'stove' || near(c, point);
    roll = 0.1;
    s.room.send(MESSAGE.craft, { req: 'pot-1', recipeId: 'baked_potato', quantity: 3 });
    await vi.waitFor(() => expect(countItem(s.sim().eco.inventory, 'baked_potato')).toBe(6));
    await vi.waitFor(() =>
      expect(s.notices.some((x) => x.includes('6개를 만들었어요. (넉넉한 솥 +3)'))).toBe(true),
    );
    // 버터는 요리가 아니라 재료라 덤이 없음 (우유 하나에 버터 하나)
    s.sim().eco.inventory = addItem(s.sim().eco.inventory, 'milk', 2).inventory;
    s.room.send(MESSAGE.craft, { req: 'pot-2', recipeId: 'butter', quantity: 2 });
    await vi.waitFor(() => expect(countItem(s.sim().eco.inventory, 'milk')).toBe(0));
    expect(countItem(s.sim().eco.inventory, 'butter')).toBe(2);
    await s.room.leave();
  });

  /** 농장 연못 왼쪽 */
  const POND = { x: 31, y: 22 };
  const CAST = { slot: 0, x: 32, y: 22 };

  it('알뜰한 낚시꾼: 굴림에 따라 기력도 미끼도 그대로, 미끼 효과는 그대로 받음', async () => {
    const items: [string, number][] = [
      ['fishing_rod', 1],
      ['bait', 5],
    ];
    const s = await join({ fishing10: 'thrifty' }, 'fishing', items, 'farm', POND);
    const bait = () => countItem(s.sim().eco.inventory, 'bait');
    const e = s.player().energy;
    roll = 0.49;
    s.room.send(MESSAGE.fishCast, CAST);
    await vi.waitFor(() => expect(s.starts).toHaveLength(1));
    expect(s.starts[0]!.bait).toBe(true);
    expect([s.player().energy, bait()]).toEqual([e, 5]);
    roll = 0.5;
    s.sim().cast = null;
    await wait(320);
    s.room.send(MESSAGE.fishCast, CAST);
    await vi.waitFor(() => expect(s.starts).toHaveLength(2));
    expect(s.player().energy).toBeLessThan(e);
    expect(bait()).toBe(4);
    await s.room.leave();
    // 특기가 없으면 같은 굴림에도 늘 씀
    const no = await join({}, 'fishing', items, 'farm', POND);
    const e2 = no.player().energy;
    roll = 0.49;
    no.room.send(MESSAGE.fishCast, CAST);
    await vi.waitFor(() => expect(no.starts).toHaveLength(1));
    expect(no.player().energy).toBeLessThan(e2);
    expect(countItem(no.sim().eco.inventory, 'bait')).toBe(4);
    await no.room.leave();
  });

  it('겹입질: 던져서 낚으면 두 마리 (특기가 없으면 한 마리)', async () => {
    const run = async (perks: Perks) => {
      const s = await join(perks, 'fishing', [['fishing_rod', 1]], 'farm', POND);
      roll = 0.5;
      s.room.send(MESSAGE.fishCast, CAST);
      await vi.waitFor(() => expect(s.starts).toHaveLength(1));
      const start = s.starts[0]!;
      const played = play(start);
      expect(played.caught).toBe(true);
      return { s, start, played };
    };
    const two = [await run({ fishing10: 'pair' }), await run({})];
    await wait(Math.max(...two.map((x) => x.start.biteMs + x.played.ticks * CATCH_TICK_MS)));
    roll = 0.14;
    for (const { s, start, played } of two)
      s.room.send(MESSAGE.fishResult, { castId: start.castId, toggles: played.toggles });
    for (const [i, n] of [
      [0, 2],
      [1, 1],
    ] as const) {
      const { s } = two[i]!;
      await vi.waitFor(() => expect(s.ends).toHaveLength(1));
      expect(s.ends[0]!.caught).toBe(true);
      expect(countItem(s.sim().eco.inventory, s.ends[0]!.itemId!)).toBe(n);
      await vi.waitFor(() => expect(s.notices.some((x) => x.startsWith(`+${n} `))).toBe(true));
      expect(s.notices.some((x) => x.includes('겹입질'))).toBe(n === 2);
      await s.room.leave();
    }
  }, 30_000);

  it('밝은 눈: 채집할 때 희귀템 확률 두 배 (Lv10 희귀까지 약 1.6% → 3.2%)', async () => {
    const bush = mapInfo('forest').gather.find((p) => p.kind === 'bush')!;
    const at = { x: bush.tileX, y: bush.tileY };
    for (const has of [true, false]) {
      const s = await join(
        has ? { foraging10: 'keeneye' } : {},
        'foraging',
        [['hoe', 1]],
        'forest',
        at,
      );
      roll = 0.02;
      s.room.send(MESSAGE.gather, { pointId: bush.id, slot: 0 });
      await vi.waitFor(() =>
        expect(countItem(s.sim().eco.inventory, 'wild_berry')).toBeGreaterThan(0),
      );
      await wait(50);
      expect(s.notices.some((x) => x.startsWith('★ 희귀!'))).toBe(has);
      await s.room.leave();
    }
  });
});
