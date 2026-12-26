// 하루짜리 마을 대회(낚시 derby.ts · 요리 cookoff.ts)의 순위·정산 틀. 기록 자체는 캐릭터 도감 JSON에 물건과 같은 경제 저장으로
// 들어가고, 이 보드는 화면 순위(메모리)와 정산만 맡음.
// 30초마다 시작·끝을 살펴 모두에게 알리고, 끝난 대회는 1분 뒤 DB의 기록으로 여는 사람의 편지. 화면에 보인 기록이 아직 DB에 없으면
// (저장 재시도 중) CONTEST_SETTLE_MAX_WAIT_MS까지 기다림 — 그 뒤엔 DB가 정답 (저장에 실패한 기록은 낸 것과 함께 사라진 것).
// 정산 키를 처음 넣은 트랜잭션만 편지 (한 번만 — 다시 켜진 서버도 가장 최근 대회 날을 확인)
import { MESSAGE, derbyRanking, residentById, type NoticeMessage } from '@mmo/shared';
import type { SocialHub } from './social.ts';
import type { MailNew, Store } from './store.ts';
import type { WorldClock } from './worldClock.ts';

/** 끝나고 이만큼 지나서 정산 (마지막 기록의 저장이 끝나도록) */
export const CONTEST_SETTLE_DELAY_MS = 60_000;
/** 화면 기록이 DB에 아직 없으면 이만큼까지 더 기다림 (저장 재시도) */
export const CONTEST_SETTLE_MAX_WAIT_MS = 10 * 60_000;

export type ContestEntry = { name: string; score: number; at: number };
/** 저장된 기록 한 줄 */
export type ContestRow = ContestEntry & { characterId: string; ok: boolean };
type ByChar = Map<string, ContestEntry>;

/** 대회마다 다른 것 */
export interface ContestDef<R extends ContestRow> {
  /** 기록에 남길 이름 (로그) */
  id: string;
  /** 여는 주민 */
  host: string;
  settledKey(day: number): string;
  isDay(day: number): boolean;
  isOn(day: number, hour: number): boolean;
  isOver(day: number, today: number, hour: number): boolean;
  lastDay(today: number): number | null;
  /** 이 날 저장된 기록 */
  rows(store: Store, day: number): Promise<R[]>;
  startText(day: number): string;
  endedText(top: readonly ContestEntry[], n: number): string;
  prize(rank: number): number;
  trophy: string;
  /** 상금이 없는 사람에게 */
  gift: { itemId: string; quantity: number };
  letter(e: R & { rank: number }, n: number): string;
}

/** a가 b보다 좋은 기록인지 (점수, 같으면 먼저 낸 것) */
const better = (a: ContestEntry, b: ContestEntry | undefined) =>
  !b || a.score > b.score || (a.score === b.score && a.at < b.at);

export abstract class ContestBoard<R extends ContestRow> {
  /** 날짜 → 캐릭터 → 그날 가장 좋은 기록 (화면용 메모리: 저장을 기다리는 것도 포함) */
  private days = new Map<number, ByChar>();
  private settled = new Set<number>();
  private settling = false;
  private endedAt = new Map<number, number>();
  /** 마지막으로 모두에게 알린 상태 (`날짜:대회중`) — 시작·끝을 한 번씩 */
  private shown = '';
  private timer: ReturnType<typeof setInterval> | null = null;
  readonly ready: Promise<void>;

  constructor(
    private def: ContestDef<R>,
    protected store: Store,
    protected social: SocialHub,
    protected clock: WorldClock,
    private now: () => number = Date.now,
  ) {
    this.shown = this.key();
    // 대회 날 서버가 켜지면 저장된 오늘 기록으로 순위를 채움 (기록은 이것과 상관없이 도감에 저장됨)
    this.ready = this.loadToday().catch((err: unknown) =>
      console.error(`[${def.id}] 오늘 기록을 불러오지 못함`, err),
    );
  }

  /** 지금 상황을 접속한 모두에게 (메시지 모양은 대회마다) */
  protected abstract tell(): void;

  start() {
    this.timer ??= setInterval(() => void this.check(), 30_000);
    this.timer.unref?.();
  }

  /** 저장된 게임 시계를 되돌린 뒤: 오늘이 바뀌었을 수 있으니 오늘 기록을 다시 읽음 (index.ts) */
  async reload(): Promise<void> {
    this.shown = this.key();
    await this.loadToday();
  }

  private async loadToday() {
    const day = this.clock.today();
    if (!this.def.isDay(day)) return;
    const by = this.dayMap(day);
    let changed = false;
    for (const r of await this.def.rows(this.store, day))
      changed = this.merge(by, r.characterId, r) || changed;
    if (changed) this.tell();
  }

  private dayMap(day: number): ByChar {
    let by = this.days.get(day);
    if (!by) this.days.set(day, (by = new Map()));
    return by;
  }

