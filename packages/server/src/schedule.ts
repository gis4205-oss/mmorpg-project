// 예약 공지·점검 카운트다운 (shared/src/schedule.ts). 서버 상태 'schedule'에 저장해서 다시 켜도 남음.
// 1초마다 확인: 때가 된 공지를 모두에게 보내고, 점검 10·5·1분 전 알림, 점검 시각이 되면 모두 내보냄
import {
  CLOSE_CODE,
  MAINTENANCE_WARN_MIN,
  MESSAGE,
  NOTICE_MAX_MS,
  SCHEDULE_MAX_MS,
  SCHEDULE_TEXT_MAX,
  formatKst,
  type MaintenanceMessage,
  type NoticeMessage,
  josa,
} from '@mmo/shared';
import type { AdminHub } from './admin/hub.ts';
import type { SocialHub } from './social.ts';
import type { Store } from './store.ts';

export const SCHEDULE_STATE_KEY = 'schedule';
/** 예약 공지 최대 개수 */
const MAX_NOTICES = 50;
const CHANGED = '그 사이 점검이 시작했거나 바뀌었어요. 새로 보고 다시 해 주세요.';

export interface ScheduledNotice {
  id: number;
  at: number;
  text: string;
  /** 예약한 운영자 이름 */
  by: string;
}

export interface Maintenance {
  at: number;
  text: string;
  by: string;
}

interface Saved {
  nextId: number;
  notices: ScheduledNotice[];
  maintenance: Maintenance | null;
}

function cleanSaved(raw: unknown, now: number): Saved {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Saved>;
  const notices = (Array.isArray(r.notices) ? r.notices : []).filter(
    (n): n is ScheduledNotice =>
      !!n &&
      Number.isInteger(n.id) &&
      typeof n.at === 'number' &&
      typeof n.text === 'string' &&
      typeof n.by === 'string',
  );
  const m = r.maintenance;
  // 꺼져 있는 동안 지난 점검은 버림 (다시 켠 것 = 점검 끝)
  const maintenance =
    m && typeof m.at === 'number' && m.at > now && typeof m.text === 'string'
      ? { at: m.at, text: m.text, by: typeof m.by === 'string' ? m.by : '' }
      : null;
  const nextId = Math.max(
    Number.isInteger(r.nextId) ? (r.nextId as number) : 1,
    ...notices.map((n) => n.id + 1),
  );
  return { nextId, notices, maintenance };
}

export type ScheduleResult<T> = { ok: true; value: T } | { ok: false; error: string };

export type MaintenanceState =
  (Maintenance & { closed: false }) | { closed: true; since: number } | null;

export class ScheduleBoard {
  readonly ready: Promise<void>;
  private saved: Saved = { nextId: 1, notices: [], maintenance: null };
  private loaded = false;
  /** 점검 중: 운영자 말고는 들어올 수 없음 (메모리만, 서버를 다시 켜면 풀림) */
  private closedSince: number | null = null;
  /** 이번 점검에서 이미 보낸 미리 알림 (분) */
  private warned = new Set<number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private ticking = false;

  constructor(
    private store: Store,
    private social: SocialHub,
    private hub: AdminHub,
    private now: () => number = Date.now,
  ) {
    this.ready = store
      .getServerState(SCHEDULE_STATE_KEY)
      .then((raw) => {
        this.saved = cleanSaved(raw, this.now());
        this.markPassedWarnings();
        this.loaded = true;
      })
      .catch((err: unknown) => console.error('[schedule] 불러오기 실패', err));
  }

