// 타일셋 tiles.png의 타일 번호 (Tiled GID, 1부터). 8열 × 5행 = 40칸 (5행은 집 안)
export const TILESET = { name: 'tiles', columns: 8, rows: 5, size: 16 };

export const T = {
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

  FOUNTAIN_TL: 17,
  FOUNTAIN_TR: 18,
  FOUNTAIN_BL: 19,
  FOUNTAIN_BR: 20,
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
  /** 열린 문 (지나갈 수 있음: 농장 집 → 집 안) */
  DOOR_OPEN: 31,
  COLLIDE: 32,

  // 집 안
  FLOOR: 33,
  IN_WALL: 34,
  IN_WINDOW: 35,
  IN_TOP: 36,
  DOORMAT: 37,
  /** 집 안 방명록 받침대 (decor 레이어, 지나갈 수 없음) */
  GUESTBOOK: 38,
};

/** decor 레이어에 놓이면 지나갈 수 없는 타일 */
export const BLOCKING_DECOR = new Set([
  T.WALL,
  T.WINDOW,
  T.DOOR,
  T.ROOF,
  T.ROOF_EAVE,
  T.TREE_TOP,
  T.TREE_TRUNK,
  T.FENCE,
  T.FOUNTAIN_TL,
  T.FOUNTAIN_TR,
  T.FOUNTAIN_BL,
  T.FOUNTAIN_BR,
  T.BENCH,
  T.BUSH,
  T.ROCK,
  T.BOARD,
  T.MAILBOX,
  T.SIGN,
  T.BIN,
  T.CHEST,
  T.FLOWER_POT,
  T.LAMP,
  T.IN_WALL,
  T.IN_WINDOW,
  T.IN_TOP,
  T.GUESTBOOK,
]);

/** ground 레이어에 있으면 지나갈 수 없는 타일 */
export const BLOCKING_GROUND = new Set([T.WATER]);
