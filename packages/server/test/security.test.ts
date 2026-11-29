// 보안 검토 후 고친 것: 관리 페이지 전용 토큰, 토큰 무효화, 로그인 제한(IP·계정), 차단된 운영자, 운영자 보호, 속도 제한
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { clientIp } from '../src/auth/clientIp.ts';
import { LoginLimiter } from '../src/auth/limiter.ts';
import { ACTIONS_PER_MINUTE } from '../src/admin/service.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2621;

describe('관리 페이지 보안', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      // 계정별 제한을 작게 (3번 실패 → 잠금)
      accountLimiter: new LoginLimiter({ maxFailures: 3, windowMs: 60_000, lockMs: 60_000 }),
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const post = (path: string, body: unknown, token?: string) =>
    fetch(`${t.url}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  const get = (path: string, token: string) =>
    fetch(`${t.url}${path}`, { headers: { Authorization: `Bearer ${token}` } });

  async function signup(username: string, password = 'correct-horse-battery') {
    const r = await post('/api/signup', { username, password });
    expect(r.status).toBe(201);
    const s = (await r.json()) as { token: string; accountId: string };
    await post('/api/character', { name: username, look: 0 }, s.token);
    return s;
  }

  it('관리 API는 관리 페이지 전용 토큰만 받음 (게임 토큰은 401)', async () => {
    const s = await signup('secgm1');
    await t.store.setRole(s.accountId, 'gm');
    expect((await get('/api/admin/status', s.token)).status).toBe(401);
    const login = await post('/api/admin/login', {
      username: 'secgm1',
      password: 'correct-horse-battery',
    });
    expect(login.status).toBe(200);
    const { token } = (await login.json()) as { token: string };
    expect((await get('/api/admin/status', token)).status).toBe(200);
    // 관리 페이지 토큰으로 게임 API는 못 씀
    expect((await get('/api/me', token)).status).toBe(401);
  });

  it('운영자가 아니면 관리 페이지 로그인 403', async () => {
    await signup('secplayer');
    const r = await post('/api/admin/login', {
      username: 'secplayer',
      password: 'correct-horse-battery',
    });
    expect(r.status).toBe(403);
  });

  it('토큰 무효화(강제 로그아웃)와 차단된 운영자', async () => {
    const s = await signup('secgm2');
    await t.store.setRole(s.accountId, 'gm');
    const { token } = (await (
      await post('/api/admin/login', { username: 'secgm2', password: 'correct-horse-battery' })
    ).json()) as { token: string };
    await t.store.bumpTokenVersion(s.accountId);
    expect((await get('/api/admin/status', token)).status).toBe(401);
    expect((await get('/api/me', s.token)).status).toBe(401);
    // 다시 로그인하면 됨, 그런데 차단되면 운영자 권한도 없음
    const again = (await (
      await post('/api/admin/login', { username: 'secgm2', password: 'correct-horse-battery' })
    ).json()) as { token: string };
    expect((await get('/api/admin/status', again.token)).status).toBe(200);
    await t.store.setBan(s.accountId, new Date(Date.now() + 60_000), '테스트');
    expect((await get('/api/admin/status', again.token)).status).toBe(403);
    const blocked = await post('/api/admin/login', {
      username: 'secgm2',
      password: 'correct-horse-battery',
    });
    expect(blocked.status).toBe(403);
    await t.store.setBan(s.accountId, null, null);
  });

  it('운영자는 차단·채팅금지 대상이 아니고, 운영자 한 명은 1분에 정해진 수까지만', async () => {
    const a = await signup('secgm3');
    const b = await signup('secgm4');
    await t.store.setRole(a.accountId, 'gm');
    await t.store.setRole(b.accountId, 'gm');
    const { token } = (await (
      await post('/api/admin/login', { username: 'secgm3', password: 'correct-horse-battery' })
    ).json()) as { token: string };
    const act = (request: unknown, i: number) =>
      post(
        '/api/admin/action',
        { requestId: `sec-${i}-${Date.now()}`, reason: '테스트', request },
        token,
      ).then((r) => r.json() as Promise<{ ok: boolean; lines: string[] }>);
    const ban = await act({ action: 'ban', target: 'secgm4', durationMs: 60_000 }, 0);
    expect(ban.ok).toBe(false);
    expect(ban.lines.join()).toContain('운영자는 차단할 수 없어요');
    const results = [];
    for (let i = 1; i <= ACTIONS_PER_MINUTE + 1; i++)
      results.push(await act({ action: 'announce', text: `공지 ${i}` }, i));
    expect(results.slice(0, ACTIONS_PER_MINUTE - 1).every((r) => r.ok)).toBe(true);
    expect(results.at(-1)!.ok).toBe(false);
    expect(results.at(-1)!.lines.join()).toContain('1분에');
  });

  it('로그인 제한: 내 계정으로 성공해도 IP 실패 기록은 남고, 한 계정을 노리면 계정이 잠김', async () => {
    await signup('secvictim');
    await signup('secattacker');
    const login = (username: string, password: string) =>
      post('/api/login', { username, password });
    // 계정 잠금: 3번 틀리면 맞는 비밀번호도 잠시 거부
    for (let i = 0; i < 3; i++)
      expect((await login('secvictim', 'wrong-password')).status).toBe(401);
    expect((await login('secvictim', 'correct-horse-battery')).status).toBe(429);
    // IP 잠금(5번): 위에서 3번 + 1번 틀림 → 내 계정으로 성공해도 지워지지 않음 → 1번 더 틀리면 잠김
    expect((await login('secnobody', 'wrong-password')).status).toBe(401);
    expect((await login('secattacker', 'correct-horse-battery')).status).toBe(200);
    expect((await login('secnobody', 'wrong-password')).status).toBe(401);
    expect((await login('secattacker', 'correct-horse-battery')).status).toBe(429);
  });
});

describe('접속 IP', () => {
  const req = (headers: Record<string, string>, remote = '172.18.0.5') =>
    ({ headers, socket: { remoteAddress: remote } }) as unknown as Request;

  it('Caddy 뒤: Cloudflare 헤더(터널에서만 남음) → X-Forwarded-For 마지막 → 소켓', () => {
    expect(clientIp(req({ 'cf-connecting-ip': '203.0.113.9' }), true)).toBe('203.0.113.9');
    expect(clientIp(req({ 'x-forwarded-for': '10.0.0.1, 192.168.0.23' }), true)).toBe(
      '192.168.0.23',
    );
    expect(clientIp(req({}), true)).toBe('172.18.0.5');
    // Caddy 뒤가 아니면 헤더를 믿지 않음
    expect(
      clientIp(req({ 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '1.1.1.1' }), false),
    ).toBe('172.18.0.5');
  });
});
