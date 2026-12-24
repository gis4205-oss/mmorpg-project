// 낚시 쉬엄쉬엄 (shared fishRest.ts): 누가 어느 물가에서 얼마나 이어 낚았는지. 맵을 옮기거나 나갔다 들어와도 이어지게
// 룸 밖(서버 하나)에 둠. 30분이면 다 풀리는 것이라 저장하지 않음 — 서버를 다시 켜면 사라짐
import {
  FISH_REST_FREE,
  fishRestCaught,
  fishRestNow,
  fishRestStage,
  type FishRest,
  type Water,
} from '@mmo/shared';

interface Entry extends FishRest {
  /** 마지막으로 알려 준 단계 (넉넉히 풀리면 0) */
  told: number;
}

/** 이보다 많이 쌓이면 다 풀린 것을 치움 */
const SWEEP_SIZE = 400;

export class FishRestBoard {
  private readonly rests = new Map<string, Entry>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** 지금 이 물가에 쌓인 마리 수 */
  of(characterId: string, water: Water): number {
    return fishRestNow(this.rests.get(`${characterId}|${water}`), this.now());
  }

  /** 한 마리 낚음 */
  caught(characterId: string, water: Water) {
    if (this.rests.size >= SWEEP_SIZE) this.sweep();
    const key = `${characterId}|${water}`;
    const old = this.rests.get(key);
    const next = fishRestCaught(old, this.now());
    // 넉넉히 쉬고 다시 쌓이면 또 알려 줌 (경계에서 오르내릴 때마다 알리지 않게 절반까지 풀려야)
    this.rests.set(key, { ...next, told: next.n <= FISH_REST_FREE / 2 ? 0 : (old?.told ?? 0) });
  }

  /** 던질 때 알려 줄 단계 (이미 알렸거나 평소면 0) */
  news(characterId: string, water: Water): 0 | 1 | 2 {
    const e = this.rests.get(`${characterId}|${water}`);
    if (!e) return 0;
    const stage = fishRestStage(fishRestNow(e, this.now()));
    if (stage <= e.told) return 0;
    e.told = stage;
    return stage;
  }

  private sweep() {
    const now = this.now();
    for (const [key, e] of this.rests) if (fishRestNow(e, now) === 0) this.rests.delete(key);
  }
}
