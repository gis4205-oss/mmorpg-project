// 게임 안 "운영 모드": 운영자 페이지에서 켜 준 동안만 (30분) 게임 채팅 운영자 명령을 씀.
// 켤 때 접속해 있던 기기(게임 로그인 토큰 + 접속 주소)에만 묶음:
// - 맵을 옮기거나 잠깐 끊겼다 다시 들어와도 이어짐
// - 다른 기기에서 같은 계정으로 들어오면 (비밀번호·토큰이 샜을 때) 바로 꺼짐
// - 비밀번호를 바꾸거나 역할을 바꾸거나 로그인을 끊으면 (토큰 버전이 오름) 접속이 남아 있어도 꺼짐
// 메모리에만 있음 → 서버를 다시 켜면 모두 꺼짐
import { createHash } from 'node:crypto';
import { GM_MODE_MS } from '@mmo/shared';
import { addressFrom } from '../auth/clientIp.ts';

/** 나간 뒤 이만큼 안에 돌아오지 않으면 꺼짐 */
export const GM_MODE_AWAY_MS = 2 * 60_000;

interface Conn {
  sessionId: string;
  device: string;
  /** 접속할 때 토큰의 버전 */
  tv: number;
  /** 나간 때 (접속 중이면 null) */
  leftAt: number | null;
}

/** 접속 하나를 알아보는 데 쓰는 것 (colyseus AuthContext에서) */
export interface ConnInfo {
  token?: string;
  headers: { get(name: string): string | null };
  ip?: string | string[];
}

export class GmModeBoard {
  private conns = new Map<string, Conn>();
  private open = new Map<string, { device: string; until: number }>();

  constructor(
    private behindProxy = false,
    private now: () => number = Date.now,
  ) {}

  /** 기기 표시 (토큰 자체는 남기지 않음) */
  deviceOf(c: ConnInfo): string {
    const ip = Array.isArray(c.ip) ? (c.ip[0] ?? '') : (c.ip ?? '');
    const address = addressFrom((h) => c.headers.get(h), ip, this.behindProxy);
    return createHash('sha256')
      .update(`${c.token ?? ''}\n${address}`)
      .digest('base64url');
  }

  /** 게임에 들어옴 (맵을 옮길 때마다). 다른 기기라서 운영 모드가 꺼졌으면 true */
  enter(accountId: string, sessionId: string, device: string, tv = 0): boolean {
    const before = this.conns.get(accountId);
    this.conns.set(accountId, { sessionId, device, tv, leftAt: null });
    const o = this.live(accountId);
    if (!o) return false;
    const away = before?.leftAt != null && this.now() - before.leftAt > GM_MODE_AWAY_MS;
    if (o.device === device && !away) return false;
    this.open.delete(accountId);
    return true;
  }

  leave(accountId: string, sessionId: string): void {
    const c = this.conns.get(accountId);
    if (c?.sessionId !== sessionId) return;
    // 운영 모드가 열린 사람만 돌아오기를 기다림
    if (this.live(accountId)) c.leftAt = this.now();
    else this.conns.delete(accountId);
  }

  /** 지금 접속해 있는 기기 (접속 중이 아니면 null). 켜기 단추가 이것을 돌려보내, 본 것과 다른 기기에 켜지 않게 */
  connected(accountId: string): string | null {
    const c = this.conns.get(accountId);
    return c && c.leftAt === null ? c.device : null;
  }

  /** 지금 접속해 있는 기기에 켬. 접속 중이 아니거나, device가 아니거나, 무효가 된 로그인이면 null */
  turnOn(accountId: string, device: string, tokenVersion = 0): number | null {
    const c = this.conns.get(accountId);
    if (!c || c.leftAt !== null || c.device !== device || c.tv !== tokenVersion) return null;
    const until = this.now() + GM_MODE_MS;
    this.open.set(accountId, { device: c.device, until });
    return until;
  }

  /** 켜져 있었으면 true */
  turnOff(accountId: string): boolean {
    const was = !!this.live(accountId);
    this.open.delete(accountId);
    return was;
  }

  /** 켜져 있으면 끝나는 시각 */
  until(accountId: string): number | null {
    return this.live(accountId)?.until ?? null;
  }

  /** 이 접속이 지금 운영자 명령을 써도 되는지 */
  allows(accountId: string, sessionId: string, tokenVersion = 0): boolean {
    const c = this.conns.get(accountId);
    if (!this.live(accountId) || c?.sessionId !== sessionId) return false;
    if (c.tv === tokenVersion) return true;
    this.open.delete(accountId);
    return false;
  }

  private live(accountId: string) {
    const o = this.open.get(accountId);
    if (o && o.until <= this.now()) {
      this.open.delete(accountId);
      return undefined;
    }
    return o;
  }
}
