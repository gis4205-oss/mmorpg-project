// 닭장 (docs/GAME_DATA.md 40장): 섬에 닭장 하나를 짓고 닭을 키움. 모이를 먹은 닭이 게임 사흘에 알 하나를 낳고,
// 쓰다듬으면 하트가 올라 큰 알이 가끔 나옴. 돌보지 못해도 아프거나 떠나지 않음 — 그동안 알이 없을 뿐.
// 건물은 꾸미기 'coop' (decor.ts, 놓기·옮기기·거두기)이고, 닭·모이·알은 Character.coop (JSON) — 건물을 들고 다녀도 그대로.
// 목공방에서 넓은 닭장(네 마리)·포근한 닭장(여섯 마리, 겨울에도 사흘)으로 넓힘. 처음 하트 10이 된 닭이 깃털을 줌.
// 날이 지난 셈(advanceCoop)은 정해진 값으로만 굴려서(hash01), 언제 어느 룸에서 셈해도 결과가 같음
import { josa } from './josa.ts';
import { hash01 } from './kingCrop.ts';
import type { ItemDef } from './items.ts';
import { cleanPetName, PET_NAME_MAX } from './pet.ts';
import { filterBadWords, takeChars } from './social.ts';
import { seasonOfDay, type Weather } from './weather.ts';

export const EGG = 'egg';
export const BIG_EGG = 'big_egg';
export const HEN_FEED = 'hen_feed';

/** 닭장 단계: 값은 그 단계로 짓는·넓히는 값 */
export interface CoopLevel {
  name: string;
  /** 키울 수 있는 닭 */
  hens: number;
  gold: number;
  items: { itemId: string; quantity: number }[];
  /** 겨울에도 사흘에 하나 */
  warm: boolean;
}
export const COOP_LEVELS: readonly CoopLevel[] = [
  {
    name: '작은 닭장',
    hens: 2,
    gold: 5000,
    items: [
      { itemId: 'wood', quantity: 60 },
      { itemId: 'stone', quantity: 40 },
    ],
    warm: false,
  },
  {
    name: '넓은 닭장',
    hens: 4,
    gold: 12_000,
    items: [
      { itemId: 'wood', quantity: 100 },
      { itemId: 'iron_bar', quantity: 2 },
    ],
    warm: false,
  },
  {
    name: '포근한 닭장',
    hens: 6,
    gold: 25_000,
    items: [
      { itemId: 'wood', quantity: 150 },
      { itemId: 'silver_bar', quantity: 3 },
    ],
    warm: true,
  },
];
export const coopLevel = (c: Pick<Coop, 'level'>): CoopLevel =>
  COOP_LEVELS[c.level - 1] ?? COOP_LEVELS.at(-1)!;
/** 다음에 넓힐 단계 (가장 좋은 닭장이면 undefined) */
export const nextCoopLevel = (c: Pick<Coop, 'level'>): CoopLevel | undefined =>
  COOP_LEVELS[c.level];

export const HEN_COATS = [
  { id: 'white', name: '흰 닭' },
  { id: 'brown', name: '갈색 닭' },
  { id: 'spotted', name: '점박이 닭' },
] as const;
export type HenCoat = (typeof HEN_COATS)[number]['id'];
export const isHenCoat = (v: unknown): v is HenCoat => HEN_COATS.some((c) => c.id === v);

/** 병아리 값 */
export const CHICK_PRICE = 800;
/** 병아리가 닭이 되는 날 수 */
export const CHICK_DAYS = 5;
export const HEN_MAX_HEARTS = 10;
/** 처음으로 하트 10이 된 닭이 주는 꾸미기와 칭호 (한 번) */
export const HEN_GIFT_ITEM = 'feather_stand';
export const HEN_TITLE = '닭장지기';
/** 쓰다듬어 하트가 오르는 간격 (게임 날, 실제 6시간) */
export const HEN_PAT_DAYS = 3;
/** 알 하나에 드는 날 (겨울에는 두 배) */
export const EGG_DAYS = 3;
/** 닭 한 마리가 둥지·모이통에 쌓아 두는 몫: 알 넷 = 실제 하루 */
export const EGGS_PER_HEN = 4;
/** 모이 한 봉지·작물 하나 = 알 몇 개 몫 */
export const FEED_PORTIONS = 4;
/** 알 하나를 거둘 때 채집 XP */
export const EGG_XP = 2;
/** 하트가 이만큼이면 큰 알이 나올 확률 */
export const BIG_EGG_CHANCE: readonly (readonly [number, number])[] = [
  [10, 0.3],
  [6, 0.2],
  [3, 0.1],
];
/** 작물을 먹고 낳은 알이면 더해지는 확률 */
export const CROP_BIG_BONUS = 0.1;

