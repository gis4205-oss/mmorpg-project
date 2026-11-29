import { SignJWT, jwtVerify } from 'jose';

export interface TokenClaims {
  /** 계정 id */
  sub: string;
  username: string;
}

const ISSUER = 'mmo';
export const TOKEN_TTL = '7d';

export class TokenService {
  private key: Uint8Array;

  constructor(secret: string) {
    if (secret.length < 32) throw new Error('JWT_SECRET은 32자 이상이어야 합니다');
    this.key = new TextEncoder().encode(secret);
  }

  sign(claims: TokenClaims): Promise<string> {
    return new SignJWT({ username: claims.username })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.sub)
      .setIssuer(ISSUER)
      .setIssuedAt()
      .setExpirationTime(TOKEN_TTL)
      .sign(this.key);
  }

  /** 잘못되었거나 만료된 토큰이면 null */
  async verify(token: unknown): Promise<TokenClaims | null> {
    if (typeof token !== 'string' || !token) return null;
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: ISSUER,
        algorithms: ['HS256'],
      });
      if (typeof payload.sub !== 'string' || typeof payload.username !== 'string') return null;
      return { sub: payload.sub, username: payload.username };
    } catch {
      return null;
    }
  }
}
