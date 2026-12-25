// 맵에 함께 나타나는 채집물 (docs/GAME_DATA.md 4장 "함께 채집") — 서버가 맵마다 하나씩 관리, 모두에게 보임
// 1) 반짝이는 자리: 맵마다 몇 개가 아무 곳에 나타남. 근처 사람은 누구나 한 번씩 주움 (기본 보상 = 그 맵 채집물)
//    주울 때마다 사람마다 따로 행운 굴림(rarity.ts) → 낮은 확률로 희귀·진귀, 극악의 확률로 전설
//    처음 주운 뒤 RARE_LINGER_MS 동안 남아 있다가 사라지고, 잠시 뒤 다른 자리에 다시 나타남
// 2) 큰 나무·큰 바위·큰 수정: 하루 한 번, 맵에 하나. 체력이 계속 회복돼서 여럿이 함께 치면 빨리 쓰러짐
//    한 번이라도 친 사람은 쓰러질 때 모두 같은 기본 전리품 + 사람마다 따로 행운 굴림
// 3) 땅 파기 자리: 흙이 들썩이는 자리. 괭이로 한 사람이 한 번씩 파면 흙 속 물건 하나(사람마다 따로 뽑음)
//    + 땅 파기 행운 굴림. 반짝이는 자리처럼 처음 판 뒤 잠시 남았다가 다른 자리에 다시 나타남
import type { MapId } from './constants.ts';
import type { GatherTool } from './gathering.ts';
import { mapLayer, MAP_DATA } from './world/maps.ts';
import { mapInfo } from './world/collision.ts';
import { tileBlocked } from './world/collision.ts';
import { eavesKeepClear } from './teaStall.ts';

export interface RareSpawnDef {
  /** 누구나 받는 기본 보상 (그 맵 채집물) */
  base: { itemId: string; quantity: number };
  /** 맵에 한꺼번에 있는 수 */
  count: number;
}

/** 맵마다 반짝이는 자리. 희귀템은 기본 보상과 따로 행운 굴림 (rarity.ts의 MAP_TREASURE) */
export const RARE_SPAWNS: Partial<Record<MapId, RareSpawnDef>> = {
  forest: { base: { itemId: 'wild_berry', quantity: 3 }, count: 2 },
  deep_forest: { base: { itemId: 'moss_bloom', quantity: 1 }, count: 2 },
  beach: { base: { itemId: 'clam', quantity: 3 }, count: 2 },
  hill: { base: { itemId: 'wildflower', quantity: 3 }, count: 2 },
  marsh: { base: { itemId: 'lotus_root', quantity: 2 }, count: 2 },
  cave: { base: { itemId: 'cave_mushroom', quantity: 2 }, count: 2 },
  cave2: { base: { itemId: 'silver_ore', quantity: 1 }, count: 2 },
  cave3: { base: { itemId: 'moon_ore', quantity: 1 }, count: 2 },
};

export interface DigDrop {
  itemId: string;
  quantity: number;
  /** 뽑힐 무게 (그 맵 표 안에서 상대적) */
  weight: number;
}

export interface DigDef {
  /** 맵에 한꺼번에 있는 수 */
  count: number;
  drops: readonly DigDrop[];
}

/** 어느 맵에서나 흙 속에 있는 것 (옛 물건은 드물수록 비쌈) */
const DIG_COMMON: readonly DigDrop[] = [
  { itemId: 'stone', quantity: 2, weight: 30 },
  { itemId: 'pottery_shard', quantity: 1, weight: 22 },
  { itemId: 'arrowhead', quantity: 1, weight: 14 },
  { itemId: 'old_coin', quantity: 1, weight: 6 },
  { itemId: 'shell_fossil', quantity: 1, weight: 2 },
];

