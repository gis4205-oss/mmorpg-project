import type { GameTime } from './gameClock.ts';

/**
 * 메시지 이름.
 * 서버가 입장 직후 바로 보내면 클라이언트가 핸들러를 등록하기 전에 도착해 버려질 수 있으므로,
 * 클라이언트가 준비된 뒤 hello를 보내고 서버가 welcome으로 답하는 방식을 씀.
 */
export const MESSAGE = {
  /** 클라이언트 → 서버: 준비 완료, 접속 정보 요청 */
  hello: 'hello',
  /** 서버 → 클라이언트: hello에 대한 답 */
  welcome: 'welcome',
} as const;

export interface WelcomeMessage {
  protocolVersion: number;
  sessionId: string;
  serverTimeMs: number;
  /** 월드 시작 시각. 클라이언트가 게임 시계를 스스로 계산할 때 사용 */
  worldEpochMs: number;
  gameTime: GameTime;
  db: 'ok' | 'unavailable';
}
