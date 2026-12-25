import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  CATCH_TICK_MS,
  MESSAGE,
  addItem,
  countItem,
  fishById,
  sizeLabel,
  createCatch,
  emptyInventory,
  emptyBag,
  emptySkills,
  tileCenter,
  type CatchParams,
  type FishEndMessage,
  type FishStartMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type MapId,
  type NoticeMessage,
  type SkillXp,
  type SkillsMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { atKeeper, bootTestServer } from './helpers.ts';

const PORT = 2607;
/** 농장 연못(32~35, 21~23) 바로 왼쪽 / 집 앞 화덕(11,9) 아래 / 광장 작업대(34,16) 아래 / 잡화점 앞 */
const AT_POND = { map: 'farm', ...tileCenter({ tileX: 31, tileY: 22 }) };
const AT_STOVE = { map: 'farm', ...tileCenter({ tileX: 11, tileY: 10 }) };
const AT_BENCH = { map: 'town', ...tileCenter({ tileX: 34, tileY: 17 }) };
/** 마을 상점 대장간 (도구 업그레이드) · 씨앗 가게 (농장 넓히기) */
const AT_SHOP = atKeeper('smith');
const AT_PRODUCE = atKeeper('produce');

type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

interface Session {
  room: Room;
  user: User;
  slots: Inventory;
  gold: number;
  notices: NoticeMessage[];
  skills: SkillXp | null;
  starts: FishStartMessage[];
  ends: FishEndMessage[];
}

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

/** 화면에서 사람이 하듯 물고기를 따라가며 누르고 뗀 틱을 기록 */
function play(p: CatchParams) {
  const g = createCatch(p);
  const toggles: number[] = [];
  let holding = false;
  while (!g.state.done) {
    const want = g.state.fish > g.state.barPos + p.bar / 2;
    if (want !== holding) {
      holding = want;
      toggles.push(g.state.tick);
    }
    g.step(holding);
  }
  return { toggles, caught: g.state.done === 'caught', ticks: g.state.tick };
}

