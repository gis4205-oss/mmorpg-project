// 마을 낚시 대회 (docs/GAME_DATA.md 5장): 여름·가을 16일 8~18시. 그동안 어디서든 낚은 물고기는 "그 물고기 치고 얼마나 큰지"
// (그 물고기 크기 범위 안의 자리, 0~100점 — 작은 물고기도 큰 물고기와 똑같이 겨룸)로 점수가 되고, 사람마다 그날 가장 좋은 한 마리가 기록.
// 끝나고(18시) 1분 뒤 어부 물결이 편지 — 1위 트로피(꾸밈)·상금, 2·3위 상금, 나머지 참가 미끼.
// 기록은 그 캐릭터 도감 JSON(Collection.derby — 그날 가장 좋은 한 마리, 점수·낚은 시각)에 — 물고기·XP와 같은 경제 저장 스냅샷이라
// 저장이 실패하면 물고기와 기록이 함께 다시 실림. 같은 점수는 먼저 낚은 사람이 앞 (등수가 겹치지 않음 — 상금·트로피 수가 늘지 않게).
// 상금·트로피는 낚을 때 숙련도 합이 DERBY_PRIZE_MIN_XP 이상인 사람만 (부캐로 상금 모으기 막기 — 섬 별 보상과 같은 기준).
// 판정·정산은 서버 derby.ts, 화면은 HUD 한 줄·달력
import { DAYS_PER_SEASON, SEASONS, type Season } from './gameClock.ts';
import { fishById, sizeLabel } from './fishing.ts';

export const DERBY_SEASONS: readonly Season[] = ['summer', 'autumn'];
/** 대회 날 (계절의 날) — 날씨와 상관없이 (비 오는 날만 무는 물고기도 겨룸) */
export const DERBY_DAY = 16;
/** 대회 시각 [DERBY_FROM, DERBY_TO) */
export const DERBY_FROM = 8;
export const DERBY_TO = 18;
/** 여는 사람 (편지) */
export const DERBY_HOST = 'mulgyeol';
export const DERBY_NAME = '마을 낚시 대회';
/** 등수 상금 (골드, 1~3위) */
export const DERBY_PRIZES: readonly number[] = [300, 150, 80];
/** 1위 트로피 (꾸밈, 팔 수 없음) */
export const DERBY_TROPHY = 'derby_trophy';
/** 상금이 없는 사람에게 참가 선물 */
export const DERBY_GIFT = { itemId: 'bait', quantity: 3 } as const;
/** 점수 최대 (0.1점 단위로 저장: 1000 = 100.0점) */
export const DERBY_MAX = 1000;
/** 상금·트로피를 받는 숙련도 합 (낚은 때 기준) */
export const DERBY_PRIZE_MIN_XP = 300;

const dayOfSeason = (absDay: number) => (absDay % DAYS_PER_SEASON) + 1;
const seasonOf = (absDay: number): Season =>
  SEASONS[Math.floor(absDay / DAYS_PER_SEASON) % SEASONS.length]!;

export const isDerbyDay = (absDay: number) =>
  DERBY_SEASONS.includes(seasonOf(absDay)) && dayOfSeason(absDay) === DERBY_DAY;
export const derbyHour = (hour: number) => hour >= DERBY_FROM && hour < DERBY_TO;
/** 지금 대회 중인지 */
export const derbyOn = (absDay: number, hour: number) => isDerbyDay(absDay) && derbyHour(hour);
/** 그날 대회가 끝났는지 (정산할 때) */
export const derbyOver = (day: number, today: number, hour: number) =>
  today > day || (today === day && hour >= DERBY_TO);

/** 이 날짜 이전(같은 날 포함) 가장 최근 대회 날 (한 해 안에서, 없으면 null) */
export function lastDerbyDay(absDay: number): number | null {
  for (let d = absDay; d >= 0 && d > absDay - DAYS_PER_SEASON * SEASONS.length; d--)
    if (isDerbyDay(d)) return d;
  return null;
}

/** 점수 (0~1000): 그 물고기 크기 범위에서 어디쯤인지. 모르는 물고기는 0 */
export function derbyScore(fishId: string, cm: number): number {
  const f = fishById(fishId);
  if (!f) return 0;
  const [lo, hi] = f.size;
  if (hi <= lo) return DERBY_MAX;
  const k = (cm - lo) / (hi - lo);
  return Math.round(Math.min(1, Math.max(0, k)) * DERBY_MAX);
}

/** "87.4점" */
export const derbyPoints = (score: number) => `${(score / 10).toFixed(1)}점`;

/** 도감에 남는 대회 기록 (그날 가장 좋은 한 마리) */
export type DerbyRecord = {
  day: number;
  score: number;
  fish: string;
  cm: number;
  /** 이 기록을 낚은 실제 시각 ms (같은 점수면 먼저 낚은 사람이 앞) */
  at: number;
  /** 낚은 때 숙련도 합이 DERBY_PRIZE_MIN_XP 이상 (상금 자격) */
  ok: boolean;
};

export function cleanDerbyRecord(raw: unknown): DerbyRecord | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);
  const day = int(r.day);
  const score = int(r.score);
  const at = int(r.at);
  if (day === null || score === null || at === null || score > DERBY_MAX) return undefined;
  if (typeof r.fish !== 'string' || typeof r.cm !== 'number' || !Number.isFinite(r.cm))
    return undefined;
  return { day, score, fish: r.fish, cm: r.cm, at, ok: r.ok === true };
}

