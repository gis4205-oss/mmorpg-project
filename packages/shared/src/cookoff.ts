// 마을 요리 대회 (docs/GAME_DATA.md 52장): 봄·겨울 17일 10~18시, 광장 심사 상에 요리를 냄 (하루 세 접시, 가장 좋은 점수가 기록).
// 점수(0~100점)는 그날의 주제 40 · 손이 많이 간 만큼 20 · 심사하는 주민 셋의 입맛 30 · 남이 안 낸 요리 10 — 비싼 요리가 아니라 주제를 읽은 요리가 이김.
// 순위·정산·상금 자격은 낚시 대회와 같은 틀 (derby.ts derbyRanking, 서버 contestBoard.ts). 여는 사람은 식당 주인 모락
import { RECIPES } from './crafting.ts';
import { DERBY_PRIZE_MIN_XP, derbyPoints, derbyRanking, type DerbyEntry } from './derby.ts';
import { DAYS_PER_SEASON, SEASONS, type Season } from './gameClock.ts';
import { itemById } from './items.ts';

export const COOKOFF_SEASONS: readonly Season[] = ['spring', 'winter'];
export const COOKOFF_DAY = 17;
/** 대회 시각 [COOKOFF_FROM, COOKOFF_TO) */
export const COOKOFF_FROM = 10;
export const COOKOFF_TO = 18;
export const COOKOFF_HOST = 'morak';
export const COOKOFF_NAME = '마을 요리 대회';
/** 등수 상금 (골드, 1~3위) — 낚시 대회보다 적게 */
export const COOKOFF_PRIZES: readonly number[] = [200, 120, 60];
/** 1위 꾸미기 (팔 수 없음) */
export const COOKOFF_TROPHY = 'golden_ladle';
export const COOKOFF_GIFT = { itemId: 'wild_berry', quantity: 3 } as const;
export const COOKOFF_MAX = 1000;
/** 상금·국자를 받는 숙련도 합 (낸 때 기준, 낚시 대회와 같음) */
export const COOKOFF_PRIZE_MIN_XP = DERBY_PRIZE_MIN_XP;
/** 하루에 낼 수 있는 접시 */
export const COOKOFF_TRIES = 3;
/** 심사 상 (마을 칸, 왼쪽 위·가로) — 걸을 수 있는 칸인 것은 shared 시험으로 고정 */
export const COOKOFF_TABLE = { x: 37, y: 16, w: 2 } as const;
/** 상에서 이만큼(칸) 안에서 냄 */
export const COOKOFF_REACH = 2;

