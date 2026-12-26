// 이번 계절 달력 (도움말 창 맨 위): 계절의 28일마다 그날의 마을 일 — 축제·잎등 밤·계절 소풍·낚시 대회·주민 생일·새해 인사.
// 날씨로 미뤄지는 것(소풍·잎등 밤은 비·눈이면 다음 날)은 정해진 날에 적고 글에 "비·눈이면 다음 날"을 붙임
import { DAYS_PER_SEASON, DAYS_PER_YEAR, SEASONS, type Season } from './gameClock.ts';
import { DERBY_FROM, DERBY_NAME, DERBY_TO, isDerbyDay } from './derby.ts';
import { COOKOFF_FROM, COOKOFF_NAME, COOKOFF_TO, cookTheme, isCookoffDay } from './cookoff.ts';
import { HARVEST_FEST } from './harvest.ts';
import { LEAF_DAYS, LEAF_HOUR } from './leafLantern.ts';
import { newYearOf } from './newYear.ts';
import { PICNIC_DAY, PICNIC_FROM, PICNIC_TO } from './picnic.ts';
import { RESIDENTS } from './residents.ts';
import { isFestDay, type SeasonFest } from './seasonFest.ts';
import { BLOSSOM_FEST, SEASIDE_FEST } from './springSummerFest.ts';
import { STARLIGHT_FEST } from './starlight.ts';

export type CalendarKind =
  'fest' | 'leaf' | 'picnic' | 'derby' | 'cookoff' | 'birthday' | 'newyear';

export interface CalendarMark {
  kind: CalendarKind;
  /** 칸에 그리는 작은 그림 (글자 하나) */
  icon: string;
  text: string;
}

export interface CalendarDay {
  /** 계절의 날 (1~28) */
  day: number;
  /** 게임 날짜 (absoluteDay) */
  absoluteDay: number;
  marks: CalendarMark[];
}

const FESTS: readonly SeasonFest[] = [BLOSSOM_FEST, SEASIDE_FEST, HARVEST_FEST, STARLIGHT_FEST];
/** 네 계절 축제 (봄부터) */
export const calendarFests = FESTS;

/** 오늘의 서버 판정 (마을 룸 상태 picnicDay·leafNight) — 비·눈으로 미뤄지거나 쉬는 날을 오늘 칸에 바로 */
export interface CalendarToday {
  picnic: boolean;
  leaf: boolean;
}

/** absoluteDay가 든 계절의 28일 (첫날부터). today가 있으면 오늘 칸의 소풍·잎등 밤은 서버 판정대로 */
export function seasonCalendar(absoluteDay: number, today?: CalendarToday): CalendarDay[] {
  const start = Math.floor(absoluteDay / DAYS_PER_SEASON) * DAYS_PER_SEASON;
  const season: Season = SEASONS[Math.floor(start / DAYS_PER_SEASON) % SEASONS.length]!;
  const out: CalendarDay[] = [];
  for (let i = 0; i < DAYS_PER_SEASON; i++) {
    const d = start + i;
    const day = i + 1;
    const marks: CalendarMark[] = [];
    if (newYearOf(d) !== null)
      marks.push({ kind: 'newyear', icon: '🎍', text: '새해 인사 (주민 편지)' });
    for (const f of FESTS)
      if (isFestDay(f, d)) marks.push({ kind: 'fest', icon: '🎪', text: f.name });
    const isToday = !!today && d === absoluteDay;
    if (isToday ? today.picnic : day === PICNIC_DAY)
      marks.push({
        kind: 'picnic',
        icon: '🧺',
        text: `계절 소풍 ${PICNIC_FROM}~${PICNIC_TO}시${isToday ? '' : ' (비·눈이면 다음 날)'}`,
      });
    else if (isToday && day === PICNIC_DAY)
      marks.push({ kind: 'picnic', icon: '☂', text: '계절 소풍은 비·눈으로 내일로 미뤄요' });
    if (isDerbyDay(d))
      marks.push({ kind: 'derby', icon: '🎣', text: `${DERBY_NAME} ${DERBY_FROM}~${DERBY_TO}시` });
    if (isCookoffDay(d))
      marks.push({
        kind: 'cookoff',
        icon: '🍲',
        text: `${COOKOFF_NAME} ${COOKOFF_FROM}~${COOKOFF_TO}시 (주제: ${cookTheme(d).name})`,
      });
    if (isToday ? today.leaf : LEAF_DAYS.includes(day))
      marks.push({
        kind: 'leaf',
        icon: '🍃',
        text: `잎등 밤 ${LEAF_HOUR}시부터${isToday ? '' : ' (비·눈이면 다음 날)'}`,
      });
    else if (isToday && LEAF_DAYS.includes(day))
      marks.push({ kind: 'leaf', icon: '☂', text: '잎등 밤은 비·눈으로 내일로 미뤄요' });
    for (const r of RESIDENTS)
      if (r.birthday.season === season && r.birthday.day === day)
        marks.push({ kind: 'birthday', icon: '🎂', text: `${r.name} 생일` });
    out.push({ day, absoluteDay: d, marks });
  }
  return out;
}

/** 오늘부터 이번 계절 끝까지 일이 있는 날 (달력 아래 "다가오는 일") — 축제는 첫날(또는 오늘)만 */
export function upcomingEvents(
  absoluteDay: number,
  today?: CalendarToday,
): { day: number; inDays: number; text: string }[] {
  const days = seasonCalendar(absoluteDay, today);
  const out: { day: number; inDays: number; text: string }[] = [];
  for (const c of days) {
    if (c.absoluteDay < absoluteDay) continue;
    const prev = days[c.day - 2];
    for (const m of c.marks) {
      const festGoing =
        m.kind === 'fest' &&
        c.absoluteDay > absoluteDay &&
        prev?.marks.some((p) => p.text === m.text);
      if (festGoing) continue;
      out.push({ day: c.day, inDays: c.absoluteDay - absoluteDay, text: m.text });
    }
  }
  return out;
}

/** 해 번호 (1년차부터) — 달력 머리 */
export const calendarYear = (absoluteDay: number) => Math.floor(absoluteDay / DAYS_PER_YEAR) + 1;
