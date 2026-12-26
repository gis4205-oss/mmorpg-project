// 게임 안 운영 모드, 먼저 적고 하는 운영자 기록, 로그인 알림
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  FIELD_COMMANDS,
  GM_COMMANDS,
  GM_MODE_MS,
  MESSAGE,
  START_GOLD,
  type GmReplyMessage,
} from '@mmo/shared';
import { GM_MODE_AWAY_MS, GmModeBoard } from '../src/admin/gmMode.ts';
import { loginItems } from '../src/admin/inbox.ts';
import { LOGIN_WATCH_KEY, LoginWatch } from '../src/admin/loginWatch.ts';
import { UNFINISHED } from '../src/admin/service.ts';
import { MemoryStore } from '../src/store.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2752;

describe('운영 모드 (기기에 묶임)', () => {
  let now = 0;
  let b: GmModeBoard;
  beforeEach(() => {
    now = 1_000_000;
    b = new GmModeBoard(false, () => now);
  });

  it('접속해 있을 때만 켜지고 30분 뒤 꺼짐', () => {
    expect(b.turnOn('a', 'pc')).toBeNull();
    b.enter('a', 's1', 'pc');
    expect(b.allows('a', 's1')).toBe(false);
    expect(b.turnOn('a', 'pc')).toBe(now + GM_MODE_MS);
    expect(b.allows('a', 's1')).toBe(true);
    expect(b.allows('a', 's0')).toBe(false);
    now += GM_MODE_MS;
    expect(b.allows('a', 's1')).toBe(false);
    expect(b.until('a')).toBeNull();
  });

  it('맵을 옮기면 이어지고 (새 접속이 먼저 들어와도), 옛 접속은 못 씀', () => {
    b.enter('a', 's1', 'pc');
    b.turnOn('a', 'pc');
    expect(b.enter('a', 's2', 'pc')).toBe(false);
    b.leave('a', 's1');
    expect(b.allows('a', 's2')).toBe(true);
    expect(b.allows('a', 's1')).toBe(false);
  });

  it('다른 기기에서 들어오면 꺼지고, 원래 기기로 돌아와도 꺼진 채', () => {
    b.enter('a', 's1', 'pc');
    b.turnOn('a', 'pc');
    expect(b.enter('a', 's2', 'thief')).toBe(true);
    expect(b.allows('a', 's2')).toBe(false);
    expect(b.enter('a', 's3', 'pc')).toBe(false);
    expect(b.allows('a', 's3')).toBe(false);
  });

  it('잠깐 끊겼다 돌아오면 이어지고, 오래 비우면 꺼짐', () => {
    b.enter('a', 's1', 'pc');
    b.turnOn('a', 'pc');
    b.leave('a', 's1');
    expect(b.turnOn('a', 'pc')).toBeNull();
    now += GM_MODE_AWAY_MS;
    expect(b.enter('a', 's2', 'pc')).toBe(false);
    expect(b.allows('a', 's2')).toBe(true);
    b.leave('a', 's2');
    now += GM_MODE_AWAY_MS + 1;
    expect(b.enter('a', 's3', 'pc')).toBe(true);
    expect(b.allows('a', 's3')).toBe(false);
  });

  it('켤 때 본 그 접속이 아니거나, 로그인이 무효가 됐으면 켜지지 않고 켜진 것도 꺼짐', () => {
    b.enter('a', 's1', 'pc', 3);
    expect(b.connected('a')).toBe('pc');
    expect(b.turnOn('a', 'thief', 3)).toBeNull();
    expect(b.turnOn('a', 'pc', 4)).toBeNull();
    expect(b.turnOn('a', 'pc', 3)).not.toBeNull();
    expect(b.allows('a', 's1', 3)).toBe(true);
    // 비밀번호·역할을 바꿈 → 접속이 남아 있어도 끝
    expect(b.allows('a', 's1', 4)).toBe(false);
    expect(b.allows('a', 's1', 3)).toBe(false);
    b.leave('a', 's1');
    expect(b.connected('a')).toBeNull();
  });

  it('기기 표시: 토큰이나 주소가 다르면 다름. Caddy 뒤에서는 Caddy가 붙인 주소로', () => {
    const info = (token: string, ip: string, xff?: string) => ({
      token,
      ip,
      headers: new Headers(xff ? { 'x-forwarded-for': xff } : {}),
    });
    const pc = b.deviceOf(info('t1', '10.0.0.2'));
    expect(b.deviceOf(info('t1', '10.0.0.2'))).toBe(pc);
    expect(b.deviceOf(info('t2', '10.0.0.2'))).not.toBe(pc);
    expect(b.deviceOf(info('t1', '10.0.0.3'))).not.toBe(pc);
    expect(pc).not.toContain('t1');
    // 직접 접속: 꾸며 보낸 헤더는 믿지 않음
    expect(b.deviceOf(info('t1', '10.0.0.2', '9.9.9.9'))).toBe(pc);
    const proxied = new GmModeBoard(true);
    expect(proxied.deviceOf(info('t1', 'caddy', '192.168.0.5'))).not.toBe(
      proxied.deviceOf(info('t1', 'caddy', '192.168.0.6')),
    );
  });

  it('게임 안에서는 만들어 내거나 크게 바꾸는 명령이 없음', () => {
    const names = GM_COMMANDS.map((c) => c.name);
    expect(FIELD_COMMANDS.filter((c) => !names.includes(c))).toEqual([]);
    for (const c of ['지급', '회수', '골드', '차단', '복원', '되돌리기', '날짜', '점검', '확인'])
      expect(FIELD_COMMANDS).not.toContain(c);
    expect(
      GM_COMMANDS.filter((c) => c.group === '지급' && FIELD_COMMANDS.includes(c.name)),
    ).toEqual([]);
  });
});