  /**
   * 공지·점검 바꾸기와 1초마다 하는 확인은 한 줄로: 저장하는 사이 다른 쪽이 옛 목록으로 덮어써
   * 이미 보낸 공지가 되살아나거나 옮긴 것이 사라지지 않게
   */
  private queue: Promise<void> = Promise.resolve();
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn);
    this.queue = run.then(
      () => {},
      () => {},
    );
    return run;
  }

  start() {
    this.timer ??= setInterval(() => {
      // 저장이 느려도 겹쳐 돌지 않게
      if (this.ticking) return;
      this.ticking = true;
      this.tick()
        .catch((err: unknown) => console.error('[schedule] 확인 실패', err))
        .finally(() => (this.ticking = false));
    }, 1000);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** 점검 중이라 운영자만 들어올 수 있는지 */
  get closed(): boolean {
    return this.closedSince !== null;
  }

  notices(): ScheduledNotice[] {
    return [...this.saved.notices].sort((a, b) => a.at - b.at);
  }

  maintenance(): MaintenanceState {
    if (this.closedSince !== null) return { closed: true, since: this.closedSince };
    return this.saved.maintenance ? { ...this.saved.maintenance, closed: false } : null;
  }

  /** 접속한 사람에게 보낼 점검 예정 */
  message(): MaintenanceMessage {
    const m = this.saved.maintenance;
    return m ? { at: m.at, text: m.text } : { at: null, text: '' };
  }

  private check(at: number, text: string, maxMs: number): string | null {
    if (!this.loaded) return '예약 목록을 아직 불러오지 못했어요. 잠시 뒤에 다시 해 주세요.';
    const now = this.now();
    if (!Number.isFinite(at) || at <= now) return '이미 지난 시각이에요.';
    if (at - now > maxMs) return `${maxMs / 86_400_000}일 안으로만 예약할 수 있어요.`;
    if (text.length > SCHEDULE_TEXT_MAX) return `내용은 ${SCHEDULE_TEXT_MAX}자까지예요.`;
    return null;
  }

  addNotice(at: number, text: string, by: string): Promise<ScheduleResult<ScheduledNotice>> {
    return this.serial(() => this.addNoticeNow(at, text, by));
  }

  private async addNoticeNow(
    at: number,
    text: string,
    by: string,
  ): Promise<ScheduleResult<ScheduledNotice>> {
    const body = text.trim();
    if (!body) return { ok: false, error: '공지 내용을 적어 주세요.' };
    const bad = this.check(at, body, NOTICE_MAX_MS);
    if (bad) return { ok: false, error: bad };
    if (this.saved.notices.length >= MAX_NOTICES)
      return { ok: false, error: `예약 공지는 ${MAX_NOTICES}개까지예요.` };
    const n: ScheduledNotice = { id: this.saved.nextId, at, text: body, by };
    await this.save({ ...this.saved, nextId: n.id + 1, notices: [...this.saved.notices, n] });
    return { ok: true, value: n };
  }

  /** 아직 보내지 않은 공지를 다른 때로 (번호·글은 그대로) */
  moveNotice(
    id: number,
    at: number,
  ): Promise<ScheduleResult<{ before: ScheduledNotice; after: ScheduledNotice }>> {
    return this.serial(() => this.moveNoticeNow(id, at));
  }

  private async moveNoticeNow(
    id: number,
    at: number,
  ): Promise<ScheduleResult<{ before: ScheduledNotice; after: ScheduledNotice }>> {
    const before = this.saved.notices.find((x) => x.id === id);
    if (!before) return { ok: false, error: '없거나 이미 보낸 공지예요.' };
    const bad = this.check(at, before.text, NOTICE_MAX_MS);
    if (bad) return { ok: false, error: bad };
    const after = { ...before, at };
    await this.save({
      ...this.saved,
      notices: this.saved.notices.map((x) => (x.id === id ? after : x)),
    });
    return { ok: true, value: { before, after } };
  }

  cancelNotice(id: number): Promise<ScheduleResult<ScheduledNotice>> {
    return this.serial(() => this.cancelNoticeNow(id));
  }

  private async cancelNoticeNow(id: number): Promise<ScheduleResult<ScheduledNotice>> {
    const n = this.saved.notices.find((x) => x.id === id);
    if (!n) return { ok: false, error: `예약 공지 #${id}${josa(id, '이')} 없어요.` };
    await this.save({ ...this.saved, notices: this.saved.notices.filter((x) => x.id !== id) });
    return { ok: true, value: n };
  }

  setMaintenance(at: number, text: string, by: string): Promise<ScheduleResult<Maintenance>> {
    return this.serial(() => this.setMaintenanceNow(at, text, by));
  }

  /** 예정한 점검을 다른 때로. from = 화면에서 본 시각: 그 사이 시작했거나 바뀌었으면 거절 (하는 중인 점검을 풀지 않게) */
  moveMaintenance(
    from: number,
    at: number,
    by: string,
  ): Promise<ScheduleResult<{ before: Maintenance; after: Maintenance }>> {
    return this.serial(async () => {
      const before = this.saved.maintenance;
      if (this.closedSince !== null || !before || before.at !== from)
        return { ok: false, error: CHANGED };
      const r = await this.setMaintenanceNow(at, before.text, by);
      return r.ok ? { ok: true, value: { before, after: r.value } } : r;
    });
  }

  private async setMaintenanceNow(
    at: number,
    text: string,
    by: string,
  ): Promise<ScheduleResult<Maintenance>> {
    const body = text.trim();
    const bad = this.check(at, body, SCHEDULE_MAX_MS);
    if (bad) return { ok: false, error: bad };
    const m: Maintenance = { at, text: body, by };
    await this.save({ ...this.saved, maintenance: m });
    this.warned.clear();
    this.markPassedWarnings();
    this.closedSince = null;
    this.broadcastMaintenance();
    this.notice(`[점검] ${formatKst(at)}에 점검을 시작해요.${body ? ` ${body}` : ''}`);
    return { ok: true, value: m };
  }

  /**
   * 예정된 점검 취소, 또는 점검 중이면 다시 열기.
   * seen = 화면에서 본 시각(예정이면 점검 시각, 하는 중이면 시작한 때): 그 사이 바뀌었으면 거절
   */
  cancelMaintenance(seen?: number): Promise<ScheduleResult<'cancelled' | 'reopened'>> {
    return this.serial(async () => {
      if (seen !== undefined && seen !== (this.closedSince ?? this.saved.maintenance?.at))
        return { ok: false, error: CHANGED };
      return this.cancelMaintenanceNow();
    });
  }

  private async cancelMaintenanceNow(): Promise<ScheduleResult<'cancelled' | 'reopened'>> {
    if (this.closedSince !== null) {
      this.closedSince = null;
      return { ok: true, value: 'reopened' };
    }
    if (!this.saved.maintenance) return { ok: false, error: '예정된 점검이 없어요.' };
    await this.save({ ...this.saved, maintenance: null });
    this.warned.clear();
    this.broadcastMaintenance();
    this.notice('[점검] 예정했던 점검을 취소했어요.');
    return { ok: true, value: 'cancelled' };
  }

  /** 1초마다 (테스트는 직접 부름) */
  tick() {
    return this.serial(() => this.tickNow());
  }

  private async tickNow() {
    if (!this.loaded) return;
    const now = this.now();
    const due = this.saved.notices.filter((n) => n.at <= now);
    if (due.length) {
      await this.save({ ...this.saved, notices: this.saved.notices.filter((n) => n.at > now) });
      for (const n of due.sort((a, b) => a.at - b.at)) this.notice(`[공지] ${n.text}`);
    }
    const m = this.saved.maintenance;
    if (!m) return;
    for (const min of MAINTENANCE_WARN_MIN)
      if (!this.warned.has(min) && m.at - now <= min * 60_000 && m.at > now) {
        this.warned.add(min);
        this.notice(`[점검] ${min}분 뒤 점검을 시작해요. 하던 일을 마무리해 주세요.`);
      }
    if (m.at <= now) await this.begin();
  }

  /** 점검 시작: 예정을 지우고 모두 내보냄 (나갈 때 저장됨) */
  private async begin() {
    await this.save({ ...this.saved, maintenance: null });
    this.warned.clear();
    this.closedSince = this.now();
    this.broadcastMaintenance();
    for (const p of this.hub.list())
      p.apply({
        kind: 'kick',
        code: CLOSE_CODE.maintenance,
        text: '점검을 시작했어요. 잠시 뒤에 다시 접속해 주세요.',
      });
    console.log('[schedule] 점검 시작: 모두 내보냄');
  }

  /** 이미 지난 미리 알림은 보내지 않음 (켜자마자 10·5·1분 알림이 한꺼번에 나가지 않게) */
  private markPassedWarnings() {
    const m = this.saved.maintenance;
    if (!m) return;
    const left = m.at - this.now();
    for (const min of MAINTENANCE_WARN_MIN) if (left <= min * 60_000) this.warned.add(min);
  }

  private notice(text: string) {
    this.social.broadcast(MESSAGE.notice, { text, kind: 'town' } satisfies NoticeMessage);
  }

  private broadcastMaintenance() {
    this.social.broadcast(MESSAGE.maintenance, this.message() satisfies MaintenanceMessage);
  }

  private async save(next: Saved) {
    await this.store.setServerState(SCHEDULE_STATE_KEY, next);
    this.saved = next;
  }
}
