// 이웃의 물주기 (farm.ts tendedKeys): 농사 Lv7 전, 섬이 비어 있던 날마다 12칸까지
import { describe, expect, it } from 'vitest';
import {
  NEIGHBOR_TEND_LEVEL,
  NEIGHBOR_TEND_TILES,
  RECIPES,
  advanceFarm,
  sprinklerKind,
  tendedKeys,
  tileKey,
  type FarmTileRecord,
} from '../src/index.ts';

const tile = (x: number, y: number, o: Partial<FarmTileRecord> = {}): FarmTileRecord => ({
  x,
  y,
  crop: 'potato',
  growth: 0,
  wateredDay: -1,
  withered: false,
  day: 1,
  ...o,
});
const farm = (tiles: FarmTileRecord[]) => new Map(tiles.map((t) => [tileKey(t.x, t.y), t]));
const sunny = () => 'sunny' as const;
const help = (farmingLevel = 1) => ({ farmingLevel, keys: new Set<string>() });

describe('이웃의 물주기', () => {
  it('스프링클러를 만들 수 있는 레벨부터는 없음', () => {
    expect(RECIPES.find((r) => r.id === 'sprinkler')?.level).toBe(NEIGHBOR_TEND_LEVEL);
    expect(tendedKeys([tile(0, 0)], NEIGHBOR_TEND_LEVEL - 1).size).toBe(1);
    expect(tendedKeys([tile(0, 0)], NEIGHBOR_TEND_LEVEL).size).toBe(0);
  });

  it('자라는 작물만, 저장 차례와 상관없이 같은 12칸', () => {
    const many = Array.from({ length: 20 }, (_, i) => tile(i % 5, Math.floor(i / 5)));
    const keys = tendedKeys(many, 1);
    expect(keys.size).toBe(NEIGHBOR_TEND_TILES);
    expect([...tendedKeys([...many].reverse(), 1)].sort()).toEqual([...keys].sort());
    const skip = [
      tile(0, 0, { crop: null }),
      tile(1, 0, { withered: true }),
      tile(2, 0, { growth: 5 }),
      tile(5, 5, { crop: null, sprinkler: true, growth: sprinklerKind('sprinkler') }),
      tile(5, 6),
    ];
    expect(tendedKeys(skip, 1).size).toBe(0);
  });

  it('마지막으로 본 날은 빼고, 비어 있던 날만 자람', () => {
    const f = farm([tile(0, 0), tile(1, 0, { wateredDay: 1 }), tile(2, 0)]);
    const tend = help();
    const next = advanceFarm(f, 4, sunny, 'a', tend);
    // 1일(본 날) · 2일 · 3일 → 4일 아침
    expect(next.get('0,0')?.growth).toBe(2);
    expect(next.get('1,0')?.growth).toBe(3);
    expect(tend.keys.size).toBe(3);
    expect(advanceFarm(f, 4, sunny, 'a').get('0,0')?.growth).toBe(0);
    expect(advanceFarm(f, 4, sunny, 'a', help(7)).get('0,0')?.growth).toBe(0);
    // 다음 날 바로 돌아오면 그대로 (물주기는 여전히 내 일)
    const soon = help();
    expect(advanceFarm(f, 2, sunny, 'a', soon).get('0,0')?.growth).toBe(0);
    expect(soon.keys.size).toBe(0);
  });

  it('다 자란 칸은 빠지고 그다음 칸이 물을 받음, 비 온 날은 세지 않음', () => {
    // 감자 5일: 앞 12칸은 어제 물을 줘서 내일 다 자람, 13번째는 갓 심음
    const f = farm(
      Array.from({ length: 13 }, (_, i) =>
        tile(i, 0, i < 12 ? { growth: 4, wateredDay: 1 } : { growth: 0 }),
      ),
    );
    const tend = help();
    const next = advanceFarm(f, 4, sunny, 'a', tend);
    expect(next.get('0,0')?.growth).toBe(5);
    expect(next.get('12,0')?.growth).toBe(2);
    expect([...tend.keys]).toEqual(['12,0']);
    const wet = help();
    expect(advanceFarm(f, 4, () => 'rain', 'a', wet).get('12,0')?.growth).toBe(3);
    expect(wet.keys.size).toBe(0);
  });

  it('한 번만 도는 목록(Map.values)도 됨', () => {
    expect(tendedKeys(farm([tile(0, 0), tile(1, 0)]).values(), 1).size).toBe(2);
  });

  it('하루씩 끊어 저장하지 않으면 언제 열어 봐도 같음', () => {
    const f = farm([tile(0, 0), tile(1, 0)]);
    advanceFarm(f, 3, sunny, 'a', help());
    expect(advanceFarm(f, 5, sunny, 'a', help()).get('0,0')?.growth).toBe(3);
  });

  it('왕 작물 밭처럼 하루씩 넘겨도 같음', () => {
    const f = farm([tile(0, 0), tile(3, 3, { crop: 'strawberry' })]);
    const next = advanceFarm(f, 5, sunny, 'a', help());
    expect([next.get('0,0')?.growth, next.get('3,3')?.growth]).toEqual([3, 3]);
  });
});
