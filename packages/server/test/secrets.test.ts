// 숨은 길 (shared secrets.ts), 걸음 덤 (Player.pace), 짚을 덮은 작물 알림
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  SECRETS,
  SECRET_PRIZE,
  SECRET_TITLE,
  WALK_BOOST_PCT,
  addItem,
  countItem,
  emptyCollection,
  emptyInventory,
  emptySkills,
  mapInfo,
  secretOf,
  seasonOfDay,
  tileCenter,
  type CollectionMessage,
  type FarmTileRecord,
  type Inventory,
  type MapId,
  type NoticeMessage,
  type SecretFoundMessage,
  type SecretRecord,
} from '@mmo/shared';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { emptyEconomy } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type Core = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;

const PORT = 2745;
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

describe('숨은 길·걸음 덤·짚', () => {
  let t: Booted;
  const clock = new WorldClock(Date.now() - 1000);
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(
    map: MapId,
    at: { tileX: number; tileY: number },
    o: { inventory?: Inventory; secrets?: SecretRecord; farming?: number } = {},
  ) {
    const u = await t.makeUser(`sec${++n}`, { map, ...tileCenter(at) });
    await t.store.saveEconomy(
      u.character.id,
      {
        ...emptyEconomy(),
        inventoryReady: true,
        inventory: o.inventory ?? emptyInventory(),
        skills: { ...emptySkills(), farming: o.farming ?? 0 },
        collection: { ...emptyCollection(), ...(o.secrets ? { secrets: o.secrets } : {}) },
      },
      [],
    );
    return u;
  }
  async function enter(u: Awaited<ReturnType<typeof user>>, map: MapId, options = {}) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, options);
    const s = {
      room,
      notices: [] as string[],
      found: [] as SecretFoundMessage[],
      secrets: undefined as SecretRecord | undefined,
      core: () => t.colyseus.getRoomById(room.roomId) as unknown as Core,
      sim: () => s.core().sims.get(room.sessionId)!,
      player: () => s.core().state.players.get(room.sessionId)!,
      look: async (id = `s${++req}`) => {
        room.send(MESSAGE.secret, { req: id });
        await wait();
      },
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.secretFound, (m: SecretFoundMessage) => s.found.push(m));
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => (s.secrets = m.secrets));
    room.send(MESSAGE.hello);
    await wait();
    return s;
  }
  const beside = (map: MapId) => {
    const p = mapInfo(map).points.secret!;
    return { tileX: p.tileX, tileY: p.tileY + 1 };
  };

  it('안쪽에서 살펴보면 처음 한 번만 선물, 나갔다 와도 남음', async () => {
    const u = await user('forest', beside('forest'));
    const s = await enter(u, 'forest');
    await s.look('same');
    await s.look('same');
    await s.look();
    const spot = secretOf('forest')!;
    expect(s.found).toEqual([{ id: spot.id }]);
    expect(s.secrets?.[spot.id]).toBeGreaterThan(0);
    expect(countItem(s.sim().eco.inventory, spot.gift.itemId)).toBe(spot.gift.quantity);
    expect(s.sim().eco.collection?.day?.got).toEqual({ [spot.gift.itemId]: spot.gift.quantity });
    await s.room.leave();
    await wait();
    const saved = await t.store.loadEconomy(u.character.id);
    expect(saved.collection?.secrets?.[spot.id]).toBeGreaterThan(0);
    expect(countItem(saved.inventory, spot.gift.itemId)).toBe(spot.gift.quantity);
  });

  it('덤불 밖에서는 가까워도 안 됨, 숨은 자리가 없는 맵도', async () => {
    // 습지: 살펴볼 것(47,2)에서 두 칸 안쪽이라도 울타리 밖이면 거절
    const gate = mapInfo('marsh').points.secret_gate!;
    const s = await enter(
      await user('marsh', { tileX: gate.tileX, tileY: gate.tileY + 1 }),
      'marsh',
    );
    await s.look();
    expect(s.found).toEqual([]);
    expect(s.notices.at(-1)).toContain('가까이');
    await s.room.leave();
    const town = await enter(await user('town', { tileX: 29, tileY: 30 }), 'town');
    await town.look();
    expect(town.found).toEqual([]);
    await town.room.leave();
  });

  it('넷째는 돌탑과 칭호까지, 가방이 차면 미룸', async () => {
    const secrets: SecretRecord = {};
    for (const s of SECRETS) if (s.map !== 'hill') secrets[s.id] = 1;
    let inventory = emptyInventory();
    inventory = inventory.map(() => ({ itemId: 'iron_hoe', quantity: 1 })) as Inventory;
    inventory[0] = null;
    const s = await enter(await user('hill', beside('hill'), { inventory, secrets }), 'hill');
    await s.look();
    expect(s.found).toEqual([]);
    expect(s.notices.at(-1)).toContain('두 칸 비우고');
    expect(s.sim().eco.inventory[0]).toBeNull();
    s.sim().eco.inventory[1] = null;
    await s.look();
    expect(s.found).toEqual([{ id: 'pinwheel' }]);
    expect(countItem(s.sim().eco.inventory, SECRET_PRIZE)).toBe(1);
    expect(s.sim().titles).toContain(SECRET_TITLE);
    await s.room.leave();
  });

  it('마실 것을 먹으면 걸음이 빨라지고, 맵을 옮겨도 이어지고, 다른 음식을 먹으면 끝남', async () => {
    let inventory = addItem(emptyInventory(), 'berry_juice', 1).inventory;
    inventory = addItem(inventory, 'baked_potato', 1).inventory;
    const u = await user('town', { tileX: 29, tileY: 30 }, { inventory });
    const s = await enter(u, 'town');
    s.player().energy = 50;
    expect(s.player().pace).toBe(0);
    s.room.send(MESSAGE.eat, { slot: 0 });
    await wait();
    expect(s.player().pace).toBe(WALK_BOOST_PCT);
    const x = s.player().x;
    for (let i = 1; i <= 5; i++) s.room.send(MESSAGE.move, { seq: i, input: 4 });
    await wait(500);
    expect(x - s.player().x).toBeCloseTo(5 * 4 * 1.15, 2);
    await s.room.leave();
    await wait();
    const b = await enter(u, 'town');
    expect(b.player().pace).toBe(WALK_BOOST_PCT);
    b.player().energy = 50;
    b.room.send(MESSAGE.eat, { slot: 1 });
    await wait();
    expect(b.player().pace).toBe(0);
    await b.room.leave();
  });

  it('시간이 다 되면 걸음이 돌아옴', async () => {
    const u = await user('town', { tileX: 29, tileY: 30 });
    const s = await enter(u, 'town');
    s.core().ctx.meals.eat(u.character.id, 'berry_juice', 'walking', 400);
    await wait(100);
    s.player().pace = WALK_BOOST_PCT;
    await wait(600);
    expect(s.player().pace).toBe(0);
    await s.room.leave();
  });

  it('계절이 바뀐 뒤 돌아오면 다 자란 작물이 기다리고 한 번 알림 (농사 Lv7부터는 시듦)', async () => {
    // 봄의 마지막 날에 심어 둠 (이웃이 물을 줘도 자랄 새가 없게)
    while (seasonOfDay(clock.today() + 1) === seasonOfDay(1)) clock.addDays(1);
    const day0 = clock.today();
    const make = async (farming: number) => {
      const u = await user('farm', { tileX: 5, tileY: 6 }, { farming });
      const tiles: FarmTileRecord[] = [99, 99, 0].map((growth, i) => ({
        x: 20 + i,
        y: 20,
        crop: 'potato',
        growth,
        wateredDay: -1,
        withered: false,
        day: day0,
      }));
      await t.store.saveFarm(u.account.id, tiles);
      return u;
    };
    const young = await make(0);
    const old = await make(5000);
    clock.addDays(4);
    const a = await enter(young, 'farm', { owner: young.account.id });
    const dead = (s: typeof a) => [...s.core().farm.values()].filter((x) => x.withered).length;
    expect(dead(a)).toBe(1);
    expect(a.notices.filter((x) => x.includes('2칸은 솔잎이 짚을'))).toHaveLength(1);
    await a.room.leave();
    await wait();
    const again = await enter(young, 'farm', { owner: young.account.id });
    expect(dead(again)).toBe(1);
    expect(again.notices.some((x) => x.includes('짚을'))).toBe(false);
    // 농장에 있는 채로 아침이 와도 계절이 그대로면 되풀이하지 않음
    clock.addDays(1);
    await wait(600);
    expect(again.core().state.day).toBe(clock.today());
    expect(again.notices.some((x) => x.includes('짚을'))).toBe(false);
    // 손님을 두고 떠나면 떠날 때의 농사 레벨을 기억하고, 이미 짚을 덮은 것은 그대로
    await t.store.addFriend(young.character.id, old.character.id);
    const guest = await enter(old, 'farm', { owner: young.account.id });
    const core = again.core();
    core.sims.get(again.room.sessionId)!.eco.skills.farming = 5000;
    await again.room.leave();
    await wait();
    expect(core.ownerFarming).toBeGreaterThanOrEqual(7);
    clock.addDays(1);
    await wait(600);
    expect(core.state.day).toBe(clock.today());
    expect(dead(guest)).toBe(1);
    await guest.room.leave();
    await wait();
    const b = await enter(old, 'farm', { owner: old.account.id });
    expect(dead(b)).toBe(3);
    expect(b.notices.some((x) => x.includes('짚을'))).toBe(false);
    await b.room.leave();
  });
});
