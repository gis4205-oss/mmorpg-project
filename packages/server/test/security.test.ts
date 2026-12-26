// 보안 검토 후 고친 것: 관리 페이지 전용 토큰, 토큰 무효화, 로그인 제한(IP·계정), 차단된 운영자, 운영자 보호, 속도 제한
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Request } from 'express';
import { clientIp } from '../src/auth/clientIp.ts';
import { BUSY_MS, LoginLimiter } from '../src/auth/limiter.ts';
import { TokenService } from '../src/auth/token.ts';
import { LoginGuard, type LoginTrouble } from '../src/auth/loginGuard.ts';
import { hashPassword } from '../src/auth/password.ts';
import type { Store } from '../src/store.ts';
import { ACTIONS_PER_MINUTE } from '../src/admin/service.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2621;

describe('관리 페이지 보안', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const ipLimiter = new LoginLimiter({ maxFailures: 5, windowMs: 60_000, lockMs: 60_000 });

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      adminPlays: false,
      limiter: ipLimiter,
      adminLimiter: new LoginLimiter({ maxFailures: 100, windowMs: 60_000, lockMs: 60_000 }),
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

  async function signup(username: string, password = 'correct-horse-battery', character = true) {
    const r = await post('/api/signup', { username, password });
    expect(r.status).toBe(201);
    const s = (await r.json()) as { token: string; accountId: string };
    if (character) await post('/api/character', { name: username, look: 0 }, s.token);
    return s;
  }
  /** 운영자 페이지 전용 계정 (캐릭터 없음) */
  async function admin(username: string) {
    const s = await signup(username, undefined, false);
    await t.store.setRole(s.accountId, 'gm');
    return s;
  }

  it('관리 API는 관리 페이지 전용 토큰만 받음 (게임 토큰은 401)', async () => {
    const s = await admin('secgm1');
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

  it('운영자가 아니면 비밀번호가 맞아도 틀린 것과 똑같이 답함', async () => {
    const s = await signup('secplayer');
    const login = async (password: string) => {
      const r = await post('/api/admin/login', { username: 'secplayer', password });
      return [r.status, await r.json()];
    };
    const right = await login('correct-horse-battery');
    expect(right[0]).toBe(401);
    expect(await login('wrong-password')).toEqual(right);
    // 게임 안 운영자도 마찬가지
    await t.store.setRole(s.accountId, 'gmplay');
    expect(await login('correct-horse-battery')).toEqual(right);
  });

  it('게임 캐릭터가 있는 운영자 계정은 못 들어오고, 전용 계정은 게임에 로그인하지 못함', async () => {
    const both = await signup('secboth');
    await t.store.setRole(both.accountId, 'gm');
    const web = await post('/api/admin/login', {
      username: 'secboth',
      password: 'correct-horse-battery',
    });
    expect(web.status).toBe(403);
    expect(((await web.json()) as { error: string }).error).toContain('게임 캐릭터가 있는 계정');

    // 역할을 나누기 전에 받아 둔 관리 토큰도 못 씀
    const old = await t.tokens.sign({ sub: both.accountId, username: 'secboth' }, 'admin');
    expect((await get('/api/admin/status', old)).status).toBe(403);

    const only = await admin('seconly');
    const game = await post('/api/login', {
      username: 'seconly',
      password: 'correct-horse-battery',
    });
    expect(game.status).toBe(401);
    // 가입할 때 받은 게임 토큰이 남아 있어도 캐릭터를 만들지 못함
    expect((await post('/api/character', { name: '몰래', look: 0 }, only.token)).status).toBe(403);
  });

  it('로그아웃하면 복사해 둔 토큰도 못 쓰고, 비밀번호는 20자 이상으로만 바꿈', async () => {
    await admin('secout');
    const login = async (password: string) => {
      const r = await post('/api/admin/login', { username: 'secout', password });
      return {
        status: r.status,
        ...((await r.json()) as { token: string; weakPassword: boolean }),
      };
    };
    const a = await login('correct-horse-battery');
    expect(a.weakPassword).toBe(false);
    expect((await post('/api/admin/logout', {}, a.token)).status).toBe(200);
    expect((await get('/api/admin/status', a.token)).status).toBe(401);

    const b = await login('correct-horse-battery');
    const change = (current: string, next: string) =>
      post('/api/admin/password', { current, next }, b.token);
    expect((await change('correct-horse-battery', 'only-nineteen-chars')).status).toBe(400);
    expect((await change('wrong-password', 'a-much-longer-new-password')).status).toBe(400);
    // 확인하는 사이 로그인이 끊기면 (다른 곳에서 로그아웃·차단) 바꾸지 않음
    const find = t.store.findAccountByUsername.bind(t.store);
    const cut = vi.spyOn(t.store, 'findAccountByUsername').mockImplementationOnce(async (name) => {
      const a = (await find(name))!;
      await t.store.bumpTokenVersion(a.id);
      return find(name);
    });
    expect((await change('correct-horse-battery', 'a-much-longer-new-password')).status).toBe(409);
    cut.mockRestore();
    b.token = (await login('correct-horse-battery')).token;
    const done = await change('correct-horse-battery', 'a-much-longer-new-password');
    expect(done.status).toBe(200);
    const { token } = (await done.json()) as { token: string };
    expect((await get('/api/admin/status', b.token)).status).toBe(401);
    expect((await get('/api/admin/status', token)).status).toBe(200);
    expect((await login('correct-horse-battery')).status).toBe(401);
    expect(t.store.adminActions.map((x) => x.action)).toEqual(
      expect.arrayContaining(['webLogin', 'webPassword']),
    );
  });

  it('토큰 무효화(강제 로그아웃)와 차단된 운영자', async () => {
    const s = await admin('secgm2');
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
    await admin('secgm3');
    const b = await signup('secgm4');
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
    // 앞 시험에서 틀린 것은 빼고 셈
    for (const ip of ['::1', '127.0.0.1', '::ffff:127.0.0.1']) ipLimiter.recordSuccess(`ip:${ip}`);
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

describe('한꺼번에 보내는 대입', () => {
  const req = (ip: string) =>
    ({ headers: {}, socket: { remoteAddress: ip } }) as unknown as Request;

  async function make(ipMax = 5, userMax = 10) {
    const passwordHash = await hashPassword('right-answer');
    let looked = 0;
    const store = {
      findAccountByUsername: async (username: string) => {
        looked++;
        return username === 'victim' || username === 'other'
          ? { id: username, username, passwordHash }
          : null;
      },
    } as unknown as Store;
    const trouble: LoginTrouble[] = [];
    const limit = (maxFailures: number) =>
      new LoginLimiter({ maxFailures, windowMs: 60_000, lockMs: 60_000 });
    const guard = new LoginGuard({
      store,
      ip: limit(ipMax),
      account: limit(userMax),
      signup: limit(5),
      behindProxy: false,
      onTrouble: (x) => trouble.push(x),
    });
    return { guard, trouble, looked: () => looked };
  }

  it('한 곳에서 400번을 동시에 보내도 5번만 맞춰 봄 (맨 끝에 맞는 것이 있어도)', async () => {
    const { guard, trouble, looked } = await make();
    const all = await Promise.all(
      Array.from({ length: 400 }, (_, i) =>
        guard.login(req('10.0.0.9'), 'victim', i === 399 ? 'right-answer' : `wrong-${i}`),
      ),
    );
    expect(looked()).toBe(5);
    expect(all.filter((r) => r.ok)).toHaveLength(0);
    expect(all.filter((r) => !r.ok && r.status === 401)).toHaveLength(5);
    expect(trouble.map((x) => x.kind)).toEqual(['fail', 'fail', 'fail', 'fail', 'lock']);
    expect(trouble[0]).toMatchObject({ ip: '10.0.0.9', username: 'victim' });
  });

  it('주소를 바꿔 가며 동시에 보내도 한 계정은 10번까지', async () => {
    const { guard, looked } = await make();
    await Promise.all(
      Array.from({ length: 200 }, (_, i) => guard.login(req(`10.0.1.${i}`), 'victim', 'wrong')),
    );
    expect(looked()).toBe(10);
    // 다른 계정은 그대로 로그인됨
    expect((await guard.login(req('10.0.2.1'), 'other', 'right-answer')).ok).toBe(true);
  });

  it('같은 집에서 여럿이 동시에 맞게 로그인하면 기다렸다가 모두 됨', async () => {
    const { guard } = await make();
    const all = await Promise.all(
      Array.from({ length: 30 }, () => guard.login(req('10.0.0.9'), 'victim', 'right-answer')),
    );
    expect(all.every((r) => r.ok)).toBe(true);
  });

  it('확인이 끝나지 않으면 기다리다 그만두고, 기다리던 자리도 비움', async () => {
    const limiter = new LoginLimiter({ maxFailures: 1, windowMs: 60_000, lockMs: 60_000 });
    expect(await limiter.acquire('a')).toBe(0);
    expect(await limiter.acquire('a', 30)).toBe(BUSY_MS);
    const next = limiter.acquire('a', 5_000);
    limiter.release('a', false);
    expect(await next).toBe(0);
  });

  it('같은 초에 두 번 로그인해도 토큰은 서로 다름 (운영 모드가 기기를 구분하게)', async () => {
    const tokens = new TokenService('test-secret-that-is-long-enough-for-hs256!');
    const c = { sub: 'a', username: 'a' };
    expect(await tokens.sign(c)).not.toBe(await tokens.sign(c));
  });

  it('DB 오류로 확인하지 못하면 자리를 돌려주고 실패로 세지 않음', async () => {
    const limiter = new LoginLimiter({ maxFailures: 2, windowMs: 60_000, lockMs: 60_000 });
    const guard = new LoginGuard({
      store: { findAccountByUsername: () => Promise.reject(new Error('db')) } as unknown as Store,
      ip: limiter,
      account: limiter,
      signup: limiter,
      behindProxy: false,
    });
    for (let i = 0; i < 6; i++)
      await expect(guard.login(req('10.0.0.9'), 'victim', 'x')).rejects.toThrow('db');
    expect(await limiter.acquire('ip:10.0.0.9')).toBe(0);
  });

  it('없는 아이디는 이름을 남기지 않음 (비밀번호를 아이디 칸에 친 것일 수 있음)', async () => {
    const { guard, trouble } = await make();
    await guard.login(req('10.0.0.9'), 'mysecret', 'x');
    expect(trouble).toEqual([{ kind: 'fail', ip: '10.0.0.9', username: null }]);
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
