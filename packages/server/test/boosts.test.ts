// 오늘의 작은 운·음식 덤 (shared boosts.ts, mealBoard.ts, rooms/features/boosts.ts):
// 접속하면 지금 덤을 받고, 요리를 먹으면 20분 덤, 가득해도 덤이 없으면 먹음, 다시 들어와도 이어짐, 수확·채집·낚시에 더해짐
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  BOOST_BONUS,
  ENERGY_MAX,
  MEAL_BOOST_MS,
  MESSAGE,
  REAL_MS_PER_GAME_MINUTE,
  addItem,
  barSize,
  countItem,
  cropById,
  dayLuck,
  emptyInventory,
  emptySkills,
  itemById,
  tileCenter,
  type BoostKind,
  type BoostsMessage,
  type FishStartMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { MealBoard } from '../src/mealBoard.ts';
import type { createMapRoom, MapState } from '../src/rooms/MapRoom.ts';
import { boostFor } from '../src/rooms/features/boosts.ts';
import { emptyEconomy } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

const PORT = 2690;
const FIELD = { tileX: 20, tileY: 19 };
const GAME_DAY_MS = 24 * 60 * REAL_MS_PER_GAME_MINUTE;
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));
/** 첫 나흘(봄) 가운데 그 운인 날 */
const dayOf = (id: string) => [0, 1, 2, 3].find((d) => dayLuck(d).id === id)!;

describe('음식 덤 기억', () => {
  it('20분 뒤 끝나고, 새로 먹으면 바뀜', () => {
    let now = 1000;
    const b = new MealBoard(() => now);
    expect(b.of('a')).toBeNull();
    b.eat('a', 'grilled_fish', 'fishing');
    now += MEAL_BOOST_MS - 1;
    expect(b.of('a')?.kind).toBe('fishing');
    expect(b.left(b.of('a')!)).toBe(1);
    b.eat('a', 'baked_potato', 'farming');
    now += 1;
    expect(b.of('a')?.kind).toBe('farming');
    now += MEAL_BOOST_MS;
    expect(b.of('a')).toBeNull();
    expect(b.of('b')).toBeNull();
  });
});

