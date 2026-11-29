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

export class SocialHub {
  private byAccount = new Map<string, OnlinePlayer>();
  private byCharacter = new Map<string, OnlinePlayer>();
  private pendingNotify = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(private store: Store) {}

  register(p: OnlinePlayer) {
    this.byAccount.set(p.accountId, p);
    this.byCharacter.set(p.characterId, p);
    this.notifyRelated(p.characterId);
  }

  /** 이 접속이 아직 등록된 것일 때만 지움 (맵 이동 중 새 룸이 먼저 등록했을 수 있음) */
  unregister(accountId: string, sessionId: string) {
    const p = this.byAccount.get(accountId);
    if (!p || p.sessionId !== sessionId) return;
    this.byAccount.delete(accountId);
    this.byCharacter.delete(p.characterId);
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
  }
}
