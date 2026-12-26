// 운영자 "한 사람의 하루": 하루(한국 시각)에 있었던 일을 시각 차례로 한 줄씩.
// 접속(visitLog)·골드 기록·편지·신고·운영 기록·스냅샷·의견을 모음. 편지와 의견의 글은 보여 주지 않음 (있었다는 것만)
import { itemById } from '@mmo/shared';
import { parseItemDetail } from '../economyReport.ts';
import type {
  AdminActionEntry,
  FeedbackEntry,
  GoldLogRow,
  MailRecord,
  ReportRecord,
} from '../store.ts';
import type { SnapshotRow } from '../snapshot.ts';
import type { VisitRow } from './visitLog.ts';

const DAY_MS = 86_400_000;
const KST_MS = 9 * 3_600_000;
/** 나갔다가 이 안에 다시 들어오면 맵을 옮긴 것 */
export const MOVE_MS = 20_000;
/** 같은 이유의 골드 기록이 이만큼 안에 이어지면 한 줄로 */
export const GROUP_MS = 5 * 60_000;
/** 하루에 읽는 골드 기록 수 */
export const DAY_GOLD_MAX = 2000;

export interface DayRecords {
  gold: GoldLogRow[];
  /** 하루 골드 기록이 DAY_GOLD_MAX보다 많아 앞쪽만 읽음 */
  goldCut: boolean;
  /** 이날 왔거나 이날 꺼낸 편지 */
  mails: MailRecord[];
  /** 이 사람이 했거나 받은 신고 */
  reports: ReportRecord[];
  actions: AdminActionEntry[];
  snapshots: SnapshotRow[];
  feedback: FeedbackEntry[];
}

export type TimelineKind =
  'visit' | 'gold' | 'mail' | 'report' | 'admin' | 'snapshot' | 'feedback' | 'server';

export interface TimelineRow {
  at: number;
  kind: TimelineKind;
  /** 골드 줄은 비움 (이유 이름은 화면이 붙임) */
  text: string;
  /** 살펴볼 만한 줄 (신고·끊김) */
  alert?: boolean;
  gold?: {
    reason: string;
    delta: number;
    balance: number;
    count: number;
    until: number;
    detail: string;
  };
}

/** "2026-12-26" → 그날(한국 시각)의 시작·끝 ms. 없는 날짜면 null */
export function kstDayRange(day: string): { from: number; to: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const from = Date.parse(`${day}T00:00:00+09:00`);
  // 2월 31일 같은 날은 다음 달로 넘어가므로 되돌려 봄
  if (!Number.isFinite(from) || new Date(from + KST_MS).toISOString().slice(0, 10) !== day)
    return null;
  return { from, to: from + DAY_MS };
}

/** 접속 기록 → 접속·이동·나감·끊김 줄 (from~to 안의 것만, 앞 기록으로 "이동"인지 가림) */
export function visitRows(visits: readonly VisitRow[], from: number, to: number): TimelineRow[] {
  const out: TimelineRow[] = [];
  let online = false;
  let where = '';
  /** 나감 줄은 다음 것이 이동이 아닐 때만 */
  let left: number | null = null;
  const push = (r: TimelineRow) => {
    if (r.at >= from && r.at < to) out.push(r);
  };
  const settle = () => {
    if (left !== null) push({ at: left, kind: 'visit', text: `나감 · ${where}` });
    left = null;
  };
  for (const v of visits) {
    if (v.k === 'in') {
      const moved: boolean = online || (left !== null && v.t - left <= MOVE_MS);
      if (moved) left = null;
      else settle();
      const same = moved && where === (v.w ?? '');
      where = v.w ?? '';
      online = true;
      push({
        at: v.t,
        kind: 'visit',
        text: `${moved ? (same ? '다시 이어짐' : '이동') : '접속'} · ${where}`,
      });
    } else if (v.k === 'out') {
      if (!online) continue;
      online = false;
      left = v.t;
    } else {
      settle();
      push({
        at: v.t,
        kind: 'server',
        text: online ? `서버가 다시 켜짐 — ${where}에서 접속이 끊김` : '서버가 다시 켜짐',
        ...(online ? { alert: true } : {}),
      });
      online = false;
    }
  }
  settle();
  return out;
}

/** 물건만 적힌 이유 (수를 더해도 됨). 거래·선물은 준 것·받은 것이 섞여 있어 글 그대로 */
const ITEM_REASONS: readonly string[] = ['sell', 'ship', 'buy'];

/** 글 속의 "wood x3" → "나무 ×3" */
const named = (detail: string) =>
  detail.replace(/\b([a-z][a-z0-9_]*) x(\d+)/g, (all, id: string, n: string) => {
    const name = itemById(id)?.name;
    return name ? `${name} ×${n}` : all;
  });

/** 골드 기록 → 같은 이유로 이어진 것은 한 줄로 (물건은 이름과 수를 더해서).
 *  others = 다른 일(신고·이동 …)이 있던 시각: 그 앞뒤는 한 줄로 묶지 않음 */
