import { describe, expect, it } from 'vitest';
import {
  BIG_EGG,
  CHICK_DAYS,
  COOP,
  COOP_LEVELS,
  EGG,
  EGGS_PER_HEN,
  HEN_FEED,
  HEN_GIFT_ITEM,
  HEN_MAX_HEARTS,
  HEN_TITLE,
  MEAL,
  RECIPES,
  WORK_MAX,
  addChick,
  addFeed,
  addItem,
  advanceCoop,
  bigEggChance,
  buyerOf,
  chickProblem,
  cleanCoop,
  cookVariants,
  countItem,
  craftOnce,
  decorAllowed,
  decorFoot,
  eggCount,
  emptyInventory,
  emptySkills,
  feedKind,
  feedLeft,
  feedRoom,
  henHeartNews,
  henLook,
  hensOutside,
  itemById,
  itemSources,
  itemUses,
  loadCoop,
  newCoop,
  nextCoopLevel,
  patHen,
  playerTitle,
  recipeById,
  seasonOfDay,
  sellerOf,
  sendHen,
  shopStock,
  starItemId,
  takeEggs,
  type Coop,
} from '../src/index.ts';

/** 봄 첫날부터 넉넉히 (겨울이 끼지 않는 구간) */
const SPRING = 112;
const WINTER = Array.from({ length: 200 }, (_, i) => i + 1).find(
  (d) => seasonOfDay(d) === 'winter' && seasonOfDay(d + 12) === 'winter',
)!;

/** 다 자란 닭 n마리 */
const grown = (n: number, day: number, over: Partial<Coop> = {}): Coop => {
  let c = newCoop(day);
  for (let i = 0; i < n; i++) c = addChick(c, `꼬꼬${i}`, 'white', day - CHICK_DAYS);
  return { ...c, ...over };
};

