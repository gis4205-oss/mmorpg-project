import { describe, expect, it } from 'vitest';
import {
  FLOWER_COLORS,
  cleanCollection,
  cleanPaint,
  crossOf,
  crossesAround,
  emptyCollection,
  flowerChoices,
  nextFlower,
  recordBloom,
  rollBloom,
} from '../src/index.ts';

describe('꽃 교배', () => {
  it('짝은 순서와 상관없음, 같은 색끼리는 없음', () => {
    expect(crossOf(1, 3)?.child).toBe(4);
    expect(crossOf(3, 1)?.child).toBe(4);
    expect(crossOf(1, 2)?.child).toBe(5);
    expect(crossOf(5, 4)?.child).toBe(6);
    expect(crossOf(3, 6)?.child).toBe(7);
    expect(crossOf(1, 1)).toBeNull();
    expect(crossOf(0, 1)).toBeNull();
  });

  it('둘레의 짝: 같은 결과는 한 번, 이미 그 색이면 뺌', () => {
    expect(crossesAround(1, [3, 3, 2]).map((c) => c.child)).toEqual([4, 5]);
    expect(crossesAround(4, [5]).map((c) => c.child)).toEqual([6]);
    expect(crossesAround(0, [1, 2, 3])).toEqual([]);
  });

  it('어려운 짝부터 하나만 굴림', () => {
    const crosses = crossesAround(3, [1, 6]);
    expect(rollBloom(crosses, () => 0)).toBe(7);
    // 하늘색(15%)은 안 되고 분홍(35%)만 되는 굴림
    const rolls = [0.2, 0.2];
    expect(rollBloom(crosses, () => rolls.shift()!)).toBe(4);
    expect(rollBloom(crosses, () => 0.99)).toBeNull();
  });

  it('고를 수 있는 색은 섞어 심기·기본 세 색 + 피워 본 색', () => {
    expect(flowerChoices(undefined)).toEqual([0, 1, 2, 3]);
    expect(flowerChoices({ 6: 1, 4: 1 })).toEqual([0, 1, 2, 3, 4, 6]);
    expect(nextFlower(3, undefined)).toBe(0);
    expect(nextFlower(3, { 4: 1 })).toBe(4);
    // 고를 수 없는 색에 있으면 처음부터
    expect(nextFlower(7, undefined)).toBe(0);
  });

  it('화단 색 정리 (꽃 화단만), 도감 기록은 새 색 처음만', () => {
    expect(cleanPaint('flower_bed', 7)).toBe(7);
    expect(cleanPaint('flower_bed', FLOWER_COLORS.length)).toBe(0);
    expect(cleanPaint('fence', 3)).toBe(0);
    const c = emptyCollection();
    expect(recordBloom(c, 2, 1)).toBe(false);
    expect(recordBloom(c, 5, 1)).toBe(true);
    expect(recordBloom(c, 5, 2)).toBe(false);
    expect(c.blooms).toEqual({ 5: 1 });
    expect(cleanCollection({ found: {}, blooms: { 5: 1, 2: 3, 99: 4, 6: 'x' } }).blooms).toEqual({
      5: 1,
    });
  });
});
