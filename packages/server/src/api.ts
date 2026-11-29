// HTTP API: 회원가입·로그인·내 정보·캐릭터 만들기 (/api/*)
import express, {
  type ErrorRequestHandler,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { banMessage } from './admin/ban.ts';
import {
  ENERGY_MAX,
  WATER_CAN_CAPACITY,
  characterNameError,
  isLook,
  mapInfo,
  normalizeUsername,
  passwordError,
  tileCenter,
  toMapId,
  usernameError,
  type ApiError,
  type CharacterInfo,
  type SessionInfo,
} from '@mmo/shared';
import type { LoginLimiter } from './auth/limiter.ts';
import { hashPassword, verifyDummy, verifyPassword } from './auth/password.ts';
import type { TokenClaims, TokenService } from './auth/token.ts';
import { DuplicateError, type CharacterRecord, type Store } from './store.ts';

export interface ApiDeps {
  store: Store;
  tokens: TokenService;
  limiter: LoginLimiter;
  /** Cloudflare 뒤에 있을 때만 true: CF-Connecting-IP 헤더를 실제 접속 IP로 믿음 */
  trustCloudflare: boolean;
}

const LOGIN_FAILED = '아이디 또는 비밀번호가 틀렸습니다.';

export const toCharacterInfo = (c: CharacterRecord): CharacterInfo => ({
  name: c.name,
  look: c.look,
  currentMap: toMapId(c.currentMap),
});

function fail(res: Response, status: number, error: string, extra: Partial<ApiError> = {}) {
  res.status(status).json({ error, ...extra } satisfies ApiError);
}

export function bearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.slice(7) : null;
}

export function apiRouter(deps: ApiDeps) {
  const { store, tokens, limiter } = deps;
  const router = express.Router();

  // CORS는 Colyseus가 모든 주소에 허용해 둠. 로그인은 쿠키가 아니라 Authorization 헤더의 토큰이라
  // 다른 사이트가 사용자 대신 요청할 수 없으므로 괜찮음 (토큰은 화면 코드만 가지고 있음)
  router.use(express.json({ limit: '4kb' }));

  const clientIp = (req: Request) => {
    const cf = req.headers['cf-connecting-ip'];
    if (deps.trustCloudflare && typeof cf === 'string' && cf) return cf;
    return req.socket.remoteAddress ?? 'unknown';
  };

  const session = async (claims: TokenClaims, token?: string): Promise<SessionInfo> => {
    const character = await store.findCharacterByAccount(claims.sub);
    return {
      token: token ?? (await tokens.sign(claims)),
      accountId: claims.sub,
      username: claims.username,
      character: character ? toCharacterInfo(character) : null,
    };
  };

  /** Authorization: Bearer <JWT> 확인 → res.locals.claims */
  const requireAuth: RequestHandler = async (req, res, next) => {
    const token = bearerToken(req);
    const claims = await tokens.verify(token);
    if (!claims || !(await store.findAccount(claims.sub))) {
      fail(res, 401, '다시 로그인해 주세요.');
      return;
    }
    res.locals.claims = claims;
    res.locals.token = token;
    next();
  };

  router.post('/signup', async (req, res) => {
    const { username: rawName, password } = (req.body ?? {}) as Record<string, unknown>;
    const err = usernameError(rawName) ?? passwordError(password);
    if (err) return fail(res, 400, err);
    const username = normalizeUsername(rawName);
    try {
      const account = await store.createAccount(username, await hashPassword(password as string));
      res.status(201).json(await session({ sub: account.id, username }));
    } catch (e) {
      if (e instanceof DuplicateError) return fail(res, 409, '이미 있는 아이디입니다.');
      throw e;
    }
  });

  router.post('/login', async (req, res) => {
    const ip = clientIp(req);
    const locked = limiter.lockedFor(ip);
    if (locked > 0) {
      const retryAfterSec = Math.ceil(locked / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      return fail(
        res,
        429,
        `로그인 시도가 너무 많습니다. ${retryAfterSec}초 뒤에 다시 시도해 주세요.`,
        {
          retryAfterSec,
        },
      );
    }

    const { username: rawName, password } = (req.body ?? {}) as Record<string, unknown>;
    const username = normalizeUsername(rawName);
    const account = usernameError(username) ? null : await store.findAccountByUsername(username);
    const pw = typeof password === 'string' ? password.slice(0, 1024) : '';
    const ok = account ? await verifyPassword(account.passwordHash, pw) : await verifyDummy(pw);
    if (!account || !ok) {
      limiter.recordFailure(ip);
      return fail(res, 401, LOGIN_FAILED);
    }

    limiter.recordSuccess(ip);
    const ban = banMessage(account);
    if (ban) return fail(res, 403, ban);
    await store.touchLogin(account.id);
    res.json(await session({ sub: account.id, username: account.username }));
  });

  router.get('/me', requireAuth, async (_req, res) => {
    res.json(await session(res.locals.claims as TokenClaims, res.locals.token as string));
  });

  router.post('/character', requireAuth, async (req, res) => {
    const claims = res.locals.claims as TokenClaims;
    const { name: rawName, look } = (req.body ?? {}) as Record<string, unknown>;
    const err = characterNameError(rawName) ?? (isLook(look) ? null : '외형을 골라 주세요.');
    if (err) return fail(res, 400, err);
    const start = tileCenter(mapInfo('town').spawn);
    try {
      const c = await store.createCharacter({
        accountId: claims.sub,
        name: (rawName as string).trim(),
        look: look as number,
        currentMap: 'town',
        x: start.x,
        y: start.y,
        facing: 'down',
        energy: ENERGY_MAX,
        energyDay: -1,
        water: WATER_CAN_CAPACITY,
      });
      res.status(201).json(toCharacterInfo(c));
    } catch (e) {
      if (e instanceof DuplicateError) {
        return fail(
          res,
          409,
          e.field === 'name' ? '이미 있는 이름입니다.' : '이미 캐릭터가 있습니다.',
        );
      }
      throw e;
    }
  });

  // 잘못된 JSON·너무 큰 요청 등은 HTML 대신 JSON으로 답함
  const onError: ErrorRequestHandler = (
    err: { status?: number; type?: string },
    _req,
    res,
    _next,
  ) => {
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
      return fail(res, err.status ?? 400, '요청 형식이 잘못되었습니다.');
    }
    console.error('[api]', err);
    fail(res, 500, '서버 오류가 났습니다. 잠시 후 다시 시도해 주세요.');
  };
  router.use(onError);

  return router;
}
