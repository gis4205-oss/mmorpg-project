// 섬에 놓는 설비: 건조대·벌통 (docs/GAME_DATA.md 38장). 작업대에서 만들어 내 섬에 놓고, 바라보고 사용(Space).
// - 건조대: 말릴 것을 들고 사용하면 세 개씩 널고(다섯 벌까지), 며칠 뒤 마른 것을 거둠. 요리 XP는 거둘 때
// - 벌통: 사흘마다 꿀 두 병. 가까이에 꽃 화단이 셋 이상이면 꽃꿀. 겨울에는 벌이 쉬어 날을 세지 않음
// 상태는 꾸미기의 label("나오는 것:벌 수")과 planted(널은 날·꿀을 거둔 날)에 적음 — DB 칸을 늘리지 않음.
// 서버가 판정하고 화면은 그림·안내에 같은 함수를 씀
import { isFlowerBed } from './flowerBreed.ts';
import { seasonOfDay } from './weather.ts';

export const DRYING_RACK = 'drying_rack';
export const BEEHIVE = 'beehive';
/** 닭장 건물 (닭·모이·알은 coop.ts — 여기서는 놓는 수만) */
export const COOP = 'coop';
/** 유리 온실 건물 (심은 것은 greenhouse.ts) */
export const GREENHOUSE = 'greenhouse';
/** 외양간 건물 (동물·여물·우유는 barn.ts) */
export const BARN = 'barn';

/** 한 섬에 놓을 수 있는 수 */
export const WORK_MAX: Readonly<Record<string, number>> = {
  [DRYING_RACK]: 4,
  [BEEHIVE]: 3,
  [COOP]: 1,
  [GREENHOUSE]: 1,
  [BARN]: 1,
};
export const isIslandWork = (kind: string): boolean => Object.hasOwn(WORK_MAX, kind);

// ── 건조대 ──────────────────────────────────────────────

export interface DryRecipe {
  /** 나오는 것 */
  id: string;
  /** 너는 것 (DRY_SET개에 하나) */
  input: string;
  /** 마르는 날 */
  days: number;
  /** 하나를 거둘 때 요리 XP */
  xp: number;
}

/** 한 벌에 드는 수 */
export const DRY_SET = 3;
/** 건조대 하나에 한 번에 너는 벌 수 */
export const DRY_MAX = 5;

export const DRY_RECIPES: readonly DryRecipe[] = [
  { id: 'dried_namul', input: 'spinach', days: 2, xp: 4 },
  { id: 'wildflower_tea', input: 'wildflower', days: 1, xp: 2 },
  { id: 'dried_laver', input: 'seaweed', days: 2, xp: 2 },
  { id: 'dried_mushroom', input: 'mushroom', days: 2, xp: 4 },
  { id: 'dried_sweet_potato', input: 'sweet_potato', days: 3, xp: 8 },
  { id: 'dried_radish', input: 'winter_radish', days: 2, xp: 6 },
  { id: 'dried_octopus', input: 'octopus', days: 3, xp: 8 },
];
export const dryRecipeById = (id: string) => DRY_RECIPES.find((r) => r.id === id);
/** 이것을 널면 무엇이 되는지 */
export const dryRecipeOf = (itemId: string | undefined) =>
  // 반짝 작물은 널지 않음 (건조대는 종류와 벌 수만 기억해서, 되찾으면 보통이 됨)
  itemId ? DRY_RECIPES.find((r) => r.input === itemId) : undefined;

export interface RackLoad {
  recipe: DryRecipe;
  /** 벌 수 (거두면 나오는 수) */
  n: number;
}

/** label → 널어 둔 것 (비었거나 모르는 값이면 null) */
export function rackLoad(label: string | undefined): RackLoad | null {
  const m = /^([a-z_]+):(\d{1,2})$/.exec(label ?? '');
  const recipe = m && dryRecipeById(m[1]!);
  const n = m ? Number(m[2]) : 0;
  return recipe && n >= 1 ? { recipe, n: Math.min(n, DRY_MAX) } : null;
}
export const encodeRack = (l: RackLoad) => `${l.recipe.id}:${l.n}`;

/** 가진 수로 몇 벌 널 수 있는지 */
export const rackSets = (have: number) => Math.min(DRY_MAX, Math.floor(have / DRY_SET));

/** 다 마를 때까지 남은 날 (널은 날을 모르면 다 마른 것으로) */
export const rackDaysLeft = (load: RackLoad, planted: number | undefined, today: number) =>
  planted === undefined || planted < 0 ? 0 : Math.max(0, load.recipe.days - (today - planted));

// ── 벌통 ────────────────────────────────────────────────

export const HONEY = 'honey';
export const FLOWER_HONEY = 'flower_honey';
/** 꿀이 차는 날 수 (겨울 빼고) */
export const HONEY_DAYS = 3;
export const HONEY_JARS = 2;
/** 거둘 때 채집 XP */
export const HONEY_XP = 6;
/** 꽃꿀이 되는 꽃 화단: 이 칸 수 안에 이만큼 */
export const HONEY_RANGE = 3;
export const HONEY_BEDS = 3;

/** 꿀을 거둔(놓은) 뒤 벌이 일한 날: 그날 다음 날부터 오늘까지 겨울이 아닌 날, HONEY_DAYS까지만 셈 */
export function honeyDays(planted: number | undefined, today: number): number {
  if (planted === undefined || planted < 0) return HONEY_DAYS;
  let n = 0;
  // 겨울 하나를 통째로 건너도 넉넉한 날 수만 봄 (오래 비운 섬에서 도는 수가 늘지 않게)
  const from = Math.max(planted + 1, today - 40);
  for (let d = from; d <= today && n < HONEY_DAYS; d++) if (seasonOfDay(d) !== 'winter') n++;
  return n;
}
export const honeyReady = (planted: number | undefined, today: number) =>
  honeyDays(planted, today) >= HONEY_DAYS;

/** 벌통 가까이(HONEY_RANGE칸)의 꽃 화단 수 */
export const bedsNear = (
  hive: { x: number; y: number },
  decor: Iterable<{ x: number; y: number; kind: string }>,
): number => {
  let n = 0;
  for (const d of decor)
    if (
      isFlowerBed(d.kind) &&
      Math.max(Math.abs(d.x - hive.x), Math.abs(d.y - hive.y)) <= HONEY_RANGE
    )
      n++;
  return n;
};
/** 지금 거두면 나오는 꿀 */
export const honeyOf = (beds: number) => (beds >= HONEY_BEDS ? FLOWER_HONEY : HONEY);
