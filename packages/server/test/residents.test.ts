// 주민과 친해지기 (shared/src/residents.ts): 마을의 주민에게 하루 한 번 말 걸기 +10, 하트가 오르면 선물
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  RESIDENTS,
  BIRTHDAY_POINTS,
  isBirthday,
  residentMap,
  type Weather,
  RESIDENT_SCHEDULES,
  RESIDENT_CHATS,
  HEART_CALL_RANGE,
  CHAT_BEST_POINTS,
  WANDER_RADIUS,
  nearestSpot,
  spawnSpots,
  TALK_POINTS,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  tileCenter,
  requestDay,
  treatDue,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type ResidentsMessage,
  type ResidentGiftMessage,
  type ResidentTalkMessage,
  rainWalkStop,
  residentActivity,
  bouquetFor,
  FAV_FLOWERS,
  BOUQUET_FAV_BONUS,
  GIFT_LOVE_POINTS,
  TOWN_CHAPTERS,
  TOWN2_CHAPTERS,
  emptyCollection,
  BOUQUET_POINTS,
  BOUQUET_THANKS,
  FAV_VASES,
  FAV_VASE_GIFTS,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import { syncResidents, wanderCritters } from '../src/rooms/features/spawns.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2631;
const town = mapInfo('town');
const solip = RESIDENTS[0]!;

