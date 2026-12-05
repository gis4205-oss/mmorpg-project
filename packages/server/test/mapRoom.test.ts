import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  CLOSE_CODE,
  MESSAGE,
  TILE_SIZE,
  encodeInput,
  mapInfo,
  tileCenter,
  type JoinOptions,
  type MoveMessage,
  type WelcomeMessage,
} from '@mmo/shared';
import { startPosition, type MapState } from '../src/rooms/MapRoom.ts';
import { bootTestServer } from './helpers.ts';

const UP = encodeInput({ up: true, down: false, left: false, right: false });
const RIGHT = encodeInput({ up: false, down: false, left: false, right: true });
const PORT = 2599;
const spawn = tileCenter(mapInfo('town').spawn);

type Booted = Awaited<ReturnType<typeof bootTestServer>>;

describe('MapRoom', () => {
  let t: Booted;
  let n = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 200 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  /** 사용자마다 따로 SDK 클라이언트 (토큰이 섞이지 않게) */
  async function join(map: 'town' | 'farm', token: string | null, options: JoinOptions = {}) {
    const sdk = new Client(`http://localhost:${PORT}`);
    if (token) sdk.auth.token = token;
    return sdk.joinOrCreate(map, options);
  }
  const user = (at?: Parameters<Booted['makeUser']>[1]) => t.makeUser(`user${++n}`, at);
  const serverRoom = (room: Room) => t.colyseus.getRoomById(room.roomId)!;
  const players = (room: Room) => (serverRoom(room).state as MapState).players;
  const me = (room: Room) => players(room).get(room.sessionId)!;

  it('토큰이 없거나 틀리면 못 들어감', async () => {
    await expect(join('town', null)).rejects.toThrow();
    await expect(join('town', 'not-a-token')).rejects.toThrow();
  });

  it('캐릭터 이름·외형·저장된 위치로 입장, hello에 welcome으로 답함', async () => {
    const at = tileCenter({ tileX: 25, tileY: 22 });
    const u = await user(at);
    const room = await join('town', u.token);

    const welcome = await new Promise<WelcomeMessage>((resolve) => {
      room.onMessage(MESSAGE.welcome, resolve);
      room.send(MESSAGE.hello);
    });
    expect(welcome.sessionId).toBe(room.sessionId);

    const p = me(room);
    expect({ name: p.name, look: p.look, x: p.x, y: p.y, facing: p.facing }).toEqual({
      name: u.character.name,
      look: 1,
      ...at,
      facing: 'left',
    });
    await room.leave();
  });

  it('저장된 위치가 다른 맵이거나 막힌 칸이면 spawn에서 시작', () => {
    const town = mapInfo('town');
    const base = { id: 'c', accountId: 'a', name: 'x', look: 0, facing: 'down' };
    expect(startPosition(town, { ...base, currentMap: 'farm', x: 100, y: 100 })).toEqual(spawn);
    // 분수 한가운데 (막힘)
    expect(startPosition(town, { ...base, currentMap: 'town', x: 30 * 16, y: 19 * 16 })).toEqual(
      spawn,
    );
    expect(startPosition(town, { ...base, currentMap: 'town', x: NaN, y: 5 })).toEqual(spawn);
    expect(startPosition(town, { ...base, currentMap: 'farm', x: 1, y: 1 }, 'farm')).toEqual(
      tileCenter({ tileX: 2, tileY: 19 }),
    );
  });

  it('두 명이 들어오면 서로 보이고, 한 명이 나가면 사라짐', async () => {
    const a = await join('town', (await user()).token);
    const b = await join('town', (await user()).token);
    expect(serverRoom(a).roomId).toBe(serverRoom(b).roomId);
    expect(players(a).size).toBe(2);
    await a.leave();
    await vi.waitFor(() => expect(players(b).size).toBe(1));
    await b.leave();
  });

  it('이동 입력 1개 = 4px, 처리한 입력 번호(seq)를 돌려줌', async () => {
    const room = await join('town', (await user()).token);
    for (let seq = 1; seq <= 5; seq++)
      room.send(MESSAGE.move, { seq, input: RIGHT } satisfies MoveMessage);
    await vi.waitFor(() => expect(me(room).seq).toBe(5));
    expect(me(room).x).toBeCloseTo(spawn.x + 20);
    expect(me(room).facing).toBe('right');
    await room.leave();
  });

  it('클라이언트가 벽 쪽으로 아무리 보내도 서버가 막음 (분수)', async () => {
    const room = await join('town', (await user()).token);
    for (let seq = 1; seq <= 20; seq++) room.send(MESSAGE.move, { seq, input: UP });
    await vi.waitFor(() => expect(me(room).seq).toBe(20), { timeout: 3000 });
    expect(me(room).y).toBe(20 * TILE_SIZE + 2.5);
    await room.leave();
  });

  it('입력을 한꺼번에 몰아 보내도 시간보다 빨리 움직이지 못함', async () => {
    const room = await join('town', (await user()).token);
    for (let seq = 1; seq <= 20; seq++) room.send(MESSAGE.move, { seq, input: RIGHT });
    await new Promise((r) => setTimeout(r, 150));
    expect(me(room).seq).toBeLessThanOrEqual(10);
    await vi.waitFor(() => expect(me(room).seq).toBe(20), { timeout: 3000 });
    await room.leave();
  });

  it('잘못된 메시지·같은 번호 재전송은 무시', async () => {
    const room = await join('town', (await user()).token);
    room.send(MESSAGE.move, { seq: 1, input: 99 });
    room.send(MESSAGE.move, { seq: 'x', input: RIGHT });
    room.send(MESSAGE.move, null);
    room.send(MESSAGE.move, { seq: 2, input: RIGHT });
    room.send(MESSAGE.move, { seq: 2, input: RIGHT });
    room.send(MESSAGE.move, { seq: 1, input: RIGHT });
    await vi.waitFor(() => expect(me(room).seq).toBe(2));
    await new Promise((r) => setTimeout(r, 120));
    expect(me(room).x).toBeCloseTo(spawn.x + 4);
    await room.leave();
  });

  it('나가면 마지막 위치가 저장되고, 다시 들어오면 그 자리에서 시작', async () => {
    const u = await user();
    const room = await join('town', u.token);
    for (let seq = 1; seq <= 5; seq++) room.send(MESSAGE.move, { seq, input: RIGHT });
    await vi.waitFor(() => expect(me(room).seq).toBe(5));
    await room.leave();

    await vi.waitFor(async () => {
      const c = await t.store.findCharacterByAccount(u.account.id);
      expect(c!.x).toBeCloseTo(spawn.x + 20);
      expect(c!.facing).toBe('right');
    });
    const again = await join('town', u.token);
    expect(me(again).x).toBeCloseTo(spawn.x + 20);
    await again.leave();
  });

  it('접속 중에도 주기적으로 저장 (서버가 갑자기 꺼져도 최대 한 주기만 잃음)', async () => {
    const u = await user();
    const room = await join('town', u.token);
    for (let seq = 1; seq <= 3; seq++) room.send(MESSAGE.move, { seq, input: RIGHT });
    // 테스트 서버의 저장 주기 200ms (운영 30초)
    await vi.waitFor(
      async () => {
        const c = await t.store.findCharacterByAccount(u.account.id);
        expect(c!.x).toBeCloseTo(spawn.x + 12);
      },
      { timeout: 1500 },
    );
    await room.leave();
  });

  it('같은 계정으로 다시 접속하면 이전 접속은 끊김 (위치는 이어받음)', async () => {
    const u = await user();
    const first = await join('town', u.token);
    const kicked = new Promise<number>((resolve) => first.onLeave((code) => resolve(code)));
    for (let seq = 1; seq <= 4; seq++) first.send(MESSAGE.move, { seq, input: RIGHT });
    await vi.waitFor(() => expect(me(first).seq).toBe(4));

    const second = await join('town', u.token);
    expect(await kicked).toBe(CLOSE_CODE.duplicateLogin);
    expect(me(second).x).toBeCloseTo(spawn.x + 16);
    await vi.waitFor(() => expect(players(second).size).toBe(1));
    expect(t.sessions.isActive(u.account.id, second.sessionId)).toBe(true);
    await second.leave();
  });

  it('town에서 포털로 farm에 오면 서버가 정한 도착 칸에 서고, farm이 저장됨', async () => {
    const u = await user();
    // 방금 마을을 떠나야 from을 믿음 (섬·집도 sessions.leftFrom)
    const town = await join('town', u.token);
    await town.leave();
    const room = await join('farm', u.token, { owner: u.account.id, from: 'town' });
    expect({ x: me(room).x, y: me(room).y }).toEqual(tileCenter({ tileX: 37, tileY: 15 }));
    await vi.waitFor(async () => {
      expect((await t.store.findCharacterByAccount(u.account.id))!.currentMap).toBe('farm');
    });
    await room.leave();
  });

  it('farm은 주인마다 따로, 남의 농장에는 못 들어감 (친구 방문은 M6)', async () => {
    const a = await user();
    const b = await user();
    const ra = await join('farm', a.token, { owner: a.account.id });
    const rb = await join('farm', b.token, { owner: b.account.id });
    expect(ra.roomId).not.toBe(rb.roomId);
    await expect(join('farm', b.token, { owner: a.account.id })).rejects.toThrow();
    await Promise.all([ra.leave(), rb.leave()]);
  });
});
