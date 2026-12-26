// 계정·캐릭터 입력 규칙과 API 형식 (클라이언트는 미리 안내, 서버는 반드시 다시 검사)
import { isMapId, type MapId } from './constants.ts';

/** 아이디: 4~16자 영문·숫자. 대소문자 구분 없이 소문자로 저장 */
export const USERNAME_PATTERN = /^[a-z0-9]{4,16}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
/** 운영자 페이지 계정의 비밀번호는 이만큼 길게 */
export const ADMIN_PASSWORD_MIN = 20;
/** 캐릭터 이름: 2~12자 한글·영문·숫자 */
export const CHARACTER_NAME_PATTERN = /^[가-힣a-zA-Z0-9]{2,12}$/;
/** 외형 프리셋 수 (player.png 세로 4묶음) */
export const LOOK_COUNT = 4;

export const normalizeUsername = (raw: unknown) =>
  typeof raw === 'string' ? raw.trim().toLowerCase() : '';

export function usernameError(raw: unknown): string | null {
  return USERNAME_PATTERN.test(normalizeUsername(raw))
    ? null
    : '아이디는 4~16자 영문·숫자로 정해 주세요.';
}

export function passwordError(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length < PASSWORD_MIN)
    return `비밀번호는 ${PASSWORD_MIN}자 이상이어야 합니다.`;
  if (raw.length > PASSWORD_MAX) return `비밀번호는 ${PASSWORD_MAX}자 이하로 해 주세요.`;
  return null;
}

export function characterNameError(raw: unknown): string | null {
  const name = typeof raw === 'string' ? raw.trim() : '';
  return CHARACTER_NAME_PATTERN.test(name) ? null : '이름은 2~12자 한글·영문·숫자로 정해 주세요.';
}

export const isLook = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) < LOOK_COUNT;

// ── HTTP API (/api/*) ───────────────────────────────────

export interface CharacterInfo {
  name: string;
  look: number;
  /** 마지막으로 있던 맵. 로그인하면 이 맵의 룸에 들어감 */
  currentMap: MapId;
  /** 내 농장 섬 시드 (island.ts, 없으면 classic) */
  island?: string;
}

/** POST /api/signup, POST /api/login, GET /api/me 응답 */
export interface SessionInfo {
  token: string;
  accountId: string;
  username: string;
  character: CharacterInfo | null;
}

/** 실패 응답 공통 형식 */
export interface ApiError {
  error: string;
  /** 로그인 제한에 걸렸을 때 다시 시도할 수 있기까지 남은 초 */
  retryAfterSec?: number;
}

export const toMapId = (v: unknown): MapId => (isMapId(v) ? v : 'town');

/** 룸 연결이 끊긴 이유 (Colyseus close code, 4000번대는 앱이 정함) */
// Colyseus가 4000~4010을 씀 (4001 서버 종료, 4002 오류, 4003 다시 잇기 실패 …) → 게임 것은 41xx
// (겹쳐서 다시 잇기에 실패했는데 "운영자가 접속을 차단했습니다"가 뜨던 것)
export const CLOSE_CODE = {
  /** 같은 계정으로 다른 곳에서 접속함 */
  duplicateLogin: 4101,
  /** 운영자가 접속을 끊음 */
  kicked: 4102,
  /** 접속이 차단됨 */
  banned: 4103,
  /** 점검 시작 (예약한 점검 시각이 됨) */
  maintenance: 4104,
  /** 섬 주인이 내보냈는데 마을로 옮겨 가지 않음 (다시 접속하면 마을에서) */
  visitorKicked: 4105,
} as const;
