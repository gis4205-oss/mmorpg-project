import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import {
  MESSAGE,
  TILE_SIZE,
  encodeInput,
  mapInfo,
  tileCenter,
  type MoveMessage,
  type WelcomeMessage,
} from '@mmo/shared';
import { createGameServer } from '../src/app.ts';
import { cleanName, type MapState } from '../src/rooms/MapRoom.ts';

const UP = encodeInput({ up: true, down: false, left: false, right: false });
const RIGHT = encodeInput({ up: false, down: false, left: false, right: true });

describe('MapRoom', () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    colyseus = await boot(
      createGameServer({ worldEpochMs: Date.now(), dbStatus: () => 'unavailable' }),
      2599,
    );
  });
  afterAll(async () => {
    await colyseus.shutdown();
  });

  const playerOf = (room: { state: unknown }, id: string) =>
    (room.state as MapState).players.get(id)!;

  it('town에 들어가면 spawn 위치에 서고, hello에 welcome으로 답함', async () => {
    const room = await colyseus.createRoom('town', {});
    const client = await colyseus.connectTo(room, { name: '  가나다  ' });

    const welcome = await new Promise<WelcomeMessage>((resolve) => {
      client.onMessage(MESSAGE.welcome, resolve);
      client.send(MESSAGE.hello);
    });
    expect(welcome.sessionId).toBe(client.sessionId);
    expect(welcome.db).toBe('unavailable');

    const p = playerOf(room, client.sessionId);
    expect(p.name).toBe('가나다');
    expect({ x: p.x, y: p.y }).toEqual(tileCenter(mapInfo('town').spawn));
    await client.leave();
  });

  it('두 명이 들어오면 서로 보이고, 한 명이 나가면 사라짐', async () => {
    const room = await colyseus.createRoom('town', {});
    const a = await colyseus.connectTo(room, { name: 'A' });
    const b = await colyseus.connectTo(room, { name: 'B' });
    expect((room.state as MapState).players.size).toBe(2);

    await a.leave();
    await vi.waitFor(() => expect((room.state as MapState).players.size).toBe(1));
    expect(playerOf(room, b.sessionId).name).toBe('B');
    await b.leave();
  });

  it('이동 입력 1개 = 4px, 처리한 입력 번호(seq)를 돌려줌', async () => {
    const room = await colyseus.createRoom('town', {});
    const client = await colyseus.connectTo(room, {});
    const start = { ...tileCenter(mapInfo('town').spawn) };
    for (let seq = 1; seq <= 5; seq++)
      client.send(MESSAGE.move, { seq, input: RIGHT } satisfies MoveMessage);

    await vi.waitFor(() => expect(playerOf(room, client.sessionId).seq).toBe(5));
    const p = playerOf(room, client.sessionId);
    expect(p.x).toBeCloseTo(start.x + 20);
    expect(p.y).toBe(start.y);
    expect(p.facing).toBe('right');
    await client.leave();
  });

  it('클라이언트가 벽 쪽으로 아무리 보내도 서버가 막음 (분수)', async () => {
    const room = await colyseus.createRoom('town', {});
    const client = await colyseus.connectTo(room, {});
    for (let seq = 1; seq <= 20; seq++) client.send(MESSAGE.move, { seq, input: UP });

    await vi.waitFor(() => expect(playerOf(room, client.sessionId).seq).toBe(20), {
      timeout: 3000,
    });
    // 분수 아래쪽 끝(20번째 줄 = 320px) + 상자 반 높이
    expect(playerOf(room, client.sessionId).y).toBe(20 * TILE_SIZE + 2.5);
    await client.leave();
  });

  it('입력을 한꺼번에 몰아 보내도 시간보다 빨리 움직이지 못함', async () => {
    const room = await colyseus.createRoom('town', {});
    const client = await colyseus.connectTo(room, {});
    for (let seq = 1; seq <= 20; seq++) client.send(MESSAGE.move, { seq, input: RIGHT });

    await new Promise((r) => setTimeout(r, 150));
    // 150ms ≈ 3틱 + 여유 5틱 → 많아야 9개쯤
    expect(playerOf(room, client.sessionId).seq).toBeLessThanOrEqual(10);
    await vi.waitFor(() => expect(playerOf(room, client.sessionId).seq).toBe(20), {
      timeout: 3000,
    });
    await client.leave();
  });

  it('잘못된 메시지·같은 번호 재전송은 무시', async () => {
    const room = await colyseus.createRoom('town', {});
    const client = await colyseus.connectTo(room, {});
    const start = tileCenter(mapInfo('town').spawn);
    client.send(MESSAGE.move, { seq: 1, input: 99 });
    client.send(MESSAGE.move, { seq: 'x', input: RIGHT });
    client.send(MESSAGE.move, null);
    client.send(MESSAGE.move, { seq: 2, input: RIGHT });
    client.send(MESSAGE.move, { seq: 2, input: RIGHT });
    client.send(MESSAGE.move, { seq: 1, input: RIGHT });

    await vi.waitFor(() => expect(playerOf(room, client.sessionId).seq).toBe(2));
    await new Promise((r) => setTimeout(r, 120));
    expect(playerOf(room, client.sessionId).x).toBeCloseTo(start.x + 4);
    await client.leave();
  });

  it('town에서 포털로 farm에 오면 서버가 정한 도착 칸에 섬', async () => {
    const room = await colyseus.sdk.joinOrCreate('farm', { owner: 'guest-a', from: 'town' });
    const server = colyseus.getRoomById(room.roomId)!;
    const p = playerOf(server, room.sessionId);
    expect({ x: p.x, y: p.y }).toEqual(tileCenter({ tileX: 37, tileY: 15 }));
    await room.leave();
  });

  it('farm은 주인마다 따로, 같은 주인이면 같은 룸', async () => {
    const a1 = await colyseus.sdk.joinOrCreate('farm', { owner: 'guest-1' });
    const a2 = await colyseus.sdk.joinOrCreate('farm', { owner: 'guest-1' });
    const b = await colyseus.sdk.joinOrCreate('farm', { owner: 'guest-2' });
    expect(a2.roomId).toBe(a1.roomId);
    expect(b.roomId).not.toBe(a1.roomId);
    await Promise.all([a1.leave(), a2.leave(), b.leave()]);
  });
});

describe('cleanName', () => {
  it('공백 정리, 12자 제한, 비면 기본 이름', () => {
    expect(cleanName('  a   b ')).toBe('a b');
    expect(cleanName('가'.repeat(20))).toHaveLength(12);
    expect(cleanName('')).toBe('여행자');
    expect(cleanName(42)).toBe('여행자');
  });
});
