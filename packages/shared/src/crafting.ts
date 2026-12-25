// 요리·제작 레시피, 도구 업그레이드, 농장 확장 (docs/GAME_DATA.md 7~10장)
import data from '../data/recipes.json' with { type: 'json' };
import { countAny, countItem, removeAny, removeItem } from './social.ts';
import {
  addItem,
  cookItemId,
  cookVariants,
  itemById,
  type Inventory,
  type ItemDef,
} from './items.ts';
import { levelOf, type Skill, type SkillXp } from './skills.ts';
import { foodPerkBonus, type Perks } from './perks.ts';

export interface Ingredient {
  itemId?: string;
  /** fish:common = 일반 물고기 아무거나 */
  tag?: string;
  quantity: number;
}

export interface Recipe {
  id: string;
  station: 'cook' | 'craft';
  skill: Skill;
  level: number;
  xp: number;
  /** 재료 조합 중 하나 (위에서부터 가진 것으로) */
  options: Ingredient[][];
  output: { itemId: string; quantity: number };
}

export const RECIPES: readonly Recipe[] = data.recipes as Recipe[];
export const recipeById = (id: string) => RECIPES.find((r) => r.id === id);

/** 요리·제작하는 곳: 농장 화덕(요리), 광장 작업대(요리·제작), 바닷가 모닥불(불이 붙어 있을 때 굽는 요리만) */
export type Station = 'stove' | 'workbench' | 'campfire';
export const STATION_RECIPES: Record<Station, Recipe['station'][]> = {
  stove: ['cook'],
  workbench: ['cook', 'craft'],
  campfire: ['cook'],
};

/** 모닥불에서 할 수 있는 요리: 불에 바로 굽는 것만 (값·재료·기력은 화덕과 같음) */
export const CAMPFIRE_RECIPES: readonly string[] = [
  'baked_potato',
  'grilled_fish',
  'grilled_corn',
  'roasted_sweet_potato',
  'grilled_conch',
  'grilled_shrimp',
  'roasted_chestnut',
];

/** 이 곳에서 이 레시피를 만들 수 있는지 */
export function stationHas(station: Station, recipe: Recipe): boolean {
  if (!STATION_RECIPES[station].includes(recipe.station)) return false;
  return station !== 'campfire' || CAMPFIRE_RECIPES.includes(recipe.id);
}

/** 모닥불이 타는 때: 17:30~06:30이고 비가 오지 않을 때 (화면 불꽃 client world/campfire.ts와 같음) */
export function campfireBurning(
  hour: number,
  minute: number,
  weather: string | undefined,
): boolean {
  const h = hour + minute / 60;
  return (h >= 17.5 || h < 6.5) && weather !== 'rain';
}

const matches = (ing: Ingredient, item: ItemDef | undefined) => {
  if (!item) return false;
  if (ing.itemId) return ing.itemId === cookItemId(item.id);
  const [kind, grade] = (ing.tag ?? '').split(':');
  return item.kind === kind && (!grade || item.grade === grade);
};

/** 재료 하나에 맞는 가진 개수 (태그면 여러 아이템 합) */
function haveFor(inv: Inventory, ing: Ingredient): number {
  if (ing.itemId) return cookVariants(ing.itemId).reduce((n, id) => n + countItem(inv, id), 0);
  const ids = new Set(
    inv.filter((s) => s && matches(ing, itemById(s.itemId))).map((s) => s!.itemId),
  );
  return [...ids].reduce((n, id) => n + countItem(inv, id), 0);
}

/** 지금 가방으로 만들 수 있는 첫 번째 조합 (없으면 -1) */
export function pickOption(recipe: Recipe, inv: Inventory): number {
  return recipe.options.findIndex((opt) => opt.every((ing) => haveFor(inv, ing) >= ing.quantity));
}

export const recipeUnlocked = (recipe: Recipe, xp: SkillXp) =>
  levelOf(xp[recipe.skill]) >= recipe.level;

export type CraftResult =
  { ok: true; inventory: Inventory; changed: number[] } | { ok: false; reason: string };

/** 한 번 만들기: 재료를 빼고 결과물을 넣음 (가방이 차면 아무것도 안 바뀜) */
export function craftOnce(recipe: Recipe, inv: Inventory, xp: SkillXp): CraftResult {
  if (!recipeUnlocked(recipe, xp)) return { ok: false, reason: '아직 숙련도가 모자라요.' };
  const opt = pickOption(recipe, inv);
  if (opt < 0) return { ok: false, reason: '재료가 모자라요.' };
  let next = inv;
  const changed: number[] = [];
  for (const ing of recipe.options[opt]!) {
    let left = ing.quantity;
    // 태그 재료는 맞는 아이템을 칸 순서대로
    const ids = ing.itemId
      ? cookVariants(ing.itemId)
      : [
          ...new Set(
            next.filter((s) => s && matches(ing, itemById(s.itemId))).map((s) => s!.itemId),
          ),
        ];
    for (const id of ids) {
      const take = Math.min(left, countItem(next, id));
      if (take <= 0) continue;
      const r = removeItem(next, id, take);
      next = r.inventory;
      changed.push(...r.changed);
      left -= take;
      if (left === 0) break;
    }
  }
  const added = addItem(next, recipe.output.itemId, recipe.output.quantity);
  if (!added.ok) return { ok: false, reason: '가방에 자리가 없어요.' };
  return {
    ok: true,
    inventory: added.inventory,
    changed: [...new Set([...changed, ...added.changed])],
  };
}