describe('닭장', () => {
  it('구간 확인: 시험하는 봄·겨울', () => {
    expect(seasonOfDay(SPRING)).toBe('spring');
    expect(seasonOfDay(SPRING + 13)).toBe('spring');
    expect(WINTER).toBeGreaterThan(0);
  });

  it('아이템: 닭장은 귀속 꾸미기, 섬 밖에 하나, 알은 먹거리 가게가 사고 모이는 씨앗 가게가 팖', () => {
    expect(itemById(COOP)).toMatchObject({ kind: 'decor', sellPrice: 0, bound: true });
    expect(decorFoot(COOP)).toEqual([3, 2]);
    expect([decorAllowed(COOP, 'farm'), decorAllowed(COOP, 'house')]).toEqual([true, false]);
    expect(WORK_MAX[COOP]).toBe(1);
    expect([buyerOf(EGG), buyerOf(BIG_EGG), sellerOf(HEN_FEED)]).toEqual([
      'grocer',
      'grocer',
      'produce',
    ]);
    expect(shopStock('winter').some((i) => i.id === HEN_FEED)).toBe(true);
    expect(itemSources(COOP).join()).toContain('5,000G');
    expect(itemSources(HEN_FEED)).toEqual(['씨앗 가게 20G']);
    for (const id of [EGG, BIG_EGG]) expect(itemSources(id).join()).toContain('닭장');
    expect(itemUses(HEN_FEED).join()).toContain('알 4개');
    expect(itemUses(COOP).join()).toContain('2마리');
  });

  it('모이를 먹은 닭은 사흘에 알 하나, 모이가 없으면 안 낳음', () => {
    let c = advanceCoop(grown(1, SPRING), SPRING + 9, 'a');
    expect(eggCount(c)).toBe(0);
    c = addFeed(grown(1, SPRING), 'feed', 5, SPRING).coop;
    // 넣자마자 먹기 시작함
    expect([c.feed, c.hens[0]!.meal]).toEqual([3, MEAL.feed]);
    expect(eggCount(advanceCoop(c, SPRING + 2, 'a'))).toBe(0);
    expect(eggCount(advanceCoop(c, SPRING + 3, 'a'))).toBe(1);
    expect(eggCount(advanceCoop(c, SPRING + 12, 'a'))).toBe(4);
  });

  it('둥지가 차면 모이도 줄지 않고, 비우면 다시 먹기 시작함', () => {
    const c = { ...addFeed(grown(1, SPRING), 'feed', 1, SPRING).coop };
    const full = advanceCoop({ ...c, feed: 7 }, SPRING + 13, 'a');
    expect(eggCount(full)).toBe(EGGS_PER_HEN);
    expect(full.feed).toBe(4);
    expect(advanceCoop(full, SPRING + 90, 'a')).toMatchObject({ feed: 4, eggs: full.eggs });
    const next = takeEggs(full, SPRING + 13);
    expect([eggCount(next), next.feed, next.hens[0]!.meal]).toEqual([0, 3, MEAL.feed]);
  });

  it('겨울에는 엿새에 하나', () => {
    const c = addFeed(grown(1, WINTER), 'feed', 1, WINTER).coop;
    expect(eggCount(advanceCoop(c, WINTER + 5, 'a'))).toBe(0);
    expect(eggCount(advanceCoop(c, WINTER + 6, 'a'))).toBe(1);
  });

  it('하루씩 셈해도 한꺼번에 셈해도 같음 (재접속으로 큰 알을 다시 뽑지 못함)', () => {
    const start = grown(2, SPRING, { crop: 8 });
    start.hens = start.hens.map((h) => ({ ...h, hearts: HEN_MAX_HEARTS }));
    const at = SPRING + 40;
    let step = start;
    for (let d = SPRING + 1; d <= at; d++) step = advanceCoop(step, d, 'seed');
    expect(advanceCoop(start, at, 'seed')).toEqual(step);
    expect(advanceCoop(step, at, 'seed')).toBe(step);
    expect(advanceCoop(step, at - 5, 'seed')).toBe(step);
    expect(eggCount(step)).toBe(8);
    // 아주 오래 비워도 (둥지는 이미 참) 결과가 같음
    const long = advanceCoop(start, SPRING + 5000, 'seed');
    expect({ ...long, day: 0 }).toEqual({ ...step, day: 0 });
    // 넉 달 넘게 비운 뒤 한꺼번에 셈해도 알을 낳은 날(큰 알 굴림)이 그대로
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const one = addFeed(grown(1, SPRING), 'crop', 1, SPRING).coop;
      let days = one;
      for (let d = SPRING + 1; d <= SPRING + 130; d++) days = advanceCoop(days, d, seed);
      expect(advanceCoop(one, SPRING + 130, seed)).toEqual(days);
    }
  });

  it('큰 알: 하트 3부터, 작물을 먹이면 더, 처음 닭은 가게 모이로는 안 나옴', () => {
    const chance = (hearts: number, meal: 0 | 1 | 2) =>
      Math.round(bigEggChance({ hearts, meal }) * 100);
    expect([0, 2, 3, 6, 10].map((h) => chance(h, MEAL.feed))).toEqual([0, 0, 10, 20, 30]);
    expect([0, 3, 10].map((h) => chance(h, MEAL.crop))).toEqual([10, 20, 40]);
    // 실제로 셈한 비율도 그 언저리
    let big = 0;
    for (let i = 0; i < 500; i++) {
      const c = grown(1, SPRING, { crop: 4 });
      c.hens = c.hens.map((h) => ({ ...h, hearts: HEN_MAX_HEARTS }));
      big += advanceCoop(advanceCoop(c, SPRING + 1, `s${i}`), SPRING + 13, `s${i}`).bigs;
    }
    expect(big / 2000).toBeGreaterThan(0.35);
    expect(big / 2000).toBeLessThan(0.45);
  });

  it('작물 모이부터 먹음', () => {
    const c = addFeed(grown(2, SPRING, { crop: 1 }), 'feed', 1, SPRING).coop;
    expect(c.hens.map((h) => h.meal)).toEqual([MEAL.crop, MEAL.feed]);
    expect([c.crop, c.feed]).toEqual([0, 3]);
  });

  it('모이통: 넣을 수 있는 것과 들어가는 수', () => {
    const kind = (id: string) => feedKind(itemById(id));
    expect([kind(HEN_FEED), kind('carrot'), kind(starItemId('carrot')!), kind('stone')]).toEqual([
      'feed',
      'crop',
      null,
      null,
    ]);
    expect(feedKind(undefined)).toBeNull();
    const c = grown(2, SPRING);
    expect(feedRoom(c)).toBe(2);
    expect(feedRoom(newCoop(SPRING))).toBe(0);
    const put = addFeed(c, 'crop', 9, SPRING);
    // 둘이 바로 하나씩 먹기 시작해서 여덟 몫 중 여섯이 남음
    expect([put.n, feedLeft(put.coop)]).toEqual([2, 6]);
    expect(addFeed({ ...c, feed: 8 }, 'feed', 3, SPRING).n).toBe(0);
  });

  it('병아리: 두 마리까지, 닷새 동안은 먹지도 낳지도 않고, 닭이 되면 저절로 먹기 시작', () => {
    let c = addChick(newCoop(SPRING), '콩이', 'brown', SPRING);
    expect(chickProblem(c)).toBeNull();
    c = addFeed(c, 'feed', 1, SPRING).coop;
    expect([c.feed, henLook(c.hens[0]!, SPRING)]).toEqual([4, 'brown:0:콩이']);
    const four = advanceCoop(c, SPRING + 4, 'a');
    expect([four.feed, eggCount(four)]).toEqual([4, 0]);
    const five = advanceCoop(c, SPRING + 5, 'a');
    expect([five.feed, henLook(five.hens[0]!, SPRING + 5)]).toEqual([3, 'brown:1:콩이']);
    expect(eggCount(advanceCoop(c, SPRING + 8, 'a'))).toBe(1);
    c = addChick(c, '팥이', 'spotted', SPRING);
    expect(chickProblem(c)).toContain('2마리');
    // 보낸 뒤에 새로 온 닭은 번호가 다름 (옛 닭의 하트를 물려받지 않음)
    const again = addChick(sendHen(c, 1), '새콩', 'white', SPRING);
    expect(again.hens.map((h) => h.id)).toEqual([2, 3]);
  });

  it('쓰다듬기: 사흘에 한 번 하트, 열까지, 셋·여섯·열에 소식', () => {
    const c = grown(1, SPRING);
    const a = patHen(c, 1, SPRING)!;
    expect(a.hen).toMatchObject({ hearts: 1, patDay: SPRING });
    expect(patHen(a.coop, 1, SPRING + 2)).toBeNull();
    expect(patHen(a.coop, 1, SPRING + 3)!.hen.hearts).toBe(2);
    expect(patHen(c, 9, SPRING)).toBeNull();
    const best = { ...c, hens: [{ ...c.hens[0]!, hearts: HEN_MAX_HEARTS }] };
    // 이미 하트 10이면 하트는 안 오르고, 아직 못 받은 선물만 한 번
    const late = patHen(best, 1, SPRING + 90)!;
    expect([late.gained, late.reward, late.coop.friend]).toEqual([false, true, true]);
    expect(patHen(late.coop, 1, SPRING + 99)).toBeNull();
    const news = [1, 3, 5, 6, 10].map((hearts) => henHeartNews({ name: '콩이', hearts }));
    expect(news.map((x) => !!x)).toEqual([false, true, false, true, true]);
  });

  it('하트 10 선물: 첫 단짝에게 한 번, 닭을 보내도 칭호는 남음, 저장됨', () => {
    let c = grown(2, SPRING);
    c.hens = c.hens.map((h) => ({ ...h, hearts: HEN_MAX_HEARTS - 1 }));
    const first = patHen(c, 1, SPRING)!;
    expect([first.gained, first.reward]).toEqual([true, true]);
    // friend를 모르는 옛 서버(모양 1만 읽음)가 지우고 적지 못하게 모양을 올림
    expect([c.v, first.coop.v, loadCoop({ ...first.coop })!.v]).toEqual([1, 2, 2]);
    const second = patHen(first.coop, 2, SPRING)!;
    expect([second.gained, second.reward]).toEqual([true, false]);
    c = sendHen(sendHen(second.coop, 1), 2);
    const u = undefined;
    const title = (x: Coop | null) =>
      playerTitle(emptySkills(), u, u, u, u, u, u, u, u, u, u, u, u, u, u, x);
    expect([title(c), title(grown(1, SPRING)), title(null)]).toEqual([HEN_TITLE, '', '']);
    expect(loadCoop(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(itemById(HEN_GIFT_ITEM)).toMatchObject({ kind: 'decor', sellPrice: 0, bound: true });
    expect(itemSources(HEN_GIFT_ITEM).join()).toContain('하트 10');
  });

  it('넓은·포근한 닭장: 네·여섯 마리, 포근한 닭장만 겨울에도 사흘에 하나', () => {
    expect(COOP_LEVELS.map((l) => [l.hens, l.gold, l.warm])).toEqual([
      [2, 5000, false],
      [4, 12_000, false],
      [6, 25_000, true],
    ]);
    for (const l of COOP_LEVELS) for (const i of l.items) expect(itemById(i.itemId)).toBeTruthy();
    expect([1, 2, 3].map((level) => nextCoopLevel({ level })?.name)).toEqual([
      '넓은 닭장',
      '포근한 닭장',
      undefined,
    ]);
    const six = grown(6, WINTER, { level: 3 });
    expect(chickProblem(six)).toContain('6마리');
    expect(chickProblem(grown(3, WINTER, { level: 2 }))).toBeNull();
    expect(feedRoom(six)).toBe(6);
    const fed = addFeed(six, 'feed', 6, WINTER).coop;
    expect(eggCount(advanceCoop(fed, WINTER + 3, 'a'))).toBe(6);
    const wide = addFeed(grown(4, WINTER, { level: 2 }), 'feed', 4, WINTER).coop;
    expect(eggCount(advanceCoop(wide, WINTER + 3, 'a'))).toBe(0);
    expect(eggCount(advanceCoop(wide, WINTER + 6, 'a'))).toBe(4);
    expect(loadCoop(JSON.parse(JSON.stringify(fed)))).toEqual(fed);
  });

  it('달걀 요리 넷: 재료보다 비싸고, 큰 달걀도 달걀 하나로 (보통 달걀부터 씀)', () => {
    // 시금치 키슈는 외양간 버터도 드는 요리 (barn.test.ts)
    const dishes = RECIPES.filter(
      (r) => r.id !== 'spinach_quiche' && r.options[0]!.some((i) => i.itemId === EGG),
    );
    expect(dishes.map((r) => r.id)).toEqual([
      'steamed_egg',
      'egg_roll',
      'mushroom_omelet',
      'strawberry_cake',
    ]);
    for (const r of dishes) {
      const cost = r.options[0]!.reduce(
        (n, i) => n + itemById(i.itemId)!.sellPrice! * i.quantity,
        0,
      );
      const price = itemById(r.output.itemId)!.sellPrice!;
      expect(price).toBeGreaterThan(cost * 1.2);
      expect(price).toBeLessThan(cost * 1.3);
    }
    expect(cookVariants(EGG)).toEqual([EGG, BIG_EGG]);
    let inv = addItem(emptyInventory(), BIG_EGG, 3).inventory;
    inv = addItem(inv, EGG, 1).inventory;
    const r = craftOnce(recipeById('steamed_egg')!, inv, emptySkills());
    if (!r.ok) throw new Error(r.reason);
    expect([EGG, BIG_EGG, 'steamed_egg'].map((id) => countItem(r.inventory, id))).toEqual([
      0, 2, 1,
    ]);
    expect(itemUses(BIG_EGG).join()).toContain('딸기 케이크');
  });

  it('밤과 비·눈 오는 날에는 닭장 안에', () => {
    expect([5, 6, 19, 20].map((h) => hensOutside(h, 'sunny'))).toEqual([false, true, true, false]);
    expect(['wind', 'rain', 'snow'].map((w) => hensOutside(12, w))).toEqual([true, false, false]);
  });

  it('저장 값 정리: 모르는 모양은 undefined(저장 안 함), 이상한 값은 범위 안으로', () => {
    const c = advanceCoop(grown(2, SPRING, { feed: 5, crop: 2 }), SPRING + 4, 'a');
    expect(cleanCoop(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect([loadCoop(null), loadCoop(undefined)]).toEqual([null, null]);
    for (const bad of [
      'x',
      [],
      {},
      { ...c, level: 9 },
      { ...c, day: 'x' },
      { ...c, hens: 3 },
      { ...c, v: 3 },
    ])
      expect(loadCoop(bad)).toBeUndefined();
    const odd = cleanCoop({
      ...c,
      feed: 1e9,
      eggs: -4,
      next: 1,
      hens: [
        { id: 7, name: '아주아주아주아주긴이름', coat: 'gold', hearts: 99, meal: 5, prog: 99 },
        { id: 7, name: '겹침' },
        null,
        { id: 8 },
        { id: 9 },
      ],
    })!;
    expect(odd.hens.map((h) => h.id)).toEqual([7, 8]);
    expect(odd.hens[0]).toMatchObject({ coat: 'white', hearts: HEN_MAX_HEARTS, patDay: -1 });
    expect([...odd.hens[0]!.name].length).toBeLessThanOrEqual(8);
    expect(odd.next).toBe(10);
    expect([odd.feed, odd.eggs]).toEqual([12, 0]);
  });
});
