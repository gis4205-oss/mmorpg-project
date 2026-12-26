// 마을 요리 대회 순위·정산 (규칙 shared/src/cookoff.ts, 틀 contestBoard.ts). 기록은 요리를 낼 때 도감 JSON에 (rooms/features/cookoff.ts)
import {
  COOKOFF_GIFT,
  COOKOFF_HOST,
  COOKOFF_TROPHY,
  MESSAGE,
  cookoffDishes,
  cookoffEndedText,
  cookoffLetter,
  cookoffOn,
  cookoffOver,
  cookoffPrize,
  cookoffStartText,
  isCookoffDay,
  lastCookoffDay,
  type CookoffMessage,
} from '@mmo/shared';
import { ContestBoard, type ContestDef } from './contestBoard.ts';
import type { SocialHub } from './social.ts';
import type { CookoffRow, Store } from './store.ts';
import type { WorldClock } from './worldClock.ts';

export const cookoffSettledKey = (day: number) => `cookoff-settled:${day}`;

const DEF: ContestDef<CookoffRow> = {
  id: 'cookoff',
  host: COOKOFF_HOST,
  settledKey: cookoffSettledKey,
  isDay: isCookoffDay,
  isOn: cookoffOn,
  isOver: cookoffOver,
  lastDay: lastCookoffDay,
  rows: (store, day) => store.cookoffEntries(day),
  startText: cookoffStartText,
  endedText: cookoffEndedText,
  prize: cookoffPrize,
  trophy: COOKOFF_TROPHY,
  gift: COOKOFF_GIFT,
  letter: (e, n) => cookoffLetter(e.rank, n, e.score, e.dish, e.ok),
};

export class CookoffBoard extends ContestBoard<CookoffRow> {
  /** 오늘 나온 요리마다 낸 사람 (같은 요리면 새로움 점수가 줄어듦). 서버를 다시 켜면 저장된 기록으로 채움 */
  private dishes = new Map<string, Set<string>>();
  private dishDay = -1;
  private readonly filled: Promise<void>;

  constructor(store: Store, social: SocialHub, clock: WorldClock, now?: () => number) {
    super(DEF, store, social, clock, now);
    this.filled = this.fill().catch((err: unknown) =>
      console.error('[cookoff] 오늘 나온 요리를 읽지 못함', err),
    );
  }

  override async reload() {
    await Promise.all([super.reload(), this.fill()]);
  }

  private async fill() {
    const day = this.clock.today();
    if (!isCookoffDay(day)) return;
    for (const r of await this.store.cookoffEntries(day))
      for (const dish of cookoffDishes(r)) this.served(day, dish, r.characterId);
  }

  /** 다 채웠을 때 (시험에서) */
  get loaded() {
    return Promise.all([this.ready, this.filled]);
  }

  private whoServed(day: number, dish: string): Set<string> {
    if (this.dishDay !== day) {
      this.dishDay = day;
      this.dishes.clear();
    }
    let who = this.dishes.get(dish);
    if (!who) this.dishes.set(dish, (who = new Set()));
    return who;
  }

  /** 이 요리를 오늘 낸 다른 사람 수 */
  sameDish(day: number, dish: string, characterId: string): number {
    const who = this.whoServed(day, dish);
    return who.size - (who.has(characterId) ? 1 : 0);
  }

  served(day: number, dish: string, characterId: string) {
    this.whoServed(day, dish).add(characterId);
  }

  message(): CookoffMessage {
    return this.status();
  }

  protected tell() {
    this.social.broadcast(MESSAGE.cookoff, this.message());
  }
}
