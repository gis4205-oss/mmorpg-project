// 집 넓히기 (docs/HOUSE_ECONOMY.md 3장, docs/GAME_DATA.md 10장): 잡화점 "집 늘리기" 탭의 집 저금통에 골드를 모으고,
// 다 차면 재료를 내고 공사 시작 → 다음 게임 날 06:00에 집 안이 넓어짐. 이자·기한·빚 없음, 공사 전엔 넣은 골드를 꺼낼 수 있음.
// 집 안 맵(maps/house.json)은 가장 넓은 단계로 만들고, 단계마다 왼쪽 위부터 그 너비·높이만큼 잘라 씀 → 지금 방의 좌표는 그대로
// (이미 놓인 가구는 제자리). 다락(3단계)은 같은 맵 아래쪽의 떨어진 구역 — 계단을 밟으면 같은 맵 안에서 옮김(houseStairWarp). 저장은 Character.house JSON(houseStyle.ts HouseStyle의 level·fund·build) — DB 표 바꿈 없음
import {
  boxBlocked,
  mapInfoOf,
  tileBlocked,
  type CollisionGrid,
  type MapInfo,
} from './world/collision.ts';
import { MAP_DATA, type TiledMap } from './world/maps.ts';
import { canPay, payItems } from './crafting.ts';
import type { Inventory } from './items.ts';
import type { HouseStyle } from './houseStyle.ts';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, SEASONS, SEASON_NAMES } from './gameClock.ts';
import { DECOR_BLOCKS, decorFoot, decorGrid, isDecorKind, type DecorRecord } from './decor.ts';
import { TILE_SIZE } from './constants.ts';

export interface HouseLevelDef {
  level: number;
  name: string;
  /** 집 안 가로 칸 수 (오른쪽 끝 한 줄은 천장 테두리) */
  width: number;
  /** 집 안 세로 칸 수 (다락부터 아래 구역까지) */
  height: number;
  /** 저금통에 모을 골드 (0단계는 0) */
  gold: number;
  /** 공사 시작 때 내는 재료 */
  items: { itemId: string; quantity: number }[];
  /** 잡화점 탭에 보이는 한 줄 */
  blurb: string;
}

export const HOUSE_LEVELS: readonly HouseLevelDef[] = [
  {
    level: 0,
    name: '처음 집',
    width: 18,
    height: 12,
    gold: 0,
    items: [],
    blurb: '아늑한 방 한 칸',
  },
  {
    level: 1,
    name: '넓은 거실',
    width: 26,
    height: 12,
    gold: 3_000,
    items: [{ itemId: 'wood', quantity: 30 }],
    blurb: '방을 동쪽으로 8칸 넓히고, 창문을 하나 더 내요',
  },
  {
    level: 2,
    name: '작은 방',
    width: 34,
    height: 12,
    gold: 15_000,
    items: [
      { itemId: 'wood', quantity: 120 },
      { itemId: 'stone', quantity: 80 },
    ],
    blurb:
      '칸막이 너머로 작은 방을 하나 더 들여요. 목공방이 방을 들이고, 너울이 대들보에 이름을 새겨 줘요 (상량)',
  },
  {
    level: 3,
    name: '다락',
    width: 34,
    height: 23,
    gold: 40_000,
    items: [
      { itemId: 'wood', quantity: 200 },
      { itemId: 'iron_bar', quantity: 4 },
    ],
    blurb: '작은 방 구석에 계단을 놓고, 지붕 아래 다락방을 열어요',
  },
  {
    level: 4,
    name: '지하',
    width: 34,
    height: 34,
    gold: 70_000,
    items: [
      { itemId: 'stone', quantity: 300 },
      { itemId: 'iron_bar', quantity: 8 },
      { itemId: 'crystal', quantity: 5 },
    ],
    blurb: '거실 구석 바닥 문 아래로 사다리를 내리고, 서늘한 돌방을 파요',
  },
];

/** 상량(대들보 올리기)을 하는 단계 — 작은 방부터 */
export const HOUSE_RAISE_LEVEL = 2;
/** 작은 방과 거실을 나누는 칸막이 열 (gen-maps.mjs house WALL_X). 이보다 오른쪽은 작은 방 */
export const HOUSE_PARTITION_X = 25;
/** 칸막이 문틀 행 (gen-maps.mjs DOOR_Y) */
export const SMALL_ROOM_DOOR_ROWS = [6, 7] as const;

