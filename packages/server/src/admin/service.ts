// 운영자 서비스: 채팅 명령·웹 관리 페이지·명령줄 스크립트가 모두 이 함수들로만 게임을 바꿈.
// - 접속 중인 사람은 그 사람이 있는 룸을 통해 (AdminHub.apply) → 메모리 원본이 바뀌고 평소처럼 저장
// - 접속하지 않은 사람에게 주는 것은 운영자 편지로 (받기가 이미 두 번 받기를 막음)
// - 바꾸는 일은 모두 운영자 기록(AdminAction)에 남김. 같은 요청 번호는 한 번만 처리
import type { GoldenBoard } from '../golden.ts';
import { randomUUID } from 'node:crypto';
import {
  isOwnedMap,
  ADMIN_ACTION_LABEL,
  CLOSE_CODE,
  MAP_NAMES,
  MESSAGE,
  REVERTIBLE,
  STACK_MAX,
  WEATHER_LABEL,
  formatDuration,
  formatKst,
  formatGameTime,
  isMapId,
  itemById,
  isFruitTree,
  treeDaysLeft,
  treeGrown,
  emptyHouseStyle,
  houseStyleById,
  mapInfo,
  tileCenter,
  type AdminActionKind,
  type NoticeMessage,
  type Weather,
  eventEffectText,
  eventProblem,
  FESTIVAL_THEMES,
  festivalProblem,
  type FestivalTheme,
  REPORT_STATUS_LABEL,
  type ReportStatus,
  residentById,
  residentHearts,
  RESIDENTS,
  POINTS_PER_HEART,
  RESIDENT_MAX_POINTS,
  emptyBond,
  requestDay,
  TOWN_PROJECTS,
  HARVEST_FEST,
  STARLIGHT_FEST,
  BLOSSOM_FEST,
  SEASIDE_FEST,
  festProjectYear,
  CLASSIC_ISLAND,
  ISLAND_MOODS,
  islandCodes,
  islandLayout,
  josa,
  undressPet,
} from '@mmo/shared';
import type {
  AccountRecord,
  AdminActionEntry,
  AdminActionOutcome,
  CharacterSummary,
  Economy,
  MailNew,
  Store,
} from '../store.ts';
import { ADMIN_MAIL_FROM, DuplicateError } from '../store.ts';
import { forgetShipReport } from '../shipReports.ts';
import type { SocialHub } from '../social.ts';
import type { EventBoard } from '../events.ts';
import { FestivalError, type FestivalBoard } from '../festival.ts';
import type { TownBoard } from '../townBoard.ts';
import type { WorldClock } from '../worldClock.ts';
import { SNAPSHOT_KIND_LABEL, economyFromJson, itemCount } from '../snapshot.ts';
import type { ScheduleBoard } from '../schedule.ts';
import type { FarmEvents } from '../farms.ts';
import type { LeftoverSaves } from '../leftoverSaves.ts';
import type { SessionRegistry } from '../sessions.ts';
import type { AdminHub, LiveInfo, LiveOp, LivePlayer, LiveResult, Location } from './hub.ts';

export interface Actor {
  accountId: string;
  name: string;
  source: 'chat' | 'web' | 'cli';
}

export interface AdminResult {
  ok: boolean;
  /** 결과 (여러 줄일 수 있음) */
  lines: string[];
  actionId?: number;
}

/** 한 번에 줄 수 있는 아이템 수·골드 (오타로 너무 많이 주지 않게) */
export const GIVE_MAX = 999;
export const GOLD_MAX = 1_000_000;
/** 운영자 한 명이 1분에 할 수 있는 변경 수 */
export const ACTIONS_PER_MINUTE = 30;
/** 하기 전에 먼저 적은 기록. 끝까지 이대로면 도중에 끊긴 것 (주었는지 직접 확인해야 함) */
export const UNFINISHED = '끝났는지 확인하지 못했어요 (적용됐을 수 있음)';
/** 계정에 관한 기록 (웹 운영자의 아이디·접속 주소가 들어 있음 → 게임 안에서는 보여 주지 않음) */
const ACCOUNT_ACTIONS: readonly string[] = ['webLogin', 'webPassword', 'role', 'logout'];
/** 게임 안에서 웹 운영자를 부르는 말 (로그인 아이디 대신) */
const WEB_NAME = '운영자 페이지';
/** 적어 두고 하던 중에 오류가 나서, 됐는지 알 수 없음 */
class UnfinishedError extends Error {
  constructor(
    readonly id: number,
    cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
  }
}
/** 접속하지 않은 사람이 아직 저장 중이라 고치지 못함 */
const UNSETTLED = '나가면서 저장하는 중이라 고치지 못했어요';
/** 영구 = 9999년 */
const FOREVER = new Date('9999-01-01T00:00:00Z');
export const CLOCK_STATE_KEY = 'worldClock';

const ok = (lines: string | string[], actionId?: number): AdminResult => ({
  ok: true,
  lines: Array.isArray(lines) ? lines : [lines],
  actionId,
});
const fail = (line: string): AdminResult => ({ ok: false, lines: [line] });

const fmtDate = (d: Date | null | undefined) =>
  d
    ? d.getFullYear() >= 9999
      ? '영구'
      : d.toLocaleString('ko-KR', {
          timeZone: 'Asia/Seoul',
          dateStyle: 'short',
          timeStyle: 'short',
        })
    : '';

export interface AdminDeps {
  store: Store;
  /** 황금섬 워프 (/황금섬) */
  golden: GoldenBoard;
  hub: AdminHub;
  social: SocialHub;
  board: TownBoard;
  clock: WorldClock;
  events: EventBoard;
  festival: FestivalBoard;
  schedule: ScheduleBoard;
  /** 열린 섬·집 룸에 주인 집 상태 알림 (스냅샷 복원 뒤 — 넓힌 집·공사를 되돌렸을 때) */
  farms?: FarmEvents;
  /** 떠날 때 저장하지 못해 맡아 둔 것 (되돌리기 전에 먼저 저장) */
  leftovers: LeftoverSaves;
  sessions: SessionRegistry;
}

/** 요청 하나 (웹·명령이 같은 모양으로 부름) */
export type AdminRequest =
  | { action: 'give'; target: string; itemId: string; quantity: number }
  | { action: 'take'; target: string; itemId: string; quantity: number }
  | { action: 'gold'; target: string; delta: number }
  | { action: 'summon'; target: string; to: Location }
  | { action: 'goto'; target: string }
  | { action: 'unstuck'; target: string }
  | { action: 'kick'; target: string }
  /** keepLonger: 이미 더 길게 금지돼 있으면 그대로 둠 (게임 안 명령이 웹에서 건 금지를 줄이지 못하게) */
  | { action: 'mute'; target: string; durationMs: number; keepLonger?: boolean }
  | { action: 'unmute'; target: string }
  | { action: 'ban'; target: string; durationMs: number }
  | { action: 'unban'; target: string }
  | { action: 'revert'; id: number }
  | { action: 'time'; hour: number; minute: number }
  | { action: 'day'; days: number }
  | { action: 'season' }
  | { action: 'weather'; weather: Weather }
  | { action: 'announce'; text: string }
  | { action: 'project'; index?: number }
  | {
      action: 'eventStart';
      name: string;
      luck: number;
      xp: number;
      startsAt: number;
      endsAt: number;
    }
  | { action: 'eventEnd'; id: string }
  | {
      action: 'festivalStart';
      name: string;
      theme: FestivalTheme;
      startsAt: number;
      endsAt: number;
    }
  | { action: 'festivalEnd'; id?: string }
  | { action: 'reportResolve'; id: number; status: ReportStatus; note?: string }
  | { action: 'snapshot'; target: string; note?: string }
  | { action: 'restore'; id: number }
  | { action: 'scheduleNotice'; at: number; text: string }
  | { action: 'cancelNotice'; id: number }
  | { action: 'noticeMove'; id: number; at: number }
  | { action: 'eventMove'; id: string; startsAt: number; endsAt: number }
  | { action: 'festivalMove'; id: string; startsAt: number; endsAt: number }
  | { action: 'maintenance'; at: number; text: string }
  | { action: 'maintenanceMove'; from: number; at: number }
  | { action: 'maintenanceCancel'; seen?: number }
  | { action: 'residentPoints'; target: string; residentId: string; delta: number }
  | { action: 'smeltFinish'; target: string }
  | { action: 'golden'; target: string };

export class AdminService {
  constructor(private deps: AdminDeps) {}

  // ── 권한 ───────────────────────────────────────────

  /** 운영자인지 (매번 DB에서 다시 읽음 → 역할을 빼면 바로 적용) */
  async isGm(accountId: string): Promise<boolean> {
    const a = await this.deps.store.findAccount(accountId);
    // 차단된 계정은 운영자 권한도 없음 (토큰을 훔친 사람이 진짜 운영자를 차단해도 버티지 못하게)
    return a?.role === 'gm' && !(a.bannedUntil && a.bannedUntil.getTime() > Date.now());
  }

  /** 게임 안 운영자의 계정 (운영 모드를 켤 수 있는 계정). 아니거나 차단됐으면 null */
  async gamePlayGm(accountId: string): Promise<AccountRecord | null> {
    const a = await this.deps.store.findAccount(accountId);
    const banned = !!a?.bannedUntil && a.bannedUntil.getTime() > Date.now();
    return a?.role === 'gmplay' && !banned ? a : null;
  }

