// 웹 관리 페이지: /admin (화면 파일 3개) + /api/admin/* (조회·운영 요청)
// - 게임과 다른 전용 토큰(Authorization: Bearer)만 받고, 요청마다 DB에서 운영자 역할을 다시 확인
// - 바꾸는 일은 모두 AdminService.run으로만 (기록·같은 요청 번호 한 번만 처리는 거기서)
// - CF_ACCESS_TEAM_DOMAIN·CF_ACCESS_AUD가 있으면 Cloudflare Access 토큰도 요구
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express, {
  type ErrorRequestHandler,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import {
  ADMIN_ACTION_LABEL,
  ADMIN_PASSWORD_MIN,
  FIELD_COMMANDS,
  GM_MODE_MS,
  passwordError,
  GM_COMMANDS,
  GM_GROUPS,
  ITEMS,
  GRADES,
  GRADE_COLOR,
  GRADE_LABEL,
  itemCatalog,
  itemGrade,
  REVERTIBLE,
  TILE_SIZE,
  WEATHERS,
  WEATHER_LABEL,
  formatGameTime,
  isMapId,
  itemById,
  type AdminActionKind,
  type Weather,
  EVENT_LIMITS,
  FESTIVAL_THEMES,
  isFestivalActive,
  eventEffectText,
  isEventActive,
  REPORT_STATUSES,
  SCHEDULE_TEXT_MAX,
  residentById,
  type ReportStatus,
} from '@mmo/shared';
import { bearerToken } from '../api.ts';
import type { ScheduleBoard } from '../schedule.ts';
import { tokenCurrent, type TokenClaims, type TokenService } from '../auth/token.ts';
import type { LoginGuard } from '../auth/loginGuard.ts';
import { hashPassword } from '../auth/password.ts';
import type { GmModeBoard } from './gmMode.ts';
import type { LoginWatch } from './loginWatch.ts';
import { banMessage } from './ban.ts';
import type { Store } from '../store.ts';
import type { TownBoard } from '../townBoard.ts';
import type { EventBoard } from '../events.ts';
import type { FestivalBoard } from '../festival.ts';
import type { WorldClock } from '../worldClock.ts';
import type { AdminHub } from './hub.ts';
import { describeAction, type AdminRequest, type AdminService } from './service.ts';
import { errorCounter, statsHistory } from '../stats.ts';
import { buildEconomyReport } from '../economyReport.ts';
import { LOGIN_SHOW_MS, buildInbox, serverHealth } from './inbox.ts';
import { mapView } from './mapView.ts';
import { buildTimeline, kstDayRange } from './timeline.ts';
import type { VisitLog } from './visitLog.ts';

export interface CfAccessConfig {
  /** 예: myteam.cloudflareaccess.com */
  teamDomain?: string;
  aud?: string;
}

export interface AdminHttpDeps {
  store: Store;
  tokens: TokenService;
  adminService: AdminService;
  adminHub: AdminHub;
  visitLog: VisitLog;
  clock: WorldClock;
  board: TownBoard;
  events: EventBoard;
  festival: FestivalBoard;
  schedule: ScheduleBoard;
  version: string;
  cfAccess?: CfAccessConfig;
  /** 관리 페이지 전용 로그인 제한 (운영자 역할만 받음) */
  adminGuard: LoginGuard;
  loginWatch: LoginWatch;
  gmMode: GmModeBoard;
  /** 개발 서버: 모두가 채팅 명령을 쓸 수 있음 (화면 안내용) */
  devCommands: boolean;
  /** 게임 캐릭터가 있는 운영자 계정도 들어올 수 있음 (개발 서버) */
  adminPlays: boolean;
}

const startedAt = Date.now();
/** 마지막 DB 백업 시각 (ISO). Proxmox 본체가 백업 키로 부르는 deploy/pg-dump-backup.sh가 덤프에 성공하면 기록 */
export const BACKUP_STATE_KEY = 'lastBackup';
/** 운영자마다 마지막으로 본 의견 번호 {계정 id: 번호} */
/** 운영자마다 한 칸 (뒤에 계정 번호) */
const FEEDBACK_SEEN_KEY = 'adminFeedbackSeen:';
/** 의견함 한 번에 보내는 수 */
const FEEDBACK_PAGE = 300;
/** 골드·경제는 무거워서 이만큼은 다시 세지 않음 (첫 화면을 여럿이 열어 두어도) */
const INBOX_GOLD_MS = 60_000;
const DAY_MS = 24 * 60 * 60_000;
const MAX_REASON = 200;
const MAX_NAME = 40;

function fail(res: Response, status: number, error: string) {
  res.status(status).json({ error });
}

// ── Cloudflare Access (설정했을 때만) ─────────────────

/** 팀 주소·AUD가 둘 다 있으면 Cf-Access-Jwt-Assertion을 확인하는 미들웨어, 아니면 그냥 통과 */
export function cfAccessGuard(cfg: CfAccessConfig | undefined, asJson: boolean): RequestHandler {
  const team = cfg?.teamDomain?.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const aud = cfg?.aud;
  if (!team || !aud) return (_req, _res, next) => next();
  const issuer = `https://${team}`;
  const jwks = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
  return async (req, res, next) => {
    const token = req.headers['cf-access-jwt-assertion'];
    let okToken = false;
    if (typeof token === 'string' && token) {
      try {
        await jwtVerify(token, jwks, { issuer, audience: aud });
        okToken = true;
      } catch {
        okToken = false;
      }
    }
    if (okToken) return next();
    if (asJson) return fail(res, 403, '접근 권한이 없어요 (Cloudflare Access).');
    res
      .status(403)
      .type('text/plain; charset=utf-8')
      .send('접근 권한이 없어요 (Cloudflare Access).');
  };
}

// ── 웹에서 받는 운영 요청 확인 ─────────────────────────

/** 웹에서 쓸 수 있는 것 (소환·가기는 게임 안에서만) */
export const WEB_ACTIONS = [
  'give',
  'take',
  'gold',
  'unstuck',
  'kick',
  'mute',
  'unmute',
  'ban',
  'unban',
  'revert',
  'time',
  'day',
  'season',
  'weather',
  'announce',
  'project',
  'eventStart',
  'eventEnd',
  'festivalStart',
  'festivalEnd',
  'reportResolve',
  'snapshot',
  'restore',
  'scheduleNotice',
  'cancelNotice',
  'noticeMove',
  'eventMove',
  'festivalMove',
  'maintenance',
  'maintenanceMove',
  'maintenanceCancel',
  'residentPoints',
  'smeltFinish',
  'golden',
] as const;
type WebAction = (typeof WEB_ACTIONS)[number];

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isName = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= MAX_NAME;

/** 필드 이름이 정확히 이것들뿐인지 */
const onlyKeys = (o: Record<string, unknown>, keys: string[]) =>
  Object.keys(o).every((k) => k === 'action' || keys.includes(k));

/** 웹 요청 → AdminRequest. 잘못되면 한국어 오류 문장 */
export function parseWebRequest(raw: unknown): AdminRequest | string {
  if (!isObj(raw) || typeof raw.action !== 'string') return '요청 형식이 잘못되었어요.';
  const action = raw.action;
  if (!WEB_ACTIONS.includes(action as WebAction)) return '웹에서는 쓸 수 없는 명령이에요.';
  const bad = '요청 형식이 잘못되었어요.';
  const r = raw;
  switch (action as WebAction) {
    case 'give':
    case 'take':
      if (!onlyKeys(r, ['target', 'itemId', 'quantity'])) return bad;
      if (!isName(r.target)) return '캐릭터 이름을 적어 주세요.';
      if (typeof r.itemId !== 'string' || !itemById(r.itemId)) return '없는 아이템이에요.';
      if (!isInt(r.quantity)) return '개수는 숫자로 적어 주세요.';
      return {
        action: action as 'give' | 'take',
        target: r.target.trim(),
        itemId: r.itemId,
        quantity: r.quantity,
      };
    case 'gold':
      if (!onlyKeys(r, ['target', 'delta'])) return bad;
      if (!isName(r.target)) return '캐릭터 이름을 적어 주세요.';
      if (!isInt(r.delta)) return '금액은 숫자로 적어 주세요.';
      return { action: 'gold', target: r.target.trim(), delta: r.delta };
    case 'unstuck':
    case 'kick':
    case 'unmute':
    case 'unban':
      if (!onlyKeys(r, ['target'])) return bad;
      if (!isName(r.target)) return '캐릭터 이름을 적어 주세요.';
      return { action: action as 'unstuck' | 'kick' | 'unmute' | 'unban', target: r.target.trim() };
    case 'mute':
    case 'ban': {
      if (!onlyKeys(r, ['target', 'durationMs'])) return bad;
      if (!isName(r.target)) return '캐릭터 이름을 적어 주세요.';
      // JSON에는 Infinity가 없어서 영구는 'forever'
      const d = r.durationMs;
      const durationMs = d === 'forever' ? Infinity : isInt(d) && d > 0 ? d : null;
      if (durationMs === null) return '시간을 골라 주세요.';
      return { action: action as 'mute' | 'ban', target: r.target.trim(), durationMs };
    }
    case 'revert':
      if (!onlyKeys(r, ['id'])) return bad;
      if (!isInt(r.id) || r.id < 1) return '기록 번호가 잘못되었어요.';
      return { action: 'revert', id: r.id };
    case 'time':
      if (!onlyKeys(r, ['hour', 'minute'])) return bad;
      if (!isInt(r.hour) || !isInt(r.minute)) return '시각을 숫자로 적어 주세요.';
      return { action: 'time', hour: r.hour, minute: r.minute };
    case 'day':
      if (!onlyKeys(r, ['days'])) return bad;
      if (!isInt(r.days)) return '일수를 숫자로 적어 주세요.';
      return { action: 'day', days: r.days };
    case 'season':
      if (!onlyKeys(r, [])) return bad;
      return { action: 'season' };
    case 'weather':
      if (!onlyKeys(r, ['weather'])) return bad;
      if (!WEATHERS.includes(r.weather as Weather)) return '날씨를 골라 주세요.';
      return { action: 'weather', weather: r.weather as Weather };
    case 'announce':
      if (!onlyKeys(r, ['text'])) return bad;
      if (typeof r.text !== 'string' || !r.text.trim()) return '공지 내용을 적어 주세요.';
      if (r.text.length > 200) return '공지는 200자까지예요.';
      return { action: 'announce', text: r.text };
    case 'project':
      if (!onlyKeys(r, ['index'])) return bad;
      if (r.index !== undefined && r.index !== null && !(isInt(r.index) && r.index >= 1))
        return '의뢰 번호가 잘못되었어요.';
      return isInt(r.index) ? { action: 'project', index: r.index } : { action: 'project' };
    case 'eventStart': {
      if (!onlyKeys(r, ['name', 'luck', 'xp', 'startsAt', 'endsAt'])) return bad;
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
      if (typeof r.name !== 'string') return '이벤트 이름을 적어 주세요.';
      return {
        action: 'eventStart',
        name: r.name,
        luck: num(r.luck),
        xp: num(r.xp),
        startsAt: num(r.startsAt),
        endsAt: num(r.endsAt),
      };
    }
    case 'festivalStart': {
      if (!onlyKeys(r, ['name', 'theme', 'startsAt', 'endsAt'])) return bad;
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
      if (typeof r.name !== 'string') return '축제 이름을 적어 주세요.';
      if (typeof r.theme !== 'string' || !(r.theme in FESTIVAL_THEMES))
        return '주제를 골라 주세요.';
      return {
        action: 'festivalStart',
        name: r.name,
        theme: r.theme as 'crop' | 'fish' | 'any',
        startsAt: num(r.startsAt),
        endsAt: num(r.endsAt),
      };
    }
    case 'festivalEnd':
      if (!onlyKeys(r, ['id'])) return bad;
      if (r.id === undefined) return { action: 'festivalEnd' };
      if (typeof r.id !== 'string' || !/^[A-Za-z0-9-]{1,40}$/.test(r.id)) return bad;
      return { action: 'festivalEnd', id: r.id };
    case 'scheduleNotice':
    case 'maintenance': {
      if (!onlyKeys(r, ['at', 'text'])) return bad;
      if (!isInt(r.at) || r.at <= 0) return '시각이 이상해요.';
      if (typeof r.text !== 'string' || r.text.length > SCHEDULE_TEXT_MAX)
        return `내용은 ${SCHEDULE_TEXT_MAX}자까지예요.`;
      if (action === 'scheduleNotice' && !r.text.trim()) return '공지 내용을 적어 주세요.';
      return { action: action as 'scheduleNotice' | 'maintenance', at: r.at, text: r.text };
    }
    case 'cancelNotice':
      if (!onlyKeys(r, ['id'])) return bad;
      if (!isInt(r.id) || r.id < 1) return '예약 번호가 이상해요.';
      return { action: 'cancelNotice', id: r.id };
    case 'noticeMove':
      if (!onlyKeys(r, ['id', 'at'])) return bad;
      if (!isInt(r.id) || r.id < 1) return '예약 번호가 이상해요.';
      if (!isInt(r.at) || r.at <= 0) return '시각이 이상해요.';
      return { action: 'noticeMove', id: r.id, at: r.at };
    case 'eventMove':
    case 'festivalMove':
      if (!onlyKeys(r, ['id', 'startsAt', 'endsAt'])) return bad;
      if (typeof r.id !== 'string' || !/^[A-Za-z0-9-]{1,40}$/.test(r.id)) return bad;
      if (!isInt(r.startsAt) || !isInt(r.endsAt)) return '기간을 골라 주세요.';
      return {
        action: action as 'eventMove' | 'festivalMove',
        id: r.id,
        startsAt: r.startsAt,
        endsAt: r.endsAt,
      };
    case 'residentPoints':
      if (!onlyKeys(r, ['target', 'residentId', 'delta'])) return bad;
      if (!isName(r.target)) return '캐릭터 이름을 적어 주세요.';
      if (typeof r.residentId !== 'string' || !residentById(r.residentId))
        return '그런 주민이 없어요.';
      if (!isInt(r.delta) || r.delta === 0) return '점수가 이상해요.';
      return {
        action: 'residentPoints',
        target: r.target.trim(),
        residentId: r.residentId,
        delta: r.delta,
      };
    case 'smeltFinish':
      if (!onlyKeys(r, ['target'])) return bad;
      if (!isName(r.target)) return '캐릭터 이름을 적어 주세요.';
      return { action: 'smeltFinish', target: r.target.trim() };
    case 'golden':
      if (!onlyKeys(r, ['target'])) return bad;
      if (!isName(r.target)) return '캐릭터 이름을 적어 주세요.';
      return { action: 'golden', target: r.target.trim() };
    case 'maintenanceCancel':
      if (!onlyKeys(r, ['seen'])) return bad;
      if (r.seen === undefined) return { action: 'maintenanceCancel' };
      if (!isInt(r.seen) || r.seen <= 0) return '시각이 이상해요.';
      return { action: 'maintenanceCancel', seen: r.seen };
    case 'maintenanceMove':
      if (!onlyKeys(r, ['from', 'at'])) return bad;
      if (!isInt(r.from) || r.from <= 0 || !isInt(r.at) || r.at <= 0) return '시각이 이상해요.';
      return { action: 'maintenanceMove', from: r.from, at: r.at };
    case 'snapshot':
      if (!onlyKeys(r, ['target', 'note'])) return bad;
      if (!isName(r.target)) return '캐릭터 이름을 적어 주세요.';
      if (r.note !== undefined && (typeof r.note !== 'string' || r.note.length > 100))
        return '메모는 100자까지예요.';
      return {
        action: 'snapshot',
        target: r.target.trim(),
        ...(r.note ? { note: r.note as string } : {}),
      };
    case 'restore':
      if (!onlyKeys(r, ['id'])) return bad;
      if (!isInt(r.id) || r.id < 1) return '스냅샷 번호가 이상해요.';
      return { action: 'restore', id: r.id };
    case 'reportResolve': {
      if (!onlyKeys(r, ['id', 'status', 'note'])) return bad;
      if (!isInt(r.id) || r.id < 1) return '신고 번호가 이상해요.';
      if (!(REPORT_STATUSES as readonly unknown[]).includes(r.status))
        return '신고 상태가 이상해요.';
      if (r.note !== undefined && (typeof r.note !== 'string' || r.note.length > 200))
        return '메모는 200자까지예요.';
      return {
        action: 'reportResolve',
        id: r.id,
        status: r.status as ReportStatus,
        ...(r.note ? { note: r.note as string } : {}),
      };
    }
    case 'eventEnd':
      if (!onlyKeys(r, ['id']) || typeof r.id !== 'string' || !/^[A-Za-z0-9-]{1,40}$/.test(r.id))
        return bad;
      return { action: 'eventEnd', id: r.id };
  }
}

// ── /api/admin ────────────────────────────────────────

export function adminRouter(deps: AdminHttpDeps) {
  const { store, tokens, adminService, adminHub, clock, board, events, festival, schedule } = deps;
  const router = express.Router();

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    // 화면이 옛 버전인지 스스로 알아채게 (admin.js refreshIfStale)
    res.setHeader('X-Admin-Page', PAGE_VERSION);
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  router.use(cfAccessGuard(deps.cfAccess, true));
  router.use(express.json({ limit: '8kb' }));

  const { adminGuard, gmMode, loginWatch } = deps;
  const signAdmin = (a: { id: string; username: string }, tv: number) =>
    tokens.sign({ sub: a.id, username: a.username, tv }, 'admin');

  /** 게임도 하는 계정이면 막음: 게임 비밀번호가 새면 관리 페이지까지 열리므로 */
  const playsGame = async (accountId: string) =>
    !deps.adminPlays && !!(await store.findCharacterByAccount(accountId));
  const PLAYS_GAME =
    '게임 캐릭터가 있는 계정으로는 들어올 수 없어요. 운영자 페이지 전용 계정을 써 주세요 (GM_GUIDE 1장).';

  /**
   * 관리 페이지 로그인: 운영자 페이지 전용 계정(역할 gm)만. 시도 제한은 게임과 따로, 더 엄하게.
   * 다른 역할이면 비밀번호가 맞아도 틀린 것과 똑같이 답함 (여기서 플레이어 비밀번호를 맞춰 보지 못하게).
   * 차단되지 않았을 때만 관리 페이지 전용 토큰(2시간, 관리 API에서만 받음)을 줌.
   */
  router.post('/login', async (req, res) => {
    const { username, password } = (req.body ?? {}) as Record<string, unknown>;
    const r = await adminGuard.login(req, username, password);
    if (!r.ok) {
      if (r.retryAfterSec) res.setHeader('Retry-After', String(r.retryAfterSec));
      return fail(res, r.status, r.error);
    }
    const ban = banMessage(r.account);
    if (ban) return fail(res, 403, ban);
    if (await playsGame(r.account.id)) return fail(res, 403, PLAYS_GAME);
    const me = { accountId: r.account.id, name: r.account.username, source: 'web' as const };
    await adminService.note(me, 'webLogin', null, `접속한 곳 ${adminGuard.ip(req)}`);
    console.log(`[admin] 관리 페이지 로그인: ${r.account.username} (${adminGuard.ip(req)})`);
    res.json({
      token: await signAdmin(r.account, r.account.tokenVersion ?? 0),
      weakPassword: String(password).length < ADMIN_PASSWORD_MIN,
    });
  });

  /** 관리 페이지 토큰 + 지금 토큰 버전 + 운영자 역할 + 차단 아님 (요청마다 DB에서 다시 읽음) */
  const requireGm: RequestHandler = async (req, res, next) => {
    const claims = await tokens.verify(bearerToken(req), 'admin');
    if (!claims) return fail(res, 401, '다시 로그인해 주세요.');
    const account = await store.findAccount(claims.sub);
    if (!account || !tokenCurrent(claims, account)) return fail(res, 401, '다시 로그인해 주세요.');
    if (!(await adminService.isGm(claims.sub))) return fail(res, 403, '운영자 계정이 아니에요.');
    if (await playsGame(claims.sub)) return fail(res, 403, PLAYS_GAME);
    res.locals.claims = claims;
    next();
  };
  router.use(requireGm);

  /** 로그아웃: 이 계정의 관리 페이지 로그인을 모두 무효로 (복사된 토큰도 못 쓰게) */
  router.post('/logout', async (_req, res) => {
    const { sub } = res.locals.claims as TokenClaims;
    // 개발 서버에서 게임도 하는 계정이면 게임 로그인까지 끊기므로 화면에서만 나감
    if (!(await store.findCharacterByAccount(sub))) await store.bumpTokenVersion(sub);
    res.json({ ok: true });
  });

  /** 운영자 비밀번호 바꾸기 (전용 계정은 게임에 로그인할 수 없어서 여기서) */
  router.post('/password', async (req, res) => {
    const claims = res.locals.claims as TokenClaims;
    const { current, next } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof next !== 'string' || next.length < ADMIN_PASSWORD_MIN)
      return fail(res, 400, `새 비밀번호는 ${ADMIN_PASSWORD_MIN}자 이상으로 해 주세요.`);
    const err = passwordError(next);
    if (err) return fail(res, 400, err);
    if (next === current) return fail(res, 400, '지금 비밀번호와 다른 비밀번호로 정해 주세요.');
    const r = await adminGuard.login(req, claims.username, current);
    if (!r.ok) {
      if (r.retryAfterSec) res.setHeader('Retry-After', String(r.retryAfterSec));
      return fail(
        res,
        r.status === 429 ? 429 : 400,
        r.status === 429 ? r.error : '지금 비밀번호가 맞지 않아요.',
      );
    }
    if (r.account.id !== claims.sub) return fail(res, 400, '지금 비밀번호가 맞지 않아요.');
    const tv = await store.changePassword(claims.sub, await hashPassword(next), claims.tv ?? 0);
    if (tv === null) return fail(res, 409, '방금 계정이 바뀌었어요. 다시 로그인해 주세요.');
    await adminService.note(
      { accountId: claims.sub, name: claims.username, source: 'web' },
      'webPassword',
      null,
      `접속한 곳 ${adminGuard.ip(req)}`,
    );
    res.json({ token: await signAdmin(r.account, tv) });
  });

  /** 게임 안 운영자들과 운영 모드 */
  router.get('/gm-mode', async (_req, res) => {
    const list = await store.listAccountsByRole('gmplay');
    res.json({
      dev: deps.devCommands,
      minutes: GM_MODE_MS / 60_000,
      players: list.map((a) => {
        const live = adminHub.get(a.id);
        return {
          accountId: a.id,
          name: a.characterName ?? a.username,
          where: live?.where ?? null,
          /** 켤 때 돌려보내는 접속 표시: 화면에서 본 그 접속에만 켜지게 */
          conn: gmMode.connected(a.id),
          until: gmMode.until(a.id),
        };
      }),
    });
  });

  router.post('/gm-mode', async (req, res) => {
    const { accountId, on, conn } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof accountId !== 'string' || typeof on !== 'boolean')
      return fail(res, 400, '요청 형식이 잘못되었어요.');
    const claims = res.locals.claims as TokenClaims;
    const actor = { accountId: claims.sub, name: claims.username, source: 'web' as const };
    const character = await store.findCharacterByAccount(accountId);
    if (!character) return fail(res, 404, '없는 캐릭터예요.');
    const target = { accountId, name: character.name };
    if (!on) {
      if (gmMode.turnOff(accountId)) {
        await adminService.note(actor, 'gmModeOff', target, '운영자 페이지에서 끔');
        adminService.tell(accountId, '운영 모드를 껐어요.');
      }
      return res.json({ until: null });
    }
    if (!(await adminService.gamePlayGm(accountId)))
      return fail(res, 403, '게임 안 운영자로 지정한 계정이 아니에요.');
    const now = gmMode.connected(accountId);
    if (!now) return fail(res, 409, '게임에 접속한 뒤에 켜 주세요.');
    const CHANGED = '그사이 접속이 바뀌었어요. 게임에 다시 접속한 뒤에 켜 주세요.';
    if (now !== conn) return fail(res, 409, CHANGED);
    // 기록을 먼저: 기록하지 못하면 켜지지 않음
    const id = await adminService.note(actor, 'gmModeOn', target, `${GM_MODE_MS / 60_000}분`, true);
    // 기록하는 사이 역할이 빠졌거나 로그인이 끊겼을 수 있어 다시 읽고, 그 뒤로는 기다리지 않고 켬
    const gm = await adminService.gamePlayGm(accountId).catch(() => null);
    const until = gm && gmMode.turnOn(accountId, now, gm.tokenVersion ?? 0);
    await adminService.noteDone(id, until ? null : '켜기 전에 접속이 바뀌어 켜지 않음');
    if (!until) return fail(res, 409, CHANGED);
    adminService.tell(
      accountId,
      `운영 모드를 켰어요 (${GM_MODE_MS / 60_000}분). /도움 으로 쓸 수 있는 명령을 볼 수 있어요.`,
    );
    res.json({ until });
  });

  /** 예약 공지·점검 */
  router.get('/schedule', async (_req, res) => {
    await schedule.ready;
    res.json({ maintenance: schedule.maintenance(), notices: schedule.notices() });
  });

  /** 접속자 지도 한 장: 농장은 owner(계정 id)의 섬 */
  router.get('/map/:id', async (req, res) => {
    const { id } = req.params;
    if (!isMapId(id)) return fail(res, 404, '없는 맵이에요.');
    const owner = typeof req.query.owner === 'string' ? req.query.owner : '';
    const c = id === 'farm' && owner ? await store.findCharacterByAccount(owner) : null;
    res.json({ view: mapView(id, c?.island) });
  });

  router.get('/status', async (_req, res) => {
    adminHub.watch();
    await board.ready;
    const t = clock.time();
    const active = board.active();
    res.json({
      me: (res.locals.claims as TokenClaims).username,
      version: deps.version,
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      // 최근 1시간 그래프 (30초마다), DB 응답·크기, 켠 뒤 오류 수
      stats: statsHistory.samples().map((s) => ({
        at: s.at,
        online: s.online,
        cpuPct: Math.round(s.cpuPct * 10) / 10,
        rssMb: Math.round(s.rssMb),
        lagP99Ms: Math.round(s.lagP99Ms * 10) / 10,
      })),
      db: await store.health().catch(() => null),
      lastBackupAt: await store
        .getServerState(BACKUP_STATE_KEY)
        .then((v) => (typeof v === 'string' ? v : null))
        .catch(() => null),
      errors: { count: errorCounter.count, last: errorCounter.last },
      online: adminHub.list().map((p) => {
        const { x, y } = p.position();
        return {
          name: p.name,
          map: p.mapId,
          owner: p.owner,
          where: p.where,
          stillMs: adminHub.stillMs(p.accountId),
          tileX: Math.floor(x / TILE_SIZE),
          tileY: Math.floor(y / TILE_SIZE),
        };
      }),
      gameTime: formatGameTime(t),
      weather: WEATHER_LABEL[clock.weather(t.absoluteDay)],
      unlocks: board.unlocks(),
      projects: board.defs.map((d, i) => ({ index: i + 1, name: d.name })),
      activeProject: active ? active.name : null,
    });
  });

  const seenFeedback = async (accountId: string) => {
    const n = await store.getServerState(FEEDBACK_SEEN_KEY + accountId);
    return isInt(n) ? n : 0;
  };
  /** 겹친 요청이 번호를 되돌리지 않게 하나씩 (서버는 하나뿐) */
  let seenChain: Promise<void> = Promise.resolve();

  let goldCache: { at: number; value: ReturnType<typeof readGold> } | null = null;
  const readGold = async () => {
    const now = Date.now();
    const [gains, raw] = await Promise.all([
      store.goldGains(new Date(now - 8 * DAY_MS), new Date(now - DAY_MS)),
      store.economyRaw(new Date(now - 7 * DAY_MS)),
    ]);
    return { gains, report: buildEconomyReport(raw) };
  };
  const goldNow = () => {
    if (!goldCache || Date.now() - goldCache.at > INBOX_GOLD_MS) {
      const mine = { at: Date.now(), value: readGold() };
      goldCache = mine;
      // 실패한 것은 다음에 다시
      mine.value.catch(() => {
        if (goldCache === mine) goldCache = null;
      });
    }
    return goldCache.value;
  };

  /** 첫 화면 "먼저 볼 것"과 맨 위 카드 */
  router.get('/inbox', async (_req, res) => {
    const claims = res.locals.claims as TokenClaims;
    const now = Date.now();
    const failed: string[] = [];
    /** 한 가지를 못 읽어도 나머지는 보여 줌 (못 읽은 것은 이름을 알림) */
    const part = <T>(label: string, p: Promise<T>): Promise<T | null> =>
      p.catch((err: unknown) => {
        console.error(`[admin] 먼저 볼 것: ${label}을(를) 읽지 못함`, err);
        failed.push(label);
        return null;
      });
    const [reports, gold, feedback, backup, db] = await Promise.all([
      part('신고', store.listReports(500, 'open')),
      part('골드', goldNow()),
      part(
        '의견',
        Promise.all([
          store.listFeedback(new Date(now - 30 * DAY_MS)),
          seenFeedback(claims.sub),
        ]).then(([list, seen]) => list.filter((f) => f.id > seen)),
      ),
      part(
        '백업',
        store.getServerState(BACKUP_STATE_KEY).then((v) => ({
          at: typeof v === 'string' ? v : null,
        })),
      ),
      store.health().catch(() => null),
      part(
        '점검',
        schedule.ready.then(() => true),
      ),
    ]);
    const m = schedule.maintenance();
    const lastBackupAt = backup?.at ?? null;
    const items = buildInbox({
      now,
      reports: reports ?? [],
      lastBackupAt: backup ? lastBackupAt : undefined,
      db,
      errors: errorCounter,
      stats: statsHistory.samples(),
      gains: gold?.gains ?? [],
      economyWarnings: gold?.report.warnings ?? [],
      feedback: feedback ?? [],
      logins: loginWatch.since(LOGIN_SHOW_MS),
      failed: ['신고', '골드', '의견', '백업', '점검'].filter((x) => failed.includes(x)),
      maintenanceAt: m && !m.closed ? m.at : null,
    });
    res.json({
      items,
      health: serverHealth(items),
      online: adminHub.list().length,
      onlinePeak: Math.max(adminHub.list().length, ...statsHistory.samples().map((s) => s.online)),
      lastBackupAt,
      backupKnown: !!backup,
      gold: gold && {
        days: 7,
        created: gold.report.flow.created,
        removed: gold.report.flow.removed,
        recovery: gold.report.flow.recovery,
      },
    });
  });

  /** 의견함을 봄: 이 번호까지는 "새 의견"으로 세지 않음 */
  router.post('/feedback/seen', async (req, res) => {
    const id = (req.body as { id?: unknown } | undefined)?.id;
    if (!isInt(id) || id < 0) return fail(res, 400, '요청 형식이 잘못되었어요.');
    const claims = res.locals.claims as TokenClaims;
    // 있는 의견까지만 (큰 번호를 보내 앞으로 올 의견까지 본 것으로 되지 않게)
    const last = (await store.listFeedback(new Date(Date.now() - 30 * DAY_MS))).at(-1)?.id ?? 0;
    const next = Math.min(id, last);
    const mine = seenChain.then(async () => {
      if (next > (await seenFeedback(claims.sub)))
        await store.setServerState(FEEDBACK_SEEN_KEY + claims.sub, next);
    });
    seenChain = mine.catch(() => undefined);
    await mine;
    res.json({ ok: true });
  });

  /** 신고 목록 (?status=open|resolved|dismissed, 없으면 모두). 새 신고 수와 많이 신고된 사람 */
  router.get('/reports', async (req, res) => {
    const q = req.query.status;
    const status = (REPORT_STATUSES as readonly unknown[]).includes(q)
      ? (q as ReportStatus)
      : undefined;
    const list = await store.listReports(200, status);
    const open = await store.listReports(500, 'open');
    const byTarget = new Map<string, number>();
    for (const r of open) byTarget.set(r.targetName, (byTarget.get(r.targetName) ?? 0) + 1);
    res.json({
      reports: list,
      openCount: open.length,
      // 새 신고가 2번 이상인 사람 (여러 사람이 같은 사람을 신고)
      repeat: [...byTarget]
        .filter(([, n]) => n >= 2)
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => ({ name, count })),
    });
  });

  /** 경제 모니터링: 최근 N일(1~90, 기본 14) 통화량·생성/회수·회수율·시장·쏠림·경고 */
  router.get('/economy/report', async (req, res) => {
    const days = Math.max(1, Math.min(90, Number(req.query.days) || 14));
    const raw = await store.economyRaw(new Date(Date.now() - days * DAY_MS));
    res.json({ period: days, ...buildEconomyReport(raw) });
  });

  router.get('/economy', async (_req, res) => {
    res.json(await store.economySummary(new Date(Date.now() - DAY_MS)));
  });

  router.get('/characters', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, MAX_NAME) : '';
    const rows = await store.searchCharacters(q, 50);
    res.json(
      rows.map((c) => ({
        name: c.name,
        username: c.username,
        role: c.role,
        online: !!adminHub.get(c.accountId),
        gold: c.gold,
        currentMap: c.currentMap,
        mutedUntil: c.mutedUntil,
        bannedUntil: c.bannedUntil,
        lastLoginAt: c.lastLoginAt ?? null,
      })),
    );
  });

  /** 골드 기록 더 보기 (?before=번호, 최근 것부터 50개씩) */
  router.get('/characters/:name/goldlog', async (req, res) => {
    const name = String(req.params.name ?? '').slice(0, MAX_NAME);
    const c = await store.characterSummary(name);
    if (!c) return fail(res, 404, `'${name}' 이름의 캐릭터가 없어요.`);
    const before = Number(req.query.before);
    res.json(
      await store.goldLogsPage(
        c.characterId,
        Number.isInteger(before) && before > 0 ? before : undefined,
        50,
      ),
    );
  });

  /** 한 사람의 하루 (?day=2026-12-26, 한국 시각): 접속·골드·편지·신고·운영 기록을 시각 차례로 */
  router.get('/characters/:name/timeline', async (req, res) => {
    const name = String(req.params.name ?? '').slice(0, MAX_NAME);
    const c = await store.characterSummary(name);
    if (!c) return fail(res, 404, `'${name}' 이름의 캐릭터가 없어요.`);
    const range = kstDayRange(String(req.query.day ?? ''));
    if (!range) return fail(res, 400, '날짜가 잘못되었어요.');
    const r = await store.dayRecords(c, new Date(range.from), new Date(range.to));
    res.json({
      name: c.name,
      day: req.query.day,
      from: range.from,
      rows: buildTimeline(c.name, range, r, deps.visitLog.of(c.accountId), describeAction),
      goldCut: r.goldCut,
      // 선 그림은 묶지 않은 시각 그대로 [시각, 바뀐 뒤 골드, 바뀐 양]
      goldLine: r.gold.flatMap((x) => (x.at ? [[x.at.getTime(), x.balance, x.delta]] : [])),
      // 이 시각 앞의 접속 기록은 남아 있지 않음
      visitsSince: deps.visitLog.since(),
    });
  });

  /** 스냅샷 목록 (최근 30개) */
  router.get('/characters/:name/snapshots', async (req, res) => {
    const name = String(req.params.name ?? '').slice(0, MAX_NAME);
    const c = await store.characterSummary(name);
    if (!c) return fail(res, 404, `'${name}' 이름의 캐릭터가 없어요.`);
    res.json(await store.listSnapshots(c.characterId, 30));
  });

  router.get('/characters/:name', async (req, res) => {
    const name = String(req.params.name ?? '').slice(0, MAX_NAME);
    const d = await adminService.detail(name);
    if (!d) return fail(res, 404, `'${name}' 이름의 캐릭터가 없어요.`);
    res.json({
      ...d,
      tileX: Math.floor(d.x / TILE_SIZE),
      tileY: Math.floor(d.y / TILE_SIZE),
      items: d.items.map((i) => ({ ...i, name: itemById(i.itemId)?.name ?? i.itemId })),
    });
  });

  router.get('/actions', async (req, res) => {
    const limit = Math.min(
      Math.max(Number.parseInt(String(req.query.limit ?? '50'), 10) || 50, 1),
      200,
    );
    let targetAccountId: string | undefined;
    if (typeof req.query.target === 'string' && req.query.target.trim()) {
      const t = await store.characterSummary(req.query.target.slice(0, MAX_NAME));
      if (!t) return res.json([]);
      targetAccountId = t.accountId;
    }
    const rows = await store.listAdminActions(limit, targetAccountId);
    res.json(
      rows.map((a) => ({
        id: a.id,
        createdAt: a.createdAt,
        actorName: a.actorName,
        source: a.source,
        action: a.action,
        label: ADMIN_ACTION_LABEL[a.action as AdminActionKind] ?? a.action,
        targetName: a.targetName ?? null,
        reason: a.reason,
        result: a.result,
        revertedBy: a.revertedBy,
        revertible:
          a.result === 'ok' && !a.revertedBy && REVERTIBLE.includes(a.action as AdminActionKind),
        text: describeAction(a),
      })),
    );
  });

  router.get('/feedback', async (req, res) => {
    const raw = typeof req.query.since === 'string' ? Date.parse(req.query.since) : NaN;
    const since = Number.isNaN(raw) ? new Date(Date.now() - 7 * DAY_MS) : new Date(raw);
    // ?before=번호: 그보다 앞의 것 ("더 보기")
    const before = Number(req.query.before) || Infinity;
    const rows = (await store.listFeedback(since)).filter((f) => f.id < before);
    res.json(rows.reverse().slice(0, FEEDBACK_PAGE));
  });

  router.get('/commands', (_req, res) => {
    res.json({ groups: GM_GROUPS, commands: GM_COMMANDS, field: FIELD_COMMANDS });
  });

  router.get('/items', (_req, res) => {
    res.json(
      ITEMS.map((i) => ({
        id: i.id,
        name: i.name,
        kind: i.kind,
        grade: itemGrade(i),
        icon: iconFrame(i.id),
      })),
    );
  });

  // 아이템 도감 (읽기 전용): 등급·가격·아이콘·얻는 곳·확률. 그림은 게임 화면(Godot)이 그린 것을 뽑아 둔 /admin/items.png
  router.get('/items/catalog', (_req, res) => {
    res.json({
      sheet: ICONS && { cols: ICONS.cols, rows: Math.ceil(ICONS.ids.length / ICONS.cols) },
      grades: GRADES.map((g) => ({ id: g, label: GRADE_LABEL[g], color: GRADE_COLOR[g] })),
      items: itemCatalog().map((i) => ({ ...i, icon: iconFrame(i.id) })),
    });
  });

  router.get('/festival', async (_req, res) => {
    await festival.ready;
    const f = festival.current();
    const m = festival.message();
    res.json({
      themes: FESTIVAL_THEMES,
      festival: f
        ? {
            ...f,
            status: f.settled
              ? 'settled'
              : f.startsAt > Date.now()
                ? 'scheduled'
                : isFestivalActive(f, Date.now())
                  ? 'active'
                  : 'ending',
          }
        : null,
      top: m.top,
      count: m.count,
    });
  });

  router.get('/events', async (_req, res) => {
    await events.ready;
    const now = Date.now();
    res.json({
      now,
      limits: EVENT_LIMITS,
      events: events.list().map((e) => ({
        ...e,
        status: e.endedAt
          ? 'ended'
          : isEventActive(e, now)
            ? 'active'
            : e.startsAt > now
              ? 'scheduled'
              : 'done',
        effect: eventEffectText(e),
      })),
    });
  });

  router.post('/action', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { requestId, reason } = body;
    if (typeof requestId !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(requestId))
      return fail(res, 400, '요청 번호가 잘못되었어요. 페이지를 새로 고쳐 주세요.');
    if (typeof reason !== 'string' || !reason.trim()) return fail(res, 400, '이유를 적어 주세요.');
    if (reason.length > MAX_REASON) return fail(res, 400, `이유는 ${MAX_REASON}자까지예요.`);
    const request = parseWebRequest(body.request);
    if (typeof request === 'string') return fail(res, 400, request);
    const claims = res.locals.claims as TokenClaims;
    const me = await store.findCharacterByAccount(claims.sub);
    const result = await adminService.run(
      { accountId: claims.sub, name: me?.name ?? claims.username, source: 'web' },
      request,
      reason,
      requestId as Parameters<AdminService['run']>[3],
    );
    res.json(result);
  });

  router.use((_req, res) => fail(res, 404, '없는 주소예요.'));

  const onError: ErrorRequestHandler = (
    err: { status?: number; type?: string },
    _req,
    res,
    _next,
  ) => {
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large')
      return fail(res, err.status ?? 400, '요청 형식이 잘못되었어요.');
    console.error('[admin-web]', err);
    fail(res, 500, '서버 오류가 났어요. 서버 로그를 확인해 주세요.');
  };
  router.use(onError);
  return router;
}