  private merge(by: ByChar, id: string, e: ContestEntry): boolean {
    if (!better(e, by.get(id))) return false;
    by.set(id, { name: e.name, score: e.score, at: e.at });
    return true;
  }

  private key() {
    const t = this.clock.time();
    return `${t.absoluteDay}:${this.def.isOn(t.absoluteDay, t.hour)}`;
  }

  /** 화면에 보여 줄 상태 (대회 날이 아니면 비어 있음) */
  protected status(): { day: boolean; on: boolean; entries: ContestEntry[] } {
    const t = this.clock.time();
    if (!this.def.isDay(t.absoluteDay)) return { day: false, on: false, entries: [] };
    return {
      day: true,
      on: this.def.isOn(t.absoluteDay, t.hour),
      entries: [...(this.days.get(t.absoluteDay)?.values() ?? [])],
    };
  }

  /** 대회가 정산됐는지 (정산 뒤의 것은 기록하지 않음) */
  closed(day: number) {
    return this.settled.has(day);
  }

  /**
   * 도감에 넣은 기록(rec)을 화면 순위에도 (부르는 쪽이 이미 경제 저장 대기열에 넣음). 바뀌면 모두에게 알림.
   * 돌려주는 것: 지금 내 등수와 참가 수
   */
  record(
    characterId: string,
    name: string,
    rec: { day: number; score: number; at: number },
  ): { rank: number; n: number } {
    const by = this.dayMap(rec.day);
    if (this.merge(by, characterId, { name, score: rec.score, at: rec.at })) this.tell();
    const ranked = derbyRanking([...by].map(([id, v]) => ({ ...v, id })));
    return {
      rank: ranked.find((e) => e.id === characterId)?.rank ?? ranked.length + 1,
      n: ranked.length,
    };
  }

  /** 시작·끝 알림과 끝난 대회 정산 (한 번만) */
  async check(): Promise<void> {
    if (this.settling) return;
    this.settling = true;
    try {
      const t = this.clock.time();
      const key = this.key();
      if (key !== this.shown) {
        const wasOn = this.shown.endsWith(':true');
        this.shown = key;
        this.tell();
        if (key.endsWith(':true') && !wasOn)
          this.social.broadcast(MESSAGE.notice, {
            text: this.def.startText(t.absoluteDay),
            kind: 'town',
          } satisfies NoticeMessage);
      }
      const now = this.now();
      // 메모리에 있는 날 + 가장 최근 대회 날 (다시 켜진 서버가 놓친 정산)
      const days = new Set(this.days.keys());
      const last = this.def.lastDay(t.absoluteDay);
      if (last !== null) days.add(last);
      for (const d of days) {
        if (this.settled.has(d) || !this.def.isOver(d, t.absoluteDay, t.hour)) continue;
        const ended = this.endedAt.get(d) ?? now;
        this.endedAt.set(d, ended);
        if (now - ended < CONTEST_SETTLE_DELAY_MS) continue;
        try {
          await this.settle(d, now - ended >= CONTEST_SETTLE_MAX_WAIT_MS);
        } catch (err) {
          console.error(`[${this.def.id}] 정산 실패 (다음 확인 때 다시)`, err);
        }
      }
    } finally {
      this.settling = false;
    }
  }

  private async settle(day: number, waitedEnough: boolean) {
    const { def } = this;
    if (await this.store.getServerState(def.settledKey(day))) {
      this.settled.add(day);
      return;
    }
    // 메모리가 아니라 DB에서: 저장에 성공한 기록만, 지워진 캐릭터는 빠짐
    const rows = await def.rows(this.store, day);
    const saved = new Map(rows.map((r) => [r.characterId, r]));
    // 화면에 보인 기록이 아직 DB에 없으면(저장 재시도 중) 조금 더 기다림
    const pending = [...(this.days.get(day) ?? [])].some(([id, e]) => better(e, saved.get(id)));
    if (pending && !waitedEnough) return;
    if (!rows.length) {
      this.settled.add(day);
      return;
    }
    const ranked = derbyRanking(rows);
    const host = residentById(def.host)?.name ?? '마을';
    const mails: MailNew[] = ranked.map((e) => {
      const gold = e.ok ? def.prize(e.rank) : 0;
      const gift =
        e.ok && e.rank === 1 ? { itemId: def.trophy, quantity: 1 } : gold ? null : def.gift;
      return {
        toCharacterId: e.characterId,
        fromCharacterId: 'system',
        fromName: host,
        text: def.letter(e, ranked.length),
        ...(gift ? { itemId: gift.itemId } : {}),
        quantity: gift?.quantity ?? 0,
        gold,
      };
    });
    const first = await this.store.claimServerState(
      def.settledKey(day),
      { n: ranked.length, top: ranked.slice(0, 3).map((e) => [e.name, e.score]) },
      mails,
    );
    this.settled.add(day);
    if (!first) return;
    this.social.broadcast(MESSAGE.notice, {
      text: def.endedText(ranked, ranked.length),
      kind: 'town',
    } satisfies NoticeMessage);
  }
}
