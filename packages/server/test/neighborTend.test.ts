// 이웃의 물주기: 며칠 비운 섬에 주인이 돌아오면 밭이 자라 있고 알림이 한 번 옴
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  DAYS_PER_SEASON,
  MESSAGE,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type FarmTileRecord,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2743;
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

describe('이웃의 물주기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 1000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
    // 비가 오지 않는 며칠 (봄 안에서)
    let from = 1;
    const dry = (d: number) => [0, 1, 2, 3, 4, 5, 6].every((i) => clock.weather(d + i) !== 'rain');
    while (!dry(from) && from < DAYS_PER_SEASON - 8) from++;
    expect(dry(from)).toBe(true);
    clock.addDays(from);
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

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

  it('Lv7 전이면 12칸이 자라고 알림 한 번, Lv7부터는 그대로', async () => {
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
