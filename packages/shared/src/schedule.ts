// 예약 공지·점검 카운트다운 (운영자 /예약공지 · /점검, 서버 server/src/schedule.ts)

/** 점검 전 미리 알리는 때 (분) */
export const MAINTENANCE_WARN_MIN = [10, 5, 1] as const;
/** 점검은 이만큼 앞까지만 (모두에게 카운트다운이 보이므로 — 실수로 먼 날짜를 적지 않게) */
export const SCHEDULE_MAX_MS = 7 * 86_400_000;
/** 예약 공지는 한 달 앞까지 (운영자 달력) */
export const NOTICE_MAX_MS = 31 * 86_400_000;
/** 공지·점검 안내 글 길이 */
export const SCHEDULE_TEXT_MAX = 200;

const KST_MS = 9 * 3600_000;

/**
 * "18:30"(한국 시각, 이미 지났으면 내일) 또는 "10분"·"2시간" 뒤 → 실제 시각(ms). 모르면 null
 */
export function parseWhen(token: string | undefined, now: number): number | null {
  if (!token) return null;
  const t = token.trim();
  const hm = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (hm) {
    const h = Number(hm[1]);
    const m = Number(hm[2]);
    if (h > 23 || m > 59) return null;
    const kst = new Date(now + KST_MS);
    let at = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate(), h, m) - KST_MS;
    if (at <= now) at += 86_400_000;
    return at;
  }
  const d = /^(\d+)(분|m|시간|h)$/.exec(t);
  if (!d) return null;
  const n = Number(d[1]);
  if (n <= 0) return null;
  return now + n * (d[2] === '시간' || d[2] === 'h' ? 3600_000 : 60_000);
}

/** 한국 시각 "12/3 18:30" */
export function formatKst(at: number): string {
  const d = new Date(at + KST_MS);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** 남은 시간 "1:05:09" / "4:12" */
export function countdownText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
}