// ── 다락 (3단계) ─────────────────────────────────────────────
/** 다락이 열리는 단계 */
export const ATTIC_LEVEL = 3;
/** 거실·작은 방의 줄 수 (gen-maps.mjs house MAIN_H). 이 아래(12줄~)는 다락 구역 */
export const HOUSE_MAIN_ROWS = 12;
/** 다락 구역 (테두리 포함, 칸): 카메라는 이 안만 보여 줌 */
export const ATTIC_AREA = { x: 8, y: 12, w: 18, h: 11 } as const;
/** 작은 방 계단 (칸): 31~32열, 벽 1줄부터 내려온 자리 6줄까지. 꼭대기(3줄 = 벽 바로 앞 바닥)를 밟으면 다락으로 */
export const ATTIC_STAIRS = { x: 31, y: 1, w: 2, h: 6, top: 3 } as const;
/** 다락 바닥 문 (칸): 16~17열 21줄을 밟으면 작은 방으로. 둘레(15~18열 19~21줄)는 비워 둠 */
export const ATTIC_HATCH = { x: 16, y: 21, w: 2 } as const;
const HATCH_CLEAR = { x: 15, y: 19, w: 4, h: 3 } as const;
/** 계단을 올라 닿는 자리 (다락 바닥 문 위, px — 발 위치) / 내려와 닿는 자리 (계단 아래) */
const T = TILE_SIZE;
export const ATTIC_LANDING = { x: (ATTIC_HATCH.x + 1) * T, y: 19 * T + T / 2 } as const;
export const STAIRS_LANDING = {
  x: (ATTIC_STAIRS.x + 1) * T,
  y: (ATTIC_STAIRS.y + ATTIC_STAIRS.h - 1) * T + T / 2,
} as const;

// ── 지하 (4단계) ─────────────────────────────────────────────
/** 지하가 열리는 단계 */
export const CELLAR_LEVEL = 4;
/** 다락 구역이 끝나는 줄 (이 아래 23줄~는 지하 구역, gen-maps.mjs house ATTIC_END) */
export const HOUSE_ATTIC_END = 23;
/** 지하 구역 (테두리 포함, 칸): 안쪽 9~24열, 돌벽 24~25줄, 바닥 26~32줄 */
export const CELLAR_AREA = { x: 8, y: 23, w: 18, h: 11 } as const;
/** 거실 바닥 문 (칸): 거실 오른쪽 아래 구석 23~24열 10줄을 밟으면 지하로. 둘레(22~24열 8~10줄)는 비워 둠 */
export const CELLAR_TRAPDOOR = { x: 23, y: 10, w: 2 } as const;
const TRAPDOOR_CLEAR = { x: 22, y: 8, w: 3, h: 3 } as const;
/** 지하 사다리 (칸): 16~17열 26줄(돌벽 바로 앞 바닥)을 밟으면 거실로. 둘레(15~18열 24~28줄)는 비워 둠 */
export const CELLAR_LADDER = { x: 16, y: 26, w: 2 } as const;
const LADDER_CLEAR = { x: 15, y: 24, w: 4, h: 5 } as const;
/** 사다리로 내려가 닿는 자리 (지하 사다리 아래) / 올라와 닿는 자리 (거실 바닥 문 위), px — 발 위치 */
export const CELLAR_LANDING = { x: (CELLAR_LADDER.x + 1) * T, y: 28 * T + T / 2 } as const;
export const TRAPDOOR_LANDING = {
  x: (CELLAR_TRAPDOOR.x + 1) * T,
  y: (CELLAR_TRAPDOOR.y - 1) * T + T / 2,
} as const;

const inRect = (
  r: { x: number; y: number; w: number; h: number },
  tx: number,
  ty: number,
): boolean => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h;

/**
 * 계단·다락 바닥 문을 밟았으면 옮겨 갈 자리 (같은 맵 안). 서버 판정·클라이언트 예측이 같은 이 함수를 씀.
 * 닿는 자리는 계단·바닥 문 칸이 아니라서 계속 같은 쪽으로 걸어도 되돌아가지 않음
 */
