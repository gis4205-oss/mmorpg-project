// 섬 방문 허락 (서버 메모리): 초대장을 쓴 손님의 출입증, 섬 주인이 내보낸 손님 (그날 다시 못 옴).
// 서버가 다시 켜지면 비워짐 — 초대장 자체는 DB(Invitation)에 있음
import { VISIT_PASS_MS, kstDay } from '@mmo/shared';

const key = (guest: string, owner: string) => `${guest}>${owner}`;

export class IslandVisits {
  /** "손님 계정>주인 계정" → 출입증이 끝나는 시각 */
  private passes = new Map<string, number>();
  /** "손님 계정>주인 계정" → 내보낸 날 (KST) */
  private kicks = new Map<string, string>();

  /** 초대장을 써서 출입증을 받음 (농장 ↔ 집을 오가거나 다시 접속해도 VISIT_PASS_MS 동안) */
  grant(guest: string, owner: string, now = Date.now()) {
    this.passes.set(key(guest, owner), now + VISIT_PASS_MS);
  }

  has(guest: string, owner: string, now = Date.now()): boolean {
    const until = this.passes.get(key(guest, owner));
    if (until === undefined) return false;
    if (until > now) return true;
    this.passes.delete(key(guest, owner));
    return false;
  }

  /** 주인이 내보냄: 출입증을 빼앗고 그날은 친구여도 못 들어옴 */
  kick(guest: string, owner: string, now = Date.now()) {
    this.passes.delete(key(guest, owner));
    this.kicks.set(key(guest, owner), kstDay(now));
  }

  kicked(guest: string, owner: string, now = Date.now()): boolean {
    const day = this.kicks.get(key(guest, owner));
    if (day === undefined) return false;
    if (day === kstDay(now)) return true;
    this.kicks.delete(key(guest, owner));
    return false;
  }
}

export interface OpenIsland {
  accountId: string;
  characterId: string;
  name: string;
  island: string;
  openedAt: number;
  until: number;
  /** 섬 별점 최고 */
  stars: number;
}

/** 오늘 공개한 섬 (서버 메모리, 오늘 KST가 끝나면 저절로 빠짐) */
export class OpenIslands {
  private open = new Map<string, OpenIsland>();

  set(o: OpenIsland) {
    this.open.set(o.accountId, o);
  }

  close(accountId: string) {
    this.open.delete(accountId);
  }

  get(accountId: string, now = Date.now()): OpenIsland | undefined {
    const o = this.open.get(accountId);
    if (o && o.until <= now) {
      this.open.delete(accountId);
      return undefined;
    }
    return o;
  }

  byCharacter(characterId: string, now = Date.now()): OpenIsland | undefined {
    for (const o of this.list(now)) if (o.characterId === characterId) return o;
    return undefined;
  }

  /** 최근에 연 것부터 */
  list(now = Date.now()): OpenIsland[] {
    for (const [k, o] of this.open) if (o.until <= now) this.open.delete(k);
    return [...this.open.values()].sort((a, b) => b.openedAt - a.openedAt);
  }
}
