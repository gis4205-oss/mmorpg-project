import { describe, expect, it } from 'vitest';
import {
  FURNITURE_PAINTS,
  canPaint,
  cleanPaint,
  itemById,
  nextPaint,
  sellerOf,
  shopStock,
} from '../src/index.ts';

describe('가구 칠하기', () => {
  it('집 안 가구만 칠함 (어항·바깥 꾸미기는 안 됨), 색은 차례로 돌아옴', () => {
    expect(canPaint('chair')).toBe(true);
    expect(canPaint('fish_tank')).toBe(false);
    expect(canPaint('fence')).toBe(false);
    let p = 0;
    const seen: number[] = [];
    for (let i = 0; i < FURNITURE_PAINTS.length; i++) seen.push((p = nextPaint(p)));
    expect(seen).toEqual([1, 2, 3, 4, 0]);
  });

  it('이상한 값·칠할 수 없는 것은 0', () => {
    expect(cleanPaint('chair', 3)).toBe(3);
    expect(cleanPaint('chair', FURNITURE_PAINTS.length)).toBe(0);
    expect(cleanPaint('chair', 1.5)).toBe(0);
    expect(cleanPaint('chair', '2')).toBe(0);
    expect(cleanPaint('fence', 2)).toBe(0);
  });

  it('칠 붓은 목공방에서 300G, 팔 수 없음', () => {
    const brush = itemById('paint_brush')!;
    expect(brush).toMatchObject({ kind: 'tool', brush: true, buyPrice: 300 });
    expect(brush.sellPrice).toBeUndefined();
    expect(sellerOf(brush)).toBe('carpenter');
    expect(shopStock('spring').some((i) => i.id === 'paint_brush')).toBe(true);
  });
});
