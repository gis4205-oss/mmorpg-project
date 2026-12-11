// 섬 방문 허락 (서버 메모리): 초대장을 쓴 손님의 출입증, 섬 주인이 내보낸 손님 (그날 다시 못 옴).
// 서버가 다시 켜지면 비워짐 — 초대장 자체는 DB(Invitation)에 있음
import { VISIT_PASS_MS, kstDay } from '@mmo/shared';

const key = (guest: string, owner: string) => `${guest}>${owner}`;

export class IslandVisits {
  /** "손님 계정>주인 계정" → 출입증이 끝나는 시각 */
  private passes = new Map<string, number>();
  /** "손님 계정>주인 계정" → 내보낸 날 (KST) */
  private kicks = new Map<string, string>();
  /** 바뀌면 (서버 상태에 저장하려고, islandState.ts) */
  onChange: () => void = () => {};

  toJSON(now = Date.now()) {
    const day = kstDay(now);
    return {
      passes: [...this.passes].filter(([, until]) => until > now),
      kicks: [...this.kicks].filter(([, d]) => d === day),
    };
  }

  load(raw: unknown, now = Date.now()) {
    const r = (raw ?? {}) as { passes?: unknown; kicks?: unknown };
    const day = kstDay(now);
    if (Array.isArray(r.passes))
      for (const [k, until] of r.passes as [unknown, unknown][])
        if (typeof k === 'string' && typeof until === 'number' && until > now)
          this.passes.set(k, until);
    if (Array.isArray(r.kicks))
      for (const [k, d] of r.kicks as [unknown, unknown][])
        if (typeof k === 'string' && d === day) this.kicks.set(k, d);
  }

  /** 초대장을 써서 출입증을 받음 (농장 ↔ 집을 오가거나 다시 접속해도 VISIT_PASS_MS 동안) */
  grant(guest: string, owner: string, now = Date.now()) {
    this.passes.set(key(guest, owner), now + VISIT_PASS_MS);
    this.onChange();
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
    this.onChange();
  }

  /** 오늘 이 손님을 내보낸 주인 계정들 */
  kickedBy(guest: string, now = Date.now()): string[] {
    const day = kstDay(now);
    const out: string[] = [];
    for (const [k, d] of this.kicks)
      if (d === day && k.startsWith(`${guest}>`)) out.push(k.slice(guest.length + 1));
    return out;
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
  /** 바뀌면 (서버 상태에 저장하려고, islandState.ts) */
  onChange: () => void = () => {};

  toJSON(now = Date.now()) {
    return this.list(now);
  }

  load(raw: unknown, now = Date.now()) {
    if (!Array.isArray(raw)) return;
    for (const o of raw as Partial<OpenIsland>[]) {
      if (
        !o ||
        typeof o.accountId !== 'string' ||
        typeof o.characterId !== 'string' ||
        typeof o.name !== 'string' ||
        typeof o.island !== 'string' ||
        typeof o.until !== 'number' ||
        o.until <= now
      )
        continue;
      this.open.set(o.accountId, {
        accountId: o.accountId,
        characterId: o.characterId,
        name: o.name,
        island: o.island,
        openedAt: typeof o.openedAt === 'number' ? o.openedAt : now,
        until: o.until,
        stars: typeof o.stars === 'number' ? o.stars : 1,
      });
    }
  }

  set(o: OpenIsland) {
    this.open.set(o.accountId, o);
    this.onChange();
  }

  /** 공개 중인 섬의 섬·별점이 바뀜 */
  update(accountId: string, patch: Partial<Pick<OpenIsland, 'island' | 'stars'>>) {
    const o = this.open.get(accountId);
    if (!o) return;
    Object.assign(o, patch);
    this.onChange();
  }

  close(accountId: string) {
    this.open.delete(accountId);
    this.onChange();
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
