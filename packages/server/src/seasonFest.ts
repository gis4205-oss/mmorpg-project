// 계절 축제 보관·정산 (shared/src/seasonFest.ts): 가을 수확제·겨울 별빛 축제·봄 꽃 축제·여름 바닷가 축제가 같이 씀.
// 낸 수는 마을 의뢰 기여(Contribution)와 같은 표에 의뢰 id `<축제>-<해>`로. 가방에서 빠진 물건과 기여가 한 트랜잭션으로 저장됨
// (rooms/features/seasonFest.ts — 마을 의뢰와 같은 방식).
// 30초마다 확인해서 끝난 축제는 DB에서 다시 읽어 편지를 보냄. 정산 키 `<축제>-settled:<해>`를 처음 넣은 트랜잭션만 편지 (한 번만)
import {
  MESSAGE,
  festDaysLeft,
  festEnd,
  festProject,
  festProjectYear,
  festRewardOk,
  festYear,
  FEST_ERRANDS,
  FEST_LETTERS,
  isFestDay,
  itemById,
  josa,
  residentById,
  type HarvestMessage,
  type NoticeMessage,
  type SeasonFest,
} from '@mmo/shared';
import type { SocialHub } from './social.ts';
import type { ContributionSave, MailNew, Store } from './store.ts';

export const festSettledKey = (f: SeasonFest, year: number) => `${f.id}-settled:${year}`;
/** 축제가 끝나고 이만큼 지나서 정산 (마지막 날 늦게 낸 것의 저장·재시도가 끝나도록) */
export const FEST_SETTLE_DELAY_MS = 60_000;
/**
 * 접수했는데 아직 저장되지 않은 기여가 있으면 이만큼까지 정산을 미룸 (DB가 다시 된 때부터.
 * 맡아 둔 저장을 포기하는 10분보다 길게 — 지워진 캐릭터의 기여도 저장되지 않은 것처럼 보여서 끝은 있어야 함)
 */
export const FEST_LATE_MS = 12 * 60_000;

/** 축제마다 다른 말 (모인 곳·낸 것 이름은 SeasonFest) */
interface FestTexts {
  /** 목표를 채운 순간 모두에게 */
  full: (total: number) => string;
  /** 끝났을 때 모두에게 */
  ended: (total: number, reached: boolean) => string;
  /** 편지: 낸 수 n, 모인 수 total */
  thanks: (n: number, total: number, reward: string | null, reached: boolean) => string;
}

