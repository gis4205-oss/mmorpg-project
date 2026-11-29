/**
 * 실패 제한: 같은 키(IP 또는 계정)에서 실패가 maxFailures번 쌓이면 lockMs 동안 거부.
 * 실패 기록은 windowMs가 지나면 사라짐. recordSuccess는 그 키만 초기화 —
 * 로그인 API는 성공해도 IP 키는 지우지 않음 (내 계정으로 한 번 로그인해서 잠금을 피하지 못하게).
 * (서버 1대 기준, 메모리 보관)
 */
export interface LimiterOptions {
  maxFailures: number;
  windowMs: number;
  lockMs: number;
  now?: () => number;
}

interface Entry {
  failures: number[];
  lockedUntil: number;
}

export class LoginLimiter {
  private entries = new Map<string, Entry>();
  private now: () => number;

  constructor(private opts: LimiterOptions) {
    this.now = opts.now ?? Date.now;
  }

  /** 잠겨 있으면 남은 시간(ms), 아니면 0 */
  lockedFor(key: string): number {
    const e = this.entries.get(key);
    if (!e) return 0;
    return Math.max(0, e.lockedUntil - this.now());
  }

  recordFailure(key: string): void {
    const now = this.now();
    const e = this.entries.get(key) ?? { failures: [], lockedUntil: 0 };
    e.failures = e.failures.filter((t) => now - t < this.opts.windowMs);
    e.failures.push(now);
    if (e.failures.length >= this.opts.maxFailures) {
      e.lockedUntil = now + this.opts.lockMs;
      e.failures = [];
    }
    this.entries.set(key, e);
    if (this.entries.size > 10_000) this.prune();
  }

  recordSuccess(key: string): void {
    this.entries.delete(key);
  }

  private prune() {
    const now = this.now();
    for (const [key, e] of this.entries) {
      const stale = e.failures.every((t) => now - t >= this.opts.windowMs);
      if (e.lockedUntil < now && stale) this.entries.delete(key);
    }
  }
}
