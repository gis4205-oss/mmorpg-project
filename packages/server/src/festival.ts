// 마을 축제 보관 (shared/src/festival.ts): 서버 상태(ServerState 'festival')에 축제 하나와 출품을 저장.
// 30초마다 시작·끝을 확인: 시작하면 알림, 끝나면 순위대로 편지로 상금을 보내고 1~3등을 알림
import { randomUUID } from 'node:crypto';
import {
  FESTIVAL_THEMES,
  MESSAGE,
  cleanFestivalState,
  festivalEnd,
  festivalPrize,
  festivalRanking,
  festivalScore,
  isFestivalActive,
  itemById,
  type Festival,
  type FestivalEntry,
  type FestivalMessage,
  type NoticeMessage,
  josa,
} from '@mmo/shared';
import type { SocialHub } from './social.ts';
import type { MailNew, Store } from './store.ts';

export const FESTIVAL_STATE_KEY = 'festival';
/** 화면에 보여 줄 순위 수 */
const TOP = 10;

export class FestivalBoard {
  readonly ready: Promise<void>;
  private festival: Festival | null = null;
  private entries: FestivalEntry[] = [];
  private loaded = false;
  /** 마지막으로 알린 상태 (시작·끝이 바뀌면 다시 알림) */
  private lastActive = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** 끝난 축제 정산 중 (두 번 하지 않게) */
  private settling: Promise<void> | null = null;

  constructor(
    private store: Store,
    private social: SocialHub,
    private now: () => number = Date.now,
  ) {
    this.ready = store
      .getServerState(FESTIVAL_STATE_KEY)
      .then(async (raw) => {
        const s = cleanFestivalState(raw);
        this.festival = s.festival;
        this.entries = s.entries;
        // 축제 중에 판매가가 바뀐 새 판으로 켜졌으면 이미 낸 것도 지금 값으로 (새로 내는 것과 같은 잣대)
        const f = s.festival;
        if (f && !f.settled && festivalEnd(f) > this.now())
          this.entries = s.entries.map((e) => ({
            ...e,
            score: festivalScore(e.itemId, f.theme) || e.score,
          }));
        this.lastActive = isFestivalActive(this.festival, this.now());
        this.loaded = true;
        // 저장도: 축제가 끝난 뒤에 다시 켜져도 게시판에 보인 순위대로 정산되게
        if (this.entries.some((e, i) => e.score !== s.entries[i]!.score))
          await this.serial(() => this.save(this.festival, this.entries)).catch((err: unknown) =>
            console.error('[festival] 다시 매긴 점수 저장 실패', err),
          );
      })
      .catch((err: unknown) => console.error('[festival] 불러오기 실패', err));
  }

  start() {
    this.timer ??= setInterval(() => void this.check(), 30_000);
    this.timer.unref?.();
  }

  current(): Festival | null {
    return this.festival;
  }

  /** 지금 진행 중인 축제 (없으면 null) */
  active(): Festival | null {
    return isFestivalActive(this.festival, this.now()) ? this.festival : null;
  }

  /** 화면에 보낼 축제 상태 (mine = 이 캐릭터의 출품) */
  message(characterId?: string): FestivalMessage {
    const f = this.festival;
    const now = this.now();
    const ranking = festivalRanking(this.entries);
    const mine = characterId ? ranking.findIndex((e) => e.characterId === characterId) : -1;
    return {
      festival:
        f && !f.settled && festivalEnd(f) > now
          ? {
              name: f.name,
              theme: f.theme,
              startsAt: f.startsAt,
              endsAt: festivalEnd(f),
              active: isFestivalActive(f, now),
            }
          : null,
      top: ranking.slice(0, TOP).map((e) => ({ name: e.name, itemId: e.itemId, score: e.score })),
      count: ranking.length,
      mine:
        mine >= 0
          ? { rank: mine + 1, itemId: ranking[mine]!.itemId, score: ranking[mine]!.score }
          : null,
    };
  }

