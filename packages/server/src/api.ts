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
  isIslandSeed,
  isPrivateMap,
  isLook,
  mapInfo,
  normalizeUsername,
  starterField,
  passwordError,
  tileCenter,
  toMapId,
  usernameError,
  type ApiError,
  type CharacterInfo,
  type SessionInfo,
  CLASSIC_ISLAND,
} from '@mmo/shared';
import type { LoginGuard } from './auth/loginGuard.ts';
import { hashPassword } from './auth/password.ts';
import { tokenCurrent, type TokenClaims, type TokenService } from './auth/token.ts';
import { DuplicateError, type CharacterRecord, type Store } from './store.ts';

export interface ApiDeps {
  store: Store;
  tokens: TokenService;
  /** 로그인·가입 시도 제한 (IP·계정별) */
  guard: LoginGuard;
  /** 오늘 게임 날짜 (새 섬의 첫 밭) */
  today: () => number;
  /** 운영자 페이지 계정도 게임을 할 수 있음 (개발 서버) */
  adminPlays: boolean;
}

export const toCharacterInfo = (c: CharacterRecord): CharacterInfo => ({
  name: c.name,
  look: c.look,
  // 황금섬에서 나갔으면 다시 접속할 때는 내 섬 (황금섬은 워프로만)
  currentMap: isPrivateMap(c.currentMap) ? 'farm' : toMapId(c.currentMap),
  island: c.island ?? CLASSIC_ISLAND,
});

function fail(res: Response, status: number, error: string, extra: Partial<ApiError> = {}) {
  res.status(status).json({ error, ...extra } satisfies ApiError);
}

export function bearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.slice(7) : null;
}

export function apiRouter(deps: ApiDeps) {
  const { store, tokens, guard, today, adminPlays } = deps;
  const router = express.Router();

  // CORS는 Colyseus가 모든 주소에 허용해 둠. 로그인은 쿠키가 아니라 Authorization 헤더의 토큰이라
  // 다른 사이트가 사용자 대신 요청할 수 없으므로 괜찮음 (토큰은 화면 코드만 가지고 있음)
  router.use(express.json({ limit: '4kb' }));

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
    const account = claims ? await store.findAccount(claims.sub) : null;
    // 계정이 없거나, 토큰 버전이 바뀌었으면 (강제 로그아웃·운영자 해제·차단) 다시 로그인
    if (!claims || !account || !tokenCurrent(claims, account)) {
      fail(res, 401, '다시 로그인해 주세요.');
      return;
    }
    // 운영자 페이지 전용 계정은 게임을 하지 않음 (가입할 때 받은 토큰이 남아 있어도)
    if (account.role === 'gm' && !adminPlays) {
      fail(res, 403, '운영자 페이지 전용 계정이에요. 게임은 다른 계정으로 해 주세요.');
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
    const blocked = guard.signupBlocked(req);
    if (blocked && !blocked.ok) {
      res.setHeader('Retry-After', String(blocked.retryAfterSec ?? 60));
      return fail(res, blocked.status, blocked.error);
    }
    guard.recordSignup(req);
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
    const { username: rawName, password } = (req.body ?? {}) as Record<string, unknown>;
    const r = await guard.login(req, rawName, password);
    if (!r.ok) {
      if (r.retryAfterSec) res.setHeader('Retry-After', String(r.retryAfterSec));
      return fail(
        res,
        r.status,
        r.error,
        r.retryAfterSec ? { retryAfterSec: r.retryAfterSec } : {},
      );
    }
    const ban = banMessage(r.account);
    if (ban) return fail(res, 403, ban);
    await store.touchLogin(r.account.id);
    res.json(
      await session({
        sub: r.account.id,
        username: r.account.username,
        tv: r.account.tokenVersion ?? 0,
      }),
    );
  });

  /**
   * 비밀번호 바꾸기: 지금 비밀번호 확인(로그인과 같은 시도 제한) → 새 비밀번호 저장 + 토큰 버전 올림
   * → 다른 기기는 모두 로그아웃, 이 기기는 새 토큰으로 이어서
   */
  router.post('/password', requireAuth, async (req, res) => {
    const claims = res.locals.claims as TokenClaims;
    const { current, next } = (req.body ?? {}) as Record<string, unknown>;
    const err = passwordError(next);
    if (err) return fail(res, 400, err);
    if (next === current) return fail(res, 400, '지금 비밀번호와 다른 비밀번호로 정해 주세요.');
    const r = await guard.login(req, claims.username, current);
    if (!r.ok || r.account.id !== claims.sub) {
      if (!r.ok && r.retryAfterSec) res.setHeader('Retry-After', String(r.retryAfterSec));
      const locked = !r.ok && r.status === 429;
      return fail(res, locked ? 429 : 400, locked ? r.error : '지금 비밀번호가 맞지 않아요.');
    }
    const tv = await store.changePassword(
      claims.sub,
      await hashPassword(next as string),
      // 이 요청의 토큰 버전: 확인하는 사이 로그아웃·차단으로 토큰이 무효가 됐으면 바꾸지 않음
      claims.tv ?? 0,
    );
    if (tv === null) return fail(res, 409, '방금 계정이 바뀌었어요. 다시 로그인해 주세요.');
    res.json(await session({ sub: claims.sub, username: claims.username, tv }));
  });

  router.get('/me', requireAuth, async (_req, res) => {
    res.json(await session(res.locals.claims as TokenClaims, res.locals.token as string));
  });

  router.post('/character', requireAuth, async (req, res) => {
    const claims = res.locals.claims as TokenClaims;
    const { name: rawName, look, island } = (req.body ?? {}) as Record<string, unknown>;
    // 섬: 고른 시드 (없으면 첫 섬 classic — 봇·예전 클라이언트). 새로 고르는 섬은 classic이 아닌 시드만
    const islandOk = island === undefined || (isIslandSeed(island) && island !== CLASSIC_ISLAND);
    const err =
      characterNameError(rawName) ??
      (isLook(look) ? null : '외형을 골라 주세요.') ??
      (islandOk ? null : '섬을 골라 주세요.');
    if (err) return fail(res, 400, err);
    const start = tileCenter(mapInfo('town').spawn);
    try {
      // 새로 고른 섬: 밭 입구에 다 자란 제철 작물 (첫날 거두기를 해 보게) — 캐릭터와 한 번에 저장
      const farm = island === undefined ? [] : starterField(island as string, today());
      const born = {
        accountId: claims.sub,
        name: (rawName as string).trim(),
        look: look as number,
        currentMap: 'town',
        x: start.x,
        y: start.y,
        facing: 'down' as const,
        energy: ENERGY_MAX,
        energyDay: -1,
        water: WATER_CAN_CAPACITY,
        ...(island === undefined ? {} : { island: island as string }),
      };
      const c = await store.createCharacter(born, farm);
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
