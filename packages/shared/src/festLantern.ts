// 축제 등불 (docs/STORY.md 3-6장): 마을 이야기 3부 「계절을 다는 나무」를 마친 사람은 계절 축제(22~28일) 동안
// 광장 등불나무 2칸 안에서 Space로 그 계절 등불을 하나 닮 — 축제마다 한 번(그해), 기력과 다섯 주민 친밀도.
// 네 축제에 모두 달아 보면 칭호. 판정은 서버(server features/festLantern.ts), 진행은 도감 JSON Collection.festLantern
import { calendarFests } from './calendar.ts';
import { FEST_IDS } from './festStories.ts';
import { town3Done } from './townStory3.ts';
import type { TownStoryProgress } from './townStory.ts';
import { festYear, isFestDay, type SeasonFest } from './seasonFest.ts';

export const FEST_LANTERN_ENERGY = 20;
export const FEST_LANTERN_POINTS = 5;
export const FEST_LANTERN_TITLE = '축제 등불지기';

/** 축제 → 마지막으로 등불을 단 해 (festYear) */
export type FestLanternRecord = Partial<Record<SeasonFest['id'], number>>;

/** 그날 열린 계절 축제 (없으면 undefined) */
export const festOfDay = (absoluteDay: number): SeasonFest | undefined =>
  calendarFests.find((f) => isFestDay(f, absoluteDay));

/** 등불을 달 수 없는 까닭 (없으면 null) — 서버 판정·화면 안내가 같은 차례 */
export function festLanternProblem(
  town3: TownStoryProgress | undefined,
  rec: FestLanternRecord | undefined,
  absoluteDay: number,
): string | null {
  const f = festOfDay(absoluteDay);
  if (!f) return '축제 등불은 계절 축제(22~28일) 동안 달아요.';
  if (!town3Done(town3)) return '마을 이야기 3부를 마치면 축제 등불을 달 수 있어요.';
  // 더 뒤 해의 기록이 있으면(게임 시계가 되돌아감) 다시 열리지 않음
  if ((rec?.[f.id] ?? -1) >= festYear(absoluteDay))
    return `올해 ${f.name} 등불은 벌써 달았어요. 다음 축제에 또 달아요.`;
  return null;
}

export const festLanternsHung = (rec: FestLanternRecord | undefined) =>
  FEST_IDS.filter((id) => rec?.[id] !== undefined).length;
export const festLanternTitleDone = (rec: FestLanternRecord | undefined) =>
  festLanternsHung(rec) >= FEST_IDS.length;

export function cleanFestLantern(raw: unknown): FestLanternRecord | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: FestLanternRecord = {};
  for (const id of FEST_IDS) {
    const y = (raw as Record<string, unknown>)[id];
    if (Number.isSafeInteger(y) && (y as number) >= 0) out[id] = y as number;
  }
  return Object.keys(out).length ? out : undefined;
}
