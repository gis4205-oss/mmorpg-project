// 집 넓히기: 집 저금통 넣기·꺼내기·공사 시작, 다음 날 06:00 완성, 섬·집 룸 상태 (shared houseLevel.ts)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  ATTIC_LANDING,
  CELLAR_LANDING,
  HOUSE_ATTIC_END,
  TRAPDOOR_LANDING,
  HOUSE_MAIN_ROWS,
  STAIRS_LANDING,
  TILE_SIZE,
  addItem,
  encodeInput,
  countItem,
  emptyInventory,
  tileCenter,
  type HouseStyleMessage,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { atKeeper, bootTestServer } from './helpers.ts';

const PORT = 2658;
/** 마을 상점 목수 앞 (집 늘리기) */
const AT_SHOP = atKeeper('carpenter');
const FAR = { map: 'town', ...tileCenter({ tileX: 30, tileY: 20 }) };

interface Session {
  room: Room;
  gold: number;
  style: HouseStyleMessage | null;
  notices: string[];
}

describe('집 넓히기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60 * 5000);
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000, clock });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const charOf = (u: { account: { id: string } }) =>
    [...t.store.characters.values()].find((x) => x.accountId === u.account.id)!;

  async function setup(u: { account: { id: string } }, gold: number, wood: number) {
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    eco.gold = gold;
    eco.inventoryReady = true;
    eco.inventory = wood ? addItem(emptyInventory(), 'wood', wood).inventory : emptyInventory();
    await t.store.saveEconomy(c.id, eco, [{ reason: 'admin', delta: gold, balance: gold }]);
  }

  async function join(
    u: Awaited<ReturnType<typeof t.makeUser>>,
    map: 'town' | 'shops' | 'house' | 'farm' = 'shops',
    /** 실제 화면처럼 들어오자마자 hello (false면 테스트가 직접) */
    hello = true,
  ): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate(
      map,
      map === 'house' || map === 'farm' ? { owner: u.account.id } : {},
    );
    const s: Session = { room, gold: -1, style: null, notices: [] };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.houseStyle, (m: HouseStyleMessage) => (s.style = m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      if (m.gold !== undefined) s.gold = m.gold;
    });
    const ready = new Promise<void>((resolve) =>
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.gold = m.gold;
        resolve();
      }),
    );
    room.send(MESSAGE.inventory);
    room.send(MESSAGE.houseStyle);
    if (hello) room.send(MESSAGE.hello);
    await ready;
    await vi.waitFor(() => expect(s.style).not.toBeNull());
    return s;
  }

  const fund = async (
    s: Session,
    op: 'put' | 'take' | 'build',
    amount?: number,
    r = `f${++req}`,
  ) => {
    s.room.send(MESSAGE.houseFund, { req: r, op, ...(amount !== undefined ? { amount } : {}) });
    await new Promise((res) => setTimeout(res, 150));
  };
  const last = (s: Session) => s.notices.at(-1) ?? '';

  it('넣기·꺼내기는 다음 단계 골드까지, 골드 기록 합계 = 골드', async () => {
    const u = await t.makeUser(`grow${++n}`, AT_SHOP);
    await setup(u, 10_000, 0);
    const s = await join(u);
    expect(s.style).toMatchObject({ level: 0, fund: 0 });

    await fund(s, 'put', 1000);
    expect(s.gold).toBe(9000);
    expect(s.style?.fund).toBe(1000);
    // 다음 단계(3,000G)까지만
    await fund(s, 'put', 99_999);
    expect(s.gold).toBe(7000);
    expect(s.style?.fund).toBe(3000);
    await fund(s, 'put', 100);
    expect(last(s)).toContain('다 찼어요');
    await fund(s, 'take', 500);
    expect(s.gold).toBe(7500);
    expect(s.style?.fund).toBe(2500);
    // 같은 요청 번호는 한 번만
    const r = `f${++req}`;
    await fund(s, 'take', 100, r);
    await fund(s, 'take', 100, r);
    expect(s.style?.fund).toBe(2400);
    // 이상한 값
    for (const bad of [-100, 0, 1.5, 1e300]) await fund(s, 'take', bad);
    expect(s.style?.fund).toBe(2400);
    expect(s.gold).toBe(7600);

    const c = charOf(u);
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(c.id);
      expect(eco.gold).toBe(7600);
      expect(eco.house?.fund).toBe(2400);
      const logs = await t.store.goldLogs(c.id);
      expect(logs.reduce((sum, l) => sum + l.delta, 0)).toBe(eco.gold);
      expect(logs.filter((l) => l.reason === 'houseFund').reduce((a, l) => a + l.delta, 0)).toBe(
        -2400,
      );
    });
    await s.room.leave();
  });

  it('목수에게서 멀면 못 넣음', async () => {
    const u = await t.makeUser(`grow${++n}`, FAR);
    await setup(u, 10_000, 0);
    const s = await join(u, 'town');
    await fund(s, 'put', 1000);
    expect(last(s)).toContain('목수 가까이');
    expect(s.gold).toBe(10_000);
    await s.room.leave();
  });

  it('공사: 저금통·재료가 다 있어야, 시작하면 공사 중 → 다음 날 06:00 완성 (한 번만)', async () => {
    const u = await t.makeUser(`grow${++n}`, AT_SHOP);
    await setup(u, 5000, 20);
    const s = await join(u);
    await fund(s, 'build');
    expect(last(s)).toContain('덜 찼어요');
    await fund(s, 'put', 3000);
    await fund(s, 'build');
    expect(last(s)).toContain('나무 30개');

    // 나무를 채우고 (다시 접속)
    await s.room.leave();
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    eco.inventory = addItem(eco.inventory, 'wood', 15).inventory;
    await t.store.saveEconomy(c.id, eco, []);
    const s2 = await join(u);
    const today = clock.today();
    await fund(s2, 'build');
    expect(last(s2)).toContain('공사를 시작했어요');
    expect(s2.style).toMatchObject({ level: 0, fund: 0, build: { level: 1, readyDay: today + 1 } });
    // 두 번 시작 못 함, 공사 중엔 넣지 못함
    await fund(s2, 'build');
    expect(last(s2)).toContain('공사 중');
    await fund(s2, 'put', 100);
    expect(last(s2)).toContain('공사 중');
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(c.id);
      expect(countItem(e.inventory, 'wood')).toBe(5);
      expect(e.house?.fund ?? 0).toBe(0);
      expect(e.house).toMatchObject({ build: { level: 1, readyDay: today + 1 } });
      expect(e.gold).toBe(2000);
    });

    // 다음 날 06:00 → 완성 알림·저장, 열린 방도 바로
    clock.addDays(1);
    await vi.waitFor(() =>
      expect(s2.notices.some((x) => x.includes('집 공사가 끝났어요'))).toBe(true),
    );
    expect(s2.notices.filter((x) => x.includes('집 공사가 끝났어요'))).toHaveLength(1);
    expect(s2.style).toMatchObject({ level: 1, fund: 0 });
    expect(s2.style?.build).toBeUndefined();
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(c.id);
      expect(e.house?.level).toBe(1);
      expect(e.house?.build).toBeUndefined();
    });
    await s2.room.leave();

    // 다시 들어와도 알림·단계는 그대로 (두 번 오르지 않음)
    const home = await join(u, 'house');
    const st = home.room.state as { houseLevel: number; houseBuilding: boolean };
    await vi.waitFor(() => expect(st.houseLevel).toBe(1));
    expect(st.houseBuilding).toBe(false);
    expect(home.notices.some((x) => x.includes('집 공사가 끝났어요'))).toBe(false);
    await home.room.leave();
  });

  it('집 룸은 주인 단계로, 공사가 끝나면 열려 있는 집도 바로 넓어짐', async () => {
    const u = await t.makeUser(`grow${++n}`, AT_SHOP);
    await setup(u, 5000, 30);
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    const today = clock.today();
    eco.house = {
      owned: [],
      wall: 'wall_cream',
      floor: 'floor_wood',
      build: { level: 1, readyDay: today + 1 },
    };
    await t.store.saveEconomy(c.id, eco, []);
    const home = await join(u, 'house');
    const st = home.room.state as { houseLevel: number; houseBuilding: boolean };
    await vi.waitFor(() => expect(st.houseBuilding).toBe(true));
    expect(st.houseLevel).toBe(0);
    clock.addDays(1);
    await vi.waitFor(() => expect(st.houseLevel).toBe(1));
    expect(st.houseBuilding).toBe(false);
    await home.room.leave();
  });

  it('접속하지 않은 동안 끝난 공사: 들어와 화면이 준비되면(hello) 알림 한 번, 저장', async () => {
    const u = await t.makeUser(`grow${++n}`, AT_SHOP);
    await setup(u, 100, 0);
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    const today = clock.today();
    eco.house = {
      owned: [],
      wall: 'wall_cream',
      floor: 'floor_wood',
      build: { level: 1, readyDay: today },
    };
    await t.store.saveEconomy(c.id, eco, []);
    const s = await join(u, 'shops', false);
    expect(s.notices.some((x) => x.includes('집 공사가 끝났어요'))).toBe(false);
    s.room.send(MESSAGE.hello);
    await vi.waitFor(() =>
      expect(s.notices.filter((x) => x.includes('넓은 거실이 생겼어요'))).toHaveLength(1),
    );
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(c.id);
      expect(e.house?.level).toBe(1);
      expect(e.house?.build).toBeUndefined();
    });
    // 맵을 옮겨 다시 hello를 보내도 또 알리지 않음
    s.room.send(MESSAGE.hello);
    await new Promise((r) => setTimeout(r, 200));
    expect(s.notices.filter((x) => x.includes('집 공사가 끝났어요'))).toHaveLength(1);
    await s.room.leave();
  });
  it('작은 방(2단계): 15,000G·나무 120·돌 80 → 다음 날 상량 알림, 집 룸에 상량한 날', async () => {
    const u = await t.makeUser(`grow${++n}`, AT_SHOP);
    await setup(u, 15_000, 120);
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    eco.inventory = addItem(eco.inventory, 'stone', 80).inventory;
    eco.house = { owned: [], wall: 'wall_cream', floor: 'floor_wood', level: 1 };
    await t.store.saveEconomy(c.id, eco, []);
    const s = await join(u);
    await fund(s, 'put', 15_000);
    await fund(s, 'build');
    expect(last(s)).toContain('공사를 시작했어요');
    const today = clock.today();
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(c.id);
      expect(countItem(e.inventory, 'wood')).toBe(0);
      expect(countItem(e.inventory, 'stone')).toBe(0);
      expect(e.house?.build).toEqual({ level: 2, readyDay: today + 1 });
    });
    const home = await join(u, 'house');
    const st = home.room.state as { houseLevel: number; houseRaised: number };
    await vi.waitFor(() => expect(st.houseLevel).toBe(1));
    expect(st.houseRaised).toBe(0);
    clock.addDays(1);
    await vi.waitFor(() => expect(st.houseLevel).toBe(2));
    expect(st.houseRaised).toBe(today + 2);
    // 주인이 집에 들어오면 마을 접속은 넘겨짐 (계정당 접속 하나) → 알림은 집 안에서
    await vi.waitFor(() => expect(home.notices.some((x) => x.includes('상량'))).toBe(true));
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(c.id);
      expect(e.house).toMatchObject({ level: 2, raised: today + 1 });
    });
    await home.room.leave();
  });

  it('다락(3단계): 계단 꼭대기를 밟으면 다락으로, 다락 바닥 문을 밟으면 계단 아래로 (서버 판정)', async () => {
    // 작은 방 계단 바로 아래(31~32열 5줄)에서 시작
    const u = await t.makeUser(`grow${++n}`, {
      map: 'house',
      x: 32 * TILE_SIZE,
      y: 5 * TILE_SIZE + 8,
    });
    await setup(u, 0, 0);
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    eco.house = { owned: [], wall: 'wall_cream', floor: 'floor_wood', level: 3, raised: 1 };
    await t.store.saveEconomy(c.id, eco, []);
    const home = await join(u, 'house');
    const st = home.room.state as unknown as {
      houseLevel: number;
      players: Map<string, { x: number; y: number }>;
    };
    await vi.waitFor(() => expect(st.houseLevel).toBe(3));
    const me = () => st.players.get(home.room.sessionId)!;
    expect(me().y).toBeLessThan(HOUSE_MAIN_ROWS * TILE_SIZE);
    let seq = 0;
    const walk = async (dir: 'up' | 'down', ticks: number) => {
      const input = encodeInput({
        up: dir === 'up',
        down: dir === 'down',
        left: false,
        right: false,
      });
      for (let i = 0; i < ticks; i++) home.room.send(MESSAGE.move, { seq: ++seq, input });
      await new Promise((res) => setTimeout(res, 900));
    };
    // 위로 8틱(4px씩): 3줄(계단 꼭대기)에 닿으면 다락 바닥 문 위로 옮기고, 남은 걸음은 다락 안에서 위로
    await walk('up', 8);
    await vi.waitFor(() => expect(me().y).toBeGreaterThanOrEqual(HOUSE_MAIN_ROWS * TILE_SIZE));
    expect(me().x).toBe(ATTIC_LANDING.x);
    expect(me().y).toBeLessThanOrEqual(ATTIC_LANDING.y);
    // 아래로 걸어 다락 바닥 문(21줄)을 밟으면 계단 아래(작은 방)로
    await walk('down', 14);
    await vi.waitFor(() => expect(me().y).toBeLessThan(HOUSE_MAIN_ROWS * TILE_SIZE));
    expect(me().x).toBe(STAIRS_LANDING.x);
    expect(me().y).toBeGreaterThanOrEqual(STAIRS_LANDING.y);
    await home.room.leave();
  });

  it('다락 공사 중(아직 2단계)에도 계단 자리·계단으로 가는 길엔 가구를 못 놓음', async () => {
    const u = await t.makeUser(`grow${++n}`, {
      map: 'house',
      x: 29 * TILE_SIZE + 8,
      y: 6 * TILE_SIZE + 8,
    });
    await setup(u, 0, 0);
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    eco.inventory = addItem(emptyInventory(), 'chair', 3).inventory;
    eco.house = {
      owned: [],
      wall: 'wall_cream',
      floor: 'floor_wood',
      level: 2,
      raised: 1,
      build: { level: 3, readyDay: clock.today() + 1 },
    };
    await t.store.saveEconomy(c.id, eco, []);
    const home = await join(u, 'house');
    const st = home.room.state as unknown as { houseLevel: number; decor: Map<string, unknown> };
    await vi.waitFor(() => expect(st.houseLevel).toBe(2));
    const place = async (x: number, y: number) => {
      home.room.send(MESSAGE.useTool, { slot: 0, x, y });
      await new Promise((res) => setTimeout(res, 450));
    };
    // 계단 아래 닿는 자리(31열 6줄)
    await place(31, 6);
    expect(st.decor.has('31,6')).toBe(false);
    expect(last(home)).toContain('길목');
    // 계단 밖이라 놓을 수 있는 칸
    await place(29, 8);
    expect(st.decor.has('29,8')).toBe(true);
    await home.room.leave();
  });

  it('지하(4단계): 거실 바닥 문을 밟으면 지하로, 지하 사다리를 밟으면 바닥 문 위로 (서버 판정)', async () => {
    // 거실 바닥 문(23~24열 10줄) 두 칸 위에서 시작
    const u = await t.makeUser(`grow${++n}`, {
      map: 'house',
      x: 23 * TILE_SIZE + 8,
      y: 8 * TILE_SIZE + 8,
    });
    await setup(u, 0, 0);
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    eco.house = { owned: [], wall: 'wall_cream', floor: 'floor_wood', level: 4, raised: 1 };
    await t.store.saveEconomy(c.id, eco, []);
    const home = await join(u, 'house');
    const st = home.room.state as unknown as {
      houseLevel: number;
      players: Map<string, { x: number; y: number }>;
    };
    await vi.waitFor(() => expect(st.houseLevel).toBe(4));
    const me = () => st.players.get(home.room.sessionId)!;
    let seq = 0;
    const walk = async (dir: 'up' | 'down', ticks: number) => {
      const input = encodeInput({
        up: dir === 'up',
        down: dir === 'down',
        left: false,
        right: false,
      });
      for (let i = 0; i < ticks; i++) home.room.send(MESSAGE.move, { seq: ++seq, input });
      await new Promise((res) => setTimeout(res, 900));
    };
    // 아래로: 10줄(바닥 문)에 닿으면 지하 사다리 아래로, 남은 걸음은 지하 안에서
    await walk('down', 8);
    await vi.waitFor(() => expect(me().y).toBeGreaterThanOrEqual(HOUSE_ATTIC_END * TILE_SIZE));
    expect(me().x).toBe(CELLAR_LANDING.x);
    expect(me().y).toBeGreaterThanOrEqual(CELLAR_LANDING.y);
    // 위로 걸어 사다리(26줄)를 밟으면 거실 바닥 문 위로
    await walk('up', 14);
    await vi.waitFor(() => expect(me().y).toBeLessThan(HOUSE_MAIN_ROWS * TILE_SIZE));
    expect(me().x).toBe(TRAPDOOR_LANDING.x);
    expect(me().y).toBeLessThanOrEqual(TRAPDOOR_LANDING.y);
    await home.room.leave();
  });

  it('지하 공사 중(아직 3단계)에도 바닥 문 자리엔 가구를 못 놓음', async () => {
    const u = await t.makeUser(`grow${++n}`, {
      map: 'house',
      x: 20 * TILE_SIZE + 8,
      y: 9 * TILE_SIZE + 8,
    });
    await setup(u, 0, 0);
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    eco.inventory = addItem(emptyInventory(), 'chair', 3).inventory;
    eco.house = {
      owned: [],
      wall: 'wall_cream',
      floor: 'floor_wood',
      level: 3,
      raised: 1,
      build: { level: 4, readyDay: clock.today() + 1 },
    };
    await t.store.saveEconomy(c.id, eco, []);
    const home = await join(u, 'house');
    const st = home.room.state as unknown as { houseLevel: number; decor: Map<string, unknown> };
    await vi.waitFor(() => expect(st.houseLevel).toBe(3));
    const place = async (x: number, y: number) => {
      home.room.send(MESSAGE.useTool, { slot: 0, x, y });
      await new Promise((res) => setTimeout(res, 450));
    };
    await place(22, 9);
    expect(st.decor.has('22,9')).toBe(false);
    expect(last(home)).toContain('길목');
    await place(20, 7);
    expect(st.decor.has('20,7')).toBe(true);
    await home.room.leave();
  });
});