export function houseStairWarp(
  level: number,
  pos: { x: number; y: number },
  /** 가구 충돌까지 넣은 지도: 닿는 자리가 막혀 있으면 옮기지 않음 (막힌 칸에 들어가지 않게) */
  grid?: CollisionGrid,
) {
  if (level < ATTIC_LEVEL) return null;
  const tx = Math.floor(pos.x / T);
  const ty = Math.floor(pos.y / T);
  let to: { x: number; y: number; to: 'attic' | 'down' | 'cellar' | 'up' } | null = null;
  if (ty === ATTIC_STAIRS.top && tx >= ATTIC_STAIRS.x && tx < ATTIC_STAIRS.x + ATTIC_STAIRS.w)
    to = { x: ATTIC_LANDING.x, y: ATTIC_LANDING.y, to: 'attic' };
  else if (ty === ATTIC_HATCH.y && tx >= ATTIC_HATCH.x && tx < ATTIC_HATCH.x + ATTIC_HATCH.w)
    to = { x: STAIRS_LANDING.x, y: STAIRS_LANDING.y, to: 'down' };
  else if (
    level >= CELLAR_LEVEL &&
    ty === CELLAR_TRAPDOOR.y &&
    tx >= CELLAR_TRAPDOOR.x &&
    tx < CELLAR_TRAPDOOR.x + CELLAR_TRAPDOOR.w
  )
    to = { x: CELLAR_LANDING.x, y: CELLAR_LANDING.y, to: 'cellar' };
  else if (
    level >= CELLAR_LEVEL &&
    ty === CELLAR_LADDER.y &&
    tx >= CELLAR_LADDER.x &&
    tx < CELLAR_LADDER.x + CELLAR_LADDER.w
  )
    to = { x: TRAPDOOR_LANDING.x, y: TRAPDOOR_LANDING.y, to: 'up' };
  if (to && grid && boxBlocked(grid, to.x, to.y)) return null;
  return to;
}

/** 집 안 층: 거실·작은 방 / 다락 / 지하 */
export type HouseFloor = 'main' | 'attic' | 'cellar';

/** 이 자리가 보이는 구역 (px): 다락·지하면 그 구역, 아니면 거실·작은 방 (카메라 경계) */
export function houseAreaAt(level: number, pos: { y: number }) {
  const px = (r: { x: number; y: number; w: number; h: number }, floor: HouseFloor) => ({
    floor,
    attic: floor === 'attic',
    x: r.x * T,
    y: r.y * T,
    w: r.w * T,
    h: r.h * T,
  });
  if (level >= CELLAR_LEVEL && pos.y >= HOUSE_ATTIC_END * T) return px(CELLAR_AREA, 'cellar');
  if (level >= ATTIC_LEVEL && pos.y >= HOUSE_MAIN_ROWS * T) return px(ATTIC_AREA, 'attic');
  return px({ x: 0, y: 0, w: levelDef(level).width, h: HOUSE_MAIN_ROWS }, 'main');
}

/**
 * 다락을 지켜야 하는지: 다락이 생겼거나 다락 공사 중 (공사 중엔 단계가 아직 2라서, 그사이 계단 자리에 가구를 놓으면
 * 완공 뒤 계단·닿는 자리가 막힘)
 */
export function atticGuarded(h: Pick<HouseStyle, 'level' | 'build'> | null | undefined): boolean {
  return !!h && ((h.level ?? 0) >= ATTIC_LEVEL || (h.build?.level ?? 0) >= ATTIC_LEVEL);
}

/** 다락을 지킬 때 가구를 놓을 수 없는 칸 (계단·내려와 닿는 자리·다락 바닥 문 둘레). 벽 칸도 포함 → 벽걸이도 막음 */
export function atticReserved(guarded: boolean, tx: number, ty: number): boolean {
  return guarded && (inRect(ATTIC_STAIRS, tx, ty) || inRect(HATCH_CLEAR, tx, ty));
}

/** 집이 지켜야 하는 층 단계: 지은 단계와 공사 중인 단계 중 큰 것 (공사 중에도 계단·바닥 문 자리를 비워 둠) */
export function houseGuardLevel(h: Pick<HouseStyle, 'level' | 'build'> | null | undefined): number {
  return h ? Math.max(h.level ?? 0, h.build?.level ?? 0) : 0;
}

