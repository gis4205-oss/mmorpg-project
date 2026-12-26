// 운영자 첫 화면 "먼저 볼 것": 지금 손볼 일을 급한 차례로 몇 줄. 판단만 하고 아무것도 바꾸지 않음
import type { StatsSample } from '../stats.ts';
import type { FeedbackEntry, ReportRecord } from '../store.ts';
import type { LoginEvent } from './loginWatch.ts';

const HOUR_MS = 3_600_000;
/** 매일 새벽에 백업하므로 이만큼 지나면 하루를 거른 것 */
export const BACKUP_LATE_HOURS = 26;
/** 최근 24시간에 이만큼 넘게 벌고, 앞선 7일 하루 평균의 SURGE_TIMES배를 넘으면 알림 */
export const SURGE_MIN = 30_000;
export const SURGE_TIMES = 5;
/** 서버가 밀림: 최근 5분 틱 지연 p99의 가운데 값 */
export const LAG_WARN_MS = 60;
const LAG_SAMPLES = 10;
export const DB_SLOW_MS = 200;
/** 마지막 오류가 이보다 오래됐으면 더 알리지 않음 (서버를 오래 켜 두면 한 번의 오류가 계속 남지 않게) */
export const ERROR_SHOW_HOURS = 24;

/** 로그인 틀림·잠김을 돌아보는 시간 */
export const LOGIN_SHOW_MS = 24 * HOUR_MS;
/** 하루에 게임 로그인이 이만큼 잠기면 누가 맞춰 보는 중일 수 있음 */
export const GAME_LOCKS_WARN = 5;

/** 벌었다고 보지 않는 골드 (첫 선물, 제 저금통에서 꺼냄, 운영자가 줌) */
export const NOT_EARNED = ['start', 'houseFund', 'admin'] as const;

/** 한 사람이 번 골드: 최근 24시간, 그 앞 7일 */
export interface GoldGain {
  name: string;
  recent: number;
  before: number;
  /** 최근 24시간에 가장 많이 번 이유 */
  topReason: string;
}

export interface InboxItem {
  level: 'bad' | 'warn' | 'info';
  kind:
    | 'report'
    | 'backup'
    | 'db'
    | 'unknown'
    | 'error'
    | 'lag'
    | 'gold'
    | 'economy'
    | 'feedback'
    | 'maintenance'
    | 'login';
  title: string;
  text: string;
  /** 누르면 여는 탭 */
  tab?: string;
  /** 누르면 이 사람의 하루를 엶 */
  target?: string;
  /** 가장 많이 번 이유 (이름은 화면이 붙임) */
  reason?: string;
}

export interface InboxInput {
  now: number;
  /** 아직 처리하지 않은 신고 */
  reports: readonly ReportRecord[];
  /** 마지막 DB 백업 시각 (ISO), 없으면 null, 읽지 못했으면 undefined */
  lastBackupAt: string | null | undefined;
  db: { pingMs: number } | null;
  errors: { count: number; last: string; lastAt: number };
  stats: readonly Pick<StatsSample, 'lagP99Ms'>[];
  gains: readonly GoldGain[];
  /** 경제 보고서의 경고 글 */
  economyWarnings: readonly string[];
  /** 이 운영자가 아직 안 본 의견 */
  feedback: readonly FeedbackEntry[];
  /** 최근 LOGIN_SHOW_MS의 로그인 틀림·잠김 (loginWatch.ts) */
  logins: readonly LoginEvent[];
  /** 점검이 시작할 시각 (없으면 null) */
  maintenanceAt: number | null;
  /** 읽지 못한 것의 이름 */
  failed: readonly string[];
}

const FEEDBACK_LABEL: Record<string, string> = {
  bug: '버그',
  hard: '어려움',
  idea: '아이디어',
  good: '좋음',
};

const ago = (ms: number) => {
  const h = Math.floor(ms / HOUR_MS);
  if (h < 1) return '1시간 안';
  return h < 48 ? `${h}시간 전` : `${Math.floor(h / 24)}일 전`;
};

