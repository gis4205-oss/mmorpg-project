import type { MapId } from './constants.ts';
import type { Tool } from './farm.ts';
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
  /** 클라이언트 → 서버: 이동 입력 (MoveMessage). 위치는 보내지 않음 — 서버가 계산 */
  move: 'move',
  /** 클라이언트 → 서버: 도구 사용 (UseToolMessage) */
  useTool: 'useTool',
  /** 클라이언트 → 서버: 개발용 명령 (/time 등). 운영 서버에서는 무시 */
  dev: 'dev',
  /** 서버 → 클라이언트: 화면 알림 (NoticeMessage) */
  notice: 'notice',
  /** 서버 → 클라이언트: 서버 시계가 바뀜 (개발 명령). ClockMessage */
  clock: 'clock',
} as const;

export interface UseToolMessage {
  tool: Tool;
  /** 대상 타일 좌표 */
  x: number;
  y: number;
  /** 씨앗일 때 심을 작물 id */
  crop?: string;
}

export interface NoticeMessage {
  text: string;
  kind: 'info' | 'error' | 'harvest';
}

export interface ClockMessage {
  serverTimeMs: number;
}

export interface DevCommandMessage {
  command: string;
}

/**
 * Colyseus 룸 이름 = 맵 id. town은 모두가 같은 룸, farm은 owner마다 따로 (개인 농장).
 * 이름·외형은 서버가 DB의 캐릭터 정보로 정함.
 */
export interface JoinOptions {
  /** 어느 맵에서 포털을 타고 왔는지. 없으면 저장된 위치에서 시작. 도착 위치는 서버가 계산 */
  from?: MapId;
  /** farm 룸의 주인 계정 id (지금은 자기 농장만 들어갈 수 있음, 친구 방문은 M6) */
  owner?: string;
}

/** 입장할 때는 Colyseus auth 토큰(JWT)도 함께 보냄: client.auth.token = session.token */

export interface MoveMessage {
  /** 클라이언트가 1씩 올리는 입력 번호. 서버는 처리한 마지막 번호를 player.seq로 돌려줌 */
  seq: number;
  /** 눌린 방향키 비트 (encodeInput 참고) */
  input: number;
}

export interface WelcomeMessage {
  protocolVersion: number;
  sessionId: string;
  serverTimeMs: number;
  /** 월드 시작 시각. 클라이언트가 게임 시계를 스스로 계산할 때 사용 */
  worldEpochMs: number;
  gameTime: GameTime;
  db: 'ok' | 'unavailable';
}
