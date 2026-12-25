import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  DAYS_PER_SEASON,
  ENERGY_MAX,
  FERT,
  MESSAGE,
  tileCenter,
  tileKey,
  type NoticeMessage,
  type UseToolMessage,
} from '@mmo/shared';
import { addItem, countItem, type Inventory } from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2597;
/** 경작지 위쪽 울타리 입구 (20,17)에 서면 (19~22, 18~19) 흙이 2칸 안 */
const NEAR_SOIL = { map: 'farm', ...tileCenter({ tileX: 20, tileY: 17 }) };
const SOIL = { x: 20, y: 18 };
/** 연못 옆 모래 (31,22) → 물 (32,22) */
const NEAR_POND = { map: 'farm', ...tileCenter({ tileX: 31, tileY: 22 }) };

type Booted = Awaited<ReturnType<typeof bootTestServer>>;

describe('농장', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;

  beforeAll(async () => {
    // 월드 첫날 07:00쯤에서 시작하는 시계 (개발 명령으로 앞당김)
    clock = new WorldClock(Date.now() - 60 * 5000);
    // 난수 고정: 흙이 포근한 날(boosts.ts)에도 거두는 수가 늘 1개
    t = await bootTestServer(PORT, {
      clock,
      devCommands: true,
      saveIntervalMs: 60_000,
      rand: () => 0.99,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function enterFarm(at = NEAR_SOIL) {
    const u = await t.makeUser(`farmer${++n}`, at);
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('farm', { owner: u.account.id });
    const notices: NoticeMessage[] = [];
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m));
    room.onMessage(MESSAGE.clock, () => {});
    return { u, room, notices, sdk };
  }

  const state = (room: Room) => t.colyseus.getRoomById(room.roomId)!.state as MapState;
  const me = (room: Room) => state(room).players.get(room.sessionId)!;
  const tile = (room: Room, x = SOIL.x, y = SOIL.y) => state(room).tiles.get(tileKey(x, y));

  /** 시작 인벤토리: 0 괭이, 1 물뿌리개, 2 낫, 3 시금치 씨앗 15개 */
  const SLOT = { hoe: 0, water: 1, sickle: 2, seed: 3 } as const;
  type Act = {
    tool: keyof typeof SLOT | 'slot';
    x: number;
    y: number;
    crop?: string;
    slot?: number;
  };

  /** 서버 쪽 인벤토리에 아이템을 넣고 그 칸 번호를 돌려줌 (상점이 없는 농장 테스트용) */
  function give(room: Room, itemId: string, qty = 5): number {
    const server = t.colyseus.getRoomById(room.roomId)! as unknown as {
      sims: Map<string, { eco: { inventory: Inventory } }>;
    };
    const sim = server.sims.get(room.sessionId)!;
    const r = addItem(sim.eco.inventory, itemId, qty);
    sim.eco.inventory = r.inventory;
    return r.changed[0]!;
  }

  /** 도구 사용 후 서버 처리를 기다림 (쿨다운 200ms보다 길게). 씨앗은 crop의 씨앗을 넣어서 그 칸으로 */
  async function use(room: Room, act: Act) {
    let slot = act.tool === 'slot' ? act.slot! : SLOT[act.tool];
    if (act.tool === 'seed' && act.crop && act.crop !== 'spinach')
      slot = give(room, `${act.crop}_seed`);
    const msg: UseToolMessage = { slot, x: act.x, y: act.y };
    room.send(MESSAGE.useTool, msg);
    await new Promise((r) => setTimeout(r, 230));
  }

  it('괭이 → 씨앗 → 물, 기력·물 소모', async () => {
    const { room } = await enterFarm();
    await use(room, { tool: 'hoe', ...SOIL });
    expect(tile(room)).toMatchObject({ crop: '', growth: 0 });
    await use(room, { tool: 'seed', ...SOIL, crop: 'spinach' });
    await use(room, { tool: 'water', ...SOIL });
    expect(tile(room)).toMatchObject({ crop: 'spinach', watered: true });
    expect(me(room).energy).toBe(ENERGY_MAX - 2 - 1);
    expect(me(room).water).toBe(39);
    await room.leave();
  });

  it('멀리 있는 칸에 도구를 쓰면 서버가 거부', async () => {
    const { room, notices } = await enterFarm();
    await use(room, { tool: 'hoe', x: 25, y: 24 });
    expect(tile(room, 25, 24)).toBeUndefined();
    expect(notices.at(-1)).toMatchObject({ kind: 'error' });
    expect(notices.at(-1)!.text).toContain('멀어요');
    await room.leave();
  });

  it('흙이 아닌 곳·계절이 아닌 씨앗은 거부, 쿨다운 안의 연속 사용은 무시', async () => {
    const { room, notices } = await enterFarm();
    await use(room, { tool: 'hoe', x: 20, y: 17 }); // 길
    expect(notices.at(-1)!.text).toContain('갈 수 없어요');
    await use(room, { tool: 'hoe', ...SOIL });
    await use(room, { tool: 'seed', ...SOIL, crop: 'pumpkin' });
    expect(notices.at(-1)!.text).toContain('계절');
    room.send(MESSAGE.useTool, { slot: SLOT.hoe, x: 21, y: 18 });
    room.send(MESSAGE.useTool, { slot: SLOT.hoe, x: 22, y: 18 });
    await new Promise((r) => setTimeout(r, 100));
    expect(tile(room, 21, 18)).toBeDefined();
    expect(tile(room, 22, 18)).toBeUndefined();
    await room.leave();
  });

  it('시금치: 3일 물을 주면 수확, 물 안 준 날은 자라지 않음', async () => {
    const { room, notices } = await enterFarm();
    await use(room, { tool: 'hoe', ...SOIL });
    await use(room, { tool: 'seed', ...SOIL, crop: 'spinach' });

    clock.setWeather('sunny');
    clock.addDays(1); // 물을 안 줌 → 그대로
    await vi.waitFor(() => expect(tile(room)!.growth).toBe(0));
    for (let day = 1; day <= 3; day++) {
      clock.setWeather('sunny');
      await use(room, { tool: 'water', ...SOIL });
      clock.addDays(1);
      await vi.waitFor(() => expect(tile(room)!.growth).toBe(day));
    }
    await use(room, { tool: 'sickle', ...SOIL });
    expect(notices.filter((n) => !n.text.startsWith('도감')).at(-1)).toEqual({
      text: '+1 시금치',
      kind: 'harvest',
    });
    expect(notices.at(-1)!.text).toContain('도감에 새로 기록: 시금치');
    expect(tile(room)).toMatchObject({ crop: '', growth: 0 });
    await room.leave();
  });

  it('주인의 농장 칸과 가방은 한 트랜잭션: 저장이 실패하면 둘 다 안 되고, 다음에 둘 다', async () => {
    const { u, room } = await enterFarm();
    await use(room, { tool: 'hoe', ...SOIL }); // 농장 칸 바뀜
    give(room, 'potato', 1); // 가방 바뀜 (수확과 같은 상황)
    const server = t.colyseus.getRoomById(room.roomId) as unknown as {
      flushEconomies(): void;
      sims: Map<string, { saveChain: Promise<void>; ecoDirty: boolean }>;
    };
    const sim = server.sims.get(room.sessionId)!;
    sim.ecoDirty = true;
    const orig = t.store.saveEconomy.bind(t.store);
    let failed = 0;
    const spy = vi.spyOn(t.store, 'saveEconomy').mockImplementation(async (...args) => {
      if (args[0] === u.character.id && failed === 0) {
        failed++;
        throw new Error('DB 잠깐 끊김');
      }
      return orig(...args);
    });
    const potatoes = async () =>
      countItem((await t.store.loadEconomy(u.character.id)).inventory, 'potato');
    try {
      server.flushEconomies();
      await sim.saveChain;
      expect(failed).toBe(1);
      expect(await t.store.loadFarm(u.account.id)).toEqual([]);
      expect(await potatoes()).toBe(0);
      server.flushEconomies();
      await sim.saveChain;
      expect((await t.store.loadFarm(u.account.id)).map((x) => `${x.x},${x.y}`)).toEqual(['20,18']);
      expect(await potatoes()).toBe(1);
    } finally {
      spy.mockRestore();
    }
    await room.leave();
  });

  it('비료: 갈아 둔 칸에 뿌리면 흙이 바뀌고 저장됨, 두 번은 안 되고 빈 땅도 안 됨', async () => {
    const { u, room, notices } = await enterFarm();
    const slot = give(room, 'fertilizer', 3);
    await use(room, { tool: 'slot', slot, ...SOIL });
    expect(notices.some((n) => n.text.includes('갈아 둔 땅'))).toBe(true);
    await use(room, { tool: 'hoe', ...SOIL });
    await use(room, { tool: 'slot', slot, ...SOIL });
    expect(tile(room)?.fert).toBe(FERT.rich);
    expect(notices.some((n) => n.text.includes('비료를 뿌렸어요'))).toBe(true);
    await use(room, { tool: 'slot', slot, ...SOIL });
    expect(notices.some((n) => n.text.includes('이미 비료'))).toBe(true);
    const server = t.colyseus.getRoomById(room.roomId) as unknown as {
      sims: Map<string, { eco: { inventory: Inventory } }>;
    };
    expect(countItem(server.sims.get(room.sessionId)!.eco.inventory, 'fertilizer')).toBe(2);
    await room.leave();
    await vi.waitFor(async () => {
      const tiles = await t.store.loadFarm(u.account.id);
      expect(tiles.find((x) => x.x === SOIL.x && x.y === SOIL.y)?.fert).toBe(FERT.rich);
    });
  });

  it('비 오는 날은 물을 안 줘도 자람', async () => {
    const { room } = await enterFarm();
    await use(room, { tool: 'hoe', ...SOIL });
    await use(room, { tool: 'seed', ...SOIL, crop: 'potato' });
    clock.setWeather('rain');
    await vi.waitFor(() => expect(tile(room)!.watered).toBe(true));
    clock.addDays(1);
    await vi.waitFor(() => expect(tile(room)!.growth).toBe(1));
    await room.leave();
  });

  it('날이 바뀌면 기력 회복, 기력이 없으면 괭이질 못 함', async () => {
    const { room, notices } = await enterFarm();
    const server = t.colyseus.getRoomById(room.roomId)!;
    (server.state as MapState).players.get(room.sessionId)!.energy = 1;
    await use(room, { tool: 'hoe', ...SOIL });
    expect(notices.at(-1)!.text).toContain('기력');
    clock.addDays(1);
    await vi.waitFor(() => expect(me(room).energy).toBe(ENERGY_MAX));
    await room.leave();
  });

  it('연못에서 물뿌리개 채우기', async () => {
    const { room } = await enterFarm(NEAR_POND);
    const server = t.colyseus.getRoomById(room.roomId)!;
    (server.state as MapState).players.get(room.sessionId)!.water = 0;
    await use(room, { tool: 'water', x: 32, y: 22 });
    expect(me(room).water).toBe(40);
    await room.leave();
  });

  it('눈 오는 날 얼어붙은 연못: 얼음을 깨서 물을 채움', async () => {
    clock.setWeather('snow');
    const { room } = await enterFarm(NEAR_POND);
    const notices: string[] = [];
    room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
    const server = t.colyseus.getRoomById(room.roomId)!;
    (server.state as MapState).players.get(room.sessionId)!.water = 0;
    await use(room, { tool: 'water', x: 32, y: 22 });
    expect(me(room).water).toBe(40);
    await vi.waitFor(() => expect(notices.some((n) => n.includes('얼음을 깨서'))).toBe(true));
    clock.setWeather('sunny');
    await room.leave();
  });

  it('계절이 바뀌면 지난 계절 작물은 시든 덩굴, 낫으로 치움', async () => {
    const { room } = await enterFarm();
    // 지금 계절의 작물을 심어야 하므로 계절 첫날로 맞춤
    clock.nextSeason();
    const season = clock.time().season;
    const crop = { spring: 'spinach', summer: 'tomato', autumn: 'carrot', winter: 'broccoli' }[
      season
    ];
    await use(room, { tool: 'hoe', ...SOIL });
    await use(room, { tool: 'seed', ...SOIL, crop });
    // 농사 Lv7부터는 비를 맞고 다 자란 것도 짚 없이 시듦 (그 전에는 secrets.test.ts)
    const core = t.colyseus.getRoomById(room.roomId) as unknown as {
      sims: Map<string, { eco: { skills: { farming: number } } }>;
    };
    core.sims.get(room.sessionId)!.eco.skills.farming = 5000;
    const notices: string[] = [];
    room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
    clock.nextSeason();
    await vi.waitFor(() => expect(tile(room)!.withered).toBe(true));
    // 계절 첫날 아침: 이번 계절 작물 안내
    await vi.waitFor(() => expect(notices.some((n) => n.includes('이번 계절 작물'))).toBe(true));
    await use(room, { tool: 'sickle', ...SOIL });
    expect(tile(room)).toMatchObject({ crop: '', withered: false });
    await room.leave();
  });

  it('접속하지 않은 동안 지나간 날도 다시 들어오면 계산됨', async () => {
    const first = await enterFarm();
    const { room, u } = first;
    clock.addDays(1);
    clock.setWeather('sunny');
    await use(room, { tool: 'hoe', ...SOIL });
    await use(room, { tool: 'seed', ...SOIL, crop: cropNow() });
    await use(room, { tool: 'water', ...SOIL });
    const roomId = room.roomId;
    await room.leave();
    // 마지막 사람이 나가면 룸이 닫히면서 농장 저장
    await vi.waitFor(() => expect(t.colyseus.getRoomById(roomId)).toBeFalsy());
    await vi.waitFor(async () => expect(await t.store.loadFarm(u.account.id)).toHaveLength(1));

    // 로그아웃한 동안 하루 지남 (어제 물 줬으니 1일 성장)
    clock.addDays(1);
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const again = await sdk.joinOrCreate('farm', { owner: u.account.id });
    expect(tile(again)!.growth).toBe(1);
    await again.leave();
  });

  it('town에서는 도구를 못 씀', async () => {
    const u = await t.makeUser(`farmer${++n}`);
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('town', {});
    const got = new Promise<NoticeMessage>((r) => room.onMessage(MESSAGE.notice, r));
    room.send(MESSAGE.useTool, { slot: 0, x: 29, y: 22 });
    expect((await got).kind).toBe('error');
    await room.leave();
  });

  it('개발 명령으로 시계가 바뀌면 접속자에게 알림', async () => {
    const { room } = await enterFarm();
    const got = new Promise<{ serverTimeMs: number }>((r) => room.onMessage(MESSAGE.clock, r));
    const before = clock.today();
    // 날짜 넘기기는 되돌릴 수 없어서 /확인 코드를 한 번 더
    const ask = new Promise<{ lines: string[] }>((r) => room.onMessage(MESSAGE.gmReply, r));
    room.send(MESSAGE.dev, { command: '/day 2' });
    const code = /\/확인 ([A-Z0-9]{4})/.exec((await ask).lines.join('\n'))![1];
    room.send(MESSAGE.dev, { command: `/confirm ${code}` });
    expect((await got).serverTimeMs).toBeGreaterThan(Date.now());
    await vi.waitFor(() => expect(state(room).day).toBe(before + 2));
    await room.leave();
  });

  function cropNow() {
    return { spring: 'spinach', summer: 'tomato', autumn: 'carrot', winter: 'broccoli' }[
      clock.time().season
    ];
  }
});

describe('WorldClock', () => {
  const make = () => {
    let real = 1_000_000;
    const clock = new WorldClock(real, () => real);
    return { clock, advance: (ms: number) => (real += ms) };
  };

  it('시각 바꾸기는 오늘 안에서만, 날짜 넘기기는 다음 날 06:00, 계절 넘기기는 다음 계절 1일', () => {
    const { clock } = make();
    clock.setTime(18, 30);
    expect(clock.time()).toMatchObject({ absoluteDay: 0, hour: 18, minute: 30 });
    clock.setTime(2, 0);
    expect(clock.time()).toMatchObject({ absoluteDay: 0, hour: 2 });
    clock.addDays();
    expect(clock.time()).toMatchObject({ absoluteDay: 1, hour: 6 });
    clock.addDays(3);
    expect(clock.today()).toBe(4);
    clock.nextSeason();
    expect(clock.time()).toMatchObject({ absoluteDay: DAYS_PER_SEASON, season: 'summer', day: 1 });
  });

  it('날씨 바꾸기는 오늘만, 저장해 둔 시계로 되살리기 (날짜는 뒤로 가지 않음)', () => {
    const { clock } = make();
    clock.addDays(5);
    clock.setWeather('rain');
    expect(clock.weather(5)).toBe('rain');
    const saved = clock.snapshot();
    const { clock: again } = make();
    again.restore(saved);
    expect(again.today()).toBe(5);
    expect(again.weather(5)).toBe('rain');
    // 이미 더 앞선 시계면 저장값으로 되돌리지 않음
    again.addDays(2);
    again.restore(saved);
    expect(again.today()).toBe(7);
    again.restore(null);
    expect(again.today()).toBe(7);
  });

  it('바뀌면 알림', () => {
    const { clock } = make();
    let calls = 0;
    const off = clock.onChange(() => calls++);
    clock.addDays(1);
    off();
    clock.addDays(1);
    expect(calls).toBe(1);
  });
});
