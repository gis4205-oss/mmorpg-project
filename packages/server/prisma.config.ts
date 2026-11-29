import path from 'node:path';
import { defineConfig, env } from 'prisma/config';

// 루트 .env를 읽음 (없으면 환경 변수만 사용)
try {
  process.loadEnvFile(path.resolve(import.meta.dirname, '../../.env'));
} catch {
  // .env 없음
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DATABASE_URL') },
});