describe('운영 서버의 채팅 명령과 지급 기록', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  type User = Awaited<ReturnType<(typeof t)['makeUser']>>;
  let web: { account: { id: string }; token: string; adminToken: string };
  let gm: User;
  let player: User;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000, adminPlays: false });
    // 운영자 페이지 전용 계정: 캐릭터 없음
    const account = await t.store.createAccount('modeweb', 'not-a-real-hash');
    const claims = { sub: account.id, username: 'modeweb' };
    web = {
      account,
      token: await t.tokens.sign(claims),
      adminToken: await t.tokens.sign(claims, 'admin'),
    };
    gm = await t.makeUser('modegm');
    player = await t.makeUser('modepc');
    await t.store.setRole(web.account.id, 'gm');
    await t.store.setRole(gm.account.id, 'gmplay');
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(token: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const replies: GmReplyMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.gmReply, (m: GmReplyMessage) => replies.push(m));
    const cmd = async (command: string) => {
      const before = replies.length;
      room.send(MESSAGE.dev, { command });
      await vi.waitFor(() => expect(replies.length).toBeGreaterThan(before));
      return replies.at(-1)!.lines.join('\n');
    };
    return { room, cmd };
  }
  const call = (path: string, body?: unknown) =>
    fetch(`${t.url}/api/admin${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${web.adminToken}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  interface ModeRow {
    accountId: string;
    name: string;
    conn: string | null;
    until: number | null;
  }
  const modes = async () =>
    ((await (await call('/gm-mode')).json()) as { players: ModeRow[] }).players;
  /** 화면처럼: 목록에서 본 접속 표시를 함께 보냄 */
  const mode = async (on: boolean, accountId = gm.account.id, conn?: string | null) =>
    call('/gm-mode', {
      accountId,
      on,
      conn: conn ?? (await modes()).find((x) => x.accountId === accountId)?.conn,
    });
  let n = 0;
  const act = async (request: unknown, requestId = `mode-test-${++n}`) =>
    (await (await call('/action', { requestId, reason: '시험', request })).json()) as {
      ok: boolean;
      lines: string[];
      actionId?: number;
    };
  const last = (action: string) => t.store.adminActions.filter((a) => a.action === action).at(-1)!;

  it('보통 플레이어에게는 없는 명령, 게임 안 운영자는 켜 준 동안만', async () => {
    expect((await mode(true)).status).toBe(409); // 접속 전
    const p = await join(player.token);
    const denied = await p.cmd('/지급 modepc 산딸기 1');
    expect(denied).toContain('모르는 명령');
    expect(denied).not.toContain('운영자');
    const help = await p.cmd('/도움');
    expect(help).toContain('/귓 이름 내용');
    expect(help).not.toMatch(/운영자|\/지급/);
    // 운영자 페이지 전용 계정은 게임 토큰이 남아 있어도 게임에 못 들어옴
    await expect(join(web.token)).rejects.toThrow('전용 계정');

    const g = await join(gm.token);
    expect(await g.cmd('/접속자')).toContain('운영 모드가 꺼져 있어요');
    expect(await g.cmd('/도움')).not.toContain('/소환');
    expect((await mode(true, player.account.id)).status).toBe(403);
    expect((await mode(true)).status).toBe(200);
    expect(last('gmModeOn')).toMatchObject({ actorName: 'modeweb', targetName: 'modegm' });

    expect(await g.cmd('/접속자')).toContain('modepc');
    const list = await g.cmd('/도움');
    expect(list).toContain('/소환');
    expect(list).not.toMatch(/\/지급|\/차단|\/날짜/);
    for (const c of ['/지급 modepc 산딸기 1', '/골드 modepc +5', '/차단 modepc 1일', '/날짜 1'])
      expect(await g.cmd(c)).toContain('운영자 페이지에서만');
    expect(await g.cmd('/채팅금지 modepc 3일 시험')).toContain('하루까지만');
    expect(await g.cmd('/채팅금지 modepc 영구 시험')).toContain('하루까지만');
    expect(await g.cmd('/채팅금지 modepc 30분 시험')).toContain('채팅 금지 30분');
    // 웹에서 길게 건 금지를 게임 안에서 줄이지 못함
    expect((await act({ action: 'mute', target: 'modepc', durationMs: 7 * 86_400_000 })).ok).toBe(
      true,
    );
    expect(await g.cmd('/채팅금지 modepc 1분 시험')).toContain('이미 더 길게');
    expect((await act({ action: 'unmute', target: 'modepc' })).ok).toBe(true);
    expect(await g.cmd('/소환 modepc')).toContain('#');

    // 목록에 켜짐이 보이고, 끄면 바로 못 씀
    expect(await modes()).toEqual([
      expect.objectContaining({ name: 'modegm', until: expect.any(Number) as number }),
    ]);
    expect((await mode(false)).status).toBe(200);
    expect(await g.cmd('/접속자')).toContain('운영 모드가 꺼져 있어요');

    // 웹 운영자의 아이디·접속 주소·로그인 기록은 게임 안에 보이지 않음
    await t.adminService.note(
      { accountId: web.account.id, name: 'modeweb', source: 'web' },
      'webLogin',
      null,
      '접속한 곳 10.9.8.7',
    );
    await mode(true);
    const at = Date.now() + 3_600_000;
    expect((await act({ action: 'scheduleNotice', at, text: '알림 시험' })).ok).toBe(true);
    expect((await act({ action: 'snapshot', target: 'modepc', note: '시험' })).ok).toBe(true);
    for (const [c, has] of [
      ['/예약목록', '알림 시험'],
      ['/스냅샷목록 modepc', '운영자 페이지'],
    ] as const) {
      const text = await g.cmd(c);
      expect(text).toContain(has);
      expect(text).not.toContain('modeweb');
    }
    const log = await g.cmd('/기록 20');
    expect(log).toContain('운영자 페이지 → modegm 운영 모드 켜기');
    expect(log).not.toMatch(/modeweb|10\.9\.8\.7/);

    // 화면에서 본 것과 다른 접속에는 켜지지 않음
    await mode(false);
    expect((await mode(true, gm.account.id, 'other-device')).status).toBe(409);
    expect((await modes())[0]!.until).toBeNull();
    // 기록하는 사이 로그인이 끊겨도 켜지지 않고, 켰다는 기록은 실패로 바뀜
    const add = t.store.addAdminAction.bind(t.store);
    const slow = vi.spyOn(t.store, 'addAdminAction').mockImplementationOnce(async (a) => {
      await t.store.bumpTokenVersion(gm.account.id);
      return add(a);
    });
    expect((await mode(true)).status).toBe(409);
    slow.mockRestore();
    expect(last('gmModeOn')).toMatchObject({ result: 'failed' });
    // 마지막 확인을 읽지 못해도 켰다고 남지 않음
    t.store.accounts.get(gm.account.id)!.tokenVersion = 0;
    const real = t.store.findAccount.bind(t.store);
    let reads = 0;
    const broken = vi.spyOn(t.store, 'findAccount').mockImplementation(async (id) => {
      if (id === gm.account.id && ++reads === 2) throw new Error('db 끊김');
      return real(id);
    });
    expect((await mode(true)).status).toBe(409);
    broken.mockRestore();
    expect(last('gmModeOn')).toMatchObject({ result: 'failed' });
    expect(await g.cmd('/접속자')).toContain('운영 모드가 꺼져 있어요');
    t.store.accounts.get(gm.account.id)!.tokenVersion = 0;

    // 켠 채로 다른 로그인(새 토큰)으로 들어오면 꺼짐
    await mode(true);
    const other = await t.tokens.sign({ sub: gm.account.id, username: 'modegm', tv: 0 });
    expect(other).not.toBe(gm.token);
    const g2 = await join(other);
    expect(await g2.cmd('/접속자')).toContain('운영 모드가 꺼져 있어요');
    await vi.waitFor(() => expect(last('gmModeOff').reason).toContain('다른 기기'));

    // 켠 채로 역할을 빼면 바로 보통 플레이어
    await mode(true);
    expect(await g2.cmd('/접속자')).toContain('modepc');
    await t.store.setRole(gm.account.id, 'player');
    expect(await g2.cmd('/접속자')).toContain('모르는 명령');
    await t.store.setRole(gm.account.id, 'gmplay');

    // 역할을 읽지 못해도 (DB 오류) 서버는 그대로고 명령은 거절
    const read = vi.spyOn(t.store, 'findAccount').mockRejectedValueOnce(new Error('db 끊김'));
    expect(await g2.cmd('/접속자')).toContain('처리하지 못했어요');
    read.mockRestore();
    for (const x of [p, g2]) await x.room.leave();
  });

  it('골드: 주기 전에 먼저 적고, 적지 못하면 주지 않음', async () => {
    const p = await join(player.token);
    const goldNow = async () =>
      ((await (await call('/characters/modepc')).json()) as { gold: number }).gold;
    await vi.waitFor(async () => expect(await goldNow()).toBeGreaterThanOrEqual(START_GOLD));
    const base = await goldNow();

    const add = vi.spyOn(t.store, 'addAdminAction').mockRejectedValue(new Error('db 끊김'));
    expect((await act({ action: 'gold', target: 'modepc', delta: 50 })).ok).toBe(false);
    add.mockRestore();
    expect(await goldNow()).toBe(base);

    // 결과를 적지 못해도 흔적은 남고, 다시 누르게 하지 않음
    const finish = vi
      .spyOn(t.store, 'finishAdminAction')
      .mockRejectedValueOnce(new Error('db 끊김'));
    const r = await act({ action: 'gold', target: 'modepc', delta: 50 });
    finish.mockRestore();
    expect(r.ok).toBe(true);
    expect(await goldNow()).toBe(base + 50);
    expect(last('gold')).toMatchObject({ result: 'failed', error: UNFINISHED });

    // 같은 요청이 동시에 와도 한 번만
    const twice = await Promise.all(
      Array.from({ length: 5 }, () =>
        act({ action: 'gold', target: 'modepc', delta: 7 }, 'same-request-1'),
      ),
    );
    expect(twice.filter((x) => x.lines.join().includes('골드 +7G'))).toHaveLength(1);
    expect(await goldNow()).toBe(base + 57);
    expect(last('gold')).toMatchObject({ result: 'ok', error: null, reason: '시험' });

    // 못 준 것도 이유와 함께 남음
    expect((await act({ action: 'gold', target: 'modepc', delta: -999_999 })).ok).toBe(false);
    expect(last('gold').result).toBe('failed');
    expect(last('gold').error).toContain('뿐');

    // 같은 기록을 동시에 되돌려도 한 번만
    const given = await act({ action: 'gold', target: 'modepc', delta: 30 });
    const undone = await Promise.all(
      [1, 2, 3].map(() => act({ action: 'revert', id: given.actionId })),
    );
    expect(undone.filter((x) => x.ok)).toHaveLength(1);
    expect(await goldNow()).toBe(base + 57);

    // 못 되돌린 것이 확실하면 다시 할 수 있음, 결과를 모르면 다시 못 함
    const big = await act({ action: 'gold', target: 'modepc', delta: -(base + 57) });
    expect((await act({ action: 'revert', id: given.actionId })).lines.join()).toContain('이미');
    expect((await act({ action: 'revert', id: big.actionId })).ok).toBe(true);
    expect(await goldNow()).toBe(base + 57);
    const more = await act({ action: 'gold', target: 'modepc', delta: 11 });
    await act({ action: 'gold', target: 'modepc', delta: -(base + 68) });
    expect((await act({ action: 'revert', id: more.actionId })).lines.join()).toContain('뿐');
    await act({ action: 'gold', target: 'modepc', delta: 100 });
    expect((await act({ action: 'revert', id: more.actionId })).ok).toBe(true);
    expect(await goldNow()).toBe(89);
    await p.room.leave();
  });

  it('편지 여러 통으로 나뉜 지급은 모두 가거나 하나도 안 가고, 모르면 확인하라고 알림', async () => {
    await vi.waitFor(async () =>
      expect(((await (await call('/status')).json()) as { online: unknown[] }).online).toEqual([]),
    );
    const count = () => t.store.mail.filter((m) => m.toCharacterId === player.character.id).length;
    const before = count();
    const send = t.store.sendSystemMail.bind(t.store);
    let sent = 0;
    const spy = vi.spyOn(t.store, 'sendSystemMail').mockImplementation(async (m) => {
      if (++sent === 2) throw new Error('db 끊김');
      return send(m);
    });
    const give = { action: 'give', target: 'modepc', itemId: 'wild_berry', quantity: 150 };
    const r = await act(give);
    spy.mockRestore();
    expect(r.ok).toBe(false);
    expect(r.lines.join()).toContain('됐는지 알 수 없어요');
    expect(count()).toBe(before);
    expect(last('give').error).toContain(UNFINISHED);
    expect((await act(give)).ok).toBe(true);
    expect(count()).toBe(before + 2);
    expect((last('give').params as { mailIds: number[] }).mailIds).toHaveLength(2);
    // 받지 않은 편지는 한 번에 거둠
    expect((await act({ action: 'revert', id: last('give').id })).ok).toBe(true);
    expect(count()).toBe(before);
  });

  it('운영자 페이지 로그인을 틀리면 첫 화면에 나옴', async () => {
    for (let i = 0; i < 6; i++)
      await fetch(`${t.url}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'modeweb', password: `x${i}` }),
      });
    const d = (await (await call('/inbox')).json()) as {
      items: { kind: string; level: string; title: string; text: string }[];
    };
    const item = d.items.find((i) => i.kind === 'login')!;
    expect(item.level).toBe('bad');
    expect(item.title).toBe('운영자 페이지 로그인을 5번 틀렸어요 (잠김 1번)');
    expect(item.text).toContain('modeweb 5번');
  });
});

