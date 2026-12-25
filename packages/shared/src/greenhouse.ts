// 유리 온실 (docs/GAME_DATA.md 42장): 섬에 온실 하나를 짓고 어느 계절 작물이든 키움. 계절이 바뀌어도 시들지 않음.
// 물통을 채워 두면 게임 열이틀(실제 하루)을 저절로 자라고, 물이 떨어지면 멈출 뿐 잃는 것은 없음.
// 희귀 씨앗·비료·반짝·왕 작물·2개 나오기는 없음 (밭을 돌보는 재미를 남기고, 돈벌이가 커지지 않게).
// 넓은 온실부터는 온실에서만 열리는 과일나무 화분(귤·레몬)을 골드로 들임 — 심는 자리 하나를 쓰고, 뽑을 때까지 계속 열림
// 건물은 꾸미기 'greenhouse' (decor.ts, 놓기·옮기기·거두기)이고, 심은 것은 Character.greenhouse (JSON) — 건물을 들고 다녀도 그대로
import { cropById, type Crop } from './data/crops.ts';
import { type ItemDef } from './items.ts';
import { CROP_ID_RENAMES, renameItemId } from './saveData.ts';

/** 온실 단계: 값은 그 단계로 짓는·넓히는 값 (순서가 곧 저장된 level) */
export interface GreenhouseLevel {
  name: string;
  /** 심는 자리 */
  beds: number;
  /** 과일나무 화분을 들일 수 있음 */
  pots: boolean;
  gold: number;
  items: { itemId: string; quantity: number }[];
}
export const GREENHOUSE_LEVELS: readonly GreenhouseLevel[] = [
  {
    name: '작은 온실',
    beds: 6,
    pots: false,
    gold: 40_000,
    items: [
      { itemId: 'wood', quantity: 100 },
      { itemId: 'iron_bar', quantity: 5 },
    ],
  },
  {
    name: '넓은 온실',
    beds: 12,
    pots: true,
    gold: 80_000,
    items: [
      { itemId: 'wood', quantity: 150 },
      { itemId: 'silver_bar', quantity: 5 },
    ],
  },
  {
    name: '별빛 온실',
    beds: 20,
    pots: true,
    gold: 150_000,
    items: [
      { itemId: 'moon_bar', quantity: 5 },
      { itemId: 'crystal', quantity: 10 },
    ],
  },
];
export const greenhouseLevel = (g: Pick<Greenhouse, 'level'>): GreenhouseLevel =>
  GREENHOUSE_LEVELS[g.level - 1] ?? GREENHOUSE_LEVELS.at(-1)!;
/** 다음 단계 (가장 좋은 온실이면 undefined) */
export const nextGreenhouseLevel = (g: Pick<Greenhouse, 'level'>): GreenhouseLevel | undefined =>
  GREENHOUSE_LEVELS[g.level];

/** 가장 좋은 온실을 지은 사람의 칭호 */
export const GREENHOUSE_TITLE = '별빛 온실지기';
export const greenhouseTitleDone = (g: Pick<Greenhouse, 'level'> | null | undefined): boolean =>
  !!g && g.level >= GREENHOUSE_LEVELS.length;

/** 온실에서 자라는 것 하나 (작물이나 과일나무) */
export type GreenhousePlant = Pick<Crop, 'id' | 'name' | 'growDays' | 'regrowDays' | 'xp'>;

/** 온실에서만 자라는 과일나무 화분: id = 열리는 과일 (items.ts). 벌이는 그 자리에 딸기를 심었을 때보다 적음 */
export interface GreenhousePot extends GreenhousePlant {
  /** 화분 이름 */
  pot: string;
  price: number;
}
export const GREENHOUSE_POTS: readonly GreenhousePot[] = [
  {
    id: 'tangerine',
    name: '귤',
    pot: '귤나무 화분',
    price: 2_000,
    growDays: 8,
    regrowDays: 4,
    xp: 6,
  },
  {
    id: 'lemon',
    name: '레몬',
    pot: '레몬나무 화분',
    price: 2_500,
    growDays: 10,
    regrowDays: 5,
    xp: 8,
  },
];
export const greenhousePot = (id: unknown): GreenhousePot | undefined =>
  GREENHOUSE_POTS.find((p) => p.id === id);
