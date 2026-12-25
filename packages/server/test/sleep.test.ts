// 침대에서 자기 (shared/src/sleep.ts): 밤에 내 집 침대 → 기력 가득 + 덤, 하룻밤에 한 번, 다시 들어와도 그대로
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  ENERGY_MAX,
  MESSAGE,
  REAL_MS_PER_GAME_MINUTE,
  SLEEP_BONUS,
  addItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type NoticeMessage,
  type SleptMessage,
} from '@mmo/shared';
import type { createMapRoom, MapState } from '../src/rooms/MapRoom.ts';
import { noteDid, queueEconomySave } from '../src/rooms/features/collection.ts';
import { addResidentPoints } from '../src/rooms/features/residents.ts';
import { sendUpdate } from '../src/rooms/features/safety.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2634;
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

describe('침대에서 자기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    // 게임 시각 22:00 (06:00부터 16시간 지남)
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 16 * 60 * REAL_MS_PER_GAME_MINUTE),
      saveIntervalMs: 60_000,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(token: string, owner: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('house', { owner });
    const s = { room, notices: [] as string[], slept: null as SleptMessage | null };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.sleep, (m: SleptMessage) => (s.slept = m));
    await wait(400);
    return s;
  }
  const me = (s: { room: Room }) =>
    (s.room.state as unknown as MapState).players.get(s.room.sessionId)!;

  it('밤에 침대 옆에서 자면 기력 가득 + 덤, 두 번은 안 되고, 다시 들어와도 덤이 남음', async () => {
    const u = await t.makeUser('sl1', { map: 'house', ...tileCenter({ tileX: 5, tileY: 6 }) });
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
        decor: [{ x: 6, y: 6, kind: 'bed', map: 'house' }],
        bag: emptyBag(),
      },
      [],
      true,
    );
    let s = await join(u.token, u.account.id);
    // 「오늘 하루」 카드: 낮에 한 일이 나갔다 들어와도 이어짐
    type Core = InstanceType<ReturnType<typeof createMapRoom>>;
    const core = (s: { room: Room }) => t.colyseus.getRoomById(s.room.roomId) as unknown as Core;
    const sim = (s: { room: Room }) => core(s).sims.get(s.room.sessionId)!;
    const got = addItem(sim(s).eco.inventory, 'potato', 3);
    sim(s).eco.inventory = got.inventory;
    noteDid(core(s), sim(s), [['potato', 3]]);
    sendUpdate(core(s), sim(s), { slots: got.changed });
    addResidentPoints(core(s), sim(s), 'morak', 2);
    void queueEconomySave(core(s), sim(s), [
      { reason: 'sell', delta: 40, balance: 40, detail: '' },
      { reason: 'houseFund', delta: -9, balance: 31, detail: '' },
    ]);
    await s.room.leave();
    await wait(400);
    s = await join(u.token, u.account.id);
    void queueEconomySave(core(s), sim(s), [
      { reason: 'buy', delta: -15, balance: 16, detail: '' },
    ]);
    // 상자에서 꺼내기처럼 한 일이 아닌 것은 적지 않음
    const taken = addItem(sim(s).eco.inventory, 'wood', 5);
    sim(s).eco.inventory = taken.inventory;
    sendUpdate(core(s), sim(s), { slots: taken.changed, collect: false });
    // 침대가 아닌 칸
    s.room.send(MESSAGE.sleep, { x: 3, y: 6 });
    await wait();
    expect(s.notices.at(-1)).toContain('침대 가까이');

    s.room.send(MESSAGE.sleep, { x: 6, y: 6 });
    await wait();
    expect(s.slept?.energy).toBe(ENERGY_MAX + SLEEP_BONUS);
    expect(s.slept?.day).toEqual({
      d: expect.any(Number),
      got: { potato: 3 },
      in: 40,
      out: 15,
      near: { morak: 2 },
    });
    expect(me(s).energy).toBe(ENERGY_MAX + SLEEP_BONUS);
    s.room.send(MESSAGE.sleep, { x: 6, y: 6 });
    await wait();
    expect(s.notices.at(-1)).toContain('이미');
    await s.room.leave();
    await wait(400);

    const again = await join(u.token, u.account.id);
    expect(me(again).energy).toBe(ENERGY_MAX + SLEEP_BONUS);
    await again.room.leave();
  });

  it('집 온기 3단계(아늑한 집)면 잠 덤이 +5 더', async () => {
    const u = await t.makeUser('sl4', { map: 'house', ...tileCenter({ tileX: 5, tileY: 6 }) });
    // 침대·러그·스탠드·화분·탁자·그림 = 35 + 쓰임 6 × 3 = 53점 → 3단계
    const decor = [
      { x: 6, y: 6, kind: 'bed' as const, map: 'house' as const },
      { x: 2, y: 8, kind: 'rug' as const, map: 'house' as const },
      { x: 10, y: 4, kind: 'floor_lamp' as const, map: 'house' as const },
      { x: 12, y: 4, kind: 'flower_pot' as const, map: 'house' as const },
      { x: 13, y: 6, kind: 'table' as const, map: 'house' as const },
      { x: 3, y: 2, kind: 'painting' as const, map: 'house' as const },
    ];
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
        decor,
        bag: emptyBag(),
      },
      [],
      true,
    );
    const s = await join(u.token, u.account.id);
    s.room.send(MESSAGE.sleep, { x: 6, y: 6 });
    await wait();
    expect(s.slept?.energy).toBe(ENERGY_MAX + SLEEP_BONUS + 5);
    expect(s.notices.at(-1)).toContain('아늑한 집 덤 +5');
    await s.room.leave();
  });

  it('친구 집 침대에서는 못 잠', async () => {
    const owner = await t.makeUser('sl2', { map: 'house', ...tileCenter({ tileX: 5, tileY: 6 }) });
    const guest = await t.makeUser('sl3', { map: 'house', ...tileCenter({ tileX: 5, tileY: 6 }) });
    await t.store.addFriend(owner.character.id, guest.character.id);
    const g = await join(guest.token, owner.account.id);
    g.room.send(MESSAGE.sleep, { x: 6, y: 6 });
    await wait();
    expect(g.notices.at(-1)).toContain('내 집 침대');
    await g.room.leave();
  });
});
