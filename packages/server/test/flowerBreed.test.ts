// 꽃 교배 (shared flowerBreed.ts): 물뿌리개로 꽃 화단에 물을 주면 옆 화단과 짝이 맞을 때 새 색, 화단마다 하루 한 번, E로 색 고르기
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  bouquetFor,
  MESSAGE,
  addItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type CollectionMessage,
  type DecorRecord,
  type InventoryMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2667;
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
/** 농장 집 오른쪽 풀밭 (decor.test.ts와 같은 곳) */
const AT_LAWN = { map: 'farm', ...tileCenter({ tileX: 18, tileY: 12 }) };

describe('꽃 교배', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let roll = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000),
      saveIntervalMs: 60_000,
      rand: () => roll,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(token: string, owner: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('farm', { owner });
    const notices: string[] = [];
    const collections: CollectionMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => collections.push(m));
    let slots: InventoryMessage['slots'] = [];
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });
    await wait(100);
    const can = slots.findIndex((s) => s?.itemId === 'watering_can');
    const water = async (x: number, y: number) => {
      room.send(MESSAGE.useTool, { slot: can, x, y });
      await wait();
    };
    const turn = async (x: number, y: number) => {
      room.send(MESSAGE.decorTurn, { x, y });
      await wait();
    };
    return { room, notices, collections, water, turn };
  }

  it('빨강 옆 하양에 물 → 분홍이 피고 도감에, 같은 날 다시 못 줌, E로 분홍도 고름, 손님은 못 줌', async () => {
    const u = await t.makeUser('fb1', AT_LAWN);
    const f = await t.makeUser('fb2', AT_LAWN);
    await t.store.addFriend(u.character.id, f.character.id);
    const beds: DecorRecord[] = [
      { x: 18, y: 11, kind: 'flower_bed', paint: 1 },
      { x: 19, y: 11, kind: 'flower_bed', paint: 3 },
      { x: 17, y: 11, kind: 'flower_bed' },
    ];
    const eco = {
      gold: 0,
      inventoryReady: true,
      inventory: addItem(emptyInventory(), 'watering_can', 1).inventory,
      shipping: [],
      skills: emptySkills(),
      gathered: {},
      farmLevel: 0,
      decor: beds,
      bag: emptyBag(),
    };
    await t.store.saveEconomy(u.character.id, eco, [], true);
    await t.store.saveEconomy(f.character.id, { ...eco, decor: [] }, []);
    const s = await join(u.token, u.account.id);
    const state = s.room.state as unknown as MapState;
    expect(state.decor.get('18,11')?.paint).toBe(1);

    // 섞어 심은 화단(17,11) 옆은 빨강뿐 → 짝이 없어 물만 줌
    roll = 0;
    await s.water(17, 11);
    expect(s.notices.at(-1)).toContain('색이 다른 화단을 바로 옆에');
    expect(state.decor.get('17,11')?.paint).toBe(0);

    // 굴림이 확률보다 크면 안 핌 (짝은 있음)
    roll = 0.99;
    await s.water(18, 11);
    expect(s.notices.at(-1)).toContain('새 색이 필지도');
    expect(state.decor.get('18,11')?.paint).toBe(1);
    // 같은 날 같은 화단은 다시 못 줌
    roll = 0;
    await s.water(18, 11);
    expect(s.notices.at(-1)).toContain('오늘은 이 화단에 물을 줬어요');

    // 하양(19,11) 옆 빨강 → 분홍
    await s.water(19, 11);
    expect(state.decor.get('19,11')?.paint).toBe(4);
    expect(s.notices.at(-1)).toContain('분홍 꽃이 피었어요');
    expect(s.notices.at(-1)).toContain('처음 피운 색');
    expect(s.collections.at(-1)?.blooms?.['4']).toBeTypeOf('number');

    // E로 색: 섞어 심기(17,11) → 빨강 → 노랑 → 하양 → 분홍 → 섞어 심기
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      await s.turn(17, 11);
      seen.push(state.decor.get('17,11')!.paint);
    }
    expect(seen).toEqual([1, 2, 3, 4, 0]);

    // 손님은 물을 못 줌
    const g = await join(f.token, u.account.id);
    // 손님은 비행장에 내림 → 화단 옆으로 옮겨 놓고
    const server = t.colyseus.getRoomById(g.room.roomId) as unknown as { state: MapState };
    const guest = server.state.players.get(g.room.sessionId)!;
    guest.x = AT_LAWN.x;
    guest.y = AT_LAWN.y;
    await g.water(18, 11);
    expect(g.notices.at(-1)).toContain('섬 주인만');
    await g.room.leave();

    await s.room.leave();
    await wait(300);
    const saved = await t.store.loadEconomy(u.character.id);
    expect(saved.decor.find((d) => d.x === 19 && d.y === 11)?.paint).toBe(4);
    expect(saved.collection?.blooms?.['4']).toBeTypeOf('number');
    expect(saved.gathered['bloom:19,11']).toBeTypeOf('number');
  });
  it('섬 하루 횟수는 채집 정리에도 남고, 물 준 화단을 밀어도 그날 다시 못 줌', async () => {
    const u = await t.makeUser('fb3', AT_LAWN);
    const beds: DecorRecord[] = [
      { x: 18, y: 11, kind: 'flower_bed', paint: 1 },
      { x: 19, y: 11, kind: 'flower_bed', paint: 3 },
    ];
    const eco = {
      gold: 0,
      inventoryReady: true,
      inventory: addItem(emptyInventory(), 'watering_can', 1).inventory,
      shipping: [],
      skills: emptySkills(),
      gathered: {} as Record<string, number>,
      farmLevel: 0,
      decor: beds,
      bag: emptyBag(),
    };
    await t.store.saveEconomy(u.character.id, eco, [], true);
    let s = await join(u.token, u.account.id);
    const day = (s.room.state as unknown as MapState).day;
    roll = 0.99;
    await s.water(18, 11);
    expect(s.notices.at(-1)).toContain('물을 줬어요');
    // 밀어서 옮긴 화단(18,11 → 17,11)도 오늘은 다시 못 줌
    s.room.send(MESSAGE.decorPush, { x: 18, y: 11, dir: 'left' });
    await wait(400);
    expect((s.room.state as unknown as MapState).decor.get('17,11')?.kind).toBe('flower_bed');
    await s.water(17, 11);
    expect(s.notices.at(-1)).toContain('오늘은 이 화단에 물을 줬어요');
    await s.room.leave();
    await wait(300);
    const saved = await t.store.loadEconomy(u.character.id);
    expect(saved.gathered['bloom:17,11']).toBe(day);
    expect(saved.gathered['bloom:18,11']).toBeUndefined();

    // 오늘 이미 8번 줬으면 (값이 날짜라 채집할 때 지난 날 기록을 지워도 남음) 더 못 줌
    const full = Object.fromEntries(
      Array.from({ length: 8 }, (_, i) => [`bloom#${i + 1}`, day] as const),
    );
    await t.store.saveEconomy(u.character.id, { ...saved, gathered: full }, [], true);
    s = await join(u.token, u.account.id);
    await s.water(19, 11);
    expect(s.notices.at(-1)).toContain('충분히');
    await s.room.leave();
  });
  it('꽃다발: 색 있는 화단에서 맨손으로, 화단마다 하루 한 번, 섬 하루 3개, 섞어 심은 화단은 안 됨', async () => {
    const u = await t.makeUser('fb4', AT_LAWN);
    const beds: DecorRecord[] = [
      { x: 17, y: 11, kind: 'flower_bed' },
      { x: 18, y: 11, kind: 'flower_bed', paint: 4 },
      { x: 19, y: 11, kind: 'flower_bed', paint: 2 },
    ];
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: addItem(emptyInventory(), 'watering_can', 1).inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: beds,
        bag: emptyBag(),
      },
      [],
      true,
    );
    let s = await join(u.token, u.account.id);
    const day = (s.room.state as unknown as MapState).day;
    const pick = async (x: number, y: number) => {
      s.room.send(MESSAGE.useTool, { slot: 5, x, y }); // 빈 칸 = 맨손
      await wait();
    };
    await pick(17, 11);
    expect(s.notices.at(-1)).toContain('섞어 심은 화단');
    await pick(18, 11);
    expect(s.notices.some((n) => n.includes('+1 분홍 꽃다발'))).toBe(true);
    await pick(18, 11);
    expect(s.notices.at(-1)).toContain('오늘은 이 화단 꽃을 꺾었어요');
    await s.room.leave();
    await wait(300);
    const saved = await t.store.loadEconomy(u.character.id);
    expect(saved.inventory.some((x) => x?.itemId === bouquetFor(4) && x.quantity === 1)).toBe(true);
    // 오늘 이미 3개 꺾었으면 더 못 꺾음
    const full = { ...saved.gathered, 'bouquet#2': day, 'bouquet#3': day };
    await t.store.saveEconomy(u.character.id, { ...saved, gathered: full }, [], true);
    s = await join(u.token, u.account.id);
    await pick(19, 11);
    expect(s.notices.at(-1)).toContain('충분히');
    await s.room.leave();
  });
});
