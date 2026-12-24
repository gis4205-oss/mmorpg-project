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
      // 쉬는 연결이 말없이 끊겼는지 물어봄 (끊긴 연결에 다음 조회를 맡겨 오래 매달리지 않게). 이미 보낸 조회가
      // 멈춘 것은 이것으로 못 알아챔 → 입장은 rooms/joinWait.ts가 따로 끊음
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