export type CookThemeId = 'warm' | 'grill' | 'forest' | 'water' | 'sweet' | 'dairy';
export interface CookTheme {
  id: CookThemeId;
  name: string;
  /** 모락이 알려 주는 말 */
  hint: string;
  dishes: readonly string[];
}
/** 주제 — 대회마다 하나씩 차례로 */
export const COOK_THEMES: readonly CookTheme[] = [
  {
    id: 'warm',
    name: '속이 따뜻해지는 요리',
    hint: '국물이 있으면 좋겠어요. 한 숟갈에 어깨가 풀리는 걸로요.',
    dishes: [
      'seaweed_soup',
      'pumpkin_soup',
      'catfish_stew',
      'radish_soup',
      'clam_soup',
      'cabbage_soup',
      'pine_nut_porridge',
      'winter_hotpot',
      'crab_stew',
      'snail_soup',
      'mushroom_cream_soup',
      'camellia_tea',
    ],
  },
  {
    id: 'forest',
    name: '숲 내음 나는 요리',
    hint: '버섯이든 솔방울이든, 숲에서 온 것을 살려 주세요.',
    dishes: [
      'mushroom_saute',
      'mushroom_skewer',
      'mushroom_omelet',
      'mushroom_cream_soup',
      'pine_nut_porridge',
      'roasted_chestnut',
      'chestnut_potato',
      'veggie_pancake',
      'berry_juice',
      'dried_namul',
      'dried_mushroom',
    ],
  },
  {
    id: 'sweet',
    name: '달콤한 요리',
    hint: '마지막 한 입이 아쉬운 걸로 부탁해요.',
    dishes: [
      'berry_jam',
      'berry_juice',
      'watermelon_punch',
      'peach_juice',
      'apple_pie',
      'apple_jam',
      'fruit_punch',
      'strawberry_cake',
      'strawberry_milk',
      'roasted_sweet_potato',
    ],
  },
  {
    id: 'water',
    name: '물가에서 온 요리',
    hint: '강이든 바다든 물에서 난 것이 주인공이에요.',
    dishes: [
      'seaweed_soup',
      'grilled_fish',
      'catfish_stew',
      'clam_soup',
      'grilled_conch',
      'braised_fish',
      'crab_stew',
      'snail_soup',
      'grilled_shrimp',
      'lotus_braise',
      'dried_laver',
      'dried_octopus',
    ],
  },
  {
    id: 'grill',
    name: '불 맛 나는 요리',
    hint: '불에 바로 구운 것, 노릇한 자국이 있으면 더 좋아요.',
    dishes: [
      'baked_potato',
      'grilled_fish',
      'grilled_corn',
      'roasted_sweet_potato',
      'grilled_conch',
      'roasted_chestnut',
      'grilled_shrimp',
      'mushroom_skewer',
    ],
  },
  {
    id: 'dairy',
    name: '달걀과 우유가 든 요리',
    hint: '닭장이랑 외양간에 고맙다고 하는 날이에요.',
    dishes: [
      'steamed_egg',
      'egg_roll',
      'mushroom_omelet',
      'strawberry_cake',
      'spinach_quiche',
      'mushroom_cream_soup',
      'potato_gratin',
      'strawberry_milk',
      'cheese',
    ],
  },
];
const themeById = new Map(COOK_THEMES.map((t) => [t.id, t]));

/** 심사하는 주민과 좋아하는 주제 (모락은 여는 사람이라 심사하지 않음) */
export const COOK_JUDGES: Readonly<Record<string, readonly CookThemeId[]>> = {
  solip: ['forest'],
  mulgyeol: ['water'],
  bori: ['sweet', 'dairy'],
  neoul: ['warm', 'grill'],
};

const dayOfSeason = (absDay: number) => (absDay % DAYS_PER_SEASON) + 1;
const seasonNo = (absDay: number) => Math.floor(absDay / DAYS_PER_SEASON);

export const isCookoffDay = (absDay: number) =>
  COOKOFF_SEASONS.includes(SEASONS[seasonNo(absDay) % SEASONS.length]!) &&
  dayOfSeason(absDay) === COOKOFF_DAY;
export const cookoffOn = (absDay: number, hour: number) =>
  isCookoffDay(absDay) && hour >= COOKOFF_FROM && hour < COOKOFF_TO;
/** 그날 대회가 끝났는지 (정산할 때) */
export const cookoffOver = (day: number, today: number, hour: number) =>
  today > day || (today === day && hour >= COOKOFF_TO);
/** 이 날짜 이전(같은 날 포함) 가장 최근 대회 날 (한 해 안에서, 없으면 null) */
export function lastCookoffDay(absDay: number): number | null {
  for (let d = absDay; d >= 0 && d > absDay - DAYS_PER_SEASON * SEASONS.length; d--)
    if (isCookoffDay(d)) return d;
  return null;
}

/** 그 대회의 주제 (봄·겨울 차례로 여섯 주제가 한 번씩 돌아옴) */
export const cookTheme = (absDay: number): CookTheme =>
  COOK_THEMES[seasonNo(absDay) % COOK_THEMES.length]!;
/** 그 대회의 심사 셋 (넷 가운데 하나는 쉼) */
export function cookJudges(absDay: number): string[] {
  const all = Object.keys(COOK_JUDGES);
  // 대회는 한 해에 두 번 (봄 = 4k, 겨울 = 4k+3번째 계절) → 대회 번호로 쉬는 사람을 돌림
  const n = Math.floor(seasonNo(absDay) / 4) * 2 + (seasonNo(absDay) % 4 ? 1 : 0);
  return all.filter((_, i) => i !== n % all.length);
}

const recipeOf = (dish: string) =>
  RECIPES.find((r) => r.station === 'cook' && r.output.itemId === dish);