describe('로그인 알림', () => {
  const at = Date.parse('2026-12-26T12:00:00+09:00');
  const e = (where: 'web' | 'game', kind: 'fail' | 'lock', username: string | null = null) => ({
    where,
    kind,
    username,
    ip: '10.0.0.9',
    at,
  });

  it('운영자 페이지는 한 번 틀려도 알림, 셋이면 살펴보기, 잠기면 급함', () => {
    const level = (n: number, lock = false) =>
      loginItems(
        [
          ...Array.from({ length: n }, () => e('web', 'fail', 'boss')),
          ...(lock ? [e('web', 'lock')] : []),
        ],
        at,
      )[0]?.level;
    expect(loginItems([], at)).toEqual([]);
    expect(level(1)).toBe('info');
    expect(level(3)).toBe('warn');
    expect(level(1, true)).toBe('bad');
    const game = loginItems([e('game', 'lock', 'kid')], at);
    expect(game).toHaveLength(1);
    expect(game[0]).toMatchObject({ level: 'info', title: '게임 로그인이 1번 잠겼어요' });
    expect(game[0]!.text).toContain('kid 1번');
  });

  it('게임은 잠긴 것만 적고, 서버를 다시 켜도 남음', async () => {
    const store = new MemoryStore();
    const w = new LoginWatch(store, () => at);
    await w.ready;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    w.note('game', { kind: 'fail', ip: 'x', username: null });
    w.note('game', { kind: 'lock', ip: 'x', username: 'kid' });
    w.note('web', { kind: 'fail', ip: 'y', username: null });
    expect(w.since(1000)).toHaveLength(2);
    await w.flush();
    const again = new LoginWatch(store, () => at + 1000);
    await again.ready;
    expect(again.since(5000)).toHaveLength(2);
    expect(again.since(500)).toHaveLength(0);
    // 저장된 것이 이상하면 버림
    await store.setServerState(LOGIN_WATCH_KEY, [{ at: 'x' }, null]);
    const odd = new LoginWatch(store, () => at);
    await odd.ready;
    expect(odd.since(1e9)).toEqual([]);
    vi.restoreAllMocks();
  });
});