  /** 게임을 바꾸지 않는 운영자 일(로그인·운영 모드)을 기록에 남김 */
  async note(
    actor: Actor,
    action: 'webLogin' | 'webPassword' | 'gmModeOn' | 'gmModeOff',
    target: { accountId: string; name: string } | null,
    reason: string,
    /** 아직 하지 않음: 끝나면 noteDone으로 결과를 적음 */
    pending = false,
  ): Promise<number> {
    return this.deps.store.addAdminAction({
      actorAccountId: actor.accountId,
      actorName: actor.name,
      source: actor.source,
      action,
      targetAccountId: target?.accountId ?? null,
      targetName: target?.name ?? null,
      params: {},
      reason,
      requestId: randomUUID(),
      result: pending ? 'failed' : 'ok',
      error: pending ? UNFINISHED : null,
    });
  }

  /** 먼저 적어 둔 일의 결과 (error가 null이면 함). 적지 못하면 "확인하지 못했어요"로 남음 */
  async noteDone(id: number, error: string | null): Promise<void> {
    await this.deps.store
      .finishAdminAction(id, { result: error === null ? 'ok' : 'failed', error })
      .catch((err: unknown) => console.error(`[admin] #${id} 결과를 적지 못함`, err));
  }

  /** 접속해 있으면 화면에 한 줄 알림 */
  tell(accountId: string, text: string) {
    const live = this.deps.hub.get(accountId);
    if (live) this.deps.social.notice(live.characterId, text);
  }

  /** 다른 기기에서 들어와 운영 모드가 저절로 꺼짐 */
  async gmModeLost(accountId: string, name: string): Promise<void> {
    console.warn(`[admin] ${name}: 다른 기기에서 접속해 운영 모드를 껐어요`);
    await this.note(
      { accountId, name, source: 'chat' },
      'gmModeOff',
      { accountId, name },
      '다른 기기에서 접속해 저절로 꺼짐',
    ).catch((err: unknown) => console.error('[admin] 기록하지 못함', err));
  }

  /** 운영자 한 명이 1분에 할 수 있는 변경 수 (토큰이 새어도 대량으로 찍어 내지 못하게) */
  private recent = new Map<string, number[]>();
  private rateLimited(accountId: string, now = Date.now()): boolean {
    const list = (this.recent.get(accountId) ?? []).filter((t) => now - t < 60_000);
    if (list.length >= ACTIONS_PER_MINUTE) return true;
    list.push(now);
    this.recent.set(accountId, list);
    return false;
  }

  // ── 조회 (기록하지 않음) ─────────────────────────────

  who(): AdminResult {
    const list = this.deps.hub.list();
    if (list.length === 0) return ok('접속한 사람이 없어요.');
    return ok([
      `접속 ${list.length}명`,
      ...list.map((p) => {
        const { x, y } = p.position();
        return `· ${p.name} — ${p.where} (${Math.floor(x / 16)}, ${Math.floor(y / 16)})`;
      }),
    ]);
  }

  /** 캐릭터 상세 (웹·명령 공용) */
  async detail(name: string) {
    const c = await this.deps.store.characterSummary(name);
    if (!c) return null;
    const live = this.deps.hub.get(c.accountId);
    const info = live ? this.liveInfo(live) : null;
    // 접속 중이면 가방·골드는 서버 메모리, 나머지(화로·주민·꾸미기 등)는 DB (최대 5초 전)
    const eco = await this.deps.store.loadEconomy(c.characterId);
    const items =
      info?.items ??
      summarize(
        eco?.inventory.flatMap((s) => (s ? [{ itemId: s.itemId, quantity: s.quantity }] : [])) ??
          [],
      );
    const logs = await this.deps.store.goldLogsPage(c.characterId, undefined, 15);
    const mail = await this.deps.store.countMail(c.characterId);
    const projects = await this.deps.store.loadTownProjects();
    // 섬: 시드·이름·성격·미리보기(칸 글자)·별점·황금 워프
    const ch = await this.deps.store.findCharacterByAccount(c.accountId);
    const layout = islandLayout(ch?.island);
    const now = Date.now();
    const island = {
      seed: layout.seed,
      name: layout.name,
      mood: layout.seed === CLASSIC_ISLAND ? '처음 농장' : ISLAND_MOODS[layout.mood].desc,
      width: layout.map.width,
      codes: islandCodes(layout.map),
      stars: eco?.islandStars ?? 0,
      warpUntil: this.deps.golden.warp(c.accountId, now)?.until ?? null,
      goldenUntil: this.deps.golden.visitUntil(c.accountId, now),
      trees: islandTrees(eco, this.deps.clock.today()),
    };
    return {
      ...c,
      island,
      online: !!live,
      where: info?.where ?? (isMapId(c.currentMap) ? MAP_NAMES[c.currentMap] : c.currentMap),
      x: info?.x ?? c.x,
      y: info?.y ?? c.y,
      gold: info?.gold ?? eco?.gold ?? c.gold,
      bagSize: info?.bagSize ?? eco?.bag.size ?? 0,
      energy: info?.energy ?? null,
      items,
      goldLogs: logs,
      mail,
      more: characterMore(eco, c.characterId, projects.contributions),
    };
  }

  async info(name: string): Promise<AdminResult> {
    const d = await this.detail(name);
    if (!d) return fail(`'${name}' 이름의 캐릭터가 없어요.`);
    const now = Date.now();
    const lines = [
      `${d.name} (아이디 ${d.username}${d.role === 'gm' ? ', 운영자' : ''}) — ${d.online ? '접속 중' : '접속 안 함'}`,
      `있는 곳: ${d.where} (${Math.floor(d.x / 16)}, ${Math.floor(d.y / 16)})${d.energy !== null ? ` · 기력 ${d.energy}` : ''}`,
      `골드 ${d.gold.toLocaleString()}G · 가방 ${d.items.length}종 (${d.bagSize}칸) · 편지 ${d.mail.total}통`,
    ];
    if (d.items.length)
      lines.push(
        `가방: ${d.items
          .slice(0, 12)
          .map((i) => `${itemById(i.itemId)?.name ?? i.itemId}×${i.quantity}`)
          .join(', ')}${d.items.length > 12 ? ' …' : ''}`,
      );
    if (d.mutedUntil && d.mutedUntil.getTime() > now)
      lines.push(`채팅 금지: ${fmtDate(d.mutedUntil)}까지`);
    if (d.bannedUntil && d.bannedUntil.getTime() > now)
      lines.push(`차단: ${fmtDate(d.bannedUntil)}까지${d.banReason ? ` (${d.banReason})` : ''}`);
    return ok(lines);
  }

  /** field: 게임 안 운영 모드에서 볼 때 (웹 운영자의 로그인 아이디를 가림) — 아래 schedules·snapshots·log도 */
  async reports(limit = 10, field = false): Promise<AdminResult> {
    const rows = await this.deps.store.listReports(Math.min(Math.max(limit, 1), 50));
    if (rows.length === 0) return ok('신고가 없어요.');
    return ok(
      rows.map(
        (r) =>
          `#${r.id} [${REPORT_STATUS_LABEL[r.status]}] ${r.createdAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} ${r.reporterName} → ${r.targetName}: ${r.reason}${r.handledBy ? ` (${field ? WEB_NAME : r.handledBy}${r.note ? `: ${r.note}` : ''})` : ''}`,
      ),
    );
  }

  // ── 새 시스템 조회: 주민 친밀도 · 화로 · 마을 의뢰 기여 ──

  async residentsInfo(name: string): Promise<AdminResult> {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const eco = await this.economyNow(t);
    if (!eco) return fail(`${t.name}: 방금 나갔어요. 다시 해 주세요.`);
    const today = requestDay(Date.now());
    return ok([
      `${t.name}의 주민 친밀도 (하트 1개 = ${POINTS_PER_HEART}점, 바꾸기: /친밀도)`,
      ...RESIDENTS.map((r) => {
        const b = eco.residents?.[r.id];
        if (!b) return `· ${r.name}: 아직 없음`;
        return `· ${r.name}: 하트 ${residentHearts(b.points)} (${b.points}점) · 오늘 대화 ${b.talkDay === today ? '함' : '안 함'} · 선물 ${b.gifted}개${b.chats?.length ? ` · 고르기 대화 ${b.chats.join(',')}` : ''}`;
      }),
    ]);
  }

  async smeltingInfo(name: string): Promise<AdminResult> {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const eco = await this.economyNow(t);
    if (!eco) return fail(`${t.name}: 방금 나갔어요. 다시 해 주세요.`);
    const jobs = eco.smelting ?? [];
    if (!jobs.length) return ok(`${t.name}의 화로·항아리는 비어 있어요.`);
    const today = this.deps.clock.today();
    return ok([
      `${t.name}의 화로·항아리 (오늘 게임 날짜 ${today}, 바로 끝내기: /화로완료)`,
      ...jobs.map(
        (j) =>
          `· ${itemById(j.itemId)?.name ?? j.itemId} ×${j.quantity} — ${j.readyDay <= today ? '다 됨 (접속·날이 바뀔 때 가방으로)' : `게임 날짜 ${j.readyDay}에 다 됨`}`,
      ),
    ]);
  }

