import { config } from './config.ts';
import { createGameServer } from './app.ts';
import { checkDb, createDb } from './db.ts';

let dbOk = false;

if (!config.databaseUrl) {
  console.warn('[db] DATABASE_URL is not set. Copy .env.example to .env (see README).');
} else {
  const db = createDb(config.databaseUrl);
  dbOk = await checkDb(db, config.version);
  if (dbOk) console.log('[db] connected to PostgreSQL');
}

const server = createGameServer({
  worldEpochMs: config.worldEpochMs,
  dbStatus: () => (dbOk ? 'ok' : 'unavailable'),
});

if (config.simulateLatencyMs > 0) {
  server.simulateLatency(config.simulateLatencyMs);
  console.log(`[dev] simulating ${config.simulateLatencyMs}ms latency`);
}

await server.listen(config.port);
console.log(`[server] listening on ws://localhost:${config.port}`);
