import { MERCHANT_DECOR, emptyBag, emptySkills, weeklyDecor } from '@mmo/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  TOWN_PROJECTS,
  addItem,
  countItem,
  emptyInventory,
  isWeekend,
  scaleProjects,
  weekDaysLeft,
  weekOfDay,
  weeklyProject,
  tileCenter,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type ProjectsMessage,
} from '@mmo/shared';
import { SocialHub } from '../src/social.ts';
import { MemoryStore, emptyEconomy } from '../src/store.ts';
import { TOWN_OPEN_KEY, TOWN_RELOAD_MS, TownBoard } from '../src/townBoard.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms));

describe('마을 의뢰 — 주민들의 손길', () => {
  const boards: TownBoard[] = [];
  const make = (store: MemoryStore, day: { n: number }) => {
    const board = new TownBoard(store, new SocialHub(store), TOWN_PROJECTS, { today: () => day.n });
    boards.push(board);
    board.start();
    return board;
  };
  /** 켜고 열린 날을 읽을(적을) 때까지 */
  const boot = async (store: MemoryStore, day: { n: number }) => {
    const board = make(store, day);
    await board.ready;
    await vi.waitFor(() =>
      expect(board.contribute('x', 'x', 'nothing', 1)).toEqual({
        ok: false,
        reason: '지금 의뢰에 필요한 물건이 아니에요.',
      }),
    );
    await board.check();
    return board;
  };
  afterEach(() => {
    for (const b of boards.splice(0)) b.stop();
  });
  const goals = (b: TownBoard, id: string) =>
    b
      .view('nobody')
      .projects.find((p) => p.id === id)!
      .goals.map((g) => g.current);
  const save = (store: MemoryStore, characterId: string, amount: number) =>
    store.saveContribution(
      { projectId: 'market', characterId, goalIndex: 0, add: amount, completeProject: false },
      { characterId, economy: emptyEconomy(), logs: [] },
    );

  it('열린 날부터 날마다 1%씩, 다시 켜도 이어지고, 남은 만큼만 받음', async () => {
    const store = new MemoryStore();
    const day = { n: 100 };
    const board = await boot(store, day);
    expect(await store.getServerState(TOWN_OPEN_KEY)).toEqual({ market: 100 });
    expect(goals(board, 'market')).toEqual([0]);
    day.n = 110;
    expect(goals(board, 'market')).toEqual([30]); // 300의 10%
    const again = await boot(store, day);
    expect(goals(again, 'market')).toEqual([30]);
    day.n = 1000;
    expect(goals(again, 'market')).toEqual([210]); // 70%에서 멈춤
    // 남은 90개만 받고 달성, 다음 의뢰는 그날부터 새로 (앞 의뢰의 날도 남겨 둠)
    const r = again.contribute('c1', '하나', 'potato', 200);
    expect(r.ok && r.plan.accepted).toBe(90);
    expect(r.ok && r.completed).toBe(true);
    if (r.ok) again.announce(r.project);
    expect(goals(again, 'market')).toEqual([300]);
    expect(goals(again, 'bridge')).toEqual([0, 0]);
    await vi.waitFor(async () =>
      expect(await store.getServerState(TOWN_OPEN_KEY)).toEqual({ market: 100, bridge: 1000 }),
    );
    day.n = 1007;
    expect(goals(again, 'bridge')).toEqual([56, 28]);
  });

  it('주민들 몫으로 다 차도 저절로 끝나지 않고, 마지막 하나는 사람이 냄', async () => {
    const store = new MemoryStore();
    const day = { n: 10 };
    const board = await boot(store, day);
    const r = board.contribute('c1', '하나', 'potato', 270);
    expect(r.ok && r.completed).toBe(false);
    day.n = 60; // 270 + 150
    await board.check();
    expect(board.isUnlocked('market')).toBe(false);
    expect(goals(board, 'market')).toEqual([299]);
    expect(await store.listMail('c1')).toHaveLength(0);
    const last = board.contribute('c2', '둘', 'potato', 5);
    expect(last.ok && last.plan.accepted).toBe(1);
    expect(last.ok && last.completed).toBe(true);
    expect(board.isUnlocked('market')).toBe(true);
  });

  it('여러 목표: 한 목표가 주민 몫으로 먼저 차도 나머지를 사람이 채우면 달성', async () => {
    const store = new MemoryStore();
    await store.completeTownProject('market');
    const day = { n: 0 };
    const board = await boot(store, day);
    day.n = 70; // 나무 560/800, 돌 280/400
    expect(board.contribute('c1', '하나', 'wood', 240)).toMatchObject({
      ok: true,
      completed: false,
    });
    expect(goals(board, 'bridge')).toEqual([800, 280]);
    expect(board.contribute('c1', '하나', 'wood', 1).ok).toBe(false);
    expect(board.contribute('c1', '하나', 'stone', 500)).toMatchObject({
      ok: true,
      completed: true,
      plan: { accepted: 120 },
    });
  });

  it('열린 날을 읽기 전에는 받지 않음 (남은 양보다 많이 받지 않게), 읽히면 이어서', async () => {
    const store = new MemoryStore();
    await save(store, 'c0', 89);
    await store.setServerState(TOWN_OPEN_KEY, { market: 0 });
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const get = vi.spyOn(store, 'getServerState').mockRejectedValueOnce(new Error('DB 잠깐 안 됨'));
    try {
      const board = make(store, { n: 200 });
      await board.ready;
      await vi.waitFor(() => expect(get).toHaveBeenCalled());
      await wait(20);
      const r = board.contribute('c1', '하나', 'potato', 99);
      expect(!r.ok && r.reason).toContain('준비하는 중');
      await board.check();
      expect(board.contribute('c1', '하나', 'potato', 99)).toMatchObject({
        ok: true,
        completed: true,
        plan: { accepted: 1 },
      });
    } finally {
      get.mockRestore();
      errors.mockRestore();
    }
  });

  it('사람이 다 채운 목표는 다시 열지 않음', async () => {
    const store = new MemoryStore();
    await store.completeTownProject('market');
    const day = { n: 0 };
    const board = await boot(store, day);
    board.contribute('c1', '하나', 'stone', 400);
    board.contribute('c1', '하나', 'wood', 792);
    day.n = 5;
    expect(goals(board, 'bridge')).toEqual([799, 400]);
    expect(board.contribute('c1', '하나', 'stone', 1).ok).toBe(false);
    expect(board.contribute('c1', '하나', 'wood', 9)).toMatchObject({
      ok: true,
      completed: true,
      plan: { accepted: 1 },
    });
  });

  it('차례가 아닌 의뢰의 열린 날은 버리고 열릴 때 다시 적음', async () => {
    const store = new MemoryStore();
    await store.setServerState(TOWN_OPEN_KEY, { market: 5, bridge: 40 });
    const day = { n: 200 };
    const board = await boot(store, day);
    const r = board.contribute('c1', '하나', 'potato', 300);
    expect(r.ok && r.completed).toBe(true);
    if (r.ok) board.announce(r.project);
    await vi.waitFor(async () =>
      expect(await store.getServerState(TOWN_OPEN_KEY)).toEqual({ market: 5, bridge: 200 }),
    );
    expect(goals(board, 'bridge')).toEqual([0, 0]);
  });

  it('게임 시계를 되돌리지 못했으면 의뢰를 받지 않음', async () => {
    const store = new MemoryStore();
    const board = new TownBoard(store, new SocialHub(store), TOWN_PROJECTS, { today: () => 9 });
    await board.ready;
    board.start(false);
    await wait(20);
    const r = board.contribute('c1', '하나', 'potato', 1);
    expect(!r.ok && r.reason).toContain('준비하는 중');
    // 운영자가 강제로 달성시켜도 풀리지 않음
    expect((await board.forceComplete('market')).ok).toBe(true);
    await board.check();
    const again = board.contribute('c1', '하나', 'wood', 1);
    expect(!again.ok && again.reason).toContain('준비하는 중');
    expect(await store.getServerState(TOWN_OPEN_KEY)).toBeNull();
  });

  it('시계가 뒤로 가도 열린 날을 덮어쓰지 않음', async () => {
    const store = new MemoryStore();
    const day = { n: 80 };
    const board = await boot(store, day);
    day.n = 10;
    await board.check();
    expect(goals(board, 'market')).toEqual([0]);
    expect(await store.getServerState(TOWN_OPEN_KEY)).toEqual({ market: 80 });
  });
});

