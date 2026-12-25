// 외양간 (docs/GAME_DATA.md 47장): 섬에 외양간 하나를 짓고 소와 양을 키움. 여물을 먹은 소는 게임 엿새에 우유 하나, 양은 여드레에 양털 하나를 내고,
// 넷까지 모아 두므로 실제 이틀에 한 번 들러도 잃는 것이 없음. 돌보지 못해도 아프거나 떠나지 않음.
// 목공방에서 넓은 외양간(네 마리)으로 넓힘. 처음 하트 10이 된 소와 양이 저마다 선물을 하나씩 줌.
// 빗질하면 하트가 오르고(거른 만큼 한 번에 셋까지), 잠깐 뒤를 따라 걸음 (서버 rooms/features/barn.ts).
// 건물은 꾸미기 'barn' (decor.ts)이고, 동물·여물·모아 둔 것은 Character.barn (JSON) — 건물을 들고 다녀도 그대로.
// 닭장(coop.ts)과 달리 겨울에도 쉬지 않고 확률이 없어서, 지난 날 셈(advanceBarn)은 날짜만으로 정해짐
import { henTitleDone, type Coop } from './coop.ts';
import type { ItemDef } from './items.ts';
import { josa } from './josa.ts';
import { cleanPetName, PET_NAME_MAX } from './pet.ts';
import { filterBadWords, takeChars } from './social.ts';

export const MILK = 'milk';
export const WOOL = 'wool';
/** 양털 둘로 만드는 꾸미기 재료 (작업대) */
export const YARN = 'yarn';
export const FODDER = 'fodder';

/** 외양간 단계: 값은 그 단계로 짓는 값 */
export interface BarnLevel {
  name: string;
  /** 키울 수 있는 동물 */
  animals: number;
  gold: number;
  items: { itemId: string; quantity: number }[];
}
export const BARN_LEVELS: readonly BarnLevel[] = [
  {
    name: '작은 외양간',
    animals: 2,
    gold: 30_000,
    items: [
      { itemId: 'wood', quantity: 150 },
      { itemId: 'stone', quantity: 100 },
    ],
  },
  {
    name: '넓은 외양간',
    animals: 4,
    gold: 70_000,
    items: [
      { itemId: 'wood', quantity: 200 },
      { itemId: 'silver_bar', quantity: 5 },
    ],
  },
];
export const barnLevel = (b: Pick<Barn, 'level'>): BarnLevel =>
  BARN_LEVELS[b.level - 1] ?? BARN_LEVELS.at(-1)!;
/** 다음에 넓힐 단계 (가장 좋은 외양간이면 undefined) */
export const nextBarnLevel = (b: Pick<Barn, 'level'>): BarnLevel | undefined =>
  BARN_LEVELS[b.level];

/** 외양간을 지으려면 닭 한 마리와 이만큼 친해야 함 (둘을 한꺼번에 처음부터 돌보지 않게) */
export const BARN_HEN_HEARTS = 5;

/** 외양간에 사는 동물 */
export interface StockDef {
  /** 다 자란 이름 / 어린 이름 */
  name: string;
  young: string;
  /** 우는 소리 (이름을 읽을 수 없을 때의 이름으로도 씀) */
  cry: string;
  price: number;
  /** 얻는 것과 걸리는 날 */
  product: string;
  days: number;
  coats: readonly { id: string; name: string }[];
  /** 처음 하트 10이 된 이 동물이 주는 꾸미기 (한 사람에 한 번씩) */
  gift: string;
}
export const STOCK = {
  cow: {
    name: '소',
    young: '송아지',
    cry: '음매',
    price: 4000,
    product: MILK,
    days: 6,
    coats: [
      { id: 'spotted', name: '얼룩소' },
      { id: 'brown', name: '갈색 소' },
    ],
    gift: 'cow_bell',
  },
  sheep: {
    name: '양',
    young: '새끼 양',
    cry: '매애',
    price: 3000,
    product: WOOL,
    days: 8,
    coats: [
      { id: 'white', name: '흰 얼굴 양' },
      { id: 'black', name: '검은 얼굴 양' },
    ],
    gift: 'sheep_doll',
  },
} as const satisfies Record<string, StockDef>;
export type StockKind = keyof typeof STOCK;
export const isStockKind = (v: unknown): v is StockKind =>
  typeof v === 'string' && Object.hasOwn(STOCK, v);
