// 맵 이동: 함께 쓰는 맵은 방금 떠난 맵의 포털 옆이었을 때만 포털 도착 칸에 (아무 맵이나 순간 이동 막기)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  encodeInput,
  arrivalTile,
  islandInfo,
  mapInfo,
  tileCenter,
  airportSpot,
  MAP_DATA,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { exitTargets } from '../src/rooms/roomTypes.ts';
import { SessionRegistry, EXIT_TTL_MS } from '../src/sessions.ts';
import { AdminHub, PENDING_MOVE_MS } from '../src/admin/hub.ts';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2654;

describe('포털 이동 서버 확인', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const connect = (token: string) => {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    return sdk;
  };
  const me = (room: Room) => {
    const p = (room.state as MapState).players.get(room.sessionId)!;
    return { x: p.x, y: p.y };
  };
  const join = async (sdk: Client, map: string, opts: object = {}) => {
    const room: Room = await sdk.joinOrCreate(map, opts);
    room.onMessage('*', () => {});
    // 상태가 처음 올 때까지
    await new Promise<void>((res) => {
      if ((room.state as MapState | undefined)?.players?.get(room.sessionId)) return res();
      room.onStateChange.once(() => res());
    });
    return room;
  };

  it('마을 바닷가 포털 옆에서 떠나면 바닷가 포털 도착 칸에 섬', async () => {
    const u = await t.makeUser('pt-ok', tileCenter(arrivalTile('town', 'beach')));
    const sdk = connect(u.token);
    const town = await join(sdk, 'town');
    await town.leave();
    const beach = await join(sdk, 'beach', { from: 'town' });
    expect(me(beach)).toEqual(tileCenter(arrivalTile('beach', 'town')));
    await beach.leave();
  });

  it('포털에서 먼 곳에서 떠나 다른 맵으로 바로 가면 거절 (마을로 가라는 안내)', async () => {
    const u = await t.makeUser('pt-far');
    const sdk = connect(u.token);
    const town = await join(sdk, 'town');
    await town.leave();
    await expect(join(sdk, 'beach', { from: 'town' })).rejects.toThrow(/바로 갈 수 없어요/);
    // 포털을 말하지 않아도 마찬가지
    await expect(join(sdk, 'hill')).rejects.toThrow(/바로 갈 수 없어요/);
    // 마을은 어디서든 돌아갈 수 있음
    const back = await join(sdk, 'town');
    expect(back.name).toBe('town');
    await back.leave();
  });

  it('포털 옆이 아니면 from을 무시하고 저장된 자리에서 시작 (다시 접속)', async () => {
    const at = { ...tileCenter(mapInfo('beach').spawn), map: 'beach' };
    const u = await t.makeUser('pt-resume', at);
    const sdk = connect(u.token);
    // 서버가 다시 켜진 뒤처럼 떠난 기록이 없이 from을 들고 옴 → 마지막에 있던 바닷가의 저장된 자리
    const beach = await join(sdk, 'beach', { from: 'town' });
    expect(me(beach)).toEqual({ x: at.x, y: at.y });
    await beach.leave();
  });

  it('마을로 가면서 다른 맵 포털에서 왔다고 해도 저장된 자리 (포털 도착 칸 아님)', async () => {
    const u = await t.makeUser('pt-town');
    const sdk = connect(u.token);
    const town = await join(sdk, 'town', { from: 'cave' });
    expect(me(town)).toEqual(tileCenter(mapInfo('town').spawn));
    await town.leave();
  });

  it('아직 처리하지 않은 이동 입력까지 걸어 본 자리로 포털을 봄 (서버가 몇 걸음 늦어도 정상 이동)', async () => {
    // 바닷가 포털에서 7칸 위 (닿는 거리 5칸 밖)
    const portal = mapInfo('town').portals.find((p) => p.targetMap === 'beach')!;
    const at = { x: portal.x + 8, y: portal.y - 7 * 16 };
    const u = await t.makeUser('pt-lag', at);
    const sdk = connect(u.token);
    const town = await join(sdk, 'town');
    const core = t.colyseus.getRoomById(town.roomId) as unknown as RoomCore & {
      sims: Map<string, { queue: { seq: number; input: number }[] }>;
      noteExit(sessionId: string): void;
    };
    core.noteExit(town.sessionId);
    expect(t.sessions.cameFrom(u.account.id, 'town', 'beach')).toBe(false);
    // 아래로 걷는 입력 12개가 밀려 있음 (12 × 4px = 48px)
    const sim = core.sims.get(town.sessionId)!;
    for (let i = 0; i < 12; i++)
      sim.queue.push({
        seq: 1000 + i,
        input: encodeInput({ up: false, down: true, left: false, right: false }),
      });
    core.noteExit(town.sessionId);
    expect(t.sessions.cameFrom(u.account.id, 'town', 'beach')).toBe(true);
    sim.queue.length = 0;
    await town.leave();
  });

  it('운영자 이동은 1분이 지나면 버림 (나중 접속에서 포털 확인을 건너뛰지 않게)', () => {
    const hub = new AdminHub();
    const now = Date.now();
    hub.pendingMoves.set('a', { map: 'beach', x: 10, y: 10, at: now - PENDING_MOVE_MS - 1 });
    expect(hub.takePendingMove('a', 'beach', null)).toBeUndefined();
    hub.pendingMoves.set('b', { map: 'beach', x: 10, y: 10, at: now });
    expect(hub.takePendingMove('b', 'beach', null)).toMatchObject({ x: 10, y: 10 });
  });

  it('떠날 때 닿는 포털 목록: 가까운 포털·섬 비행장만', () => {
    const town = mapInfo('town');
    expect(exitTargets(town, tileCenter(arrivalTile('town', 'beach')))).toEqual(['beach']);
    expect(exitTargets(town, tileCenter(town.spawn))).toEqual([]);
    const farm = islandInfo(null);
    const a = airportSpot(MAP_DATA.farm);
    expect(exitTargets(farm, tileCenter(a), a)).toContain('town');
  });

  it('떠난 기록은 맵·목적지·시간이 맞을 때만', () => {
    const s = new SessionRegistry();
    s.noteExit('a', { map: 'town', near: ['beach'], at: 1000 });
    expect(s.cameFrom('a', 'town', 'beach', 2000)).toBe(true);
    expect(s.cameFrom('a', 'town', 'hill', 2000)).toBe(false);
    expect(s.cameFrom('a', 'forest', 'beach', 2000)).toBe(false);
    expect(s.cameFrom('a', 'town', 'beach', 1000 + EXIT_TTL_MS + 1)).toBe(false);
    expect(s.cameFrom('b', 'town', 'beach', 2000)).toBe(false);
  });

  it('섬·집으로 들어갈 때는 떠난 맵도 같은 주인이어야 함', () => {
    const s = new SessionRegistry();
    s.noteExit('a', { map: 'house', near: ['farm'], owner: 'me', at: 1000 });
    expect(s.cameFrom('a', 'house', 'farm', 2000, 'me')).toBe(true);
    expect(s.cameFrom('a', 'house', 'farm', 2000, 'friend')).toBe(false);
    s.noteExit('a', { map: 'farm', near: ['town'], owner: 'me', at: 1000 });
    expect(s.cameFrom('a', 'farm', 'town', 2000)).toBe(true);
  });
});
