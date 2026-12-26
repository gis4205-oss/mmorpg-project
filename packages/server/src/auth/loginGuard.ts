// 로그인·가입 시도 제한. 게임 로그인과 웹 관리 페이지 로그인이 하나씩 따로 가짐
// (게임 쪽에서 일부러 틀려 운영자를 못 들어오게 하지 못하고, 관리 페이지는 더 엄하게)
// - IP: 실패 5번 → 1분 잠금 (관리 페이지 15분). 성공해도 지우지 않음 (내 계정으로 한 번 로그인해서 잠금을 피하지 못하게)
// - 계정: 실패 10번(15분 안) → 5분 잠금 (관리 페이지 15분). 여러 IP로 한 계정(운영자 등)을 노리는 것을 막음. 성공하면 초기화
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

/** 관리 페이지: 한 IP는 15분에 5번, 한 계정은 15분에 10번까지 틀릴 수 있음 */
export const adminIpLimiter = () =>
  new LoginLimiter({ maxFailures: 5, windowMs: 15 * 60_000, lockMs: 15 * 60_000 });
export const adminAccountLimiter = () =>
  new LoginLimiter({ maxFailures: 10, windowMs: 15 * 60_000, lockMs: 15 * 60_000 });

/** 틀림·잠김 알림 (운영자 첫 화면, admin/loginWatch.ts) */
export interface LoginTrouble {
  kind: 'fail' | 'lock';
  ip: string;
  /** 있는 계정일 때만 (없는 아이디는 적지 않음 — 비밀번호를 아이디 칸에 잘못 친 것일 수 있음) */
  username: string | null;
}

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
  /** 이 로그인을 쓸 수 있는 계정인지. 아니면 비밀번호가 맞는지 알려 주지 않고 틀린 것과 똑같이 답함 */
  accepts?: (account: AccountRecord) => boolean;
  onTrouble?: (t: LoginTrouble) => void;
  /** Caddy 뒤 (TRUST_PROXY=cloudflare) */
  behindProxy: boolean;
}

export class LoginGuard {
  constructor(private deps: LoginGuardDeps) {}

  ip(req: Request) {
    return clientIp(req, this.deps.behindProxy);
  }

  private locked(ms: number): LoginResult {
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
    const { ip: ips, account: accounts, onTrouble } = this.deps;
    const address = this.ip(req);
    const ip = `ip:${address}`;
    const username = normalizeUsername(rawName);
    const user = `user:${username}`;
    // 기다리는 일(DB·해시 비교)보다 먼저 자리를 차지함: 한꺼번에 보내 제한을 피하지 못하게
    const ipWait = await ips.acquire(ip);
    if (ipWait > 0) return this.locked(ipWait);
    let wrong = false;
    let right = false;
    let known: string | null = null;
    let lockedNow = false;
    try {
      const userWait = await accounts.acquire(user);
      if (userWait > 0) return this.locked(userWait);
      try {
        const found = usernameError(username)
          ? null
          : await this.deps.store.findAccountByUsername(username);
        if (found) known = username;
        const account = found && (this.deps.accepts?.(found) ?? true) ? found : null;
        const pw = typeof password === 'string' ? password.slice(0, 1024) : '';
        const ok = account ? await verifyPassword(account.passwordHash, pw) : await verifyDummy(pw);
        if (account && ok) {
          right = true;
          return { ok: true, account, username };
        }
        wrong = true;
        return { ok: false, status: 401, error: LOGIN_FAILED };
      } finally {
        // 없는 아이디는 계정 실패로 세지 않음 (아무 이름이나 보내 기록을 쌓지 못하게)
        lockedNow = accounts.release(user, wrong && known !== null);
        if (right) accounts.recordSuccess(user);
      }
    } finally {
      lockedNow = ips.release(ip, wrong) || lockedNow;
      if (wrong) onTrouble?.({ kind: lockedNow ? 'lock' : 'fail', ip: address, username: known });
    }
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