describe('주민과 친해지기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock,
      saveIntervalMs: 60_000,
      rand: () => 0.99, // 주민이 돌아다니지 않게
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('마을에 주민 5명, 말을 걸면 말풍선 + 하루 한 번 친밀도, 하트가 오르면 선물', async () => {
    const u = await t.makeUser('rs1');
    await t.store.saveEconomy(
      u.character.id,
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
        // 하트 1까지 5 남음
        residents: { [solip.id]: { points: 95, talkDay: -1, gifted: 0 } },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const s = {
      slots: [] as Inventory,
      talk: [] as ResidentTalkMessage[],
      bonds: null as ResidentsMessage | null,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => s.talk.push(m));
    room.onMessage(MESSAGE.residents, (m: ResidentsMessage) => (s.bonds = m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });

    // 서버 쪽 주민을 내 발밑으로 (자리가 무작위라서)
    const server = t.colyseus.getRoomById(room.roomId) as unknown as { state: MapState };
    const kinds: string[] = [];
    let solipId = '';
    server.state.spawns.forEach((sp, id) => {
      if (sp.kind !== 'resident') return;
      kinds.push(sp.item);
      if (sp.item === solip.id) {
        solipId = id;
        sp.x = town.spawn.tileX;
        sp.y = town.spawn.tileY - 1;
      }
    });
    // 등대지기는 저녁·밤엔 등대언덕에 있음 (지금 게임 시각에 마을에 있을 주민만)
    const clockNow = (server as unknown as { worldClock: { time(): { hour: number } } }).worldClock;
    const weather = (server.state as unknown as { weather: Weather }).weather;
    expect(kinds.sort()).toEqual(
      RESIDENTS.filter((r) => residentMap(r.id, clockNow.time().hour, weather) === 'town')
        .map((r) => r.id)
        .sort(),
    );

    room.send(MESSAGE.spawnHit, { id: solipId, slot: 0 });
    await vi.waitFor(() => expect(s.talk[0]?.text).toContain(solip.name));
    await vi.waitFor(() =>
      expect(countItem(s.slots, solip.gifts[0].itemId)).toBe(solip.gifts[0].quantity),
    );
    await vi.waitFor(() =>
      expect(s.bonds?.bonds[solip.id]).toEqual({
        points: 95 + TALK_POINTS,
        talkDay: requestDay(Date.now()),
        gifted: 1,
      }),
    );

    // 같은 날 다시: 말은 하지만 친밀도는 그대로
    await new Promise((r) => setTimeout(r, 300));
    room.send(MESSAGE.spawnHit, { id: solipId, slot: 0 });
    await vi.waitFor(() => expect(s.talk).toHaveLength(2));
    expect(s.bonds?.bonds[solip.id]?.points).toBe(95 + TALK_POINTS);

    await room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.residents?.[solip.id]?.gifted).toBe(1);
    });
  });

  it('하트 2 고르기 대화: 대답을 고르면 친밀도(+15 또는 +5)와 그 대답에 맞는 말, 한 번만', async () => {
    const u = await t.makeUser('rs-chat');
    const day = requestDay(Date.now());
    await t.store.saveEconomy(
      u.character.id,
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
        // 하트 2, 선물은 다 받았고 하트 1 대화는 끝냄, 오늘은 아직 말을 걸지 않음
        residents: { bori: { points: 200, talkDay: day - 1, gifted: 2, chats: [1] } },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const talk: ResidentTalkMessage[] = [];
    let bonds: ResidentsMessage | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m));
    room.onMessage(MESSAGE.residents, (m: ResidentsMessage) => (bonds = m));
    const server = t.colyseus.getRoomById(room.roomId) as unknown as { state: MapState };
    let boriId = '';
    server.state.spawns.forEach((sp, id) => {
      if (sp.kind === 'resident' && sp.item === 'bori') {
        boriId = id;
        sp.x = town.spawn.tileX;
        // 고르기 대화가 남았으면 몇 칸 밖에서도 부를 수 있음 (화면에서 걸어옴), 더 멀면 안 됨
        sp.y = town.spawn.tileY - HEART_CALL_RANGE - 1;
      }
    });
    const bori = server.state.spawns.get(boriId)!;
    const sims = (server as unknown as RoomCore).sims;
    const wait = () => new Promise((r) => setTimeout(r, 400));
    room.send(MESSAGE.spawnHit, { id: boriId, slot: 0, call: true });
    await wait();
    bori.y = town.spawn.tileY - HEART_CALL_RANGE;
    room.send(MESSAGE.spawnHit, { id: boriId, slot: 0 });
    await wait();
    expect(talk).toHaveLength(0);
    // 부르면 대화만 열리고 하루 친밀도는 그대로 (곁에서 말을 걸 때). 가까이서 불러도 같음
    const sim = [...sims.values()][0]!;
    const before = structuredClone(sim.eco.residents);
    room.send(MESSAGE.spawnHit, { id: boriId, slot: 0, call: true });
    await vi.waitFor(() => expect(talk[0]?.chat?.heart).toBe(2));
    bori.y = town.spawn.tileY - 2;
    await wait();
    room.send(MESSAGE.spawnHit, { id: boriId, slot: 0, call: true });
    await vi.waitFor(() => expect(talk[1]?.chat?.heart).toBe(2));
    expect(sim.eco.residents).toEqual(before);
    talk.shift();
    bori.y = town.spawn.tileY - HEART_CALL_RANGE;
    const chat = RESIDENT_CHATS.bori![2]!;
    expect(talk[0]!.text).toContain(chat.question);
    expect(talk[0]!.chat!.options).toEqual(chat.options.map((o) => o.text));

    // 다른 하트·없는 대답은 무시, 맞는 대답은 한 번만
    room.send(MESSAGE.residentChoice, { residentId: 'bori', heart: 4, choice: 0 });
    room.send(MESSAGE.residentChoice, { residentId: 'bori', heart: 2, choice: 7 });
    room.send(MESSAGE.residentChoice, { residentId: 'bori', heart: 2, choice: 0 });
    room.send(MESSAGE.residentChoice, { residentId: 'bori', heart: 2, choice: 1 });
    await vi.waitFor(() => expect(talk.at(-1)?.text).toContain(chat.options[0]!.reply));
    await new Promise((r) => setTimeout(r, 200));
    expect(talk).toHaveLength(2);
    expect(bonds!.bonds.bori?.points).toBe(200 + CHAT_BEST_POINTS);

    // 다시 말을 걸면 평소 말 (대화는 끝남) — 이제는 가까이 가야 함
    room.send(MESSAGE.spawnHit, { id: boriId, slot: 0 });
    await new Promise((r) => setTimeout(r, 400));
    expect(talk).toHaveLength(2);
    bori.y = town.spawn.tileY - 1;
    room.send(MESSAGE.spawnHit, { id: boriId, slot: 0 });
    await vi.waitFor(() => expect(talk).toHaveLength(3));
    expect(talk[2]!.chat).toBeUndefined();
    await room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.residents?.bori?.chats).toEqual([1, 2]);
    });
  });

  it('고르기 대화 중 주민이 다른 맵(모닥불 모임)으로 가도 대답은 알림으로 받음', async () => {
    clock.setWeather('sunny');
    clock.setTime(12, 0);
    const u = await t.makeUser('rs-chat-move');
    const day = requestDay(Date.now());
    await t.store.saveEconomy(
      u.character.id,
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
        residents: { bori: { points: 200, talkDay: day, gifted: 2, chats: [1] } },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const talk: ResidentTalkMessage[] = [];
    const notices: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m));
    room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    syncResidents(server);
    let boriId = '';
    server.state.spawns.forEach((sp, id) => {
      if (sp.kind === 'resident' && sp.item === 'bori') {
        boriId = id;
        sp.x = town.spawn.tileX;
        sp.y = town.spawn.tileY - 1;
      }
    });
    room.send(MESSAGE.spawnHit, { id: boriId, slot: 0 });
    await vi.waitFor(() => expect(talk[0]?.chat?.heart).toBe(2));
    // 맑은 저녁이 되어 보리는 바닷가 모닥불로 (마을에서 사라짐)
    clock.setTime(18, 0);
    syncResidents(server);
    expect(server.state.spawns.has(boriId)).toBe(false);
    const chat = RESIDENT_CHATS.bori![2]!;
    room.send(MESSAGE.residentChoice, { residentId: 'bori', heart: 2, choice: 0 });
    await vi.waitFor(() =>
      expect(notices.some((n) => n.includes(chat.options[0]!.reply))).toBe(true),
    );
    clock.setTime(12, 0);
    await room.leave();
  });

  it('작은 선물: 하트 3 이상이면 주민마다 5일에 한 번, 그날 처음 말을 걸 때 계절 물건', async () => {
    const u = await t.makeUser('rs-treat');
    const day = requestDay(Date.now());
    const season = clock.time().season;
    // 하트 3, 하트 선물·대화는 다 끝냄, 오늘 아직 말 안 함
    const bond = { points: 300, talkDay: day - 1, gifted: 3, chats: [1, 2, 3] };
    const who = RESIDENTS.find((r) => treatDue(r, bond, day, season))!;
    const treat = treatDue(who, bond, day, season)!;
    await t.store.saveEconomy(
      u.character.id,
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
        residents: { [who.id]: bond },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    // 등대지기도 마을에 있는 낮으로
    clock.setTime(12, 0);
    clock.setWeather('sunny');
    const room: Room = await sdk.joinOrCreate('town', {});
    syncResidents(t.colyseus.getRoomById(room.roomId) as unknown as RoomCore);
    let slots: Inventory = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) slots[i] = slot;
    });
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });
    const server = t.colyseus.getRoomById(room.roomId) as unknown as { state: MapState };
    let id = '';
    server.state.spawns.forEach((sp, sid) => {
      if (sp.kind === 'resident' && sp.item === who.id) {
        id = sid;
        sp.x = town.spawn.tileX;
        sp.y = town.spawn.tileY - 1;
      }
    });
    room.send(MESSAGE.spawnHit, { id, slot: 0 });
    await vi.waitFor(() => expect(countItem(slots, treat.itemId)).toBe(treat.quantity));
    // 같은 날 다시 말을 걸어도 또 주지 않음
    await new Promise((r) => setTimeout(r, 300));
    room.send(MESSAGE.spawnHit, { id, slot: 0 });
    await new Promise((r) => setTimeout(r, 400));
    expect(countItem(slots, treat.itemId)).toBe(treat.quantity);
    await room.leave();
  });

  it('하루 일과: 시간대가 바뀌면 그 자리로 한 칸씩 걸어가서 근처에 머묾', async () => {
    const u = await t.makeUser('rs-sched');
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    room.onMessage('*', () => {});
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const reach = spawnSpots('town');
    const at = () => {
      let at: { x: number; y: number } | undefined;
      server.state.spawns.forEach((s) => {
        if (s.kind === 'resident' && s.item === 'solip') at = { x: s.x, y: s.y };
      });
      return at!;
    };
    const walkTo = (anchor: { x: number; y: number }) => {
      const target = nearestSpot(reach, anchor)!;
      const dist = () => Math.abs(at().x - target.x) + Math.abs(at().y - target.y);
      let steps = 0;
      while (dist() > WANDER_RADIUS && steps < 300) {
        const before = at();
        wanderCritters(server);
        const after = at();
        // 멀 때는 한 번에 한 칸씩만
        expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
        steps++;
      }
      return { dist: dist(), steps };
    };
    clock.setWeather('sunny');
    clock.setTime(12, 0); // 낮
    const day = walkTo(RESIDENT_SCHEDULES.solip!.day);
    expect(day.dist).toBeLessThanOrEqual(WANDER_RADIUS);
    clock.setTime(18, 0); // 저녁 (보리·물결은 맑은 저녁 모닥불이라 소립으로)
    const evening = walkTo(RESIDENT_SCHEDULES.solip!.evening);
    expect(evening.dist).toBeLessThanOrEqual(WANDER_RADIUS);
    expect(evening.steps).toBeGreaterThan(5); // 낮 자리에서 저녁 자리까지 실제로 걸어감
    // 도착하면 그 근처에만 (rand 0.99라 제자리)
    const here = at();
    for (let i = 0; i < 10; i++) wanderCritters(server);
    expect(at()).toEqual(here);
    await room.leave();
  });

  it('앉기·낚시: 일과 자리 그 칸까지 걸어가서 돌아다니지 않음', async () => {
    const u = await t.makeUser('rs-sit');
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    room.onMessage('*', () => {});
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const ctx = (server as unknown as { ctx: { rand: () => number } }).ctx;
    const old = ctx.rand;
    const morak = () => {
      let at: { x: number; y: number } | undefined;
      server.state.spawns.forEach((s) => {
        if (s.kind === 'resident' && s.item === 'morak') at = { x: s.x, y: s.y };
      });
      return at!;
    };
    try {
      clock.setWeather('sunny');
      clock.setTime(18, 0); // 저녁: 광장에서 접이 의자 (sit)
      expect(residentActivity('morak', 18, 'sunny')).toBe('sit');
      const target = nearestSpot(spawnSpots('town'), RESIDENT_SCHEDULES.morak!.evening)!;
      for (let i = 0; i < 300 && (morak().x !== target.x || morak().y !== target.y); i++)
        wanderCritters(server);
      expect(morak()).toEqual(target);
      // 돌아다닐 rand(0)여도 그 칸에 그대로
      ctx.rand = () => 0;
      for (let i = 0; i < 20; i++) wanderCritters(server);
      expect(morak()).toEqual(target);
    } finally {
      ctx.rand = old;
    }
    await room.leave();
  });

  it('우산 산책: 비 오는 낮엔 웅덩이 옆 자리 1칸 안까지 걸어가고 그 둘레에 머묾', async () => {
    const u = await t.makeUser('rs-rainwalk');
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    room.onMessage('*', () => {});
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const ctx = (server as unknown as { ctx: { rand: () => number } }).ctx;
    const old = ctx.rand;
    const solip = () => {
      let at: { x: number; y: number } | undefined;
      server.state.spawns.forEach((s) => {
        if (s.kind === 'resident' && s.item === 'solip') at = { x: s.x, y: s.y };
      });
      return at!;
    };
    try {
      clock.setWeather('rain');
      for (const hour of [12, 13]) {
        clock.setTime(hour, 0);
        const stand = rainWalkStop('solip', hour, 'rain')!.stand;
        const dist = () => Math.abs(solip().x - stand.x) + Math.abs(solip().y - stand.y);
        ctx.rand = old;
        for (let i = 0; i < 300 && dist() > 1; i++) wanderCritters(server);
        expect(dist()).toBeLessThanOrEqual(1);
        // 돌아다녀도(rand 0) 멀리 가지 않음 — 벗어나면 다시 옆으로
        ctx.rand = () => 0;
        for (let i = 0; i < 20; i++) {
          wanderCritters(server);
          expect(dist()).toBeLessThanOrEqual(2);
        }
      }
    } finally {
      ctx.rand = old;
      clock.setWeather('sunny');
    }
    await room.leave();
  });

  it('등대지기: 저녁이 되면 마을에서 사라지고 등대언덕 등대 앞에 나타남, 아침엔 다시 마을', async () => {
    // 등대언덕에서 접속 (함께 쓰는 맵은 포털로 오거나 마지막에 있던 맵만) → 마을은 어디서든
    const u = await t.makeUser('rs-keeper', { ...tileCenter(mapInfo('hill').spawn), map: 'hill' });
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const hill: Room = await sdk.joinOrCreate('hill', {});
    const town: Room = await sdk.joinOrCreate('town', {});
    town.onMessage('*', () => {});
    hill.onMessage('*', () => {});
    const rooms = [town, hill].map((r) => t.colyseus.getRoomById(r.roomId) as unknown as RoomCore);
    const has = (room: RoomCore) => {
      let found = false;
      room.state.spawns.forEach((s) => {
        if (s.kind === 'resident' && s.item === 'neoul') found = true;
      });
      return found;
    };
    clock.setWeather('sunny');
    clock.setTime(12, 0);
    rooms.forEach(syncResidents);
    expect(rooms.map(has)).toEqual([true, false]);
    clock.setTime(19, 0);
    rooms.forEach(syncResidents);
    expect(rooms.map(has)).toEqual([false, true]);
    // 다른 주민은 마을 그대로, 등대언덕엔 등대지기만
    let others = 0;
    rooms[1]!.state.spawns.forEach((s) => {
      if (s.kind === 'resident' && s.item !== 'neoul') others++;
    });
    expect(others).toBe(0);
    clock.setTime(8, 0);
    rooms.forEach(syncResidents);
    expect(rooms.map(has)).toEqual([true, false]);
    await town.leave();
    await hill.leave();
  });

  it('생일: 좋아하는 것을 들고 말을 걸면 생일 선물 (+60, 생일마다 한 번), 아니면 생일 말', async () => {
    const today = clock.today();
    let d = today;
    while (!isBirthday(solip, d)) d++;
    clock.addDays(d - today);
    clock.setTime(12, 0);
    clock.setWeather('sunny');
    const u = await t.makeUser('rs-bday');
    const inventory = emptyInventory();
    inventory[0] = { itemId: solip.likes[0]!, quantity: 2 };
    inventory[1] = { itemId: 'stone', quantity: 1 };
    await t.store.saveEconomy(
      u.character.id,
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
        residents: { [solip.id]: { points: 0, talkDay: -1, gifted: 0 } },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const talk: string[] = [];
    let bonds: ResidentsMessage | null = null;
    let slots: Inventory = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m.text));
    room.onMessage(MESSAGE.residents, (m: ResidentsMessage) => (bonds = m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) slots[i] = slot;
    });
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    server.checkDay(true);
    expect(server.state.day).toBe(d);
    let id = '';
    server.state.spawns.forEach((sp, sid) => {
      if (sp.kind === 'resident' && sp.item === solip.id) {
        id = sid;
        sp.x = town.spawn.tileX;
        sp.y = town.spawn.tileY - 1;
      }
    });
    // 좋아하지 않는 것(돌)을 들고 말을 걸면 생일 말만, 돌은 그대로
    room.send(MESSAGE.spawnHit, { id, slot: 1 });
    await vi.waitFor(() => expect(talk.at(-1)).toContain(solip.birthdayLine));
    expect(slots[1]?.quantity).toBe(1);
    await new Promise((r) => setTimeout(r, 400));
    // 좋아하는 것: 하나만 받고 친밀도 +60, 생일 기록
    room.send(MESSAGE.spawnHit, { id, slot: 0 });
    await vi.waitFor(() => expect(talk.at(-1)).toContain(solip.birthdayThanks));
    await vi.waitFor(() => expect(slots[0]?.quantity).toBe(1));
    await vi.waitFor(() => expect(bonds!.bonds[solip.id]?.bday).toBe(d));
    const points = bonds!.bonds[solip.id]!.points;
    expect(points).toBe(10 + BIRTHDAY_POINTS);
    // 같은 생일에 또 들고 가도 받지 않음
    await new Promise((r) => setTimeout(r, 400));
    room.send(MESSAGE.spawnHit, { id, slot: 0 });
    await new Promise((r) => setTimeout(r, 400));
    expect(slots[0]?.quantity).toBe(1);
    expect(talk.at(-1)).not.toContain(solip.birthdayThanks);
    await room.leave();
  });

  it('생일 감사 편지: 생일 선물을 준 다음 날 접속하면 주민 편지 + 요리 (그 생일에 한 번)', async () => {
    const u = await t.makeUser('rs-thanks');
    const base = {
      gold: 0,
      inventoryReady: true,
      inventory: emptyInventory(),
      shipping: [],
      skills: emptySkills(),
      gathered: {},
      farmLevel: 0,
      decor: [],
      bag: emptyBag(),
    };
    const bday = clock.today() - 1;
    await t.store.saveEconomy(
      u.character.id,
      { ...base, residents: { [solip.id]: { points: 70, talkDay: -1, gifted: 0, bday } } },
      [],
    );
    const join = async () => {
      const sdk = new Client(`http://localhost:${PORT}`);
      sdk.auth.token = u.token;
      const room: Room = await sdk.joinOrCreate('town', {});
      const notices: string[] = [];
      room.onMessage('*', () => {});
      room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
      room.send(MESSAGE.hello, {});
      return { room, notices };
    };
    const a = await join();
    await vi.waitFor(() => expect(a.notices.some((n) => n.includes('감사 편지'))).toBe(true));
    let mails = await t.store.listMail(u.character.id);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({
      fromName: solip.name,
      text: solip.thankLetter,
      itemId: solip.thankGift,
      quantity: 1,
      gold: 0,
    });
    await a.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(u.character.id)).residents?.[solip.id]?.thanked).toBe(bday),
    );
    // 다시 접속: 이번 생일 편지는 받았으니 또 오지 않음
    const b = await join();
    await new Promise((r) => setTimeout(r, 500));
    expect(b.notices.some((n) => n.includes('감사 편지'))).toBe(false);
    await b.room.leave();
    // 경제 저장이 실패해 thanked를 잃어도 (편지 표시가 있으니) 편지는 한 번만
    await t.store.saveEconomy(
      u.character.id,
      { ...base, residents: { [solip.id]: { points: 70, talkDay: -1, gifted: 0, bday } } },
      [],
    );
    const c = await join();
    await new Promise((r) => setTimeout(r, 500));
    expect(c.notices.some((n) => n.includes('감사 편지'))).toBe(false);
    mails = await t.store.listMail(u.character.id);
    expect(mails).toHaveLength(1);
    await c.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(u.character.id)).residents?.[solip.id]?.thanked).toBe(bday),
    );
  });
  it('평소 선물: 말을 건 뒤 선물할까요?, 좋아함 +20, 별로는 받지 않음, 바뀐 칸·하루 두 번·고르기 대화·이야기 물건은 거절', async () => {
    clock.setTime(12, 0);
    clock.setWeather('sunny');
    // 앞 시험이 시계를 생일로 옮겼을 수 있음 — 생일이 아닌 날로
    if (isBirthday(solip, clock.today())) clock.addDays(1);
    const u = await t.makeUser('rs-dailygift');
    const inventory = emptyInventory();
    inventory[0] = { itemId: 'mushroom', quantity: 2 };
    inventory[1] = { itemId: 'iron_bar', quantity: 2 };
    inventory[2] = { itemId: 'potato', quantity: 2 };
    inventory[3] = { itemId: 'tteokguk', quantity: 1 };
    await t.store.saveEconomy(
      u.character.id,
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
        residents: { [solip.id]: { points: 30, talkDay: -1, gifted: 0 } },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const talk: string[] = [];
    const notices: string[] = [];
    let slots: Inventory = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m.text));
    room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) slots[i] = slot;
    });
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    let id = '';
    server.state.spawns.forEach((sp, sid) => {
      if (sp.kind === 'resident' && sp.item === solip.id) {
        id = sid;
        sp.x = town.spawn.tileX;
        sp.y = town.spawn.tileY - 1;
      }
    });
    const asks: ResidentGiftMessage[] = [];
    room.onMessage(MESSAGE.residentGiftAsk, (m: ResidentGiftMessage) => asks.push(m));
    const talkWith = async (slot: number) => {
      const n = talk.length;
      await new Promise((r) => setTimeout(r, 300));
      room.send(MESSAGE.spawnHit, { id, slot });
      await vi.waitFor(() => expect(talk.length).toBeGreaterThan(n));
      await new Promise((r) => setTimeout(r, 200));
    };
    // 선물감을 들고 말을 걸면 "선물할까요?" (그날 첫 말이라 친밀도 +TALK_POINTS)
    await talkWith(2);
    expect(asks).toEqual([{ id, slot: 2, itemId: 'potato' }]);
    // 도구·귀속 물건이면 묻지 않음
    await talkWith(3);
    expect(asks.length).toBe(1);
    // 알림을 기다림 (도감·소풍 같은 다른 알림이 섞여도 — 그 답 알림이 올 때까지)
    const gift = async (slot: number, itemId: string, want: string) => {
      const n = notices.length;
      room.send(MESSAGE.residentGift, { id, slot, itemId });
      await vi.waitFor(() => expect(notices.slice(n).some((x) => x.includes(want))).toBe(true));
    };
    // 별로인 것: 받지 않음
    await gift(1, 'iron_bar', '반기지');
    expect(talk.at(-1)).toContain(solip.giftLines.meh);
    expect(slots[1]?.quantity).toBe(2);
    // 칸이 바뀌었으면(다른 물건) 거절, 귀속 물건은 선물 아님
    await gift(0, 'potato', '선물하려던 칸이 바뀌었어요');
    await gift(3, 'tteokguk', '주민 선물로 줄 수 없어요');
    // 좋아하는 것: 받음
    await gift(0, 'mushroom', `+${GIFT_LOVE_POINTS}`);
    expect(talk.at(-1)).toContain(solip.giftLines.love);
    await vi.waitFor(() => expect(slots[0]?.quantity).toBe(1));
    // 오늘 줬으면 말을 걸어도 묻지 않음
    await talkWith(2);
    expect(asks.length).toBe(1);
    // 같은 날 또: 그대로
    await gift(2, 'potato', '오늘은');
    expect(slots[2]?.quantity).toBe(2);
    // 고르기 대화가 남았으면 이야기부터 (하트 1이 됐지만 대화 전)
    const sim = server.sims.get(room.sessionId)!;
    const saved = sim.eco.residents![solip.id]!;
    sim.eco.residents![solip.id] = { ...saved, points: 150, giftDay: undefined };
    await gift(2, 'potato', '먼저 말을 걸어요');
    expect(slots[2]?.quantity).toBe(2);
    sim.eco.residents![solip.id] = saved;
    // 마을 이야기 2부: 이끼꽃 장이 솔잎 차례면 (모자라도) 이끼꽃은 이야기로
    expect(TOWN2_CHAPTERS[1]!.who).toBe(solip.id);
    sim.eco.residents![solip.id] = { ...saved, giftDay: undefined };
    const col = sim.eco.collection;
    sim.eco.collection = {
      ...(col ?? emptyCollection()),
      town: { ch: TOWN_CHAPTERS.length, day: 0 },
      town2: { ch: 1, day: 0 },
    };
    sim.eco.inventory[4] = { itemId: 'moss_bloom', quantity: 1 };
    await gift(4, 'moss_bloom', '부탁에 쓸');
    expect(sim.eco.inventory[4]?.quantity).toBe(1);
    sim.eco.collection = col;
    sim.eco.residents![solip.id] = saved;
    await room.leave();
    await vi.waitFor(async () => {
      const r = (await t.store.loadEconomy(u.character.id)).residents?.[solip.id];
      expect(r?.points).toBe(30 + TALK_POINTS + GIFT_LOVE_POINTS);
      expect(r?.giftDay).toBe(clock.today());
    });
  });
  it('꽃다발: 주민마다 하루 한 번 친밀도 +10, 같은 날 또 주면 그대로', async () => {
    clock.setTime(12, 0);
    clock.setWeather('sunny');
    const u = await t.makeUser('rs-bouquet');
    const inventory = emptyInventory();
    inventory[0] = { itemId: bouquetFor(1), quantity: 2 };
    await t.store.saveEconomy(
      u.character.id,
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
        residents: { [solip.id]: { points: 30, talkDay: -1, gifted: 0 } },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const talk: string[] = [];
    const notices: string[] = [];
    let slots: Inventory = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m.text));
    room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) slots[i] = slot;
    });
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    let id = '';
    server.state.spawns.forEach((sp, sid) => {
      if (sp.kind === 'resident' && sp.item === solip.id) {
        id = sid;
        sp.x = town.spawn.tileX;
        sp.y = town.spawn.tileY - 1;
      }
    });
    room.send(MESSAGE.spawnHit, { id, slot: 0 });
    await vi.waitFor(() => expect(talk.at(-1)).toContain(BOUQUET_THANKS[solip.id]!));
    expect(talk.at(-1)).toContain(FAV_FLOWERS[solip.id]!.hint);
    await vi.waitFor(() => expect(slots[0]?.quantity).toBe(1));
    await new Promise((r) => setTimeout(r, 400));
    room.send(MESSAGE.spawnHit, { id, slot: 0 });
    // (소풍 날이면 소풍 알림이 섞임 — 그 답 알림이 올 때까지)
    await vi.waitFor(() => expect(notices.some((x) => x.includes('오늘은'))).toBe(true));
    expect(slots[0]?.quantity).toBe(1);
    await room.leave();
    await vi.waitFor(async () => {
      const r = (await t.store.loadEconomy(u.character.id)).residents?.[solip.id];
      // 두 번째는 꽃다발 없이 그날의 말 (하루 한 번 말 친밀도는 따로)
      expect(r?.points).toBeGreaterThanOrEqual(30 + BOUQUET_POINTS);
      expect(r?.bouquetDay).toBe(clock.today());
    });
  });
  it('꽃다발: 좋아하는 꽃 색이면 +20, 좋아하는 꽃을 알아냄', async () => {
    clock.setTime(12, 0);
    clock.setWeather('sunny');
    const u = await t.makeUser('rs-favflower');
    const inventory = emptyInventory();
    inventory[0] = { itemId: bouquetFor(FAV_FLOWERS[solip.id]!.color), quantity: 2 };
    await t.store.saveEconomy(
      u.character.id,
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
        residents: { [solip.id]: { points: 30, talkDay: -1, gifted: 0 } },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const talk: string[] = [];
    const notices: string[] = [];
    let slots: Inventory = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m.text));
    room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) slots[i] = slot;
    });
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    let id = '';
    server.state.spawns.forEach((sp, sid) => {
      if (sp.kind === 'resident' && sp.item === solip.id) {
        id = sid;
        sp.x = town.spawn.tileX;
        sp.y = town.spawn.tileY - 1;
      }
    });
    room.send(MESSAGE.spawnHit, { id, slot: 0 });
    await vi.waitFor(() => expect(talk.at(-1)).toContain(FAV_FLOWERS[solip.id]!.thanks));
    expect(notices.some((n) => n.includes('좋아하는 꽃이에요! 친밀도 +20'))).toBe(true);
    await room.leave();
    await vi.waitFor(async () => {
      const r = (await t.store.loadEconomy(u.character.id)).residents?.[solip.id];
      expect(r?.points).toBeGreaterThanOrEqual(30 + BOUQUET_POINTS + BOUQUET_FAV_BONUS);
      expect(r?.favKnown).toBe(true);
    });
  });

  it('꽃 선물 답례: 좋아하는 꽃 세 번째에 귀띔, 다음 날 접속하면 꽃병 편지 (한 번)', async () => {
    const today = clock.today();
    const u = await t.makeUser('rs-favvase');
    const inventory = emptyInventory();
    inventory[0] = { itemId: bouquetFor(FAV_FLOWERS[solip.id]!.color), quantity: 1 };
    const base = {
      gold: 0,
      inventoryReady: true,
      shipping: [],
      skills: emptySkills(),
      gathered: {},
      farmLevel: 0,
      decor: [],
      bag: emptyBag(),
    };
    await t.store.saveEconomy(
      u.character.id,
      {
        ...base,
        inventory,
        residents: {
          [solip.id]: {
            points: 30,
            talkDay: -1,
            gifted: 0,
            favKnown: true,
            favGifts: FAV_VASE_GIFTS - 1,
            bouquetDay: today - 1,
          },
        },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const talk: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m.text));
    room.send(MESSAGE.hello, {});
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    let id = '';
    await vi.waitFor(() => {
      server.state.spawns.forEach((sp, sid) => {
        if (sp.kind === 'resident' && sp.item === solip.id) {
          id = sid;
          sp.x = town.spawn.tileX;
          sp.y = town.spawn.tileY - 1;
        }
      });
      expect(id).not.toBe('');
    });
    room.send(MESSAGE.spawnHit, { id, slot: 0 });
    await vi.waitFor(() => expect(talk.at(-1)).toContain('내일 편지'));
    await room.leave();
    await vi.waitFor(async () => {
      const r = (await t.store.loadEconomy(u.character.id)).residents?.[solip.id];
      expect(r?.favGifts).toBe(FAV_VASE_GIFTS);
      expect(r?.bouquetDay).toBe(today);
    });
    // 같은 날에는 편지가 오지 않음
    expect(await t.store.listMail(u.character.id)).toHaveLength(0);

    // 다음 날: 꽃병 편지 (bouquetDay가 어제)
    const bonds = (gifts: number, extra: object = {}) => ({
      [solip.id]: {
        points: 50,
        talkDay: -1,
        gifted: 0,
        favKnown: true,
        favGifts: gifts,
        bouquetDay: today - 1,
        ...extra,
      },
    });
    await t.store.saveEconomy(
      u.character.id,
      { ...base, inventory: emptyInventory(), residents: bonds(FAV_VASE_GIFTS) },
      [],
    );
    const join = async () => {
      const c = new Client(`http://localhost:${PORT}`);
      c.auth.token = u.token;
      const r: Room = await c.joinOrCreate('town', {});
      const notices: string[] = [];
      r.onMessage('*', () => {});
      r.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
      r.send(MESSAGE.hello, {});
      return { room: r, notices };
    };
    const a = await join();
    await vi.waitFor(() => expect(a.notices.some((n) => n.includes('답례 편지'))).toBe(true));
    let mails = await t.store.listMail(u.character.id);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({
      fromName: solip.name,
      text: FAV_VASES[solip.id]!.letter,
      itemId: FAV_VASES[solip.id]!.item,
      quantity: 1,
    });
    await a.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(u.character.id)).residents?.[solip.id]?.vaseSent).toBe(
        true,
      ),
    );
    // vaseSent를 잃어도 (저장 실패) 편지 표시가 있어 한 번만
    await t.store.saveEconomy(
      u.character.id,
      { ...base, inventory: emptyInventory(), residents: bonds(FAV_VASE_GIFTS + 1) },
      [],
    );
    const b = await join();
    await new Promise((r) => setTimeout(r, 500));
    expect(b.notices.some((n) => n.includes('답례 편지'))).toBe(false);
    mails = await t.store.listMail(u.character.id);
    expect(mails).toHaveLength(1);
    await b.room.leave();
  });
});