export const stockDef = (kind: StockKind): StockDef => STOCK[kind];
export const isStockCoat = (kind: StockKind, v: unknown): v is string =>
  stockDef(kind).coats.some((c) => c.id === v);

/** 어린 동물이 다 자라는 날 수 (실제 20시간) */
export const YOUNG_DAYS = 10;
export const STOCK_MAX_HEARTS = 10;
/** 소든 양이든 처음 하트 10 선물을 받으면 얻는 칭호 */
export const BARN_TITLE = '목장지기';
/** 빗질 사이 이만큼 지날 때마다 하트 하나 (게임 날, 실제 12시간) */
export const BRUSH_DAYS = 6;
/** 오래 비웠어도 빗질 한 번에 오르는 하트 */
export const BRUSH_MAX_GAIN = 3;
/** 동물 하나가 모아 두는 수, 여물통에 쌓아 두는 몫 */
export const STOCK_KEEP = 4;
/** 여물 한 단·작물 하나 = 우유(양털) 몇 개 몫 */
export const FODDER_PORTIONS = 4;
/** 우유·양털 하나를 거둘 때 채집 XP */
export const MILK_XP = 4;
/** 빗질한 뒤 뒤를 따라 걷는 시간 */
export const STOCK_FOLLOW_MS = 20_000;
/** 하트 10이면 더 오래 */
export const STOCK_FRIEND_FOLLOW_MS = 40_000;
export const stockFollowMs = (a: Pick<Stock, 'hearts'>): number =>
  a.hearts >= STOCK_MAX_HEARTS ? STOCK_FRIEND_FOLLOW_MS : STOCK_FOLLOW_MS;

export interface Stock {
  id: number;
  kind: StockKind;
  coat: string;
  name: string;
  /** 데려온 게임 날짜 */
  born: number;
  hearts: number;
  /** 하트를 셈한 마지막 날 (-1이면 아직 빗질한 적 없음) */
  brushDay: number;
  /** 여물을 먹고 우유·양털이 되는 중 */
  fed: boolean;
  /** 먹은 뒤 지난 날 */
  prog: number;
  /** 모아 둔 우유·양털 */
  ready: number;
}

/** 저장 모양의 버전: 새 모양을 옛 서버가 읽고 줄여 적지 않게 (다르면 읽지 않고 그대로 둠) */
export const BARN_FORMAT = 1;
/** 선물을 받은 외양간(gifts)의 모양 — gifts를 모르는 옛 서버가 지우고 적어 선물을 또 받는 일이 없게 */
export const BARN_FORMAT_GIFT = 2;

export interface Barn {
  v: number;
  level: number;
  /** 여기까지 셈한 게임 날짜 */
  day: number;
  /** 여물통 (우유·양털 몇 개 몫) */
  feed: number;
  /** 다음 동물 번호 */
  next: number;
  animals: Stock[];
  /** 하트 10 선물을 받은 동물 종류 (동물을 보내도 남음 — 칭호). 못 받았으면 칸이 없음 */
  gifts?: StockKind[];
}

export const barnTitleDone = (b: Pick<Barn, 'gifts'> | null | undefined): boolean =>
  !!b?.gifts?.length;

export const newBarn = (today: number): Barn => ({
  v: BARN_FORMAT,
  level: 1,
  day: today,
  feed: 0,
  next: 1,
  animals: [],
});

