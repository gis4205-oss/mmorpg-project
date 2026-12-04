// 얼음 미끄럼 (shared ice.ts): 눈 오는 날 마을 연못 위를 걷고 미끄러짐, 녹으면 땅으로
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MAP_DATA,
  MESSAGE,
  TILE_SIZE,
  boxBlocked,
  encodeInput,
  iceMask,
  mapInfo,
  onIce,
  tileCenter,
  addItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  type MoveMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState, RoomCore } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2651;
const RIGHT = encodeInput({ up: false, down: false, left: false, right: true });
const NONE = 0;

describe('얼음 미끄럼 (마을 연못)', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('눈 오는 날은 언 연못에 올라서서 미끄러지고, 날이 개면 가장 가까운 땅으로', async () => {
    const info = mapInfo('town');
    const ice = iceMask(MAP_DATA.town);
    // 연못 왼쪽 가장자리 바로 옆 땅 칸 (오른쪽으로 걸으면 얼음)
    let start: { tileX: number; tileY: number } | null = null;
    for (let i = 0; i < ice.length && !start; i++) {
      if (!ice[i] || !ice[i + 1] || !ice[i + 2]) continue;
      const x = (i % info.grid.width) - 1;
      const y = Math.floor(i / info.grid.width);
      const c = tileCenter({ tileX: x, tileY: y });
      if (!ice[i - 1] && !boxBlocked(info.grid, c.x, c.y)) start = { tileX: x, tileY: y };
    }
    expect(start).not.toBeNull();
    clock.setWeather('snow');
    const u = await t.makeUser('ice1', { map: 'town', ...tileCenter(start!) });
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: addItem(emptyInventory(), 'fishing_rod', 1).inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    room.onMessage('*', () => {});
    const notices: string[] = [];
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const me = () => (server.state as MapState).players.get(room.sessionId)!;
    let seq = 0;
    const send = (input: number, n: number) => {
      for (let i = 0; i < n; i++)
        room.send(MESSAGE.move, { seq: ++seq, input } satisfies MoveMessage);
    };
    // 오른쪽으로 걸어서 얼음 위로 (물이지만 막히지 않음)
    send(RIGHT, 6);
    await vi.waitFor(() => expect(me().seq).toBe(seq), { timeout: 3000 });
    const grid = info.grid;
    expect(onIce(grid, ice, me())).toBe(true);
    expect(me().vx).toBeGreaterThan(0);
    // 손을 떼도 미끄러져 더 감
    const at = me().x;
    send(NONE, 4);
    await vi.waitFor(() => expect(me().seq).toBe(seq), { timeout: 3000 });
    expect(me().x).toBeGreaterThan(at + 4);
    expect(me().moving).toBe(false);
    // 미끄러지는 중에는 낚싯대를 못 던짐
    expect(me().vx).toBeGreaterThan(0);
    room.send(MESSAGE.fishCast, {
      slot: 0,
      x: Math.floor(me().x / TILE_SIZE) + 1,
      y: Math.floor(me().y / TILE_SIZE),
    });
    await vi.waitFor(() => expect(notices.at(-1)).toContain('미끄러지는 중'));
    // 운영자가 옮겨 줄 자리: 언 날은 얼음 칸도 됨
    expect(boxBlocked(server.moveGrid(), me().x, me().y)).toBe(false);
    // 날이 개면 얼음이 녹고 땅으로 옮겨짐, 속도 0
    clock.setWeather('sunny');
    await vi.waitFor(() => expect(boxBlocked(grid, me().x, me().y)).toBe(false));
    expect(me().vx).toBe(0);
    expect(Math.abs(me().x - tileCenter(start!).x)).toBeLessThan(4 * TILE_SIZE);
    // 녹은 물에는 다시 못 들어감
    send(RIGHT, 20);
    await vi.waitFor(() => expect(me().seq).toBe(seq), { timeout: 3000 });
    expect(boxBlocked(grid, me().x, me().y)).toBe(false);
    expect(onIce(grid, ice, me())).toBe(false);
    await room.leave();
  });
});
