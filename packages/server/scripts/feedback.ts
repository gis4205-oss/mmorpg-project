// 플레이테스트 의견을 Markdown으로 뽑기 (docs/playtest/README.md)
// 사용: pnpm --filter @mmo/server feedback [시작 날짜 YYYY-MM-DD] > docs/playtest/feedback-날짜.md
// 운영(mmo-prod): docker compose run --rm -T migrate pnpm --silent --filter @mmo/server feedback 2026-11-29
import { FEEDBACK_KINDS, FEEDBACK_LABEL } from '@mmo/shared';
import { createDb } from '../src/db.ts';
import { PrismaStore } from '../src/prismaStore.ts';
import { formatFeedback } from '../src/feedbackReport.ts';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL이 필요해요 (.env 또는 환경 변수)');
  process.exit(1);
}
const arg = process.argv[2];
const since = arg ? new Date(`${arg}T00:00:00+09:00`) : undefined;
if (since && Number.isNaN(since.getTime())) {
  console.error(`날짜는 YYYY-MM-DD로 적어 주세요: ${arg}`);
  process.exit(1);
}

const db = createDb(url);
try {
  const list = await new PrismaStore(db).listFeedback(since);
  process.stdout.write(formatFeedback(list, { since: arg, now: new Date() }));
  const counts = FEEDBACK_KINDS.map(
    (k) => `${FEEDBACK_LABEL[k]} ${list.filter((f) => f.kind === k).length}`,
  );
  console.error(`의견 ${list.length}개 (${counts.join(' · ')})`);
} finally {
  await db.$disconnect();
}
