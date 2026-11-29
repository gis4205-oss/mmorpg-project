import { config } from './config.ts';
import { createGameServer } from './app.ts';
import { checkDb, createDb } from './db.ts';
import { PrismaStore } from './prismaStore.ts';
import { MemoryStore, type Store } from './store.ts';
import { startStatsLog } from './stats.ts';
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

const { server, sessions, clock } = createGameServer({
  worldEpochMs: config.worldEpochMs,
  dbStatus: () => (dbOk ? 'ok' : 'unavailable'),
  store: store!,
  jwtSecret: config.jwtSecret,
  trustCloudflare: config.trustCloudflare,
  devCommands: config.devCommands,
  projectScale: config.townProjectScale,
  version: config.version,
});
if (config.townProjectScale !== 1)
  console.log(`[dev] town project goals × ${config.townProjectScale}`);
if (config.devCommands) console.log('[dev] dev commands enabled (/time, /day, /season, /weather)');

if (config.simulateLatencyMs > 0) {
  server.simulateLatency(config.simulateLatencyMs);
  console.log(`[dev] simulating ${config.simulateLatencyMs}ms latency`);
}

// 운영자가 바꿔 둔 게임 시계 (DB에 저장돼 있으면 이어서)
try {
  clock.restore(await store!.getServerState(CLOCK_STATE_KEY));
} catch (err) {
  console.error('[admin] 저장된 시계를 불러오지 못함', err);
}

await server.listen(config.port);
if (config.statsLogSec > 0) startStatsLog(() => sessions.size, config.statsLogSec);
console.log(`[server] listening on ws://localhost:${config.port}`);