/** 외양간을 지을 수 없는 까닭 (닭장·닭과의 하트). 하트 10 선물을 받았던 사람은 그 닭을 보냈어도 됨 */
export function barnLocked(coop: Coop | null | undefined): string | null {
  if (!coop) return '먼저 닭장을 짓고 닭과 친해져 보세요. 외양간은 그다음이에요.';
  if (henTitleDone(coop) || coop.hens.some((h) => h.hearts >= BARN_HEN_HEARTS)) return null;
  return `닭 한 마리와 하트 ${BARN_HEN_HEARTS}까지 친해지면 외양간을 지을 수 있어요.`;
}

export const stockGrown = (a: Pick<Stock, 'born'>, today: number) => today - a.born >= YOUNG_DAYS;
export const youngDaysLeft = (a: Pick<Stock, 'born'>, today: number) =>
  Math.max(0, YOUNG_DAYS - (today - a.born));
/** 다음 것이 나올 때까지 남은 날 (먹고 있지 않으면 null) */
export const stockDaysLeft = (a: Pick<Stock, 'kind' | 'fed' | 'prog'>): number | null =>
  a.fed ? Math.max(1, stockDef(a.kind).days - a.prog) : null;
/** 모아 둔 것 모두 */
export const barnReady = (b: Pick<Barn, 'animals'>) => b.animals.reduce((n, a) => n + a.ready, 0);
/** 여물통에 들어가는 몫 */
export const barnRoom = (b: Pick<Barn, 'animals'>) => b.animals.length * STOCK_KEEP;

/** DB 값 → 외양간 (모르는 모양이면 null) */
export function cleanBarn(raw: unknown): Barn | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Partial<Record<keyof Barn, unknown>>;
  const int = (v: unknown, lo: number, hi: number, or: number) =>
    Number.isSafeInteger(v) ? Math.max(lo, Math.min(hi, v as number)) : or;
  const MAX = Number.MAX_SAFE_INTEGER;
  if ((r.v !== BARN_FORMAT && r.v !== BARN_FORMAT_GIFT) || !Array.isArray(r.animals)) return null;
  if (!Number.isSafeInteger(r.level) || !Number.isSafeInteger(r.day)) return null;
  const level = r.level as number;
  // 새 버전이 적은 더 높은 단계·모르는 동물을 옛 서버가 지우고 적지 않게 (loadBarn이 undefined로 둠)
  if (level < 1 || level > BARN_LEVELS.length) return null;
  // 모르는 동물에게서 받은 선물도 지우지 않게
  const given = Array.isArray(r.gifts) ? (r.gifts as unknown[]) : [];
  if (!given.every(isStockKind)) return null;
  const gifts = [...new Set(given)];
  // 선물 기록이 깨졌으면 (v 2인데 비어 있음) 또 주지 않게 읽지 않음
  if ((r.v === BARN_FORMAT_GIFT) !== gifts.length > 0) return null;
  const animals: Stock[] = [];
  for (const a of r.animals as Partial<Record<keyof Stock, unknown>>[]) {
    if (!a || typeof a !== 'object' || !Number.isSafeInteger(a.id)) continue;
    if (!isStockKind(a.kind)) return null;
    if (animals.some((x) => x.id === a.id)) continue;
    const def = stockDef(a.kind);
    animals.push({
      id: a.id as number,
      kind: a.kind,
      coat: isStockCoat(a.kind, a.coat) ? a.coat : def.coats[0]!.id,
      name: takeChars(filterBadWords(cleanPetName(a.name)), PET_NAME_MAX) || def.cry,
      born: int(a.born, 0, MAX, 0),
      hearts: int(a.hearts, 0, STOCK_MAX_HEARTS, 0),
      brushDay: int(a.brushDay, -1, MAX, -1),
      fed: a.fed === true,
      prog: a.fed === true ? int(a.prog, 0, def.days - 1, 0) : 0,
      ready: int(a.ready, 0, STOCK_KEEP, 0),
    });
  }
  const most = BARN_LEVELS[level - 1]!.animals;
  return {
    v: gifts.length ? BARN_FORMAT_GIFT : BARN_FORMAT,
    level,
    day: Math.max(0, r.day as number),
    feed: int(r.feed, 0, most * STOCK_KEEP + FODDER_PORTIONS, 0),
    next: Math.max(int(r.next, 1, MAX, 1), ...animals.map((a) => a.id + 1)),
    animals: animals.slice(0, most),
    ...(gifts.length ? { gifts } : {}),
  };
}

