// 꾸미기(울타리·돌길·화분)와 보관 상자 (docs/GAME_DATA.md 9장), 집 안 가구 (21장).
// 주인만 내 농장·내 집에 놓고 거둠. 서버가 판정하고 클라이언트는 그림·충돌 예측에 같은 함수를 씀
import { MAP_IDS, TILE_SIZE } from './constants.ts';
import { addItem, itemById, type Inventory } from './items.ts';
import { arrivalTile, mapInfo, tileBlocked, type CollisionGrid } from './world/collision.ts';
import { tileKey } from './farm.ts';

export const DECOR_KINDS = [
  'fence',
  'stone_path',
  'flower_pot',
  'chest',
  // 떠돌이 상인 한정 (merchant.ts)
  'lantern',
  'bench',
  'scarecrow',
  // 집 안 가구 (잡화점)
  'bed',
  'table',
  'chair',
  'rug',
  'bookshelf',
  'sofa',
  'floor_lamp',
  'grandfather_clock',
] as const;
export type DecorKind = (typeof DECOR_KINDS)[number];
export const isDecorKind = (v: unknown): v is DecorKind => DECOR_KINDS.includes(v as DecorKind);

/** 지나갈 수 없는 꾸미기 (돌길만 밟고 지나감) */
export const DECOR_BLOCKS: Record<DecorKind, boolean> = {
  fence: true,
  stone_path: false,
  flower_pot: true,
  chest: true,
  lantern: true,
  bench: true,
  scarecrow: true,
  bed: true,
  table: true,
  chair: true,
  rug: false,
  bookshelf: true,
  sofa: true,
  floor_lamp: true,
  grandfather_clock: true,
};

/** 꾸미기를 놓는 맵 */
export type DecorMap = 'farm' | 'house';
/** 바닥에 까는 꾸미기 (캐릭터 아래에 그림) */
export const DECOR_FLAT: readonly DecorKind[] = ['stone_path', 'rug'];
/** 집 안 가구 (집 안에만) */
export const FURNITURE: readonly DecorKind[] = [
  'bed',
  'table',
  'chair',
  'rug',
  'bookshelf',
  'sofa',
  'floor_lamp',
  'grandfather_clock',
];
/** 밖에만 놓는 꾸미기 (나머지 화분·상자·등불·벤치는 어디든) */
const OUTDOOR_ONLY: readonly DecorKind[] = ['fence', 'stone_path', 'scarecrow'];

/** 이 꾸미기를 이 맵에 놓을 수 있는지 */
export function decorAllowed(kind: DecorKind, map: DecorMap): boolean {
  if (FURNITURE.includes(kind)) return map === 'house';
  if (OUTDOOR_ONLY.includes(kind)) return map === 'farm';
  return true;
}

/** 꾸미기가 놓인 맵 (map이 없으면 농장: 집이 생기기 전 기록) */
export const decorMapOf = (d: { map?: DecorMap }): DecorMap => d.map ?? 'farm';

/** 보관 상자 칸 수 */
export const CHEST_SIZE = 36;
/** 농장에 놓을 수 있는 꾸미기 수 (DB·화면 부담 상한) */
export const DECOR_MAX = 400;

/** 농장에 놓인 꾸미기 하나. 상자면 items (길이 CHEST_SIZE) */
export interface DecorRecord {
  x: number;
  y: number;
  kind: DecorKind;
  /** 집 안이면 'house' (없으면 농장) */
  map?: DecorMap;
  items?: Inventory;
}

export const emptyChest = (): Inventory => Array.from({ length: CHEST_SIZE }, () => null);

/**
 * 꾸미기를 놓으면 안 되는 칸: 포털, 이 맵으로 들어올 때 서는 칸, 처음 위치, 이름 붙은 지점과 그 주변,
 * 채집 지점. (막으면 들어오자마자 갇히거나 출하함·화덕을 못 쓰게 됨)
 */
const reservedCache = new Map<string, Set<string>>();
export function reservedTiles(mapId: (typeof MAP_IDS)[number]): Set<string> {
  let set = reservedCache.get(mapId);
  if (set) return set;
  set = new Set();
  const info = mapInfo(mapId);
  const add = (x: number, y: number, r = 0) => {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) set!.add(tileKey(x + dx, y + dy));
  };
  for (const p of info.portals) {
    for (let y = Math.floor(p.y / TILE_SIZE); y < Math.ceil((p.y + p.height) / TILE_SIZE); y++)
      for (let x = Math.floor(p.x / TILE_SIZE); x < Math.ceil((p.x + p.width) / TILE_SIZE); x++)
        add(x, y, 1);
  }
  for (const from of MAP_IDS) {
    if (from === mapId) continue;
    if (!mapInfo(from).portals.some((p) => p.targetMap === mapId)) continue;
    const t = arrivalTile(mapId, from);
    add(t.tileX, t.tileY, 1);
  }
  add(info.spawn.tileX, info.spawn.tileY, 1);
  for (const p of Object.values(info.points)) add(p.tileX, p.tileY, 1);
  for (const g of info.gather) add(g.tileX, g.tileY);
  reservedCache.set(mapId, set);
  return set;
}

