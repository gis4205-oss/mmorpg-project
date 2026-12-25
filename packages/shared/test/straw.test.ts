// 다 자란 작물은 (농사 Lv7 전이면) 계절이 바뀌어도 짚을 덮고 기다림
import { describe, expect, it } from 'vitest';
import {
  BOOST_KINDS,
  DAYS_PER_SEASON,
  MEAL_BOOSTS,
  WALK_BOOST_PCT,
  WALK_SPEED,
  advanceFarm,
  dayLuck,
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
