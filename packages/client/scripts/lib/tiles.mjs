// 타일셋 tiles.png의 타일 번호 (Tiled GID, 1부터). 8열 × 8행 = 64칸 (5행은 집 안, 6·7행은 집 고치기 벽지·바닥, 8행은 큰 소품 — 게임은 props2.png로 그림)
export const TILESET = { name: 'tiles', columns: 8, rows: 8, size: 16 };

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
  /** 보이지 않는 막힌 칸 (그림 없음): 등대 탑처럼 따로 세운 그림 아래 (decor 레이어) */
  HIDDEN_BLOCK: 39,

  // 집 고치기 (shared houseStyle.ts). 맵에는 없고, 집 안 화면에서 벽지·바닥 칸을 바꿔 그림
  WALL_MINT: 41,
  WINDOW_MINT: 42,
  WALL_SKY: 43,
  WINDOW_SKY: 44,
  WALL_ROSE: 45,
  WINDOW_ROSE: 46,
  WALL_PANEL: 47,
  WINDOW_PANEL: 48,
  FLOOR_CHECK: 49,
  FLOOR_DARK: 50,
  FLOOR_STONE: 51,
  FLOOR_CARPET: 52,

  // 큰 소품 (decor 레이어, 막힘). 타일 칸은 Tiled에서 보는 작은 그림이고, 게임은 props2.png의 큰 그림을 세움
  // (client src/world/propView.ts). 2칸 넘는 것은 왼쪽 아래 칸에 이 번호, 나머지 칸은 HIDDEN_BLOCK
  BARREL: 57,
  CRATES: 58,
  STUMP: 59,
  /** 2×2 */
  WELL: 60,
  /** 2×1 */
  LOG_PILE: 61,
  /** 2×1 */
  BOULDER: 62,
  /** 2×1 꽃밭 상자 */
  PLANTER: 63,
  /** 2×1 */
  HAY: 64,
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
  T.HIDDEN_BLOCK,
  T.BARREL,
  T.CRATES,
  T.STUMP,
  T.WELL,
  T.LOG_PILE,
  T.BOULDER,
  T.PLANTER,
  T.HAY,
]);

/** ground 레이어에 있으면 지나갈 수 없는 타일 */
export const BLOCKING_GROUND = new Set([T.WATER]);
