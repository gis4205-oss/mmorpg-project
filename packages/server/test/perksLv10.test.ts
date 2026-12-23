// 숙련도 Lv10 두 번째 특기 (shared perks.ts): 고르기, 기력 아끼기, 씨앗·요리 덤, 미끼, 30분 덤
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  LEVEL_XP,
  MEAL_BOOST_MS,
  MESSAGE,
  TILE_SIZE,
  addItem,
  countItem,
  emptyInventory,
  emptySkills,
  tileKey,
  type BoostsMessage,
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

  async function join(perks: Perks, skill: Skill, items: [string, number][] = [], map = 'farm') {
    roll = 0.99;
    const at = { x: 12, y: 12 };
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
      sim: () => core.sims.get(room.sessionId)!,
      player: () => core.state.players.get(room.sessionId)!,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.skills, (m: SkillsMessage) => (s.skills = m));
    room.onMessage(MESSAGE.boosts, (m: BoostsMessage) => (s.boosts = m));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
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
      const tile = { ...at, crop: 'spinach', growth: 99, wateredDay: -1, withered: false, day };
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

  it('오래가는 온기: 요리 덤이 30분', async () => {
    const s = await join({ cooking10: 'lasting' }, 'cooking', [['baked_potato', 1]]);
    s.player().energy = 50;
    s.room.send(MESSAGE.eat, { slot: 0 });
    await vi.waitFor(() => expect(s.boosts?.meal?.itemId).toBe('baked_potato'));
    expect(s.boosts!.meal!.leftMs).toBeGreaterThan(MEAL_BOOST_MS * 1.5 - 5000);
    await vi.waitFor(() => expect(s.notices.some((x) => x.includes('(30분)'))).toBe(true));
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
    await s.room.leave();
  });
});
