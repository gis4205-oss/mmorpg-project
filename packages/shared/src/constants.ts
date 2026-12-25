/** 클라이언트·서버가 같은 값을 쓰는 상수 */
export const PROTOCOL_VERSION = 163;

export const DEFAULT_SERVER_PORT = 2567;
export const DEFAULT_CLIENT_PORT = 5173;

/** 타일 한 칸 크기(px)와 기준 해상도 (docs/SPEC.md 3.1) */
export const TILE_SIZE = 16;
export const VIEW_WIDTH = 480;
export const VIEW_HEIGHT = 270;

/** 걷기 속도(px/초). 대각선도 같은 속도 */
export const WALK_SPEED = 80;

/** 구현된 맵 id. 맵 파일은 packages/client/public/assets/maps/<id>.json */
export const MAP_IDS = [
  'town',
  'farm',
  'forest',
  'deep_forest',
  'beach',
  'hill',
  'marsh',
  'cave',
  'cave2',
  'cave3',
  'house',
  'shops',
  'golden',
] as const;
export type MapId = (typeof MAP_IDS)[number];
export const isMapId = (v: unknown): v is MapId => MAP_IDS.includes(v as MapId);

/** Tiled 맵 레이어 이름 규칙: 이 4개만, 이 순서로 */
export const MAP_LAYERS = ['ground', 'decor', 'collision', 'objects'] as const;

export const MAP_NAMES: Record<MapId, string> = {
  town: '마을 광장',
  farm: '내 농장',
  forest: '바람숲',
  deep_forest: '깊은숲',
  beach: '조개해변',
  hill: '등대언덕',
  marsh: '물안개 습지',
  cave: '바람골 동굴',
  // 동굴 아래층 (caveFloors.ts)
  cave2: '수정 굴',
  cave3: '별돌 굴',
  house: '내 집',
  shops: '마을 상점',
  golden: '황금섬',
};

/** 주인이 있는 맵 (룸이 주인마다 따로): 농장과 집 안 */
export const isOwnedMap = (v: unknown): v is 'farm' | 'house' => v === 'farm' || v === 'house';
/** 나 혼자만 들어가는 맵 (룸이 사람마다 따로, 친구도 못 옴): 황금섬 (golden.ts) */
export const isPrivateMap = (v: unknown): v is 'golden' => v === 'golden';

/** 서버 시뮬레이션·상태 전송 주기 (20Hz). 클라이언트 예측도 같은 간격으로 계산 */
export const TICK_MS = 50;

/** 머리 위 이름 최대 길이 */
export const NAME_MAX_LENGTH = 12;