export interface CookScore {
  score: number;
  theme: boolean;
  /** 좋아한 심사 주민 */
  liked: string[];
}
/** 점수 (0~1000). same = 이미 같은 요리를 낸 다른 사람 수 */
export function cookScore(dish: string, absDay: number, same: number): CookScore {
  const theme = cookTheme(absDay).dishes.includes(dish);
  // 절임·말린 것처럼 요리법이 없는 음식은 3레벨 요리만큼
  const level = Math.min(6, recipeOf(dish)?.level ?? 3);
  const liked = cookJudges(absDay).filter((id) =>
    COOK_JUDGES[id]!.some((t) => themeById.get(t)!.dishes.includes(dish)),
  );
  const fresh = Math.max(0, 100 - 40 * same);
  return {
    score: (theme ? 400 : 0) + Math.round((level / 6) * 200) + liked.length * 100 + fresh,
    theme,
    liked,
  };
}

/** 심사 상 가까이인지 */
export function nearCookoff(tile: { x: number; y: number }): boolean {
  const { x, y, w } = COOKOFF_TABLE;
  const dx = Math.max(x - tile.x, 0, tile.x - (x + w - 1));
  return Math.max(dx, Math.abs(tile.y - y)) <= COOKOFF_REACH;
}

/** 도감에 남는 대회 기록 (그날 가장 좋은 한 접시) */
export type CookoffRecord = {
  day: number;
  score: number;
  dish: string;
  /** 이 기록을 낸 실제 시각 ms (같은 점수면 먼저 낸 사람이 앞) */
  at: number;
  /** 낸 때 숙련도 합이 COOKOFF_PRIZE_MIN_XP 이상 (상금 자격) */
  ok: boolean;
  /** 그날 낸 접시 수 */
  tries: number;
  /** 그날 낸 요리들 (서버를 다시 켜도 같은 요리의 새로움 점수가 그대로이게) */
  dishes?: string[];
};

export function cleanCookoff(raw: unknown): CookoffRecord | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);
  const [day, score, at, tries] = [int(r.day), int(r.score), int(r.at), int(r.tries)];
  if (day === null || score === null || at === null || score > COOKOFF_MAX) return undefined;
  if (typeof r.dish !== 'string') return undefined;
  const dishes = Array.isArray(r.dishes)
    ? r.dishes.filter((d): d is string => typeof d === 'string').slice(0, COOKOFF_TRIES)
    : [];
  return {
    day,
    score,
    dish: r.dish,
    at,
    ok: r.ok === true,
    tries: Math.max(1, Math.min(COOKOFF_TRIES, tries ?? 1)),
    ...(dishes.length ? { dishes } : {}),
  };
}

/** 그날 낸 요리들 (dishes가 없는 기록은 가장 좋은 접시만) */
export const cookoffDishes = (r: Pick<CookoffRecord, 'dish' | 'dishes'>): string[] =>
  r.dishes ?? [r.dish];

/** 낸 접시를 기록에 (그날 첫 접시거나 점수가 더 높을 때만 바뀌고, 낸 수는 늘 셈) */
export function recordCookoff(
  prev: CookoffRecord | undefined,
  day: number,
  dish: string,
  score: number,
  at: number,
  ok: boolean,
): { rec: CookoffRecord; improved: boolean } {
  const same = prev?.day === day ? prev : undefined;
  const tries = (same?.tries ?? 0) + 1;
  const dishes = [...new Set([...(same ? cookoffDishes(same) : []), dish])];
  if (same && score <= same.score) return { rec: { ...same, tries, dishes }, improved: false };
  return { rec: { day, score, dish, at, ok, tries, dishes }, improved: true };
}

export const cookoffPrize = (rank: number) => COOKOFF_PRIZES[rank - 1] ?? 0;

const dishName = (id: string) => itemById(id)?.name ?? id;

