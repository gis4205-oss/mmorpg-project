// 마을 축제 (docs/GAME_DATA.md 20장): 운영자가 기간·주제를 정해서 엶. 마을 게시판에서 가장 좋은 작물·물고기를
// 하나 출품하고(점수 = 판매가) 순위를 겨룸. 끝나면 1~3등 상금 + 참가자 모두 참가상 (편지로)
import { itemById } from './items.ts';

export type FestivalTheme = 'crop' | 'fish' | 'any';

export const FESTIVAL_THEMES: Record<FestivalTheme, string> = {
  crop: '작물',
  fish: '물고기',
  any: '무엇이든 (작물·물고기·채집물·요리)',
};

export interface Festival {
  id: string;
  name: string;
  theme: FestivalTheme;
  startsAt: number;
  endsAt: number;
  /** 운영자가 일찍 끝낸 시각 */
  endedAt?: number;
  /** 상을 다 보냈는지 */
  settled?: boolean;
}

export interface FestivalEntry {
  characterId: string;
  name: string;
  itemId: string;
  score: number;
  /** 낸 시각 (점수가 같으면 먼저 낸 사람이 앞) */
  at: number;
}

/** 1·2·3등 상금, 참가상 */
export const FESTIVAL_PRIZES = [3000, 1500, 800] as const;
export const FESTIVAL_PARTICIPATION = 200;
export const FESTIVAL_LIMITS = { nameMax: 20, maxDays: 3 } as const;

export const festivalEnd = (f: Festival) => Math.min(f.endsAt, f.endedAt ?? Infinity);
export const isFestivalActive = (f: Festival | null | undefined, now: number): f is Festival =>
  !!f && f.startsAt <= now && now < festivalEnd(f);

const THEME_KINDS: Record<FestivalTheme, readonly string[]> = {
  crop: ['crop'],
  fish: ['fish'],
  any: ['crop', 'fish', 'forage', 'food'],
};

/** 출품 점수 (주제에 맞지 않으면 0): 판매가 */
export function festivalScore(itemId: string, theme: FestivalTheme): number {
  const def = itemById(itemId);
  if (!def || !THEME_KINDS[theme].includes(def.kind)) return 0;
  return def.sellPrice ?? 0;
}

/** 순위: 점수 높은 순, 같으면 먼저 낸 순 */
export function festivalRanking(entries: readonly FestivalEntry[]): FestivalEntry[] {
  return [...entries].sort((a, b) => b.score - a.score || a.at - b.at);
}

/** 등수(0부터)에 따른 상금 + 참가상 */
export const festivalPrize = (rank: number) =>
  (FESTIVAL_PRIZES[rank] ?? 0) + FESTIVAL_PARTICIPATION;

export function festivalProblem(f: Omit<Festival, 'id'>, now: number): string | null {
  const name = f.name.trim();
  if (!name) return '축제 이름을 적어 주세요.';
  if (name.length > FESTIVAL_LIMITS.nameMax) return `이름은 ${FESTIVAL_LIMITS.nameMax}자까지예요.`;
  if (!(f.theme in FESTIVAL_THEMES)) return '주제를 골라 주세요.';
  if (!Number.isFinite(f.startsAt) || !Number.isFinite(f.endsAt)) return '기간을 골라 주세요.';
  if (f.endsAt <= f.startsAt) return '끝나는 시각이 시작보다 뒤여야 해요.';
  if (f.endsAt <= now) return '이미 지난 기간이에요.';
  if (f.endsAt - f.startsAt > FESTIVAL_LIMITS.maxDays * 86_400_000)
    return `축제는 ${FESTIVAL_LIMITS.maxDays}일까지예요.`;
  return null;
}

/** 저장 값 → 축제·출품 (이상한 값은 버림) */
export function cleanFestivalState(raw: unknown): {
  festival: Festival | null;
  entries: FestivalEntry[];
} {
  const empty = { festival: null, entries: [] };
  if (!raw || typeof raw !== 'object') return empty;
  const r = raw as { festival?: unknown; entries?: unknown };
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const f = r.festival as Partial<Festival> | null | undefined;
  const festival =
    f &&
    typeof f.id === 'string' &&
    typeof f.name === 'string' &&
    typeof f.theme === 'string' &&
    f.theme in FESTIVAL_THEMES &&
    num(f.startsAt) !== null &&
    num(f.endsAt) !== null
      ? {
          id: f.id,
          name: f.name,
          theme: f.theme,
          startsAt: f.startsAt!,
          endsAt: f.endsAt!,
          ...(num(f.endedAt) !== null ? { endedAt: f.endedAt! } : {}),
          ...(f.settled ? { settled: true } : {}),
        }
      : null;
  const entries = Array.isArray(r.entries)
    ? r.entries.flatMap((e): FestivalEntry[] => {
        const o = e as Partial<FestivalEntry> | null;
        if (
          !o ||
          typeof o.characterId !== 'string' ||
          typeof o.name !== 'string' ||
          typeof o.itemId !== 'string' ||
          num(o.score) === null ||
          num(o.at) === null
        )
          return [];
        return [
          {
            characterId: o.characterId,
            name: o.name,
            itemId: o.itemId,
            score: o.score!,
            at: o.at!,
          },
        ];
      })
    : [];
  return { festival, entries };
}
