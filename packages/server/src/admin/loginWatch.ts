// 로그인 틀림·잠김을 며칠 동안 기억 → 운영자 첫 화면 "먼저 볼 것" (inbox.ts)
// 서버를 다시 켜도 남게 서버 상태에 저장 (몇 초 모아서 한 번에)
import type { Store } from '../store.ts';
import type { LoginTrouble } from '../auth/loginGuard.ts';

export const LOGIN_WATCH_KEY = 'loginWatch';
/** 이만큼만 기억 (오래된 것부터 버림) */
export const LOGIN_WATCH_MAX = 300;
const KEEP_MS = 7 * 86_400_000;
const SAVE_MS = 5_000;

export interface LoginEvent extends LoginTrouble {
  at: number;
  /** web = 운영자 페이지, game = 게임 (게임은 잠긴 것만 — 평소에 비밀번호를 틀리는 일은 흔함) */
  where: 'web' | 'game';
}

function isEvent(v: unknown): v is LoginEvent {
  const e = v as Partial<LoginEvent> | null;
  return (
    !!e &&
    typeof e === 'object' &&
    typeof e.at === 'number' &&
    (e.where === 'web' || e.where === 'game') &&
    (e.kind === 'fail' || e.kind === 'lock') &&
    typeof e.ip === 'string' &&
    (e.username === null || typeof e.username === 'string')
  );
}

export class LoginWatch {
  private events: LoginEvent[] = [];
  private timer: NodeJS.Timeout | null = null;
  private saving: Promise<void> = Promise.resolve();
  readonly ready: Promise<void>;

  constructor(
    private store: Pick<Store, 'getServerState' | 'setServerState'>,
    private now: () => number = Date.now,
  ) {
    this.ready = store
      .getServerState(LOGIN_WATCH_KEY)
      .then((v) => {
        // 읽는 사이에 온 것은 뒤에
        if (Array.isArray(v)) this.events = [...v.filter(isEvent), ...this.events];
        this.trim();
      })
      .catch((err: unknown) => console.error('[login] 로그인 기록을 읽지 못함', err));
  }

  note(where: LoginEvent['where'], t: LoginTrouble): void {
    if (where === 'game' && t.kind !== 'lock') return;
    this.events.push({ ...t, where, at: this.now() });
    this.trim();
    if (t.kind === 'lock')
      console.warn(`[login] ${where === 'web' ? '운영자 페이지' : '게임'} 로그인 잠김 (${t.ip})`);
    if (this.timer) return;
    this.timer = setTimeout(() => void this.flush(), SAVE_MS);
    this.timer.unref();
  }

  /** since 뒤의 것 (오래된 것부터) */
  since(ms: number): LoginEvent[] {
    const from = this.now() - ms;
    return this.events.filter((e) => e.at >= from);
  }

  flush(): Promise<void> {
    if (!this.timer) return this.saving;
    clearTimeout(this.timer);
    this.timer = null;
    this.saving = this.saving
      .then(() => this.ready)
      .then(() => this.store.setServerState(LOGIN_WATCH_KEY, this.events))
      .catch((err: unknown) => console.error('[login] 로그인 기록을 저장하지 못함', err));
    return this.saving;
  }

  private trim() {
    const from = this.now() - KEEP_MS;
    this.events = this.events.filter((e) => e.at >= from).slice(-LOGIN_WATCH_MAX);
  }
}
