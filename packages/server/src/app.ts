import { defineRoom, defineServer } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { apiRouter } from './api.ts';
import { LoginLimiter } from './auth/limiter.ts';
import {
  LoginGuard,
  adminAccountLimiter,
  adminIpLimiter,
  defaultAccountLimiter,
  defaultSignupLimiter,
} from './auth/loginGuard.ts';
import { TokenService } from './auth/token.ts';
import { createMapRoom } from './rooms/MapRoom.ts';
import { SessionRegistry } from './sessions.ts';
import { SocialHub } from './social.ts';
import { EventBoard } from './events.ts';
import { ScheduleBoard } from './schedule.ts';
import { FestivalBoard } from './festival.ts';
import { BlossomBoard, HarvestBoard, SeasideBoard, StarlightBoard } from './harvest.ts';
import { TownBoard } from './townBoard.ts';
import { FarmEvents } from './farms.ts';
import { MarketBoard } from './marketBoard.ts';
import { MealBoard } from './mealBoard.ts';
import { FishRestBoard } from './fishRestBoard.ts';
import { BugBoard } from './bugBoard.ts';
import { EnsembleDay } from './rooms/features/instruments.ts';
import { LeftoverSaves } from './leftoverSaves.ts';
import { OwnedRooms } from './ownedRooms.ts';
import { MuseumBoard } from './museumBoard.ts';
import { CookoffBoard } from './cookoff.ts';
import { DerbyBoard } from './derby.ts';
import { LanternTree, TOWN3_MARK_PREFIX } from './lanternTree.ts';
import type { Store } from './store.ts';
import { AdminHub } from './admin/hub.ts';
import { VisitLog } from './admin/visitLog.ts';
import { AdminService } from './admin/service.ts';
import { GmModeBoard } from './admin/gmMode.ts';
import { LoginWatch } from './admin/loginWatch.ts';
import { adminPage, adminRouter } from './admin/http.ts';
import { config } from './config.ts';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { IslandVisits, OpenIslands } from './visits.ts';
import { GoldenBoard } from './golden.ts';
import { IslandState } from './islandState.ts';
import { WorldClock } from './worldClock.ts';
import {
  emptyHouseStyle,
  FeedbackLimiter,
  MailLimiter,
  GuestNoteLimiter,
  TOWN_PROJECTS,
  scaleProjects,
  type WelcomeMessage,
} from '@mmo/shared';

export interface AppOptions {
  worldEpochMs: number;
  dbStatus: () => WelcomeMessage['db'];
  store: Store;
  jwtSecret: string;
  trustCloudflare?: boolean;
  /** 오늘의 귀한 것 씨앗을 바로 읽음 (기본 켬 — 테스트는 끄고, 시세 테스트만 직접 load) */
  loadMarket?: boolean;
  /** 테스트에서 바꿀 수 있게 (IP별 로그인 실패 제한) */
  limiter?: LoginLimiter;
  /** 계정별 로그인 실패 제한, 가입 제한 (테스트에서 바꿀 수 있게) */
  accountLimiter?: LoginLimiter;
  signupLimiter?: LoginLimiter;
  /** 운영자 페이지 로그인 제한 (테스트에서 바꿀 수 있게) */
  adminLimiter?: LoginLimiter;
  saveIntervalMs?: number;
  /** 운영자 페이지 계정이 게임도 할 수 있음 (기본: 개발 명령과 같이) */
  adminPlays?: boolean;
  /** /time 등 개발 명령 허용 (운영 false) */
  devCommands?: boolean;
  /** 테스트에서 시계를 직접 넘길 때 */
  clock?: WorldClock;
  /** 마을 의뢰 목표량 배율 (개발·테스트에서 줄여서 시험. 기본 1) */
  projectScale?: number;
  /** 채집 확률 등에 쓰는 난수 (테스트에서 고정) */
  rand?: () => number;
  /** 서버 버전 (APP_VERSION). 플레이테스트 의견에 같이 기록 */
  version?: string;
}

/** 로그인 실패 5번 → 1분 잠금 (docs/SPEC.md 8장) */
export const defaultLimiter = () =>
  new LoginLimiter({ maxFailures: 5, windowMs: 15 * 60_000, lockMs: 60_000 });