/** 모락의 편지 (rank 등, n명 참가, 내 점수, ok = 상금 자격) */
export function cookoffLetter(
  rank: number,
  n: number,
  score: number,
  dish: string,
  ok = true,
): string {
  const pts = derbyPoints(score);
  const prize = cookoffPrize(rank);
  const plate = dishName(dish);
  if (prize && !ok)
    return `오늘 요리 대회 ${rank}등이에요! ${plate}, ${pts}. 상금은 숙련도 합 ${COOKOFF_PRIZE_MIN_XP}부터라 이번엔 요리에 쓸 산딸기를 보내요. 다음 상에서 또 만나요.`;
  if (rank === 1)
    return `오늘 요리 대회 1등이에요! ${plate}, ${pts}. ${n}명의 접시 가운데 가장 먼저 비었어요. 제 식당에 걸어 두던 금빛 국자랑 상금 ${prize}G를 보내요. 국자는 이제 당신 거예요.`;
  if (prize)
    return `오늘 요리 대회 ${rank}등이에요! ${plate}, ${pts}. ${n}명 가운데 ${rank}등이에요. 상금 ${prize}G를 보내요. 심사하던 사람들이 자꾸 한 숟갈 더 달라던데, 들었어요?`;
  return `오늘 ${plate} 잘 먹었어요. ${pts}, ${n}명 가운데 ${rank}등이에요. 등수보다 빈 접시가 더 좋은 상이잖아요. 요리에 쓸 산딸기를 조금 넣어 보내요.`;
}

/** 대회가 시작될 때 모두에게 */
export const cookoffStartText = (absDay: number) =>
  `🍲 ${COOKOFF_NAME}가 시작됐어요! 오늘의 주제는 「${cookTheme(absDay).name}」. ${COOKOFF_TO}시까지 광장 심사 상에 요리를 내 주세요.`;
/** 대회가 끝났을 때 모두에게 */
export function cookoffEndedText(top: readonly DerbyEntry[], n: number): string {
  const first = top[0];
  if (!first || n === 0) return `🍲 ${COOKOFF_NAME}가 끝났어요. 다음 대회에서 만나요!`;
  return `🍲 ${COOKOFF_NAME}가 끝났어요! 1등은 ${first.name} (${derbyPoints(first.score)}). ${n}명이 솜씨를 냈어요. 결과는 모락이 편지로 보내요.`;
}

/** 요리를 냈을 때 알림 */
export function cookoffPlateText(
  dish: string,
  s: CookScore,
  best: number,
  rank: number,
  n: number,
  improved: boolean,
  left: number,
  nameOf: (id: string) => string,
): string {
  const why = [
    s.theme ? '주제에 딱 맞아요' : '주제와는 조금 달라요',
    ...(s.liked.length ? [`${s.liked.map(nameOf).join('·')} 마음에 쏙`] : []),
  ].join(', ');
  const more = left ? ` 오늘 ${left}접시 더 낼 수 있어요.` : '';
  return improved
    ? `🍲 ${dishName(dish)} ${derbyPoints(s.score)}! ${why}. 지금 ${rank}등 (${n}명).${more}`
    : `🍲 ${dishName(dish)} ${derbyPoints(s.score)}. ${why}. (내 기록 ${derbyPoints(best)}, ${rank}등)${more}`;
}

/** HUD 한 줄 (대회 날만, 없으면 null) */
export function cookoffHudLine(o: {
  absDay: number;
  hour: number;
  entries: readonly DerbyEntry[];
  me: string | undefined;
}): string | null {
  if (!isCookoffDay(o.absDay) || o.hour >= COOKOFF_TO || o.hour < 6) return null;
  const theme = cookTheme(o.absDay).name;
  if (o.hour < COOKOFF_FROM)
    return `🍲 오늘 ${COOKOFF_FROM}~${COOKOFF_TO}시 ${COOKOFF_NAME} · 주제 「${theme}」`;
  const ranked = derbyRanking(o.entries);
  const mine = ranked.find((e) => e.name === o.me);
  const first = ranked[0];
  const parts = [`🍲 ${COOKOFF_NAME} 「${theme}」`];
  parts.push(
    mine
      ? `나 ${derbyPoints(mine.score)} (${mine.rank}등/${ranked.length}명)`
      : '광장 심사 상에 요리를 내요',
  );
  if (first && first.name !== o.me) parts.push(`1등 ${first.name} ${derbyPoints(first.score)}`);
  return parts.join(' · ');
}
