// 화로 제련 (docs/GAME_DATA.md 9장): 광장 작업대 옆 화로에 광석 + 나무를 넣으면 다음 날 06:00에 주괴.
// 넣은 것은 Character.smelting에 저장 (서버가 다시 켜져도 그대로). 다 된 주괴는 접속하거나 날이 바뀔 때 가방으로
// (가방이 가득하면 화로에 그대로 두고 다음에)
import { renameItemId } from './saveData.ts';
import { canPay, payItems } from './crafting.ts';
import { addItem, itemById, type Inventory } from './items.ts';

export interface SmeltRecipe {
  /** = 나오는 주괴 id */
  id: string;
  input: { itemId: string; quantity: number }[];
  /** 주괴 하나에 받는 채집 숙련도 XP */
  xp: number;
}

export const SMELT_RECIPES: readonly SmeltRecipe[] = [
  {
    id: 'copper_bar',
    input: [
      { itemId: 'copper_ore', quantity: 5 },
      { itemId: 'wood', quantity: 2 },
    ],
    xp: 5,
  },
  {
    id: 'iron_bar',
    input: [
      { itemId: 'iron_ore', quantity: 5 },
      { itemId: 'wood', quantity: 2 },
    ],
    xp: 8,
  },
];

export const smeltRecipeById = (id: string) => SMELT_RECIPES.find((r) => r.id === id);

/** 화로에 한 번에 기다릴 수 있는 주괴 수 (다 된 것을 꺼내면 다시 넣을 수 있음) */
export const SMELT_MAX = 10;

export interface SmeltJob {
  itemId: string;
  quantity: number;
  /** 이 게임 날짜(06:00)부터 꺼낼 수 있음 */
  readyDay: number;
}

/** 저장된 값 정리 (모르는 주괴·이상한 수는 버림) */
export function cleanSmelting(raw: unknown): SmeltJob[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((j) => {
    const o = j as Partial<SmeltJob>;
    if (!o || typeof o.itemId !== 'string') return [];
    const itemId = renameItemId(o.itemId);
    if (!smeltRecipeById(itemId)) return [];
    const quantity = Math.floor(Number(o.quantity));
    const readyDay = Math.floor(Number(o.readyDay));
    if (!(quantity > 0) || !Number.isFinite(readyDay)) return [];
    return [{ itemId, quantity: Math.min(quantity, SMELT_MAX), readyDay }];
  });
}

export const smeltWaiting = (jobs: readonly SmeltJob[]) => jobs.reduce((n, j) => n + j.quantity, 0);

export type SmeltStart =
  | { ok: true; inventory: Inventory; changed: number[]; jobs: SmeltJob[]; xp: number }
  | { ok: false; reason: string };

/** 화로에 넣기: 재료를 빼고 내일 아침에 나올 주괴를 기록 */
export function startSmelt(
  inv: Inventory,
  jobs: readonly SmeltJob[],
  recipeId: string,
  quantity: number,
  today: number,
): SmeltStart {
  const recipe = smeltRecipeById(recipeId);
  if (!recipe) return { ok: false, reason: '화로에 넣을 수 없는 거예요.' };
  const room = SMELT_MAX - smeltWaiting(jobs);
  if (room <= 0)
    return {
      ok: false,
      reason: `화로가 가득 찼어요. (한 번에 ${SMELT_MAX}개까지, 내일 꺼내면 다시)`,
    };
  const n = Math.min(quantity, room);
  const cost = recipe.input.map((i) => ({ itemId: i.itemId, quantity: i.quantity * n }));
  const short = canPay(inv, 0, { gold: 0, items: cost });
  if (short) return { ok: false, reason: short };
  const paid = payItems(inv, cost);
  const readyDay = today + 1;
  const same = jobs.find((j) => j.itemId === recipe.id && j.readyDay === readyDay);
  const next = same
    ? jobs.map((j) => (j === same ? { ...j, quantity: j.quantity + n } : j))
    : [...jobs, { itemId: recipe.id, quantity: n, readyDay }];
  return {
    ok: true,
    inventory: paid.inventory,
    changed: paid.changed,
    jobs: next,
    xp: recipe.xp * n,
  };
}

/** 다 된 주괴를 가방으로 (들어가는 만큼만, 나머지는 화로에) */
export function collectSmelts(
  inv: Inventory,
  jobs: readonly SmeltJob[],
  today: number,
): {
  inventory: Inventory;
  changed: number[];
  jobs: SmeltJob[];
  got: { itemId: string; quantity: number }[];
} {
  let inventory = inv;
  const changed = new Set<number>();
  const got = new Map<string, number>();
  const left: SmeltJob[] = [];
  for (const j of jobs) {
    if (j.readyDay > today) {
      left.push(j);
      continue;
    }
    let moved = 0;
    while (moved < j.quantity) {
      const r = addItem(inventory, j.itemId, 1);
      if (!r.ok) break;
      inventory = r.inventory;
      for (const c of r.changed) changed.add(c);
      moved++;
    }
    if (moved) got.set(j.itemId, (got.get(j.itemId) ?? 0) + moved);
    if (moved < j.quantity) left.push({ ...j, quantity: j.quantity - moved });
  }
  return {
    inventory,
    changed: [...changed],
    jobs: left,
    got: [...got].map(([itemId, quantity]) => ({ itemId, quantity })),
  };
}

/** "구리 주괴 3개, 철 주괴 1개" */
export const smeltText = (list: readonly { itemId: string; quantity: number }[]) =>
  list.map((g) => `${itemById(g.itemId)?.name ?? g.itemId} ${g.quantity}개`).join(', ');
