// 가을 수확제 보관 (shared/src/harvest.ts): 낸 수는 마을 의뢰 기여(Contribution)와 같은 표에 의뢰 id `harvest-<해>`로.
// 가방에서 빠진 작물과 기여가 한 트랜잭션으로 저장됨 (rooms/features/harvest.ts — 마을 의뢰와 같은 방식).
// 30초마다 확인해서 끝난 수확제는 DB에서 다시 읽어 편지를 보냄. 정산 키 `harvest-settled:<해>`를 처음 넣은 트랜잭션만 편지 (한 번만)
import {
  HARVEST_GOAL,
  HARVEST_MIN,
  HARVEST_REWARD,
  MESSAGE,
  harvestDaysLeft,
  harvestEnd,
  harvestProject,
  harvestProjectYear,
  harvestRewardOk,
  harvestYear,
  isHarvestDay,
  itemById,
  type HarvestMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { SocialHub } from './social.ts';
import type { ContributionSave, MailNew, Store } from './store.ts';

export const harvestSettledKey = (year: number) => `harvest-settled:${year}`;
/** 수확제가 끝나고 이만큼 지나서 정산 (마지막 날 늦게 낸 것의 저장·재시도가 끝나도록) */
export const HARVEST_SETTLE_DELAY_MS = 60_000;

type ByChar = Map<string, { name: string; count: number }>;

const sum = (by: ByChar | undefined) => [...(by?.values() ?? [])].reduce((a, b) => a + b.count, 0);

export class HarvestBoard {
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
  readonly ready: Promise<void>;

  constructor(
    private store: Store,
    private social: SocialHub,
    private today: () => number,
    private now: () => number = Date.now,
  ) {
    this.ready = this.ensureLoaded();
  }

  /** 불러오기 (실패하면 30초마다 확인할 때 다시) */
  private ensureLoaded(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    this.loading ??= this.load()
      .catch((err: unknown) => {
        console.error('[harvest] 수확제 기록을 불러오지 못함 (다음 확인 때 다시)', err);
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
      if (await this.store.getServerState(harvestSettledKey(y))) this.settled.add(y);
    this.years = years;
    this.loaded = true;
  }

  /** DB에 저장된 기여만 (지워진 캐릭터는 함께 지워져 빠짐) */
  private async readYears() {
    const rec = await this.store.loadTownProjects();
    const years = new Map<number, ByChar>();
    for (const c of rec.contributions) {
      const y = harvestProjectYear(c.projectId);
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
    const day = this.today();
    if (!this.loaded || !isHarvestDay(day))
      return { active: false, total: 0, goal: HARVEST_GOAL, mine: 0, daysLeft: 0 };
    const by = this.years.get(harvestYear(day));
    return {
      active: true,
      total: sum(by),
      goal: HARVEST_GOAL,
      mine: characterId ? (by?.get(characterId)?.count ?? 0) : 0,
      daysLeft: harvestDaysLeft(day),
    };
  }

  /**
   * 바구니에 내기 (수확제 동안만). 메모리 합계를 바로 올리고, 저장할 기여를 돌려줌 —
   * 부르는 쪽이 가방에서 빼고 경제 저장과 한 트랜잭션으로 (실패하면 다음 경제 저장에 다시)
   */
  offer(
    characterId: string,
    name: string,
    count: number,
  ):
    | { ok: true; total: number; mine: number; contribution: ContributionSave }
    | { ok: false; reason: string } {
    if (!this.loaded) return { ok: false, reason: '잠시 뒤에 다시 내 주세요.' };
    const day = this.today();
    if (!isHarvestDay(day)) return { ok: false, reason: '지금은 수확제 기간이 아니에요.' };
    const year = harvestYear(day);
    if (this.settled.has(year)) return { ok: false, reason: '올해 수확제는 끝났어요.' };
    let by = this.years.get(year);
    if (!by) this.years.set(year, (by = new Map()));
    const before = sum(by);
    const mine = (by.get(characterId)?.count ?? 0) + count;
    by.set(characterId, { name, count: mine });
    const total = before + count;
    if (before < HARVEST_GOAL && total >= HARVEST_GOAL)
      this.social.broadcast(MESSAGE.notice, {
        text: `🎃 수확 바구니가 가득 찼어요! (${total}/${HARVEST_GOAL}) 가을 작물을 ${HARVEST_MIN}개 넘게 낸 사람은 수확제가 끝나면 기념품을 받아요.`,
        kind: 'town',
      } satisfies NoticeMessage);
    this.social.broadcast(MESSAGE.harvest, { ...this.message(), mine: 0 } satisfies HarvestMessage);
    return {
      ok: true,
      total,
      mine,
      contribution: { projectId: harvestProject(year), characterId, goalIndex: 0, add: count },
    };
  }

  /** 끝났는데 아직 편지를 안 보낸 수확제 정산 (기록이 있는 모든 해, 한 번만) */
  async check(): Promise<void> {
    if (!this.loaded) return this.ensureLoaded();
    if (this.settling) return;
    this.settling = true;
    try {
      const day = this.today();
      const now = this.now();
      for (const y of [...this.years.keys()]) {
        if (this.settled.has(y) || day <= harvestEnd(y)) continue;
        const ended = this.endedAt.get(y) ?? now;
        this.endedAt.set(y, ended);
        if (now - ended < HARVEST_SETTLE_DELAY_MS) continue;
        try {
          await this.settle(y);
        } catch (err) {
          console.error('[harvest] 정산 실패 (다음 확인 때 다시)', err);
        }
      }
    } finally {
      this.settling = false;
    }
  }

  private async settle(year: number) {
    // 메모리가 아니라 DB에서: 저장에 성공한 기여만, 지워진 캐릭터는 빠짐 (편지 받는 사람이 없어 실패하지 않게)
    const by = (await this.readYears()).get(year);
    if (!by?.size) {
      this.settled.add(year);
      return;
    }
    const total = sum(by);
    const reward = itemById(HARVEST_REWARD.itemId)?.name ?? HARVEST_REWARD.itemId;
    const mails: MailNew[] = [...by].map(([id, v]) => {
      const ok = harvestRewardOk(total, v.count);
      return {
        toCharacterId: id,
        fromCharacterId: 'system',
        fromName: '가을 수확제',
        text: ok
          ? `올해 수확제에 가을 작물 ${v.count}개를 내 줘서 고마워요. 마을 바구니가 가득 찼어요 (${total}개)! 기념으로 ${reward}를 보내요.`
          : total >= HARVEST_GOAL
            ? `올해 수확제에 가을 작물 ${v.count}개를 내 줘서 고마워요. 마을 바구니가 가득 찼어요 (${total}개). 기념품은 ${HARVEST_MIN}개부터예요. 내년에도 함께해요!`
            : `올해 수확제에 가을 작물 ${v.count}개를 내 줘서 고마워요. 바구니는 ${total}/${HARVEST_GOAL}개까지 찼어요. 내년에는 꼭 채워 봐요!`,
        ...(ok ? { itemId: HARVEST_REWARD.itemId } : {}),
        quantity: ok ? HARVEST_REWARD.quantity : 0,
        gold: 0,
      };
    });
    // 정산 키를 처음 넣은 트랜잭션에서만 편지 (다른 서버·응답 유실·재시작에도 한 번)
    const first = await this.store.claimServerState(harvestSettledKey(year), { total }, mails);
    this.settled.add(year);
    if (!first) return;
    this.social.broadcast(MESSAGE.notice, {
      text:
        total >= HARVEST_GOAL
          ? `🎃 가을 수확제가 끝났어요! 바구니 ${total}개 — 함께한 사람들에게 편지를 보냈어요.`
          : `🎃 가을 수확제가 끝났어요. 바구니는 ${total}/${HARVEST_GOAL}개. 함께한 사람들에게 편지를 보냈어요.`,
      kind: 'town',
    } satisfies NoticeMessage);
  }
}