  async contributionsInfo(name: string): Promise<AdminResult> {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const projects = await this.deps.store.loadTownProjects();
    const mine = new Map<string, number>();
    for (const c of projects.contributions)
      if (c.characterId === t.characterId)
        mine.set(c.projectId, (mine.get(c.projectId) ?? 0) + c.amount);
    if (!mine.size) return ok(`${t.name}${josa(t.name, '은')} 아직 마을 의뢰에 낸 것이 없어요.`);
    return ok([
      `${t.name}의 마을 의뢰 기여`,
      ...[...mine].map(
        ([id, n]) =>
          `· ${TOWN_PROJECTS.find((p) => p.id === id)?.name ?? harvestName(id)}: ${n.toLocaleString()}개`,
      ),
    ]);
  }

  /** 예약 공지·점검 예정 */
  async schedules(field = false): Promise<AdminResult> {
    const { schedule } = this.deps;
    await schedule.ready;
    const m = schedule.maintenance();
    const lines = [
      m === null
        ? '점검: 예정 없음'
        : m.closed
          ? `점검: 지금 점검 중 (${formatKst(m.since)}부터, 운영자만 접속. 끝내려면 /점검취소)`
          : `점검: ${formatKst(m.at)} (${field ? WEB_NAME : m.by})${m.text ? ` — ${m.text}` : ''}`,
    ];
    const list = schedule.notices();
    lines.push(
      list.length ? `예약 공지 ${list.length}개 (취소: /예약취소 번호)` : '예약 공지: 없음',
    );
    for (const n of list)
      lines.push(`#${n.id} ${formatKst(n.at)} (${field ? WEB_NAME : n.by}) ${n.text}`);
    return ok(lines);
  }

  /** 캐릭터 스냅샷 목록 (최근 것부터) */
  async snapshots(name: string, limit = 10, field = false): Promise<AdminResult> {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const rows = await this.deps.store.listSnapshots(
      t.characterId,
      Math.min(Math.max(limit, 1), 30),
    );
    if (rows.length === 0) return ok(`${t.name}의 스냅샷이 없어요.`);
    return ok([
      `${t.name}의 스냅샷 (복원: /복원 번호)`,
      ...rows.map(
        (r) =>
          `#${r.id} ${fmtDate(r.createdAt)} [${SNAPSHOT_KIND_LABEL[r.kind]}${r.takenBy ? ` ${field ? WEB_NAME : r.takenBy}` : ''}] 골드 ${r.gold.toLocaleString()}G · 아이템 ${r.items}개${r.note ? ` — ${r.note}` : ''}`,
      ),
    ]);
  }

  /** field: 게임 안 운영 모드에서 볼 때. 웹 로그인 아이디·접속 주소·서버 오류 내용은 빼고 */
  async log(limit = 10, field = false): Promise<AdminResult> {
    const n = Math.min(Math.max(limit, 1), 50);
    let rows = await this.deps.store.listAdminActions(field ? n * 4 : n);
    if (field)
      rows = rows
        .filter((a) => !ACCOUNT_ACTIONS.includes(a.action))
        .slice(0, n)
        .map((a) => ({
          ...a,
          actorName: a.source === 'web' ? WEB_NAME : a.actorName,
          error: null,
        }));
    if (rows.length === 0) return ok('운영자 기록이 없어요.');
    return ok(rows.map(describeAction));
  }

  // ── 바꾸기 (모두 기록) ───────────────────────────────

  async run(
    actor: Actor,
    req: AdminRequest,
    reason: string,
    requestId = randomUUID(),
  ): Promise<AdminResult> {
    const done = await this.deps.store.findAdminActionByRequest(requestId);
    if (done?.result === 'failed')
      return fail(`#${done.id} 이미 보낸 요청이에요: ${done.error ?? '실패'}`);
    if (done) return ok(`이미 처리한 요청이에요 (#${done.id}).`, done.id);
    if (actor.source !== 'cli' && this.rateLimited(actor.accountId))
      return fail(`1분에 ${ACTIONS_PER_MINUTE}번까지 할 수 있어요. 잠시 뒤에 다시 해 주세요.`);
    const why = reason.trim().slice(0, 200) || '이유 없음';
    try {
      return await this.dispatch(actor, req, why, requestId);
    } catch (err) {
      if (err instanceof DuplicateError) return ok('이미 처리한 요청이에요.');
      console.error('[admin] 실패', req.action, err);
      if (err instanceof UnfinishedError)
        return fail(
          `#${err.id} 하던 중에 오류가 나서 됐는지 알 수 없어요. 다시 하기 전에 그 사람의 가방·골드·편지를 확인해 주세요.`,
        );
      await this.record(actor, req.action, null, req, why, requestId, {
        error: err instanceof Error ? err.message : String(err),
      }).catch(() => {});
      return fail('처리하지 못했어요. 서버 로그를 확인해 주세요.');
    }
  }

  private async dispatch(
    actor: Actor,
    req: AdminRequest,
    reason: string,
    rid: string,
  ): Promise<AdminResult> {
    switch (req.action) {
      case 'give':
        return this.give(actor, req.target, req.itemId, req.quantity, reason, rid);
      case 'take':
        return this.take(actor, req.target, req.itemId, req.quantity, reason, rid);
      case 'gold':
        return this.gold(actor, req.target, req.delta, reason, rid);
      case 'summon':
        return this.move(actor, 'summon', req.target, req.to, reason, rid);
      case 'goto':
        return this.goto(actor, req.target, reason, rid);
      case 'unstuck':
        return this.unstuck(actor, req.target, reason, rid);
      case 'kick':
        return this.kick(actor, req.target, reason, rid);
      case 'mute':
        return this.mute(actor, req.target, req.durationMs, reason, rid, req.keepLonger);
      case 'unmute':
        return this.unmute(actor, req.target, reason, rid);
      case 'ban':
        return this.ban(actor, req.target, req.durationMs, reason, rid);
      case 'unban':
        return this.unban(actor, req.target, reason, rid);
      case 'revert':
        return this.revert(actor, req.id, reason, rid);
      case 'time':
      case 'day':
      case 'season':
      case 'weather':
        return this.world(actor, req, reason, rid);
      case 'announce':
        return this.announce(actor, req.text, reason, rid);
      case 'project':
        return this.project(actor, req.index, reason, rid);
      case 'eventStart':
        return this.eventStart(actor, req, reason, rid);
      case 'eventEnd':
        return this.eventEnd(actor, req.id, reason, rid);
      case 'festivalStart':
        return this.festivalStart(actor, req, reason, rid);
      case 'festivalEnd':
        return this.festivalEnd(actor, req.id, reason, rid);
      case 'reportResolve':
        return this.reportResolve(actor, req, reason, rid);
      case 'snapshot':
        return this.snapshot(actor, req.target, req.note ?? '', reason, rid);
      case 'restore':
        return this.restore(actor, req.id, reason, rid);
      case 'eventMove':
        return this.eventMove(actor, req, reason, rid);
      case 'festivalMove':
        return this.festivalMove(actor, req, reason, rid);
      case 'scheduleNotice':
      case 'cancelNotice':
      case 'noticeMove':
      case 'maintenance':
      case 'maintenanceMove':
      case 'maintenanceCancel':
        return this.scheduleAction(actor, req, reason, rid);
      case 'residentPoints':
        return this.residentPoints(actor, req.target, req.residentId, req.delta, reason, rid);
      case 'smeltFinish':
        return this.smeltFinish(actor, req.target, reason, rid);
      case 'golden':
        return this.goldenWarp(actor, req.target, reason, rid);
    }
  }

  private async target(name: string): Promise<CharacterSummary | null> {
    return name.trim() ? this.deps.store.characterSummary(name) : null;
  }

  private notFound = (name: string) => fail(`'${name}' 이름의 캐릭터가 없어요.`);

