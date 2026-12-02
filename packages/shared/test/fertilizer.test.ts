// 비료: 갈아 둔 칸에 뿌리면 수확 때 2개 나올 확률 +20%, 수확하면 다 씀
import { describe, expect, it } from 'vitest';
import {
  FERTILIZER_BONUS,
  fertilize,
  harvestDoubleFor,
  shopStock,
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

describe('비료', () => {
  it('잡화점에서 30G', () => {
    expect(shopStock('spring').find((i) => i.id === 'fertilizer')?.buyPrice).toBe(30);
  });

  it('갈아 둔 칸(작물이 있어도)에만, 두 번·시든 덩굴·스프링클러는 안 됨', () => {
    expect(fertilize(undefined).ok).toBe(false);
    expect(fertilize(tilled({ crop: 'potato', growth: 2 }))).toEqual({
      ok: true,
      tile: tilled({ crop: 'potato', growth: 2, fertilized: true }),
    });
    expect(fertilize(tilled({ fertilized: true })).ok).toBe(false);
    expect(fertilize(tilled({ withered: true })).ok).toBe(false);
    expect(fertilize(tilled({ sprinkler: true })).ok).toBe(false);
  });

  it('확률: 숙련도 확률 + 20% (최대 100%)', () => {
    expect(harvestDoubleFor(0.05, true)).toBeCloseTo(0.05 + FERTILIZER_BONUS);
    expect(harvestDoubleFor(0.05, false)).toBe(0.05);
    expect(harvestDoubleFor(0.95, true)).toBe(1);
  });

  it('수확하면 비료를 다 씀', () => {
    const r = useToolOn({
      tool: 'sickle',
      x: 1,
      y: 1,
      tile: tilled({ crop: 'spinach', growth: 3, fertilized: true }),
      tillable: true,
      waterSource: false,
      frozen: false,
      today: 5,
      season: 'spring',
      energy: 100,
      water: 0,
    });
    expect(r.ok && r.harvested?.id).toBe('spinach');
    expect(r.ok && r.tile && r.tile.fertilized).toBe(false);
  });
});
