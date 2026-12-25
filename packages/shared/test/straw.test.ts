// 다 자란 작물은 (농사 Lv7 전이면) 계절이 바뀌어도 짚을 덮고 기다림
import { describe, expect, it } from 'vitest';
import {
  BOOST_KINDS,
  DAYS_PER_SEASON,
  KING_FARM_MAX,
  KING_GROWTH,
  MEAL_BOOSTS,
  WALK_BOOST_PCT,
  WALK_SPEED,
  advanceFarm,
  dayLuck,
  rollKing,
  strawed,
  tileKey,
  useToolOn,
  walkSpeedFor,
  type FarmTileRecord,
} from '../src/index.ts';

const sunny = () => 'sunny' as const;
const last = DAYS_PER_SEASON - 1; // 봄 마지막 날 (0일부터)
const tile = (x: number, over: Partial<FarmTileRecord> = {}): FarmTileRecord => ({
  x,
  y: 0,
  crop: 'potato',
  growth: 5,
  wateredDay: -1,
  withered: false,
  day: last,
  ...over,
});
const farm = (tiles: FarmTileRecord[]) => new Map(tiles.map((t) => [tileKey(t.x, t.y), t]));

describe('계절이 바뀐 밭', () => {
  it('다 자란 것만 기다리고 덜 자란 것은 시듦', () => {
    const f = farm([tile(0), tile(1, { growth: 2 })]);
    const next = advanceFarm(f, last + 5, sunny, 'a', undefined, true);
    expect(next.get('0,0')).toMatchObject({ withered: false, growth: 5 });
    expect(strawed(next.get('0,0')!, last + 5)).toBe(true);
    expect(next.get('1,0')!.withered).toBe(true);
    expect(strawed(next.get('1,0')!, last + 5)).toBe(false);
    // 농사 Lv7부터는 예전 그대로
    expect(advanceFarm(f, last + 5, sunny, 'a').get('0,0')!.withered).toBe(true);
  });

  it('이미 짚을 덮은 칸은 농사 Lv7이 되어도 그대로', () => {
    const next = advanceFarm(farm([tile(0)]), last + 1, sunny, 'a', undefined, true);
    expect(advanceFarm(next, last + 9, sunny, 'a').get('0,0')!.withered).toBe(false);
  });

  it('오래 비웠다가 한 번에 셈해도 날마다 셈한 것과 같음 (이웃이 물을 준 밭)', () => {
    const start = farm([{ ...tile(0), growth: 0, day: last - 20 }]);
    const tend = () => ({ farmingLevel: 1, keys: new Set<string>(), away: last - 20 });
    let daily = new Map(start);
    for (let d = last - 19; d <= last + 90; d++)
      daily = advanceFarm(daily, d, sunny, 'a', tend(), true);
    const once = advanceFarm(start, last + 90, sunny, 'a', tend(), true);
    expect(once.get('0,0')).toMatchObject({ withered: false });
    expect(once).toEqual(daily);
  });

  it('짚을 덮은 왕 작물도 한 밭의 왕 작물 수에 듦', () => {
    const king = (y: number, crop: string) =>
      [0, 1, 2].map((i) => tile(i, { y, crop, growth: KING_GROWTH + i }));
    const ripe = [0, 1, 2].map((i) => tile(i, { y: 9, crop: 'watermelon', growth: 20 }));
    const day = last + 11; // 여름
    const grown = (kings: number) =>
      Array.from({ length: 400 }, (_, i) =>
        rollKing(
          farm([...Array.from({ length: kings }, (_, y) => king(y, 'potato')).flat(), ...ripe]),
          day,
          `s${i}`,
          (t) => strawed(t, day),
        ),
      ).filter(Boolean);
    expect(grown(KING_FARM_MAX)).toHaveLength(0);
    const some = grown(KING_FARM_MAX - 1);
    expect(some.length).toBeGreaterThan(0);
    // 새로 뽑히는 것은 제철 작물만
    expect(some.every((r) => r![0]!.crop === 'watermelon')).toBe(true);
  });

  it('제철에는 짚이 아님', () => expect(strawed(tile(0), last)).toBe(false));

  it('마지막 날 물을 먹고 막 다 자란 것도 기다림', () => {
    const f = farm([tile(0, { growth: 4, wateredDay: last })]);
    expect(advanceFarm(f, last + 1, sunny, 'a', undefined, true).get('0,0')).toMatchObject({
      growth: 5,
      withered: false,
    });
  });

  it('다시 자라는 작물은 거두고 나면 다음 날 시듦', () => {
    const f = farm([tile(0, { crop: 'strawberry', growth: 99 })]);
    const kept = advanceFarm(f, last + 1, sunny, 'a', undefined, true).get('0,0')!;
    const cut = useToolOn({
      tool: 'sickle',
      x: 0,
      y: 0,
      tile: kept,
      tillable: true,
      waterSource: false,
      today: last + 1,
      season: 'summer',
      energy: 100,
      water: 0,
    });
    if (!cut.ok || !cut.tile) throw new Error('거두지 못함');
    expect(cut.harvested?.id).toBe('strawberry');
    const after = advanceFarm(farm([cut.tile]), last + 2, sunny, 'a', undefined, true);
    expect(after.get('0,0')!.withered).toBe(true);
  });

  it('지난 계절 작물은 왕 작물이 되지 않음', () => {
    const autumn = 2 * DAYS_PER_SEASON;
    // 가을이면 언젠가 나오고, 겨울이면 한 번도 안 나옴
    const hit = (day: number) =>
      Array.from({ length: 300 }, (_, i) => i).some((i) => {
        const row = farm(
          [0, 1, 2].map((x) => tile(x, { crop: 'pumpkin', growth: 99, fert: 1, day })),
        );
        const next = advanceFarm(row, day + 1, sunny, `s${i}`, undefined, true);
        return next.get('0,0')!.growth !== 99;
      });
    expect(hit(autumn)).toBe(true);
    expect(hit(autumn + DAYS_PER_SEASON)).toBe(false);
  });
});

describe('걸음 덤', () => {
  it('속도는 % 만큼, 지친 걸음에도', () => {
    expect(walkSpeedFor(10)).toBe(WALK_SPEED);
    expect(walkSpeedFor(10, WALK_BOOST_PCT)).toBeCloseTo(WALK_SPEED * 1.15, 9);
    expect(walkSpeedFor(0, WALK_BOOST_PCT)).toBeCloseTo(walkSpeedFor(0) * 1.15, 9);
  });

  it('마실 것 일곱 가지, 다른 덤도 넉넉히 남음, 오늘의 운에는 없음', () => {
    const count = (k: string) => Object.values(MEAL_BOOSTS).filter((v) => v === k).length;
    expect(count('walking')).toBe(7);
    for (const k of BOOST_KINDS) expect(count(k)).toBeGreaterThanOrEqual(7);
    for (let d = 0; d < 40; d++) expect(dayLuck(d).id).not.toBe('walking');
  });
});
