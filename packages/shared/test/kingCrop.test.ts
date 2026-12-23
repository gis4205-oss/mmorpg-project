import { describe, expect, it } from 'vitest';
import {
  CROPS,
  DAYS_PER_SEASON,
  KING_CROPS,
  KING_DAY_MAX,
  KING_FARM_MAX,
  KING_GROWTH,
  KING_TITLE,
  advanceFarm,
  cleanCollection,
  cropById,
  cropStage,
  emptySkills,
  harvestKing,
  isRipe,
  kingRow,
  kingYield,
  kingsDone,
  playerTitle,
  rollKing,
  tileKey,
  type FarmTileRecord,
  type Weather,
} from '../src/index.ts';

const sunny = (): Weather => 'sunny';
const tile = (x: number, y: number, over: Partial<FarmTileRecord> = {}): FarmTileRecord => ({
  x,
  y,
  crop: 'pumpkin',
  growth: 10,
  wateredDay: -1,
  withered: false,
  day: 60,
  ...over,
});
const farm = (...t: FarmTileRecord[]) => new Map(t.map((r) => [tileKey(r.x, r.y), r]));
const row = (y: number, n = 3, over: Partial<FarmTileRecord> = {}) =>
  Array.from({ length: n }, (_, i) => tile(10 + i, y, over));
const kingsIn = (m: Map<string, FarmTileRecord>) =>
  [...m.values()].filter((t) => t.growth === KING_GROWTH).length;
/** 왕 작물이 생기는 (주인, 날) 찾기 */
const lucky = (m: Map<string, FarmTileRecord>, day: number) => {
  for (let i = 0; i < 20000; i++) if (rollKing(m, day, `o${i}`)) return `o${i}`;
  throw new Error('안 나옴');
};

describe('왕 작물', () => {
  it('계절마다 하나 이상, 모두 한 번 거두는 작물이고 growth가 겹치지 않음', () => {
    const seasons = new Set(Object.keys(KING_CROPS).map((id) => cropById(id)!.season));
    expect(seasons.size).toBe(4);
    for (const id of Object.keys(KING_CROPS)) expect(cropById(id)!.regrowDays).toBe(0);
    expect(Math.max(...CROPS.map((c) => c.growDays))).toBeLessThan(KING_GROWTH);
  });

  it('가로로 나란한 다 자란 같은 작물 셋에서만', () => {
    const never = [
      row(5, 2),
      [tile(10, 5), tile(10, 6), tile(10, 7)],
      [tile(10, 5), tile(11, 5), tile(12, 5, { growth: 9 })],
      [tile(10, 5), tile(11, 5), tile(12, 5, { withered: true })],
      [tile(10, 5), tile(11, 5), tile(12, 5, { crop: 'sweet_potato' })],
      row(5, 3, { crop: 'carrot' }),
    ];
    for (const t of never)
      for (let d = 0; d < 1500; d++) expect(rollKing(farm(...t), d, 'a')).toBeNull();
    const m = farm(...row(5));
    expect(rollKing(m, 61, lucky(m, 61))!.map((t) => t.x)).toEqual([10, 11, 12]);
  });

  it('확률: 세 칸 1%, 비료 세 칸이면 4%, 넓은 밭도 하루 25%까지', () => {
    const rate = (m: Map<string, FarmTileRecord>) => {
      let n = 0;
      for (let d = 0; d < 20000; d++) if (rollKing(m, d, 'owner')) n++;
      return n / 20000;
    };
    expect(rate(farm(...row(5)))).toBeCloseTo(0.01, 2);
    expect(rate(farm(...row(5, 3, { fertilized: true })))).toBeCloseTo(0.04, 1);
    const wide = farm(...Array.from({ length: 8 }, (_, y) => row(y, 10)).flat());
    expect(Math.abs(rate(wide) - KING_DAY_MAX)).toBeLessThan(0.02);
  });

  it('아침에 합쳐지고, 물·날씨와 상관없이 그대로 있다가 계절이 바뀌면 시듦', () => {
    const m = farm(...row(5));
    const seed = lucky(m, 61);
    const next = advanceFarm(m, 61, sunny, seed);
    const king = kingRow(next, 11, 5)!;
    expect(king.map((t) => t.growth)).toEqual([200, 201, 202]);
    expect(king.every((t) => isRipe(t) && cropStage(t) === 3 && t.day === 61)).toBe(true);
    expect(kingRow(next, 13, 5)).toBeNull();
    const later = advanceFarm(next, 83, sunny, seed);
    expect(kingRow(later, 10, 5)).not.toBeNull();
    const winter = advanceFarm(next, DAYS_PER_SEASON * 3, sunny, seed);
    expect([...winter.values()].every((t) => t.withered)).toBe(true);
    expect(kingRow(winter, 10, 5)).toBeNull();
  });

  it('한꺼번에 지나든 하루씩 지나든, 칸 차례가 달라도 결과가 같음', () => {
    const tiles = Array.from({ length: 6 }, (_, y) => row(y, 9, { growth: 7 })).flat();
    const wet = (): Weather => 'rain';
    for (const seed of ['a', 'b', 'c', 'd']) {
      const once = advanceFarm(farm(...tiles), 80, wet, seed);
      let step = farm(...[...tiles].reverse());
      for (let d = 61; d <= 80; d++) step = advanceFarm(step, d, wet, seed);
      for (const [k, t] of once) expect(step.get(k)).toEqual(t);
      expect(kingsIn(once)).toBeGreaterThan(0);
      expect(kingsIn(once)).toBeLessThanOrEqual(KING_FARM_MAX);
    }
    // 같은 날이면 아무것도 안 바뀜 (다시 들어와도 다시 굴리지 않음)
    const m = farm(...tiles);
    for (const [k, t] of advanceFarm(m, 60, wet, 'a')) expect(t).toBe(m.get(k));
  });

  it('거두기: 8개에 비료 칸마다 +1, 세 칸 모두 빈 땅', () => {
    const m = farm(...row(5).map((t, i) => ({ ...t, growth: 200 + i, fertilized: i === 1 })));
    const r = kingRow(m, 12, 5)!;
    expect(kingYield(r)).toBe(9);
    for (const t of harvestKing(r))
      expect(t).toMatchObject({ crop: null, growth: 0, fertilized: false });
    // 한 칸이 없어지면 왕 작물이 아니라 그냥 다 자란 작물
    m.delete(tileKey(11, 5));
    expect(kingRow(m, 10, 5)).toBeNull();
    expect(isRipe(m.get(tileKey(10, 5))!)).toBe(true);
    // 표시가 일부만 남아도 다시 뽑힐 수 있음
    const left = farm(tile(10, 5, { growth: KING_GROWTH }), tile(11, 5), tile(12, 5));
    expect(rollKing(left, 61, lucky(left, 61))).toHaveLength(3);
  });

  it('기록과 칭호', () => {
    const all = Object.fromEntries(Object.keys(KING_CROPS).map((id) => [id, 1]));
    expect(cleanCollection({ found: {}, kings: { ...all, carrot: 3, potato: 2 } }).kings).toEqual({
      ...all,
      potato: 2,
    });
    expect(cleanCollection({ found: {}, kings: { pumpkin: -1 } }).kings).toBeUndefined();
    expect(kingsDone(all)).toBe(true);
    expect(kingsDone({ potato: 5 })).toBe(false);
    const none = Array<undefined>(13).fill(undefined) as [];
    expect(playerTitle(emptySkills(), ...none, all)).toBe(KING_TITLE);
  });
});