/** 맵마다 땅 파기 자리 (농장은 내 땅이라 없음) */
export const DIG_SPOTS: Partial<Record<MapId, DigDef>> = {
  town: { count: 2, drops: [...DIG_COMMON, { itemId: 'twig', quantity: 3, weight: 20 }] },
  forest: { count: 3, drops: [...DIG_COMMON, { itemId: 'pinecone', quantity: 2, weight: 18 }] },
  deep_forest: {
    count: 3,
    drops: [...DIG_COMMON, { itemId: 'old_wood', quantity: 1, weight: 18 }],
  },
  beach: {
    count: 3,
    drops: [
      { itemId: 'clam', quantity: 2, weight: 30 },
      { itemId: 'conch', quantity: 1, weight: 10 },
      { itemId: 'pottery_shard', quantity: 1, weight: 15 },
      { itemId: 'arrowhead', quantity: 1, weight: 6 },
      { itemId: 'old_coin', quantity: 1, weight: 8 },
      { itemId: 'shell_fossil', quantity: 1, weight: 8 },
    ],
  },
  hill: { count: 3, drops: [...DIG_COMMON, { itemId: 'copper_ore', quantity: 2, weight: 18 }] },
  marsh: { count: 3, drops: [...DIG_COMMON, { itemId: 'lotus_root', quantity: 1, weight: 18 }] },
  cave: {
    count: 2,
    drops: [
      ...DIG_COMMON,
      { itemId: 'iron_ore', quantity: 2, weight: 18 },
      { itemId: 'crystal', quantity: 1, weight: 3 },
    ],
  },
  cave2: {
    count: 2,
    drops: [
      ...DIG_COMMON,
      { itemId: 'silver_ore', quantity: 2, weight: 18 },
      { itemId: 'crystal', quantity: 1, weight: 5 },
    ],
  },
  cave3: {
    count: 2,
    drops: [
      ...DIG_COMMON,
      { itemId: 'moon_ore', quantity: 2, weight: 18 },
      { itemId: 'crystal', quantity: 1, weight: 8 },
    ],
  },
};

/** 땅 파기 한 번: 기력, 채집 숙련도 XP */
export const DIG_ENERGY = 2;
export const DIG_XP = 10;

/** 흙 속 물건 하나 (무게대로) */
export function rollDig(def: DigDef, rand: () => number): { itemId: string; quantity: number } {
  const total = def.drops.reduce((a, d) => a + d.weight, 0);
  let r = rand() * total;
  for (const d of def.drops) {
    r -= d.weight;
    if (r < 0) return { itemId: d.itemId, quantity: d.quantity };
  }
  const last = def.drops.at(-1)!;
  return { itemId: last.itemId, quantity: last.quantity };
}

/** 이 무게의 확률 (도감·운영자 페이지 표시용) */
export const digChance = (def: DigDef, itemId: string) =>
  def.drops.filter((d) => d.itemId === itemId).reduce((a, d) => a + d.weight, 0) /
  def.drops.reduce((a, d) => a + d.weight, 0);

/** 처음 주운 뒤 다른 사람도 주울 수 있게 남아 있는 시간 */
export const RARE_LINGER_MS = 120_000;
/** 사라진 뒤 다른 자리에 다시 나타나기까지 (이 사이 아무 값) */
export const RARE_RESPAWN_MS: readonly [number, number] = [180_000, 360_000];
/** 반짝이는 자리 하나 = 채집 숙련도 XP */
export const RARE_XP = 15;

export interface GiantDef {
  id: string;
  name: string;
  tool: GatherTool;
  /** 최대 체력 (한 번 치면 1, 구리 도구는 2) */
  hp: number;
  /** 1초마다 회복하는 체력 (혼자서는 오래, 여럿이면 금방) */
  regen: number;
  /** 쓰러뜨리면 친 사람 모두가 받는 기본 전리품 (chance가 있으면 그 확률로). 희귀템은 행운 굴림으로 따로 */
  drops: readonly { itemId: string; quantity: number; chance?: number }[];
  /** 친 사람마다 채집 숙련도 XP */
  xp: number;
  /** giants.png 칸 */
  frame: number;
}

export const GIANTS: Partial<Record<MapId, GiantDef>> = {
  forest: {
    id: 'giant_tree',
    name: '큰 나무',
    tool: 'axe',
    hp: 60,
    regen: 2,
    drops: [
      { itemId: 'wood', quantity: 12 },
      { itemId: 'old_wood', quantity: 3 },
    ],
    xp: 30,
    frame: 0,
  },
  hill: {
    id: 'giant_rock',
    name: '큰 바위',
    tool: 'pickaxe',
    hp: 60,
    regen: 2,
    drops: [
      { itemId: 'stone', quantity: 12 },
      { itemId: 'copper_ore', quantity: 6 },
      { itemId: 'iron_ore', quantity: 2 },
    ],
    xp: 30,
    frame: 1,
  },
  cave: {
    id: 'giant_crystal',
    name: '큰 수정',
    tool: 'pickaxe',
    hp: 80,
    regen: 3,
    drops: [
      { itemId: 'crystal', quantity: 2 },
      { itemId: 'iron_ore', quantity: 6 },
    ],
    xp: 40,
    frame: 2,
  },
};

