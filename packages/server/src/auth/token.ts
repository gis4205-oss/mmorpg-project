import { randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';

export interface TokenClaims {
  /** 계정 id */
  sub: string;
  username: string;
  /** 계정의 토큰 버전 (계정 쪽 값이 올라가면 이 토큰은 무효) */
  tv?: number;
}

/** game = 게임 화면, admin = 웹 관리 페이지 (짧게 살고 관리 API에서만 받음) */
export type TokenAudience = 'game' | 'admin';

const ISSUER = 'mmo';
export const TOKEN_TTL = '7d';
export const ADMIN_TOKEN_TTL = '2h';

export class TokenService {
  private key: Uint8Array;

  constructor(secret: string) {
    if (secret.length < 32) throw new Error('JWT_SECRET은 32자 이상이어야 합니다');
    this.key = new TextEncoder().encode(secret);
  }

  sign(claims: TokenClaims, audience: TokenAudience = 'game'): Promise<string> {
    return (
      new SignJWT({ username: claims.username, tv: claims.tv ?? 0 })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(claims.sub)
        .setIssuer(ISSUER)
        .setAudience(audience)
        // 로그인마다 다른 토큰 (같은 초에 두 번 로그인해도) — 운영 모드가 토큰으로 기기를 구분함
        .setJti(randomUUID())
        .setIssuedAt()
        .setExpirationTime(audience === 'admin' ? ADMIN_TOKEN_TTL : TOKEN_TTL)
        .sign(this.key)
    );
  }

  /**
   * 잘못되었거나 만료된 토큰, 다른 용도의 토큰이면 null.
   * game: 예전 토큰(용도 표시 없음)도 받음 / admin: 관리 페이지 토큰만
   */
  async verify(token: unknown, audience: TokenAudience = 'game'): Promise<TokenClaims | null> {
    if (typeof token !== 'string' || !token) return null;
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: ISSUER,
        algorithms: ['HS256'],
      });
      if (typeof payload.sub !== 'string' || typeof payload.username !== 'string') return null;
      const aud = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
      const ok =
        audience === 'admin' ? aud.includes('admin') : aud.length === 0 || aud.includes('game');
      if (!ok) return null;
      const tv = typeof payload.tv === 'number' ? payload.tv : 0;
      return { sub: payload.sub, username: payload.username, tv };
    } catch {
      return null;
    }
  }
}

/** 토큰이 계정의 지금 토큰 버전과 맞는지 */
export const tokenCurrent = (claims: TokenClaims, account: { tokenVersion?: number }) =>
  (claims.tv ?? 0) === (account.tokenVersion ?? 0);
