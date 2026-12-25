// 기다리는 설비 (docs/GAME_DATA.md 9장): 광장 작업대 옆 화로·절임 항아리에 넣으면 다음 날 06:00에 나옴.
// - 화로: 광석 + 나무 → 주괴 (채집 숙련도)
// - 절임 항아리: 작물·열매·우유 3개 → 김치·청·절임·치즈 (요리 숙련도)
// 넣은 것은 둘 다 Character.smelting 한 칸에 저장 (서버가 다시 켜져도 그대로, 항아리를 위해 DB 칸을 늘리지 않음).
// 어느 설비 것인지는 나오는 물건(레시피)으로 앎. 다 된 것은 접속하거나 날이 바뀔 때 가방으로
// (가방이 가득하면 설비에 그대로 두고 다음에)
import { renameItemId } from './saveData.ts';
import { canPay, payItems } from './crafting.ts';
import { addItem, itemById, type Inventory } from './items.ts';
import type { Skill } from './skills.ts';

export type SmeltDevice = 'furnace' | 'jar';

export interface SmeltRecipe {
  /** = 나오는 물건 id */
  id: string;
  input: { itemId: string; quantity: number }[];
  /** 하나에 받는 숙련도 XP (DEVICES[device].skill) */
  xp: number;
  /** 없으면 화로 */
  device?: SmeltDevice;
}

/** 설비마다: 이름(알림 글), 받는 숙련도, 한 번에 기다릴 수 있는 수 */
export const SMELT_DEVICES: Record<SmeltDevice, { name: string; skill: Skill; max: number }> = {
  furnace: { name: '화로', skill: 'foraging', max: 10 },
  jar: { name: '절임 항아리', skill: 'cooking', max: 10 },
};

const jar = (id: string, cropId: string, xp: number): SmeltRecipe => ({
  id,
  input: [{ itemId: cropId, quantity: 3 }],
  xp,
  device: 'jar',
});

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
  {
    id: 'silver_bar',
    input: [
      { itemId: 'silver_ore', quantity: 5 },
      { itemId: 'wood', quantity: 2 },
    ],
    xp: 12,
  },
  {
    id: 'moon_bar',
    input: [
      { itemId: 'moon_ore', quantity: 5 },
      { itemId: 'wood', quantity: 3 },
    ],
    xp: 16,
  },
  // 절임 항아리 (나오는 것은 items.ts JAR_ITEMS — 넣은 것 값의 1.4배쯤, 계절마다 하나 이상)
  jar('kimchi', 'napa_cabbage', 8),
  jar('kkakdugi', 'winter_radish', 6),
  jar('strawberry_syrup', 'strawberry', 5),
  jar('peach_syrup', 'peach', 5),
  jar('tomato_pickle', 'tomato', 4),
  jar('apple_syrup', 'apple', 5),
  jar('tangerine_syrup', 'tangerine', 5),
  jar('lemon_syrup', 'lemon', 6),
  jar('cheese', 'milk', 10),
];

export const smeltRecipeById = (id: string) => SMELT_RECIPES.find((r) => r.id === id);

export const deviceOf = (r: SmeltRecipe): SmeltDevice => r.device ?? 'furnace';

/** 그 설비의 레시피 */
export const smeltRecipesOf = (device: SmeltDevice) =>
  SMELT_RECIPES.filter((r) => deviceOf(r) === device);

/** 화로에 한 번에 기다릴 수 있는 주괴 수 (다 된 것을 꺼내면 다시 넣을 수 있음) */
export const SMELT_MAX = SMELT_DEVICES.furnace.max;

export interface SmeltJob {
  itemId: string;
  quantity: number;
  /** 이 게임 날짜(06:00)부터 꺼낼 수 있음 */
  readyDay: number;
}

/** 기다리는 것이 어느 설비 것인지 (나오는 물건으로) */
export const smeltJobDevice = (j: SmeltJob): SmeltDevice => {
  const r = smeltRecipeById(j.itemId);
  return r ? deviceOf(r) : 'furnace';
};

/** 저장된 값 정리 (모르는 물건·이상한 수는 버림) */
export function cleanSmelting(raw: unknown): SmeltJob[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((j) => {
    const o = j as Partial<SmeltJob>;
    if (!o || typeof o.itemId !== 'string') return [];
    const itemId = renameItemId(o.itemId);
    const recipe = smeltRecipeById(itemId);
    if (!recipe) return [];
    const quantity = Math.floor(Number(o.quantity));
    const readyDay = Math.floor(Number(o.readyDay));
    if (!(quantity > 0) || !Number.isFinite(readyDay)) return [];
    return [
      { itemId, quantity: Math.min(quantity, SMELT_DEVICES[deviceOf(recipe)].max), readyDay },
    ];
  });
}

/** 기다리는 수 (device 를 주면 그 설비만) */
export const smeltWaiting = (jobs: readonly SmeltJob[], device?: SmeltDevice) =>
  jobs.reduce((n, j) => (device && smeltJobDevice(j) !== device ? n : n + j.quantity), 0);

export type SmeltStart =
  | {
      ok: true;
      inventory: Inventory;
      changed: number[];
      jobs: SmeltJob[];
      xp: number;
      device: SmeltDevice;
      added: number;
    }
  | { ok: false; reason: string };

/** 설비에 넣기: 재료를 빼고 내일 아침에 나올 것을 기록 */
export function startSmelt(
  inv: Inventory,
  jobs: readonly SmeltJob[],
  recipeId: string,
  quantity: number,
  today: number,
): SmeltStart {
  const recipe = smeltRecipeById(recipeId);
  if (!recipe) return { ok: false, reason: '설비에 넣을 수 없는 거예요.' };
  const device = deviceOf(recipe);
  const dev = SMELT_DEVICES[device];
  const room = dev.max - smeltWaiting(jobs, device);
  if (room <= 0)
    return {
      ok: false,
      reason: `${dev.name}가 가득 찼어요. (한 번에 ${dev.max}개까지, 내일 꺼내면 다시)`,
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
    device,
    added: n,
  };
}

/** 다 된 것을 가방으로 (들어가는 만큼만, 나머지는 설비에) */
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

/** 꺼낸 것을 설비별로: "화로에서 구리 주괴 3개, 절임 항아리에서 배추김치 1개" */
export const smeltGotText = (list: readonly { itemId: string; quantity: number }[]) =>
  (['furnace', 'jar'] as const)
    .map((d) => {
      const part = list.filter((g) => {
        const r = smeltRecipeById(g.itemId);
        return r && deviceOf(r) === d;
      });
      return part.length ? `${SMELT_DEVICES[d].name}에서 ${smeltText(part)}` : '';
    })
    .filter(Boolean)
    .join(', ');