describe('낚시·요리·제작·업그레이드·확장', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000); // 봄 1일 맑음
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.5 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(
    at: { map: string; x: number; y: number },
    items: [string, number][] = [],
    skills: Partial<SkillXp> = {},
    gold = 5000,
  ) {
    const u = await t.makeUser(`fc${++n}`, at);
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: { ...emptySkills(), ...skills },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: gold, balance: gold }],
    );
    return u;
  }

  async function join(u: User, map: MapId): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate(map, map === 'farm' ? { owner: u.account.id } : {});
    const s: Session = {
      room,
      user: u,
      slots: [],
      gold: -1,
      notices: [],
      skills: null,
      starts: [],
      ends: [],
    };
    const ready = new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        s.gold = m.gold;
        resolve();
      });
    });
    for (const type of [MESSAGE.clock, MESSAGE.friends, MESSAGE.projects, MESSAGE.gathered])
      room.onMessage(type, () => {});
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      if (m.gold !== undefined) s.gold = m.gold;
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.skills, (m: SkillsMessage) => (s.skills = m.xp));
    room.onMessage(MESSAGE.fishStart, (m: FishStartMessage) => s.starts.push(m));
    room.onMessage(MESSAGE.fishEnd, (m: FishEndMessage) => s.ends.push(m));
    room.send(MESSAGE.inventory);
    await ready;
    await wait(100);
    return s;
  }

  const lastNotice = (s: Session) => s.notices.at(-1)?.text ?? '';
  const me = (s: Session) => (s.room.state as unknown as MapState).players.get(s.room.sessionId)!;
  const tiles = (s: Session) => (s.room.state as unknown as MapState).tiles;
  const slotOf = (s: Session, id: string) => s.slots.findIndex((x) => x?.itemId === id);

  it('낚시: 지연 150ms에서도 잘 따라가면 잡힘 (판정은 서버가 다시 돌려서)', async () => {
    t.server.simulateLatency(150);
    try {
      const s = await join(await user(AT_POND, [['fishing_rod', 1]]), 'farm');
      s.room.send(MESSAGE.fishCast, { slot: 0, x: 32, y: 22 });
      await vi.waitFor(() => expect(s.starts).toHaveLength(1), { timeout: 3000 });
      await vi.waitFor(() => expect(me(s).energy).toBe(147));
      const start = s.starts[0]!;
      const played = play(start);
      expect(played.caught).toBe(true);
      // 화면처럼 입질 + 미니게임 시간만큼 기다렸다가 결과를 보냄 (지연은 위에서 150ms씩 더해짐)
      await wait(start.biteMs + played.ticks * CATCH_TICK_MS);
      s.room.send(MESSAGE.fishResult, { castId: start.castId, toggles: played.toggles });
      await vi.waitFor(() => expect(s.ends).toHaveLength(1), { timeout: 3000 });
      // 봄 연못의 일반은 붕어·버들치 — 굴림 0.5면 버들치. 크기는 그 물고기 범위 안, 첫 마리는 "새 기록"으로 치지 않음 (그래도 도감에 기록은 남음)
      const end = s.ends[0]!;
      expect(end).toMatchObject({ caught: true, itemId: 'minnow' });
      expect(end.record).toBeUndefined();
      const [lo, hi] = fishById('minnow')!.size;
      expect(end.size).toBeGreaterThanOrEqual(lo);
      expect(end.size).toBeLessThanOrEqual(hi);
      // 알림·가방·숙련도는 결과(fishEnd) 뒤에 따로 오는 메시지 — 지연 중에는 조금 늦게 닿을 수 있어 기다림
      await vi.waitFor(() => {
        expect(s.notices.some((n) => n.text.includes(sizeLabel(end.size!)))).toBe(true);
        expect(countItem(s.slots, 'minnow')).toBe(1);
        expect(s.skills?.fishing).toBe(10);
      });
      await s.room.leave();
    } finally {
      t.server.simulateLatency(0);
    }
  }, 20_000);

  it('낚시: 시간이 지나기 전에 성공 기록을 보내면(조작) 놓친 것으로', async () => {
    const s = await join(await user(AT_POND, [['fishing_rod', 1]]), 'farm');
    s.room.send(MESSAGE.fishCast, { slot: 0, x: 32, y: 22 });
    await vi.waitFor(() => expect(s.starts).toHaveLength(1));
    const start = s.starts[0]!;
    s.room.send(MESSAGE.fishResult, { castId: start.castId, toggles: play(start).toggles });
    await vi.waitFor(() => expect(s.ends).toHaveLength(1));
    expect(s.ends[0]!.caught).toBe(false);
    expect(countItem(s.slots, 'minnow')).toBe(0);
    // 낚싯대 없이, 물이 아닌 곳에는 못 던짐
    s.room.send(MESSAGE.fishCast, { slot: 1, x: 32, y: 22 });
    await wait();
    expect(lastNotice(s)).toContain('낚싯대');
    s.room.send(MESSAGE.fishCast, { slot: 0, x: 30, y: 22 });
    await wait();
    expect(lastNotice(s)).toContain('물을');
    await s.room.leave();
  });

  it('요리(화덕)와 먹기: 감자구이 → 기력 회복, 제작은 작업대에서만', async () => {
    const s = await join(
      await user(
        AT_STOVE,
        [
          ['potato', 2],
          ['seaweed', 1],
          ['clam', 1],
        ],
        { fishing: 250 },
      ),
      'farm',
    );
    s.room.send(MESSAGE.craft, { req: `c${++req}`, recipeId: 'baked_potato', quantity: 5 });
    await wait();
    expect(countItem(s.slots, 'baked_potato')).toBe(2);
    expect(countItem(s.slots, 'potato')).toBe(0);
    expect(s.skills?.cooking).toBe(16);
    // 미끼(제작)는 화덕에서 안 됨
    s.room.send(MESSAGE.craft, { req: `c${++req}`, recipeId: 'bait', quantity: 1 });
    await wait();
    expect(lastNotice(s)).toContain('작업대');
    // 지금은 아침(07:00): 그날 첫 요리는 든든한 아침이라 가득해도 먹음 (breakfast.test.ts)
    s.room.send(MESSAGE.eat, { slot: slotOf(s, 'baked_potato') });
    await wait();
    expect(lastNotice(s)).toContain('든든한 아침');
    expect(countItem(s.slots, 'baked_potato')).toBe(1);
    // 그다음부터는 보통 먹기: 기력이 가득하면 안 먹음
    s.room.send(MESSAGE.eat, { slot: slotOf(s, 'baked_potato') });
    await wait();
    expect(lastNotice(s)).toContain('배불러요');
    me(s); // 서버 쪽에서 기력을 줄여 놓고 다시
    const server = t.colyseus.getRoomById(s.room.roomId)!;
    (server.state as MapState).players.get(s.room.sessionId)!.energy = 100;
    await wait(100);
    s.room.send(MESSAGE.eat, { slot: slotOf(s, 'baked_potato') });
    await wait();
    expect(me(s).energy).toBe(130);
    expect(countItem(s.slots, 'baked_potato')).toBe(0);
    await s.room.leave();

    const bench = await join(
      await user(
        AT_BENCH,
        [
          ['seaweed', 1],
          ['clam', 1],
        ],
        { fishing: 250 },
      ),
      'town',
    );
    bench.room.send(MESSAGE.craft, { req: `c${++req}`, recipeId: 'bait', quantity: 1 });
    await wait();
    expect(countItem(bench.slots, 'bait')).toBe(5);
    await bench.room.leave();
  });

  it('업그레이드(잡화점): 괭이 → 구리 괭이, 물뿌리개는 농사 Lv3부터', async () => {
    const s = await join(
      await user(
        AT_SHOP,
        [
          ['hoe', 1],
          ['watering_can', 1],
          ['copper_ore', 20],
        ],
        {},
        4000,
      ),
      'shops',
    );
    s.room.send(MESSAGE.upgrade, { req: `u${++req}`, from: 'watering_can' });
    await wait();
    expect(lastNotice(s)).toContain('Lv3');
    s.room.send(MESSAGE.upgrade, { req: `u${++req}`, from: 'hoe' });
    await wait();
    expect(s.slots[0]).toEqual({ itemId: 'copper_hoe', quantity: 1 });
    expect(countItem(s.slots, 'copper_ore')).toBe(10);
    expect(s.gold).toBe(2500);
    await s.room.leave();
  });

  it('철 도구(잡화점): 구리 도끼 → 철 도끼는 채집 Lv4부터, 철 주괴 2 + 2,500G', async () => {
    const low = await join(
      await user(
        AT_SHOP,
        [
          ['copper_axe', 1],
          ['iron_bar', 3],
        ],
        {},
        3000,
      ),
      'shops',
    );
    low.room.send(MESSAGE.upgrade, { req: `u${++req}`, from: 'copper_axe' });
    await wait();
    expect(lastNotice(low)).toContain('채집 Lv4');
    expect(low.slots[0]).toEqual({ itemId: 'copper_axe', quantity: 1 });
    await low.room.leave();

    const s = await join(
      await user(
        AT_SHOP,
        [
          ['copper_axe', 1],
          ['iron_bar', 3],
        ],
        { foraging: 450 },
        3000,
      ),
      'shops',
    );
    s.room.send(MESSAGE.upgrade, { req: `u${++req}`, from: 'copper_axe' });
    await wait();
    expect(s.slots[0]).toEqual({ itemId: 'iron_axe', quantity: 1 });
    expect(countItem(s.slots, 'iron_bar')).toBe(1);
    expect(s.gold).toBe(500);
    // 기본 도끼는 철 도끼로 바로 못 감 (구리를 거쳐야)
    s.room.send(MESSAGE.upgrade, { req: `u${++req}`, from: 'axe' });
    await wait();
    expect(lastNotice(s)).toContain('가방에 그 도구가 없어요');
    await s.room.leave();
  });

  it('화로 제련: 작업대에서 광석 5 + 나무 2 → 다음 날 06:00에 주괴, 한 번에 10개까지', async () => {
    const u = await user(
      AT_BENCH,
      [
        ['copper_ore', 60],
        ['wood', 30],
      ],
      {},
    );
    const s = await join(u, 'town');
    const jobs: { itemId: string; quantity: number; readyDay: number }[][] = [];
    s.room.onMessage(MESSAGE.smelting, (m: { jobs: (typeof jobs)[number] }) => jobs.push(m.jobs));
    s.room.send(MESSAGE.smelt, { req: `s${++req}`, recipeId: 'copper_bar', quantity: 3 });
    await wait();
    expect(countItem(s.slots, 'copper_ore')).toBe(45);
    expect(countItem(s.slots, 'wood')).toBe(24);
    expect(lastNotice(s)).toContain('구리 주괴 3개');
    expect(jobs.at(-1)).toEqual([
      { itemId: 'copper_bar', quantity: 3, readyDay: clock.today() + 1 },
    ]);
    // 화로는 한 번에 10개까지: 9개를 더 넣으려 하면 7개만
    s.room.send(MESSAGE.smelt, { req: `s${++req}`, recipeId: 'copper_bar', quantity: 9 });
    await wait();
    expect(jobs.at(-1)?.[0]?.quantity).toBe(10);
    s.room.send(MESSAGE.smelt, { req: `s${++req}`, recipeId: 'copper_bar', quantity: 1 });
    await wait();
    expect(lastNotice(s)).toContain('화로가 가득');
    expect(countItem(s.slots, 'copper_bar')).toBe(0);
    // 다음 날 06:00 → 가방으로
    clock.addDays(1);
    await vi.waitFor(() => expect(countItem(s.slots, 'copper_bar')).toBe(10));
    expect(s.notices.some((n) => n.text.includes('화로에서 구리 주괴 10개'))).toBe(true);
    expect(jobs.at(-1)).toEqual([]);
    const eco = await t.store.loadEconomy(u.character.id);
    expect(eco.smelting).toEqual([]);
    await s.room.leave();
  });

  it('절임 항아리: 작업대에서 배추 3 → 다음 날 배추김치, 요리 숙련도, 화로와 같이 꺼냄', async () => {
    const u = await user(
      AT_BENCH,
      [
        ['napa_cabbage', 7],
        ['copper_ore', 5],
        ['wood', 2],
      ],
      {},
    );
    const s = await join(u, 'town');
    const jobs: { itemId: string; quantity: number; readyDay: number }[][] = [];
    s.room.onMessage(MESSAGE.smelting, (m: { jobs: (typeof jobs)[number] }) => jobs.push(m.jobs));
    s.room.send(MESSAGE.smelt, { req: `s${++req}`, recipeId: 'kimchi', quantity: 2 });
    await wait();
    expect(countItem(s.slots, 'napa_cabbage')).toBe(1);
    expect(lastNotice(s)).toContain('절임 항아리에 넣었어요');
    expect(lastNotice(s)).toContain('배추김치 2개');
    s.room.send(MESSAGE.smelt, { req: `s${++req}`, recipeId: 'copper_bar', quantity: 1 });
    await wait();
    expect(jobs.at(-1)).toEqual([
      { itemId: 'kimchi', quantity: 2, readyDay: clock.today() + 1 },
      { itemId: 'copper_bar', quantity: 1, readyDay: clock.today() + 1 },
    ]);
    // 항아리는 요리 숙련도 (배추김치 하나에 8)
    const eco0 = await t.store.loadEconomy(u.character.id);
    expect(eco0.skills.cooking).toBe(16);
    clock.addDays(1);
    await vi.waitFor(() => expect(countItem(s.slots, 'kimchi')).toBe(2));
    expect(countItem(s.slots, 'copper_bar')).toBe(1);
    expect(
      s.notices.some((n) =>
        n.text.includes('화로에서 구리 주괴 1개, 절임 항아리에서 배추김치 2개'),
      ),
    ).toBe(true);
    await s.room.leave();
  });

  it('화로는 작업대 옆에서만, 재료가 모자라면 넣지 않음', async () => {
    const far = await join(
      await user(
        AT_SHOP,
        [
          ['iron_ore', 5],
          ['wood', 2],
        ],
        {},
      ),
      'shops',
    );
    far.room.send(MESSAGE.smelt, { req: `s${++req}`, recipeId: 'iron_bar', quantity: 1 });
    await wait();
    expect(lastNotice(far)).toContain('작업대');
    await far.room.leave();
    const s = await join(
      await user(
        AT_BENCH,
        [
          ['iron_ore', 4],
          ['wood', 2],
        ],
        {},
      ),
      'town',
    );
    s.room.send(MESSAGE.smelt, { req: `s${++req}`, recipeId: 'iron_bar', quantity: 1 });
    await wait();
    expect(countItem(s.slots, 'iron_ore')).toBe(4);
    expect(lastNotice(s)).toContain('철광석 5개가 필요해요');
    await s.room.leave();
  });

  it('농장 확장 → 새 땅을 구리 괭이로 앞 3칸 한 번에, 스프링클러 옆은 물 안 줘도 자람', async () => {
    const u = await user(
      AT_PRODUCE,
      [
        ['copper_hoe', 1],
        ['wood', 50],
        ['sprinkler', 1],
        ['potato_seed', 2],
      ],
      {},
      3000,
    );
    const town = await join(u, 'shops');
    town.room.send(MESSAGE.expand, { req: `e${++req}` });
    await wait();
    expect(lastNotice(town)).toContain('넓혔어요');
    expect(town.gold).toBe(1000);
    await town.room.leave();

    // 서쪽 풀밭(1차 확장)으로: (5,18)에서 아래를 보고 괭이 → (5,18)(5,19)(5,20)
    const c = t.store.characters.get(u.character.id)!;
    Object.assign(c, {
      currentMap: 'farm',
      facing: 'down',
      ...tileCenter({ tileX: 5, tileY: 18 }),
    });
    const farm = await join(u, 'farm');
    expect((farm.room.state as unknown as MapState).farmLevel).toBe(1);
    farm.room.send(MESSAGE.useTool, { slot: 0, x: 5, y: 18 });
    await wait();
    expect([...tiles(farm).keys()].sort()).toEqual(['5,18', '5,19', '5,20']);
    expect(me(farm).energy).toBe(150 - 6);

    // (5,19)에 스프링클러, (5,18)·(5,20)에 감자
    farm.room.send(MESSAGE.useTool, { slot: slotOf(farm, 'sprinkler'), x: 5, y: 19 });
    await wait();
    expect(tiles(farm).get('5,19')?.sprinkler).toBe(true);
    const seed = slotOf(farm, 'potato_seed');
    farm.room.send(MESSAGE.useTool, { slot: seed, x: 5, y: 18 });
    await wait();
    farm.room.send(MESSAGE.useTool, { slot: seed, x: 5, y: 20 });
    await wait();
    expect(tiles(farm).get('5,18')?.watered).toBe(true); // 스프링클러 옆
    clock.addDays(1);
    await vi.waitFor(() => expect(tiles(farm).get('5,18')?.growth).toBe(1));
    expect(tiles(farm).get('5,20')?.growth).toBe(1);
    await farm.room.leave();
  });

  it('넓은 스프링클러: 둘레 8칸에 물, 나갔다 와도 그대로, 거두면 넓은 것이 돌아옴', async () => {
    const at = { map: 'farm', facing: 'down', ...tileCenter({ tileX: 5, tileY: 19 }) };
    const u = await user(at, [
      ['sickle', 1],
      ['sprinkler_wide', 1],
    ]);
    const day = clock.today();
    const bare = { crop: null, growth: 0, wateredDay: -1, withered: false, day };
    t.store.farms.set(
      u.account.id,
      [-1, 0, 1].flatMap((dy) =>
        [-1, 0, 1].map((dx) => ({
          ...bare,
          x: 5 + dx,
          y: 19 + dy,
          ...(dx === 1 && dy === 1 ? { crop: 'potato' } : {}),
        })),
      ),
    );
    let farm = await join(u, 'farm');
    farm.room.send(MESSAGE.useTool, { slot: slotOf(farm, 'sprinkler_wide'), x: 5, y: 19 });
    await vi.waitFor(() => expect(tiles(farm).get('5,19')?.sprinkler).toBe(true));
    expect(lastNotice(farm)).toBe(
      '넓은 스프링클러를 놓았어요. 둘레 8칸에 매일 물을 줘요. (섬에서 적시는 칸 8/120)',
    );
    expect(countItem(farm.slots, 'sprinkler_wide')).toBe(0);
    const wet = [...tiles(farm).entries()].filter(([, v]) => v.watered).map(([k]) => k);
    expect(wet).toHaveLength(8);
    expect(wet).not.toContain('5,19');

    await farm.room.leave();
    farm = await join(u, 'farm');
    await vi.waitFor(() => expect(tiles(farm).get('6,20')?.watered).toBe(true));
    farm.room.send(MESSAGE.useTool, { slot: slotOf(farm, 'sickle'), x: 5, y: 19 });
    await vi.waitFor(() => {
      expect(countItem(farm.slots, 'sprinkler_wide')).toBe(1);
      expect(tiles(farm).get('6,20')?.watered).toBe(false);
    });
    expect(countItem(farm.slots, 'sprinkler')).toBe(0);
    await farm.room.leave();
  });

  it('스프링클러는 섬에서 120칸까지만: 넘으면 놓이지 않고 물건도 그대로, 하나 거두면 다시 놓임', async () => {
    const at = { map: 'farm', facing: 'down', ...tileCenter({ tileX: 5, tileY: 19 }) };
    const u = await user(at, [
      ['sickle', 1],
      ['sprinkler', 1],
      ['sprinkler_wide', 1],
    ]);
    const bare = { crop: null, growth: 0, wateredDay: -1, withered: false, day: clock.today() };
    // 멀리 넓은 것 14개(112칸)와, 곁에 (4,19) 넓은 것 하나 = 120칸
    t.store.farms.set(u.account.id, [
      ...Array.from({ length: 14 }, (_, i) => ({
        ...bare,
        x: 40 + (i % 7) * 3,
        y: 40 + Math.floor(i / 7) * 3,
        sprinkler: true,
        growth: 1,
      })),
      { ...bare, x: 4, y: 19, sprinkler: true, growth: 1 },
      { ...bare, x: 6, y: 19 },
    ]);
    const farm = await join(u, 'farm');
    for (const id of ['sprinkler', 'sprinkler_wide']) {
      farm.room.send(MESSAGE.useTool, { slot: slotOf(farm, id), x: 6, y: 19 });
      await wait();
      expect(lastNotice(farm)).toContain('120칸까지만 적실 수 있어요. (지금 120칸)');
      expect(tiles(farm).get('6,19')?.sprinkler).toBe(false);
      expect(countItem(farm.slots, id)).toBe(1);
    }
    farm.room.send(MESSAGE.useTool, { slot: slotOf(farm, 'sickle'), x: 4, y: 19 });
    await vi.waitFor(() => expect(countItem(farm.slots, 'sprinkler_wide')).toBe(2));
    await wait();
    farm.room.send(MESSAGE.useTool, { slot: slotOf(farm, 'sprinkler_wide'), x: 6, y: 19 });
    await vi.waitFor(() => expect(tiles(farm).get('6,19')?.sprinkler).toBe(true));
    expect(lastNotice(farm)).toContain('적시는 칸 120/120');
    await farm.room.leave();
  });
});