/** 지하를 지킬 때 가구를 놓을 수 없는 칸 (거실 바닥 문·닿는 자리 둘레, 지하 사다리 둘레 — 벽 칸 포함) */
export function cellarReserved(guarded: boolean, tx: number, ty: number): boolean {
  return guarded && (inRect(TRAPDOOR_CLEAR, tx, ty) || inRect(LADDER_CLEAR, tx, ty));
}

/** 이 집 단계에서 가구를 놓을 수 없는 계단·바닥 문 칸 (다락·지하) */
export const houseReserved = (guardLevel: number, tx: number, ty: number): boolean =>
  atticReserved(guardLevel >= ATTIC_LEVEL, tx, ty) ||
  cellarReserved(guardLevel >= CELLAR_LEVEL, tx, ty);

/** 거실 처음 자리(문 앞)·계단 아래 닿는 자리·다락 닿는 자리 (칸) */
const DOOR_TILE = { x: 9, y: 9 };
const STAIRS_FOOT = { x: ATTIC_STAIRS.x, y: ATTIC_STAIRS.y + ATTIC_STAIRS.h - 1 };
const ATTIC_FOOT = { x: ATTIC_HATCH.x, y: 19 };
/** 다락 바닥 칸 (안쪽 9~24열, 15~21줄) */
const ATTIC_FLOOR = { x: ATTIC_AREA.x + 1, y: 15, w: ATTIC_AREA.w - 2, h: 7 } as const;
/** 거실 바닥 문 위 닿는 자리·지하 사다리 아래 닿는 자리 (칸) */
const TRAPDOOR_FOOT = { x: CELLAR_TRAPDOOR.x, y: CELLAR_TRAPDOOR.y - 1 };
const CELLAR_FOOT = { x: CELLAR_LADDER.x, y: 28 };
/** 지하 바닥 칸 (안쪽 9~24열, 26~32줄) */
export const CELLAR_FLOOR = { x: CELLAR_AREA.x + 1, y: 26, w: CELLAR_AREA.w - 2, h: 7 } as const;

/** 구역의 빈 칸이 모두 from에서 걸어갈 수 있는지 */
function areaReachable(
  grid: CollisionGrid,
  from: { x: number; y: number },
  r: { x: number; y: number; w: number; h: number },
): boolean {
  const seen = reach(grid, from);
  for (let y = r.y; y < r.y + r.h; y++)
    for (let x = r.x; x < r.x + r.w; x++)
      if (!tileBlocked(grid, x, y) && !seen.has(y * grid.width + x)) return false;
  return true;
}

/** 4방향으로 이어진 빈 칸 */
function reach(grid: CollisionGrid, from: { x: number; y: number }): Set<number> {
  const seen = new Set<number>();
  if (tileBlocked(grid, from.x, from.y)) return seen;
  const q = [from.y * grid.width + from.x];
  seen.add(q[0]!);
  while (q.length) {
    const k = q.pop()!;
    const x = k % grid.width;
    const y = Math.floor(k / grid.width);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      const nk = ny * grid.width + nx;
      if (seen.has(nk) || tileBlocked(grid, nx, ny)) continue;
      seen.add(nk);
      q.push(nk);
    }
  }
  return seen;
}

/**
 * 다락 집의 길이 이어져 있는지 (가구 충돌까지 넣은 지도): 문 앞에서 계단 아래까지 걸어갈 수 있고,
 * 다락은 빈 바닥 어디서든 바닥 문까지 걸어갈 수 있어야 (손님이 다락이나 계단 아래에 갇히지 않게)
 */
export function atticPathOk(grid: CollisionGrid): boolean {
  const main = reach(grid, DOOR_TILE);
  if (!main.has(STAIRS_FOOT.y * grid.width + STAIRS_FOOT.x)) return false;
  if (grid.height <= ATTIC_FLOOR.y) return true;
  if (!areaReachable(grid, ATTIC_FOOT, ATTIC_FLOOR)) return false;
  // 지하 단계 지도: 문 앞 → 거실 바닥 문 위, 지하는 빈 바닥 어디서든 사다리 아래까지
  if (grid.height <= CELLAR_FLOOR.y) return true;
  if (!main.has(TRAPDOOR_FOOT.y * grid.width + TRAPDOOR_FOOT.x)) return false;
  return areaReachable(grid, CELLAR_FOOT, CELLAR_FLOOR);
}

