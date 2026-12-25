// 외양간 규칙 (barn.ts)
import { describe, expect, it } from 'vitest';
import {
  BARN,
  BARN_LEVELS,
  BRUSH_DAYS,
  FODDER,
  MILK,
  RECIPES,
  STOCK,
  STOCK_KEEP,
  STOCK_MAX_HEARTS,
  YOUNG_DAYS,
  addChick,
  addFodder,
  addStock,
  advanceBarn,
  barnLocked,
  barnReady,
  barnYield,
  brushStock,
  buyerOf,
  cleanBarn,
  collectionTab,
  decorAllowed,
  decorFoot,
  fodderRoom,
  isDish,
  isFodder,
  itemById,
  itemSources,
  itemUses,
  loadBarn,
  mealBoostOf,
  newBarn,
  newCoop,
  sellerOf,
  sendStock,
  shopStock,
  smeltRecipeById,
  starItemId,
  stockDaysLeft,
  stockHeartNews,
  stockLook,
  stockProblem,
  suitsWeather,
  takeBarn,
  type Barn,
} from '../src/index.ts';

const DAY = 40;
/** 다 자란 소 n마리 */
const herd = (n = 2, over: Partial<Barn> = {}): Barn => {
  let b = newBarn(DAY);
  for (let i = 0; i < n; i++) b = addStock(b, 'cow', `소${i + 1}`, 'spotted', DAY - YOUNG_DAYS);
  return { ...b, ...over };
};

