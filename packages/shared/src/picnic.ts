// 계절 소풍 (docs/STORY.md 3-5장): 계절마다 10일(비·눈이면 다음 날) 11~15시, 다섯 주민이 연못 북쪽 잔디에
// 돗자리를 펴고 앉음. 요리를 들고 돗자리 2칸 안에서 Space: 도시락 나누기 — 그 요리 하나를 펼치면 둘레 주민 친밀도 +8,
// 기력 +10 (소풍마다 한 번). 서로 다른 계절 소풍 넷에 나누면 빵집 보리의 편지로 소풍 바구니(꾸밈).
// 판정은 서버(server features/picnic.ts), 그림은 client world/picnicView.ts. 진행은 도감 JSON Collection.picnic
import { DAYS_PER_SEASON, SEASONS, type Season } from './gameClock.ts';
import type { TreeNight } from './leafLantern.ts';
import type { Weather } from './weather.ts';

/** 소풍 날 (계절의 날) */
export const PICNIC_DAY = 10;
/** 소풍 시각 [PICNIC_FROM, PICNIC_TO) */
export const PICNIC_FROM = 11;
export const PICNIC_TO = 15;
/** 돗자리 (칸, 왼쪽 위·크기) — 연못 북쪽 잔디. 걸을 수 있는 칸인 것은 shared 테스트로 고정 */
export const PICNIC_MAT = { x: 46, y: 24, w: 3, h: 2 } as const;
/** 돗자리 가장자리에서 이만큼(칸, 가로·세로 중 큰 쪽) 안에서 나눔 */
export const PICNIC_REACH = 2;
/** 나눌 때 이만큼 안의 주민이 함께 먹음 (친밀도) */
export const PICNIC_RESIDENT_NEAR = 6;
export const PICNIC_POINTS = 8;
export const PICNIC_ENERGY = 10;
/** 서로 다른 계절 소풍 수가 여기에 닿으면 소풍 바구니 편지 */
export const PICNIC_BASKET = 'picnic_basket';
export const PICNIC_BASKET_AT = 4;
export const PICNIC_BASKET_FROM = 'bori';
export const PICNIC_BASKET_LETTER =
  '네 계절 소풍마다 도시락을 펼쳐 줘서 고마워요. 그때마다 돗자리가 한 뼘씩 넓어지는 것 같았어요. 제가 오래 쓰던 소풍 바구니를 보내요. 다음 소풍엔 이걸 들고 와요! 빵은 제가 채울게요.';

const wet = (w: Weather) => w === 'rain' || w === 'snow';
const dayOfSeason = (absDay: number) => (absDay % DAYS_PER_SEASON) + 1;
const seasonOf = (absDay: number): Season =>
  SEASONS[Math.floor(absDay / DAYS_PER_SEASON) % SEASONS.length]!;

/** 오늘이 소풍 날인지: 계절 10일이 맑거나 바람이면 그날, 비·눈이면 다음 날(그날도 젖으면 그 계절은 쉼) */
export function isPicnicDay(absDay: number, weatherOf: (day: number) => Weather): boolean {
  if (wet(weatherOf(absDay))) return false;
  if (dayOfSeason(absDay) === PICNIC_DAY) return true;
  return absDay > 0 && dayOfSeason(absDay - 1) === PICNIC_DAY && wet(weatherOf(absDay - 1));
}

/** 소풍 시각인지 */
export const picnicHour = (hour: number) => hour >= PICNIC_FROM && hour < PICNIC_TO;

/** 돗자리 2칸 안 */
export function nearPicnic(tile: { x: number; y: number }): boolean {
  const dx = Math.max(PICNIC_MAT.x - tile.x, 0, tile.x - (PICNIC_MAT.x + PICNIC_MAT.w - 1));
  const dy = Math.max(PICNIC_MAT.y - tile.y, 0, tile.y - (PICNIC_MAT.y + PICNIC_MAT.h - 1));
  return Math.max(dx, dy) <= PICNIC_REACH;
}

/** 돗자리 둘레 자리 (돗자리 쪽을 봄) */
export const PICNIC_SEATS: Readonly<
  Record<string, { x: number; y: number; face: 'up' | 'down' | 'left' | 'right' }>
> = {
  solip: { x: 45, y: 24, face: 'right' },
  morak: { x: 49, y: 24, face: 'left' },
  bori: { x: 46, y: 23, face: 'down' },
  neoul: { x: 48, y: 23, face: 'down' },
  mulgyeol: { x: 47, y: 26, face: 'up' },
};

/** 이 주민이 지금 소풍 돗자리에 와 있을 시간이면 true (night.picnic = 오늘이 소풍 날 — 서버 상태) */
export function picnicGathers(
  residentId: string,
  hour: number,
  weather: Weather,
  night: TreeNight | undefined,
): boolean {
  return !!night?.picnic && picnicHour(hour) && !wet(weather) && !!PICNIC_SEATS[residentId];
}

