// 로그인·가입 시도 제한 (게임 로그인과 웹 관리 페이지 로그인이 같이 씀)
// - IP: 실패 5번 → 1분 잠금. 성공해도 지우지 않음 (내 계정으로 한 번 로그인해서 잠금을 피하지 못하게)
// - 계정: 실패 10번(15분 안) → 5분 잠금. 여러 IP로 한 계정(운영자 등)을 노리는 것을 막음. 성공하면 초기화
// - 가입: 같은 IP에서 1시간에 5개까지 (계정을 마구 만들어 제한을 피하지 못하게)
import type { Request } from 'express';
import { normalizeUsername, usernameError } from '@mmo/shared';
import type { AccountRecord, Store } from '../store.ts';
import { clientIp } from './clientIp.ts';
import { LoginLimiter } from './limiter.ts';
import { verifyDummy, verifyPassword } from './password.ts';

export const LOGIN_FAILED = '아이디 또는 비밀번호가 틀렸습니다.';

export const defaultAccountLimiter = () =>
  new LoginLimiter({ maxFailures: 10, windowMs: 15 * 60_000, lockMs: 5 * 60_000 });
export const defaultSignupLimiter = () =>
  new LoginLimiter({ maxFailures: 5, windowMs: 60 * 60_000, lockMs: 60 * 60_000 });

export type LoginResult =
  | { ok: true; account: AccountRecord; username: string }
  | { ok: false; status: number; error: string; retryAfterSec?: number };

export interface LoginGuardDeps {
  store: Store;
  /** IP별 */
  ip: LoginLimiter;
  /** 계정별 */
  account: LoginLimiter;
  signup: LoginLimiter;
  /** Caddy 뒤 (TRUST_PROXY=cloudflare) */
  behindProxy: boolean;
}

export class LoginGuard {
  constructor(private deps: LoginGuardDeps) {}

  ip(req: Request) {
    return clientIp(req, this.deps.behindProxy);
  }

  private locked(key: string, limiter: LoginLimiter): LoginResult | null {
    const ms = limiter.lockedFor(key);
    if (ms <= 0) return null;
    const retryAfterSec = Math.ceil(ms / 1000);
    return {
      ok: false,
      status: 429,
      error: `로그인 시도가 너무 많습니다. ${retryAfterSec}초 뒤에 다시 시도해 주세요.`,
      retryAfterSec,
    };
  }

  /** 아이디·비밀번호 확인 (잠금·실패 기록 포함). 차단·역할은 부른 쪽이 확인 */
  async login(req: Request, rawName: unknown, password: unknown): Promise<LoginResult> {
    const ip = `ip:${this.ip(req)}`;
    const username = normalizeUsername(rawName);
    const user = `user:${username}`;
    const lock = this.locked(ip, this.deps.ip) ?? this.locked(user, this.deps.account);
    if (lock) return lock;

    const account = usernameError(username)
      ? null
      : await this.deps.store.findAccountByUsername(username);
    const pw = typeof password === 'string' ? password.slice(0, 1024) : '';
    const ok = account ? await verifyPassword(account.passwordHash, pw) : await verifyDummy(pw);
    if (!account || !ok) {
      this.deps.ip.recordFailure(ip);
      if (account) this.deps.account.recordFailure(user);
      return { ok: false, status: 401, error: LOGIN_FAILED };
    }
    this.deps.account.recordSuccess(user);
    return { ok: true, account, username };
  }

  /** 가입 가능하면 null, 아니면 막는 이유 */
  signupBlocked(req: Request): LoginResult | null {
    const key = `signup:${this.ip(req)}`;
    const ms = this.deps.signup.lockedFor(key);
    if (ms <= 0) return null;
    const retryAfterSec = Math.ceil(ms / 1000);
    return {
      ok: false,
      status: 429,
      error: `가입을 너무 많이 했어요. ${Math.ceil(retryAfterSec / 60)}분 뒤에 다시 해 주세요.`,
      retryAfterSec,
    };
  }

  recordSignup(req: Request) {
    this.deps.signup.recordFailure(`signup:${this.ip(req)}`);
  }
}
