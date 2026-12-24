// 낚시 쉬엄쉬엄 (shared fishRest.ts): 처음엔 그대로, 오래 낚으면 차츰, 쉬거나 옮기면 돌아옴
import { describe, expect, it } from 'vitest';
import {
  FISH_REST_FREE,
  FISH_REST_MAX,
  FISH_REST_MS,
  fishRestCaught,
  fishRestDelay,
  fishRestNow,
  fishRestStage,
  waterOf,
  type FishRest,
} from '../src/index.ts';

/** 던지기·입질·미니게임·다시 던지기까지 평소 한 마리에 걸리는 시간 (ms) */
const CAST_MS = 8_500;

/** ms 동안 낚은 마리 수. waters: 돌아가며 낚는 물가 수, turn: 한 물가에서 낚는 마리 수, walk: 옮기는 시간 */
function fishFor(ms: number, waters = 1, turn = Infinity, walk = 60_000) {
  const rests: (FishRest | undefined)[] = Array.from({ length: waters }, () => undefined);
  let now = 0;
  let count = 0;
  let here = 0;
  let streak = 0;
  while (now < ms) {
    now += CAST_MS + fishRestDelay(fishRestNow(rests[here], now));
    rests[here] = fishRestCaught(rests[here], now);
    count++;
    if (++streak >= turn) {
      streak = 0;
      here = (here + 1) % waters;
      now += walk;
    }
  }
  return count;
}

const HOUR = 3_600_000;
const plain = (ms: number) => Math.ceil(ms / CAST_MS);

describe('낚시 쉬엄쉬엄', () => {
  it('30마리까지는 그대로, 그 뒤 한 마리마다 0.5초씩, 많아도 12초', () => {
    expect(fishRestDelay(0)).toBe(0);
    expect(fishRestDelay(FISH_REST_FREE)).toBe(0);
    expect(fishRestDelay(FISH_REST_FREE + 1)).toBe(500);
    expect(fishRestDelay(FISH_REST_MAX)).toBe(12_000);
    expect(fishRestDelay(999)).toBe(12_000);
  });

  it('30초에 한 마리 몫이 풀리고, 가장 많이 쌓여도 12분 쉬면 평소대로', () => {
    let r: FishRest | undefined;
    for (let i = 0; i < 200; i++) r = fishRestCaught(r, 1000);
    expect(r!.n).toBe(FISH_REST_MAX);
    expect(fishRestNow(r, 1000 + FISH_REST_MS)).toBe(FISH_REST_MAX - 1);
    expect(fishRestDelay(fishRestNow(r, 1000 + 12 * 60_000))).toBe(0);
    expect(fishRestNow(r, 1000 + HOUR)).toBe(0);
    // 시계가 뒤로 가도 더 쌓이지 않음
    expect(fishRestNow(r, 0)).toBe(FISH_REST_MAX);
  });

  it('5분은 평소와 똑같고, 한 물가에서만 여러 시간이면 절반 아래로 (막히지는 않음)', () => {
    expect(fishFor(5 * 60_000)).toBe(plain(5 * 60_000));
    const long = fishFor(5 * HOUR) / plain(5 * HOUR);
    expect(long).toBeGreaterThan(0.35);
    expect(long).toBeLessThan(0.5);
  });

  it('물가를 옮겨 다니면 한 곳에만 있는 것보다 많이 낚음', () => {
    expect(fishFor(3 * HOUR, 3, 30)).toBeGreaterThan(fishFor(3 * HOUR) * 1.3);
  });

  it('알림 단계와 물가 묶기 (선착장 끝은 바다)', () => {
    expect([0, 30, 31, 51, 52, 54].map(fishRestStage)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(waterOf('dock')).toBe('sea');
    expect(waterOf('pond')).toBe('pond');
  });
});
