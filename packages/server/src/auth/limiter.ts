/**
 * 실패 제한: 같은 키(IP 또는 계정)에서 실패가 maxFailures번 쌓이면 lockMs 동안 거부.
 * 실패 기록은 windowMs가 지나면 사라짐. recordSuccess는 그 키만 초기화 —
 * 로그인 API는 성공해도 IP 키는 지우지 않음 (내 계정으로 한 번 로그인해서 잠금을 피하지 못하게).
 * (서버 1대 기준, 메모리 보관)
 *
 * 확인하는 동안(DB·해시 비교를 기다리는 사이)에는 acquire로 자리를 하나 차지하고 release로 돌려줌.
 * 실패 수 + 확인 중인 수가 maxFailures를 넘지 않으므로, 한꺼번에 수백 번을 보내도 그만큼만 맞춰 볼 수 있음.
 * 자리가 없으면 앞 사람이 끝날 때까지 기다림 (같은 집에서 여럿이 동시에 로그인해도 거절되지 않게)
 */
/** 자리를 기다리는 요청은 모두 합쳐 이만큼까지 (넘으면 바로 거절) */
export const MAX_WAITING = 100;
/** 자리를 기다리는 가장 긴 시간 (DB가 멈춰도 요청이 끝없이 쌓이지 않게) */
export const WAIT_MS = 10_000;
/** 너무 붐벼 거절할 때 다시 해 볼 시간 */
export const BUSY_MS = 1_000;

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
  /** 지금 확인 중인 수 */
  private pending = new Map<string, number>();
  /** 자리를 기다리는 요청 */
  private queue = new Map<string, (() => void)[]>();
  private waiting = 0;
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

  /** 자리를 얻으면 0, 잠겼거나 너무 붐비면 다시 해 볼 때까지 남은 ms. 0이면 반드시 release를 부를 것 */
  async acquire(key: string, waitMs = WAIT_MS): Promise<number> {
    const giveUpAt = Date.now() + waitMs;
    for (;;) {
      const locked = this.lockedFor(key);
      if (locked > 0) return locked;
      const pending = this.pending.get(key) ?? 0;
      if (this.recentFailures(key) + pending < this.opts.maxFailures) {
        this.pending.set(key, pending + 1);
        return 0;
      }
      if (this.waiting >= MAX_WAITING) return BUSY_MS;
      this.waiting++;
      const woke = await new Promise<boolean>((done) => {
        const wake = () => {
          clearTimeout(timer);
          done(true);
        };
        const timer = setTimeout(
          () => {
            const left = (this.queue.get(key) ?? []).filter((w) => w !== wake);
            if (left.length) this.queue.set(key, left);
            else this.queue.delete(key);
            done(false);
          },
          Math.max(0, giveUpAt - Date.now()),
        );
        const q = this.queue.get(key);
        if (q) q.push(wake);
        else this.queue.set(key, [wake]);
      });
      this.waiting--;
      if (!woke) return BUSY_MS;
    }
  }

  /** 자리를 돌려주고, 틀렸으면 실패로 셈. 이 실패로 잠겼으면 true */
  release(key: string, failed: boolean): boolean {
    const left = (this.pending.get(key) ?? 1) - 1;
    if (left > 0) this.pending.set(key, left);
    else this.pending.delete(key);
    if (failed) this.recordFailure(key);
    const q = this.queue.get(key);
    this.queue.delete(key);
    for (const wake of q ?? []) wake();
    return failed && this.lockedFor(key) > 0;
  }

  private recentFailures(key: string): number {
    const now = this.now();
    const e = this.entries.get(key);
    return e ? e.failures.filter((t) => now - t < this.opts.windowMs).length : 0;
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
