// 로그인 시도 제한에 쓰는 접속 IP.
// 운영(TRUST_PROXY=cloudflare)에서는 Caddy 뒤에 있음:
// - CF-Connecting-IP: Caddy가 cloudflared(터널)에서 온 요청에만 남겨 둠 (deploy/Caddyfile). 집 네트워크
//   기기가 꾸며 보내면 Caddy가 지우므로 믿어도 됨
// - 없으면 Caddy가 직접 붙인 X-Forwarded-For의 마지막 값 (= Caddy에 접속한 기기)
import type { Request } from 'express';

export function clientIp(req: Request, behindProxy: boolean): string {
  const socket = req.socket.remoteAddress ?? 'unknown';
  if (!behindProxy) return socket;
  const cf = req.headers['cf-connecting-ip'];
  if (typeof cf === 'string' && cf.trim()) return cf.trim();
  const xff = req.headers['x-forwarded-for'];
  const last = (Array.isArray(xff) ? xff.join(',') : (xff ?? '')).split(',').pop()?.trim();
  return last || socket;
}