const PORT = 2603;
/** 목표량 × 0.01 → 의뢰 1 "작물 아무거나" 3개 */
const SCALE = 0.01;
/** 게시판지기(26,13) 바로 아래 / 떠돌이 상인(42,23) 바로 아래 */
const AT_BOARD = { map: 'town', ...tileCenter({ tileX: 26, tileY: 14 }) };
const AT_MERCHANT = { map: 'town', ...tileCenter({ tileX: 42, tileY: 24 }) };
const AT_SHOP = { map: 'town', ...tileCenter({ tileX: 18, tileY: 12 }) };
const FAR = { map: 'town', ...tileCenter({ tileX: 29, tileY: 22 }) };

type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

interface Session {
  room: Room;
  user: User;
  slots: Inventory;
  gold: number;
  notices: NoticeMessage[];
  board: ProjectsMessage | null;
}

describe('마을 의뢰', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000); // 봄 1일 (평일)
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, projectScale: SCALE });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(
    at: { map: string; x: number; y: number },
    items: [string, number][] = [],
    gold = 100,
  ) {
    const u = await t.makeUser(`prj${++n}`, at);
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: gold, balance: gold }],
    );
    return u;
  }

  async function join(u: User, map: 'town' | 'farm' = 'town'): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate(map, map === 'farm' ? { owner: u.account.id } : {});
    const s: Session = { room, user: u, slots: [], gold: -1, notices: [], board: null };
    const ready = new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        s.gold = m.gold;
        resolve();
      });
    });
    room.onMessage(MESSAGE.clock, () => {});
    room.onMessage(MESSAGE.friends, () => {});
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      if (m.gold !== undefined) s.gold = m.gold;
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.projects, (m: ProjectsMessage) => (s.board = m));
    room.send(MESSAGE.inventory);
    room.send(MESSAGE.projects);
    await ready;
    await wait(100);
    return s;
  }

  const contribute = async (s: Session, itemId: string, quantity: number) => {
    const slot = s.slots.findIndex((x) => x?.itemId === itemId);
    s.room.send(MESSAGE.contribute, { req: `c${++req}`, slot, quantity });
    await wait(200);
  };
  const lastNotice = (s: Session) => s.notices.at(-1)?.text ?? '';

  it('게시판: 처음에는 의뢰 1(작물 아무거나)이 진행 중', async () => {
    const s = await join(await user(FAR));
    expect(s.board?.activeId).toBe('market');
    expect(s.board?.projects[0]?.goals[0]).toMatchObject({
      amount: 3,
      current: 0,
      available: true,
    });
    expect(s.board?.projects[1]?.goals[0]?.available).toBe(true); // 나무는 M8 채집으로
    expect(s.board?.projects[3]?.goals[2]?.available).toBe(true); // 생선도 낚시(M8-2)로
    expect(s.board?.unlocks).toEqual([]);
    await s.room.leave();
  });

  it('여러 사람의 기여가 실시간으로 합쳐지고, 넘치면 남은 양만 받고, 달성하면 모두에게 알림', async () => {
    const a = await join(
      await user(AT_BOARD, [
        ['potato', 2],
        ['potato_seed', 3],
      ]),
    );
    const b = await join(await user(AT_BOARD, [['spinach', 5]]));
    const farmer = await join(
      await user({ map: 'farm', ...tileCenter({ tileX: 20, tileY: 17 }) }),
      'farm',
    );
    const far = await join(await user(FAR, [['spinach', 1]]));

    // 씨앗은 안 받고, 멀리서는 못 냄
    await contribute(a, 'potato_seed', 1);
    expect(lastNotice(a)).toContain('필요한 물건이 아니에요');
    await contribute(far, 'spinach', 1);
    expect(lastNotice(far)).toContain('가까이에서');

    // a가 감자 2개 → 모두의 게시판에 2/3, 보상은 판매가(80)의 120%
    await contribute(a, 'potato', 2);
    expect(a.gold).toBe(100 + Math.floor(80 * 2 * 1.2));
    expect(countItem(a.slots, 'potato')).toBe(0);
    for (const s of [a, b, farmer]) expect(s.board?.projects[0]?.goals[0]?.current).toBe(2);
    expect(a.board?.mine).toEqual([2]);
    expect(b.board?.mine).toEqual([0]);
    expect(b.board?.ranking).toEqual([{ name: a.user.character.name, amount: 2 }]);

    // b가 시금치 5개를 내려 해도 남은 1개만 받음 → 달성
    await contribute(b, 'spinach', 5);
    expect(countItem(b.slots, 'spinach')).toBe(4);
    expect(b.notices.some((x) => x.text.includes('남은 1개만'))).toBe(true);
    expect(b.gold).toBe(100 + Math.floor(35 * 1 * 1.2));
    for (const s of [a, b, farmer, far]) {
      await vi.waitFor(() => expect(s.notices.some((x) => x.kind === 'town')).toBe(true));
      expect(s.board?.unlocks).toEqual(['market']);
      expect(s.board?.activeId).toBe('bridge');
    }
    expect(a.board?.projects[0]?.completed).toBe(true);
    expect(a.notices.find((x) => x.kind === 'town')?.text).toContain('감사 선물');
    // 기여한 a(2개, 1등)·b(1개, 2등)에게 감사 선물 편지, 기여 안 한 사람은 없음
    await vi.waitFor(async () => {
      const ma = await t.store.listMail(a.user.character.id);
      const mb = await t.store.listMail(b.user.character.id);
      expect(ma.map((m) => [m.fromName, m.gold])).toEqual([['마을 게시판', 300]]);
      expect(mb.map((m) => [m.fromName, m.gold])).toEqual([['마을 게시판', 200]]);
    });
    expect(await t.store.listMail(far.user.character.id)).toEqual([]);

    // 다음 의뢰(나무·돌)에는 작물을 낼 수 없음
    await contribute(b, 'spinach', 1);
    expect(lastNotice(b)).toContain('필요한 물건이 아니에요');

    // 골드 기록 합계 = 골드 (DB)
    for (const s of [a, b]) {
      await vi.waitFor(async () => {
        const eco = await t.store.loadEconomy(s.user.character.id);
        const logs = await t.store.goldLogs(s.user.character.id);
        expect(logs.reduce((sum, l) => sum + l.delta, 0)).toBe(eco.gold);
        expect(eco.gold).toBe(s.gold);
        // 「오늘 하루」의 번 골드에도 (시작 골드는 빼고)
        expect(eco.collection?.day?.in).toBe(
          logs.filter((l) => l.reason === 'project').reduce((sum, l) => sum + l.delta, 0),
        );
      });
    }
    for (const s of [a, b, farmer, far]) await s.room.leave();
  });

  it('처음 불러오기가 실패하면 조금 뒤 다시 불러옴 (기여가 계속 막히지 않음)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const load = vi
      .spyOn(t.store, 'loadTownProjects')
      .mockRejectedValueOnce(new Error('DB 잠깐 안 됨'));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const board = new TownBoard(
        t.store,
        new SocialHub(t.store),
        scaleProjects(TOWN_PROJECTS, SCALE),
      );
      await board.ready;
      expect(board.loaded).toBe(false);
      await vi.advanceTimersByTimeAsync(TOWN_RELOAD_MS);
      await vi.waitFor(() => expect(board.loaded).toBe(true));
    } finally {
      vi.useRealTimers();
      load.mockRestore();
      errors.mockRestore();
    }
  });

  it('서버를 다시 켜도 진행률과 해금이 그대로 (DB에서 다시 계산)', async () => {
    const restarted = new TownBoard(
      t.store,
      new SocialHub(t.store),
      scaleProjects(TOWN_PROJECTS, SCALE),
    );
    await restarted.ready;
    const someone = [...t.store.characters.values()][0]!;
    const view = restarted.view(someone.id);
    expect(view.unlocks).toEqual(['market']);
    expect(view.activeId).toBe('bridge');
    expect(view.projects[0]?.goals[0]?.current).toBe(3);
  });

  it('떠돌이 상인: 장터를 연 뒤 주말에만, 이번 계절 씨앗 20% 할인', async () => {
    const s = await join(await user(AT_MERCHANT));
    // 봄 1일은 평일
    expect(isWeekend(clock.time().day)).toBe(false);
    s.room.send(MESSAGE.buy, {
      req: `b${++req}`,
      itemId: 'potato_seed',
      quantity: 1,
      shop: 'merchant',
    });
    await wait();
    expect(lastNotice(s)).toContain('주말에만');
    // 주말(6일째)로
    while (!isWeekend(clock.time().day)) clock.addDays(1);
    s.room.send(MESSAGE.buy, {
      req: `b${++req}`,
      itemId: 'potato_seed',
      quantity: 1,
      shop: 'merchant',
    });
    await wait();
    expect(s.gold).toBe(100 - Math.ceil(40 * 0.8));
    expect(countItem(s.slots, 'potato_seed')).toBe(1);
    await s.room.leave();
  });

  it('떠돌이 상인: 이번 계절 희귀 씨앗과 이번 주 한정 꾸미기 (잡화점에는 없음)', async () => {
    // 앞 테스트에서 주말로 맞춰 둠 (봄)
    expect(isWeekend(clock.time().day)).toBe(true);
    const s = await join(await user(AT_MERCHANT, [], 2000));
    const buy = async (itemId: string, shop?: 'merchant') => {
      s.room.send(MESSAGE.buy, {
        req: `b${++req}`,
        itemId,
        quantity: 1,
        ...(shop ? { shop } : {}),
      });
      await wait();
    };
    await buy('cherry_radish_seed', 'merchant');
    expect(countItem(s.slots, 'cherry_radish_seed')).toBe(1);
    expect(s.gold).toBe(2000 - 150);
    // 다른 계절 희귀 씨앗은 팔지 않음
    await buy('star_melon_seed', 'merchant');
    expect(lastNotice(s)).toContain('팔지 않는');

    const week = weeklyDecor(clock.today());
    expect(week).toHaveLength(2);
    await buy(week[0]!.itemId, 'merchant');
    expect(countItem(s.slots, week[0]!.itemId)).toBe(1);
    expect(s.gold).toBe(2000 - 150 - week[0]!.price);
    const skipped = MERCHANT_DECOR.find((d) => !week.includes(d))!;
    await buy(skipped.itemId, 'merchant');
    expect(lastNotice(s)).toContain('팔지 않는');
    await s.room.leave();

    // 잡화점에서는 희귀 씨앗·한정 꾸미기를 팔지 않음
    const shop = await join(await user(AT_SHOP, [], 2000));
    shop.room.send(MESSAGE.buy, { req: `b${++req}`, itemId: 'cherry_radish_seed', quantity: 1 });
    await wait();
    expect(lastNotice(shop)).toContain('팔지 않는');
    expect(shop.gold).toBe(2000);
    await shop.room.leave();
  });

  it('고정 의뢰를 다 끝내면 이번 주 목표: 기여·달성·감사 선물, 다음 주엔 새 목표', async () => {
    for (const id of ['bridge', 'flowers', 'lighthouse']) await t.board.forceComplete(id);
    const day = clock.today();
    const week = weeklyProject(weekOfDay(day), SCALE);
    // 둘째 목표가 종류(생선·요리)면 그 종류의 아무것으로
    const extraItem =
      week.goals[1]!.itemId ??
      ({ fish: 'crucian', food: 'baked_potato' } as Record<string, string>)[week.goals[1]!.kind!]!;
    const s = await join(
      await user(AT_BOARD, [
        [week.goals[0]!.itemId!, week.goals[0]!.amount],
        [extraItem, week.goals[1]!.amount + 1],
      ]),
    );
    expect(s.board?.activeId).toBe(week.id);
    expect(s.board?.weekDaysLeft).toBe(weekDaysLeft(day));
    expect(s.board?.projects.at(-1)?.name).toBe(week.name);

    await contribute(s, week.goals[0]!.itemId!, week.goals[0]!.amount);
    await contribute(s, extraItem, week.goals[1]!.amount);
    await vi.waitFor(() =>
      expect(s.notices.some((x) => x.kind === 'town' && x.text.includes(week.name))).toBe(true),
    );
    expect(s.board?.activeId).toBeUndefined();
    expect(s.board?.projects.at(-1)?.completed).toBe(true);
    await vi.waitFor(async () => {
      const mail = await t.store.listMail(s.user.character.id);
      expect(mail.some((m) => m.text.includes(week.name) && m.gold === 300)).toBe(true);
    });
    // 이번 주는 더 받지 않음
    await contribute(s, extraItem, 1);
    expect(lastNotice(s)).toContain('다음 주');
    await s.room.leave();

    // 다음 주 첫날: 새 목표
    clock.addDays(weekDaysLeft(day));
    const next = weeklyProject(weekOfDay(clock.today()), SCALE);
    expect(next.id).not.toBe(week.id);
    expect(t.board.view('nobody').activeId).toBe(next.id);
    // 서버를 다시 켜도 지난주 달성 기록은 그대로
    const restarted = new TownBoard(
      t.store,
      new SocialHub(t.store),
      scaleProjects(TOWN_PROJECTS, SCALE),
      { today: () => clock.today(), scale: SCALE },
    );
    await restarted.ready;
    expect(restarted.view('nobody').activeId).toBe(next.id);
    expect(restarted.defOf(week.id)?.name).toBe(week.name);
  });

  it('기여 저장이 한 번 실패해도 기여량·골드 기록은 다음 경제 저장에 다시 실림', async () => {
    const week = weeklyProject(weekOfDay(clock.today()), SCALE);
    const itemId =
      week.goals[0]!.itemId ??
      ({ fish: 'crucian', food: 'baked_potato' } as Record<string, string>)[week.goals[0]!.kind!]!;
    const s = await join(await user(AT_BOARD, [[itemId, 1]]));
    const id = s.user.character.id;
    const mine = async () =>
      (await t.store.loadTownProjects()).contributions
        .filter((c) => c.projectId === week.id && c.characterId === id)
        .reduce((a, c) => a + c.amount, 0);
    const server = t.colyseus.getRoomById(s.room.roomId) as unknown as {
      flushEconomies(): void;
      sims: Map<string, { saveChain: Promise<void> }>;
    };
    // 5초마다 도는 저장이 확인하는 사이에 끼어들지 않게 (PC가 바쁘면 그 전에 다시 저장해 버림)
    const flush = vi.spyOn(server, 'flushEconomies').mockImplementation(() => {});
    const spy = vi
      .spyOn(t.store, 'saveContribution')
      .mockRejectedValueOnce(new Error('DB 잠깐 끊김'));
    try {
      await contribute(s, itemId, 1);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(await mine()).toBe(0);
      // 다음 경제 저장(5초 주기)에 기여와 골드 기록이 함께
      flush.mockRestore();
      server.flushEconomies();
      await server.sims.get(s.room.sessionId)!.saveChain;
      expect(await mine()).toBe(1);
      const logs = await t.store.goldLogs(id);
      expect(logs.some((l) => l.reason === 'project')).toBe(true);
      const eco = await t.store.loadEconomy(id);
      expect(logs.reduce((a, l) => a + l.delta, 0)).toBe(eco.gold);
    } finally {
      flush.mockRestore();
      spy.mockRestore();
    }
    await s.room.leave();
  });
});