/** 닭이 지금 먹고 있는 것 */
export const MEAL = { none: 0, feed: 1, crop: 2 } as const;
type Meal = (typeof MEAL)[keyof typeof MEAL];

export interface Hen {
  id: number;
  name: string;
  coat: HenCoat;
  /** 데려온 게임 날짜 */
  born: number;
  hearts: number;
  /** 하트가 오른 마지막 날 (-1이면 아직) */
  patDay: number;
  meal: Meal;
  /** 알이 될 때까지 (하루 2, 겨울 1 — EGG_DAYS × 2면 알) */
  prog: number;
}

/** 저장 모양의 버전: 새 모양을 옛 서버가 읽고 줄여 적지 않게 (다르면 읽지 않고 그대로 둠) */
export const COOP_FORMAT = 1;
/** 선물을 받은 닭장(friend)의 모양 — friend를 모르는 옛 서버가 지우고 적어 선물을 또 받는 일이 없게 */
export const COOP_FORMAT_FRIEND = 2;

export interface Coop {
  v: number;
  level: number;
  /** 여기까지 셈한 게임 날짜 */
  day: number;
  /** 모이통: 가게 모이·작물 (알 몇 개 몫) */
  feed: number;
  crop: number;
  /** 둥지에 있는 알 */
  eggs: number;
  bigs: number;
  /** 다음 닭 번호 */
  next: number;
  hens: Hen[];
  /** 하트 10 선물을 받았음 (닭을 보내도 남음 — 칭호). 못 받았으면 칸이 없음 */
  friend?: boolean;
}

export const henTitleDone = (c: Pick<Coop, 'friend'> | null | undefined): boolean => !!c?.friend;

export const newCoop = (today: number): Coop => ({
  v: COOP_FORMAT,
  level: 1,
  day: today,
  feed: 0,
  crop: 0,
  eggs: 0,
  bigs: 0,
  next: 1,
  hens: [],
});

export const henGrown = (h: Pick<Hen, 'born'>, today: number) => today - h.born >= CHICK_DAYS;
export const chickDaysLeft = (h: Pick<Hen, 'born'>, today: number) =>
  Math.max(0, CHICK_DAYS - (today - h.born));
export const eggCount = (c: Pick<Coop, 'eggs' | 'bigs'>) => c.eggs + c.bigs;
/** 둥지·모이통에 들어가는 수 (알 몇 개 몫) */
export const coopRoom = (c: Pick<Coop, 'hens'>) => c.hens.length * EGGS_PER_HEN;
export const feedLeft = (c: Pick<Coop, 'feed' | 'crop'>) => c.feed + c.crop;

/** DB 값 → 닭장 (모르는 모양이면 null) */
export function cleanCoop(raw: unknown): Coop | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Partial<Record<keyof Coop, unknown>>;
  const int = (v: unknown, lo: number, hi: number, or: number) =>
    Number.isSafeInteger(v) ? Math.max(lo, Math.min(hi, v as number)) : or;
  if (r.v !== COOP_FORMAT && r.v !== COOP_FORMAT_FRIEND) return null;
  if (!Number.isSafeInteger(r.level) || (r.level as number) < 1) return null;
  // 새 버전이 적은 더 높은 단계를 옛 서버가 낮춰 적지 않게 (loadCoop이 undefined로 둠)
  if ((r.level as number) > COOP_LEVELS.length || !Number.isSafeInteger(r.day)) return null;
  if (!Array.isArray(r.hens)) return null;
  const level = r.level as number;
  const day = Math.max(0, r.day as number);
  const hens: Hen[] = [];
  for (const h of r.hens as Partial<Record<keyof Hen, unknown>>[]) {
    if (!h || typeof h !== 'object' || !Number.isSafeInteger(h.id)) continue;
    if (hens.some((x) => x.id === h.id)) continue;
    const coat = isHenCoat(h.coat) ? h.coat : HEN_COATS[0].id;
    hens.push({
      id: h.id as number,
      name: takeChars(filterBadWords(cleanPetName(h.name)), PET_NAME_MAX) || '꼬꼬',
      coat,
      born: int(h.born, 0, Number.MAX_SAFE_INTEGER, 0),
      hearts: int(h.hearts, 0, HEN_MAX_HEARTS, 0),
      patDay: int(h.patDay, -1, Number.MAX_SAFE_INTEGER, -1),
      meal: int(h.meal, 0, 2, 0) as Meal,
      prog: int(h.prog, 0, EGG_DAYS * 2, 0),
    });
  }
  const kept = hens.slice(0, COOP_LEVELS[level - 1]!.hens);
  const most = COOP_LEVELS[level - 1]!.hens * EGGS_PER_HEN + FEED_PORTIONS;
  const friend = r.friend === true;
  return {
    v: friend ? COOP_FORMAT_FRIEND : COOP_FORMAT,
    level,
    day,
    feed: int(r.feed, 0, most, 0),
    crop: int(r.crop, 0, most, 0),
    eggs: int(r.eggs, 0, most, 0),
    bigs: int(r.bigs, 0, most, 0),
    next: Math.max(int(r.next, 1, Number.MAX_SAFE_INTEGER, 1), ...hens.map((h) => h.id + 1)),
    hens: kept,
    ...(friend ? { friend: true } : {}),
  };
}

