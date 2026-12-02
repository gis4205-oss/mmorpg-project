// 하루 골드 들어옴·나감 보기 (운영자용, 읽기만): 최근 N일 날짜별 +/−/순증가와 이유별 합계
// 사용: pnpm --silent --filter @mmo/server economy [일수=14]
// 운영(mmo-prod): docker compose run --rm -T migrate pnpm --silent --filter @mmo/server economy 14
import { createDb } from '../src/db.ts';
import { formatSummary, summarizeGold, type GoldRow } from '../src/economyReport.ts';

const days = Math.max(1, Math.min(90, Number(process.argv[2] ?? 14) || 14));
const db = createDb(process.env.DATABASE_URL!);
const since = new Date(Date.now() - days * 86_400_000);
// 첫 접속 선물(start)은 경제 흐름이 아니라서 따로 셈
const rows = await db.$queryRaw<{ day: string; reason: string; delta: bigint }[]>`
  select to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') as day, reason, sum(delta) as delta
  from "GoldLog"
  where "createdAt" >= ${since}
  group by 1, 2
  order by 1`;
const list: GoldRow[] = rows.map((r) => ({ day: r.day, reason: r.reason, delta: Number(r.delta) }));
const summary = summarizeGold(list.filter((r) => r.reason !== 'start'));
const total = await db.character.aggregate({ _sum: { gold: true }, _count: true });
console.log(`최근 ${days}일 골드 흐름 (첫 접속 선물 빼고)`);
for (const line of formatSummary(summary)) console.log(line);
const net = summary.reduce((s, d) => s + d.net, 0);
console.log(
  `합계 순증가 ${net.toLocaleString('ko-KR')}G · 지금 캐릭터 ${total._count}명 골드 합 ${(total._sum.gold ?? 0).toLocaleString('ko-KR')}G`,
);
await db.$disconnect();
