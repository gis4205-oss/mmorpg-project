/** 클라이언트·서버가 같은 값을 쓰는 상수 */
export const PROTOCOL_VERSION = 1;

export const DEFAULT_SERVER_PORT = 2567;
export const DEFAULT_CLIENT_PORT = 5173;

/** Colyseus 룸 이름. M0에는 연결 확인용 lobby만 있음 */
export const ROOMS = {
  lobby: 'lobby',
} as const;
export type RoomName = (typeof ROOMS)[keyof typeof ROOMS];