/** 저장된 값 → 경제의 coop: 없으면 null, 읽을 수 없는 모양이면 undefined (저장하지 않음 — 새 버전의 값을 지우지 않게) */
export const loadCoop = (raw: unknown): Coop | null | undefined =>
  raw === null || raw === undefined ? null : (cleanCoop(raw) ?? undefined);

/** 배고픈 닭이 먹기 시작함: 모이가 있고 둥지에 자리가 있을 때만 (알을 못 놓을 모이는 줄지 않음). 작물부터 */
function startMeals(c: Coop, today: number): Coop {
  let { feed, crop } = c;
  // 둥지에 더 놓을 수 있는 알 (이미 먹고 있는 닭의 몫은 빼 둠)
  let free = coopRoom(c) - eggCount(c) - c.hens.filter((h) => h.meal).length;
  const hens = c.hens.map((h): Hen => {
    if (h.meal || free <= 0 || feed + crop <= 0 || !henGrown(h, today)) return h;
    free--;
    const meal = crop > 0 ? MEAL.crop : MEAL.feed;
    if (meal === MEAL.crop) crop--;
    else feed--;
    return { ...h, meal, prog: 0 };
  });
  return { ...c, feed, crop, hens };
}

export const bigEggChance = (h: Pick<Hen, 'hearts' | 'meal'>) =>
  (BIG_EGG_CHANCE.find(([hearts]) => h.hearts >= hearts)?.[1] ?? 0) +
  (h.meal === MEAL.crop ? CROP_BIG_BONUS : 0);

/** 오늘까지 지난 날을 셈함 (바뀐 것이 없으면 같은 객체). seed = 캐릭터 id */
export function advanceCoop(coop: Coop, today: number, seed: string): Coop {
  if (today <= coop.day) return coop;
  let c = coop;
  for (let d = coop.day + 1; d <= today; d++) {
    const step = seasonOfDay(d) === 'winter' && !coopLevel(c).warm ? 1 : 2;
    let { eggs, bigs } = c;
    const hens = c.hens.map((h): Hen => {
      if (!h.meal) return h;
      if (h.prog + step < EGG_DAYS * 2) return { ...h, prog: h.prog + step };
      if (hash01(`egg|${seed}|${h.id}|${d}`) < bigEggChance(h)) bigs++;
      else eggs++;
      return { ...h, meal: MEAL.none, prog: 0 };
    });
    c = startMeals({ ...c, eggs, bigs, hens }, d);
    // 먹는 닭도 자랄 병아리도 없으면 (모이가 없거나 둥지가 참) 그 뒤로는 달라지지 않음
    if (c.hens.every((h) => !h.meal && henGrown(h, d))) break;
  }
  return { ...c, day: today };
}

/** 병아리를 데려올 수 없는 이유 */
export const chickProblem = (c: Coop): string | null =>
  c.hens.length >= coopLevel(c).hens
    ? `${coopLevel(c).name}에는 ${coopLevel(c).hens}마리까지 살 수 있어요.`
    : null;