  private async give(
    actor: Actor,
    name: string,
    itemId: string,
    quantity: number,
    reason: string,
    rid: string,
  ) {
    const item = itemById(itemId);
    if (!item) return fail('없는 아이템이에요.');
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > GIVE_MAX)
      return fail(`개수는 1~${GIVE_MAX}개로 적어 주세요.`);
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const live = this.deps.hub.get(t.accountId);
    const label = `${item.name}×${quantity}`;
    const params = { itemId: item.id, quantity, via: live ? 'live' : 'mail' };
    if (live) {
      const { id, r } = await this.logged(actor, 'give', t, params, reason, rid, async () =>
        this.applyTo(live, {
          kind: 'give',
          itemId: item.id,
          quantity,
          detail: `운영자 지급: ${label} (${reason})`,
        }),
      );
      if (!r.ok) return fail(`${t.name}: ${r.reason}`);
      return ok(`#${id} ${t.name}에게 ${label}${josa(label, '을')} 줬어요 (가방).`, id);
    }
    // 접속하지 않음 → 운영자 편지 (한 통에 99개씩)
    const { id } = await this.logged(actor, 'give', t, params, reason, rid, async (_id, note) => {
      const mails: MailNew[] = [];
      for (let left = quantity; left > 0; left -= STACK_MAX)
        mails.push({
          toCharacterId: t.characterId,
          fromCharacterId: 'system',
          fromName: ADMIN_MAIL_FROM,
          text: reason,
          itemId: item.id,
          quantity: Math.min(STACK_MAX, left),
          gold: 0,
        });
      note.params = { ...params, mailIds: await this.deps.store.sendSystemMails(mails) };
      return { ok: true };
    });
    return ok(
      `#${id} ${t.name}${josa(t.name, '은')} 접속 중이 아니라 운영자 편지로 ${label}${josa(label, '을')} 보냈어요.`,
      id,
    );
  }

  private async take(
    actor: Actor,
    name: string,
    itemId: string,
    quantity: number,
    reason: string,
    rid: string,
  ) {
    const item = itemById(itemId);
    if (!item) return fail('없는 아이템이에요.');
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > GIVE_MAX)
      return fail(`개수는 1~${GIVE_MAX}개로 적어 주세요.`);
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const live = this.deps.hub.get(t.accountId);
    if (!live) return fail(`${t.name}${josa(t.name, '이')} 접속해 있을 때만 회수할 수 있어요.`);
    const params = { itemId: item.id, quantity };
    const { id, r } = await this.logged(actor, 'take', t, params, reason, rid, async () =>
      this.applyTo(live, {
        kind: 'take',
        itemId: item.id,
        quantity,
        detail: `운영자 회수: ${item.name}×${quantity} (${reason})`,
      }),
    );
    if (!r.ok) return fail(`${t.name}: ${r.reason}`);
    return ok(
      `#${id} ${t.name}의 가방에서 ${item.name}×${quantity}${josa(quantity, '을')} 뺐어요.`,
      id,
    );
  }

  private async gold(actor: Actor, name: string, delta: number, reason: string, rid: string) {
    if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > GOLD_MAX)
      return fail(`금액은 +1 ~ +${GOLD_MAX.toLocaleString()} 또는 -로 적어 주세요.`);
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const live = this.deps.hub.get(t.accountId);
    const sign = delta > 0 ? `+${delta}` : `${delta}`;
    if (live) {
      const params = { delta, via: 'live' };
      const { id, r } = await this.logged(actor, 'gold', t, params, reason, rid, async () =>
        this.applyTo(live, { kind: 'gold', delta, detail: `운영자 골드 ${sign} (${reason})` }),
      );
      if (!r.ok) return fail(`${t.name}: ${r.reason}`);
      return ok(`#${id} ${t.name}의 골드 ${sign}G.`, id);
    }
    if (delta < 0)
      return fail(`${t.name}${josa(t.name, '이')} 접속해 있을 때만 골드를 뺄 수 있어요.`);
    const params = { delta, via: 'mail' };
    const { id } = await this.logged(actor, 'gold', t, params, reason, rid, async (_id, note) => {
      const mailId = await this.deps.store.sendSystemMail({
        toCharacterId: t.characterId,
        fromCharacterId: 'system',
        fromName: ADMIN_MAIL_FROM,
        text: reason,
        quantity: 0,
        gold: delta,
      });
      note.params = { ...params, mailIds: [mailId] };
      return { ok: true };
    });
    return ok(
      `#${id} ${t.name}${josa(t.name, '은')} 접속 중이 아니라 운영자 편지로 ${delta}G를 보냈어요.`,
      id,
    );
  }

  /** 접속 중인 사람을 위치로 옮김 (같은 맵이면 바로, 다른 맵이면 그 맵으로 옮겨 감) */
  private moveLive(live: LivePlayer, to: Location) {
    const sameRoom = live.mapId === to.map && (!isOwnedMap(to.map) || live.owner === to.owner);
    if (sameRoom) return live.apply({ kind: 'place', x: to.x, y: to.y });
    this.deps.hub.pendingMoves.set(live.accountId, { ...to, at: Date.now() });
    return live.apply({ kind: 'travel', map: to.map, owner: to.owner });
  }

  private async move(
    actor: Actor,
    kind: 'summon',
    name: string,
    to: Location,
    reason: string,
    rid: string,
  ) {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const live = this.deps.hub.get(t.accountId);
    if (!live)
      return fail(
        `${t.name}${josa(t.name, '이')} 접속 중이 아니에요. 갇혔으면 /구출 을 써 주세요.`,
      );
    const before = { map: live.mapId, ...live.position() };
    const r = this.moveLive(live, to);
    if (!r.ok) return fail(`${t.name}: ${r.reason}`);
    const id = await this.record(actor, kind, t, { to }, reason, rid, {
      ok: true,
      before,
      after: to,
    });
    return ok(
      `#${id} ${t.name}${josa(t.name, '을')} ${MAP_NAMES[to.map]}${josa(MAP_NAMES[to.map], '으로')} 데려왔어요.`,
      id,
    );
  }

  private async goto(actor: Actor, name: string, reason: string, rid: string) {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const target = this.deps.hub.get(t.accountId);
    const me = this.deps.hub.get(actor.accountId);
    if (!target) return fail(`${t.name}${josa(t.name, '이')} 접속 중이 아니에요.`);
    if (!me) return fail('게임에 접속해 있을 때만 쓸 수 있어요.');
    const to: Location = {
      map: target.mapId,
      ...(target.owner ? { owner: target.owner } : {}),
      ...target.position(),
    };
    const before = { map: me.mapId, ...me.position() };
    const r = this.moveLive(me, to);
    if (!r.ok) return fail(r.reason);
    const id = await this.record(actor, 'goto', t, { to }, reason, rid, {
      ok: true,
      before,
      after: to,
    });
    return ok(`#${id} ${t.name} 옆으로 가요.`, id);
  }

  private async unstuck(actor: Actor, name: string, reason: string, rid: string) {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const spawn = tileCenter(mapInfo('town').spawn);
    const to: Location = { map: 'town', ...spawn };
    const live = this.deps.hub.get(t.accountId);
    const before = live
      ? { map: live.mapId, ...live.position() }
      : { map: t.currentMap, x: t.x, y: t.y };
    if (live) {
      const r = this.moveLive(live, to);
      if (!r.ok) return fail(`${t.name}: ${r.reason}`);
    } else {
      await this.deps.store.setPosition(t.characterId, 'town', spawn.x, spawn.y);
    }
    const id = await this.record(actor, 'unstuck', t, { live: !!live }, reason, rid, {
      ok: true,
      before,
      after: to,
    });
    return ok(
      `#${id} ${t.name}${josa(t.name, '을')} 광장 처음 위치로 옮겼어요${live ? '' : ' (다음 접속 때)'}.`,
      id,
    );
  }

  private async kick(actor: Actor, name: string, reason: string, rid: string) {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const live = this.deps.hub.get(t.accountId);
    if (!live) return fail(`${t.name}${josa(t.name, '이')} 접속 중이 아니에요.`);
    live.apply({ kind: 'kick', code: CLOSE_CODE.kicked, text: reason });
    const id = await this.record(actor, 'kick', t, {}, reason, rid);
    return ok(`#${id} ${t.name}의 접속을 끊었어요.`, id);
  }

  private async mute(
    actor: Actor,
    name: string,
    durationMs: number,
    reason: string,
    rid: string,
    keepLonger = false,
  ) {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    if (t.role === 'gm' || t.role === 'gmplay')
      return fail('운영자는 채팅 금지할 수 없어요. 먼저 운영자 역할을 해제하세요.');
    if (!(durationMs > 0)) return fail('시간을 적어 주세요 (예: 30분, 2시간, 3일, 영구).');
    const until = Number.isFinite(durationMs) ? new Date(Date.now() + durationMs) : FOREVER;
    if (keepLonger && t.mutedUntil && t.mutedUntil > until)
      return fail(
        `${t.name}님은 이미 더 길게 채팅이 금지돼 있어요 (${fmtDate(t.mutedUntil)}까지).`,
      );
    await this.deps.store.setMute(t.accountId, until);
    this.deps.hub.get(t.accountId)?.apply({ kind: 'mute', until: until.getTime() });
    const id = await this.record(
      actor,
      'mute',
      t,
      { durationMs: Number.isFinite(durationMs) ? durationMs : 'forever' },
      reason,
      rid,
      {
        ok: true,
        before: { mutedUntil: t.mutedUntil },
        after: { mutedUntil: until },
      },
    );
    this.deps.social.notice(
      t.characterId,
      `운영자가 채팅을 ${formatDuration(durationMs)} 금지했어요. (${reason})`,
    );
    return ok(
      `#${id} ${t.name} 채팅 금지 ${formatDuration(durationMs)} (${fmtDate(until)}까지).`,
      id,
    );
  }

  private async unmute(actor: Actor, name: string, reason: string, rid: string) {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    await this.deps.store.setMute(t.accountId, null);
    this.deps.hub.get(t.accountId)?.apply({ kind: 'mute', until: null });
    const id = await this.record(actor, 'unmute', t, {}, reason, rid, {
      ok: true,
      before: { mutedUntil: t.mutedUntil },
      after: { mutedUntil: null },
    });
    this.deps.social.notice(t.characterId, '채팅 금지가 풀렸어요.');
    return ok(`#${id} ${t.name} 채팅 금지를 풀었어요.`, id);
  }

  private async ban(actor: Actor, name: string, durationMs: number, reason: string, rid: string) {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    if (t.accountId === actor.accountId) return fail('나 자신은 차단할 수 없어요.');
    if (t.role === 'gm') return fail('운영자는 차단할 수 없어요. 먼저 운영자 역할을 해제하세요.');
    if (!(durationMs > 0)) return fail('시간을 적어 주세요 (예: 30분, 2시간, 3일, 영구).');
    const until = Number.isFinite(durationMs) ? new Date(Date.now() + durationMs) : FOREVER;
    await this.deps.store.setBan(t.accountId, until, reason);
    // 이미 발급된 로그인 토큰도 모두 무효
    await this.deps.store.bumpTokenVersion(t.accountId);
    this.deps.hub.get(t.accountId)?.apply({ kind: 'kick', code: CLOSE_CODE.banned, text: reason });
    const id = await this.record(
      actor,
      'ban',
      t,
      { durationMs: Number.isFinite(durationMs) ? durationMs : 'forever' },
      reason,
      rid,
      {
        ok: true,
        before: { bannedUntil: t.bannedUntil, banReason: t.banReason },
        after: { bannedUntil: until, banReason: reason },
      },
    );
    return ok(`#${id} ${t.name} 차단 ${formatDuration(durationMs)} (${fmtDate(until)}까지).`, id);
  }

  private async unban(actor: Actor, name: string, reason: string, rid: string) {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    await this.deps.store.setBan(t.accountId, null, null);
    const id = await this.record(actor, 'unban', t, {}, reason, rid, {
      ok: true,
      before: { bannedUntil: t.bannedUntil, banReason: t.banReason },
      after: { bannedUntil: null, banReason: null },
    });
    return ok(`#${id} ${t.name} 차단을 풀었어요.`, id);
  }

  /** 기록 하나를 되돌림 */
  private async revert(
    actor: Actor,
    actionId: number,
    reason: string,
    rid: string,
  ): Promise<AdminResult> {
    const a = await this.deps.store.getAdminAction(actionId);
    if (!a) return fail(`#${actionId} 기록이 없어요.`);
    if (a.result !== 'ok')
      return fail(`#${actionId}${josa(actionId, '은')} 실패한 기록이라 되돌릴 게 없어요.`);
    if (a.revertedBy)
      return fail(`#${actionId}${josa(actionId, '은')} 이미 되돌렸어요 (#${a.revertedBy}).`);
    if (!REVERTIBLE.includes(a.action as AdminActionKind))
      return fail(
        `${ADMIN_ACTION_LABEL[a.action as AdminActionKind] ?? a.action} 기록은 되돌릴 수 없어요.`,
      );
    const t = a.targetName ? await this.target(a.targetName) : null;
    if (!t) return fail('대상 캐릭터가 없어요.');
    const p = a.params as {
      itemId?: string;
      quantity?: number;
      delta?: number;
      via?: string;
      mailIds?: number[];
    };
    const { store } = this.deps;
    const { id, r } = await this.logged(
      actor,
      'revert',
      t,
      { of: actionId },
      reason,
      rid,
      async (id) => {
        // 하기 전에 권리를 하나만 가짐 (두 번 되돌리지 않게). 됐는지 모르면 쥔 채로 두어 다시 못 하게
        if (!(await store.claimRevert(actionId, id)))
          return { ok: false as const, reason: `#${actionId} 이미 되돌렸거나 되돌리는 중이에요.` };
        const u = await this.undo(a, t, p, `#${actionId} 되돌리기 (${reason})`);
        if (!u.ok && !u.partial) await store.releaseRevert(actionId, id);
        return u;
      },
    );
    if (!r.ok) return fail(r.reason);
    return ok(`#${id} #${actionId} 되돌림: ${t.name} — ${r.done}.`, id);
  }

  private async undo(
    a: AdminActionEntry,
    t: CharacterSummary,
    p: { itemId?: string; quantity?: number; delta?: number; mailIds?: number[] },
    why: string,
  ): Promise<{ ok: true; done: string } | { ok: false; reason: string; partial?: boolean }> {
    const fail = (reason: string, partial = false) => ({ ok: false as const, reason, partial });
    const live = this.deps.hub.get(t.accountId);
    let done: string;

    if (a.action === 'give' || (a.action === 'gold' && (p.delta ?? 0) > 0)) {
      // 편지로 보냈고 아직 안 받았으면 편지를 지움, 아니면 가방·골드에서 빼기
      const mails = p.mailIds ?? [];
      const unclaimed = mails.length ? await this.deps.store.deleteUnclaimedMails(mails) : 0;
      if (mails.length && unclaimed === mails.length) done = '받지 않은 운영자 편지를 지웠어요';
      else if (mails.length && unclaimed > 0)
        return fail(
          '편지 일부를 이미 받아서, 받지 않은 편지만 지웠어요. 받은 것은 회수로 직접 빼 주세요.',
          true,
        );
      else {
        if (!live)
          return fail(
            `${t.name}${josa(t.name, '이')} 접속해 있을 때 되돌릴 수 있어요 (이미 가방에 들어감).`,
          );
        const r =
          a.action === 'give'
            ? this.applyTo(live, {
                kind: 'take',
                itemId: p.itemId!,
                quantity: p.quantity!,
                detail: why,
              })
            : this.applyTo(live, { kind: 'gold', delta: -p.delta!, detail: why });
        if (!r.ok) return fail(`${t.name}: ${r.reason}`);
        done = a.action === 'give' ? '가방에서 다시 뺐어요' : '골드를 다시 뺐어요';
      }
    } else if (a.action === 'take' || a.action === 'gold') {
      // 회수·골드 빼기 → 돌려줌
      if (live) {
        const r =
          a.action === 'take'
            ? live.apply({ kind: 'give', itemId: p.itemId!, quantity: p.quantity!, detail: why })
            : live.apply({ kind: 'gold', delta: -p.delta!, detail: why });
        if (!r.ok) return fail(`${t.name}: ${r.reason}`);
      } else {
        await this.deps.store.sendSystemMail({
          toCharacterId: t.characterId,
          fromCharacterId: 'system',
          fromName: ADMIN_MAIL_FROM,
          text: why,
          ...(a.action === 'take' ? { itemId: p.itemId, quantity: p.quantity! } : { quantity: 0 }),
          gold: a.action === 'gold' ? -p.delta! : 0,
        });
      }
      done = live ? '돌려줬어요' : '운영자 편지로 돌려줬어요';
    } else if (a.action === 'mute' || a.action === 'unmute') {
      const b = a.before as { mutedUntil?: string | Date | null } | undefined;
      const until = b?.mutedUntil ? new Date(b.mutedUntil) : null;
      await this.deps.store.setMute(t.accountId, until);
      live?.apply({ kind: 'mute', until: until?.getTime() ?? null });
      done = until ? `채팅 금지를 ${fmtDate(until)}까지로 되돌렸어요` : '채팅 금지를 풀었어요';
    } else {
      const b = a.before as
        { bannedUntil?: string | Date | null; banReason?: string | null } | undefined;
      const until = b?.bannedUntil ? new Date(b.bannedUntil) : null;
      await this.deps.store.setBan(t.accountId, until, b?.banReason ?? null);
      if (until && until.getTime() > Date.now())
        live?.apply({ kind: 'kick', code: CLOSE_CODE.banned, text: why });
      done = until ? `차단을 ${fmtDate(until)}까지로 되돌렸어요` : '차단을 풀었어요';
    }
    return { ok: true, done };
  }

  private async world(
    actor: Actor,
    req: Extract<AdminRequest, { action: 'time' | 'day' | 'season' | 'weather' }>,
    reason: string,
    rid: string,
  ) {
    const { clock } = this.deps;
    const before = clockText(clock);
    switch (req.action) {
      case 'time':
        if (!(req.hour >= 0 && req.hour <= 23 && req.minute >= 0 && req.minute <= 59))
          return fail('사용법: /시간 18:00');
        clock.setTime(req.hour, req.minute);
        break;
      case 'day':
        if (!Number.isInteger(req.days) || req.days < 1 || req.days > 365)
          return fail('사용법: /날짜 [1~365]');
        clock.addDays(req.days);
        break;
      case 'season':
        clock.nextSeason();
        break;
      case 'weather':
        clock.setWeather(req.weather);
        break;
    }
    await this.saveClock();
    const after = clockText(clock);
    const id = await this.record(actor, req.action, null, req, reason, rid, {
      ok: true,
      before,
      after,
    });
    return ok(`#${id} 시계 변경 → ${after}`, id);
  }

  /** 운영자가 바꾼 시계를 저장 (서버를 다시 켜도 그대로) */
  async saveClock() {
    await this.deps.store.setServerState(CLOCK_STATE_KEY, this.deps.clock.snapshot());
  }

  private async announce(actor: Actor, text: string, reason: string, rid: string) {
    const body = text.trim().slice(0, 200);
    if (!body) return fail('사용법: /공지 내용');
    const notice: NoticeMessage = { text: `[운영자] ${body}`, kind: 'town' };
    this.deps.social.broadcast(MESSAGE.notice, notice);
    const id = await this.record(actor, 'announce', null, { text: body }, reason, rid);
    return ok(`#${id} 공지를 보냈어요.`, id);
  }

  private async project(actor: Actor, index: number | undefined, reason: string, rid: string) {
    const { board } = this.deps;
    await board.ready;
    const def = index === undefined ? board.active() : board.defs[index - 1];
    if (!def)
      return fail(
        index === undefined
          ? '남은 마을 의뢰가 없어요.'
          : `의뢰 번호는 1~${board.defs.length}이에요.`,
      );
    const r = await board.forceComplete(def.id);
    if (!r.ok) return fail(r.reason);
    const id = await this.record(actor, 'project', null, { projectId: def.id }, reason, rid);
    return ok(
      `#${id} 마을 의뢰 "${def.name}"${josa(def.name, '을')} 달성 처리했어요. ${def.unlockText}`,
      id,
    );
  }

  // ── 이벤트 (events.ts) ─────────────────────────────

  private async eventStart(
    actor: Actor,
    req: Extract<AdminRequest, { action: 'eventStart' }>,
    reason: string,
    rid: string,
  ) {
    const { events } = this.deps;
    await events.ready;
    const e = {
      name: req.name.trim(),
      luck: req.luck,
      xp: req.xp,
      startsAt: req.startsAt,
      endsAt: req.endsAt,
    };
    const problem = eventProblem(e, Date.now());
    if (problem) return fail(problem);
    const ev = await events.create(e);
    const id = await this.record(actor, 'eventStart', null, ev, reason, rid, {
      ok: true,
      after: ev,
    });
    const when = ev.startsAt <= Date.now() ? '지금 시작했어요' : '예약했어요';
    return ok(`#${id} 이벤트 "${ev.name}" (${eventEffectText(ev)})를 ${when}.`, id);
  }

  private async eventEnd(actor: Actor, eventId: string, reason: string, rid: string) {
    const { events } = this.deps;
    await events.ready;
    const ev = await events.end(eventId);
    if (!ev) return fail('없거나 이미 끝난 이벤트예요.');
    const id = await this.record(actor, 'eventEnd', null, { id: eventId }, reason, rid, {
      ok: true,
      after: ev,
    });
    return ok(`#${id} 이벤트 "${ev.name}"${josa(ev.name, '을')} 끝냈어요.`, id);
  }

  /** 예정한 이벤트를 다른 날로 (운영자 달력) */
  private async eventMove(
    actor: Actor,
    req: Extract<AdminRequest, { action: 'eventMove' }>,
    reason: string,
    rid: string,
  ) {
    const { events } = this.deps;
    await events.ready;
    const ev = events.list().find((e) => e.id === req.id);
    if (!ev) return fail('없는 이벤트예요.');
    const problem = eventProblem({ ...ev, startsAt: req.startsAt, endsAt: req.endsAt }, Date.now());
    if (problem) return fail(problem);
    const moved = await events.move(req.id, req.startsAt, req.endsAt);
    if (!moved) return fail('이미 시작했거나 끝난 이벤트는 옮길 수 없어요.');
    const text = `이벤트 "${ev.name}": ${periodText(moved.after)}로 옮겼어요.`;
    return this.moved(actor, req, moved, reason, rid, text);
  }

  // ── 마을 축제 (festival.ts) ────────────────────────

  /** 예정한 축제를 다른 날로 (운영자 달력) */
  private async festivalMove(
    actor: Actor,
    req: Extract<AdminRequest, { action: 'festivalMove' }>,
    reason: string,
    rid: string,
  ) {
    const { festival } = this.deps;
    await festival.ready;
    const f = festival.current();
    if (!f || f.id !== req.id) return fail('없는 축제예요.');
    const problem = festivalProblem(
      { ...f, startsAt: req.startsAt, endsAt: req.endsAt },
      Date.now(),
    );
    if (problem) return fail(problem);
    const moved = await festival.move(req.id, req.startsAt, req.endsAt);
    if (!moved) return fail('이미 시작했거나 끝난 축제는 옮길 수 없어요.');
    const text = `마을 축제 "${f.name}": ${periodText(moved.after)}로 옮겼어요.`;
    return this.moved(actor, req, moved, reason, rid, text);
  }

  /** 달력에서 옮긴 뒤: 기록하고 답함. 이미 옮겨졌으므로 기록만 실패하면 실패라고 하지 않고 그대로 알림 */
  private async moved(
    actor: Actor,
    req: AdminRequest,
    change: { before: unknown; after: unknown },
    reason: string,
    rid: string,
    text: string,
  ) {
    try {
      const id = await this.record(actor, req.action, null, req, reason, rid, {
        ok: true,
        ...change,
      });
      return ok(`#${id} ${text}`, id);
    } catch (err) {
      console.error(`[admin] ${req.action} 기록 실패`, err);
      return ok([text, '옮기기는 됐지만 운영 기록에는 남기지 못했어요.']);
    }
  }

  private async festivalStart(
    actor: Actor,
    req: Extract<AdminRequest, { action: 'festivalStart' }>,
    reason: string,
    rid: string,
  ) {
    const { festival } = this.deps;
    await festival.ready;
    const f = {
      name: req.name.trim(),
      theme: req.theme,
      startsAt: req.startsAt,
      endsAt: req.endsAt,
    };
    const problem = festivalProblem(f, Date.now());
    if (problem) return fail(problem);
    let made;
    try {
      made = await festival.create(f);
    } catch (err) {
      if (err instanceof FestivalError) return fail(err.message);
      throw err;
    }
    const id = await this.record(actor, 'festivalStart', null, made, reason, rid, {
      ok: true,
      after: made,
    });
    const when = made.startsAt <= Date.now() ? '열었어요' : '예약했어요';
    return ok(
      `#${id} 마을 축제 "${made.name}" (주제: ${FESTIVAL_THEMES[made.theme]})를 ${when}.`,
      id,
    );
  }

  private async festivalEnd(
    actor: Actor,
    festivalId: string | undefined,
    reason: string,
    rid: string,
  ) {
    const { festival } = this.deps;
    await festival.ready;
    const ended = await festival.end(festivalId);
    if (!ended)
      return fail(
        festivalId
          ? '그 축제는 이미 끝났거나 바뀌었어요. 새로 보고 다시 해 주세요.'
          : '진행 중이거나 예정된 축제가 없어요.',
      );
    const id = await this.record(actor, 'festivalEnd', null, { id: ended.id }, reason, rid, {
      ok: true,
      after: ended,
    });
    return ok(
      `#${id} 마을 축제 "${ended.name}"${josa(ended.name, '을')} 끝내고 상을 보냈어요.`,
      id,
    );
  }

  /** 신고 처리·무시·다시 열기 (기록에 남음, 되돌리기 대신 다시 열기) */
  private async scheduleAction(
    actor: Actor,
    req: Extract<
      AdminRequest,
      {
        action:
          | 'scheduleNotice'
          | 'cancelNotice'
          | 'noticeMove'
          | 'maintenance'
          | 'maintenanceMove'
          | 'maintenanceCancel';
      }
    >,
    reason: string,
    rid: string,
  ): Promise<AdminResult> {
    const { schedule } = this.deps;
    await schedule.ready;
    switch (req.action) {
      case 'scheduleNotice': {
        const r = await schedule.addNotice(req.at, req.text, actor.name);
        if (!r.ok) return fail(r.error);
        const id = await this.record(actor, req.action, null, req, reason, rid, {
          ok: true,
          after: r.value,
        });
        return ok(`#${id} 예약 공지 #${r.value.id}: ${formatKst(r.value.at)}에 보내요.`, id);
      }
      case 'cancelNotice': {
        const r = await schedule.cancelNotice(req.id);
        if (!r.ok) return fail(r.error);
        const id = await this.record(actor, req.action, null, req, reason, rid, {
          ok: true,
          before: r.value,
        });
        return ok(`#${id} 예약 공지 #${req.id}${josa(req.id, '을')} 취소했어요.`, id);
      }
      case 'noticeMove': {
        const r = await schedule.moveNotice(req.id, req.at);
        if (!r.ok) return fail(r.error);
        return this.moved(
          actor,
          req,
          r.value,
          reason,
          rid,
          `예약 공지 #${req.id}: ${formatKst(req.at)}로 옮겼어요.`,
        );
      }
      case 'maintenanceMove': {
        const r = await schedule.moveMaintenance(req.from, req.at, actor.name);
        if (!r.ok) return fail(r.error);
        return this.moved(
          actor,
          req,
          r.value,
          reason,
          rid,
          `점검을 ${formatKst(req.at)}로 옮겼어요. 모두에게 새 시각을 알렸어요.`,
        );
      }
      case 'maintenance': {
        const r = await schedule.setMaintenance(req.at, req.text, actor.name);
        if (!r.ok) return fail(r.error);
        const id = await this.record(actor, req.action, null, req, reason, rid, {
          ok: true,
          after: r.value,
        });
        return ok(
          [
            `#${id} 점검을 ${formatKst(req.at)}로 정했어요. 모두에게 카운트다운이 보여요.`,
            '10·5·1분 전에 알리고, 시각이 되면 모두 저장하고 내보내요 (운영자만 다시 들어올 수 있음).',
          ],
          id,
        );
      }
      case 'maintenanceCancel': {
        const r = await schedule.cancelMaintenance(req.seen);
        if (!r.ok) return fail(r.error);
        const id = await this.record(actor, req.action, null, req, reason, rid, { ok: true });
        return ok(
          r.value === 'reopened'
            ? `#${id} 점검을 끝냈어요. 이제 모두 들어올 수 있어요.`
            : `#${id} 예정했던 점검을 취소했어요.`,
          id,
        );
      }
    }
  }

  private async residentPoints(
    actor: Actor,
    name: string,
    residentId: string,
    delta: number,
    reason: string,
    rid: string,
  ) {
    const def = residentById(residentId);
    if (!def) return fail('그런 주민이 없어요.');
    if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > RESIDENT_MAX_POINTS)
      return fail(`점수는 +1 ~ +${RESIDENT_MAX_POINTS} 또는 -로 적어 주세요.`);
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const live = this.deps.hub.get(t.accountId);
    const params = { residentId: def.id, delta, via: live ? 'live' : 'db' };
    const { id, r } = await this.logged(
      actor,
      'residentPoints',
      t,
      params,
      reason,
      rid,
      async () => {
        if (live) return this.applyTo(live, { kind: 'residentPoints', residentId: def.id, delta });
        const done = await this.offline(t, async () => {
          const eco = await this.deps.store.loadEconomy(t.characterId);
          const bond = eco.residents?.[def.id] ?? emptyBond();
          const points = Math.max(0, Math.min(RESIDENT_MAX_POINTS, bond.points + delta));
          eco.residents = { ...(eco.residents ?? {}), [def.id]: { ...bond, points } };
          await this.deps.store.saveEconomy(t.characterId, eco, []);
          return { ok: true as const, before: { points: bond.points }, after: { points } };
        });
        return done ?? { ok: false as const, reason: UNSETTLED };
      },
    );
    if (!r.ok) return r.reason === UNSETTLED ? this.unsettled(t) : fail(`${t.name}: ${r.reason}`);
    const after = (r.after as { points: number }).points;
    return ok(
      `#${id} ${t.name}의 ${def.name} 친밀도 ${(r.before as { points: number }).points} → ${after}점 (하트 ${residentHearts(after)}).`,
      id,
    );
  }

  /** 황금 워프를 바로 엶 (메모리, 1시간). 내 섬 룸이 1초 안에 자리를 정해 보여 줌 */
  private async goldenWarp(actor: Actor, name: string, reason: string, rid: string) {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    this.deps.golden.force(t.accountId, Date.now());
    this.deps.social.notice(
      t.characterId,
      '✦ 내 섬에 반짝이는 황금 워프가 열렸어요! 1시간 동안 열려 있어요.',
    );
    const id = await this.record(actor, 'golden', t, {}, reason, rid, { ok: true });
    return ok(`#${id} ${t.name}의 섬에 황금 워프를 열었어요 (1시간, 내 섬에 들어가면 보임).`, id);
  }

  private async smeltFinish(actor: Actor, name: string, reason: string, rid: string) {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const live = this.deps.hub.get(t.accountId);
    const params = { via: live ? 'live' : 'db' };
    const { id, r } = await this.logged(actor, 'smeltFinish', t, params, reason, rid, async () => {
      if (live) return this.applyTo(live, { kind: 'smeltFinish' });
      const done = await this.offline(t, async () => {
        const eco = await this.deps.store.loadEconomy(t.characterId);
        const jobs = eco.smelting ?? [];
        if (!jobs.length) return { ok: false as const, reason: '화로·항아리가 비어 있어요.' };
        const today = this.deps.clock.today();
        eco.smelting = jobs.map((j) => ({ ...j, readyDay: Math.min(j.readyDay, today) }));
        await this.deps.store.saveEconomy(t.characterId, eco, []);
        return { ok: true as const, before: jobs, after: eco.smelting };
      });
      return done ?? { ok: false as const, reason: UNSETTLED };
    });
    if (!r.ok) return r.reason === UNSETTLED ? this.unsettled(t) : fail(`${t.name}: ${r.reason}`);
    return ok(
      live
        ? `#${id} ${t.name}의 화로·항아리를 다 된 것으로 했어요 (가방에 자리가 있으면 바로 들어감).`
        : `#${id} ${t.name}의 화로·항아리를 다 된 것으로 했어요 (다음 접속 때 가방으로).`,
      id,
    );
  }

  /**
   * 접속하지 않은 사람의 DB를 읽고 고침: 떠날 때 저장하지 못해 맡아 둔 것부터 저장하고, 고치는 동안 접속은 기다리게.
   * 지금 접속하거나 나가는 중이거나 저장이 밀려 있으면 null (늦은 저장이 고친 것을 덮음)
   */
  private offline<T>(t: CharacterSummary, fn: () => Promise<T>): Promise<T | null> {
    return this.deps.sessions.edit(t.accountId, async () =>
      (await this.deps.leftovers.flush(t.accountId)) ? fn() : null,
    );
  }

  private unsettled(t: CharacterSummary) {
    return fail(
      `${t.name}님이 막 접속하거나 나가는 중이거나 저장이 밀려 있어요. 잠시 뒤에 다시 해 주세요.`,
    );
  }

  /** 지금 경제 (접속 중이면 서버 메모리, 아니면 DB) */
  private async economyNow(t: CharacterSummary): Promise<Economy | null> {
    const live = this.deps.hub.get(t.accountId);
    if (!live) return this.offline(t, () => this.deps.store.loadEconomy(t.characterId));
    const r = live.apply({ kind: 'economy' });
    return r.ok ? (r.after as Economy) : null;
  }

  private async snapshot(actor: Actor, name: string, note: string, reason: string, rid: string) {
    const t = await this.target(name);
    if (!t) return this.notFound(name);
    const economy = await this.economyNow(t);
    if (!economy) return fail(`${t.name}: 방금 나갔거나 저장이 밀려 있어요. 다시 해 주세요.`);
    const memo = note.trim().slice(0, 100);
    const snapId = await this.deps.store.addSnapshot({
      characterId: t.characterId,
      characterName: t.name,
      kind: 'manual',
      takenBy: actor.name,
      note: memo || reason.slice(0, 100),
      economy,
    });
    const id = await this.record(actor, 'snapshot', t, { snapshotId: snapId }, reason, rid, {
      ok: true,
      after: { snapshotId: snapId, gold: economy.gold, items: itemCount(economy) },
    });
    return ok(
      `#${id} ${t.name}의 스냅샷 #${snapId}${josa(snapId, '을')} 저장했어요 (골드 ${economy.gold.toLocaleString()}G · 아이템 ${itemCount(economy)}개).`,
      id,
    );
  }

  /** 스냅샷 때로 되돌림: 접속 중이 아닐 때만. 되돌리기 전 상태를 먼저 스냅샷으로 남김 */
  private async restore(actor: Actor, snapId: number, reason: string, rid: string) {
    const snap = await this.deps.store.getSnapshot(snapId);
    if (!snap) return fail(`스냅샷 #${snapId}${josa(snapId, '이')} 없어요.`);
    const t = await this.target(snap.characterName);
    if (!t || t.characterId !== snap.characterId) return fail('스냅샷의 캐릭터가 없어요.');
    if (this.deps.hub.get(t.accountId))
      return fail(
        `${t.name}${josa(t.name, '이')} 접속 중이에요. /추방 으로 내보낸 뒤 되돌려 주세요.`,
      );
    const run = () => this.restoreOffline(actor, t, snap, reason, rid);
    return (await this.offline(t, run)) ?? this.unsettled(t);
  }

  /** 되돌리기 본일 (offline 안에서만: 룸에 알리기까지 끝난 뒤에 접속이 이어짐) */
  private async restoreOffline(
    actor: Actor,
    t: CharacterSummary,
    snap: NonNullable<Awaited<ReturnType<Store['getSnapshot']>>>,
    reason: string,
    rid: string,
  ) {
    const snapId = snap.id;
    const target = economyFromJson(snap.data);
    if (!target) return fail(`스냅샷 #${snapId}${josa(snapId, '이')} 깨져 있어 되돌릴 수 없어요.`);
    const now = await this.deps.store.loadEconomy(t.characterId);
    // 지금 닭장·온실·외양간을 읽을 수 없으면 (새 버전이 적은 모양) 골드만 되돌고 그것은 남게 되므로 아예 하지 않음
    const unreadable = (e: Economy) =>
      e.coop === undefined
        ? '닭장'
        : e.greenhouse === undefined
          ? '온실'
          : e.barn === undefined
            ? '외양간'
            : null;
    const nowOdd = unreadable(now);
    if (nowOdd)
      return fail(
        `${t.name}의 ${nowOdd}을 이 서버 버전이 읽을 수 없어 되돌리지 않았어요. 서버를 새 버전으로 올린 뒤 다시 해 주세요.`,
      );
    // 스냅샷의 것을 못 읽어도 마찬가지 (넓힌 값만 돌아오고 넓은 닭장은 남게 됨)
    const oldOdd = unreadable(target);
    if (oldOdd)
      return fail(
        `스냅샷 #${snapId}에 적힌 ${oldOdd}을 읽을 수 없어 되돌리지 않았어요. 다른 때의 스냅샷으로 해 주세요.`,
      );
    // 반려동물이 적히기 전 스냅샷이면 지금 아이를 그대로 두되, 옷값은 골드로 돌아오므로 산 옷은 뺌
    if (target.pet === undefined && now.pet) target.pet = undressPet(now.pet);
    const backup = await this.deps.store.addSnapshot({
      characterId: t.characterId,
      characterName: t.name,
      kind: 'before-restore',
      takenBy: actor.name,
      note: `#${snapId} 복원 전`,
      economy: now,
    });
    // 골드 기록 합계 = 골드가 되도록 차이를 한 줄로
    const delta = target.gold - now.gold;
    await this.deps.store.saveEconomy(
      t.characterId,
      target,
      delta
        ? [{ reason: 'admin', delta, balance: target.gold, detail: `스냅샷 #${snapId} 복원` }]
        : [],
      true,
    );
    // 되돌리기 전에 정산된 출하는 없던 일
    forgetShipReport(t.characterId);
    // 열려 있는 섬·집 룸(손님만 남은)도 되돌린 집 단계·벽지로
    this.deps.farms?.setStyle(t.accountId, target.house ?? emptyHouseStyle());
    // 꾸미기·상자·섬 넓이·반려동물도 (돌아온 주인이 룸의 옛 꾸미기를 이어받아 물건이 둘이 되지 않게)
    this.deps.farms?.setRestored(t.accountId, target);
    const id = await this.record(
      actor,
      'restore',
      t,
      { snapshotId: snapId, backupId: backup },
      reason,
      rid,
      {
        ok: true,
        before: { gold: now.gold, items: itemCount(now), snapshotId: backup },
        after: { gold: target.gold, items: itemCount(target), snapshotId: snapId },
      },
    );
    return ok(
      [
        `#${id} ${t.name}${josa(t.name, '을')} 스냅샷 #${snapId} (${fmtDate(snap.createdAt)})로 되돌렸어요.`,
        `골드 ${now.gold.toLocaleString()} → ${target.gold.toLocaleString()}G · 아이템 ${itemCount(now)} → ${itemCount(target)}개`,
        `되돌리기 전 상태는 스냅샷 #${backup}에 남겼어요.`,
      ],
      id,
    );
  }

  private async reportResolve(
    actor: Actor,
    req: { id: number; status: ReportStatus; note?: string },
    reason: string,
    rid: string,
  ) {
    const before = await this.deps.store.getReport(req.id);
    if (!before) return fail(`#${req.id} 신고가 없어요.`);
    const note = (req.note ?? '').trim().slice(0, 200);
    await this.deps.store.setReportStatus(req.id, req.status, actor.name, note);
    const target = await this.target(before.targetName);
    const id = await this.record(
      actor,
      'reportResolve',
      target,
      { report: req.id, status: req.status },
      reason,
      rid,
      {
        ok: true,
        before: { status: before.status },
        after: { status: req.status, note },
      },
    );
    return ok(
      `#${id} 신고 #${req.id}${josa(req.id, '을')} "${REPORT_STATUS_LABEL[req.status]}"${josa(REPORT_STATUS_LABEL[req.status], '으로')} 바꿨어요.`,
      id,
    );
  }

  // ── 기록 ────────────────────────────────────────────

  /** 기록을 먼저 적는 사이 나갔거나 다른 맵으로 옮겼으면 하지 않음 (이미 저장이 끝난 옛 접속에 주지 않게) */
  private applyTo(live: LivePlayer, op: LiveOp): LiveResult {
    return this.deps.hub.get(live.accountId) === live
      ? live.apply(op)
      : { ok: false, reason: '방금 맵을 옮기거나 나갔어요. 다시 해 주세요.' };
  }

  /**
   * 먼저 적고 → 하고 → 결과를 적음. 주는 일은 이것으로 (주고 나서 기록에 실패해 흔적이 없어지지 않게).
   * 요청 번호가 겹치면 적을 때 거절되므로, 같은 요청이 동시에 두 번 와도 한 번만 함
   */
  private async logged<R extends { ok: true } | { ok: false; reason: string }>(
    actor: Actor,
    action: string,
    target: CharacterSummary,
    params: object,
    reason: string,
    rid: string,
    work: (id: number, note: { params: object }) => Promise<R>,
  ): Promise<{ id: number; r: R }> {
    const id = await this.record(actor, action, target, params, reason, rid, { error: UNFINISHED });
    const note = { params };
    const finish = (o: AdminActionOutcome) =>
      this.deps.store
        .finishAdminAction(id, { ...o, params: note.params as Record<string, unknown> })
        // 이미 한 일이라 실패로 답하지 않음 (다시 눌러 두 번 주지 않게). 기록에는 UNFINISHED로 남아 있음
        .catch((err: unknown) => console.error(`[admin] #${id} 결과를 적지 못함`, err));
    let r: R;
    try {
      r = await work(id, note);
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      await finish({ result: 'failed', error: `${UNFINISHED}: ${why}` });
      throw new UnfinishedError(id, err);
    }
    if (r.ok) {
      const { before, after } = r as { before?: unknown; after?: unknown };
      await finish({ result: 'ok', error: null, before, after });
    } else await finish({ result: 'failed', error: r.reason });
    return { id, r };
  }

  private async record(
    actor: Actor,
    action: string,
    target: CharacterSummary | null,
    params: object,
    reason: string,
    requestId: string,
    r?: { ok: true; before?: unknown; after?: unknown } | { error: string },
  ): Promise<number> {
    return this.deps.store.addAdminAction({
      actorAccountId: actor.accountId,
      actorName: actor.name,
      source: actor.source,
      action,
      targetAccountId: target?.accountId ?? null,
      targetName: target?.name ?? null,
      params: params as Record<string, unknown>,
      before: r && 'before' in r ? r.before : undefined,
      after: r && 'after' in r ? r.after : undefined,
      reason,
      requestId,
      result: r && 'error' in r ? 'failed' : 'ok',
      error: r && 'error' in r ? r.error : null,
    });
  }

  private liveInfo(live: LivePlayer): LiveInfo | null {
    const r = live.apply({ kind: 'info' });
    return r.ok && r.info ? r.info : null;
  }
}

