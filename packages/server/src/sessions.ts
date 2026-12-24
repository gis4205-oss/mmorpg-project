import type { MapId } from '@mmo/shared';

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

/** 맵을 떠난 자리: 다음 룸이 "포털을 타고 왔다(from)"는 말을 믿어도 되는지 확인할 때 씀 */
export interface MapExit {
  /** 떠난 맵 */
  map: MapId;
  /** 떠날 때 서버 위치에서 닿을 만한 포털(·비행장)의 목적지 */
  near: MapId[];
  /** 떠난 맵의 주인 (섬·집 — 다른 주인의 섬 집 문 앞에 내리지 않게) */
  owner?: string;
  at: number;
}

/** 떠난 자리는 이만큼만 믿음 (맵 이동은 보통 1초 안에 끝남. 느린 휴대폰·재접속 여유) */
export const EXIT_TTL_MS = 60_000;

export class SessionRegistry {
  private byAccount = new Map<string, ActiveSession>();
  /** 계정마다 마지막으로 떠난 맵·자리 */
  private exits = new Map<string, MapExit>();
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

  /** 접속하지 않은 사람의 DB를 운영자가 고치는 중 */
  private edits = new Map<string, Promise<unknown>>();

  /**
   * 접속하지 않은 사람의 저장된 경제를 읽고 고침. 접속 중이거나 나가면서 저장하는 중이거나 다른 고치기 중이면 null.
   * 고치는 동안 들어온 접속은 끝날 때까지 기다림(edited) — 옛 값을 읽거나 늦은 저장이 고친 것을 덮지 않게
   */
  async edit<T>(accountId: string, fn: () => Promise<T>): Promise<T | null> {
    if (this.byAccount.has(accountId) || this.handoff.has(accountId) || this.edits.has(accountId))
      return null;
    const run = fn();
    this.edits.set(accountId, run);
    try {
      return await run;
    } finally {
      this.edits.delete(accountId);
    }
  }

  /** 운영자가 고치는 중이면 끝날 때까지 */
  async edited(accountId: string): Promise<void> {
    await this.edits.get(accountId)?.catch(() => {});
  }

  /** 맵을 떠남 (onLeave 시작, 또는 다른 곳에서 다시 접속해 인계할 때) */
  noteExit(accountId: string, exit: MapExit): void {
    this.exits.set(accountId, exit);
    // 오래된 기록 정리 (계정 수만큼만 쌓이지만, 서버를 오래 켜 둘 때를 위해)
    if (this.exits.size > 2000)
      for (const [id, e] of this.exits) if (exit.at - e.at > EXIT_TTL_MS) this.exits.delete(id);
  }

  /**
   * 방금 from 맵의 to로 가는 포털(·비행장) 옆에서 떠났는지.
   * owner: 들어가는 맵이 섬·집이면 그 주인 — 떠난 맵도 같은 주인이어야 함 (내 집에서 나와 친구 섬 집 문 앞에 내리지 않게)
   */
  cameFrom(accountId: string, from: MapId, to: MapId, now = Date.now(), owner?: string): boolean {
    const e = this.exits.get(accountId);
    return (
      !!e &&
      e.map === from &&
      now - e.at <= EXIT_TTL_MS &&
      e.near.includes(to) &&
      (owner === undefined || e.owner === owner)
    );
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