/** 저장된 값 → 경제의 barn: 없으면 null, 읽을 수 없는 모양이면 undefined (저장하지 않음 — 새 버전의 값을 지우지 않게) */
export const loadBarn = (raw: unknown): Barn | null | undefined =>
  raw === null || raw === undefined ? null : (cleanBarn(raw) ?? undefined);

/** 배고픈 동물이 먹기 시작함: 다 자랐고 여물이 있고 더 모아 둘 자리가 있을 때만 (자리가 없으면 여물도 줄지 않음) */
function startMeals(b: Barn, today: number): Barn {
  let { feed } = b;
  const animals = b.animals.map((a): Stock => {
    if (a.fed || feed <= 0 || a.ready >= STOCK_KEEP || !stockGrown(a, today)) return a;
    feed--;
    return { ...a, fed: true, prog: 0 };
  });
  return { ...b, feed, animals };
}

/** 오늘까지 지난 날을 셈함 (바뀐 것이 없으면 같은 객체) */
export function advanceBarn(barn: Barn, today: number): Barn {
  if (today <= barn.day) return barn;
  let b = barn;
  for (let d = barn.day + 1; d <= today; d++) {
    const animals = b.animals.map((a): Stock => {
      if (!a.fed) return a;
      if (a.prog + 1 < stockDef(a.kind).days) return { ...a, prog: a.prog + 1 };
      return { ...a, fed: false, prog: 0, ready: a.ready + 1 };
    });
    b = startMeals({ ...b, animals }, d);
    // 먹는 동물도 자랄 어린 동물도 없으면 그 뒤로는 달라지지 않음
    if (b.animals.every((a) => !a.fed && stockGrown(a, d))) break;
  }
  return { ...b, day: today };
}

/** 동물을 더 데려올 수 없는 까닭 */
export const stockProblem = (b: Barn): string | null =>
  b.animals.length >= barnLevel(b).animals
    ? `${barnLevel(b).name}에는 ${barnLevel(b).animals}마리까지 살 수 있어요.`
    : null;

export const addStock = (
  b: Barn,
  kind: StockKind,
  name: string,
  coat: string,
  today: number,
): Barn => ({
  ...b,
  next: b.next + 1,
  animals: [
    ...b.animals,
    {
      id: b.next,
      kind,
      coat,
      name,
      born: today,
      hearts: 0,
      brushDay: -1,
      fed: false,
      prog: 0,
      ready: 0,
    },
  ],
});

/** 이웃 농장에 보냄 (모아 둔 것은 먼저 거둬야 — 부른 쪽이 봄). 여물통은 그대로 */
export const sendStock = (b: Barn, id: number): Barn => ({
  ...b,
  animals: b.animals.filter((a) => a.id !== id),
});

/** 여물통에 넣을 수 있는 것: 여물이거나 아무 작물 (반짝 작물은 아까우니 빼고) */
export const isFodder = (item: Pick<ItemDef, 'id' | 'kind' | 'star'> | undefined): boolean =>
  item?.id === FODDER || (item?.kind === 'crop' && !item.star);

/** 지금 넣을 수 있는 단(작물) 수 */
export const fodderRoom = (b: Barn): number =>
  Math.max(0, Math.ceil((barnRoom(b) - b.feed) / FODDER_PORTIONS));

/** 여물통에 넣음: 가진 수에서 들어가는 만큼 (n = 쓴 수). 배고픈 동물은 바로 먹기 시작 */
export function addFodder(b: Barn, have: number, today: number): { barn: Barn; n: number } {
  const n = Math.min(have, fodderRoom(b));
  if (n <= 0) return { barn: b, n: 0 };
  return { barn: startMeals({ ...b, feed: b.feed + n * FODDER_PORTIONS }, today), n };
}

