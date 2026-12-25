// 유리 온실 규칙 (greenhouse.ts)
import { describe, expect, it } from 'vitest';
import {
  CROPS,
  GREENHOUSE_LEVELS,
  GREENHOUSE_POTS,
  GREENHOUSE_TITLE,
  GREENHOUSE_WATER_DAYS,
  advanceGreenhouse,
  bedDaysLeft,
  bedRipe,
  buyerOf,
  cleanGreenhouse,
  cropById,
  earnedTitles,
  emptyBeds,
  emptySkills,
  greenhouseCrop,
  greenhouseLook,
  itemById,
  itemSources,
  itemUses,
  loadGreenhouse,
  newGreenhouse,
  pickedBed,
  plantBeds,
  potProblem,
  ripeBeds,
  smeltRecipesOf,
  widenGreenhouse,
  type Greenhouse,
} from '../src/index.ts';

const planted = (crop: string, n = 6, day = 10): Greenhouse =>
  plantBeds(newGreenhouse(day), crop, n).greenhouse;

describe('유리 온실', () => {
  it('새 온실: 빈 자리 여섯, 물통 가득', () => {
    const g = newGreenhouse(3);
    expect([g.level, g.day, g.water, emptyBeds(g)]).toEqual([1, 3, GREENHOUSE_WATER_DAYS, 6]);
    expect(cleanGreenhouse(JSON.parse(JSON.stringify(g)))).toEqual(g);
  });

  it('심기: 빈 자리에 가진 만큼, 자리 하나만도', () => {
    const two = plantBeds(newGreenhouse(0), 'pumpkin', 2);
    expect([two.n, emptyBeds(two.greenhouse)]).toEqual([2, 4]);
    const one = plantBeds(two.greenhouse, 'spinach', 9, 4);
    expect([one.n, one.greenhouse.beds[4]!.crop]).toEqual([1, 'spinach']);
    // 이미 심은 자리·없는 자리는 그대로 (같은 객체)
    for (const bed of [0, 6, -1]) {
      const r = plantBeds(one.greenhouse, 'corn', 9, bed);
      expect([r.n, r.greenhouse === one.greenhouse]).toEqual([0, true]);
    }
    expect(plantBeds(one.greenhouse, 'corn', 99).n).toBe(3);
  });

  it('계절이 바뀌어도 자라고, 물이 떨어지면 멈출 뿐 잃지 않음', () => {
    // 호박 10일: 겨울에 심어도 열흘 뒤 다 자람, 다 자란 뒤에는 물이 줄지 않음
    const g = advanceGreenhouse(planted('pumpkin', 6, 84), 84 + 50);
    expect([ripeBeds(g), g.water, g.day]).toEqual([6, 2, 134]);
    // 물이 3일치면 3일만 자람
    const dry = advanceGreenhouse({ ...planted('pumpkin'), water: 3 }, 60);
    expect([dry.beds[0], dry.water]).toEqual([{ crop: 'pumpkin', growth: 3 }, 0]);
    // 다시 채우면 이어서
    const again = advanceGreenhouse({ ...dry, water: GREENHOUSE_WATER_DAYS }, 67);
    expect([ripeBeds(again), again.water]).toEqual([6, 5]);
  });

  it('빈 온실은 물이 줄지 않고, 하루씩 셈해도 한꺼번에 셈해도 같음, 지난 날로는 돌아가지 않음', () => {
    const empty = advanceGreenhouse(newGreenhouse(0), 100);
    expect(empty.water).toBe(GREENHOUSE_WATER_DAYS);
    let g = plantBeds(planted('tomato', 3), 'watermelon', 3).greenhouse;
    const at = g;
    for (let d = 11; d <= 40; d++) g = advanceGreenhouse(g, d);
    expect(g).toEqual(advanceGreenhouse(at, 40));
    expect(advanceGreenhouse(g, 39)).toBe(g);
  });

  it('거두면 다시 열리는 작물은 남고 나머지는 빈 자리', () => {
    expect(pickedBed({ crop: 'spinach', growth: 3 })).toEqual({ crop: null, growth: 0 });
    const berry = pickedBed({ crop: 'strawberry', growth: 7 });
    expect([berry, bedRipe(berry), bedDaysLeft(berry)]).toEqual([
      { crop: 'strawberry', growth: 4 },
      false,
      3,
    ]);
  });

  it('희귀 씨앗만 심을 수 없음', () => {
    for (const c of CROPS)
      expect(greenhouseCrop(itemById(`${c.id}_seed`))?.id).toBe(c.rare ? undefined : c.id);
    expect(greenhouseCrop(itemById('spinach'))).toBeUndefined();
    expect(greenhouseCrop(undefined)).toBeUndefined();
  });

  it('저장 값 읽기: 이상한 값은 다듬고, 모르는 모양은 undefined', () => {
    expect([loadGreenhouse(null), loadGreenhouse(undefined)]).toEqual([null, null]);
    const g = newGreenhouse(5);
    for (const odd of [
      '?',
      [],
      {},
      { ...g, v: 2 },
      { ...g, level: 0 },
      { ...g, level: GREENHOUSE_LEVELS.length + 1 },
      { ...g, beds: null },
      { ...g, day: 1.5 },
    ])
      expect(loadGreenhouse(odd)).toBeUndefined();
    expect(
      loadGreenhouse({
        ...g,
        water: 99,
        beds: [
          { crop: 'corn', growth: 99 },
          { crop: 'nope', growth: 1 },
          null,
          { crop: 'corn', growth: -4 },
        ],
      }),
    ).toEqual({
      ...g,
      beds: [
        { crop: 'corn', growth: 6 },
        { crop: null, growth: 0 },
        { crop: null, growth: 0 },
        { crop: 'corn', growth: 0 },
        { crop: null, growth: 0 },
        { crop: null, growth: 0 },
      ],
    });
  });

  it('넓히기: 심은 것은 그 자리 그대로, 저장 값도 단계만큼 읽음, 마지막 단계는 더 넓어지지 않음', () => {
    let g = advanceGreenhouse(planted('pumpkin', 2), 13);
    const kept = g.beds.slice(0, 6);
    for (const beds of [12, 20]) {
      g = widenGreenhouse(g);
      expect([g.beds.length, g.beds.slice(0, 6), g.water]).toEqual([beds, kept, 9]);
      expect(emptyBeds(g)).toBe(beds - 2);
      expect(cleanGreenhouse(JSON.parse(JSON.stringify(g)))).toEqual(g);
    }
    expect(widenGreenhouse(g)).toBe(g);
    expect(GREENHOUSE_LEVELS.map((l) => [l.beds, l.gold])).toEqual([
      [6, 40_000],
      [12, 80_000],
      [20, 150_000],
    ]);
  });

  it('과일나무 화분: 넓은 온실부터, 계속 열리고, 벌이는 딸기보다 적음', () => {
    const small = newGreenhouse(0);
    expect(potProblem(small)).toContain('넓은 온실');
    const wide = widenGreenhouse(small);
    expect(potProblem(wide)).toBeNull();
    expect(potProblem(plantBeds(wide, 'corn', 99).greenhouse)).toContain('빈 자리');
    const strawberry = cropById('strawberry')!;
    for (const p of GREENHOUSE_POTS) {
      const g = advanceGreenhouse(plantBeds(wide, p.id, 1, 7).greenhouse, p.growDays);
      expect(bedRipe(g.beds[7]!)).toBe(true);
      expect(cleanGreenhouse(JSON.parse(JSON.stringify(g)))).toEqual(g);
      expect(greenhouseLook(g).split(',')[7]).toBe(`${p.id}:3`);
      expect(bedDaysLeft(pickedBed(g.beds[7]!))).toBe(p.regrowDays);
      // 작물이 아니라 밭에는 심을 수 없고, 과일은 씨앗 가게에서 팔고, 절임도 됨
      expect(cropById(p.id)).toBeUndefined();
      const fruit = itemById(p.id)!;
      expect([fruit.name, fruit.kind, buyerOf(fruit)]).toEqual([p.name, 'forage', 'produce']);
      expect(itemSources(p.id).join()).toContain(p.pot);
      const jar = smeltRecipesOf('jar').find((r) => r.input[0]!.itemId === p.id)!;
      expect(itemUses(p.id).join()).toContain(itemById(jar.id)!.name);
      const syrup = itemById(jar.id)!.sellPrice!;
      const berry = itemById('strawberry_syrup')!.sellPrice!;
      expect(fruit.sellPrice! / p.regrowDays).toBeLessThan(
        strawberry.sellPrice / strawberry.regrowDays,
      );
      expect(syrup / p.regrowDays).toBeLessThan(berry / strawberry.regrowDays);
      expect(syrup).toBeGreaterThan(fruit.sellPrice! * 3);
    }
  });

  it('가장 좋은 온실이면 칭호', () => {
    const u = undefined;
    const of = (g: Greenhouse | null) =>
      earnedTitles(emptySkills(), u, u, u, u, u, u, u, u, u, u, u, u, u, u, u, g);
    const wide = widenGreenhouse(newGreenhouse(0));
    expect([of(null), of(wide), of(widenGreenhouse(wide))]).toEqual([[], [], [GREENHOUSE_TITLE]]);
  });

  it('유리 너머 모습: 자리마다 작물과 그림 단계', () => {
    const g = advanceGreenhouse(planted('spinach', 2), 13);
    expect(greenhouseLook(g)).toBe('spinach:3,spinach:3,,,,');
    expect(greenhouseLook(newGreenhouse(0))).toBe(',,,,,');
  });
});
