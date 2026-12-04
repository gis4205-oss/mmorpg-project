/**
 * 접속 중인 사람 목록 (서버 1대 기준). 맵(룸)을 넘나드는 일 — 전체 채팅, 귓속말, 친구 접속 표시 — 을 맡음.
 * 맵 룸이 입장할 때 register, 나갈 때 unregister.
 */
import { MESSAGE, type FriendInfo, type FriendsMessage, type NoticeMessage } from '@mmo/shared';
import type { Store } from './store.ts';

export interface OnlinePlayer {
  accountId: string;
  characterId: string;
  name: string;
  sessionId: string;
  /** 있는 곳 ("마을 광장", "OO의 농장") */
  where: string;
  send(type: string, message: unknown): void;
}

/** 맵을 옮길 때 잠깐 나갔다 들어오는 것을 "접속 끊김"으로 알리지 않도록 조금 기다렸다 알림 */
const NOTIFY_DELAY_MS = 800;
/** 차단 목록 읽기가 실패했을 때 다시 읽는 간격 */
const BLOCK_RETRY_MS = 3000;

export class SocialHub {
  private byAccount = new Map<string, OnlinePlayer>();
  private byCharacter = new Map<string, OnlinePlayer>();
  private pendingNotify = new Map<string, ReturnType<typeof setTimeout>>();
  /** 접속 중인 사람의 차단 목록 (캐릭터 id → 차단한 캐릭터 id들) */
  private blockSets = new Map<string, Set<string>>();
  /** 신고 간격: "신고자→대상" → 마지막 신고 시각 */
  private lastReport = new Map<string, number>();
  /** 읽고 있는 차단 목록 (마지막으로 시작한 것만 씀) */
  private blockLoads = new Map<string, symbol>();
  private retries = new Set<ReturnType<typeof setTimeout>>();

  constructor(private store: Store) {}

  register(p: OnlinePlayer) {
    this.byAccount.set(p.accountId, p);
    this.byCharacter.set(p.characterId, p);
    this.notifyRelated(p.characterId);
    if (!this.blockSets.has(p.characterId)) this.loadBlocks(p.characterId);
  }

  /** 차단 목록 읽기. 실패하면 접속해 있는 동안 다시 읽음 (그동안은 남의 말을 받지 않음) */
  private loadBlocks(characterId: string) {
    const token = Symbol(characterId);
    this.blockLoads.set(characterId, token);
    void this.store
      .listBlocks(characterId)
      .then((list) => {
        if (this.blockLoads.get(characterId) !== token) return;
        this.blockLoads.delete(characterId);
        if (this.byCharacter.has(characterId))
          this.blockSets.set(characterId, new Set(list.map((b) => b.characterId)));
      })
      .catch((err: unknown) => {
        console.error('[social] 차단 목록 읽기 실패', err);
        if (this.blockLoads.get(characterId) !== token) return;
        const t = setTimeout(() => {
          this.retries.delete(t);
          // 그사이 나갔다 다시 들어와 새로 읽기 시작했으면 그쪽에 맡김
          if (this.blockLoads.get(characterId) !== token) return;
          if (this.byCharacter.has(characterId) && !this.blockSets.has(characterId))
            this.loadBlocks(characterId);
          else this.blockLoads.delete(characterId);
        }, BLOCK_RETRY_MS);
        t.unref?.();
        this.retries.add(t);
      });
  }

  /**
   * owner가 other를 차단했는지 (접속 중인 owner만, 바로 판정).
   * 접속했는데 아직 목록을 못 읽었으면 차단한 것으로 봄 — 차단한 사람의 말이 잠깐이라도 새지 않게
   */
  blocks(ownerId: string, otherId: string): boolean {
    const set = this.blockSets.get(ownerId);
    if (set) return set.has(otherId);
    return ownerId !== otherId && this.byCharacter.has(ownerId);
  }

  /** owner가 other를 차단했는지 (접속하지 않았으면 DB에서) */
  async blocksAsync(ownerId: string, otherId: string): Promise<boolean> {
    const set = this.blockSets.get(ownerId);
    return set ? set.has(otherId) : this.store.isBlocked(ownerId, otherId);
  }

