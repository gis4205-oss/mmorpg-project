// 이웃의 물주기: 며칠 비운 섬에 주인이 돌아오면 밭이 자라 있고 알림이 한 번 옴
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  emptyBag,
  emptyInventory,
  emptySkills,
  seasonOfDay,
  tileCenter,
  watersCrops,
  type FarmTileRecord,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState, createMapRoom } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type Core = InstanceType<ReturnType<typeof createMapRoom>>;
const PORT = 2743;
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

describe('이웃의 물주기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 1000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  /** 감자가 자라는 봄에서 비가 오지 않는 n일 앞으로 */
  function dryDays(n: number) {
    const today = clock.today();
    const ok = (from: number) =>
      Array.from({ length: n + 1 }, (_, i) => from + i).every(
        (d) => seasonOfDay(d) === seasonOfDay(1) && !watersCrops(clock.weather(d)),
      );
    let from = today + 1;
    while (!ok(from)) {
      from++;
      if (from > today + 1000) throw new Error('마른 날이 없음');
    }
    clock.addDays(from - today);
  }

  async function join(token: string, owner: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('farm', { owner });
    const notices: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.send(MESSAGE.hello);
    await wait(500);
    return { room, notices };
  }
  const growth = (room: Room) =>
    [...(room.state as unknown as MapState).tiles.values()].map((x) => x.growth);

  async function owner(name: string, farming: number) {
    const u = await t.makeUser(name, { map: 'farm', ...tileCenter({ tileX: 5, tileY: 6 }) });
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: emptyInventory(),
        shipping: [],
        skills: { ...emptySkills(), farming },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
      true,
    );
    const day = clock.today();
    const tiles: FarmTileRecord[] = Array.from({ length: 14 }, (_, i) => ({
      x: 20 + i,
      y: 20,
      crop: 'potato',
      growth: 0,
      wateredDay: -1,
      withered: false,
      day,
    }));
    await t.store.saveFarm(u.account.id, tiles);
    return u;
  }

  it('거절된 사람·손님이 날마다 다녀가도 이웃이 물 줄 날이 줄지 않음', async () => {
    dryDays(4);
    const newbie = await owner('nt3', 0);
    const guest = await owner('nt4', 0);
    const stranger = await owner('nt5', 0);
    await t.store.addFriend(newbie.character.id, guest.character.id);
    for (let i = 0; i < 3; i++) {
      clock.addDays(1);
      await expect(join(stranger.token, newbie.account.id)).rejects.toThrow('친구');
      await wait(200);
      const g = await join(guest.token, newbie.account.id);
      expect(growth(g.room).filter((n) => n === i)).toHaveLength(i ? 12 : 14);
      await g.room.leave();
      await wait(400);
    }
    const a = await join(newbie.token, newbie.account.id);
    expect(growth(a.room).filter((n) => n === 2)).toHaveLength(12);
    expect(a.notices.filter((n) => n.includes('밭 12칸에 물을'))).toHaveLength(1);
    await a.room.leave();
    await wait(400);
  });

  it('손님이 06시를 넘겨 머물러도 이웃이 물을 주고, 주인이 있던 날은 빼고', async () => {
    dryDays(5);
    const newbie = await owner('nt6', 0);
    const guest = await owner('nt7', 0);
    await t.store.addFriend(newbie.character.id, guest.character.id);
    // 1일째: 주인이 있다가 나감 (손님은 남음)
    const a = await join(newbie.token, newbie.account.id);
    const g = await join(guest.token, newbie.account.id);
    await a.room.leave();
    await wait(400);
    const nextDay = async () => {
      clock.addDays(1);
      (t.colyseus.getRoomById(g.room.roomId) as unknown as Core).checkDay();
      await wait();
    };
    await nextDay();
    expect(growth(g.room).every((n) => n === 0)).toBe(true);
    await nextDay();
    await nextDay();
    expect(growth(g.room).filter((n) => n === 2)).toHaveLength(12);
    // 손님만 있는 동안은 저장하지 않음
    expect((await t.store.loadFarm(newbie.account.id)).every((x) => x.growth === 0)).toBe(true);
    const back = await join(newbie.token, newbie.account.id);
    expect(back.notices.filter((n) => n.includes('밭 12칸에 물을'))).toHaveLength(1);
    // 주인이 있는 동안 지나간 날은 스스로 물을 줘야 함
    await nextDay();
    expect(growth(back.room).filter((n) => n === 2)).toHaveLength(12);
    await back.room.leave();
    await g.room.leave();
    await wait(400);
    const saved = await t.store.loadFarm(newbie.account.id);
    expect(saved.filter((x) => x.growth === 2)).toHaveLength(12);
  });

  it('Lv7 전이면 12칸이 자라고 알림 한 번, Lv7부터는 그대로', async () => {
    dryDays(4);
    const newbie = await owner('nt1', 0);
    const expert = await owner('nt2', 5000);
    clock.addDays(3);
    const a = await join(newbie.token, newbie.account.id);
    expect(growth(a.room).filter((g) => g === 2)).toHaveLength(12);
    expect(growth(a.room).filter((g) => g === 0)).toHaveLength(2);
    expect(a.notices.filter((n) => n.includes('밭 12칸에 물을'))).toHaveLength(1);
    await a.room.leave();
    await wait(400);
    const again = await join(newbie.token, newbie.account.id);
    expect(again.notices.some((n) => n.includes('물을 주고 갔어요'))).toBe(false);
    expect(growth(again.room).filter((g) => g === 2)).toHaveLength(12);
    await again.room.leave();
    const b = await join(expert.token, expert.account.id);
    expect(growth(b.room).every((g) => g === 0)).toBe(true);
    expect(b.notices.some((n) => n.includes('물을 주고 갔어요'))).toBe(false);
    await b.room.leave();
  });
});
