/** 클라이언트·서버가 같은 값을 쓰는 상수 */
export const PROTOCOL_VERSION = 1;

export const DEFAULT_SERVER_PORT = 2567;
export const DEFAULT_CLIENT_PORT = 5173;

/** Colyseus 룸 이름. M0에는 연결 확인용 lobby만 있음 */
export const ROOMS = {
  lobby: 'lobby',
} as const;
export type RoomName = (typeof ROOMS)[keyof typeof ROOMS];

/** 타일 한 칸 크기(px)와 기준 해상도 (docs/SPEC.md 3.1) */
export const TILE_SIZE = 16;
export const VIEW_WIDTH = 480;
export const VIEW_HEIGHT = 270;

/** 걷기 속도(px/초). 대각선도 같은 속도 */
export const WALK_SPEED = 80;

/** 구현된 맵 id. 맵 파일은 packages/client/public/assets/maps/<id>.json */
export const MAP_IDS = ['town', 'farm'] as const;
export type MapId = (typeof MAP_IDS)[number];
export const isMapId = (v: unknown): v is MapId => MAP_IDS.includes(v as MapId);

/** Tiled 맵 레이어 이름 규칙: 이 4개만, 이 순서로 */
export const MAP_LAYERS = ['ground', 'decor', 'collision', 'objects'] as const;

export const MAP_NAMES: Record<MapId, string> = {
  town: '마을 광장',
  farm: '내 농장',
};