// ── /admin (화면 파일) ────────────────────────────────

const PAGE_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** 물건 그림판(admin/items.png)의 칸 차례 — meadow-godot tools/export_item_icons.gd가 그림과 함께 만듦 */
function readIcons(): { cols: number; ids: string[] } | null {
  const dir = findAdminDir();
  if (!dir) return null;
  try {
    return JSON.parse(readFileSync(join(dir, 'items.json'), 'utf8')) as {
      cols: number;
      ids: string[];
    };
  } catch (err) {
    console.warn('[admin-web] 물건 그림 목록을 읽지 못함', err);
    return null;
  }
}
const ICONS = readIcons();
const ICON_AT = new Map(ICONS?.ids.map((id, i) => [id, i]));
/** 그림판의 칸 번호 (없으면 null) */
export const iconFrame = (id: string): number | null => ICON_AT.get(id) ?? null;

const PAGE_FILES: Record<string, string> = {
  'index.html': 'text/html; charset=utf-8',
  'admin.js': 'text/javascript; charset=utf-8',
  'admin.css': 'text/css; charset=utf-8',
  'items.png': 'image/png',
};

/** 화면 파일들의 지문. 파일이 바뀐 서버로 새로 켜면 달라짐. 못 읽으면 '' (알아채기만 쉼, 게임 서버는 그대로 켜짐) */
function pageVersion(): string {
  const dir = findAdminDir();
  if (!dir) return '';
  try {
    const h = createHash('sha256');
    for (const f of Object.keys(PAGE_FILES)) h.update(readFileSync(join(dir, f)));
    return h.digest('hex').slice(0, 12);
  } catch (err) {
    console.warn('[admin-web] 화면 파일의 지문을 만들지 못함', err);
    return '';
  }
}
const PAGE_VERSION = pageVersion();