export const addChick = (c: Coop, name: string, coat: HenCoat, today: number): Coop => ({
  ...c,
  next: c.next + 1,
  hens: [
    ...c.hens,
    { id: c.next, name, coat, born: today, hearts: 0, patDay: -1, meal: MEAL.none, prog: 0 },
  ],
});

/** 닭을 이웃 농장에 보냄 (둥지의 알·모이는 그대로) */
export const sendHen = (c: Coop, id: number): Coop => ({
  ...c,
  hens: c.hens.filter((h) => h.id !== id),
});

/** 모이통에 넣을 수 있는 것: 가게 모이이거나 아무 작물 (반짝 작물은 아까우니 빼고) */
export const feedKind = (
  item: Pick<ItemDef, 'id' | 'kind' | 'star'> | undefined,
): 'feed' | 'crop' | null =>
  item?.id === HEN_FEED ? 'feed' : item?.kind === 'crop' && !item.star ? 'crop' : null;

/** 지금 넣을 수 있는 봉지(작물) 수 */
export const feedRoom = (c: Coop): number =>
  Math.max(0, Math.ceil((coopRoom(c) - feedLeft(c)) / FEED_PORTIONS));

/** 모이통에 넣음: 가진 수에서 들어가는 만큼 (n = 쓴 수). 배고픈 닭은 바로 먹기 시작 */
export function addFeed(
  c: Coop,
  kind: 'feed' | 'crop',
  have: number,
  today: number,
): { coop: Coop; n: number } {
  const n = Math.min(have, feedRoom(c));
  if (n <= 0) return { coop: c, n: 0 };
  return { coop: startMeals({ ...c, [kind]: c[kind] + n * FEED_PORTIONS }, today), n };
}

/** 둥지를 비움 (알은 부른 쪽이 가방에). 자리가 나서 기다리던 닭이 먹기 시작함 */
export const takeEggs = (c: Coop, today: number): Coop =>
  startMeals({ ...c, eggs: 0, bigs: 0 }, today);

/**
 * 주인이 쓰다듬음. 하트가 오를 때도 선물을 줄 때도 아니면 null (반응만).
 * gained = 하트가 오름, reward = 첫 단짝의 선물 (이미 하트 10인 닭이 있는데 아직 못 받았어도)
 */
export function patHen(
  c: Coop,
  id: number,
  today: number,
): { coop: Coop; hen: Hen; gained: boolean; reward: boolean } | null {
  const h = c.hens.find((x) => x.id === id);
  if (!h) return null;
  const gained = h.hearts < HEN_MAX_HEARTS && (h.patDay < 0 || today - h.patDay >= HEN_PAT_DAYS);
  const hen: Hen = gained ? { ...h, hearts: h.hearts + 1, patDay: today } : h;
  const reward = hen.hearts >= HEN_MAX_HEARTS && !c.friend;
  if (!gained && !reward) return null;
  const hens = c.hens.map((x) => (x.id === id ? hen : x));
  const gift = reward ? { v: COOP_FORMAT_FRIEND, friend: true } : {};
  return { coop: { ...c, hens, ...gift }, hen, gained, reward };
}

/** 하트가 이 수가 됐을 때 달라지는 것 (없으면 null) */
export const henHeartNews = (h: Pick<Hen, 'name' | 'hearts'>): string | null =>
  BIG_EGG_CHANCE.some(([hearts]) => hearts === h.hearts)
    ? h.hearts >= HEN_MAX_HEARTS
      ? `${h.name}${josa(h.name, '와')} 둘도 없는 친구가 됐어요! 큰 알이 더 자주 나와요.`
      : `${h.name}${josa(h.name, '이')} 큰 알을 ${h.hearts === 3 ? '가끔' : '더 자주'} 낳아 줄 것 같아요.`
    : null;

// ── 섬에서 보이는 모습 (Spawn: kind 'hen') ─────────────────

/** Spawn.item: "털빛:병아리(0)·닭(1):이름" */
export const henLook = (h: Hen, today: number) =>
  `${h.coat}:${henGrown(h, today) ? 1 : 0}:${h.name}`;
/** 밖에서 노는 때: 아침 6시~저녁 8시, 비·눈이 오지 않을 때 */
export const hensOutside = (hour: number, weather: Weather | string) =>
  hour >= 6 && hour < 20 && weather !== 'rain' && weather !== 'snow';
