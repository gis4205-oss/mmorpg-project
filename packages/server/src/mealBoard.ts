// 음식 덤 (shared boosts.ts): 누가 무슨 덤을 언제까지 받는지. 맵을 옮기거나 나갔다 들어와도 이어지게
// 룸 밖(서버 하나)에 둠. 20분짜리 작은 덤이라 저장하지 않음 — 서버를 다시 켜면 사라짐
import { MEAL_BOOST_MS, type BoostKind } from '@mmo/shared';

export interface Meal {
  itemId: string;
  kind: BoostKind;
  /** 끝나는 시각 (ms) */
  until: number;
}

/** 이보다 많이 쌓이면 끝난 것을 치움 */
const SWEEP_SIZE = 200;

export class MealBoard {
  private readonly meals = new Map<string, Meal>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** 먹음: 앞의 덤은 새것으로 바뀜 */
  eat(characterId: string, itemId: string, kind: BoostKind, ms = MEAL_BOOST_MS): Meal {
    if (this.meals.size >= SWEEP_SIZE) this.sweep();
    const meal = { itemId, kind, until: this.now() + ms };
    this.meals.set(characterId, meal);
    return meal;
  }

  /** 지금 받는 덤 (끝났으면 null) */
  of(characterId: string): Meal | null {
    const meal = this.meals.get(characterId);
    if (!meal) return null;
    if (meal.until > this.now()) return meal;
    this.meals.delete(characterId);
    return null;
  }

  /** 남은 시간 (ms) */
  left(meal: Meal): number {
    return Math.max(0, meal.until - this.now());
  }

  private sweep() {
    const now = this.now();
    for (const [id, m] of this.meals) if (m.until <= now) this.meals.delete(id);
  }
}