const TEXTS: Record<SeasonFest['id'], (f: SeasonFest) => FestTexts> = {
  harvest: (f) => ({
    full: (total) =>
      `🎃 수확 바구니가 가득 찼어요! (${total}/${f.goal}) 가을 작물을 ${f.min}개 이상 낸 사람은 수확제가 끝나면 기념품을 받아요.`,
    ended: (total, reached) =>
      reached
        ? `🎃 가을 수확제가 끝났어요! 바구니 ${total}개 — 함께한 사람들에게 편지를 보냈어요.`
        : `🎃 가을 수확제가 끝났어요. 바구니는 ${total}/${f.goal}개. 함께한 사람들에게 편지를 보냈어요.`,
    thanks: (n, total, reward, reached) =>
      reward
        ? `올해 수확제에 가을 작물 ${n}개를 내 줘서 고마워요. 마을 바구니가 가득 찼어요 (${total}개)! 기념으로 ${reward}${josa(reward, '을')} 보내요.`
        : reached
          ? `올해 수확제에 가을 작물 ${n}개를 내 줘서 고마워요. 마을 바구니가 가득 찼어요 (${total}개). 기념품은 ${f.min}개부터예요. 내년에도 함께해요!`
          : `올해 수확제에 가을 작물 ${n}개를 내 줘서 고마워요. 바구니는 ${total}/${f.goal}개까지 찼어요. 내년에는 꼭 채워 봐요!`,
  }),
  starlight: (f) => ({
    full: (total) =>
      `⭐ 별빛 트리가 다 찼어요! (${total}/${f.goal}) 꼭대기 별이 켜졌어요. 밤에 광장에 와 보세요. 겨울 장식을 ${f.min}개 이상 건 사람은 축제가 끝나면 기념품을 받아요.`,
    ended: (total, reached) =>
      reached
        ? `⭐ 겨울 별빛 축제가 끝났어요! 트리 장식 ${total}개 — 함께한 사람들에게 편지를 보냈어요.`
        : `⭐ 겨울 별빛 축제가 끝났어요. 트리 장식은 ${total}/${f.goal}개. 함께한 사람들에게 편지를 보냈어요.`,
    thanks: (n, total, reward, reached) =>
      reward
        ? `지난겨울 별빛 축제에 겨울 장식 ${n}개를 걸어 줘서 고마워요. 별빛 트리가 환하게 켜졌어요 (${total}개)! 기념으로 ${reward}${josa(reward, '을')} 보내요.`
        : reached
          ? `지난겨울 별빛 축제에 겨울 장식 ${n}개를 걸어 줘서 고마워요. 별빛 트리가 환하게 켜졌어요 (${total}개). 기념품은 ${f.min}개부터예요. 다음 겨울에도 함께해요!`
          : `지난겨울 별빛 축제에 겨울 장식 ${n}개를 걸어 줘서 고마워요. 트리는 ${total}/${f.goal}개까지 찼어요. 다음 겨울에는 꼭 별을 켜 봐요!`,
  }),
  blossom: (f) => ({
    full: (total) =>
      `🌸 꽃수레가 꽃으로 가득 찼어요! (${total}/${f.goal}) 들꽃·봄 작물을 ${f.min}개 이상 꽂은 사람은 축제가 끝나면 기념품을 받아요.`,
    ended: (total, reached) =>
      reached
        ? `🌸 봄 꽃 축제가 끝났어요! 꽃수레 ${total}개 — 함께한 사람들에게 편지를 보냈어요.`
        : `🌸 봄 꽃 축제가 끝났어요. 꽃수레는 ${total}/${f.goal}개. 함께한 사람들에게 편지를 보냈어요.`,
    thanks: (n, total, reward, reached) =>
      reward
        ? `올봄 꽃 축제에 꽃과 봄 작물 ${n}개를 꽂아 줘서 고마워요. 꽃수레가 활짝 피었어요 (${total}개)! 기념으로 ${reward}${josa(reward, '을')} 보내요.`
        : reached
          ? `올봄 꽃 축제에 꽃과 봄 작물 ${n}개를 꽂아 줘서 고마워요. 꽃수레가 활짝 피었어요 (${total}개). 기념품은 ${f.min}개부터예요. 내년 봄에도 함께해요!`
          : `올봄 꽃 축제에 꽃과 봄 작물 ${n}개를 꽂아 줘서 고마워요. 꽃수레는 ${total}/${f.goal}개까지 찼어요. 내년 봄에는 꼭 채워 봐요!`,
  }),
  seaside: (f) => ({
    full: (total) =>
      `🐚 모래성이 다 완성됐어요! (${total}/${f.goal}) 조개·소라·해초를 ${f.min}개 이상 붙인 사람은 축제가 끝나면 기념품을 받아요.`,
    ended: (total, reached) =>
      reached
        ? `🐚 여름 바닷가 축제가 끝났어요! 모래성 ${total}개 — 함께한 사람들에게 편지를 보냈어요.`
        : `🐚 여름 바닷가 축제가 끝났어요. 모래성은 ${total}/${f.goal}개. 함께한 사람들에게 편지를 보냈어요.`,
    thanks: (n, total, reward, reached) =>
      reward
        ? `올여름 바닷가 축제에 바닷가 채집물 ${n}개를 붙여 줘서 고마워요. 모래성이 멋지게 완성됐어요 (${total}개)! 기념으로 ${reward}${josa(reward, '을')} 보내요.`
        : reached
          ? `올여름 바닷가 축제에 바닷가 채집물 ${n}개를 붙여 줘서 고마워요. 모래성이 멋지게 완성됐어요 (${total}개). 기념품은 ${f.min}개부터예요. 내년 여름에도 함께해요!`
          : `올여름 바닷가 축제에 바닷가 채집물 ${n}개를 붙여 줘서 고마워요. 모래성은 ${total}/${f.goal}개까지 쌓였어요. 내년 여름에는 꼭 완성해 봐요!`,
  }),
};