/** 음식 기력 회복: 요리 Lv5 +10%, Lv8 +20%, Lv9 +30% */
export function foodEnergy(item: ItemDef, cookingXp: number, perks?: Perks): number {
  const base = item.energy ?? 0;
  const level = levelOf(cookingXp);
  const bonus = (level >= 9 ? 1.3 : level >= 8 ? 1.2 : level >= 5 ? 1.1 : 1) + foodPerkBonus(perks);
  return Math.round(base * bonus);
}

// ── 도구 업그레이드 ─────────────────────────────────────

export interface Upgrade {
  from: string;
  to: string;
  gold: number;
  items: { itemId: string; quantity: number }[];
  /** 필요한 숙련도 */
  skill?: Skill;
  level?: number;
}

export const UPGRADES: readonly Upgrade[] = [
  {
    from: 'watering_can',
    to: 'copper_watering_can',
    gold: 1500,
    items: [{ itemId: 'copper_ore', quantity: 10 }],
    skill: 'farming',
    level: 3,
  },
  { from: 'hoe', to: 'copper_hoe', gold: 1500, items: [{ itemId: 'copper_ore', quantity: 10 }] },
  { from: 'axe', to: 'copper_axe', gold: 1000, items: [{ itemId: 'copper_ore', quantity: 8 }] },
  {
    from: 'pickaxe',
    to: 'copper_pickaxe',
    gold: 1000,
    items: [{ itemId: 'copper_ore', quantity: 8 }],
  },
  { from: 'fishing_rod', to: 'good_rod', gold: 1200, items: [{ itemId: 'wood', quantity: 20 }] },
  // 철 도구: 구리 도구에서 한 번 더 (철 주괴 = 화로에서 철광석 5 + 나무 2, smelting.ts)
  {
    from: 'copper_watering_can',
    to: 'iron_watering_can',
    gold: 4000,
    items: [{ itemId: 'iron_bar', quantity: 2 }],
    skill: 'farming',
    level: 6,
  },
  {
    from: 'copper_hoe',
    to: 'iron_hoe',
    gold: 4000,
    items: [{ itemId: 'iron_bar', quantity: 2 }],
    skill: 'farming',
    level: 5,
  },
  {
    from: 'copper_axe',
    to: 'iron_axe',
    gold: 2500,
    items: [{ itemId: 'iron_bar', quantity: 2 }],
    skill: 'foraging',
    level: 4,
  },
  {
    from: 'copper_pickaxe',
    to: 'iron_pickaxe',
    gold: 2500,
    items: [{ itemId: 'iron_bar', quantity: 2 }],
    skill: 'foraging',
    level: 4,
  },
];

/** 철 도구 (업그레이드를 두 번 한 것) */
export const IRON_TOOL_IDS: ReadonlySet<string> = new Set(
  UPGRADES.filter((u) => UPGRADES.some((v) => v.to === u.from)).map((u) => u.to),
);

// ── 농장 확장 ───────────────────────────────────────────

export interface FarmExpansion {
  level: number;
  gold: number;
  items: { itemId: string; quantity: number }[];
  /** 새로 갈 수 있게 되는 영역 (타일) [x, y, w, h] */
  area: [number, number, number, number];
}

/** 처음 경작지(울타리 안) + 1차: 서쪽 풀밭, 2차: 북동쪽 풀밭 */
export const FARM_EXPANSIONS: readonly FarmExpansion[] = [
  { level: 1, gold: 2000, items: [{ itemId: 'wood', quantity: 50 }], area: [3, 17, 9, 10] },
  {
    level: 2,
    gold: 6000,
    items: [
      { itemId: 'wood', quantity: 100 },
      { itemId: 'stone', quantity: 100 },
    ],
    area: [22, 3, 15, 9],
  },
];

/** 이 칸이 확장으로 갈 수 있게 된 땅인지 */
export function inExpansion(
  x: number,
  y: number,
  farmLevel: number,
  /** 섬마다 다른 확장 구역 (island.ts islandLayout().expansions). 없으면 지금 농장(classic) */
  areas: readonly (readonly [number, number, number, number])[] = FARM_EXPANSIONS.map(
    (e) => e.area,
  ),
): boolean {
  return FARM_EXPANSIONS.some(
    (e, i) =>
      e.level <= farmLevel &&
      !!areas[i] &&
      x >= areas[i][0] &&
      y >= areas[i][1] &&
      x < areas[i][0] + areas[i][2] &&
      y < areas[i][1] + areas[i][3],
  );
}

/** 골드·재료를 낼 수 있는지 (모자란 것 설명) */
export function canPay(
  inv: Inventory,
  gold: number,
  cost: { gold: number; items: { itemId: string; quantity: number }[] },
): string | null {
  if (gold < cost.gold) return `골드가 모자라요. (${cost.gold.toLocaleString()}G 필요)`;
  for (const it of cost.items) {
    if (countAny(inv, it.itemId) < it.quantity)
      return `${itemById(it.itemId)?.name ?? it.itemId} ${it.quantity}개가 필요해요.`;
  }
  return null;
}

/** 재료 빼기 (canPay 확인 뒤) */
export function payItems(inv: Inventory, items: { itemId: string; quantity: number }[]) {
  let next = inv;
  const changed: number[] = [];
  for (const it of items) {
    const r = removeAny(next, it.itemId, it.quantity);
    next = r.inventory;
    changed.push(...r.changed);
  }
  return { inventory: next, changed };
}
