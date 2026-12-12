// 등불나무 밤마실·잎등 띄우기 (docs/STORY.md 3-4장): 맑거나 바람 부는 밤(21~24시) 광장 첫 등불 나무 둘레에 주민이 모이고
// (켜진 등불 수만큼 — 3+ 솔잎·모락, 5+ 보리, 8+ 다섯 모두, 너울은 21시 한 시간만), 계절의 7·14·21·28일 밤(비·눈이면 다음 날)은
// 잎등 밤 — 나무 2칸 안에서 Space로 잎등을 하나 띄움 (하루 한 번, 기력 +15, 둘레 주민 친밀도 +5, 쌓이면 꾸밈·벽지·칭호).
// 판정은 서버(server features/leafLantern.ts), 그림은 client world/leafLanternFx.ts. 진행은 도감 JSON Collection.leaf
import { DAYS_PER_SEASON, SEASONS, type Season } from './gameClock.ts';
import { LANTERN_TREE_SPOT } from './lanternTree.ts';
import type { Weather } from './weather.ts';

/** 잎등 밤인 계절의 날 */
export const LEAF_DAYS: readonly number[] = [7, 14, 21, 28];
/** 잎등·밤마실 시각 (21시부터 날이 바뀌기 전까지) */
export const LEAF_HOUR = 21;
/** 나무 밑동에서 이만큼(칸, 가로·세로 중 큰 쪽) 안에서 띄움 */
export const LEAF_REACH = 2;
/** 띄울 때 이만큼 안의 주민이 함께 봄 (친밀도) */
export const LEAF_RESIDENT_NEAR = 6;
export const LEAF_ENERGY = 15;
export const LEAF_POINTS = 5;
/** 그날 밤 마을이 띄운 수가 여기에 닿으면 나무가 한 번 밝아짐 (그림) */
export const LEAF_PULSES: readonly number[] = [5, 10, 20];
/** 띄운 수 보상: 4 잎등 줄(꾸밈) · 12 잎등 벽지 · 28 칭호 */
export const LEAF_GARLAND = 'leaf_garland';
export const LEAF_GARLAND_AT = 4;
export const LEAF_STYLE = 'wall_leaf_lantern';
export const LEAF_STYLE_AT = 12;
export const LEAF_TITLE = '잎등 띄우는 이';
export const LEAF_TITLE_AT = 28;
/** 잎등 줄 편지 (너울) */
export const LEAF_GARLAND_LETTER =
  '잎등이 네 번 올라가는 걸 등대에서 다 봤어요. 매번 같은 자리에서 반짝이길래 당신 것인 줄 알았어요. 작은 잎등 줄을 엮어 보내요. 마당에 걸어 두면 밤마다 하늘에 간 잎등들이 내려다볼 거예요.';
export const LEAF_GARLAND_FROM = 'neoul';

const wet = (w: Weather) => w === 'rain' || w === 'snow';
const dayOfSeason = (absDay: number) => (absDay % DAYS_PER_SEASON) + 1;

/** 오늘이 잎등 밤인지 (7·14·21·28일, 그날 비·눈이면 다음 날로 하루 미룸 — 다음 날도 비·눈이면 쉼) */
export function isLeafNight(absDay: number, weatherOf: (day: number) => Weather): boolean {
  if (wet(weatherOf(absDay))) return false;
  if (LEAF_DAYS.includes(dayOfSeason(absDay))) return true;
  return absDay > 0 && LEAF_DAYS.includes(dayOfSeason(absDay - 1)) && wet(weatherOf(absDay - 1));
}

/** 잎등을 띄울 수 있는 시각 */
export const leafHour = (hour: number) => hour >= LEAF_HOUR;

/** 나무 2칸 안 */
export const nearLeafTree = (tile: { x: number; y: number }) =>
  Math.max(
    Math.abs(tile.x - LANTERN_TREE_SPOT.tileX),
    Math.abs(tile.y - LANTERN_TREE_SPOT.tileY),
  ) <= LEAF_REACH;

