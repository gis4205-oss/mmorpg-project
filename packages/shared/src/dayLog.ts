// 「오늘 하루」 카드 (docs/GAME_DATA.md 44장): 게임 하루(06시~06시) 동안 한 일을 서버가 적어 둠.
// 도감 JSON(Collection.day)에 하루치만 남아서, 앱을 껐다 켜도 이어짐. 그림·안내만 — 보상 없음.
// 적는 것: 내가 거두고 줍고 낚아 얻은 것(가게·거래·선물·편지·상자·만들기는 아님), 번·쓴 골드, 친해진 주민, 가장 큰 물고기
import { fishById } from './fishing.ts';
import { itemById } from './items.ts';
import { residentById } from './residents.ts';

export interface DayLog {
  /** 게임 날짜 (absoluteDay) */
  d: number;
  /** 얻은 것: 아이템 id → 개수 */
  got?: Record<string, number>;
  /** 번 골드·쓴 골드 */
  in?: number;
  out?: number;
  /** 친해진 주민: 주민 id → 오른 친밀도 */
  near?: Record<string, number>;
  /** 오늘 잡은 가장 큰 물고기 (cm) */
  fish?: { id: string; cm: number };
}

/** 적어 두는 가짓수 (카드에는 많은 것부터 몇 줄만) */
export const DAY_LOG_KINDS = 80;
/** 내 골드를 옮기거나 운영자가 준 것: 번 것도 쓴 것도 아님 */
const NOT_EARNED = new Set(['start', 'admin', 'houseFund', 'mail', 'trade', 'gift']);

/** 오늘 것이면 그대로, 아니면 새 하루 (c를 바꿈) */
export function dayLogOf(c: { day?: DayLog }, today: number): DayLog {
  if (c.day?.d !== today) c.day = { d: today };
  return c.day;
}

const bump = (r: Record<string, number>, id: string, n: number) => {
  if (r[id] === undefined && Object.keys(r).length >= DAY_LOG_KINDS) return;
  r[id] = (r[id] ?? 0) + n;
};

/** 한 일로 얻은 것 (꾸미기는 빼고 — 원래 가진 것이 돌아온 것) */
export function logGains(log: DayLog, gains: Iterable<readonly [string, number]>) {
  for (const [id, n] of gains) {
    const item = itemById(id);
    if (n > 0 && item && item.kind !== 'decor') bump((log.got ??= {}), id, n);
  }
}

export function logGold(log: DayLog, reason: string, delta: number) {
  if (NOT_EARNED.has(reason) || !delta) return;
  if (delta > 0) log.in = (log.in ?? 0) + delta;
  else log.out = (log.out ?? 0) - delta;
}

export function logNear(log: DayLog, residentId: string, points: number) {
  if (points > 0) bump((log.near ??= {}), residentId, points);
}

export function logFish(log: DayLog, id: string, cm: number) {
  if (cm > (log.fish?.cm ?? 0)) log.fish = { id, cm };
}

const count = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;

function cleanCounts(
  raw: unknown,
  known: (id: string) => boolean,
): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const list = Object.entries(raw as Record<string, unknown>)
    .filter((e): e is [string, number] => known(e[0]) && count(e[1]))
    .slice(0, DAY_LOG_KINDS);
  return list.length ? Object.fromEntries(list) : undefined;
}

/** DB 값 → 하루 기록 (이상한 값은 버림) */
export function cleanDayLog(raw: unknown): DayLog | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Partial<Record<keyof DayLog, unknown>>;
  if (!Number.isSafeInteger(r.d) || (r.d as number) < 0) return undefined;
  const out: DayLog = { d: r.d as number };
  const got = cleanCounts(r.got, (id) => !!itemById(id));
  if (got) out.got = got;
  if (count(r.in)) out.in = r.in;
  if (count(r.out)) out.out = r.out;
  const near = cleanCounts(r.near, (id) => !!residentById(id));
  if (near) out.near = near;
  const f = r.fish as { id?: unknown; cm?: unknown } | null | undefined;
  if (
    typeof f?.id === 'string' &&
    fishById(f.id) &&
    typeof f.cm === 'number' &&
    f.cm > 0 &&
    f.cm < 1000
  )
    out.fish = { id: f.id, cm: f.cm };
  return out;
}