export function goldRows(
  logs: readonly GoldLogRow[],
  others: readonly number[] = [],
): TimelineRow[] {
  const out: TimelineRow[] = [];
  const cuts = [...others].sort((a, b) => a - b);
  let k = 0;
  let items = new Map<string, number>();
  let plain: string[] = [];
  let cur: NonNullable<TimelineRow['gold']> | null = null;
  const text = () => {
    const parts = [...items].map(([id, n]) => `${itemById(id)?.name ?? id} ×${n}`);
    const more = parts.length > 6 ? ` 외 ${parts.length - 6}가지` : '';
    return [parts.slice(0, 6).join(', ') + more, ...plain.slice(0, 2)].filter(Boolean).join(' · ');
  };
  for (const l of [...logs].sort((a, b) => a.id - b.id)) {
    if (!l.at) continue;
    const at = l.at.getTime();
    const found = l.detail && ITEM_REASONS.includes(l.reason) ? parseItemDetail(l.detail) : [];
    const sign = (n: number) => (n < 0 ? -1 : 1);
    // 앞 기록 뒤로 이 기록까지 다른 일이 있었는지
    while (k < cuts.length && cur && cuts[k]! < cur.until) k++;
    const between = k < cuts.length && cuts[k]! <= at;
    if (
      !cur ||
      between ||
      cur.reason !== l.reason ||
      sign(cur.delta) !== sign(l.delta) ||
      at - cur.until > GROUP_MS
    ) {
      items = new Map();
      plain = [];
      cur = { reason: l.reason, delta: 0, balance: 0, count: 0, until: at, detail: '' };
      out.push({ at, kind: 'gold', text: '', gold: cur });
    }
    for (const [id, n] of found) items.set(id, (items.get(id) ?? 0) + n);
    const note = !found.length && l.detail ? named(l.detail) : '';
    if (note && !plain.includes(note)) plain.push(note);
    cur.delta += l.delta;
    cur.balance = l.balance;
    cur.count++;
    cur.until = at;
    cur.detail = text();
  }
  return out;
}

const attached = (m: MailRecord) => {
  const parts: string[] = [];
  if (m.itemId) parts.push(`${itemById(m.itemId)?.name ?? m.itemId} ×${m.quantity}`);
  if (m.gold) parts.push(`${m.gold.toLocaleString('ko-KR')}G`);
  return parts.join(', ');
};

const SNAPSHOT_NAME: Record<string, string> = {
  auto: '자동',
  manual: '운영자',
  'before-restore': '복원 전',
};

/** 하루의 모든 줄 (오래된 것부터) */
export function buildTimeline(
  name: string,
  range: { from: number; to: number },
  r: DayRecords,
  visits: readonly VisitRow[],
  describe: (a: AdminActionEntry) => string,
): TimelineRow[] {
  const inDay = (d: Date | null): d is Date =>
    !!d && d.getTime() >= range.from && d.getTime() < range.to;
  const rows: TimelineRow[] = visitRows(visits, range.from, range.to);
  for (const m of r.mails) {
    const what = attached(m);
    if (inDay(m.createdAt))
      rows.push({
        at: m.createdAt.getTime(),
        kind: 'mail',
        text: `편지가 옴 · ${m.fromName}${what ? ` (${what})` : ''}`,
      });
    if (inDay(m.claimedAt) && what)
      rows.push({
        at: m.claimedAt.getTime(),
        kind: 'mail',
        text: `편지에서 꺼냄 · ${m.fromName} (${what})`,
      });
  }
  for (const x of r.reports)
    if (inDay(x.createdAt))
      rows.push(
        x.targetName === name
          ? {
              at: x.createdAt.getTime(),
              kind: 'report',
              text: `신고를 받음 #${x.id} · ${x.reporterName}: ${x.reason}`,
              alert: true,
            }
          : {
              at: x.createdAt.getTime(),
              kind: 'report',
              text: `신고함 #${x.id} · ${x.targetName}: ${x.reason}`,
            },
      );
  for (const a of r.actions)
    if (inDay(a.createdAt))
      rows.push({ at: a.createdAt.getTime(), kind: 'admin', text: describe(a) });
  for (const s of r.snapshots)
    if (inDay(s.createdAt))
      rows.push({
        at: s.createdAt.getTime(),
        kind: 'snapshot',
        text: `스냅샷 #${s.id} (${SNAPSHOT_NAME[s.kind] ?? s.kind}) · ${s.gold.toLocaleString('ko-KR')}G · 물건 ${s.items}개`,
      });
  for (const f of r.feedback)
    if (inDay(f.createdAt))
      rows.push({ at: f.createdAt.getTime(), kind: 'feedback', text: `의견을 보냄 #${f.id}` });
  rows.push(
    ...goldRows(
      r.gold,
      rows.map((x) => x.at),
    ),
  );
  // 같은 때면 넣은 차례 그대로 (골드가 나중)
  return rows.sort((a, b) => a.at - b.at);
}