/** 큰 나무 등을 한 번 칠 때 기력 (일반 채집보다 적게: 여러 번 쳐야 하므로) */
export const GIANT_ENERGY = 1;

/** 한 번 칠 때 깎는 체력: 기본 1 + 도구 힘(구리 1) */
export const giantDamage = (power = 0) => 1 + power;

/** 회복: dtSec초 동안 regen씩, 최대 체력까지 */
export const giantRegen = (hp: number, def: GiantDef, dtSec: number) =>
  Math.min(def.hp, hp + def.regen * dtSec);

/** 쓰러뜨렸을 때 한 사람 몫 */
export function rollGiantLoot(def: GiantDef, rand: () => number) {
  return def.drops
    .filter((d) => d.chance === undefined || rand() < d.chance)
    .map((d) => ({ itemId: d.itemId, quantity: d.quantity }));
}

/** 함께 채집물이 나타날 수 있는 바닥: 풀·모래·돌바닥 (길·밭·물은 아님) */
const SPAWN_GROUND = new Set([1, 2, 3, 5, 7]);

const NEIGHBORS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const spotCache = new Map<MapId, { x: number; y: number }[]>();

/**
 * 함께 채집물이 나타날 수 있는 칸: 지나갈 수 있는 풀·모래·돌바닥이고,
 * 포털·처음 위치 근처(2칸)와 일반 채집 지점이 아닌 곳. 위·아래 칸도 비어 있어야 함 (큰 그림이 겹치지 않게).
 * 이웃 칸이 하나도 없는 외딴 칸은 뺌
 */
export function spawnSpots(id: MapId): readonly { x: number; y: number }[] {
  const hit = spotCache.get(id);
  if (hit) return hit;
  const info = mapInfo(id);
  const ground = mapLayer(MAP_DATA[id], 'ground').data ?? [];
  const w = info.grid.width;
  const near = (
    x: number,
    y: number,
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    pad: number,
  ) => x >= ax - pad && x < ax + aw + pad && y >= ay - pad && y < ay + ah + pad;
  const out: { x: number; y: number }[] = [];
  for (let y = 3; y < info.grid.height - 3; y++)
    for (let x = 2; x < w - 2; x++) {
      if (!SPAWN_GROUND.has(ground[y * w + x] ?? 0)) continue;
      if (
        tileBlocked(info.grid, x, y) ||
        tileBlocked(info.grid, x, y - 1) ||
        tileBlocked(info.grid, x, y + 1)
      )
        continue;
      if (info.gather.some((g) => Math.abs(g.tileX - x) <= 1 && Math.abs(g.tileY - y) <= 1))
        continue;
      if (
        Object.values(info.points).some(
          (p) => Math.abs(p.tileX - x) <= 1 && Math.abs(p.tileY - y) <= 1,
        )
      )
        continue;
      if (near(x, y, info.spawn.tileX, info.spawn.tileY, 1, 1, 2)) continue;
      const tile = 16;
      if (
        info.portals.some((p) =>
          near(x, y, p.x / tile, p.y / tile, p.width / tile, p.height / tile, 2),
        )
      )
        continue;
      out.push({ x, y });
    }
  // 상하좌우에 설 수 있는 칸이 하나도 없는 외딴 칸은 뺌 (동물은 이 칸들 사이로만 움직임 — 갇혀 서 있지 않게)
  const keys = new Set(out.map((p) => `${p.x},${p.y}`));
  const linked = out.filter((p) =>
    NEIGHBORS.some(([dx, dy]) => keys.has(`${p.x + dx},${p.y + dy}`)),
  );
  spotCache.set(id, linked);
  return linked;
}

/** 이미 쓰는 칸과 2칸 이상 떨어진 아무 칸 (없으면 null) */
export function pickSpot(
  id: MapId,
  taken: readonly { x: number; y: number }[],
  rand: () => number,
): { x: number; y: number } | null {
  // 마을의 처마 모임 자리·찻집 둘레(teaStall.ts)엔 새로 놓지 않음 — 낮에 놓인 땅 파기 자리·동물이
  // 비 오는 저녁 주민 자리를 막지 않게 (서 있을 수 있는 칸 spawnSpots에는 그대로 둠)
  const free = spawnSpots(id).filter(
    (s) =>
      !(id === 'town' && eavesKeepClear(s.x, s.y)) &&
      taken.every((t) => Math.max(Math.abs(t.x - s.x), Math.abs(t.y - s.y)) > 2),
  );
  return free.length ? free[Math.floor(rand() * free.length)]! : null;
}