describe('오늘의 작은 운·음식 덤', () => {
  let t: Booted;
  let n = 0;
  /** 다음 난수 (수확·채집 2개 판정) */
  let roll = 0.99;

  beforeAll(async () => {
    // 느긋한 날 12:00 (아침 식사 시간이 지남) — 음식 덤만 봄
    t = await bootTestServer(PORT, {
      clock: new WorldClock(
        Date.now() - dayOf('calm') * GAME_DAY_MS - 6 * 60 * REAL_MS_PER_GAME_MINUTE,
      ),
      saveIntervalMs: 60_000,
      rand: () => roll,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(items: [string, number][], energy = ENERGY_MAX) {
    const u = await t.makeUser(`boost${++n}`, { map: 'farm', ...tileCenter(FIELD) });
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      { ...emptyEconomy(), inventoryReady: true, inventory, skills: emptySkills() },
      [],
    );
    return { u, energy };
  }

  async function join({ u, energy }: { u: User; energy: number }) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('farm', { owner: u.account.id });
    const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const s = {
      room,
      core,
      notices: [] as string[],
      boosts: [] as BoostsMessage[],
      slots: [] as Inventory,
      me: () => (core.state as MapState).players.get(room.sessionId)!,
      sim: () => core.sims.get(room.sessionId)!,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.boosts, (m: BoostsMessage) => s.boosts.push(m));
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => (s.slots = m.slots));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.send(MESSAGE.inventory);
    room.send(MESSAGE.hello);
    await vi.waitFor(() => {
      expect(s.boosts.length).toBeGreaterThan(0);
      expect(s.slots.length).toBeGreaterThan(0);
    });
    s.me().energy = energy;
    return s;
  }
  type Session = Awaited<ReturnType<typeof join>>;
  const eat = async (s: Session, id: string) => {
    s.room.send(MESSAGE.eat, { slot: s.slots.findIndex((x) => x?.itemId === id) });
    await wait();
  };

  it('접속하면 지금 덤을 받음 (느긋한 날은 운 없음, 알림도 없음)', async () => {
    const s = await join(await user([]));
    expect(s.boosts.at(-1)).toEqual({ luck: null, meal: null });
    expect(s.notices.some((x) => x.startsWith('오늘은 '))).toBe(false);
    await s.room.leave();
  });

  it('가득해도 덤을 받으러 먹고, 같은 덤이 있으면 배부름. 다시 들어와도 이어짐', async () => {
    const who = await user([
      ['grilled_fish', 3],
      ['apple_pie', 1],
      ['tteokguk', 1],
    ]);
    const s = await join(who);
    // 다시 구하기 어려운 귀속 음식은 가득하면 안 먹음
    await eat(s, 'tteokguk');
    expect(s.notices.filter((x) => x.includes('배불러요'))).toHaveLength(1);
    expect(countItem(s.slots, 'tteokguk')).toBe(1);
    expect(s.boosts.at(-1)!.meal).toBeNull();

    await eat(s, 'grilled_fish');
    expect(countItem(s.slots, 'grilled_fish')).toBe(2);
    expect(s.me().energy).toBe(ENERGY_MAX);
    expect(s.notices.at(-1)).toBe('생선구이를 먹었어요. 낚시 잡기 칸 +5% (20분)');
    const meal = s.boosts.at(-1)!.meal!;
    expect(meal).toMatchObject({ kind: 'fishing', itemId: 'grilled_fish' });
    expect(meal.leftMs).toBeGreaterThan(MEAL_BOOST_MS - 5000);

    await eat(s, 'grilled_fish');
    expect(countItem(s.slots, 'grilled_fish')).toBe(2);
    expect(s.notices.at(-1)).toContain('배불러요. 지금은 낚시 잡기 칸 +5%');

    // 다른 덤으로는 가득해도 바꿀 수 있음
    await eat(s, 'apple_pie');
    expect(countItem(s.slots, 'apple_pie')).toBe(0);
    expect(s.boosts.at(-1)!.meal).toMatchObject({ kind: 'foraging' });

    await s.room.leave();
    await wait(400);
    const again = await join(who);
    expect(again.boosts.at(-1)!.meal).toMatchObject({ kind: 'foraging' });
    await again.room.leave();
  });

  it('최대치를 넘게 찬 기력은 덤만 받으러 먹어도 줄지 않음', async () => {
    const s = await join(await user([['apple_pie', 1]], ENERGY_MAX + 20));
    await eat(s, 'apple_pie');
    expect(s.me().energy).toBe(ENERGY_MAX + 20);
    expect(s.boosts.at(-1)!.meal).toMatchObject({ kind: 'foraging' });
    await s.room.leave();
  });

  it('덜 찼으면 기력도 차고 덤은 새 요리로 바뀜', async () => {
    const s = await join(
      await user(
        [
          ['grilled_fish', 1],
          ['baked_potato', 1],
        ],
        20,
      ),
    );
    await eat(s, 'grilled_fish');
    expect(s.me().energy).toBe(20 + itemById('grilled_fish')!.energy!);
    expect(s.notices.at(-1)).toBe('생선구이를 먹었어요. 기력 +45 · 낚시 잡기 칸 +5% (20분)');
    await eat(s, 'baked_potato');
    expect(s.boosts.at(-1)!.meal).toMatchObject({ kind: 'farming', itemId: 'baked_potato' });
    const f = (k: BoostKind) => boostFor(s.core, s.sim(), k);
    expect([f('fishing'), f('farming'), f('foraging')]).toEqual([0, BOOST_BONUS, 0]);
    await s.room.leave();
  });

  it('밭 요리를 먹으면 2개 거둘 확률이 오름', async () => {
    const s = await join(
      await user([
        ['sickle', 1],
        ['baked_potato', 1],
      ]),
    );
    const potato = cropById('potato')!;
    const ripe = async (dx: number) => {
      const x = FIELD.tileX + dx;
      s.core.farm.set(`${x},${FIELD.tileY}`, {
        x,
        y: FIELD.tileY,
        crop: 'potato',
        growth: potato.growDays,
        // 물을 거른 칸 (반짝 확률이 굴림보다 낮게)
        missed: 1,
        wateredDay: -1,
        withered: false,
        day: s.core.state.day,
      });
      const before = countItem(s.slots, 'potato');
      s.room.send(MESSAGE.useTool, {
        slot: s.slots.findIndex((i) => i?.itemId === 'sickle'),
        x,
        y: FIELD.tileY,
      });
      await wait(500);
      return countItem(s.slots, 'potato') - before;
    };
    roll = 0.04;
    try {
      expect(await ripe(1)).toBe(1);
      await eat(s, 'baked_potato');
      expect(await ripe(-1)).toBe(2);
    } finally {
      roll = 0.99;
    }
    await s.room.leave();
  });

  it('낚시: 바다 요리를 먹으면 잡기 칸이 넓어짐', async () => {
    const s = await join(
      await user([
        ['fishing_rod', 1],
        ['grilled_fish', 1],
      ]),
    );
    const bars: number[] = [];
    s.room.onMessage(MESSAGE.fishStart, (m: FishStartMessage) => bars.push(m.bar));
    // 연못가로 옮김
    Object.assign(s.me(), tileCenter({ tileX: 31, tileY: 22 }));
    const cast = async () => {
      const count = bars.length;
      s.sim().cast = null;
      s.room.send(MESSAGE.fishCast, {
        slot: s.slots.findIndex((i) => i?.itemId === 'fishing_rod'),
        x: 32,
        y: 22,
      });
      await vi.waitFor(() => expect(bars.length).toBe(count + 1), 3000);
    };
    await cast();
    await eat(s, 'grilled_fish');
    await wait(600);
    await cast();
    expect(bars).toEqual([barSize(0), barSize(BOOST_BONUS)]);
    await s.room.leave();
  });
});
