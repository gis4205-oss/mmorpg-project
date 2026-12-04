import { describe, expect, it } from 'vitest';
import {
  CROPS,
  RECIPES,
  REQUESTS_PER_DAY,
  SEASONS,
  cleanRequestProgress,
  dailyRequests,
  itemById,
  requestCandidates,
  requestDay,
  nextRequestReset,
} from '../src/index.ts';

describe('주민 부탁', () => {
  it('계절마다 종류별로 부탁할 것이 있음, 희귀·비싼 것은 없음', () => {
    for (const season of SEASONS) {
      const c = requestCandidates(season);
      for (const kind of ['forage', 'fish', 'crop', 'food', 'repair'] as const)
        expect(c[kind].length, `${season} ${kind}`).toBeGreaterThan(0);
      for (const id of Object.values(c).flat()) {
        expect(itemById(id), id).toBeDefined();
        expect(itemById(id)!.sellPrice!).toBeLessThan(150);
      }
      for (const id of c.crop) expect(CROPS.find((x) => x.id === id)?.season).toBe(season);
    }
  });

  it('같은 사람·같은 날이면 같은 부탁, 3개가 서로 다름', () => {
    const a = dailyRequests('char-1', 10, 'summer');
    expect(a).toEqual(dailyRequests('char-1', 10, 'summer'));
    expect(a).toHaveLength(REQUESTS_PER_DAY);
    expect(new Set(a.map((r) => r.itemId)).size).toBe(REQUESTS_PER_DAY);
    expect(new Set(a.map((r) => r.kind)).size).toBe(REQUESTS_PER_DAY);
    // 다른 날·다른 사람은 대개 다름
    const other = [11, 12, 13].map((d) => JSON.stringify(dailyRequests('char-1', d, 'summer')));
    expect(other.some((o) => o !== JSON.stringify(a))).toBe(true);
    for (const r of a) {
      expect(r.quantity).toBeGreaterThanOrEqual(1);
      expect(r.reward).toBeGreaterThan(0);
    }
  });

  it('매일 한국 시간 오전 6시에 날짜가 바뀜 (실제 시각)', () => {
    // 2026-12-01 05:59 KST = 2026-11-30 20:59 UTC, 06:00 KST = 21:00 UTC
    const before = Date.UTC(2026, 10, 30, 20, 59);
    const at = Date.UTC(2026, 10, 30, 21, 0);
    expect(requestDay(at)).toBe(requestDay(before) + 1);
    expect(requestDay(at + 23 * 3_600_000)).toBe(requestDay(at));
    expect(nextRequestReset(before)).toBe(at);
    expect(nextRequestReset(at)).toBe(at + 86_400_000);
  });

  it('요리 부탁은 처음부터 만들 수 있고 재료를 이번 계절에 구할 수 있는 것만', () => {
    for (const season of SEASONS) {
      const c = requestCandidates(season);
      const have = new Set([...c.forage, ...c.fish, ...c.crop]);
      for (const id of c.food) {
        const r = RECIPES.find((x) => x.output.itemId === id)!;
        expect(r.level, id).toBe(1);
        expect(
          r.options.some((o) =>
            o.every((g) => (g.itemId ? have.has(g.itemId) : c.fish.length > 0)),
          ),
          `${season} ${id}`,
        ).toBe(true);
      }
    }
  });

  it('저장된 목록에서 아이템이 없어진 부탁을 빼도 들어준 번호가 밀리지 않음', () => {
    const list = dailyRequests('c', 4, 'spring');
    const gone = [{ ...list[0]!, itemId: 'no_such_item' }, list[1]!, list[2]!];
    // 원래 2번(세 번째)을 들어줌 → 정리 뒤에는 1번(두 번째)
    expect(cleanRequestProgress({ day: 4, list: gone, done: [2] })).toEqual({
      day: 4,
      list: [list[1], list[2]],
      done: [1],
    });
  });

  it('저장 값 정리: 목록이 없으면(예전 저장) 새로 정함, 이상한 번호는 버림', () => {
    expect(cleanRequestProgress(null)).toEqual({ day: -1, list: [], done: [] });
    expect(cleanRequestProgress({ day: 4, done: [0] })).toEqual({ day: -1, list: [], done: [] });
    const list = dailyRequests('c', 4, 'spring');
    expect(cleanRequestProgress({ day: 4, list, done: [0, 0, 2, 9, -1, 'x'] })).toEqual({
      day: 4,
      list,
      done: [0, 2],
    });
  });
});
