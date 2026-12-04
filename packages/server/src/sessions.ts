/**
 * 계정마다 "지금 살아 있는 접속" 하나를 기억 (서버 1대 기준).
 * - 같은 계정이 다시 들어오면 이전 접속의 위치를 먼저 저장하고 끊음 (중복 접속 방지)
 * - 맵 이동 중 이전 룸의 늦은 저장이 새 위치를 덮어쓰지 않도록, 저장은 살아 있는 접속만 함
 */
export interface ActiveSession {
  sessionId: string;
  /** 이 접속의 현재 위치를 DB에 저장 */
  save: () => Promise<void>;
  /** 이 접속을 끊음 */
  kick: () => void;
}

export class SessionRegistry {
  private byAccount = new Map<string, ActiveSession>();
  /** 계정마다 진행 중인 인계(이전 접속 저장·끊기). 다음 인계는 앞 인계가 끝난 뒤에 */
  private handoff = new Map<string, Promise<void>>();

  /**
   * 새 접속을 등록하고, 있던 접속은 저장 후 끊음.
   * 인계는 계정마다 차례로: A → B → C가 빠르게 들어와도 C는 A의 저장이 끝난 뒤에 경제를 읽음
   * (B가 A를 기다리는 동안 C가 B만 정리하고 A의 저장 전에 읽으면 낡은 값을 다시 저장할 수 있음)
   */
  async claim(accountId: string, next: ActiveSession): Promise<void> {
    const prev = this.byAccount.get(accountId);
    this.byAccount.set(accountId, next);
    const before = this.handoff.get(accountId) ?? Promise.resolve();
    const mine = before
      .catch(() => {})
      .then(async () => {
        if (!prev || prev.sessionId === next.sessionId) return;
        try {
          await prev.save();
        } finally {
          prev.kick();
        }
      });
    this.handoff.set(accountId, mine);
    try {
      await mine;
    } finally {
      if (this.handoff.get(accountId) === mine) this.handoff.delete(accountId);
    }
  }

  isActive(accountId: string, sessionId: string): boolean {
    return this.byAccount.get(accountId)?.sessionId === sessionId;
  }

  release(accountId: string, sessionId: string): void {
    if (this.isActive(accountId, sessionId)) this.byAccount.delete(accountId);
  }

  get size() {
    return this.byAccount.size;
  }
}
