// 로그인 API 호출과 토큰 보관
import {
  DEFAULT_SERVER_PORT,
  type ApiError,
  type CharacterInfo,
  type SessionInfo,
} from '@mmo/shared';

/**
 * 서버 주소.
 * - 개발: 같은 호스트의 2567 포트 (화면은 5173)
 * - 운영: 같은 주소. Caddy가 /api → 서버, /ws → Colyseus로 넘김 (docs/DEPLOY.md)
 * VITE_SERVER_URL로 직접 지정할 수도 있음 (예: https://game.chillguy.co.kr)
 */
function httpBase(): string {
  const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (fromEnv) return fromEnv.replace(/^ws/, 'http').replace(/\/ws\/?$/, '');
  if (import.meta.env.PROD) return location.origin;
  return `${location.protocol}//${location.hostname}:${DEFAULT_SERVER_PORT}`;
}

/** Colyseus 접속 주소 */
export function gameServerUrl(): string {
  const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
  const ws = (s: string) => s.replace(/^http/, 'ws');
  if (fromEnv) return ws(fromEnv);
  if (import.meta.env.PROD) return `${ws(location.origin)}/ws`;
  return ws(httpBase());
}

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfterSec?: number,
  ) {
    super(message);
  }
}

const TOKEN_KEY = 'mmo.token';

export const savedToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export function saveToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // 저장소를 못 쓰면 새로고침할 때마다 다시 로그인
  }
}

async function request<T>(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  token?: string,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${httpBase()}/api${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiRequestError(0, '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  }
  const data = (await res.json().catch(() => null)) as T | ApiError | null;
  if (!res.ok) {
    const err = data as ApiError | null;
    throw new ApiRequestError(
      res.status,
      err?.error ?? `요청 실패 (${res.status})`,
      err?.retryAfterSec,
    );
  }
  return data as T;
}

export const api = {
  signup: (username: string, password: string) =>
    request<SessionInfo>('POST', '/signup', { username, password }),
  login: (username: string, password: string) =>
    request<SessionInfo>('POST', '/login', { username, password }),
  me: (token: string) => request<SessionInfo>('GET', '/me', undefined, token),
  createCharacter: (token: string, name: string, look: number, island: string) =>
    request<CharacterInfo>('POST', '/character', { name, look, island }, token),
  /** 비밀번호 바꾸기 → 새 토큰 (예전 토큰은 모두 못 씀) */
  changePassword: (token: string, current: string, next: string) =>
    request<SessionInfo>('POST', '/password', { current, next }, token),
};
