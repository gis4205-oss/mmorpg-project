import { ColyseusTestServer } from '@colyseus/testing';
import {
  mapInfo,
  shopKeeperById,
  tileCenter,
  type MapId,
  type ShopKeeperId,
  type Vec,
} from '@mmo/shared';
import { createGameServer, type AppOptions } from '../src/app.ts';
import { LoginLimiter } from '../src/auth/limiter.ts';
import { MemoryStore } from '../src/store.ts';

/** 마을 상점 가게 주인 앞 손님 자리 (주인 두 줄 아래 — shared shops.ts) */
export function atKeeper(id: ShopKeeperId) {
  const p = mapInfo('shops').points[shopKeeperById(id)!.point]!;
  return { map: 'shops' as string, ...tileCenter({ tileX: p.tileX, tileY: p.tileY + 2 }) };
}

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
    derby,
    schedule,
    golden,
    adminService,
    gmMode,
    loginWatch,
    adminHub,
    market,
    visits,
  } = createGameServer({
    worldEpochMs: Date.now(),
    dbStatus: () => 'unavailable',
    store,
    jwtSecret: TEST_SECRET,
    limiter: new LoginLimiter({ maxFailures: 5, windowMs: 60_000, lockMs: 400 }),
    // 테스트는 한 IP에서 여러 번 가입함
    signupLimiter: new LoginLimiter({ maxFailures: 10_000, windowMs: 60_000, lockMs: 400 }),
    // 실제 날짜의 귀한 것이 다른 테스트의 팔기 값을 바꾸지 않게 (시세 테스트는 market.load()를 직접)
    loadMarket: false,
    // 시험의 운영자는 캐릭터도 있음 (운영 규칙은 security·gmMode 시험에서 false로)
    adminPlays: true,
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
    derby,
    schedule,
    golden,
    adminService,
    gmMode,
    loginWatch,
    market,
    visits,
    makeUser,
    /**
     * 남의 섬·집에 들어갈 때 설 자리를 정해 둠 (서버는 손님의 저장 위치를 믿지 않고 비행장에 세우니,
     * 운영자 이동처럼 다음 입장 한 번만). 친구 확인도 건너뛰니 들어갈 수 있는 사람에게만
     */
    visitAt(u: { account: { id: string } }, map: 'farm' | 'house', owner: string, pos: Vec) {
      adminHub.pendingMoves.set(u.account.id, { map, owner, x: pos.x, y: pos.y, at: Date.now() });
    },
    /** 다음 입장 한 번만 이 맵·자리에 세움 (운영자 이동처럼 — 함께 쓰는 맵 사이를 포털 없이 오갈 때) */
    moveTo(u: { account: { id: string } }, map: MapId, pos: Vec) {
      adminHub.pendingMoves.set(u.account.id, { map, x: pos.x, y: pos.y, at: Date.now() });
    },
    url: `http://localhost:${port}`,
  };
}
