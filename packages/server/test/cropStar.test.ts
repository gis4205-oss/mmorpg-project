// 반짝 작물 거두기: 확률·가방 자리·첫 기록·저장 (shared farm.ts starChanceFor)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  FERT,
  MESSAGE,
  TOOL_COOLDOWN_MS,
  countItem,
  tileCenter,
  tileKey,
  type CollectionMessage,
  type FarmTileRecord,
  type Inventory,
  type NoticeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2699;
const NEAR_SOIL = { map: 'farm', ...tileCenter({ tileX: 20, tileY: 19 }) };
type Core = {
  sims: Map<string, { eco: { inventory: Inventory } }>;
  farm: Map<string, FarmTileRecord>;
};

describe('반짝 작물 거두기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let roll = 0.99;
  let n = 0;
  const clock = new WorldClock(Date.now() - 60 * 5000);
  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => roll });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  type User = Awaited<ReturnType<typeof t.makeUser>>;
  async function farm(extra: Partial<FarmTileRecord> = {}, again?: User) {
    const u = again ?? (await t.makeUser(`star${++n}`, NEAR_SOIL));
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('farm', { owner: u.account.id });
    const notices: string[] = [];
    const books: CollectionMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => books.push(m));
    const core = t.colyseus.getRoomById(room.roomId)! as unknown as Core;
    core.farm.set(tileKey(20, 18), {
      x: 20,
      y: 18,
      crop: 'potato',
      growth: 5,
      wateredDay: -1,
      withered: false,
      day: clock.today(),
      ...extra,
    });
    const eco = core.sims.get(room.sessionId)!.eco;
    const pick = async () => {
      await wait(TOOL_COOLDOWN_MS + 40);
      room.send(MESSAGE.useTool, { slot: 2, x: 20, y: 18 });
      await wait(80);
    };
    return { u, room, notices, books, core, eco, pick };
  }
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it('확률 안이면 반짝, 처음이면 도감에 별, 저장됨', async () => {
    const f = await farm();
    roll = 0.07; // Lv1 3% + 정성 5% 안 (2개는 아님: Lv1 0%)
    await f.pick();
    roll = 0.99;
    expect([
      countItem(f.eco.inventory, 'potato_star'),
      countItem(f.eco.inventory, 'potato'),
    ]).toEqual([1, 0]);
    expect(f.notices.some((x) => x.includes('+1 반짝 감자'))).toBe(true);
    expect(f.notices.some((x) => x.includes('반짝 감자를 처음 거뒀어요'))).toBe(true);
    await vi.waitFor(() => expect(f.books.at(-1)?.shiny?.potato).toBeGreaterThan(0));
    expect(f.books.at(-1)?.found.potato).toBeGreaterThan(0);
    await f.room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(f.u.character.id);
      expect(countItem(eco.inventory, 'potato_star')).toBe(1);
      expect(eco.collection?.shiny?.potato).toBeGreaterThan(0);
    });
  });

  it('물을 거른 칸은 정성 덤이 없고, 고운 비료면 다시 올라감', async () => {
    const f = await farm({ missed: 1 });
    roll = 0.07;
    await f.pick();
    expect(countItem(f.eco.inventory, 'potato')).toBe(1);
    f.core.farm.set(tileKey(20, 18), {
      ...f.core.farm.get(tileKey(20, 18))!,
      crop: 'potato',
      growth: 5,
      missed: 1,
      fert: FERT.fine,
    });
    roll = 0.32;
    await f.pick();
    roll = 0.99;
    expect(countItem(f.eco.inventory, 'potato_star')).toBe(1);
    expect(f.core.farm.get(tileKey(20, 18))).toMatchObject({ crop: null, fert: 0 });
    await f.room.leave();
  });

  it('보통이 나왔는데 못 거둔 칸도 다시 굴리지 않음 (반짝 자리만 남긴 가방으로 되풀이해도 보통)', async () => {
    const f = await farm();
    f.eco.inventory = f.eco.inventory.map((s, i) =>
      i === 3 ? { itemId: 'potato_star', quantity: 5 } : (s ?? { itemId: 'hoe', quantity: 1 }),
    );
    await f.pick();
    expect(f.notices.some((x) => x.includes('가방이 가득'))).toBe(true);
    roll = 0.01;
    await f.pick();
    roll = 0.99;
    expect(countItem(f.eco.inventory, 'potato_star')).toBe(5);
    f.eco.inventory[10] = null;
    roll = 0.01;
    await f.pick();
    roll = 0.99;
    expect(countItem(f.eco.inventory, 'potato')).toBeGreaterThan(0);
    expect(countItem(f.eco.inventory, 'potato_star')).toBe(5);
    await f.room.leave();
  });

  it('반짝이 나온 칸이 왕 작물로 합쳐져도 그 반짝은 남음', async () => {
    const f = await farm();
    f.eco.inventory = f.eco.inventory.map((s, i) =>
      i === 3 ? { itemId: 'potato', quantity: 5 } : (s ?? { itemId: 'hoe', quantity: 1 }),
    );
    roll = 0.01;
    await f.pick();
    roll = 0.99;
    for (let i = 0; i < 3; i++)
      f.core.farm.set(tileKey(20 + i, 18), {
        ...f.core.farm.get(tileKey(20, 18))!,
        x: 20 + i,
        growth: 200 + i,
      });
    f.eco.inventory[10] = null;
    await f.pick();
    expect([
      countItem(f.eco.inventory, 'potato'),
      countItem(f.eco.inventory, 'potato_star'),
    ]).toEqual([12, 1]);
    await f.room.leave();
  });

  it('반짝 넣을 자리가 없으면 밭은 그대로, 다시 뽑지 않고 자리를 비우면 그 반짝을 거둠', async () => {
    const f = await farm();
    f.eco.inventory = f.eco.inventory.map((s, i) =>
      i === 3 ? { itemId: 'potato', quantity: 5 } : (s ?? { itemId: 'hoe', quantity: 1 }),
    );
    roll = 0.01;
    await f.pick();
    roll = 0.99;
    expect(f.notices.some((x) => x.includes('반짝 감자가 나왔어요'))).toBe(true);
    await f.pick();
    expect(f.core.farm.get(tileKey(20, 18))?.crop).toBe('potato');
    expect(countItem(f.eco.inventory, 'potato')).toBe(5);
    // 가게에 다녀오느라 농장 방이 새로 열려도 그 반짝은 남음
    await f.room.leave();
    await vi.waitFor(() => expect(t.colyseus.getRoomById(f.room.roomId)).toBeUndefined());
    const g = await farm({}, f.u);
    g.eco.inventory[10] = null;
    await g.pick();
    expect(countItem(g.eco.inventory, 'potato_star')).toBe(1);
    expect(g.core.farm.get(tileKey(20, 18))?.crop).toBeNull();
    // 다음 작물은 다시 굴림
    g.core.farm.set(tileKey(20, 18), {
      ...g.core.farm.get(tileKey(20, 18))!,
      crop: 'potato',
      growth: 5,
    });
    await g.pick();
    expect(countItem(g.eco.inventory, 'potato_star')).toBe(1);
    await g.room.leave();
  });
});