/** 이 집 가구로 다락(·지하) 길이 이어져 있는지 (그 단계 지도 기준 — 공사 접수·가구 놓기·밀기에 씀) */
export const atticDecorPathOk = (
  decor: Iterable<DecorRecord>,
  level: number = ATTIC_LEVEL,
): boolean => atticPathOk(decorGrid(houseInfo(Math.max(ATTIC_LEVEL, level)).grid, decor));

/** 계단이 놓일 자리(작은 방 31~32열 1~6줄)에 이미 놓인 가구가 있는지 (다락 공사 전에 확인 — 옮기고 공사) */
export function atticStairsBlocked(
  decor: readonly { x: number; y: number; kind: string; rot?: number; map?: string }[],
): boolean {
  return decor.some((d) => {
    if (d.map !== 'house' || !isDecorKind(d.kind)) return false;
    const [w, h] = decorFoot(d.kind, d.rot ?? 0);
    for (let y = d.y; y < d.y + h; y++)
      for (let x = d.x; x < d.x + w; x++) if (inRect(ATTIC_STAIRS, x, y)) return true;
    return false;
  });
}

/** 거실 바닥 문·닿는 자리(22~24열 8~10줄)에 이미 놓인 가구가 있는지 (지하 공사 전에 확인 — 옮기고 공사) */
export function cellarTrapdoorBlocked(
  decor: readonly { x: number; y: number; kind: string; rot?: number; map?: string }[],
): boolean {
  return decor.some((d) => {
    if (d.map !== 'house' || !isDecorKind(d.kind)) return false;
    const [w, h] = decorFoot(d.kind, d.rot ?? 0);
    for (let y = d.y; y < d.y + h; y++)
      for (let x = d.x; x < d.x + w; x++) if (inRect(TRAPDOOR_CLEAR, x, y)) return true;
    return false;
  });
}

/**
 * 작은 방 문 앞(칸막이 바로 왼쪽 열)이 이미 놓인 가구로 다 막혔는지. 새로 놓는 가구는 맵 점 small_room_door가
 * 막지만, 문틀이 생기기 전에 놓은 가구는 그대로라 공사 전에 확인 (막혔으면 옮기고 공사)
 */
export function smallRoomDoorBlocked(
  decor: readonly { x: number; y: number; kind: string; rot?: number; map?: string }[],
): boolean {
  const x = HOUSE_PARTITION_X - 1;
  return SMALL_ROOM_DOOR_ROWS.every((y) =>
    decor.some((d) => {
      if (d.map !== 'house' || !isDecorKind(d.kind) || !DECOR_BLOCKS[d.kind]) return false;
      const [w, h] = decorFoot(d.kind, d.rot ?? 0);
      return x >= d.x && x < d.x + w && y >= d.y && y < d.y + h;
    }),
  );
}

export const HOUSE_MAX_LEVEL = HOUSE_LEVELS.length - 1;

const levelDef = (level: number): HouseLevelDef =>
  HOUSE_LEVELS[Math.max(0, Math.min(HOUSE_MAX_LEVEL, level))]!;

/** 저장된 단계 (build는 빼고) */
const storedLevel = (h: Pick<HouseStyle, 'level'>): number =>
  Math.max(0, Math.min(HOUSE_MAX_LEVEL, h.level ?? 0));

/** 오늘 기준 집 단계: 공사가 오늘 06:00 이전에 끝났으면 그 단계 (저장 전에도 화면·충돌은 이것으로) */
export function houseLevelOf(h: Pick<HouseStyle, 'level' | 'build'>, today: number): number {
  const level = storedLevel(h);
  const b = h.build;
  return b && b.readyDay <= today ? Math.max(level, Math.min(HOUSE_MAX_LEVEL, b.level)) : level;
}

/** 공사 중인지 (시작했고 아직 06:00이 안 지남) */
export function houseBuilding(h: Pick<HouseStyle, 'build'>, today: number): boolean {
  return !!h.build && h.build.readyDay > today;
}

