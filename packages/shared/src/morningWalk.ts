// 아침 인사 산책 (docs/GAME_DATA.md 19장): 비·눈이 오지 않는 아침 6~9시, 그날의 주민 하나(날짜로 차례)가 마을 길을 한 바퀴 —
// 게임 한 시간(현실 5분)마다 다음 자리로 (우산 산책 자리 RAIN_WALK_ROUTE를 같이 씀, 주민마다 시작 자리가 다름).
// 그 주민 3칸 안에서 손 흔들기 이모트(👋)를 하면 아침 인사: 오늘 마을 소식(날씨·오늘의 일·내일 날씨) 한마디와 친밀도 +5
// (하루 한 번 — bond.hiDay). 판정은 서버(rooms/features/morningWalk.ts — 이모트를 받을 때), 걸음은 주민 일과 자리(residentAnchor)
import type { CalendarMark } from './calendar.ts';
import { RAIN_WALK_ROUTE } from './rainWalk.ts';
import type { Weather } from './weather.ts';
import { josa } from './josa.ts';
import { residentById } from './residents.ts';

export const MORNING_WALK_FROM = 6;
export const MORNING_WALK_TO = 9;
/** 날짜 차례로 하루 한 명 */
export const MORNING_WALKERS: readonly string[] = ['solip', 'mulgyeol', 'bori', 'morak', 'neoul'];
/** 인사를 받는 거리 (가로·세로 중 먼 쪽 칸 수) */
export const MORNING_HI_NEAR = 3;
export const MORNING_HI_POINTS = 5;

const wet = (w: Weather) => w === 'rain' || w === 'snow';

/** 오늘 산책하는 주민 */
export const morningWalker = (absDay: number) =>
  MORNING_WALKERS[
    ((absDay % MORNING_WALKERS.length) + MORNING_WALKERS.length) % MORNING_WALKERS.length
  ]!;

/** 산책 시간 (비·눈이 아닌 아침 6~9시) */
export const morningWalkTime = (hour: number, weather: Weather) =>
  !wet(weather) && hour >= MORNING_WALK_FROM && hour < MORNING_WALK_TO;

/** 이 주민이 지금 아침 산책 중이면 가 있을 칸 (아니면 undefined). day = 게임 날짜 (없으면 모름 → 산책 없음) */
export function morningWalkStop(
  residentId: string,
  hour: number,
  weather: Weather,
  day: number | undefined,
): { x: number; y: number } | undefined {
  if (day === undefined || !morningWalkTime(hour, weather) || morningWalker(day) !== residentId)
    return undefined;
  // 주민마다 시작 자리를 다르게 (다섯 명이 같은 길을 같은 차례로 돌지 않게)
  const start = MORNING_WALKERS.indexOf(residentId);
  const stop = RAIN_WALK_ROUTE[(start + hour - MORNING_WALK_FROM) % RAIN_WALK_ROUTE.length]!;
  return { ...stop.stand };
}

/** 주민마다 아침 인사 첫마디 */
export const MORNING_HI_LINES: Readonly<Record<string, string>> = {
  solip: '좋은 아침이에요! 아침 이슬 밟는 소리, 들려요?',
  mulgyeol: '아침이네요! 물때 보러 한 바퀴 도는 중이에요.',
  bori: '좋은 아침! 첫 빵 굽고 나와서 바람 쐬는 중이에요.',
  morak: '어머, 좋은 아침이에요. 장 보러 가는 길에 한 바퀴 돌아요.',
  neoul: '밤새 등대를 지키고 내려왔어요. 아침 바람이 시원하네요.',
};

const TODAY_SKY: Record<Weather, string> = {
  sunny: '오늘은 하늘이 맑아요.',
  wind: '오늘은 바람이 좀 부네요.',
  rain: '오늘은 비가 와요.',
  snow: '오늘은 눈이 와요.',
};
const TOMORROW_SKY: Record<Weather, string> = {
  sunny: '맑을 것 같아요.',
  wind: '바람이 불 것 같아요.',
  rain: '비가 올 것 같아요 — 밭에 물은 하늘에 맡겨도 돼요.',
  snow: '눈이 올 것 같아요.',
};

/** 아침 인사 대답: 첫마디 + 오늘 날씨 + 오늘 마을 일 (있으면 둘까지) + 내일 날씨 */
export function morningNews(
  residentId: string,
  o: { weather: Weather; tomorrow: Weather; marks: readonly CalendarMark[] },
): string {
  const hi = MORNING_HI_LINES[residentId] ?? '좋은 아침이에요!';
  const events = o.marks.filter((m) => m.icon !== '☂').slice(0, 2);
  const news = events.length
    ? ` 오늘 마을 소식 — ${events.map((m) => m.text).join(', ')}.`
    : ' 오늘 마을은 조용한 날이에요.';
  const tomorrow = `${o.tomorrow === o.weather ? ' 내일도 ' : ' 내일은 '}${TOMORROW_SKY[o.tomorrow]}`;
  return `${hi} ${TODAY_SKY[o.weather]}${news}${tomorrow}`;
}

/** 아침 알림 (산책 시간이면 누가 도는지 — 접속할 때·6시), 아니면 null */
export function morningWalkNotice(hour: number, weather: Weather, day: number): string | null {
  const who = morningWalker(day);
  // 부를 때 찾음 (residents.ts ↔ residentSchedule.ts가 서로 불러서 모듈을 읽는 때엔 아직 없을 수 있음)
  const name = residentById(who)?.name;
  if (!name || !morningWalkTime(hour, weather)) return null;
  return `👋 오늘 아침엔 ${name}${josa(name, '이')} 마을 길을 한 바퀴 돌아요 (${MORNING_WALK_TO}시까지). 곁에서 손 흔들기로 인사해 봐요.`;
}

/** 인사할 수 없는 까닭 (되면 null) — 서버 판정 */
export function morningHiProblem(
  hour: number,
  weather: Weather,
  hiDay: number | undefined,
  today: number,
): string | null {
  if (!morningWalkTime(hour, weather)) return '지금은 아침 산책 시간이 아니에요.';
  if (hiDay === today) return '오늘은 벌써 아침 인사를 나눴어요.';
  return null;
}
