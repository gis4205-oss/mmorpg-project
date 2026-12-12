// 마을 낚시 대회 보관·정산 (shared/src/derby.ts). 기록은 마을 의뢰 기여(Contribution) 표에 의뢰 id `derby-<날짜>`로,
// 점수가 오른 만큼만 더함 (합 = 그날 가장 좋은 점수) — 물고기·XP와 같은 경제 저장 트랜잭션 (rooms/features/crafting.ts).
// 30초마다 시작·끝을 살펴 모두에게 알리고, 끝난 날은 1분 뒤 DB에서 다시 읽어 물결의 편지.
// 정산 키 `derby-settled:<날짜>`를 처음 넣은 트랜잭션만 편지 (한 번만 — seasonFest.ts와 같은 방식)
import {
  DERBY_GIFT,
  DERBY_HOST,
  DERBY_START_TEXT,
  DERBY_TROPHY,
  MESSAGE,
  derbyEndedText,
  derbyLetter,
  derbyOn,
  derbyOver,
  derbyPrize,
  derbyProject,
  derbyProjectDay,
  derbyRanking,
  derbyScore,
  isDerbyDay,
  residentById,
  type DerbyMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { SocialHub } from './social.ts';
import type { ContributionSave, MailNew, Store } from './store.ts';
import type { WorldClock } from './worldClock.ts';

export const derbySettledKey = (day: number) => `derby-settled:${day}`;
/** 끝나고 이만큼 지나서 정산 (마지막에 낚은 것의 저장·재시도가 끝나도록) */
export const DERBY_SETTLE_DELAY_MS = 60_000;

type ByChar = Map<string, { name: string; score: number }>;

export class DerbyBoard {
  /** 날짜 → 캐릭터 → 가장 좋은 점수 (메모리: 저장을 기다리는 것도 포함) */
  private days = new Map<number, ByChar>();
  private settled = new Set<number>();
  private loaded = false;
  private loading: Promise<void> | null = null;
  private settling = false;
  private endedAt = new Map<number, number>();
  /** 마지막으로 모두에게 알린 상태 (`날짜:대회중`) — 시작·끝을 한 번씩 */
  private shown = '';
  private timer: ReturnType<typeof setInterval> | null = null;
  readonly ready: Promise<void>;

  constructor(
    private store: Store,
    private social: SocialHub,
    private clock: WorldClock,
    private now: () => number = Date.now,
  ) {
    this.ready = this.ensureLoaded();
  }

  private ensureLoaded(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    this.loading ??= this.load()
      .catch((err: unknown) =>
        console.error('[derby] 기록을 불러오지 못함 (다음 확인 때 다시)', err),
      )
      .finally(() => {
        this.loading = null;
      });
    return this.loading;
  }

  start() {
    this.timer ??= setInterval(() => void this.check(), 30_000);
    this.timer.unref?.();
  }

  private async load() {
    const days = await this.readDays();
    for (const d of days.keys())
      if (await this.store.getServerState(derbySettledKey(d))) this.settled.add(d);
    // 불러오는 사이 메모리에 들어온 기록(더 좋은 점수)은 남김
    for (const [d, by] of this.days) {
      const base = days.get(d) ?? new Map();
      for (const [id, v] of by) if (v.score > (base.get(id)?.score ?? 0)) base.set(id, v);
      days.set(d, base);
    }
    this.days = days;
    this.loaded = true;
    this.shown = this.key();
  }

  /** DB에 저장된 기록만 (지워진 캐릭터는 함께 지워져 빠짐) */
  private async readDays() {
    const rec = await this.store.loadTownProjects();
    const days = new Map<number, ByChar>();
    for (const c of rec.contributions) {
      const d = derbyProjectDay(c.projectId);
      if (d === null || c.amount <= 0) continue;
      let by = days.get(d);
      if (!by) days.set(d, (by = new Map()));
      by.set(c.characterId, {
        name: c.name,
        score: (by.get(c.characterId)?.score ?? 0) + c.amount,
      });
    }
    return days;
  }

  private key() {
    const t = this.clock.time();
    return `${t.absoluteDay}:${derbyOn(t.absoluteDay, t.hour)}`;
  }

  /** 화면에 보여 줄 상태 (대회 날이 아니면 비어 있음) */
  message(): DerbyMessage {
    const t = this.clock.time();
    const day = isDerbyDay(t.absoluteDay);
    if (!day) return { day: false, on: false, entries: [] };
    const by = this.days.get(t.absoluteDay);
    return {
      day,
      on: this.loaded && derbyOn(t.absoluteDay, t.hour),
      entries: [...(by?.values() ?? [])].filter((e) => e.score > 0),
    };
  }

  /**
   * 낚은 물고기를 대회에 (대회 중이 아니면 null). 더 좋은 기록이면 메모리를 바로 올리고 저장할 기여(오른 만큼)를 돌려줌 —
   * 부르는 쪽이 경제 저장 대기열(sim.pendingContributions)에 넣음 (실패하면 다음 경제 저장에 다시)
   */
  record(
    characterId: string,
    name: string,
    fishId: string,
    cm: number,
  ): {
    score: number;
    best: number;
    rank: number;
    n: number;
    contribution: ContributionSave | null;
  } | null {
    if (!this.loaded) return null;
    const t = this.clock.time();
    const day = t.absoluteDay;
    if (!derbyOn(day, t.hour) || this.settled.has(day)) return null;
    const score = derbyScore(fishId, cm);
    let by = this.days.get(day);
    if (!by) this.days.set(day, (by = new Map()));
    const before = by.get(characterId)?.score ?? 0;
    let contribution: ContributionSave | null = null;
    if (score > before) {
      by.set(characterId, { name, score });
      contribution = {
        projectId: derbyProject(day),
        characterId,
        goalIndex: 0,
        add: score - before,
      };
      this.social.broadcast(MESSAGE.derby, this.message());
    }
    const best = Math.max(score, before);
    const ranked = derbyRanking([...by].map(([id, v]) => ({ ...v, id })));
    const rank = ranked.find((e) => e.id === characterId)?.rank ?? ranked.length + 1;
    return { score, best, rank, n: ranked.length, contribution };
  }

  /** 시작·끝 알림과 끝난 대회 정산 (한 번만) */
  async check(): Promise<void> {
    if (!this.loaded) return this.ensureLoaded();
    if (this.settling) return;
    this.settling = true;
    try {
      const key = this.key();
      if (key !== this.shown) {
        const wasOn = this.shown.endsWith(':true');
        this.shown = key;
        const msg = this.message();
        this.social.broadcast(MESSAGE.derby, msg);
        if (msg.on && !wasOn)
          this.social.broadcast(MESSAGE.notice, {
            text: DERBY_START_TEXT,
            kind: 'town',
          } satisfies NoticeMessage);
      }
      const t = this.clock.time();
      const now = this.now();
      for (const d of [...this.days.keys()]) {
        if (this.settled.has(d) || !derbyOver(d, t.absoluteDay, t.hour)) continue;
        const ended = this.endedAt.get(d) ?? now;
        this.endedAt.set(d, ended);
        if (now - ended < DERBY_SETTLE_DELAY_MS) continue;
        try {
          await this.settle(d);
        } catch (err) {
          console.error('[derby] 정산 실패 (다음 확인 때 다시)', err);
        }
      }
    } finally {
      this.settling = false;
    }
  }

  private async settle(day: number) {
    // 메모리가 아니라 DB에서: 저장에 성공한 기록만, 지워진 캐릭터는 빠짐
    const by = (await this.readDays()).get(day);
    if (!by?.size) {
      this.settled.add(day);
      return;
    }
    const ranked = derbyRanking([...by].map(([id, v]) => ({ ...v, id })));
    const host = residentById(DERBY_HOST)?.name ?? '물결';
    const mails: MailNew[] = ranked.map((e) => {
      const gold = derbyPrize(e.rank);
      const gift = e.rank === 1 ? { itemId: DERBY_TROPHY, quantity: 1 } : gold ? null : DERBY_GIFT;
      return {
        toCharacterId: e.id,
        fromCharacterId: 'system',
        fromName: host,
        text: derbyLetter(e.rank, ranked.length, e.score),
        ...(gift ? { itemId: gift.itemId } : {}),
        quantity: gift?.quantity ?? 0,
        gold,
      };
    });
    const first = await this.store.claimServerState(
      derbySettledKey(day),
      { n: ranked.length, top: ranked.slice(0, 3).map((e) => [e.name, e.score]) },
      mails,
    );
    this.settled.add(day);
    if (!first) return;
    this.social.broadcast(MESSAGE.notice, {
      text: derbyEndedText(ranked, ranked.length),
      kind: 'town',
    } satisfies NoticeMessage);
  }
}