  /** 새 축제 (진행 중이거나 예정된 축제가 있으면 거절) */
  async create(f: Omit<Festival, 'id'>): Promise<Festival> {
    if (!this.loaded) throw new Error('저장된 축제를 불러오지 못했어요');
    const next = await this.serial(async () => {
      const cur = this.festival;
      if (cur && !cur.settled && festivalEnd(cur) > this.now())
        throw new FestivalError('이미 진행 중이거나 예정된 축제가 있어요. 먼저 끝내 주세요.');
      // 끝났는데 아직 정산하지 못한 축제는 먼저 정산 (새 축제가 출품 목록을 비우면 상금이 빠짐). 실패하면 개최도 안 함
      if (cur && !cur.settled) await this.settle(cur);
      const made: Festival = { ...f, id: randomUUID().slice(0, 8) };
      await this.save(made, []);
      this.festival = made;
      this.entries = [];
      return made;
    });
    await this.check();
    return next;
  }

  /** 아직 시작하지 않은 축제의 기간 바꾸기 (없거나 이미 시작했으면 null) */
  async move(
    id: string,
    startsAt: number,
    endsAt: number,
  ): Promise<{ before: Festival; after: Festival } | null> {
    if (!this.loaded) throw new Error('저장된 축제를 불러오지 못했어요');
    const moved = await this.serial(async () => {
      const before = this.festival;
      if (!before || before.id !== id || before.settled || before.endedAt) return null;
      if (before.startsAt <= this.now()) return null;
      const after = { ...before, startsAt, endsAt };
      await this.save(after, this.entries);
      this.festival = after;
      return { before, after };
    });
    if (moved) {
      // 게시판에 보이는 시작 때가 바뀜 (시작·끝이 아니라 check 는 알리지 않음)
      this.social.broadcast(MESSAGE.festival, this.message());
      await this.check();
    }
    return moved;
  }

  /** 일찍 끝냄 → 바로 정산. id = 화면에서 고른 축제 (그 사이 다른 축제로 바뀌었으면 null) */
  async end(id?: string): Promise<Festival | null> {
    if (!this.loaded) throw new Error('저장된 축제를 불러오지 못했어요');
    const ended = await this.serial(async () => {
      const cur = this.festival;
      const now = this.now();
      if (!cur || cur.settled || festivalEnd(cur) <= now) return null;
      if (id !== undefined && cur.id !== id) return null;
      const next = { ...cur, endedAt: now };
      await this.save(next, this.entries);
      this.festival = next;
      // 같은 차례에서 바로 정산 (그 사이 새 개최가 끼어들지 않게). 실패하면 다음 확인(check) 때 다시
      try {
        await this.settle(next);
      } catch (err) {
        console.error('[festival] 정산 실패 (다음 확인 때 다시)', err);
      }
      return next;
    });
    if (ended) await this.check();
    return ended;
  }

  /**
   * 출품 (진행 중일 때만). 이미 냈으면 점수가 더 높을 때만 바꿈.
   * 가방에서 빼는 것은 부르는 쪽(MapRoom)이 성공한 뒤에 함
   */
  enter(
    e: Omit<FestivalEntry, 'at'>,
  ): Promise<{ ok: true; rank: number } | { ok: false; reason: string }> {
    // 출품은 하나씩 차례로: 동시에 낸 두 사람이 같은 옛 목록에 자기 것만 붙여 저장하면 앞 출품이 사라짐
    return this.serial(() => this.enterNow(e));
  }

