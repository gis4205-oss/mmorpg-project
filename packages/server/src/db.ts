import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.ts';

export type Db = PrismaClient;

export function createDb(databaseUrl: string): Db {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: databaseUrl,
      // DB가 대답하지 않을 때 저장·접속이 끝없이 매달리지 않게 (서버 쪽이 먼저 취소하고, 그것도 안 오면 이쪽에서 끊음)
      connectionTimeoutMillis: 10_000,
      statement_timeout: 20_000,
      query_timeout: 30_000,
    }),
  });
}

/** DB에 연결되는지 확인하고, 서버 시작 기록을 남김 */
export async function checkDb(db: Db, version: string): Promise<boolean> {
  try {
    await db.$queryRaw`SELECT 1`;
    await db.serverBoot.create({ data: { version } });
    return true;
  } catch (err) {
    console.error('[db] connection failed:', err instanceof Error ? err.message : err);
    return false;
  }
}