type ByChar = Map<string, { name: string; count: number }>;

const sum = (by: ByChar | undefined) => [...(by?.values() ?? [])].reduce((a, b) => a + b.count, 0);

export class SeasonFestBoard {
  /** 해 → 캐릭터 → 낸 수 (메모리: 저장을 기다리는 것도 포함) */
  private years = new Map<number, ByChar>();
  /** 편지까지 보낸 해 */
  private settled = new Set<number>();
  private loaded = false;
  private loading: Promise<void> | null = null;
  private settling = false;
  /** 해 → 끝난 것을 처음 본 시각 */
  private endedAt = new Map<number, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private texts: FestTexts;
  /** 해 → 낸 것이 아직 다 저장되지 않은 것을 처음 본 시각 */
  private lateAt = new Map<number, number>();
  readonly ready: Promise<void>;

  constructor(
    readonly fest: SeasonFest,
    private store: Store,
    private social: SocialHub,
    private today: () => number,
    private now: () => number = Date.now,
  ) {
    this.texts = TEXTS[fest.id](fest);
    this.ready = this.ensureLoaded();
  }

  /** 불러오기 (실패하면 30초마다 확인할 때 다시) */
  private ensureLoaded(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    this.loading ??= this.load()
      .catch((err: unknown) => {
        console.error(`[${this.fest.id}] 축제 기록을 불러오지 못함 (다음 확인 때 다시)`, err);
      })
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
    const years = await this.readYears();
    for (const y of years.keys())
      if (await this.store.getServerState(festSettledKey(this.fest, y))) this.settled.add(y);
    this.years = years;
    this.loaded = true;
  }

  /** DB에 저장된 기여만 (지워진 캐릭터는 함께 지워져 빠짐) */
  private async readYears() {
    const rec = await this.store.loadTownProjects();
    const years = new Map<number, ByChar>();
    for (const c of rec.contributions) {
      const y = festProjectYear(this.fest, c.projectId);
      if (y === null || c.amount <= 0) continue;
      let by = years.get(y);
      if (!by) years.set(y, (by = new Map()));
      const prev = by.get(c.characterId)?.count ?? 0;
      by.set(c.characterId, { name: c.name, count: prev + c.amount });
    }
    return years;
  }

  /** 화면에 보여 줄 상태 (characterId가 있으면 내가 낸 수도) */
  message(characterId?: string): HarvestMessage {
    const f = this.fest;
    const day = this.today();
    if (!this.loaded || !isFestDay(f, day))
      return { active: false, total: 0, goal: f.goal, mine: 0, daysLeft: 0 };
    const by = this.years.get(festYear(day));
    return {
      active: true,
      total: sum(by),
      goal: f.goal,
      mine: characterId ? (by?.get(characterId)?.count ?? 0) : 0,
      daysLeft: festDaysLeft(f, day),
    };
  }

  /**
   * 내기 (축제 동안만). 메모리 합계를 바로 올리고, 저장할 기여를 돌려줌 —
   * 부르는 쪽이 가방에서 빼고 경제 저장과 한 트랜잭션으로 (실패하면 다음 경제 저장에 다시)
   */
  offer(
    characterId: string,
    name: string,
    count: number,
  ):
    | { ok: true; total: number; mine: number; contribution: ContributionSave }
    | { ok: false; reason: string } {
    const f = this.fest;
    if (!this.loaded) return { ok: false, reason: '잠시 뒤에 다시 내 주세요.' };
    const day = this.today();
    if (!isFestDay(f, day)) return { ok: false, reason: `지금은 ${f.name} 기간이 아니에요.` };
    const year = festYear(day);
    if (this.settled.has(year))
      return { ok: false, reason: `올해 ${f.name}${josa(f.name, '은')} 끝났어요.` };
    let by = this.years.get(year);
    if (!by) this.years.set(year, (by = new Map()));
    const before = sum(by);
    const mine = (by.get(characterId)?.count ?? 0) + count;
    by.set(characterId, { name, count: mine });
    const total = before + count;
    if (before < f.goal && total >= f.goal)
      this.social.broadcast(MESSAGE.notice, {
        text: this.texts.full(total),
        kind: 'town',
      } satisfies NoticeMessage);
    this.social.broadcast(MESSAGE[f.id], { ...this.message(), mine: 0 } satisfies HarvestMessage);
    return {
      ok: true,
      total,
      mine,
      contribution: { projectId: festProject(f, year), characterId, goalIndex: 0, add: count },
    };
  }

