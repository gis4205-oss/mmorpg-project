// 비료 세 갈래(풍성·고운·빠른)와 반짝 작물 확률
import { describe, expect, it } from 'vitest';
import {
  CROPS,
  FERT,
  FERTILIZER_BONUS,
  advanceTile,
  cropById,
  fertOf,
  fertilize,
  harvestDoubleFor,
  isRipe,
  kingItems,
  kingYield,
  quickDays,
  starChanceFor,
  useToolOn,
  type FarmTileRecord,
} from '../src/index.ts';

const tilled = (extra: Partial<FarmTileRecord> = {}): FarmTileRecord => ({
  x: 1,
  y: 1,
  crop: null,
  growth: 0,
  wateredDay: -1,
  withered: false,
  day: 0,
  ...extra,
});
const sickle = (tile: FarmTileRecord) => {
  const r = useToolOn({
    tool: 'sickle',
    x: 1,
    y: 1,
    tile,
    tillable: true,
    waterSource: false,
    frozen: false,
    today: 5,
    season: 'spring',
    energy: 100,
    water: 0,
  });
  if (!r.ok) throw new Error(r.reason);
  return r;
};

describe('비료', () => {
  it('물건마다 갈래', () => {
    expect(
      ['fertilizer', 'fertilizer_fine', 'fertilizer_quick', 'stone', undefined].map(fertOf),
    ).toEqual([FERT.rich, FERT.fine, FERT.quick, 0, 0]);
  });

  it('갈아 둔 칸(작물이 있어도)에만, 두 번·시든 덩굴·스프링클러는 안 됨', () => {
    expect(fertilize(undefined).ok).toBe(false);
    expect(fertilize(tilled({ crop: 'potato', growth: 2 }))).toEqual({
      ok: true,
      tile: tilled({ crop: 'potato', growth: 2, fert: FERT.rich }),
    });
    expect(fertilize(tilled(), FERT.fine)).toMatchObject({ ok: true, tile: { fert: FERT.fine } });
    for (const f of [FERT.rich, FERT.fine, FERT.quick]) {
      expect(fertilize(tilled({ crop: 'potato', fert: FERT.rich }), f).ok).toBe(false);
      expect(fertilize(tilled({ withered: true }), f).ok).toBe(false);
      expect(fertilize(tilled({ sprinkler: true }), f).ok).toBe(false);
    }
  });

  it('빠른 비료: 심고 싹이 트기 전에만, 바로 거둘 수는 없음', () => {
    expect(fertilize(tilled(), FERT.quick).ok).toBe(false);
    expect(fertilize(tilled({ crop: 'potato', growth: 1 }), FERT.quick).ok).toBe(false);
    for (const c of CROPS) {
      const r = fertilize(tilled({ crop: c.id }), FERT.quick);
      if (!r.ok) throw new Error(r.reason);
      expect(r.tile.growth).toBe(quickDays(c.growDays));
      expect(isRipe(r.tile)).toBe(false);
    }
    expect([3, 5, 9, 10].map(quickDays)).toEqual([1, 1, 1, 2]);
  });

  it('2개 확률: 풍성 비료만, 다시 열리는 작물은 절반 (최대 100%)', () => {
    expect(harvestDoubleFor(0.05, FERT.rich)).toBeCloseTo(0.05 + FERTILIZER_BONUS);
    expect(harvestDoubleFor(0.05, FERT.rich, cropById('strawberry'))).toBeCloseTo(0.15);
    expect(harvestDoubleFor(0.05, FERT.fine)).toBe(0.05);
    expect(harvestDoubleFor(0.05, undefined)).toBe(0.05);
    expect(harvestDoubleFor(0.95, FERT.rich)).toBe(1);
  });

  it('반짝 확률: 농사 레벨 + 정성 + 고운 비료', () => {
    const potato = cropById('potato')!;
    expect(starChanceFor(1, { missed: 1 }, potato)).toBeCloseTo(0.03);
    expect(starChanceFor(10, { missed: 1 }, potato)).toBeCloseTo(0.12);
    expect(starChanceFor(10, {}, potato)).toBeCloseTo(0.17);
    expect(starChanceFor(10, { fert: FERT.fine }, potato)).toBeCloseTo(0.47);
    expect(starChanceFor(10, { fert: FERT.fine }, cropById('strawberry')!)).toBeCloseTo(0.32);
    expect(starChanceFor(10, { fert: FERT.rich }, potato)).toBeCloseTo(0.17);
  });

  it('물을 거른 날을 셈: 비·스프링클러는 준 것으로, 다 자란 뒤는 안 셈', () => {
    const t = tilled({ crop: 'potato' });
    expect(advanceTile(t, 2, () => 'sunny').missed).toBe(2);
    expect(advanceTile(t, 2, () => 'rain').missed ?? 0).toBe(0);
    expect(advanceTile(t, 2, () => 'sunny', true).missed ?? 0).toBe(0);
    expect(advanceTile({ ...t, growth: 5 }, 3, () => 'sunny').missed ?? 0).toBe(0);
  });

  it('한 번 거두는 작물은 수확하면 비료를 다 씀, 다시 열리는 작물은 시들 때까지', () => {
    const spinach = sickle(tilled({ crop: 'spinach', growth: 3, fert: FERT.fine, missed: 2 }));
    expect(spinach.harvested?.id).toBe('spinach');
    expect(spinach.tile).toMatchObject({ crop: null, fert: 0, missed: 0 });
    const berry = { crop: 'strawberry', growth: 7, missed: 1 };
    expect(sickle(tilled({ ...berry, fert: FERT.fine })).tile).toMatchObject({
      crop: 'strawberry',
      fert: FERT.fine,
      missed: 0,
    });
    // 빠른 비료는 첫 수확까지 (그 뒤에 다른 비료를 뿌릴 수 있게)
    expect(sickle(tilled({ ...berry, fert: FERT.quick })).tile).toMatchObject({ fert: 0 });
    const dead = { crop: 'strawberry', growth: 3, withered: true, fert: FERT.fine };
    expect(sickle(tilled(dead)).tile).toMatchObject({ crop: null, fert: 0 });
    // 한 번 거두는 작물이 시들면 아직 안 쓴 비료는 남음 (예전과 같음)
    expect(sickle(tilled({ ...dead, crop: 'potato' })).tile).toMatchObject({ fert: FERT.fine });
  });

  it('왕 작물: 비료 칸마다 하나 더, 고운 비료 칸마다 반짝 하나', () => {
    const row = [FERT.fine, FERT.rich, 0].map((fert, i) =>
      tilled({ x: i, crop: 'pumpkin', growth: 200 + i, fert }),
    );
    expect(kingYield(row)).toBe(10);
    expect(kingItems(row)).toEqual([
      { itemId: 'pumpkin', quantity: 9 },
      { itemId: 'pumpkin_star', quantity: 1 },
    ]);
  });
});
