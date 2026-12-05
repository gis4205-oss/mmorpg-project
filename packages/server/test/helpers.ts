import { ColyseusTestServer } from '@colyseus/testing';
import { mapInfo, tileCenter, type Vec } from '@mmo/shared';
import { createGameServer, type AppOptions } from '../src/app.ts';
import { LoginLimiter } from '../src/auth/limiter.ts';
import { MemoryStore } from '../src/store.ts';

export const TEST_SECRET = 'test-secret-that-is-long-enough-for-hs256!';

export async function bootTestServer(port: number, overrides: Partial<AppOptions> = {}) {
  const store = new MemoryStore();
  const {
    server,
    tokens,
    sessions,
    board,
    events,
    festival,
    harvest,
    starlight,
    blossom,
    seaside,
    schedule,
    golden,
    adminService,
  } = createGameServer({
    worldEpochMs: Date.now(),
    dbStatus: () => 'unavailable',
    store,
    jwtSecret: TEST_SECRET,
    limiter: new LoginLimiter({ maxFailures: 5, windowMs: 60_000, lockMs: 400 }),
    // 테스트는 한 IP에서 여러 번 가입함
    signupLimiter: new LoginLimiter({ maxFailures: 10_000, windowMs: 60_000, lockMs: 400 }),
    ...overrides,
  });
  // boot()는 이미 만든 서버를 넘기면 port를 무시하고 2568만 쓰므로, 테스트 파일마다 다른 포트로 직접 listen
  await server.listen(port);
  const colyseus = new ColyseusTestServer(server);

  /** 계정 + 캐릭터를 바로 만들고 토큰 발급 */
  async function makeUser(
    username: string,
    at: Vec & { map?: string } = tileCenter(mapInfo('town').spawn),
  ) {
    const account = await store.createAccount(username, 'not-a-real-hash');
    const character = await store.createCharacter({
      accountId: account.id,
      name: username,
      look: 1,
      currentMap: at.map ?? 'town',
      x: at.x,
      y: at.y,
      facing: 'left',
      energy: 150,
      energyDay: -1,
      water: 40,
    });
    const token = await tokens.sign({ sub: account.id, username });
    /** 웹 관리 페이지 전용 토큰 (관리 API는 이것만 받음) */
    const adminToken = await tokens.sign({ sub: account.id, username }, 'admin');
    return { account, character, token, adminToken };
  }

  return {
    colyseus,
    server,
    store,
    tokens,
    sessions,
    board,
    events,
    festival,
    harvest,
    starlight,
    blossom,
    seaside,
    schedule,
    golden,
    adminService,
    makeUser,
    url: `http://localhost:${port}`,
  };
}
