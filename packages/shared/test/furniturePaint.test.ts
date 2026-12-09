import { describe, expect, it } from 'vitest';
import {
  FURNITURE_PAINTS,
  canPaint,
  cleanCollection,
  emptyCollection,
  recordPaint,
  allPaintsTried,
  PAINT_BOOK_STYLE,
  PAINT_TITLE,
  playerTitle,
  emptySkills,
  houseStyleById,
  styleRewardLabel,
  applyHouseStyle,
  emptyHouseStyle,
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
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 0]);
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

  it('칠해 본 색을 모두 모으면 칠 견본 벽지·칭호 (다른 칭호가 먼저)', () => {
    const all = Object.fromEntries(FURNITURE_PAINTS.slice(1).map((_, i) => [String(i + 1), 1]));
    expect(allPaintsTried(undefined)).toBe(false);
    const six = { ...all };
    delete six['7'];
    expect(allPaintsTried(six)).toBe(false);
    expect(allPaintsTried(all)).toBe(true);
    expect(playerTitle(emptySkills(), undefined, undefined, all)).toBe(PAINT_TITLE);
    expect(playerTitle(emptySkills(), undefined, undefined, { '1': 1 })).toBe('');
    const swatch = houseStyleById(PAINT_BOOK_STYLE)!;
    expect(styleRewardLabel(swatch)).toBe('칠해 본 색 7가지');
    expect(applyHouseStyle(emptyHouseStyle(), PAINT_BOOK_STYLE, 99_999)).toEqual({
      ok: false,
      error: '칠해 본 색 7가지를 모으면 받아요.',
    });
  });

  it('처음 칠해 본 색은 도감에 한 번 (본래 색·모르는 번호는 안 됨), 읽을 때 이상한 값은 버림', () => {
    const c = emptyCollection();
    expect(recordPaint(c, 0, 1)).toBe(false);
    expect(recordPaint(c, FURNITURE_PAINTS.length, 1)).toBe(false);
    expect(recordPaint(c, 5, 100)).toBe(true);
    expect(recordPaint(c, 5, 200)).toBe(false);
    expect(c.paints).toEqual({ '5': 100 });
    expect(
      cleanCollection({ ...c, paints: { '5': 100, '0': 1, '99': 1, '3': 'x' } }).paints,
    ).toEqual({
      '5': 100,
    });
  });
});