describe('외양간', () => {
  it('짓는 조건: 닭장이 있고 닭 한 마리가 하트 5 (하트 10 선물을 받았으면 그 닭을 보냈어도)', () => {
    const coop = addChick(newCoop(0), '콩이', 'white', 0);
    const hearts = (n: number) => ({ ...coop, hens: coop.hens.map((h) => ({ ...h, hearts: n })) });
    expect(barnLocked(null)).toContain('먼저 닭장');
    expect(barnLocked(undefined)).toContain('먼저 닭장');
    expect(barnLocked(hearts(4))).toContain('하트 5');
    expect(barnLocked(hearts(5))).toBeNull();
    expect(barnLocked({ ...newCoop(0), friend: true })).toBeNull();
  });

  it('여물 한 단으로 우유 넷: 엿새마다 하나, 넷이 모이면 기다리고 여물도 줄지 않음', () => {
    let b = addFodder(herd(1), 9, DAY);
    expect([b.n, b.barn.feed, b.barn.animals[0]!.fed]).toEqual([1, 3, true]);
    expect(stockDaysLeft(b.barn.animals[0]!)).toBe(6);
    const at = (d: number) => advanceBarn(b.barn, DAY + d);
    expect([5, 6, 11, 12, 24].map((d) => barnReady(at(d)))).toEqual([0, 1, 1, 2, 4]);
    // 넷을 다 모으는 동안 실제 이틀 (게임 24일)
    const full = addFodder(at(24), 5, DAY + 24);
    expect([full.n, full.barn.feed, full.barn.animals[0]!.fed]).toEqual([1, 4, false]);
    const later = advanceBarn(full.barn, DAY + 200);
    expect([later.feed, barnReady(later)]).toEqual([4, STOCK_KEEP]);
    // 거두면 바로 다시 먹기 시작
    const taken = takeBarn(later, DAY + 200);
    expect([barnReady(taken), taken.feed, taken.animals[0]!.fed]).toEqual([0, 3, true]);
    b = addFodder(herd(1), 0, DAY);
    expect(b.n).toBe(0);
  });

  it('날마다 셈해도 한 번에 셈해도 같음, 지난 날로는 되돌아가지 않음', () => {
    const start = addFodder(addStock(herd(1), 'cow', '아기', 'brown', DAY), 9, DAY).barn;
    let daily = start;
    for (let d = 1; d <= 60; d++) daily = advanceBarn(daily, DAY + d);
    expect(advanceBarn(start, DAY + 60)).toEqual(daily);
    expect(advanceBarn(start, DAY - 3)).toBe(start);
  });

  it('겨울에도 쉬지 않음 (어느 날에 시작해도 스무나흘에 넷)', () => {
    for (let from = 0; from < 112; from += 7) {
      const b = addFodder(addStock(newBarn(from + 10), 'cow', '소', 'brown', from), 1, from + 10);
      expect(barnReady(advanceBarn(b.barn, from + 34))).toBe(4);
    }
  });

  it('송아지는 열흘 뒤부터 먹음. 두 마리까지, 보내도 여물은 그대로', () => {
    const baby = addFodder(addStock(newBarn(DAY), 'cow', '별이', 'brown', DAY), 3, DAY).barn;
    expect([baby.feed, baby.animals[0]!.fed]).toEqual([4, false]);
    expect(stockLook(baby.animals[0]!, DAY + 9)).toBe('cow:brown:0:별이');
    expect(stockLook(baby.animals[0]!, DAY + 10)).toBe('cow:brown:1:별이');
    expect(advanceBarn(baby, DAY + 9).animals[0]!.fed).toBe(false);
    expect(advanceBarn(baby, DAY + 10).animals[0]!.fed).toBe(true);
    expect(barnReady(advanceBarn(baby, DAY + 16))).toBe(1);
    expect(stockProblem(baby)).toBeNull();
    const two = herd();
    expect(stockProblem(two)).toContain('2마리');
    const one = sendStock({ ...two, feed: 6 }, 1);
    expect([one.animals.map((a) => a.id), one.feed, one.next, fodderRoom(one)]).toEqual([
      [2],
      6,
      3,
      0,
    ]);
  });

  it('여물통: 여물·작물만 (반짝 작물은 빼고), 두 마리면 두 단', () => {
    const ok = (id: string) => isFodder(itemById(id));
    expect([FODDER, 'carrot', starItemId('carrot')!, 'hen_feed', 'stone'].map(ok)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
    expect(isFodder(undefined)).toBe(false);
    expect(fodderRoom(herd())).toBe(2);
    expect(addFodder(herd(), 9, DAY).n).toBe(2);
    expect(fodderRoom(newBarn(DAY))).toBe(0);
  });

  it('빗질: 처음 하나, 엿새마다 하나씩 한 번에 셋까지, 하트 10까지, 줄지 않음', () => {
    let b = herd(1);
    const brush = (day: number) => {
      const r = brushStock(b, 1, day);
      if (r) b = r.barn;
      return r?.gained ?? 0;
    };
    expect([brush(DAY), brush(DAY), brush(DAY + BRUSH_DAYS - 1)]).toEqual([1, 0, 0]);
    // 여드레째에 와서 하나, 남은 이틀은 이어짐
    expect([brush(DAY + 8), b.animals[0]!.brushDay]).toEqual([1, DAY + 6]);
    expect(brush(DAY + 12)).toBe(1);
    // 이틀에 한 번 (게임 24일)이면 셋씩
    expect([brush(DAY + 36), b.animals[0]!.brushDay]).toEqual([3, DAY + 36]);
    expect([brush(DAY + 60), b.animals[0]!.hearts]).toEqual([3, 9]);
    expect([brush(DAY + 84), b.animals[0]!.hearts]).toEqual([1, STOCK_MAX_HEARTS]);
    expect([brush(DAY + 300), brushStock(b, 9, DAY)]).toEqual([0, null]);
    expect(stockHeartNews({ name: '소', hearts: 6 }, 3)).toContain('귀를');
    expect(stockHeartNews({ name: '소', hearts: 10 }, 9)).toContain('친구');
    expect(stockHeartNews({ name: '소', hearts: 9 }, 6)).toBeNull();
  });

  it('건물·물건: 섬 밖에만 4×3, 귀속, 여물은 씨앗 가게 30G, 우유·치즈·버터는 식료품점', () => {
    expect([decorFoot(BARN), decorAllowed(BARN, 'house')]).toEqual([[4, 3], false]);
    expect([itemById(BARN)!.bound, buyerOf(BARN)]).toEqual([true, null]);
    expect(BARN_LEVELS.map((l) => [l.animals, l.gold])).toEqual([[2, 30_000]]);
    for (const l of BARN_LEVELS) for (const i of l.items) expect(itemById(i.itemId)).toBeTruthy();
    expect([STOCK.cow.price, STOCK.cow.days]).toEqual([4000, 6]);
    expect([MILK, 'cheese', 'butter'].map((id) => buyerOf(id))).toEqual([
      'grocer',
      'grocer',
      'grocer',
    ]);
    expect([sellerOf(FODDER), itemById(FODDER)!.buyPrice]).toEqual(['produce', 30]);
    expect(shopStock('winter').some((i) => i.id === FODDER)).toBe(true);
    expect(itemSources(FODDER)).toEqual(['씨앗 가게 30G']);
    expect(itemSources(MILK).join()).toContain('외양간');
    expect(itemSources(BARN).join()).toContain('30,000G');
    expect(itemUses(BARN).join()).toContain('뒤를 따라');
    expect(itemUses(MILK).join()).toContain('치즈');
    expect(itemUses(FODDER).join()).toContain('우유 4개');
    expect([MILK, 'butter', FODDER].map((id) => collectionTab(itemById(id)))).toEqual([
      'food',
      'food',
      null,
    ]);
  });

  it('우유로 만드는 것: 치즈는 재료의 1.4배, 요리 넷은 1.2~1.3배, 버터는 본전이고 요리로 치지 않음', () => {
    const price = (id: string) => itemById(id)!.sellPrice!;
    expect(smeltRecipeById('cheese')!.input).toEqual([{ itemId: MILK, quantity: 3 }]);
    expect(price('cheese')).toBe(price(MILK) * 3 * 1.4);
    const made = RECIPES.filter((r) =>
      r.options[0]!.some((i) => [MILK, 'butter', 'cheese'].includes(i.itemId ?? '')),
    );
    expect(made.map((r) => r.id)).toEqual([
      'butter',
      'strawberry_milk',
      'mushroom_cream_soup',
      'spinach_quiche',
      'potato_gratin',
    ]);
    for (const r of made) {
      const cost = r.options[0]!.reduce((n, i) => n + price(i.itemId!) * i.quantity, 0);
      if (r.id === 'butter') {
        expect(price('butter')).toBe(cost);
        continue;
      }
      expect(price(r.id) / cost, r.id).toBeGreaterThan(1.2);
      expect(price(r.id) / cost, r.id).toBeLessThan(1.3);
      expect(isDish(r.id)).toBe(true);
    }
    expect([isDish('butter'), mealBoostOf('butter'), isDish('cheese')]).toEqual([
      false,
      null,
      true,
    ]);
    expect(mealBoostOf('strawberry_milk')).toBe('walking');
    expect(suitsWeather('strawberry_milk', 'sunny', 'summer')).toBe(true);
    expect(suitsWeather('mushroom_cream_soup', 'snow', 'winter')).toBe(true);
  });

  it('저장 값 정리: 모르는 모양·동물은 undefined(저장 안 함), 이상한 값은 범위 안으로', () => {
    const b = advanceBarn(addFodder(herd(), 9, DAY).barn, DAY + 9);
    expect(barnYield(b)).toEqual([[MILK, 2]]);
    expect(loadBarn(JSON.parse(JSON.stringify(b)))).toEqual(b);
    expect([loadBarn(null), loadBarn(undefined)]).toEqual([null, null]);
    for (const bad of [
      'x',
      [],
      {},
      { ...b, v: 2 },
      { ...b, level: 2 },
      { ...b, level: 0 },
      { ...b, day: 'x' },
      { ...b, animals: 3 },
      { ...b, animals: [{ ...b.animals[0], kind: 'sheep' }] },
    ])
      expect(loadBarn(bad)).toBeUndefined();
    const odd = cleanBarn({
      ...b,
      feed: 1e9,
      next: 1,
      animals: [
        { id: 7, kind: 'cow', name: '아주아주아주아주긴이름', coat: 'gold', hearts: 99, prog: 99 },
        { id: 7, kind: 'cow', name: '겹침' },
        null,
        { id: 8, kind: 'cow', fed: true, prog: 99, ready: 99 },
        { id: 9, kind: 'cow' },
      ],
    })!;
    expect(odd.animals.map((a) => a.id)).toEqual([7, 8]);
    expect(odd.animals[0]).toMatchObject({ coat: 'spotted', hearts: 10, brushDay: -1, prog: 0 });
    expect([...odd.animals[0]!.name].length).toBeLessThanOrEqual(8);
    expect(odd.animals[1]).toMatchObject({ prog: 5, ready: 4, name: '음매' });
    expect([odd.next, odd.feed]).toEqual([10, 12]);
  });
});