const g = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}G`;

/** 갑자기 많이 번 사람 (많이 번 차례) */
export function goldSurges(gains: readonly GoldGain[]): (GoldGain & { times: number | null })[] {
  return gains
    .map((x) => {
      const daily = x.before / 7;
      return { ...x, times: daily > 0 ? x.recent / daily : null };
    })
    .filter((x) => x.recent >= SURGE_MIN && (x.times === null || x.times >= SURGE_TIMES))
    .sort((a, b) => b.recent - a.recent);
}

/** 로그인 틀림·잠김: 운영자 페이지는 한 번이라도, 게임은 잠긴 것만 */
export function loginItems(events: readonly LoginEvent[], now: number): InboxItem[] {
  const out: InboxItem[] = [];
  /** 누구를 노렸고 어디서 왔는지 (많은 차례로 셋까지) */
  const top = (list: readonly LoginEvent[], of: (e: LoginEvent) => string) => {
    const n = new Map<string, number>();
    for (const e of list) n.set(of(e), (n.get(of(e)) ?? 0) + 1);
    const all = [...n].sort((a, b) => b[1] - a[1]);
    const text = all.slice(0, 3).map(([k, c]) => `${k} ${c}번`);
    return text.join(', ') + (all.length > 3 ? ` 외 ${all.length - 3}` : '');
  };
  const detail = (list: readonly LoginEvent[]) =>
    `마지막 ${ago(now - list.at(-1)!.at)} · 아이디: ${top(list, (e) => e.username ?? '(없는 아이디)')} · 접속한 곳: ${top(list, (e) => e.ip)}`;

  const web = events.filter((e) => e.where === 'web');
  if (web.length) {
    const locks = web.filter((e) => e.kind === 'lock').length;
    out.push({
      level: locks ? 'bad' : web.length >= 3 ? 'warn' : 'info',
      kind: 'login',
      title: `운영자 페이지 로그인을 ${web.length}번 틀렸어요${locks ? ` (잠김 ${locks}번)` : ''}`,
      text: `${detail(web)}. 내가 틀린 것이 아니면 살펴봐 주세요`,
    });
  }
  const game = events.filter((e) => e.where === 'game');
  if (game.length)
    out.push({
      level: game.length >= GAME_LOCKS_WARN ? 'warn' : 'info',
      kind: 'login',
      title: `게임 로그인이 ${game.length}번 잠겼어요`,
      text: detail(game),
    });
  return out;
}

export function buildInbox(i: InboxInput): InboxItem[] {
  const out: InboxItem[] = [];
  if (!i.db)
    out.push({ level: 'bad', kind: 'db', title: 'DB가 대답하지 않아요', text: '서버 기록 확인' });
  else if (i.db.pingMs >= DB_SLOW_MS)
    out.push({
      level: 'warn',
      kind: 'db',
      title: 'DB가 느려요',
      text: `응답 ${i.db.pingMs}ms`,
    });

  if (i.failed.length)
    out.push({
      level: 'warn',
      kind: 'unknown',
      title: '확인하지 못한 것이 있어요',
      text: `${i.failed.join('·')} — 잠시 뒤 다시 읽어요`,
    });

  if (i.reports.length) {
    const by = new Map<string, number>();
    for (const r of i.reports) by.set(r.targetName, (by.get(r.targetName) ?? 0) + 1);
    const repeat = [...by].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
    const oldest = Math.min(...i.reports.map((r) => r.createdAt.getTime()));
    out.push({
      level: 'bad',
      kind: 'report',
      title: `새 신고 ${i.reports.length}건`,
      text: repeat.length
        ? `여러 번 신고된 사람: ${repeat
            .slice(0, 3)
            .map(([n, c]) => `${n} ${c}건`)
            .join(', ')}`
        : `가장 오래된 것 ${ago(i.now - oldest)}`,
      tab: 'reports',
    });
  }

  out.push(...loginItems(i.logins, i.now));

  const backup = i.lastBackupAt ? Date.parse(i.lastBackupAt) : NaN;
  if (i.lastBackupAt === undefined) {
    // 위의 "확인하지 못한 것"으로 알림
  } else if (Number.isNaN(backup))
    out.push({
      level: 'warn',
      kind: 'backup',
      title: 'DB 백업 기록이 없어요',
      text: '개발 서버는 백업하지 않아서 늘 이렇게 보여요',
    });
  else if (i.now - backup >= BACKUP_LATE_HOURS * HOUR_MS)
    out.push({
      level: 'bad',
      kind: 'backup',
      title: 'DB 백업이 하루 넘게 없어요',
      text: `마지막 백업 ${ago(i.now - backup)}`,
    });

  if (i.errors.count && i.now - i.errors.lastAt < ERROR_SHOW_HOURS * HOUR_MS)
    out.push({
      level: 'warn',
      kind: 'error',
      title: `서버를 켠 뒤 오류 ${i.errors.count}번`,
      text: `마지막 ${ago(i.now - i.errors.lastAt)}: ${i.errors.last}`,
    });

  const lag = i.stats
    .slice(-LAG_SAMPLES)
    .map((s) => s.lagP99Ms)
    .sort((a, b) => a - b);
  const mid = lag.length >= 4 ? lag[Math.floor((lag.length - 1) / 2)]! : 0;
  if (mid >= LAG_WARN_MS)
    out.push({
      level: 'warn',
      kind: 'lag',
      title: '서버가 밀리고 있어요',
      text: `최근 5분 틱 지연 ${Math.round(mid)}ms (보통 20ms 안팎)`,
    });

  for (const x of goldSurges(i.gains).slice(0, 3))
    out.push({
      level: 'warn',
      kind: 'gold',
      title: `${x.name} — 하루에 ${g(x.recent)} 벌었어요`,
      text:
        x.times === null
          ? '앞선 7일에는 번 골드가 없어요'
          : `앞선 7일 하루 평균의 ${Math.round(x.times)}배`,
      target: x.name,
      reason: x.topReason,
    });

  for (const w of i.economyWarnings)
    out.push({ level: 'warn', kind: 'economy', title: '골드 균형', text: w, tab: 'economy' });

  if (i.maintenanceAt !== null && i.maintenanceAt > i.now)
    out.push({
      level: 'info',
      kind: 'maintenance',
      title: '점검이 예약돼 있어요',
      text: new Date(i.maintenanceAt).toLocaleString('ko-KR', {
        timeZone: 'Asia/Seoul',
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      tab: 'world',
    });

  if (i.feedback.length) {
    const kinds = new Map<string, number>();
    for (const f of i.feedback) kinds.set(f.kind, (kinds.get(f.kind) ?? 0) + 1);
    out.push({
      level: 'info',
      kind: 'feedback',
      title: `새 의견 ${i.feedback.length}건`,
      text: [...kinds]
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) => `${FEEDBACK_LABEL[k] ?? k} ${n}`)
        .join(' · '),
      tab: 'feedback',
    });
  }
  const order = { bad: 0, warn: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/** 서버 상태 한마디: 서버 자체의 문제만 봄 (신고·골드는 빼고) */
export function serverHealth(items: readonly InboxItem[]): 'good' | 'watch' | 'bad' {
  const own = items.filter((x) => ['db', 'unknown', 'error', 'lag'].includes(x.kind));
  if (own.some((x) => x.level === 'bad')) return 'bad';
  return own.length ? 'watch' : 'good';
}
