// 서버 전체의 오늘 시세 (shared market.ts). 씨앗은 서버만 앎 — ServerState 'market-seed'에 한 번 넣고 계속 씀
import { randomBytes } from 'node:crypto';
import { marketDay, marketDayStart, marketPicks, toGameTime, type MarketPick } from '@mmo/shared';
import type { Store } from './store.ts';
import type { WorldClock } from './worldClock.ts';

const SEED_KEY = 'market-seed';

export class MarketBoard {
  private seed: string | null = null;
  private loading: Promise<void> | null = null;
  /** load를 한 번이라도 불렀음 (실패했으면 picks가 다시 해 봄 — 부르지 않은 테스트 서버는 시세 없음) */
  private wanted = false;
  private cache = new Map<number, MarketPick[]>();
  /** 씨앗을 읽은 횟수 (0이면 아직 — 룸이 늘어난 것을 보고 시세를 다시 보냄) */
  ready = 0;

  constructor(
    private store: Store,
    private clock: WorldClock,
  ) {}

  /** 서버가 켜질 때 (그리고 처음 쓸 때) 씨앗을 읽음. 없으면 새로 넣음 (여러 서버가 겹쳐도 하나만) */
  load(): Promise<void> {
    this.wanted = true;
    this.loading ??= (async () => {
      await this.store.claimServerState(SEED_KEY, { seed: randomBytes(16).toString('hex') });
      const v = (await this.store.getServerState(SEED_KEY)) as { seed?: unknown } | null;
      this.seed = typeof v?.seed === 'string' ? v.seed : null;
      if (this.seed) this.ready++;
    })().catch((e) => {
      this.loading = null;
      throw e;
    });
    return this.loading;
  }

  private lastRetry = 0;
  /** 매 틱(룸): 씨앗 읽기가 실패해 있으면 10초마다 다시 (팔기 전에 시세가 준비되게 — 읽히면 룸이 시세를 다시 보냄) */
  retry(now = Date.now()) {
    if (this.seed || !this.wanted || this.loading || now - this.lastRetry < 10_000) return;
    this.lastRetry = now;
    void this.load().catch((err) => console.error('[market] 씨앗을 읽지 못함', err));
  }

  /** 지금 시세 날 (서버 시계 — 운영자가 시간을 앞당기면 같이) */
  day(): number {
    return marketDay(this.clock.now());
  }

  /** 그날의 귀한 것 셋. 씨앗을 아직 못 읽었으면 빈 목록 (기준가로만 팔림 — 읽기를 다시 해 봄) */
  picks(day = this.day()): MarketPick[] {
    if (!this.seed) {
      if (this.wanted)
        void this.load().catch((err) => console.error('[market] 씨앗을 읽지 못함', err));
      return [];
    }
    let p = this.cache.get(day);
    if (!p) {
      const seasonOf = (d: number) => toGameTime(marketDayStart(d), this.clock.epochMs).season;
      p = marketPicks(this.seed, day, seasonOf);
      if (this.cache.size > 8) this.cache.clear();
      this.cache.set(day, p);
    }
    return p;
  }
}
