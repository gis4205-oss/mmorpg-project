// 바닷가 모닥불 굽기 (shared crafting.ts CAMPFIRE_RECIPES·campfireBurning, server features/crafting.ts)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  encodeInput,
  FIRE_WARM_DAILY,
  FIRE_WARM_ENERGY,
  FIRE_WARM_EVERY_MS,
  tileCenter,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import { warmSitters } from '../src/rooms/features/campfireSit.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2660;
/** 모닥불(33,8) 바로 왼쪽 칸 */
const AT_FIRE = { map: 'beach', ...tileCenter({ tileX: 32, tileY: 9 }) };
/** 모닥불에서 먼 모래밭 */
const FAR = { map: 'beach', ...tileCenter({ tileX: 10, tileY: 10 }) };

type Booted = Awaited<ReturnType<typeof bootTestServer>>;
interface Session {
  room: Room;
  slots: InventoryMessage['slots'];
  notices: NoticeMessage[];
}
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

describe('바닷가 모닥불 굽기', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000); // 봄 1일 맑음
    clock.setTime(19, 0);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.5 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(at: { map: string; x: number; y: number }): Promise<Session> {
    const u = await t.makeUser(`cf${++n}`, at);
    let inventory = emptyInventory();
    for (const [id, q] of [
      ['potato', 3],
      ['seaweed', 2],
      ['clam', 2],
    ] as const)
      inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 100,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: { ...emptySkills(), cooking: 500, fishing: 250 },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: 100, balance: 100 }],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('beach', {});
    const s: Session = { room, slots: [], notices: [] };
    const ready = new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        resolve();
      });
    });
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.send(MESSAGE.inventory);
    await ready;
    await wait(100);
    return s;
  }
  const lastNotice = (s: Session) => s.notices.at(-1)?.text ?? '';
  const craft = async (s: Session, recipeId: string) => {
    s.room.send(MESSAGE.craft, { req: `r${++req}`, recipeId, quantity: 1 });
    await wait();
  };

  it('불 붙은 저녁: 굽는 요리만, 다른 요리·제작은 안 됨', async () => {
    const s = await join(AT_FIRE);
    await craft(s, 'baked_potato');
    expect(countItem(s.slots, 'baked_potato')).toBe(1);
    expect(countItem(s.slots, 'potato')).toBe(2);
    // 미역국(화덕 요리)·미끼(제작)는 모닥불에서 안 됨
    await craft(s, 'seaweed_soup');
    expect(lastNotice(s)).toContain('굽는 요리만');
    expect(countItem(s.slots, 'seaweed')).toBe(2);
    await craft(s, 'bait');
    expect(lastNotice(s)).toContain('굽는 요리만');
    await s.room.leave();
  });

  it('멀리서는 안 되고, 비 오는 날·낮에는 불이 꺼져 안 됨', async () => {
    const far = await join(FAR);
    await craft(far, 'baked_potato');
    expect(lastNotice(far)).toContain('가까이');
    expect(countItem(far.slots, 'baked_potato')).toBe(0);
    await far.room.leave();

    const s = await join(AT_FIRE);
    clock.setWeather('rain');
    await wait(300);
    await craft(s, 'baked_potato');
    expect(lastNotice(s)).toContain('꺼져');
    expect(countItem(s.slots, 'baked_potato')).toBe(0);
    clock.setWeather('sunny');
    clock.setTime(12, 0);
    await wait(300);
    await craft(s, 'baked_potato');
    expect(lastNotice(s)).toContain('꺼져');
    clock.setTime(19, 0);
    await wait(300);
    await craft(s, 'baked_potato');
    expect(countItem(s.slots, 'baked_potato')).toBe(1);
    await s.room.leave();
  });

  it('불 옆에 앉기: 바로 옆에서만, 불 쪽을 봄, 불이 붙어 있으면 기력이 조금씩(하루 한도), 움직이면 일어남', async () => {
    const far = await join(FAR);
    far.room.send(MESSAGE.sitFire, {});
    await wait();
    expect(lastNotice(far)).toContain('바로 옆');
    const farServer = t.colyseus.getRoomById(far.room.roomId) as unknown as RoomCore;
    expect(farServer.state.players.get(far.room.sessionId)!.seated).toBe(false);
    await far.room.leave();

    const s = await join(AT_FIRE);
    const server = t.colyseus.getRoomById(s.room.roomId) as unknown as RoomCore;
    const me = server.state.players.get(s.room.sessionId)!;
    const sim = server.sims.get(s.room.sessionId)!;
    me.energy = 100;
    s.room.send(MESSAGE.sitFire, {});
    await wait();
    expect(me.seated).toBe(true);
    expect(me.facing).toBe('up'); // (32,9)에서 불(33,8) 쪽: 대각선이면 위·아래
    expect(lastNotice(s)).toContain('따뜻');
    // 앉은 지 FIRE_WARM_EVERY_MS마다 +FIRE_WARM_ENERGY, 하루 FIRE_WARM_DAILY까지
    let now = Date.now();
    for (let i = 0; i < 8; i++) warmSitters(server, (now += FIRE_WARM_EVERY_MS + 1));
    expect(FIRE_WARM_DAILY % FIRE_WARM_ENERGY).toBe(0);
    expect(me.energy).toBe(100 + FIRE_WARM_DAILY);
    expect(sim.fireWarmth).toBe(FIRE_WARM_DAILY);
    await wait();
    expect(s.notices.filter((x) => x.text.includes('모닥불 온기')).length).toBe(
      FIRE_WARM_DAILY / FIRE_WARM_ENERGY,
    );
    // 비 오면 불이 꺼져 온기 없음 (한도가 남아 있어도)
    sim.fireWarmth = 0;
    clock.setWeather('rain');
    for (let i = 0; i < 3; i++) warmSitters(server, (now += FIRE_WARM_EVERY_MS + 1));
    expect(me.energy).toBe(100 + FIRE_WARM_DAILY);
    clock.setWeather('sunny');
    sim.fireWarmth = FIRE_WARM_DAILY;
    // 움직이면 일어남
    const right = encodeInput({ up: false, down: false, left: false, right: true });
    for (let i = 1; i <= 3; i++) s.room.send(MESSAGE.move, { seq: i, input: right });
    await wait(400);
    expect(me.seated).toBe(false);
    await s.room.leave();
  });

  it('하루 한도는 저장되어 다시 들어와도 이어지고, 불에서 멀어지면(운영자 이동) 일어남', async () => {
    const s = await join(AT_FIRE);
    const server = t.colyseus.getRoomById(s.room.roomId) as unknown as RoomCore;
    const me = server.state.players.get(s.room.sessionId)!;
    me.energy = 100;
    s.room.send(MESSAGE.sitFire, {});
    await wait();
    let now = Date.now();
    for (let i = 0; i < 2; i++) warmSitters(server, (now += FIRE_WARM_EVERY_MS + 1));
    expect(me.energy).toBe(100 + 2 * FIRE_WARM_ENERGY);
    const id = server.sims.get(s.room.sessionId)!.characterId;
    await s.room.leave();
    await wait(300);
    const saved = t.store.characters.get(id)!;
    expect(saved.fireWarmth).toBe(2 * FIRE_WARM_ENERGY);
    expect(saved.fireDay).toBe(clock.time().absoluteDay);

    // 같은 캐릭터로 다시 (서버를 다시 켠 것과 같음 — 기록은 저장소에서 읽음)
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = await t.tokens.sign({ sub: saved.accountId, username: saved.name });
    const room = await sdk.joinOrCreate('beach', {});
    room.onMessage('*', () => {});
    await wait(200);
    const sim2 = server.sims.get(room.sessionId)!;
    expect(sim2.fireWarmth).toBe(2 * FIRE_WARM_ENERGY);
    const me2 = server.state.players.get(room.sessionId)!;
    me2.energy = 100;
    room.send(MESSAGE.sitFire, {});
    await wait();
    for (let i = 0; i < 8; i++) warmSitters(server, (now += FIRE_WARM_EVERY_MS + 1));
    expect(me2.energy).toBe(100 + FIRE_WARM_DAILY - 2 * FIRE_WARM_ENERGY);
    // 운영자 이동처럼 서버가 자리를 옮기면 다음 온기 때 일어남
    const farAt = tileCenter({ tileX: 10, tileY: 10 });
    me2.x = farAt.x;
    me2.y = farAt.y;
    warmSitters(server, now + 1000);
    expect(me2.seated).toBe(false);
    await room.leave();
  });
});