export const greenhousePlant = (id: string | null | undefined): GreenhousePlant | undefined =>
  cropById(id) ?? greenhousePot(id);

/** 물통을 가득 채우면 가는 날 (게임 열이틀 = 실제 하루) */
export const GREENHOUSE_WATER_DAYS = 12;

export interface GreenhouseBed {
  /** 심은 작물 id (null = 빈 자리) */
  crop: string | null;
  /** 지금까지 자란 날 수 */
  growth: number;
}

/** 저장 모양의 버전: 새 모양을 옛 서버가 읽고 줄여 적지 않게 (다르면 읽지 않고 그대로 둠) */
export const GREENHOUSE_FORMAT = 1;

export interface Greenhouse {
  v: number;
  level: number;
  /** 여기까지 셈한 게임 날짜 */
  day: number;
  /** 물통에 남은 날 (자라는 것이 있는 날만 줄어듦) */
  water: number;
  beds: GreenhouseBed[];
}

const bare = (n: number): GreenhouseBed[] =>
  Array.from({ length: n }, () => ({ crop: null, growth: 0 }));

export const newGreenhouse = (today: number): Greenhouse => ({
  v: GREENHOUSE_FORMAT,
  level: 1,
  day: today,
  water: GREENHOUSE_WATER_DAYS,
  beds: bare(GREENHOUSE_LEVELS[0]!.beds),
});

/** 한 단계 넓힘: 심은 것은 그 자리 그대로, 새 자리는 비어 있음 */
export function widenGreenhouse(g: Greenhouse): Greenhouse {
  const next = nextGreenhouseLevel(g);
  if (!next) return g;
  return { ...g, level: g.level + 1, beds: [...g.beds, ...bare(next.beds - g.beds.length)] };
}

/** DB 값 → 온실 (모르는 모양이면 null) */
export function cleanGreenhouse(raw: unknown): Greenhouse | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Partial<Record<keyof Greenhouse, unknown>>;
  if (r.v !== GREENHOUSE_FORMAT || !Array.isArray(r.beds)) return null;
  if (!Number.isSafeInteger(r.level) || !Number.isSafeInteger(r.day)) return null;
  // 새 버전이 적은 더 높은 단계를 옛 서버가 낮춰 적지 않게 (loadGreenhouse가 undefined로 둠)
  const level = r.level as number;
  if (level < 1 || level > GREENHOUSE_LEVELS.length) return null;
  const saved = r.beds as (Partial<GreenhouseBed> | null)[];
  const beds = Array.from({ length: GREENHOUSE_LEVELS[level - 1]!.beds }, (_, i) => {
    const b = saved[i];
    const id = typeof b?.crop === 'string' ? renameItemId(b.crop, CROP_ID_RENAMES) : null;
    const crop = greenhousePlant(id);
    if (!crop) return { crop: null, growth: 0 };
    const growth = Number.isSafeInteger(b!.growth) ? (b!.growth as number) : 0;
    return { crop: crop.id, growth: Math.max(0, Math.min(crop.growDays, growth)) };
  });
  const water = Number.isSafeInteger(r.water) ? (r.water as number) : 0;
  return {
    v: GREENHOUSE_FORMAT,
    level,
    day: Math.max(0, r.day as number),
    water: Math.max(0, Math.min(GREENHOUSE_WATER_DAYS, water)),
    beds,
  };
}

/** 저장된 값 → 경제의 greenhouse: 없으면 null, 읽을 수 없는 모양이면 undefined (저장하지 않음 — 새 버전의 값을 지우지 않게) */
export const loadGreenhouse = (raw: unknown): Greenhouse | null | undefined =>
  raw === null || raw === undefined ? null : (cleanGreenhouse(raw) ?? undefined);