/** 다음 단계 (끝까지 넓혔으면 undefined) */
export function nextHouseLevel(
  h: Pick<HouseStyle, 'level' | 'build'>,
  today: number,
): HouseLevelDef | undefined {
  const lv = houseLevelOf(h, today);
  return lv < HOUSE_MAX_LEVEL ? levelDef(lv + 1) : undefined;
}

/**
 * 끝난 공사를 저장할 모양으로: "+1"이 아니라 공사한 단계로 맞춤 → 여러 번 불러도(06:00과 접속이 겹쳐도) 같음.
 * done = 이번에 완성된 단계 (아무것도 안 바뀌면 null)
 */
export function settleHouse(
  h: HouseStyle,
  today: number,
): { style: HouseStyle; done: number | null } {
  const b = h.build;
  if (!b || b.readyDay > today) return { style: h, done: null };
  // 이 서버가 모르는 단계의 공사(새 버전에서 접수한 뒤 되돌린 서버): 값을 치른 기록이니 지우지 않고 그대로 둠
  if (b.level > HOUSE_MAX_LEVEL) return { style: h, done: null };
  const level = houseLevelOf(h, today);
  const style: HouseStyle = { ...h, level };
  delete style.build;
  // 상량: 작은 방이 완성된 날 (그날로 고정 — 다시 불러도 같음)
  if (level >= HOUSE_RAISE_LEVEL && style.raised === undefined && b.level >= HOUSE_RAISE_LEVEL)
    style.raised = b.readyDay;
  return { style, done: level > storedLevel(h) ? level : null };
}

export type HouseFundResult =
  { ok: true; style: HouseStyle; moved: number } | { ok: false; error: string };

/** 저금통에 넣기: 다음 단계 골드까지만, 가진 골드까지만. moved만큼 골드를 빼는 것은 부르는 쪽 */
export function depositHouse(
  h: HouseStyle,
  gold: number,
  amount: number,
  today: number,
): HouseFundResult {
  if (!Number.isSafeInteger(amount) || amount <= 0)
    return { ok: false, error: '넣을 골드를 골라 주세요.' };
  if (houseBuilding(h, today))
    return { ok: false, error: '공사 중이에요. 내일 아침 06:00에 다 지어져요.' };
  const next = nextHouseLevel(h, today);
  if (!next) return { ok: false, error: '집을 끝까지 넓혔어요.' };
  const fund = h.fund ?? 0;
  const room = Math.max(0, next.gold - fund);
  if (room === 0) return { ok: false, error: '저금통이 다 찼어요. 공사를 시작할 수 있어요!' };
  const moved = Math.min(amount, room, Math.max(0, gold));
  if (moved <= 0) return { ok: false, error: '골드가 없어요.' };
  return { ok: true, moved, style: { ...h, fund: fund + moved } };
}

/** 저금통에서 꺼내기 (공사 전에는 언제든, 넣은 만큼까지). moved만큼 골드를 더하는 것은 부르는 쪽 */
export function withdrawHouse(h: HouseStyle, amount: number): HouseFundResult {
  if (!Number.isSafeInteger(amount) || amount <= 0)
    return { ok: false, error: '꺼낼 골드를 골라 주세요.' };
  const fund = h.fund ?? 0;
  const moved = Math.min(amount, fund);
  if (moved <= 0) return { ok: false, error: '저금통이 비어 있어요.' };
  return { ok: true, moved, style: { ...h, fund: fund - moved } };
}

export type HouseBuildResult =
  | { ok: true; style: HouseStyle; inventory: Inventory; changed: number[]; def: HouseLevelDef }
  | { ok: false; error: string };