/** admin/ 폴더 찾기: src/admin/http.ts(tsx) → ../../admin, dist/index.js(번들) → ../admin */
export function findAdminDir(): string | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(here, '../../admin'),
    resolve(here, '../admin'),
    resolve(process.cwd(), 'admin'),
    resolve(process.cwd(), 'packages/server/admin'),
  ];
  return candidates.find((c) => existsSync(join(c, 'index.html'))) ?? null;
}

/** /admin 에 붙이는 라우터: index.html·admin.js·admin.css·items.png 네 파일만 */
export function adminPage(cfAccess?: CfAccessConfig) {
  const router = express.Router();
  const dir = findAdminDir();
  if (!dir) console.warn('[admin-web] admin/ 폴더를 찾지 못해 /admin 페이지를 열 수 없어요.');

  router.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', PAGE_CSP);
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-cache');
    next();
  });
  router.use(cfAccessGuard(cfAccess, false));

  const send = (file: string) => async (_req: Request, res: Response) => {
    if (!dir)
      return res.status(404).type('text/plain; charset=utf-8').send('관리 페이지 파일이 없어요.');
    const raw = await readFile(join(dir, file));
    const body =
      file === 'index.html' ? raw.toString('utf8').replace('__PAGE_VERSION__', PAGE_VERSION) : raw;
    res.type(PAGE_FILES[file] ?? 'application/octet-stream').send(body);
  };
  router.get('/', send('index.html'));
  router.get('/admin.js', send('admin.js'));
  router.get('/admin.css', send('admin.css'));
  router.get('/items.png', send('items.png'));
  router.use((_req, res) => {
    res.status(404).type('text/plain; charset=utf-8').send('없는 주소예요.');
  });
  return router;
}
