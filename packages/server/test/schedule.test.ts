// 예약 공지·점검 카운트다운: 때가 되면 공지, 10·5·1분 전 알림, 점검 시각에 모두 내보내고 운영자만 접속
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client } from '@colyseus/sdk';
import { CLOSE_CODE, MESSAGE, type MaintenanceMessage, type NoticeMessage } from '@mmo/shared';
import { AdminHub, type LivePlayer, type LiveOp } from '../src/admin/hub.ts';
import { ScheduleBoard, SCHEDULE_STATE_KEY } from '../src/schedule.ts';
import type { SocialHub } from '../src/social.ts';
import { MemoryStore } from '../src/store.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2640;

/** 시계를 손으로 움직이는 보드 + 보낸 메시지·내보낸 사람 */
async function fakeBoard(store = new MemoryStore(), start = 1_000_000) {
  let now = start;
  const sent: { type: string; msg: unknown }[] = [];
  const social = { broadcast: (type: string, msg: unknown) => sent.push({ type, msg }) };
  const hub = new AdminHub();
  const kicked: LiveOp[] = [];
  hub.register({
    accountId: 'a1',
    name: '바다',
    apply: (op: LiveOp) => {
      kicked.push(op);
      return { ok: true };
    },
  } as unknown as LivePlayer);
  const board = new ScheduleBoard(store, social as unknown as SocialHub, hub, () => now);
  await board.ready;
  const notices = () =>
    sent.filter((s) => s.type === MESSAGE.notice).map((s) => (s.msg as NoticeMessage).text);
  return {
    board,
    store,
    sent,
    kicked,
    notices,
    at: () => now,
    advance: async (ms: number) => {
      now += ms;
      await board.tick();
    },
  };
}