  /**
   * 출품·개최·일찍 끝내기·정산은 한 줄로: 저장 중인 출품이 정산 뒤에 끝나 "정산 안 됨" 상태로 덮거나,
   * 정산이 그 출품을 빼고 상금을 보내지 않게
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

  private async enterNow(
    e: Omit<FestivalEntry, 'at'>,
  ): Promise<{ ok: true; rank: number } | { ok: false; reason: string }> {
    const f = this.active();
    if (!f) return { ok: false, reason: '지금은 축제 기간이 아니에요.' };
    const old = this.entries.find((x) => x.characterId === e.characterId);
    if (old && old.score >= e.score)
      return {
        ok: false,
        reason: `이미 낸 ${itemById(old.itemId)?.name ?? old.itemId}(${old.score}점)보다 점수가 높아야 바꿀 수 있어요.`,
      };
    const next = [
      ...this.entries.filter((x) => x.characterId !== e.characterId),
      { ...e, at: this.now() },
    ];
    await this.save(f, next);
    this.entries = next;
    const rank = festivalRanking(next).findIndex((x) => x.characterId === e.characterId) + 1;
    this.social.broadcast(MESSAGE.festival, this.message());
    return { ok: true, rank };
  }

  private save(festival: Festival | null, entries: FestivalEntry[]) {
    return this.store.setServerState(FESTIVAL_STATE_KEY, { festival, entries });
  }

  /** 시작·끝 확인: 시작하면 알림, 끝났으면 정산 (한 번만) */
  async check() {
    const f = this.festival;
    const now = this.now();
    const active = isFestivalActive(f, now);
    if (active !== this.lastActive) {
      this.lastActive = active;
      if (active && f)
        this.social.broadcast(MESSAGE.notice, {
          text: `✿ 마을 축제 "${f.name}" 시작! 주제: ${FESTIVAL_THEMES[f.theme]}. 마을 게시판에서 출품하세요`,
          kind: 'town',
        } satisfies NoticeMessage);
      this.social.broadcast(MESSAGE.festival, this.message());
    }
    if (f && !f.settled && festivalEnd(f) <= now) {
      this.settling ??= this.serial(async () => {
        // 줄을 기다린 뒤의 축제·출품으로 (그사이 끝난 출품도 넣고, 이미 정산했으면 그만)
        const cur = this.festival;
        if (cur && !cur.settled && festivalEnd(cur) <= this.now()) await this.settle(cur);
      })
        .catch((err: unknown) => console.error('[festival] 정산 실패 (다음 확인 때 다시)', err))
        .finally(() => (this.settling = null));
      await this.settling;
    }
  }

  /** 끝난 축제: 순위대로 상금 편지, 1~3등 알림, 정산 표시 */
  private async settle(f: Festival) {
    const ranking = festivalRanking(this.entries);
    const mails: MailNew[] = ranking.map((e, i) => ({
      toCharacterId: e.characterId,
      fromCharacterId: 'system',
      fromName: '마을 축제',
      text: `"${f.name}"에 참가해 줘서 고마워요. ${i < 3 ? `${i + 1}등! 상금과 ` : ''}참가상을 보내요. (${i + 1}등 / ${ranking.length}명, ${itemById(e.itemId)?.name ?? e.itemId} ${e.score}점)`,
      quantity: 0,
      gold: festivalPrize(i),
    }));
    // 정산 표시와 상금 편지를 한 트랜잭션으로: 둘 다 저장되거나 둘 다 안 됨 (실패하면 다음 확인 때 다시)
    const settled = { ...f, settled: true };
    await this.store.setServerState(
      FESTIVAL_STATE_KEY,
      { festival: settled, entries: this.entries },
      mails,
    );
    this.festival = settled;
    const podium = ranking
      .slice(0, 3)
      .map((e, i) => `${i + 1}등 ${e.name}(${itemById(e.itemId)?.name ?? e.itemId})`)
      .join(' · ');
    this.social.broadcast(MESSAGE.notice, {
      text: ranking.length
        ? `✿ 마을 축제 "${f.name}" 끝! ${podium}. 참가자 모두에게 편지로 상을 보냈어요`
        : `✿ 마을 축제 "${f.name}"${josa(f.name, '이')} 끝났어요.`,
      kind: 'town',
    } satisfies NoticeMessage);
    this.social.broadcast(MESSAGE.festival, this.message());
  }
}

export class FestivalError extends Error {}
