import { config } from './config.ts';
import { createGameServer } from './app.ts';
import { checkDb, createDb } from './db.ts';
import { PrismaStore } from './prismaStore.ts';
import { MemoryStore, type Store } from './store.ts';
import { countErrors, startStatsSampler } from './stats.ts';
import { CLOCK_STATE_KEY } from './admin/service.ts';

let dbOk = false;
let store: Store;

if (config.databaseUrl) {
  const db = createDb(config.databaseUrl);
  dbOk = await checkDb(db, config.version);
  store = new PrismaStore(db);
  if (dbOk) console.log('[db] connected to PostgreSQL');
}
if (!dbOk) {
  if (config.isProduction) {
    console.error('[db] PostgreSQL is required in production. Check DATABASE_URL.');
    process.exit(1);
  }
  console.warn(
    '[db] PostgreSQL unavailable → MEMORY store: accounts are lost on restart (see README)',
  );
  store = new MemoryStore();
}

const {
  server,
  sessions,
  clock,
  events,
  festival,
  harvest,
  starlight,
  blossom,
  seaside,
  derby,
  cookoff,
  schedule,
  islandState,
  board,
} = createGameServer({
  worldEpochMs: config.worldEpochMs,
  dbStatus: () => (dbOk ? 'ok' : 'unavailable'),
  store: store!,
  jwtSecret: config.jwtSecret,
  trustCloudflare: config.trustCloudflare,
  devCommands: config.devCommands,
  projectScale: config.townProjectScale,
  version: config.version,
});
// 운영자 이벤트: 시작·끝을 30초마다 확인해서 접속한 모두에게 알림
events.start();
// 마을 축제: 시작·끝을 30초마다 확인 (끝나면 상금 편지)
festival.start();
// 가을 수확제: 끝났는지 30초마다 확인 (끝나면 기념품 편지)
harvest.start();
// 겨울 별빛 축제: 끝났는지 30초마다 확인 (끝나면 기념품 편지)
starlight.start();
// 봄 꽃 축제·여름 바닷가 축제: 같은 방식
blossom.start();
seaside.start();
// 마을 낚시 대회: 시작·끝 알림과 정산을 30초마다
derby.start();
// 마을 요리 대회: 같은 방식
cookoff.start();
// 예약 공지·점검 카운트다운: 1초마다
schedule.start();
if (config.townProjectScale !== 1)
  console.log(`[dev] town project goals × ${config.townProjectScale}`);
if (config.devCommands) console.log('[dev] dev commands enabled (/time, /day, /season, /weather)');

if (config.simulateLatencyMs > 0) {
  server.simulateLatency(config.simulateLatencyMs);
  console.log(`[dev] simulating ${config.simulateLatencyMs}ms latency`);
}

// 황금섬·초대장 출입증·내보낸 손님·섬 구경 공개 (배포해도 이어서)
try {
  await islandState.restore();
} catch (err) {
  console.error('[island] 저장된 섬 상태를 불러오지 못함', err);
}

// 운영자가 바꿔 둔 게임 시계 (DB에 저장돼 있으면 이어서)
let clockOk = false;
for (let i = 1; i <= 5 && !clockOk; i++) {
  try {
    clock.restore(await store!.getServerState(CLOCK_STATE_KEY));
    clockOk = true;
  } catch (err) {
    console.error(`[admin] 저장된 시계를 불러오지 못함 (${i}/5)`, err);
    if (i < 5) await new Promise((r) => setTimeout(r, 2000));
  }
}
// 대회 날인지·오늘 순위도 되돌린 시계로 다시
await Promise.all([derby.reload(), cookoff.reload()]).catch((err: unknown) =>
  console.error('[contest] 오늘 기록을 다시 읽지 못함', err),
);
// 마을 의뢰에 주민들이 날마다 보태는 몫 (열린 날을 적으므로 시계를 되돌린 뒤에)
board.start(clockOk);

// 웹 관리 페이지의 Cloudflare Access 확인 (공개 전 필수, docs/GM_GUIDE.md 6장)
if (!!config.cfAccessTeamDomain !== !!config.cfAccessAud) {
  console.error('[admin] CF_ACCESS_TEAM_DOMAIN과 CF_ACCESS_AUD는 둘 다 넣거나 둘 다 비워야 해요.');
  if (config.isProduction) process.exit(1);
}
console.log(
  config.cfAccessTeamDomain && config.cfAccessAud
    ? `[admin] /admin: Cloudflare Access 확인 켜짐 (${config.cfAccessTeamDomain})`
    : '[admin] /admin: Cloudflare Access 확인 꺼짐 (집 네트워크 전용일 때만 괜찮음)',
);

await server.listen(config.port);
// 운영자 대시보드 그래프(최근 1시간)는 늘 모으고, 로그에는 STATS_LOG_SEC마다 (0이면 안 남김)
startStatsSampler(() => sessions.size, config.statsLogSec);
countErrors();
console.log(`[server] listening on ws://localhost:${config.port}`);