/** 공사 시작: 저금통이 다 찼고 재료가 가방에 있으면 재료를 내고 저금통을 비움 → 다음 날 06:00 완성 */
export function startHouseBuild(
  h: HouseStyle,
  inv: Inventory,
  today: number,
  decor: Parameters<typeof smallRoomDoorBlocked>[0] = [],
): HouseBuildResult {
  if (houseBuilding(h, today))
    return { ok: false, error: '이미 공사 중이에요. 내일 아침 06:00에 다 지어져요.' };
  if (h.build && h.build.level > HOUSE_MAX_LEVEL)
    return { ok: false, error: '아직 끝나지 않은 공사 기록이 있어요. 운영자에게 알려 주세요.' };
  const next = nextHouseLevel(h, today);
  if (!next) return { ok: false, error: '집을 끝까지 넓혔어요.' };
  const fund = h.fund ?? 0;
  if (fund < next.gold)
    return {
      ok: false,
      error: `저금통이 아직 덜 찼어요. (${fund.toLocaleString('ko-KR')} / ${next.gold.toLocaleString('ko-KR')}G)`,
    };
  if (next.level === HOUSE_RAISE_LEVEL && smallRoomDoorBlocked(decor))
    return {
      ok: false,
      error: `작은 방 문이 날 자리(거실 오른쪽 벽 ${SMALL_ROOM_DOOR_ROWS.length}칸 앞)를 가구가 막고 있어요. 한 칸이라도 비워 주세요.`,
    };
  if (
    next.level === ATTIC_LEVEL &&
    (atticStairsBlocked(decor) ||
      !atticDecorPathOk(
        decor.filter((d) => d.map === 'house' && isDecorKind(d.kind)) as DecorRecord[],
      ))
  )
    return {
      ok: false,
      error:
        '다락 계단이 놓일 자리(작은 방 오른쪽 위 구석, 2칸 너비)에 가구가 있어요. 옮긴 뒤 공사해요.',
    };
  if (
    next.level === CELLAR_LEVEL &&
    (cellarTrapdoorBlocked(decor) ||
      !atticDecorPathOk(
        decor.filter((d) => d.map === 'house' && isDecorKind(d.kind)) as DecorRecord[],
        CELLAR_LEVEL,
      ))
  )
    return {
      ok: false,
      error:
        '지하 바닥 문이 날 자리(거실 오른쪽 아래 구석, 3칸 둘레)에 가구가 있거나 가는 길이 막혔어요. 옮긴 뒤 공사해요.',
    };
  const short = canPay(inv, 0, { gold: 0, items: next.items });
  if (short) return { ok: false, error: short };
  const paid = payItems(inv, next.items);
  // 끝난 공사가 저장되지 않은 채 남아 있으면 먼저 단계로 맞춘 뒤 새 공사
  const base = settleHouse(h, today).style;
  return {
    ok: true,
    def: next,
    inventory: paid.inventory,
    changed: paid.changed,
    style: { ...base, fund: fund - next.gold, build: { level: next.level, readyDay: today + 1 } },
  };
}

/** 판매 창 띠: "넓은 거실까지 2,140G 더 (저금통 860 / 3,000G)". 끝까지 넓혔으면 null */
export function houseGoalText(h: HouseStyle, gold: number, today: number): string | null {
  if (houseBuilding(h, today)) return '🔨 집 공사 중 — 내일 아침 06:00에 다 지어져요';
  const next = nextHouseLevel(h, today);
  if (!next) return null;
  const fund = h.fund ?? 0;
  const left = Math.max(0, next.gold - fund);
  if (left === 0)
    return `🏠 ${next.name} 저금통이 다 찼어요! 마을 상점 목공방 "집 늘리기"에서 공사를 시작해요`;
  const pocket = gold >= left ? ' · 지금 골드로 채울 수 있어요' : '';
  return `🏠 ${next.name}까지 ${left.toLocaleString('ko-KR')}G 더 (저금통 ${fund.toLocaleString('ko-KR')} / ${next.gold.toLocaleString('ko-KR')}G)${pocket}`;
}

/** 상량한 날 (게임 날짜): 작은 방이 끝났으면 그날 (저장 전 끝난 공사도), 아니면 -1 */
export function houseRaisedDay(
  h: Pick<HouseStyle, 'level' | 'build' | 'raised'>,
  today: number,
): number {
  if (houseLevelOf(h, today) < HOUSE_RAISE_LEVEL) return -1;
  if (h.raised !== undefined) return h.raised;
  const b = h.build;
  return b && b.readyDay <= today && b.level >= HOUSE_RAISE_LEVEL ? b.readyDay : -1;
}

