import { describe, expect, it } from 'vitest';
import {
  VASE_FRESH_DAYS,
  cleanDecorLabel,
  encodeVaseBloom,
  houseWarmth,
  isFavVase,
  vaseBloom,
  vaseFresh,
  vaseColors,
  putInVase,
  favVaseLine,
  residentLineFor,
  RESIDENTS,
  FAV_FLOWERS,
  FAV_VASES,
  FAV_VASE_GIFTS,
  decorAllowed,
  flowerThanksDue,
  isDecorKind,
  itemById,
  type DecorKind,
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

describe('꽃 선물 답례', () => {
  it('좋아하는 꽃을 세 번 준 다음 날부터 한 번', () => {
    expect(flowerThanksDue(undefined, 10)).toBe(false);
    expect(flowerThanksDue({ favGifts: FAV_VASE_GIFTS - 1, bouquetDay: 5 }, 10)).toBe(false);
    expect(flowerThanksDue({ favGifts: FAV_VASE_GIFTS, bouquetDay: 10 }, 10)).toBe(false);
    expect(flowerThanksDue({ favGifts: FAV_VASE_GIFTS, bouquetDay: 9 }, 10)).toBe(true);
    expect(flowerThanksDue({ favGifts: 9, bouquetDay: 9, vaseSent: true }, 10)).toBe(false);
    // 세 번째 뒤에 또 줬으면 오늘 줬어도 (세 번째는 지난날) 답례는 늦추지 않음
    expect(flowerThanksDue({ favGifts: FAV_VASE_GIFTS + 1, bouquetDay: 10 }, 10)).toBe(true);
  });
  it('주민마다 좋아하는 꽃이 있고 꽃병은 팔 수 없는 꾸미기', () => {
    for (const [rid, v] of Object.entries(FAV_VASES)) {
      expect(FAV_FLOWERS[rid]).toBeDefined();
      const item = itemById(v.item)!;
      expect(item.kind).toBe('decor');
      expect(item.sellPrice).toBe(0);
      expect(isDecorKind(v.item)).toBe(true);
      expect(decorAllowed(v.item as DecorKind, 'house')).toBe(true);
      expect(decorAllowed(v.item as DecorKind, 'farm')).toBe(true);
    }
  });

  it('답례 꽃병에 꽂은 꽃: label "색:날짜", 일주일 싱싱, 잘못된 값은 없음', () => {
    expect(isFavVase('fav_vase_sky')).toBe(true);
    expect(isFavVase('fish_tank')).toBe(false);
    const b = vaseBloom('fav_vase_sky', '4:20');
    expect(b).toEqual({ color: 4, day: 20 });
    expect(encodeVaseBloom(b!)).toBe('4:20');
    expect(vaseBloom('fav_vase_sky', '0:20')).toBeUndefined();
    expect(vaseBloom('fav_vase_sky', '8:20')).toBeUndefined();
    expect(vaseBloom('fav_vase_sky', 'red')).toBeUndefined();
    expect(vaseBloom('chest', '4:20')).toBeUndefined();
    expect(vaseFresh(b, 20)).toBe(true);
    expect(vaseFresh(b, 20 + VASE_FRESH_DAYS - 1)).toBe(true);
    expect(vaseFresh(b, 20 + VASE_FRESH_DAYS)).toBe(false);
    expect(vaseFresh(b, 19)).toBe(false);
    expect(vaseFresh(undefined, 20)).toBe(false);
    expect(cleanDecorLabel('fav_vase_sky', '4:20')).toBe('4:20');
    expect(cleanDecorLabel('fav_vase_sky', '<b>')).toBe('');
    // 섞어 꽂은 두 색 "색+색:날짜" (같은 색 둘은 잘못된 값)
    const m = vaseBloom('fav_vase_sky', '4+7:20');
    expect(m).toEqual({ color: 4, mix: 7, day: 20 });
    expect(vaseColors(m!)).toEqual([4, 7]);
    expect(encodeVaseBloom(m!)).toBe('4+7:20');
    expect(vaseBloom('fav_vase_sky', '4+4:20')).toBeUndefined();
    expect(vaseBloom('fav_vase_sky', '4+9:20')).toBeUndefined();
    expect(cleanDecorLabel('fav_vase_sky', '4+7:20')).toBe('4+7:20');
  });
  it('꽃병에 꽂기: 싱싱한 한 색 곁에 섞고, 두 색이면 먼저 꽂은 색을 정리, 같은 색은 안 됨, 시들면 새로', () => {
    expect(putInVase(undefined, 1, 10)).toEqual({ bloom: { color: 1, day: 10 }, mixed: false });
    expect(putInVase({ color: 1, day: 10 }, 1, 12)).toEqual({
      problem: '같은 색 꽃이 아직 싱싱해요.',
    });
    expect(putInVase({ color: 1, day: 10 }, 7, 12)).toEqual({
      bloom: { color: 1, mix: 7, day: 12 },
      mixed: true,
    });
    expect(putInVase({ color: 1, mix: 7, day: 12 }, 7, 13)).toEqual({
      problem: '같은 색 꽃이 아직 싱싱해요.',
    });
    expect(putInVase({ color: 1, mix: 7, day: 12 }, 2, 13)).toEqual({
      bloom: { color: 7, mix: 2, day: 13 },
      mixed: true,
      dropped: 1,
    });
    // 시든 꽃: 같은 색이어도 새로 꽂음
    expect(putInVase({ color: 1, mix: 7, day: 1 }, 1, 1 + VASE_FRESH_DAYS)).toEqual({
      bloom: { color: 1, day: 1 + VASE_FRESH_DAYS },
      mixed: false,
      dropped: 1,
    });
  });
  it('주민은 내 꽃병에 좋아하는 색 꽃이 싱싱하면 이틀에 하루 그 이야기', () => {
    const bori = FAV_FLOWERS.bori!;
    const decor = [{ kind: 'fav_vase_white', label: `1+${bori.color}:10` }];
    expect(favVaseLine('bori', decor, 12)).toBe(bori.vase);
    expect(favVaseLine('bori', decor, 10 + VASE_FRESH_DAYS)).toBeUndefined();
    expect(favVaseLine('bori', [{ kind: 'fav_vase_white', label: '1:10' }], 12)).toBeUndefined();
    expect(favVaseLine('nobody', decor, 12)).toBeUndefined();
    const def = RESIDENTS.find((r) => r.id === 'bori')!;
    const ctx = {
      helpedToday: false,
      festivalActive: false,
      sameField: false,
      vaseTalk: bori.vase,
    };
    const lines = [0, 1, 2, 3].map((d) =>
      residentLineFor(def, undefined, d, 'spring', 'sunny', ctx),
    );
    expect(lines.filter((l) => l === bori.vase)).toHaveLength(2);
    for (const f of Object.values(FAV_FLOWERS)) expect(f.vase.length).toBeGreaterThan(10);
  });
  it('싱싱한 꽃을 꽂은 꽃병은 집 온기 초록으로도 셈 (시들면 안 셈)', () => {
    const vase = { kind: 'fav_vase_white', x: 3, y: 3, label: '1:10' };
    const fresh = houseWarmth([vase], 0, {}, 12);
    const wilted = houseWarmth([vase], 0, {}, 10 + VASE_FRESH_DAYS);
    const noDay = houseWarmth([vase], 0, {});
    expect(fresh.rooms[0]!.missing).not.toContain('green');
    expect(wilted.rooms[0]!.missing).toContain('green');
    expect(fresh.total).toBeGreaterThan(wilted.total);
    expect(noDay.total).toBe(wilted.total);
  });
});