/**
 * 잎등 밤 알림 (없으면 null): login이면 접속할 때 (21시 전엔 예고), 아니면 21시가 된 때.
 * 등불이 하나도 안 켜졌거나 오늘 밤 벌써 띄웠으면 알리지 않음. 자정이 지나면 그날 밤은 끝
 */
export function leafNightNotice(o: {
  hour: number;
  leafNight: boolean;
  lit: number;
  doneToday: boolean;
  login: boolean;
}): string | null {
  if (!o.leafNight || o.lit < 1 || o.doneToday || o.hour < 6) return null;
  if (!leafHour(o.hour))
    return o.login
      ? `🍃 오늘 밤은 잎등 밤이에요. ${LEAF_HOUR}시부터 광장 등불나무 앞에서 잎등을 띄워요.`
      : null;
  return o.login
    ? '🍃 지금은 잎등 밤이에요! 광장 등불나무 앞에서 잎등을 띄워 봐요.'
    : '🍃 잎등 밤이 시작됐어요! 광장 등불나무 앞에서 잎등을 띄워 봐요.';
}

/** 띄울 수 없는 까닭 (없으면 null) — 서버 판정·화면 안내가 같은 함수 */
export function leafProblem(
  hour: number,
  weather: Weather,
  leafNight: boolean,
  lit: number,
  doneToday: boolean,
): string | null {
  if (!leafNight) return '잎등은 계절의 7·14·21·28일 밤에 띄워요.';
  if (!leafHour(hour)) return `잎등은 밤 ${LEAF_HOUR}시부터 띄워요.`;
  if (wet(weather)) return '비·눈 오는 밤엔 잎등이 젖어요.';
  if (lit < 1) return '나무에 등불이 하나라도 켜지면 잎등을 띄울 수 있을 거예요.';
  if (doneToday) return '오늘 밤 잎등은 벌써 띄웠어요. 다음 잎등 밤에 또 와요.';
  return null;
}

/** 잎등 색 (계절): [종이, 안쪽 불] */
export const LEAF_COLORS: Record<Season, readonly [string, string]> = {
  spring: ['#f6b8cc', '#fff0c8'],
  summer: ['#8fd0ea', '#fff6c0'],
  autumn: ['#f0a050', '#ffe6a0'],
  winter: ['#fff4d8', '#ffffff'],
};
export const leafColor = (season: Season) => LEAF_COLORS[season] ?? LEAF_COLORS[SEASONS[0]!];

/** 도감 JSON에 남는 잎등 기록 */
export type LeafProgress = {
  /** 띄운 수 */
  n: number;
  /** 처음 띄운 게임 날짜 */
  first: number;
  /** 마지막으로 띄운 게임 날짜 (하루 한 번) */
  day: number;
  /** 잎등 줄 편지를 보냄 (다시 청구하지 않게 — 한 번은 서버 키가 지킴) */
  garland?: boolean;
};

export function cleanLeafProgress(raw: unknown): LeafProgress | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as { n?: unknown; first?: unknown; day?: unknown; garland?: unknown };
  const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);
  const n = int(r.n);
  const first = int(r.first);
  const day = int(r.day);
  if (!n || first === null || day === null) return undefined;
  return { n: Math.min(n, 100_000), first, day, ...(r.garland === true ? { garland: true } : {}) };
}

export const leafTitleDone = (p: LeafProgress | undefined) => (p?.n ?? 0) >= LEAF_TITLE_AT;

/**
 * 밤마실 (나무 둘레에 모이는 밤). picnic = 오늘이 계절 소풍 날 (picnic.ts — 낮 모임도 같은 길로),
 * day = 오늘 게임 날짜 (아침 인사 산책 morningWalk.ts — 그날 산책하는 주민)
 */
export type TreeNight = { lit: number; leaf: boolean; picnic?: boolean; day?: number };