/** 서버 구성. index.ts(실행)와 테스트가 같이 사용 */
export function createGameServer(options: AppOptions) {
  const tokens = new TokenService(options.jwtSecret);
  const sessions = new SessionRegistry();
  const clock = options.clock ?? new WorldClock(options.worldEpochMs);
  const social = new SocialHub(options.store);
  const scale = options.projectScale ?? 1;
  const board = new TownBoard(
    options.store,
    social,
    scale === 1 ? TOWN_PROJECTS : scaleProjects(TOWN_PROJECTS, scale),
    { today: () => clock.today(), scale },
  );
  const devCommands = options.devCommands ?? false;
  const adminPlays = options.adminPlays ?? devCommands;
  const behindProxy = options.trustCloudflare ?? false;
  const loginWatch = new LoginWatch(options.store);
  const signup = options.signupLimiter ?? defaultSignupLimiter();
  const guard = new LoginGuard({
    store: options.store,
    ip: options.limiter ?? defaultLimiter(),
    account: options.accountLimiter ?? defaultAccountLimiter(),
    signup,
    behindProxy,
    // 운영자 페이지 전용 계정은 게임 로그인으로 받지 않음 (제한이 느슨한 쪽에서 비밀번호를 맞춰 보지 못하게)
    accepts: (a) => a.role !== 'gm' || adminPlays,
    onTrouble: (t) => loginWatch.note('game', t),
  });
  /** 운영자 페이지 로그인: 제한을 따로 가지고, 운영자 역할만 받음 */
  const adminGuard = new LoginGuard({
    store: options.store,
    ip: options.adminLimiter ?? adminIpLimiter(),
    account: adminAccountLimiter(),
    signup,
    behindProxy,
    accepts: (a) => a.role === 'gm',
    onTrouble: (t) => loginWatch.note('web', t),
  });
  /** 게임 안 운영 모드 (admin/gmMode.ts) */
  const gmMode = new GmModeBoard(behindProxy);
  const events = new EventBoard(options.store, social);
  const festival = new FestivalBoard(options.store, social);
  const harvest = new HarvestBoard(options.store, social, () => clock.today());
  const starlight = new StarlightBoard(options.store, social, () => clock.today());
  const blossom = new BlossomBoard(options.store, social, () => clock.today());
  const seaside = new SeasideBoard(options.store, social, () => clock.today());
  /** 마을 낚시 대회 (여름·가을 16일) */
  const derby = new DerbyBoard(options.store, social, clock);
  /** 마을 요리 대회 (봄·겨울 17일) */
  const cookoff = new CookoffBoard(options.store, social, clock);
  /** 누가 언제 어디에 들어오고 나갔는지 (운영자 "한 사람의 하루") */
  const visitLog = new VisitLog(options.store);
  void visitLog.load().catch((err) => console.error('[visits] 접속 기록을 읽지 못함', err));
  visitLog.start();
  const adminHub = new AdminHub(visitLog);
  /** 접속자 지도의 "가만히 있은 시간" (admin/hub.ts watch) */
  const watchTimer = setInterval(() => adminHub.watch(), 5_000);
  watchTimer.unref();
  const schedule = new ScheduleBoard(options.store, social, adminHub);
  const golden = new GoldenBoard();
  const visits = new IslandVisits();
  const openIslands = new OpenIslands();
  /** 섬 상태를 서버 상태에 저장·불러오기 (서버가 켜질 때 restore) */
  const islandState = new IslandState(options.store, golden, visits, openIslands);
  const farms = new FarmEvents();
  /** 오늘의 귀한 것 (씨앗은 서버가 켜질 때 읽음) */
  const market = new MarketBoard(options.store, clock);
  if (options.loadMarket !== false)
    void market.load().catch((err) => console.error('[market] 씨앗을 읽지 못함', err));
  /** 먹은 요리의 덤 (맵을 옮겨도 이어지게 룸 밖에) */
  const meals = new MealBoard();
  /** 낚시 쉬엄쉬엄 (물가마다 이어 낚은 수) */
  const fishRest = new FishRestBoard();
  const bugs = new BugBoard();
  /** 새 관찰: 이 시간대에 누구에게서 어느 새가 날아갔는지 */
  const birds = new BugBoard();
  const ensemble = new EnsembleDay();
  /** 떠날 때 저장하지 못해 맡아 둔 것 */
  const leftovers = new LeftoverSaves(options.store);
  /** 마을 전시실: 처음 맡긴 사람들 (서버가 켜질 때 모두의 도감 기록에서 모음) */
  const museum = new MuseumBoard(options.store);
  /** 광장 첫 등불 나무 (마친 사람 수는 서버가 켜질 때 읽음) */
  const lanterns = new LanternTree(options.store);
  void lanterns.load().catch((err) => console.error('[lanterns] 수를 읽지 못함', err));
  /** 광장 나무 계절 등불 (마을 이야기 3부를 마친 사람 수) */
  const seasonLanterns = new LanternTree(options.store, TOWN3_MARK_PREFIX);
  void seasonLanterns
    .load()
    .catch((err) => console.error('[lanterns] 계절 등불 수를 읽지 못함', err));
  const adminService = new AdminService({
    farms,
    golden,
    store: options.store,
    hub: adminHub,
    social,
    board,
    clock,
    events,
    festival,
    schedule,
    leftovers,
    sessions,
  });
  leftovers.onGiveUp = async (accountId, characterId) => {
    const eco = await options.store.loadEconomy(characterId);
    const tiles = await options.store.loadFarm(accountId);
    farms.setStyle(accountId, eco.house ?? emptyHouseStyle());
    farms.setRestored(accountId, eco, tiles);
  };
  const ctx = {
    clock,
    devCommands,
    adminPlays,
    gmMode,
    dbStatus: options.dbStatus,
    store: options.store,
    tokens,
    sessions,
    social,
    board,
    events,
    festival,
    harvest,
    starlight,
    blossom,
    seaside,
    derby,
    cookoff,
    schedule,
    farms,
    market,
    meals,
    fishRest,
    bugs,
    birds,
    ensemble,
    leftovers,
    ownedRooms: new OwnedRooms(),
    museum,
    lanterns,
    seasonLanterns,
    rand: options.rand ?? Math.random,
    saveIntervalMs: options.saveIntervalMs,
    admin: adminHub,
    adminService,
    feedback: new FeedbackLimiter(),
    mail: new MailLimiter(),
    guestNote: new GuestNoteLimiter(),
    visits,
    openIslands,
    golden,
    mailClaims: new Set<number>(),
    version: options.version ?? 'dev',
  };
  const server = defineServer({
    // 기본 transport는 require로 불러와서 ESM에서 실패하므로 직접 지정
    transport: new WebSocketTransport(),
    rooms: {
      // 룸 이름 = 맵 id. town은 모두 함께, farm은 주인(owner)마다 따로
      town: defineRoom(createMapRoom('town', ctx)),
      farm: defineRoom(createMapRoom('farm', ctx)).filterBy(['owner']),
      // 집 안 (주인마다 따로): 가구를 놓고 꾸밈
      house: defineRoom(createMapRoom('house', ctx)).filterBy(['owner']),
      golden: defineRoom(createMapRoom('golden', ctx)).filterBy(['owner']),
      // M8: 공용 채집 지역 (채집 지점은 플레이어마다 따로 다시 생김)
      forest: defineRoom(createMapRoom('forest', ctx)),
      deep_forest: defineRoom(createMapRoom('deep_forest', ctx)),
      beach: defineRoom(createMapRoom('beach', ctx)),
      hill: defineRoom(createMapRoom('hill', ctx)),
      // 바람숲 서쪽 습지, 등대언덕 동쪽 동굴 (갈대·연꽃 / 철·수정·동굴버섯, 맵마다 다른 물고기)
      marsh: defineRoom(createMapRoom('marsh', ctx)),
      cave: defineRoom(createMapRoom('cave', ctx)),
      // 동굴 아래층 (밧줄을 건 사람만, shared caveFloors.ts)
      cave2: defineRoom(createMapRoom('cave2', ctx)),
      cave3: defineRoom(createMapRoom('cave3', ctx)),
      // 마을 상점: 잡화점 건물 안, 물건 분류마다 가게 주인 (shared shops.ts)
      shops: defineRoom(createMapRoom('shops', ctx)),
    },
    express: (app) => {
      app.disable('x-powered-by');
      app.get('/health', (_req, res) => {
        res.json({ ok: true, db: options.dbStatus(), store: options.store.kind });
      });
      // 웹 관리 페이지 (/api보다 먼저: /api/admin/*는 여기서 끝남)
      const cfAccess = { teamDomain: config.cfAccessTeamDomain, aud: config.cfAccessAud };
      app.use(
        '/api/admin',
        adminRouter({
          ...ctx,
          adminHub,
          visitLog,
          cfAccess,
          adminGuard,
          loginWatch,
          version: ctx.version,
        }),
      );
      app.use('/admin', adminPage(cfAccess));
      // 개발: 운영자 페이지의 아이템 아이콘용 그림 (운영에서는 Caddy가 /assets를 줌)
      if (!config.isProduction)
        app.use(
          '/assets',
          express.static(fileURLToPath(new URL('../../client/public/assets', import.meta.url))),
        );
      app.use(
        '/api',
        apiRouter({ store: options.store, tokens, guard, today: () => clock.today(), adminPlays }),
      );
    },
  });
  // 룸이 모두 닫힌 뒤: 맡아 둔 것을 마지막으로 한 번 더
  server.onShutdown(async () => {
    clearInterval(watchTimer);
    await leftovers.flushAll();
    await visitLog.stop();
    await loginWatch.flush();
  });
  return {
    server,
    tokens,
    sessions,
    clock,
    social,
    board,
    events,
    festival,
    harvest,
    starlight,
    blossom,
    seaside,
    derby,
    cookoff,
    schedule,
    adminHub,
    visitLog,
    adminService,
    gmMode,
    loginWatch,
    golden,
    islandState,
    market,
    meals,
    fishRest,
    bugs,
    birds,
    ensemble,
    leftovers,
    visits,
    lanterns,
    seasonLanterns,
  };
}