/** 소풍 대사 (시마다 번갈아 둘) */
export const PICNIC_LINES: Record<string, readonly [string, string]> = {
  solip: [
    '소풍 도시락엔 늘 숲에서 딴 걸 하나 넣어요. 오늘은 들깻잎이에요. 향이 좋죠?',
    '돗자리 끝에 앉으면 풀 냄새가 제일 진해요. 그래서 여기가 제 자리예요.',
  ],
  mulgyeol: [
    '연못 물고기들이 돗자리 그림자를 구경하러 와요. 오늘은 낚싯대를 안 꺼낼게요.',
    '배 위에서 먹는 도시락엔 늘 짠물이 튀었는데, 여긴 바람만 불어서 좋네요.',
  ],
  bori: [
    '빵은 넉넉히 구워 왔어요! 소풍엔 남는 빵이 있어야 마음이 놓이거든요.',
    '다 같이 나눠 먹으면 한 입씩만 먹어도 배가 불러요. 신기하죠?',
  ],
  morak: [
    '국은 보온병에 담아 왔어요. 바깥에서 먹는 국물은 한 숟갈이 두 숟갈 맛이에요.',
    '누가 음식을 펼칠 때마다 돗자리가 한 뼘씩 넓어지는 기분이에요.',
  ],
  neoul: [
    '낮에 등대를 비우는 건 소풍 날뿐이에요. 바다도 오늘은 얌전히 있어 주겠죠.',
    '수평선 대신 연못을 보니 눈이 쉬네요. 가끔은 작은 물도 좋아요.',
  ],
};

export const picnicLine = (residentId: string, hour: number): string | undefined =>
  PICNIC_LINES[residentId]?.[hour % 2];

/** 도감 기록 (Collection.picnic) */
export type PicnicProgress = {
  /** 도시락을 나눈 수 */
  n: number;
  /** 마지막으로 나눈 게임 날짜 (소풍마다 한 번) */
  day: number;
  /** 나눠 본 계절 (바구니는 서로 다른 계절 넷) */
  seasons: Season[];
  /** 소풍 바구니 편지를 보냄 (다시 청구하지 않게 — 한 번은 서버 키가 지킴) */
  basket?: boolean;
};

export function cleanPicnicProgress(raw: unknown): PicnicProgress | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as { n?: unknown; day?: unknown; seasons?: unknown; basket?: unknown };
  const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);
  const n = int(r.n);
  const day = int(r.day);
  if (!n || day === null) return undefined;
  const seasons = Array.isArray(r.seasons)
    ? SEASONS.filter((s) => (r.seasons as unknown[]).includes(s))
    : [];
  return {
    n: Math.min(n, 100_000),
    day,
    seasons,
    ...(r.basket === true ? { basket: true } : {}),
  };
}

/** 도시락을 나눈 뒤 기록 */
export function sharePicnic(p: PicnicProgress | undefined, day: number): PicnicProgress {
  const season = seasonOf(day);
  const had = p?.seasons ?? [];
  const seasons = had.includes(season)
    ? had
    : SEASONS.filter((s) => s === season || had.includes(s));
  return { n: (p?.n ?? 0) + 1, day, seasons, ...(p?.basket ? { basket: true } : {}) };
}

/** 소풍 바구니를 받을 때가 됐는지 (서로 다른 계절 넷, 아직 안 보냄) */
export const picnicBasketDue = (p: PicnicProgress | undefined) =>
  !!p && p.seasons.length >= PICNIC_BASKET_AT && !p.basket;

/** 나눌 수 없는 까닭 (없으면 null) — 서버 판정·화면 안내가 같은 함수 */
export function picnicProblem(
  hour: number,
  weather: Weather,
  picnicDay: boolean,
  dish: boolean,
  doneToday: boolean,
): string | null {
  if (!picnicDay) return `소풍은 계절의 ${PICNIC_DAY}일이에요 (비·눈이면 다음 날).`;
  if (!picnicHour(hour)) return `소풍은 ${PICNIC_FROM}시부터 ${PICNIC_TO}시까지예요.`;
  if (wet(weather)) return '비·눈이 와서 오늘 소풍은 쉬어요.';
  if (doneToday) return '오늘 소풍엔 벌써 도시락을 나눴어요. 다음 계절 소풍에 또 와요.';
  if (!dish) return '요리를 들고 오면 돗자리에 펼쳐 나눌 수 있어요.';
  return null;
}

/** 소풍 알림 (없으면 null): login이면 접속할 때 (11시 전엔 예고), 아니면 11시가 된 때. 오늘 벌써 나눴으면 없음 */
export function picnicNotice(o: {
  hour: number;
  picnicDay: boolean;
  doneToday: boolean;
  login: boolean;
}): string | null {
  if (!o.picnicDay || o.doneToday || o.hour < 6 || o.hour >= PICNIC_TO) return null;
  if (!picnicHour(o.hour))
    return o.login
      ? `🧺 오늘은 계절 소풍 날이에요. ${PICNIC_FROM}~${PICNIC_TO}시 연못 북쪽 잔디에서 주민들이 돗자리를 펴요.`
      : null;
  return o.login
    ? '🧺 지금 연못 북쪽 잔디에서 계절 소풍 중이에요! 요리를 들고 가면 도시락을 나눌 수 있어요.'
    : '🧺 계절 소풍이 시작됐어요! 요리를 들고 연못 북쪽 돗자리에 가 봐요.';
}
