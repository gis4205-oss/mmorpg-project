import { DEFAULT_SERVER_PORT } from '@mmo/shared';

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (Number.isNaN(value)) throw new Error(`${name} must be an integer, got "${raw}"`);
  return value;
}

const isProduction = process.env.NODE_ENV === 'production';

/** 개발용 기본 비밀키. 운영(NODE_ENV=production)에서는 JWT_SECRET이 없으면 서버가 켜지지 않음 */
const DEV_JWT_SECRET = 'dev-only-jwt-secret-do-not-use-in-production';

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (isProduction) throw new Error('JWT_SECRET is required in production (32+ random characters)');
  return DEV_JWT_SECRET;
}

export const config = {
  isProduction,
  port: intFromEnv('PORT', DEFAULT_SERVER_PORT),
  databaseUrl: process.env.DATABASE_URL ?? '',
  /** 월드 시작 시각 = 1년차 봄 1일 06:00. 바꾸면 게임 날짜가 전부 바뀜 */
  worldEpochMs: Date.parse(process.env.WORLD_EPOCH ?? '2026-11-01T00:00:00+09:00'),
  /** 개발용 네트워크 지연 시뮬레이션 (ms). 0이면 끔 */
  simulateLatencyMs: intFromEnv('SIMULATE_LATENCY_MS', 0),
  version: process.env.APP_VERSION ?? 'dev',
  /** 로그인 토큰(JWT) 서명 키 */
  jwtSecret: jwtSecret(),
  /** TRUST_PROXY=cloudflare 이면 CF-Connecting-IP 헤더를 실제 접속 IP로 씀 (로그인 시도 제한용) */
  trustCloudflare: process.env.TRUST_PROXY === 'cloudflare',
  /** /time·/day 같은 개발 명령. 개발에서는 켜짐, 운영에서는 DEV_COMMANDS=1일 때만 */
  devCommands: process.env.DEV_COMMANDS ? process.env.DEV_COMMANDS === '1' : !isProduction,
  /** 서버 상태 로그 간격(초). 0이면 끔. 운영 기본 300초(5분), 개발 기본 끔 */
  statsLogSec: intFromEnv('STATS_LOG_SEC', isProduction ? 300 : 0),
  /** Cloudflare Access 팀 주소 (예: myteam.cloudflareaccess.com). AUD와 함께 있으면 /admin에 Access 토큰을 요구 */
  cfAccessTeamDomain: process.env.CF_ACCESS_TEAM_DOMAIN?.trim() || undefined,
  /** Cloudflare Access 애플리케이션 AUD 태그 */
  cfAccessAud: process.env.CF_ACCESS_AUD?.trim() || undefined,
  /** 마을 의뢰 목표량 배율. 개발 서버에서 0.01이면 300개 → 3개 (운영에서는 무시하고 1) */
  townProjectScale: isProduction ? 1 : Number(process.env.TOWN_PROJECT_SCALE ?? 1) || 1,
};