describe('예약 공지·점검 (보드)', () => {
  it('예약 공지는 때가 되면 한 번만, 취소하면 안 감', async () => {
    const f = await fakeBoard();
    const a = await f.board.addNotice(f.at() + 60_000, '축제 시작!', '운영자');
    const b = await f.board.addNotice(f.at() + 120_000, '취소될 공지', '운영자');
    expect(a.ok && b.ok).toBe(true);
    if (!b.ok) return;
    expect((await f.board.cancelNotice(b.value.id)).ok).toBe(true);
    await f.advance(59_000);
    expect(f.notices()).toEqual([]);
    await f.advance(2_000);
    expect(f.notices()).toEqual(['[공지] 축제 시작!']);
    await f.advance(120_000);
    expect(f.notices()).toEqual(['[공지] 축제 시작!']);
    expect(f.board.notices()).toEqual([]);
  });

  it('지난 시각·너무 먼 때(공지 31일, 점검 7일)·빈 내용은 안 됨', async () => {
    const f = await fakeBoard();
    expect((await f.board.addNotice(f.at() - 1, 'x', 'g')).ok).toBe(false);
    expect((await f.board.addNotice(f.at() + 32 * 86_400_000, 'x', 'g')).ok).toBe(false);
    expect((await f.board.setMaintenance(f.at() + 8 * 86_400_000, '', 'g')).ok).toBe(false);
    expect((await f.board.addNotice(f.at() + 1000, '  ', 'g')).ok).toBe(false);
    expect((await f.board.cancelNotice(99)).ok).toBe(false);
  });

  it('점검: 정하면 모두에게 카운트다운, 10·5·1분 전 알림, 시각이 되면 내보내고 닫음', async () => {
    const f = await fakeBoard();
    const r = await f.board.setMaintenance(f.at() + 12 * 60_000, '업데이트', '운영자');
    expect(r.ok).toBe(true);
    const last = () =>
      f.sent.filter((s) => s.type === MESSAGE.maintenance).at(-1)?.msg as MaintenanceMessage;
    expect(last()).toEqual({ at: f.at() + 12 * 60_000, text: '업데이트' });
    expect(f.notices()[0]).toContain('점검을 시작해요');
    await f.advance(2 * 60_000);
    await f.advance(5 * 60_000);
    await f.advance(4 * 60_000);
    expect(f.notices().slice(1)).toEqual([
      '[점검] 10분 뒤 점검을 시작해요. 하던 일을 마무리해 주세요.',
      '[점검] 5분 뒤 점검을 시작해요. 하던 일을 마무리해 주세요.',
      '[점검] 1분 뒤 점검을 시작해요. 하던 일을 마무리해 주세요.',
    ]);
    expect(f.board.closed).toBe(false);
    await f.advance(60_000);
    expect(f.board.closed).toBe(true);
    expect(f.kicked).toEqual([
      expect.objectContaining({ kind: 'kick', code: CLOSE_CODE.maintenance }),
    ]);
    expect(last()).toEqual({ at: null, text: '' });
    // 끝내면 다시 열림
    expect(await f.board.cancelMaintenance()).toEqual({ ok: true, value: 'reopened' });
    expect(f.board.closed).toBe(false);
  });

  it('점검 취소: 카운트다운이 사라지고 내보내지 않음', async () => {
    const f = await fakeBoard();
    await f.board.setMaintenance(f.at() + 3 * 60_000, '', '운영자');
    expect(await f.board.cancelMaintenance()).toEqual({ ok: true, value: 'cancelled' });
    await f.advance(10 * 60_000);
    expect(f.board.closed).toBe(false);
    expect(f.kicked).toEqual([]);
    // 3분 남기고 정했으니 10·5분 알림은 보내지 않음
    expect(f.notices().some((n) => n.includes('10분 뒤'))).toBe(false);
  });

  it('다시 켜도 예약이 남고, 꺼져 있는 동안 지난 점검은 버림', async () => {
    const store = new MemoryStore();
    const f = await fakeBoard(store);
    await f.board.addNotice(f.at() + 60_000, '남는 공지', 'g');
    await f.board.setMaintenance(f.at() + 60_000, '', 'g');
    const again = await fakeBoard(store, f.at() + 30_000);
    expect(again.board.notices().map((n) => n.text)).toEqual(['남는 공지']);
    expect(again.board.message().at).toBe(f.at() + 60_000);
    const later = await fakeBoard(store, f.at() + 120_000);
    expect(later.board.message().at).toBeNull();
    expect(await store.getServerState(SCHEDULE_STATE_KEY)).toBeTruthy();
  });
});

describe('예약 공지·점검 (서버)', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  beforeAll(async () => {
    t = await bootTestServer(PORT);
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('들어오면 점검 예정을 받고, 점검 중에는 운영자만 들어옴', async () => {
    const u = await t.makeUser('maint1');
    const gm = await t.makeUser('maint2');
    await t.store.setRole(gm.account.id, 'gm');
    await t.schedule.ready;
    const at = Date.now() + 60 * 60_000;
    await t.schedule.setMaintenance(at, '업데이트', '운영자');

    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('town', {});
    let got: MaintenanceMessage | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.maintenance, (m: MaintenanceMessage) => (got = m));
    room.send(MESSAGE.maintenance);
    await vi.waitFor(() => expect(got).toEqual({ at, text: '업데이트' }));
    await room.leave();

    // 점검 시작 (시각을 바로 앞으로)
    await t.schedule.setMaintenance(Date.now() + 50, '', '운영자');
    await new Promise((r) => setTimeout(r, 80));
    await t.schedule.tick();
    expect(t.schedule.closed).toBe(true);
    await expect(sdk.joinOrCreate('town', {})).rejects.toThrow('점검 중');
    const gmSdk = new Client(t.url);
    gmSdk.auth.token = gm.token;
    const gmRoom = await gmSdk.joinOrCreate('town', {});
    await gmRoom.leave();
    await t.schedule.cancelMaintenance();
    const back = await sdk.joinOrCreate('town', {});
    await back.leave();
  });
});
