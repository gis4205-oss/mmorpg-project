// 타일셋 tiles.png의 타일 번호 (Tiled GID, 1부터) — 섬 생성기(island.ts)처럼 지도를 코드로 만들 때 씀.
// client/scripts/lib/tiles.mjs와 같아야 함 (client/test/tileIds.test.ts가 확인)

export const TILESET_INFO = { name: 'tiles', columns: 8, rows: 8, size: 16 } as const;

export const TILE = {
  GRASS: 1,
  GRASS_FLOWERS: 2,
  GRASS_TUFT: 3,
  PATH: 4,
  PLAZA: 5,
  WATER: 6,
  SAND: 7,
  SOIL: 8,
  WALL: 9,
  WINDOW: 10,
  DOOR: 11,
  ROOF: 12,
  ROOF_EAVE: 13,
  TREE_TOP: 14,
  TREE_TRUNK: 15,
  FENCE: 16,
  BENCH: 21,
  BUSH: 22,
  ROCK: 23,
  BOARD: 24,
  MAILBOX: 25,
  SIGN: 26,
  BIN: 27,
  CHEST: 28,
  FLOWER_POT: 29,
  LAMP: 30,
  DOOR_OPEN: 31,
  COLLIDE: 32,
  HIDDEN_BLOCK: 39,
  BARREL: 57,
  CRATES: 58,
  STUMP: 59,
  WELL: 60,
  LOG_PILE: 61,
  BOULDER: 62,
  PLANTER: 63,
  HAY: 64,
} as const;

/** decor 레이어에 놓이면 지나갈 수 없는 타일 (tiles.mjs BLOCKING_DECOR 중 섬에서 쓰는 것 포함 전부) */
export const BLOCKING_DECOR_TILES: ReadonlySet<number> = new Set([
  9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 34, 35, 36,
  38, 39, 57, 58, 59, 60, 61, 62, 63, 64,
]);

/** ground 레이어에 있으면 지나갈 수 없는 타일 */
export const BLOCKING_GROUND_TILES: ReadonlySet<number> = new Set([TILE.WATER]);
