// 황금섬: 하루 한 번 굴림, 워프를 밟으면 나만의 황금섬, 반짝이 줍기, 돌아가기, 시간 제한, 운영자 /황금섬
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  GOLDEN_STAY_MS,
  GOLDEN_WARP_MS,
  MESSAGE,
  tileCenter,
  type AdminMoveMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState, RoomCore } from '../src/rooms/MapRoom.ts';
import { GoldenBoard } from '../src/golden.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2644;

describe('GoldenBoard', () => {
  it('하루 한 번만 굴리고, 워프는 1시간, 밟으면 10분', () => {
    const b = new GoldenBoard();
    const now = Date.UTC(2026, 11, 3, 3);
    expect(b.roll('a', now, () => 0.5)).toBe(false);
    expect(b.roll('a', now + 1000, () => 0)).toBe(false); // 오늘 이미 굴림
    expect(b.roll('b', now, () => 0.01)).toBe(true);
    expect(b.warp('b', now)?.until).toBe(now + GOLDEN_WARP_MS);
    expect(b.warp('b', now + GOLDEN_WARP_MS)).toBeNull();
    // 다음 날 다시 굴림
    expect(b.roll('a', now + 24 * 3600_000, () => 0)).toBe(true);
    expect(b.enter('a', now + 24 * 3600_000)).toBe(now + 24 * 3600_000 + GOLDEN_STAY_MS);
    expect(b.warp('a', now + 24 * 3600_000)).toBeNull(); // 밟으면 닫힘
    b.force('b', now);
    expect(b.warp('b', now)).not.toBeNull();
  });
});

describe('황금섬', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let n = 0;
  beforeAll(async () => {
    // 굴림이 늘 성공하도록 (rand 0 < 2%)
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000, rand: () => 0 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  type User = Awaited<ReturnType<typeof t.makeUser>>;
  async function join(u: User, map: string, options: Record<string, unknown> = {}) {
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, options);
    const notices: string[] = [];
    let moved: AdminMoveMessage | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.adminMove, (m: AdminMoveMessage) => (moved = m));
    room.send(MESSAGE.hello, {});
    room.send(MESSAGE.inventory);
    await new Promise((r) => setTimeout(r, 300));
    const server = () => t.colyseus.getRoomById(room.roomId)!;
    return {
      room,
      notices,
      moved: () => moved as AdminMoveMessage | null,
      state: () => server().state as MapState,
      /** 서버 쪽 내 위치를 칸으로 옮김 (걷기 대신) */
      teleport: (x: number, y: number) => {
        const p = (server().state as MapState).players.get(room.sessionId)!;
        Object.assign(p, tileCenter({ tileX: x, tileY: y }));
      },
    };
  }

  it('내 섬에 처음 들어오면 굴려서 워프가 생기고, 밟으면 황금섬 → 반짝이 → 돌아가기', async () => {
    const u = await t.makeUser(`gold${++n}`, {
      map: 'farm',
      ...tileCenter({ tileX: 9, tileY: 9 }),
    });
    const farm = await join(u, 'farm', { owner: u.account.id });
    await vi.waitFor(() => expect(farm.state().goldenWarp).not.toBe(''));
    expect(farm.notices.some((s) => s.includes('황금 워프'))).toBe(true);
    const [wx, wy] = farm.state().goldenWarp.split(',').map(Number) as [number, number];
    // 멀리서는 못 씀
    farm.room.send(MESSAGE.golden, { action: 'enter' });
    await vi.waitFor(() => expect(farm.notices).toContain('황금 워프 위에 서 주세요.'));
    farm.teleport(wx, wy);
    farm.room.send(MESSAGE.golden, { action: 'enter' });
    await vi.waitFor(() => expect(farm.moved()?.map).toBe('golden'));
    await vi.waitFor(() => expect(farm.state().goldenWarp).toBe(''));
    await farm.room.leave();

    const isle = await join(u, 'golden', { owner: u.account.id });
    expect(isle.state().goldenUntil).toBeGreaterThan(Date.now());
    // 반짝이 g2 (14, 12) 줍기
    isle.teleport(14, 12);
    isle.room.send(MESSAGE.gather, { pointId: 'g2', slot: 0 });
    await vi.waitFor(() => {
      const sim = [
        ...(t.colyseus.getRoomById(isle.room.roomId) as unknown as RoomCore).sims.values(),
      ][0]!;
      // 방문 중에 게임 날짜가 바뀌어도 다시 못 줍게 다음 날까지 막음
      expect(sim.eco.gathered['golden:g2']).toBe(isle.state().day + 1);
    });
    isle.room.send(MESSAGE.golden, { action: 'leave' });
    await vi.waitFor(() => expect(isle.moved()?.map).toBe('farm'));
    await isle.room.leave();
    // 돌아간 뒤에는 다시 못 들어감
    await expect(join(u, 'golden', { owner: u.account.id })).rejects.toThrow(/황금 워프/);
  });

  it('워프 없이·남의 황금섬에는 못 들어감, 시간이 끝나면 내 섬으로', async () => {
    const a = await t.makeUser(`gold${++n}`);
    const b = await t.makeUser(`gold${++n}`);
    await expect(join(a, 'golden', { owner: a.account.id })).rejects.toThrow(/황금 워프/);
    t.golden.force(a.account.id, Date.now());
    t.golden.enter(a.account.id, Date.now());
    await expect(join(b, 'golden', { owner: a.account.id })).rejects.toThrow(/황금 워프/);
    const isle = await join(a, 'golden', { owner: a.account.id });
    t.golden.end(a.account.id);
    await vi.waitFor(() => expect(isle.moved()?.map).toBe('farm'), { timeout: 3000 });
    expect(isle.notices.some((s) => s.includes('시간이 끝났어요'))).toBe(true);
    await isle.room.leave();
  });

  it('운영자 /황금섬: 오늘 이미 굴렸어도 워프를 엶', async () => {
    const gm = await t.makeUser(`gold${++n}`);
    const u = await t.makeUser(`gold${++n}`);
    t.golden.roll(u.account.id, Date.now(), () => 0.9);
    const r = await t.adminService.run(
      { accountId: gm.account.id, name: gm.character.name, source: 'cli' },
      { action: 'golden', target: u.character.name },
      '시험',
    );
    expect(r.ok).toBe(true);
    expect(t.golden.warp(u.account.id, Date.now())).not.toBeNull();
  });
});
