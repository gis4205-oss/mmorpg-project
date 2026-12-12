// 마을 낚시 대회 (docs/GAME_DATA.md 5장): 여름·가을 16일 8~18시. 그동안 어디서든 낚은 물고기는 "그 물고기 치고 얼마나 큰지"
// (그 물고기 크기 범위 안의 자리, 0~100점 — 작은 물고기도 큰 물고기와 똑같이 겨룸)로 점수가 되고, 사람마다 그날 가장 좋은 한 마리가 기록.
// 끝나고(18시) 1분 뒤 어부 물결이 편지 — 1위 트로피(꾸밈)·상금, 2·3위 상금, 나머지 참가 미끼.
// 기록은 마을 의뢰 기여(Contribution)와 같은 표에 의뢰 id `derby-<날짜>`로 (점수가 오른 만큼 더함 — 합 = 가장 좋은 점수),
// 물고기·XP와 같은 경제 저장 트랜잭션. 판정·정산은 서버 derby.ts, 화면은 HUD 한 줄·달력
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
/** 4위부터 참가 선물 */
export const DERBY_GIFT = { itemId: 'bait', quantity: 3 } as const;
/** 점수 최대 (기여 표는 정수라 0.1점 단위로 저장: 1000 = 100.0점) */
export const DERBY_MAX = 1000;
/** 화면·편지에 보여 주는 순위 수 */
export const DERBY_SHOW = 3;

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

export const derbyProject = (absDay: number) => `derby-${absDay}`;
export function derbyProjectDay(projectId: string): number | null {
  const m = /^derby-(\d+)$/.exec(projectId);
  return m ? Number(m[1]) : null;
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

export interface DerbyEntry {
  name: string;
  score: number;
}

/** 점수 높은 차례 (같으면 이름 차례 — 화면이 흔들리지 않게). 등수는 같은 점수면 같은 등수 (1, 1, 3) */
export function derbyRanking<T extends DerbyEntry>(
  entries: readonly T[],
): (T & { rank: number })[] {
  const sorted = [...entries]
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return sorted.map((e) => ({ ...e, rank: sorted.findIndex((o) => o.score === e.score) + 1 }));
}

/** 등수의 상금 (골드, 없으면 0) */
export const derbyPrize = (rank: number) => DERBY_PRIZES[rank - 1] ?? 0;

/** 물결의 편지 (rank 등, n명 참가, 내 점수) */
export function derbyLetter(rank: number, n: number, score: number): string {
  const pts = derbyPoints(score);
  if (rank === 1)
    return `오늘 낚시 대회 1등이에요! ${pts} — ${n}명 가운데 제일 그 물고기다운 녀석을 낚았어요. 우승 트로피와 상금 ${derbyPrize(1)}G를 보내요. 트로피는 꼭 잘 보이는 데 둬요. 다음 대회엔 제가 이길 거예요.`;
  const prize = derbyPrize(rank);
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

/** 낚았을 때 알림에 붙는 글 */
export function derbyCatchText(
  fishId: string,
  cm: number,
  score: number,
  best: number,
  rank: number,
  n: number,
): string {
  const f = fishById(fishId);
  const name = f?.name ?? fishId;
  const me = `${name} ${sizeLabel(cm)} → ${derbyPoints(score)}`;
  return score > 0 && score >= best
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
