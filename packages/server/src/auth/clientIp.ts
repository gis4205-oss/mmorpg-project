// 로그인 시도 제한에 쓰는 접속 IP.
// 운영(TRUST_PROXY=cloudflare)에서는 Caddy 뒤에 있음:
// - CF-Connecting-IP: Caddy가 cloudflared(터널)에서 온 요청에만 남겨 둠 (deploy/Caddyfile). 집 네트워크
//   기기가 꾸며 보내면 Caddy가 지우므로 믿어도 됨
// - 없으면 Caddy가 직접 붙인 X-Forwarded-For의 마지막 값 (= Caddy에 접속한 기기)
import type { Request } from 'express';

export function clientIp(req: Request, behindProxy: boolean): string {
  return addressFrom(
    (name) => {
      const v = req.headers[name];
      return Array.isArray(v) ? v.join(',') : (v ?? null);
    },
    req.socket.remoteAddress ?? 'unknown',
    behindProxy,
  );
}

/** 헤더를 읽는 법만 다른 곳(게임 접속)에서도 같은 규칙으로 */
export function addressFrom(
  header: (name: string) => string | null | undefined,
  socket: string,
  behindProxy: boolean,
): string {
  if (!behindProxy) return socket;
  const cf = header('cf-connecting-ip')?.trim();
  if (cf) return cf;
  return header('x-forwarded-for')?.split(',').pop()?.trim() || socket;
}
