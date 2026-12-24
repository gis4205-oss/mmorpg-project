import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.ts';

export type Db = PrismaClient;

export function createDb(databaseUrl: string): Db {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: databaseUrl,
      // DB가 대답하지 않을 때 저장·접속이 끝없이 매달리지 않게 — DB 쪽에서 취소하게만.
      // 이쪽에서 기다림을 끊는 query_timeout은 쓰지 않음: 끝나지 않은 트랜잭션의 연결이 다시 쓰임
      connectionTimeoutMillis: 10_000,
      statement_timeout: 20_000,
      // DB 컴퓨터가 말없이 사라져 연결만 남으면 위 시간도 듣지 않음 → 살아 있는지 물어보아 끊긴 것을 알아챔
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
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