/** 모아 둔 것: 물건 id → 수 */
export function barnYield(b: Pick<Barn, 'animals'>): [string, number][] {
  const got = new Map<string, number>();
  for (const a of b.animals)
    if (a.ready) {
      const id = stockDef(a.kind).product;
      got.set(id, (got.get(id) ?? 0) + a.ready);
    }
  return [...got];
}

/** 모두 거둠 (물건은 부른 쪽이 가방에). 자리가 나서 기다리던 동물이 먹기 시작함 */
export const takeBarn = (b: Barn, today: number): Barn =>
  startMeals({ ...b, animals: b.animals.map((a) => (a.ready ? { ...a, ready: 0 } : a)) }, today);

/** 지금 빗질하면 오르는 하트: 처음은 하나, 그 뒤로는 BRUSH_DAYS마다 하나씩 (한 번에 BRUSH_MAX_GAIN까지) */
export function brushGain(a: Pick<Stock, 'hearts' | 'brushDay'>, today: number): number {
  const due =
    a.brushDay < 0
      ? 1
      : Math.min(BRUSH_MAX_GAIN, Math.max(0, Math.floor((today - a.brushDay) / BRUSH_DAYS)));
  return Math.min(due, STOCK_MAX_HEARTS - a.hearts);
}

/**
 * 주인이 빗질함. 하트가 오를 때도 선물을 줄 때도 아니면 null (반응만).
 * gained = 오른 하트, reward = 이 종류에서 처음 하트 10이 된 친구의 선물 (이미 하트 10인데 아직 못 받았어도)
 */
export function brushStock(
  b: Barn,
  id: number,
  today: number,
): { barn: Barn; animal: Stock; gained: number; reward: string | null } | null {
  const a = b.animals.find((x) => x.id === id);
  const gained = a ? brushGain(a, today) : 0;
  if (!a) return null;
  const gives = a.hearts + gained >= STOCK_MAX_HEARTS && !b.gifts?.includes(a.kind);
  if (gained <= 0 && !gives) return null;
  const waited = a.brushDay < 0 ? 0 : today - a.brushDay;
  // 셋을 다 받을 만큼 비웠으면 오늘부터, 아니면 남은 날을 이어서 (조금 일찍 와도 손해가 없게)
  const brushDay =
    a.brushDay < 0 || waited >= BRUSH_DAYS * BRUSH_MAX_GAIN
      ? today
      : a.brushDay + Math.floor(waited / BRUSH_DAYS) * BRUSH_DAYS;
  const animal: Stock = gained > 0 ? { ...a, hearts: a.hearts + gained, brushDay } : a;
  return {
    barn: {
      ...b,
      animals: b.animals.map((x) => (x.id === id ? animal : x)),
      ...(gives ? { v: BARN_FORMAT_GIFT, gifts: [...(b.gifts ?? []), a.kind] } : {}),
    },
    animal,
    gained,
    reward: gives ? stockDef(a.kind).gift : null,
  };
}

/** 하트가 이 수를 넘었을 때 한 마디 (없으면 null) */
export function stockHeartNews(a: Pick<Stock, 'name' | 'hearts'>, before: number): string | null {
  const passed = (n: number) => before < n && a.hearts >= n;
  if (passed(STOCK_MAX_HEARTS))
    return `${a.name}${josa(a.name, '와')} 둘도 없는 친구가 됐어요! 이제 꽃 화관을 쓰고, 빗질하면 더 오래 따라와요.`;
  if (passed(5)) return `${a.name}${josa(a.name, '이')} 멀리서도 알아보고 귀를 쫑긋해요.`;
  return null;
}

// ── 섬에서 보이는 모습 (Spawn: kind 'livestock') ───────────

/** Spawn.item: "종류:털빛:어린(0)·다 자란(1):이름" */
export const stockLook = (a: Stock, today: number) =>
  `${a.kind}:${a.coat}:${stockGrown(a, today) ? 1 : 0}:${a.name}`;