export const bedRipe = (b: GreenhouseBed): boolean => {
  const crop = greenhousePlant(b.crop);
  return !!crop && b.growth >= crop.growDays;
};
const bedGrows = (b: GreenhouseBed): boolean => !!b.crop && !bedRipe(b);
/** 다 자랄 때까지 남은 날 (빈 자리면 0) */
export const bedDaysLeft = (b: GreenhouseBed): number =>
  Math.max(0, (greenhousePlant(b.crop)?.growDays ?? 0) - b.growth);
export const emptyBeds = (g: Pick<Greenhouse, 'beds'>): number =>
  g.beds.filter((b) => !b.crop).length;
export const ripeBeds = (g: Pick<Greenhouse, 'beds'>): number => g.beds.filter(bedRipe).length;

/** 오늘까지 지난 날을 셈함 (바뀐 것이 없으면 같은 객체): 물이 있는 날마다 자라는 것이 하루씩 자람 */
export function advanceGreenhouse(g: Greenhouse, today: number): Greenhouse {
  if (today <= g.day) return g;
  let { water, beds } = g;
  for (let d = g.day; d < today && water > 0 && beds.some(bedGrows); d++) {
    water--;
    beds = beds.map((b) => (bedGrows(b) ? { ...b, growth: b.growth + 1 } : b));
  }
  return { ...g, day: today, water, beds };
}

/** 온실에 심을 수 있는 씨앗이면 그 작물 (희귀 씨앗은 제철 밭에서만) */
export function greenhouseCrop(item: Pick<ItemDef, 'kind' | 'crop'> | undefined): Crop | undefined {
  const crop = item?.kind === 'seed' ? cropById(item.crop) : undefined;
  return crop && !crop.rare ? crop : undefined;
}

/** 과일나무 화분을 들일 수 없는 까닭 (되면 null) */
export const potProblem = (g: Pick<Greenhouse, 'level' | 'beds'>): string | null =>
  !greenhouseLevel(g).pots
    ? '과일나무 화분은 넓은 온실부터 들일 수 있어요.'
    : emptyBeds(g)
      ? null
      : '빈 자리가 없어요.';

/** 빈 자리에 심음: bed가 있으면 그 자리 하나, 없으면 앞에서부터 가진 만큼 (n = 쓴 씨앗) */
export function plantBeds(
  g: Greenhouse,
  cropId: string,
  have: number,
  bed?: number,
): { greenhouse: Greenhouse; n: number } {
  let n = 0;
  const beds = g.beds.map((b, i) => {
    if (b.crop || n >= have || (bed !== undefined && i !== bed)) return b;
    n++;
    return { crop: cropId, growth: 0 };
  });
  return { greenhouse: n ? { ...g, beds } : g, n };
}

/** 다 자란 자리를 거둔 뒤: 다시 열리는 작물은 뽑을 때까지 계속 열리고, 나머지는 빈 자리 */
export function pickedBed(b: GreenhouseBed): GreenhouseBed {
  const crop = greenhousePlant(b.crop);
  return crop?.regrowDays
    ? { crop: crop.id, growth: crop.growDays - crop.regrowDays }
    : { crop: null, growth: 0 };
}

/** 그림 단계 (farm.ts cropStage와 같은 셈 — 과일나무도) */
const bedStage = (b: GreenhouseBed): number => {
  const days = greenhousePlant(b.crop)?.growDays ?? 0;
  if (b.growth >= days) return 3;
  return b.growth === 0 ? 0 : b.growth * 2 < days ? 1 : 2;
};

/** 유리 너머로 보이는 모습 (Decor.label — 손님에게도): 자리마다 "작물:그림 단계", 빈 자리는 빈 글 */
export const greenhouseLook = (g: Pick<Greenhouse, 'beds'>): string =>
  g.beds.map((b) => (b.crop ? `${b.crop}:${bedStage(b)}` : '')).join(',');