/** 나무를 보는 자리 (밑동 33,10 양옆과 바로 아래 줄 — 그 아래 12줄은 덤불, 걸을 수 있는 칸인 것은 shared 테스트로 고정) */
export const TREE_SEATS: Readonly<
  Record<string, { x: number; y: number; face: 'up' | 'down' | 'left' | 'right' }>
> = {
  solip: { x: 31, y: 10, face: 'right' },
  morak: { x: 35, y: 10, face: 'left' },
  bori: { x: 32, y: 11, face: 'up' },
  neoul: { x: 33, y: 11, face: 'up' },
  mulgyeol: { x: 34, y: 11, face: 'up' },
};

/** 이 주민이 지금 나무 둘레 밤마실에 와 있을 시간이면 true */
export function treeGathers(
  residentId: string,
  hour: number,
  weather: Weather,
  night: TreeNight | undefined,
): boolean {
  if (!night || !leafHour(hour) || !(weather === 'sunny' || weather === 'wind')) return false;
  if (!TREE_SEATS[residentId]) return false;
  // 잎등 밤: 등불이 하나라도 있으면 다섯 모두 끝까지
  if (night.leaf && night.lit >= 1) return true;
  if (night.lit >= 8) return residentId !== 'neoul' || hour < 22;
  if (night.lit >= 5) return ['solip', 'morak', 'bori'].includes(residentId);
  if (night.lit >= 3) return ['solip', 'morak'].includes(residentId);
  return false;
}

/** 밤마실 대사 (시마다 번갈아 둘), 잎등 밤엔 잎등 말 */
export const TREE_GATHER_LINES: Record<string, readonly [string, string, string]> = {
  solip: [
    '밤에 보는 등불나무 잎은 낮이랑 색이 달라요. 등불 빛을 머금어서 그런가 봐요.',
    '등불마다 누가 켰는지 적혀 있으면 좋겠어요. 그럼 숲 나무처럼 하나하나 다 외울 텐데.',
    '잎등이 올라가는 걸 보면 숲 씨앗이 바람 타고 가는 게 생각나요.',
  ],
  mulgyeol: [
    '모닥불 끄고 오는 길이에요. 불 앞에 앉았다가 또 불 앞이라, 오늘은 손이 내내 따뜻해요.',
    '할머니는 매듭마다 바람을 하나씩 묶었대요. 저 등불들도 꼭 매듭 같아요.',
    '높이 올라간 잎등은 바다 위에서도 보여요. 오늘은 배 안 띄우고 잎등만 띄울래요.',
  ],
  bori: [
    '밤참으로 작은 빵 몇 개 챙겨 왔어요. 등불 아래서 먹으면 더 맛있거든요!',
    '내일 새벽에 반죽하러 일어나야 하는데… 조금만, 정말 조금만 더 있다 갈래요.',
    '제 잎등엔 빵 냄새가 배었을 거예요. 하늘도 배고프면 안 되잖아요!',
  ],
  morak: [
    '등불이 이만큼 늘었네요. 첫 주인 할머니가 보셨으면 국 한 솥 끓이자고 하셨을 거예요.',
    '밤바람이 차요. 다음 모임 땐 보온병에 국물 담아 올게요.',
    '다들 하나씩 띄우고 내려와요. 뜨끈한 거 끓여 놨어요.',
  ],
  neoul: [
    '등대 불은 잠깐 혼자 두고 왔어요. 이 나무가 있으니 한 시간쯤은 괜찮아요.',
    '등불이 바다 쪽으로 흔들리네요. 배에서 보면 마을이 손 흔드는 것 같을 거예요.',
    '잎등이 다 올라가면 등대 불을 한 번 깜빡일게요. 잘 가라는 인사예요.',
  ],
};

export function treeGatherLine(
  residentId: string,
  hour: number,
  leaf: boolean,
): string | undefined {
  const l = TREE_GATHER_LINES[residentId];
  if (!l) return undefined;
  return leaf ? l[2] : l[hour % 2];
}