export interface PlaceContext {
  /** 이 맵에 놓을 수 없는 종류 (가구는 집 안, 울타리 등은 밖) */
  wrongMap?: DecorMap;
  /** 맵 자체 충돌 (나무·울타리·집) */
  mapBlocked: boolean;
  reserved: boolean;
  /** 갈아 둔 땅 (작물·스프링클러 포함) */
  tilled: boolean;
  /** 이미 꾸미기가 있음 */
  occupied: boolean;
  /** 물 칸 */
  water: boolean;
  /** 지나갈 수 없는 꾸미기인데 그 칸에 누가 서 있음 */
  someoneThere: boolean;
  /** 지금 놓인 꾸미기 수 */
  count: number;
}

/** 놓을 수 없는 이유 (놓을 수 있으면 null) */
export function placeProblem(c: PlaceContext): string | null {
  if (c.wrongMap === 'house') return '가구는 집 안에 놓을 수 있어요.';
  if (c.wrongMap === 'farm') return '이건 집 밖(농장)에 놓을 수 있어요.';
  if (c.count >= DECOR_MAX) return `꾸미기는 ${DECOR_MAX}개까지 놓을 수 있어요.`;
  if (c.mapBlocked || c.water) return '여기에는 놓을 수 없어요.';
  if (c.reserved) return '길목이나 시설 가까이에는 놓을 수 없어요.';
  if (c.occupied) return '이미 무언가 놓여 있어요.';
  if (c.tilled) return '갈아 둔 땅에는 놓을 수 없어요. 낫으로 평평하게 고른 뒤 놓으세요.';
  if (c.someoneThere) return '누가 서 있는 자리에는 놓을 수 없어요.';
  return null;
}

/** 맵 충돌 + 지나갈 수 없는 꾸미기 (농장 룸마다 따로) */
export function decorGrid(base: CollisionGrid, decor: Iterable<DecorRecord>): CollisionGrid {
  const blocked = base.blocked.slice();
  for (const d of decor) {
    if (!DECOR_BLOCKS[d.kind] || tileBlocked(base, d.x, d.y)) continue;
    blocked[d.y * base.width + d.x] = 1;
  }
  return { width: base.width, height: base.height, blocked };
}

/** 울타리 그림: 옆 울타리와 이어짐 (위 1, 오른쪽 2, 아래 4, 왼쪽 8) */
export function fenceMask(isFence: (x: number, y: number) => boolean, x: number, y: number) {
  return (
    (isFence(x, y - 1) ? 1 : 0) |
    (isFence(x + 1, y) ? 2 : 0) |
    (isFence(x, y + 1) ? 4 : 0) |
    (isFence(x - 1, y) ? 8 : 0)
  );
}

// ── 보관 상자 ───────────────────────────────────────────

export type ChestMoveResult =
  | { ok: true; inventory: Inventory; chest: Inventory; bagSlots: number[]; chestSlots: number[] }
  | { ok: false; reason: string };

/** 가방 칸 하나를 통째로 상자에 넣기 (상자가 모자라면 아무것도 안 바뀜) */
export function putInChest(inv: Inventory, chest: Inventory, slot: number): ChestMoveResult {
  const s = inv[slot];
  if (!s) return { ok: false, reason: '빈 칸이에요.' };
  const r = addItem(chest, s.itemId, s.quantity);
  if (!r.ok) return { ok: false, reason: '상자에 자리가 없어요.' };
  const inventory = [...inv];
  inventory[slot] = null;
  return { ok: true, inventory, chest: r.inventory, bagSlots: [slot], chestSlots: r.changed };
}

/** 상자 칸 하나를 통째로 가방에 (가방이 모자라면 아무것도 안 바뀜) */
export function takeFromChest(inv: Inventory, chest: Inventory, slot: number): ChestMoveResult {
  const s = chest[slot];
  if (!s) return { ok: false, reason: '빈 칸이에요.' };
  const r = addItem(inv, s.itemId, s.quantity);
  if (!r.ok) return { ok: false, reason: '가방에 자리가 없어요.' };
  const next = [...chest];
  next[slot] = null;
  return { ok: true, inventory: r.inventory, chest: next, bagSlots: r.changed, chestSlots: [slot] };
}

/** DB에서 읽은 상자 내용 정리 (모르는 아이템·잘못된 개수는 버림, 길이 CHEST_SIZE) */
export function cleanChest(raw: unknown): Inventory {
  const out = emptyChest();
  if (!Array.isArray(raw)) return out;
  raw.slice(0, CHEST_SIZE).forEach((s: unknown, i) => {
    const slot = s as { itemId?: unknown; quantity?: unknown } | null;
    const def = itemById(typeof slot?.itemId === 'string' ? slot.itemId : null);
    const q = slot?.quantity;
    if (def && Number.isInteger(q) && (q as number) >= 1 && (q as number) <= def.stack)
      out[i] = { itemId: def.id, quantity: q as number };
  });
  return out;
}

export const chestEmpty = (chest: Inventory | undefined) => !chest || chest.every((s) => !s);