/** 대들보 글씨: "새내기의 집 · 6년차 봄 18일 상량" */
export function raisedBeamText(ownerName: string, day: number): string {
  const year = Math.floor(day / DAYS_PER_YEAR) + 1;
  const ofYear = ((day % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR;
  const season = SEASONS[Math.floor(ofYear / DAYS_PER_SEASON)]!;
  const date = `${year}년차 ${SEASON_NAMES[season]} ${(ofYear % DAYS_PER_SEASON) + 1}일`;
  return `${ownerName ? `${ownerName}의 집 · ` : ''}${date} 상량`;
}

const MAT_NAMES: Record<string, string> = {
  wood: '나무',
  stone: '돌',
  iron_bar: '철 주괴',
  crystal: '수정',
};

/**
 * 너울(목공방 목수를 도와 집을 짓는 일꾼)의 집 이야기 (주민 대화 — residentTalk.ts houseTalk). 할 말이 없으면 undefined.
 * 공사 중·저금통이 다 참은 늘, 모으는 중은 짝수 날만 (같은 말이 매번 나오지 않게)
 */
export function carpenterLine(h: HouseStyle | undefined, today: number): string | undefined {
  if (!h) return undefined;
  if (houseBuilding(h, today)) {
    const name = levelDef(h.build!.level).name;
    if (h.build!.level >= CELLAR_LEVEL)
      return `바닥 문 아래로 사다리를 단단히 박아 둘게요. 수정 조각은 벽에 박아 두면 어두운 데서도 길이 보여요.`;
    if (h.build!.level >= ATTIC_LEVEL)
      return `다락 계단은 제가 한 칸씩 맞춰 둘게요. 내일 아침이면 지붕 아래 방이 열려 있을 거예요.`;
    return h.build!.level >= HOUSE_RAISE_LEVEL
      ? `${name} 대들보는 제가 다듬어 뒀어요. 내일 아침 상량할 때 이름을 새겨 줄게요.`
      : `${name} 공사는 제가 밤새 지켜볼게요. 등대 불 보듯이요. 내일 아침이면 다 돼 있을 거예요.`;
  }
  const next = nextHouseLevel(h, today);
  if (!next) return undefined;
  const fund = h.fund ?? 0;
  if (fund >= next.gold)
    return `저금통이 다 찼다고요? 목공방에서 공사를 시작하면 연장 챙겨서 바로 갈게요.`;
  if (fund > 0 && today % 2 === 0) {
    const mats = next.items.map((i) => MAT_NAMES[i.itemId] ?? '재료').join('·');
    return `${next.name} 지을 저금통이 차오르고 있네요. ${mats}는 미리 넉넉히 모아 두세요.`;
  }
  return undefined;
}

// ── 단계별 집 안 맵 ─────────────────────────────────────────

/** 천장(벽 밖) 테두리 장식 타일·충돌 타일 (client/scripts/lib/tiles.mjs IN_TOP·COLLIDE) */
const IN_TOP = 36;
const COLLIDE = 32;

const maps = new Map<number, TiledMap>();
const infos = new Map<number, MapInfo>();

/** 이 단계의 집 안 맵: 가장 넓은 맵을 왼쪽 위부터 단계 너비·높이로 자르고, 오른쪽 끝 한 줄을 천장 테두리로 막음 */
export function houseMapFor(level: number): TiledMap {
  const def = levelDef(level);
  const hit = maps.get(def.level);
  if (hit) return hit;
  const base = MAP_DATA.house;
  const w = Math.min(def.width, base.width);
  const hgt = Math.min(def.height, base.height);
  const map: TiledMap =
    w === base.width && hgt === base.height
      ? base
      : {
          ...base,
          width: w,
          height: hgt,
          layers: base.layers.map((l) => {
            if (!l.data) return l;
            const data: number[] = [];
            for (let y = 0; y < hgt; y++)
              for (let x = 0; x < w; x++) {
                const g = l.data[y * base.width + x] ?? 0;
                if (x < w - 1) data.push(g);
                else if (l.name === 'decor') data.push(IN_TOP);
                else if (l.name === 'collision') data.push(COLLIDE);
                else data.push(g);
              }
            return { ...l, width: w, height: hgt, data };
          }),
        };
  maps.set(def.level, map);
  return map;
}

/** 이 단계의 집 안 충돌·지점 */
export function houseInfo(level: number): MapInfo {
  const def = levelDef(level);
  let info = infos.get(def.level);
  if (!info) {
    info = mapInfoOf('house', houseMapFor(def.level));
    infos.set(def.level, info);
  }
  return info;
}