  /** 끝났는데 아직 편지를 안 보낸 축제 정산 (기록이 있는 모든 해, 한 번만) */
  async check(): Promise<void> {
    if (!this.loaded) return this.ensureLoaded();
    if (this.settling) return;
    this.settling = true;
    try {
      const day = this.today();
      const now = this.now();
      for (const y of [...this.years.keys()]) {
        if (this.settled.has(y) || day <= festEnd(this.fest, y)) continue;
        const ended = this.endedAt.get(y) ?? now;
        this.endedAt.set(y, ended);
        if (now - ended < FEST_SETTLE_DELAY_MS) continue;
        try {
          await this.settle(y);
        } catch (err) {
          console.error(`[${this.fest.id}] 정산 실패 (다음 확인 때 다시)`, err);
        }
      }
    } finally {
      this.settling = false;
    }
  }

  private async settle(year: number) {
    const f = this.fest;
    // 메모리가 아니라 DB에서: 저장에 성공한 기여만, 지워진 캐릭터는 빠짐 (편지 받는 사람이 없어 실패하지 않게)
    const by = (await this.readYears()).get(year);
    // 사람마다 비교 (한 사람 것이 두 번 저장돼도 다른 사람의 늦은 저장을 가리지 않게)
    if ([...(this.years.get(year) ?? [])].some(([id, v]) => v.count > (by?.get(id)?.count ?? 0))) {
      try {
        await this.store.setServerState('fest-probe', { at: this.now() });
      } catch (err) {
        // DB에 쓸 수 없는 동안은 기다린 시간으로 치지 않음
        this.lateAt.delete(year);
        throw err;
      }
      const late = this.lateAt.get(year) ?? this.now();
      this.lateAt.set(year, late);
      if (this.now() - late < FEST_LATE_MS) return;
    }
    if (!by?.size) {
      this.settled.add(year);
      return;
    }
    const total = sum(by);
    const reached = total >= f.goal;
    const reward = itemById(f.reward.itemId)?.name ?? f.reward.itemId;
    const mails: MailNew[] = [...by].map(([id, v]) => {
      const ok = festRewardOk(f, total, v.count);
      return {
        toCharacterId: id,
        fromCharacterId: 'system',
        fromName: f.name,
        text: this.texts.thanks(v.count, total, ok ? reward : null, reached),
        ...(ok ? { itemId: f.reward.itemId } : {}),
        quantity: ok ? f.reward.quantity : 0,
        gold: 0,
      };
    });
    // 축제 부탁 주민의 편지 (festStories.ts — 낸 사람 모두, 물건 없음)
    const from = residentById(FEST_ERRANDS[f.id].who);
    if (from)
      for (const id of by.keys())
        mails.push({
          toCharacterId: id,
          fromCharacterId: 'system',
          fromName: from.name,
          text: FEST_LETTERS[f.id],
          quantity: 0,
          gold: 0,
        });
    // 정산 키를 처음 넣은 트랜잭션에서만 편지 (다른 서버·응답 유실·재시작에도 한 번)
    const first = await this.store.claimServerState(festSettledKey(f, year), { total }, mails);
    this.settled.add(year);
    if (!first) return;
    this.social.broadcast(MESSAGE.notice, {
      text: this.texts.ended(total, reached),
      kind: 'town',
    } satisfies NoticeMessage);
  }
}
