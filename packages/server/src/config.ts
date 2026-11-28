import { DEFAULT_SERVER_PORT } from '@mmo/shared';

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (Number.isNaN(value)) throw new Error(`${name} must be an integer, got "${raw}"`);
  return value;
}

export const config = {
  port: intFromEnv('PORT', DEFAULT_SERVER_PORT),
  databaseUrl: process.env.DATABASE_URL ?? '',
  /** 월드 시작 시각 = 1년차 봄 1일 06:00. 바꾸면 게임 날짜가 전부 바뀜 */
  worldEpochMs: Date.parse(process.env.WORLD_EPOCH ?? '2026-11-01T00:00:00+09:00'),
  /** 개발용 네트워크 지연 시뮬레이션 (ms). 0이면 끔 */
  simulateLatencyMs: intFromEnv('SIMULATE_LATENCY_MS', 0),
  version: process.env.APP_VERSION ?? 'dev',
};
