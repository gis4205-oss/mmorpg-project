import { describe, expect, it } from 'vitest';
import {
  SPRINKLERS,
  advanceFarm,
  itemById,
  sprinkledKeys,
  sprinklerKind,
  sprinklerOf,
  tileKey,
  useToolOn,
  type FarmTileRecord,
} from '../src/index.ts';

const tile = (x: number, y: number, o: Partial<FarmTileRecord> = {}): FarmTileRecord => ({
  x,
  y,
  crop: null,
  growth: 0,
  wateredDay: -1,
  withered: false,
  day: 1,
  ...o,
});
const laid = (itemId: string) => tile(5, 5, { sprinkler: true, growth: sprinklerKind(itemId) });

describe('스프링클러 종류', () => {
  it('번호 순서는 저장에 쓰이니 바뀌지 않음', () => {
    expect(SPRINKLERS.map((s) => s.itemId)).toEqual(['sprinkler', 'sprinkler_wide']);
    for (const s of SPRINKLERS) expect(itemById(s.itemId)?.name).toBe(s.name);
    expect(sprinklerKind('stone')).toBe(-1);
    expect(sprinklerKind(undefined)).toBe(-1);
  });

  it('보통은 옆 4칸, 넓은 것은 둘레 8칸 (자기 칸은 아님)', () => {
    expect([...sprinkledKeys([laid('sprinkler')])].sort()).toEqual(['4,5', '5,4', '5,6', '6,5']);
    const wide = sprinkledKeys([laid('sprinkler_wide')]);
    expect(wide.size).toBe(8);
    expect(wide.has('4,4')).toBe(true);
    expect(wide.has('5,5')).toBe(false);
  });

  it('모르는 번호는 보통, 스프링클러가 아닌 칸은 없음 (자란 날이 1인 작물도)', () => {
    expect(sprinklerOf(tile(0, 0, { sprinkler: true, growth: 9 }))?.itemId).toBe('sprinkler');
    expect(sprinklerOf(tile(0, 0, { crop: 'potato', growth: 1 }))).toBeUndefined();
    expect(sprinkledKeys([tile(0, 0, { crop: 'potato', growth: 1 })]).size).toBe(0);
  });

  it('며칠이 지나도 종류가 그대로이고 모서리 작물이 자람', () => {
    const tiles = [laid('sprinkler_wide'), tile(4, 4, { crop: 'potato' })];
    const next = advanceFarm(
      new Map(tiles.map((t) => [tileKey(t.x, t.y), t])),
      3,
      () => 'sunny',
      'a',
    );
    expect(sprinklerOf(next.get('5,5'))?.itemId).toBe('sprinkler_wide');
    expect(next.get('4,4')?.growth).toBe(2);
  });

  it('낫으로 거두면 이름을 알려 줌', () => {
    const r = useToolOn({
      tool: 'sickle',
      x: 5,
      y: 5,
      tile: laid('sprinkler_wide'),
      tillable: true,
      waterSource: false,
      today: 1,
      season: 'spring',
      energy: 100,
      water: 0,
    });
    expect(r).toMatchObject({ ok: true, tile: null, message: '넓은 스프링클러를 거뒀어요.' });
  });
});