/** 낚은 물고기를 기록에 (그날 첫 마리거나 점수가 더 높을 때만 바뀜 — 같은 점수는 먼저 낚은 것) */
export function recordDerby(
  prev: DerbyRecord | undefined,
  day: number,
  fish: string,
  cm: number,
  at: number,
  ok: boolean,
): { rec: DerbyRecord; improved: boolean } {
  const score = derbyScore(fish, cm);
  const same = prev?.day === day ? prev : undefined;
  if (same && score <= same.score) return { rec: same, improved: false };
  return { rec: { day, score, fish, cm, at, ok }, improved: true };
}

export interface DerbyEntry {
  name: string;
  score: number;
  /** 낚은 시각 ms (없으면 맨 뒤) */
  at?: number;
}

/** 점수 높은 차례, 같으면 먼저 낚은 차례 (그래도 같으면 이름) — 등수는 겹치지 않음 (0점도 참가) */
export function derbyRanking<T extends DerbyEntry>(
  entries: readonly T[],
): (T & { rank: number })[] {
  const sorted = [...entries].sort(
    (a, b) =>
      b.score - a.score ||
      (a.at ?? Infinity) - (b.at ?? Infinity) ||
      (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
  );
  return sorted.map((e, i) => ({ ...e, rank: i + 1 }));
}

/** 등수의 상금 (골드, 없으면 0) */
export const derbyPrize = (rank: number) => DERBY_PRIZES[rank - 1] ?? 0;

/** 물결의 편지 (rank 등, n명 참가, 내 점수, ok = 상금 자격) */
export function derbyLetter(rank: number, n: number, score: number, ok = true): string {
  const pts = derbyPoints(score);
  const prize = derbyPrize(rank);
  if (prize && !ok)
    return `오늘 낚시 대회 ${rank}등이에요! ${pts}, ${n}명 가운데 ${rank}등이요. 상금과 트로피는 숙련도 합 ${DERBY_PRIZE_MIN_XP}부터라, 이번엔 제가 아끼는 미끼를 보내요. 다음 대회가 벌써 기다려지네요.`;
  if (rank === 1)
    return `오늘 낚시 대회 1등이에요! ${pts} — ${n}명 가운데 제일 그 물고기다운 녀석을 낚았어요. 우승 트로피와 상금 ${prize}G를 보내요. 트로피는 꼭 잘 보이는 데 둬요. 다음 대회엔 제가 이길 거예요.`;
  if (prize)
    return `오늘 낚시 대회 ${rank}등이에요! ${pts}, ${n}명 가운데 ${rank}등이요. 상금 ${prize}G를 보내요. 한 뼘만 더 컸으면… 그 아쉬움이 다음 대회를 기다리게 해요.`;
  return `오늘 낚시 대회에 나와 줘서 고마워요. ${pts}로 ${n}명 가운데 ${rank}등이었어요. 다음엔 더 큰 녀석이 물 거예요. 제가 아끼는 미끼를 조금 넣어 보내요.`;
}

/** 대회가 끝났을 때 모두에게 */
export function derbyEndedText(top: readonly DerbyEntry[], n: number): string {
  if (!top.length || n === 0) return `🎣 ${DERBY_NAME}가 끝났어요. 다음 대회에서 만나요!`;
  const first = top[0]!;
  return `🎣 ${DERBY_NAME}가 끝났어요! 1등은 ${first.name} (${derbyPoints(first.score)}) — ${n}명이 겨뤘어요. 결과는 물결이 편지로 보내요.`;
}

/** 대회가 시작될 때 모두에게 */
export const DERBY_START_TEXT = `🎣 ${DERBY_NAME}가 시작됐어요! ${DERBY_TO}시까지 어디서든 낚은 물고기 크기로 겨뤄요 — 작은 물고기도 그 물고기 치고 크면 높은 점수예요.`;

/** 낚았을 때 알림 (improved = 내 기록이 바뀜) */
export function derbyCatchText(
  fishId: string,
  cm: number,
  score: number,
  best: number,
  rank: number,
  n: number,
  improved: boolean,
): string {
  const name = fishById(fishId)?.name ?? fishId;
  const me = `${name} ${sizeLabel(cm)} → ${derbyPoints(score)}`;
  return improved
    ? `🎣 대회 기록! ${me} — 지금 ${rank}등 (${n}명)`
    : `🎣 ${me} (내 기록 ${derbyPoints(best)}, ${rank}등)`;
}

/** HUD 한 줄 (대회 날만, 없으면 null). hour = 게임 시각 */
export function derbyHudLine(o: {
  day: boolean;
  hour: number;
  entries: readonly DerbyEntry[];
  me: string | undefined;
  touch: boolean;
}): string | null {
  if (!o.day) return null;
  if (o.hour >= DERBY_TO || o.hour < 6) return null;
  if (o.hour < DERBY_FROM) return `🎣 오늘 ${DERBY_FROM}~${DERBY_TO}시 ${DERBY_NAME}`;
  const ranked = derbyRanking(o.entries);
  const mine = ranked.find((e) => e.name === o.me);
  const first = ranked[0];
  const parts = [o.touch ? '🎣 낚시 대회' : `🎣 ${DERBY_NAME}`];
  if (mine) parts.push(`나 ${derbyPoints(mine.score)} (${mine.rank}등/${ranked.length}명)`);
  else parts.push(o.touch ? '아무 물고기나 낚아요' : '아무 데서나 낚은 물고기 크기로 겨뤄요');
  if (first && first.name !== o.me) parts.push(`1등 ${first.name} ${derbyPoints(first.score)}`);
  return parts.join(' · ');
}