/** 아이템별 합계 */
export function summarize(slots: { itemId: string; quantity: number }[]) {
  const m = new Map<string, number>();
  for (const s of slots) m.set(s.itemId, (m.get(s.itemId) ?? 0) + s.quantity);
  return [...m].map(([itemId, quantity]) => ({ itemId, quantity }));
}

const periodText = (e: { startsAt: number; endsAt: number }) =>
  `${formatKst(e.startsAt)} ~ ${formatKst(e.endsAt)}`;

function clockText(clock: WorldClock) {
  const t = clock.time();
  return `${formatGameTime(t)} · ${WEATHER_LABEL[clock.weather(t.absoluteDay)]}`;
}

/** 기록 한 줄 (채팅·명령줄) */
export function describeAction(a: AdminActionEntry): string {
  const when = a.createdAt.toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const label = ADMIN_ACTION_LABEL[a.action as AdminActionKind] ?? a.action;
  const p = a.params as {
    itemId?: string;
    quantity?: number;
    delta?: number;
    of?: number;
    text?: string;
  };
  const what = p.itemId
    ? ` ${itemById(p.itemId)?.name ?? p.itemId}×${p.quantity}`
    : p.delta
      ? ` ${p.delta > 0 ? '+' : ''}${p.delta}G`
      : p.of
        ? ` #${p.of}`
        : '';
  const tail = [
    a.result === 'failed' ? `실패${a.error ? `: ${a.error}` : ''}` : '',
    a.revertedBy ? `되돌림 #${a.revertedBy}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  return `#${a.id} ${when} ${a.actorName}${a.targetName ? ` → ${a.targetName}` : ''} ${label}${what} (${a.reason})${tail ? ` [${tail}]` : ''}`;
}

/** 섬의 열매나무: 자리·다 자랐는지·남은 날·오늘 흔들었는지 (운영자 웹 "섬") */
export function islandTrees(eco: Economy | null, today: number) {
  return (eco?.decor ?? [])
    .filter((d) => isFruitTree(d.kind) && d.map !== 'house')
    .map((d) => ({
      kind: d.kind,
      name: itemById(d.kind)?.name ?? d.kind,
      x: d.x,
      y: d.y,
      grown: treeGrown(d, today),
      daysLeft: treeDaysLeft(d, today),
      shaken: (eco?.gathered[`tree:${d.x},${d.y}`] ?? -1) >= today,
    }));
}

/** 캐릭터 상세의 나머지 (운영자 웹): 화로·주민·출하함·꾸미기·오늘 부탁·도감·마을 의뢰 기여·숙련도 */
/** 계절 축제 기여 (의뢰 id `<축제>-<해>`)는 "가을 수확제 N년"처럼 */
function harvestName(id: string) {
  for (const f of [HARVEST_FEST, STARLIGHT_FEST, BLOSSOM_FEST, SEASIDE_FEST]) {
    const y = festProjectYear(f, id);
    if (y !== null) return `${f.name} ${y + 1}년`;
  }
  return id;
}

export function characterMore(
  eco: Economy,
  characterId: string,
  contributions: { projectId: string; characterId: string; goalIndex: number; amount: number }[],
) {
  const decorKinds = new Map<string, number>();
  let chestItems = 0;
  for (const d of eco.decor) {
    decorKinds.set(d.kind, (decorKinds.get(d.kind) ?? 0) + 1);
    for (const s of d.items ?? []) if (s) chestItems += s.quantity;
  }
  const mine = new Map<string, number>();
  for (const c of contributions)
    if (c.characterId === characterId)
      mine.set(c.projectId, (mine.get(c.projectId) ?? 0) + c.amount);
  return {
    skills: eco.skills,
    smelting: eco.smelting ?? [],
    residents: Object.entries(eco.residents ?? {}).map(([id, b]) => ({
      id,
      name: residentById(id)?.name ?? id,
      points: b.points,
      hearts: residentHearts(b.points),
      gifted: b.gifted,
      talkDay: b.talkDay,
      chats: b.chats ?? [],
    })),
    /** 친밀도 고치기 목록 (웹) */
    allResidents: RESIDENTS.map((r) => ({ id: r.id, name: r.name })),
    shipping: eco.shipping.map((s) => ({ ...s, name: itemById(s.itemId)?.name ?? s.itemId })),
    decor: [...decorKinds].map(([kind, count]) => ({
      kind,
      name: itemById(kind)?.name ?? kind,
      count,
    })),
    chestItems,
    requests: eco.requests
      ? { day: eco.requests.day, total: eco.requests.list.length, done: eco.requests.done.length }
      : null,
    collection: Object.keys(eco.collection?.found ?? {}).length,
    wardrobe: eco.wardrobe?.length ?? 0,
    farmLevel: eco.farmLevel,
    house: (() => {
      const h = eco.house ?? emptyHouseStyle();
      const name = (id: string) => houseStyleById(id)?.name ?? id;
      return { wall: name(h.wall), floor: name(h.floor), owned: h.owned.length };
    })(),
    contributions: [...mine].map(([projectId, amount]) => ({ projectId, amount })),
  };
}
