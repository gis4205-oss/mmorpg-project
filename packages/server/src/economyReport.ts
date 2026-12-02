// 하루 골드 들어옴·나감 (scripts/economy.ts, 운영자용). 골드 기록(GoldLog)을 날짜·이유별로 모음
export interface GoldRow {
  /** YYYY-MM-DD (서버 시각) */
  day: string;
  reason: string;
  delta: number;
}

export interface DaySummary {
  day: string;
  in: number;
  out: number;
  net: number;
  /** 이유별 합계 (큰 순) */
  reasons: { reason: string; total: number }[];
}

/** 날짜별 들어옴(+)·나감(-)·순증가, 이유별 합계 (날짜 오름차순) */
export function summarizeGold(rows: readonly GoldRow[]): DaySummary[] {
  const days = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const m = days.get(r.day) ?? new Map<string, number>();
    m.set(r.reason, (m.get(r.reason) ?? 0) + r.delta);
    days.set(r.day, m);
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, m]) => {
      const reasons = [...m]
        .map(([reason, total]) => ({ reason, total }))
        .sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
      const income = reasons.filter((r) => r.total > 0).reduce((s, r) => s + r.total, 0);
      const spent = reasons.filter((r) => r.total < 0).reduce((s, r) => s + r.total, 0);
      return { day, in: income, out: spent, net: income + spent, reasons };
    });
}

/** 한 줄씩: "2026-12-08  +12,300 / -4,500 = +7,800  (sell +9,000, buy -3,000, …)" */
export function formatSummary(days: readonly DaySummary[]): string[] {
  const n = (v: number) => `${v >= 0 ? '+' : ''}${v.toLocaleString('ko-KR')}`;
  return days.map(
    (d) =>
      `${d.day}  ${n(d.in)} / ${n(d.out)} = ${n(d.net)}  (${d.reasons
        .slice(0, 5)
        .map((r) => `${r.reason} ${n(r.total)}`)
        .join(', ')})`,
  );
}
