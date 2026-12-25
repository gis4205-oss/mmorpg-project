import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isRipe, type ApiError, type CharacterInfo, type SessionInfo } from '@mmo/shared';
import { bootTestServer } from './helpers.ts';

type Booted = Awaited<ReturnType<typeof bootTestServer>>;

describe('/api', () => {
  let t: Booted;

  beforeAll(async () => {
    t = await bootTestServer(2598);
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const post = async (path: string, body: unknown, token?: string, ip?: string) => {
    const res = await fetch(`${t.url}/api${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(ip ? { 'CF-Connecting-IP': ip } : {}),
      },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as unknown };
  };
  const get = async (path: string, token?: string) => {
    const res = await fetch(`${t.url}/api${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return { status: res.status, body: (await res.json()) as unknown };
  };

  it('회원가입 → 토큰, 캐릭터는 아직 없음', async () => {
    const r = await post('/signup', { username: 'Alice01', password: 'password1' });
    expect(r.status).toBe(201);
    const s = r.body as SessionInfo;
    expect(s.username).toBe('alice01');
    expect(s.token).toMatch(/^ey/);
    expect(s.character).toBeNull();
  });

  it('DB에 비밀번호 원문이 없고 argon2id 해시만 있음', async () => {
    await post('/signup', { username: 'hashcheck', password: 'my-secret-pw' });
    const account = await t.store.findAccountByUsername('hashcheck');
    expect(account!.passwordHash).toMatch(/^\$argon2id\$/);
    expect(account!.passwordHash).not.toContain('my-secret-pw');
  });

  it('같은 아이디(대소문자 무시)는 409, 규칙에 안 맞으면 400', async () => {
    expect((await post('/signup', { username: 'ALICE01', password: 'password1' })).status).toBe(
      409,
    );
    expect((await post('/signup', { username: 'ab', password: 'password1' })).status).toBe(400);
    expect((await post('/signup', { username: 'bobby', password: 'short' })).status).toBe(400);
    expect((await post('/signup', null)).status).toBe(400);
  });

  it('로그인 성공 / 비밀번호 틀림', async () => {
    await post('/signup', { username: 'carol', password: 'password1' });
    const ok = await post(
      '/login',
      { username: 'Carol', password: 'password1' },
      undefined,
      '10.0.0.1',
    );
    expect(ok.status).toBe(200);
    expect((ok.body as SessionInfo).username).toBe('carol');
    const bad = await post(
      '/login',
      { username: 'carol', password: 'nope-nope' },
      undefined,
      '10.0.0.1',
    );
    expect(bad.status).toBe(401);
    // 없는 아이디도 같은 메시지 (아이디가 있는지 알려 주지 않음)
    const none = await post(
      '/login',
      { username: 'nobody', password: 'password1' },
      undefined,
      '10.0.0.1',
    );
    expect((none.body as ApiError).error).toBe((bad.body as ApiError).error);
  });

  it('비밀번호 바꾸기: 지금 비밀번호가 맞아야, 바꾸면 예전 토큰·비밀번호는 못 씀', async () => {
    const s = (await post('/signup', { username: 'pwchange1', password: 'password1' }))
      .body as SessionInfo;
    // 로그인하지 않으면 안 됨, 새 비밀번호 규칙, 같은 비밀번호는 안 됨
    expect((await post('/password', { current: 'password1', next: 'password2' })).status).toBe(401);
    expect((await post('/password', { current: 'password1', next: 'short' }, s.token)).status).toBe(
      400,
    );
    const same = await post('/password', { current: 'password1', next: 'password1' }, s.token);
    expect((same.body as ApiError).error).toContain('다른 비밀번호');
    // 지금 비밀번호가 틀리면 400 (로그인과 같은 시도 제한에 기록)
    const wrong = await post('/password', { current: 'nope-nope', next: 'password2' }, s.token);
    expect(wrong.status).toBe(400);
    expect((wrong.body as ApiError).error).toContain('맞지 않아요');

    const ok = await post('/password', { current: 'password1', next: 'password2' }, s.token);
    expect(ok.status).toBe(200);
    const fresh = ok.body as SessionInfo;
    expect(fresh.token).not.toBe(s.token);
    // 예전 토큰(다른 기기)은 로그아웃, 새 토큰은 그대로
    expect((await get('/me', s.token)).status).toBe(401);
    expect((await get('/me', fresh.token)).status).toBe(200);
    // 예전 비밀번호로는 로그인 안 되고 새 비밀번호로 됨
    expect(
      (
        await post(
          '/login',
          { username: 'pwchange1', password: 'password1' },
          undefined,
          '10.0.0.9',
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await post(
          '/login',
          { username: 'pwchange1', password: 'password2' },
          undefined,
          '10.0.0.9',
        )
      ).status,
    ).toBe(200);
  });

  it('틀린 비밀번호 5번이면 막히고, 잠시 후 풀림', async () => {
    await post('/signup', { username: 'dave', password: 'password1' });
    // 테스트 서버는 trustCloudflare가 꺼져 있으므로 IP는 실제 접속 주소(127.0.0.1) 기준
    for (let i = 0; i < 5; i++) await post('/login', { username: 'dave', password: 'wrong-pass' });
    const blocked = await post('/login', { username: 'dave', password: 'password1' });
    expect(blocked.status).toBe(429);
    expect((blocked.body as ApiError).retryAfterSec).toBeGreaterThan(0);

    await new Promise((r) => setTimeout(r, 450)); // 테스트용 잠금 400ms
    expect((await post('/login', { username: 'dave', password: 'password1' })).status).toBe(200);
  });

  it('토큰 없이 /me는 401, 있으면 내 정보', async () => {
    expect((await get('/me')).status).toBe(401);
    expect((await get('/me', 'garbage')).status).toBe(401);
    const s = (await post('/signup', { username: 'erin', password: 'password1' }))
      .body as SessionInfo;
    const me = await get('/me', s.token);
    expect(me.status).toBe(200);
    expect((me.body as SessionInfo).accountId).toBe(s.accountId);
  });

  it('캐릭터 만들기: 이름 규칙, 이름 중복, 계정당 1명', async () => {
    const s = (await post('/signup', { username: 'frank', password: 'password1' }))
      .body as SessionInfo;
    expect((await post('/character', { name: '바다', look: 2 })).status).toBe(401);
    expect((await post('/character', { name: '공 백', look: 0 }, s.token)).status).toBe(400);
    expect((await post('/character', { name: '바다', look: 9 }, s.token)).status).toBe(400);

    const made = await post('/character', { name: '바다', look: 2 }, s.token);
    expect(made.status).toBe(201);
    expect(made.body as CharacterInfo).toEqual({
      name: '바다',
      look: 2,
      currentMap: 'town',
      island: 'classic',
    });
    expect((await post('/character', { name: '하늘', look: 0 }, s.token)).status).toBe(409);

    const other = (await post('/signup', { username: 'grace', password: 'password1' }))
      .body as SessionInfo;
    const dup = await post('/character', { name: '바다', look: 0 }, other.token);
    expect(dup.status).toBe(409);
    expect((dup.body as ApiError).error).toContain('이름');

    const me = (await get('/me', s.token)).body as SessionInfo;
    expect(me.character?.name).toBe('바다');
  });

  it('캐릭터 만들기: 고른 섬 시드를 저장, classic·잘못된 시드는 400', async () => {
    const s = (await post('/signup', { username: 'islander', password: 'password1' }))
      .body as SessionInfo;
    for (const island of ['classic', 'AB', 'abc-1234', 42]) {
      const r = await post('/character', { name: '섬사람', look: 1, island }, s.token);
      expect(r.status).toBe(400);
      expect((r.body as ApiError).error).toContain('섬');
    }
    const made = await post('/character', { name: '섬사람', look: 1, island: 'k3m9p2qa' }, s.token);
    expect(made.status).toBe(201);
    expect((made.body as CharacterInfo).island).toBe('k3m9p2qa');
    expect(((await get('/me', s.token)).body as SessionInfo).character?.island).toBe('k3m9p2qa');
    // 새 섬의 첫 밭: 다 자란 작물 몇 칸. 두 번째 캐릭터 요청(409)은 밭을 다시 채우지 않음
    const farm = await t.store.loadFarm(s.accountId);
    expect(farm.length).toBeGreaterThanOrEqual(4);
    expect(farm.every(isRipe)).toBe(true);
    await t.store.saveFarm(s.accountId, farm.slice(0, 2));
    const again = await post(
      '/character',
      { name: '또만들기', look: 1, island: 'k3m9p2qa' },
      s.token,
    );
    expect(again.status).toBe(409);
    expect(await t.store.loadFarm(s.accountId)).toHaveLength(2);
  });

  it('잘못된 JSON은 JSON 오류로 답함', async () => {
    const res = await fetch(`${t.url}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not json',
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as ApiError).error).toBeTruthy();
  });
});