  async setBlock(ownerId: string, otherId: string, on: boolean) {
    await this.store.setBlock(ownerId, otherId, on);
    const set = this.blockSets.get(ownerId);
    if (set) {
      if (on) set.add(otherId);
      else set.delete(otherId);
    } else if (this.byCharacter.has(ownerId)) this.loadBlocks(ownerId); // 읽는 중이면 바뀐 뒤로 다시 읽음
  }

  /** 신고 간격 확인 후 기록 (너무 이르면 false) */
  reportGate(reporterId: string, targetId: string, now: number, gapMs: number): boolean {
    const key = `${reporterId}→${targetId}`;
    if (now - (this.lastReport.get(key) ?? -Infinity) < gapMs) return false;
    this.lastReport.set(key, now);
    return true;
  }

  /** 신고 저장이 실패했을 때: 10분 제한을 풀어 바로 다시 보낼 수 있게 */
  reportFailed(reporterId: string, targetId: string) {
    this.lastReport.delete(`${reporterId}→${targetId}`);
  }

  /** 전체 채팅: 보낸 사람을 차단한 사람에게는 보내지 않음 */
  broadcastFrom(senderId: string, type: string, message: unknown) {
    for (const p of this.byAccount.values())
      if (!this.blocks(p.characterId, senderId)) p.send(type, message);
  }

  /** 이 접속이 아직 등록된 것일 때만 지움 (맵 이동 중 새 룸이 먼저 등록했을 수 있음) */
  unregister(accountId: string, sessionId: string) {
    const p = this.byAccount.get(accountId);
    if (!p || p.sessionId !== sessionId) return;
    this.byAccount.delete(accountId);
    this.byCharacter.delete(p.characterId);
    this.blockSets.delete(p.characterId);
    this.blockLoads.delete(p.characterId);
    this.notifyRelated(p.characterId);
  }

  byName(name: string): OnlinePlayer | undefined {
    const lower = name.toLowerCase();
    for (const p of this.byAccount.values()) if (p.name.toLowerCase() === lower) return p;
    return undefined;
  }

  online(characterId: string): OnlinePlayer | undefined {
    return this.byCharacter.get(characterId);
  }

  forEach(fn: (p: OnlinePlayer) => void) {
    for (const p of this.byAccount.values()) fn(p);
  }

  /** 전체 채팅 등 모두에게 */
  broadcast(type: string, message: unknown) {
    for (const p of this.byAccount.values()) p.send(type, message);
  }

  notice(characterId: string, text: string) {
    this.online(characterId)?.send(MESSAGE.notice, {
      text,
      kind: 'social',
    } satisfies NoticeMessage);
  }

  async friendsOf(characterId: string): Promise<FriendInfo[]> {
    const rows = await this.store.listFriends(characterId);
    return rows.map((r) => {
      const on = this.byCharacter.get(r.characterId);
      return { ...r, online: !!on, where: on?.where };
    });
  }

  /** 접속 중이면 친구 목록을 새로 보냄 */
  async pushFriends(characterId: string) {
    const p = this.byCharacter.get(characterId);
    if (!p) return;
    try {
      const friends = await this.friendsOf(characterId);
      p.send(MESSAGE.friends, { friends } satisfies FriendsMessage);
    } catch (err) {
      console.error('[social] 친구 목록 실패', err);
    }
  }

  /** 이 사람과 친구 관계인 사람들에게 목록을 다시 보냄 (접속·이동 표시) */
  private notifyRelated(characterId: string) {
    clearTimeout(this.pendingNotify.get(characterId));
    this.pendingNotify.set(
      characterId,
      setTimeout(() => {
        this.pendingNotify.delete(characterId);
        void this.store
          .listFriends(characterId)
          .then((rows) => Promise.all(rows.map((r) => this.pushFriends(r.characterId))))
          .catch((err: unknown) => console.error('[social] 알림 실패', err));
      }, NOTIFY_DELAY_MS),
    );
  }

  /** 서버 종료·테스트 정리 */
  dispose() {
    for (const t of this.pendingNotify.values()) clearTimeout(t);
    this.pendingNotify.clear();
    for (const t of this.retries) clearTimeout(t);
    this.retries.clear();
  }
}
