// 주민이 내 새 놀이를 알아봄: 한 번 하는 말·이야깃거리·달걀·우유·양털 부탁
import { describe, expect, it } from 'vitest';
import {
  ANIMAL_REQUESTS,
  BEEHIVE,
  EXHIBITS,
  HELPED_WITH,
  NEWS_IDS,
  REQUEST_BONUS_GOLD,
  RESIDENTS,
  RESIDENT_NEWS,
  addChick,
  addStock,
  advanceCoop,
  animalGoods,
  cleanRequestProgress,
  cleanResidentBonds,
  dailyRequests,
  itemById,
  newBarn,
  newCoop,
  newGreenhouse,
  newsOf,
  newsOnce,
  newsTalk,
  residentLineFor,
  starterWardrobe,
  type Barn,
  type Coop,
  type NewsOwner,
  type Pet,
} from '../src/index.ts';

const bond = (extra: object = {}) => ({ points: 100, talkDay: 3, gifted: 1, ...extra });
const pet = (kind: 'dog' | 'cat', name: string) => ({ kind, name }) as unknown as Pet;
const coop = (): Coop => addChick(newCoop(0), '노랑', 'white', 0);
const barn = (): Barn =>
  addStock(addStock(newBarn(0), 'cow', '누렁', 'brown', 0), 'sheep', '구름', 'white', 0);
const all: NewsOwner = {
  pet: pet('dog', '콩이'),
  coop: coop(),
  barn: barn(),
  greenhouse: newGreenhouse(0),
  collection: {
    traps: { beach: { n: 1, readyDay: 2, got: [] } },
    museum: { [EXHIBITS[0]!]: 1 },
    kings: { pumpkin: 1 },
    caveDepth: 2,
  },
  decor: [{ kind: BEEHIVE }],
  wardrobe: [...starterWardrobe(0), 'hat_straw:brown'],
  look: 0,
};

describe('새 놀이를 알아보는 주민', () => {
  it('있는 것만 이야깃거리, 놀이마다 알아보는 주민이 둘 이상, 말은 말풍선에 들어갈 길이', () => {
    expect(newsOf({})).toEqual([]);
    expect(newsOf({ coop: newCoop(0), barn: newBarn(0), collection: {} })).toEqual([]);
    expect(newsOf(all)).toEqual([...NEWS_IDS]);
    // 처음 옷만 있거나 외형을 모르면 새 옷 이야기는 안 함
    expect(newsOf({ wardrobe: starterWardrobe(0), look: 0 })).toEqual([]);
    expect(newsOf({ wardrobe: all.wardrobe })).toEqual([]);
    expect(newsOf({ decor: [{ kind: 'chest' }], collection: { kings: {} } })).toEqual([]);
    for (const id of NEWS_IDS)
      expect(RESIDENTS.filter((r) => RESIDENT_NEWS[r.id]?.[id]).length, id).toBeGreaterThan(1);
    const seen = new Set<string>();
    for (const r of RESIDENTS)
      for (const [id, n] of Object.entries(RESIDENT_NEWS[r.id]!))
        for (const line of [n.once, n.often])
          for (const p of [pet('dog', '콩이'), pet('cat', '달')]) {
            const text = typeof line === 'string' ? line : line(p);
            expect(text.length, `${r.id} ${id} ${text}`).toBeLessThanOrEqual(75);
            expect(text).not.toMatch(/\(|undefined/);
            if (typeof line === 'string' && p.kind === 'dog') {
              expect(seen.has(text), text).toBe(false);
              seen.add(text);
            }
          }
  });

  it('반려동물 이름에 맞는 조사, 고양이·강아지 말', () => {
    const say = (id: string, p: Pet) => newsOnce(id, bond(), { pet: p }, 9)?.line;
    expect(say('bori', pet('dog', '콩이'))).toContain('콩이가 있었다면서요');
    expect(say('bori', pet('cat', '달'))).toContain('달이 있었다면서요');
    expect(say('mulgyeol', pet('cat', '달'))).toContain('고양이');
    expect(say('mulgyeol', pet('dog', '달'))).toContain('강아지');
  });

  it('만난 적 있는 주민이 하루에 하나씩, 저마다 한 번만', () => {
    expect(newsOnce('bori', undefined, all, 5)).toBeNull();
    const heard: string[] = [];
    let b: ReturnType<typeof bond> & { news?: string[]; newsDay?: number } = bond();
    for (let day = 5; day < 15; day++) {
      const n = newsOnce('bori', b, all, day);
      if (!n) continue;
      heard.push(n.id);
      b = { ...b, news: [...(b.news ?? []), n.id], newsDay: day };
      expect(newsOnce('bori', b, all, day), '같은 날 또 하지 않음').toBeNull();
    }
    expect(heard).toEqual(['pet', 'coop', 'cow', 'greenhouse', 'king', 'hive', 'clothes']);
  });

  it('알아본 뒤로 이야깃거리: 여럿이면 고루 나오고, 보낸 동물 이야기는 그침', () => {
    const bori = RESIDENTS.find((r) => r.id === 'bori')!;
    const b = bond({ news: ['pet', 'coop', 'cow', 'greenhouse'] });
    expect(newsTalk('bori', bond(), all, 4)).toBeUndefined();
    const lines = new Set<string>();
    for (let day = 0; day < 120; day++)
      lines.add(
        residentLineFor(bori, b, day, 'spring', 'sunny', {
          helpedToday: false,
          festivalActive: false,
          sameField: false,
          projectName: '장터',
          newsTalk: newsTalk('bori', b, all, day),
        }),
      );
    for (const id of ['coop', 'cow', 'greenhouse'] as const)
      expect(lines, id).toContain(RESIDENT_NEWS.bori![id]!.often);
    expect(
      [...lines].some((l) => l.includes('장터')),
      '의뢰 이야기도 그대로',
    ).toBe(true);
    expect(newsTalk('bori', bond({ news: ['cow'] }), { coop: coop() }, 4)).toBeUndefined();
  });

  it('저장: 알아본 것과 날짜가 남고, 이상한 값은 버림', () => {
    const c = cleanResidentBonds({ bori: bond({ news: ['cow', 'cow', 3, 'later'], newsDay: 7 }) });
    expect(c.bori).toMatchObject({ news: ['cow', 'later'], newsDay: 7 });
    expect(cleanResidentBonds({ bori: bond({ news: 'x', newsDay: 'y' }) }).bori).toEqual(bond());
  });
});

describe('달걀·우유·양털 부탁', () => {
  it('오늘 얻을 수 있는 것만: 모아 둔 것·곧 나오는 것·가방에 있는 것', () => {
    const goods = (o: NewsOwner, bag: ({ itemId: string } | null)[], today: number, left = 12) =>
      animalGoods(o, bag, today, today + left, 'c');
    expect(goods({}, [{ itemId: 'milk' }], 5)).toEqual([]);
    // 어리고 굶은 동물뿐이면 없음
    expect(goods(all, [], 1)).toEqual([]);
    expect(goods(all, [null, { itemId: 'wool' }], 1)).toEqual(['wool']);
    const b = barn();
    const fed = (prog: number): Barn => ({
      ...b,
      day: 20,
      animals: b.animals.map((a) => ({ ...a, fed: true, prog })),
    });
    // 소는 엿새면 나오고, 양은 여드레라 이틀 지난 뒤부터
    expect(goods({ barn: fed(0) }, [], 20)).toEqual(['milk']);
    expect(goods({ barn: fed(0) }, [], 22)).toEqual(['milk', 'wool']);
    // 오전 6시(부탁이 바뀜)까지 남은 게임 날 안에 나오지 않으면 부탁하지 않음
    expect(goods({ barn: fed(0) }, [], 20, 5)).toEqual([]);
    expect(goods({ barn: fed(5) }, [], 20, 0)).toEqual([]);
    expect(goods({ barn: fed(5) }, [], 20, 1)).toEqual(['milk']);
  });

  it('달걀: 그사이 보통 달걀이 정말 나오는 닭장에만 (큰 달걀만 나오면 부탁하지 않음)', () => {
    const seeds = Array.from({ length: 200 }, (_, i) => `c${i}`);
    const start = (seed: string, left: number) => {
      // 겨울 닭장, 하트 10, 모이통은 비었지만 이미 작물 모이를 먹은 닭
      const c = { ...coop(), day: 90, feed: 0, crop: 0 };
      const hens = c.hens.map((h) => ({ ...h, born: 0, hearts: 10, meal: 2 as const, prog: 0 }));
      const mine = { ...c, hens };
      const asked = animalGoods({ coop: mine }, [], 90, 90 + left, seed).includes('egg');
      return { asked, made: advanceCoop(mine, 90 + Math.min(6, left), seed) };
    };
    let yes = 0;
    let bigOnly = 0;
    for (const seed of seeds) {
      const { asked, made } = start(seed, 12);
      expect(asked, seed).toBe(made.eggs > 0);
      if (asked) yes++;
      else if (made.bigs > 0) bigOnly++;
      expect(start(seed, 1).asked, '마감이 코앞').toBe(false);
    }
    expect(yes).toBeGreaterThan(0);
    expect(bigOnly).toBeGreaterThan(0);
    // 섬에 들르기 전이라 지난 날이 안 셈해져 있어도, 이미 둥지에 있을 달걀은 지금 하트로
    let waiting = 0;
    for (const seed of seeds) {
      const c = coop();
      const hens = c.hens.map((h) => ({ ...h, born: 0, meal: 1 as const, prog: 0 }));
      const old = { ...c, day: 5, hens };
      if (advanceCoop(old, 8, seed).eggs === 0) continue;
      waiting++;
      expect(animalGoods({ coop: old }, [], 8, 8, seed), seed).toEqual(['egg']);
    }
    expect(waiting).toBeGreaterThan(100);
    // 모아 둔 보통 달걀은 바로
    expect(animalGoods({ coop: { ...coop(), eggs: 1 } }, [], 90, 90, 'c')).toEqual(['egg']);
    expect(animalGoods({ coop: { ...coop(), bigs: 1 } }, [], 90, 90, 'c')).toEqual([]);
  });

  it('기르지 않으면 예전과 같은 목록, 기르면 가끔 그 주민이 부탁', () => {
    const count: Record<string, number> = {};
    for (let day = 0; day < 300; day++) {
      const plain = dailyRequests('c', day, 'spring');
      const mine = dailyRequests('c', day, 'spring', ['egg', 'milk', 'wool']);
      expect(mine).toHaveLength(plain.length);
      mine.forEach((r, i) => {
        if (r.itemId !== ANIMAL_REQUESTS[r.kind]) return expect(r).toEqual(plain[i]);
        count[r.itemId] = (count[r.itemId] ?? 0) + 1;
        expect(r.quantity).toBe(1);
        // 파는 값보다 조금 더 (하루 셋 보너스보다 크지 않은 덤 언저리)
        const more = r.reward - (itemById(r.itemId)?.sellPrice ?? 0);
        expect(more).toBeGreaterThan(0);
        expect(more).toBeLessThan(REQUEST_BONUS_GOLD * 1.5);
        expect(cleanRequestProgress({ day, list: [r], done: [] }).list).toEqual([r]);
      });
      expect(dailyRequests('c', day, 'spring', ['wool']).some((r) => r.itemId === 'milk')).toBe(
        false,
      );
    }
    for (const id of ['egg', 'milk', 'wool']) {
      expect(count[id], id).toBeGreaterThan(40);
      expect(count[id], id).toBeLessThan(110);
    }
  });

  it('들어준 날의 고마운 말', () => {
    const none = { helpedToday: true, festivalActive: false, sameField: false };
    for (const [id, item] of [
      ['bori', 'egg'],
      ['morak', 'milk'],
      ['neoul', 'wool'],
    ] as const) {
      const def = RESIDENTS.find((r) => r.id === id)!;
      const say = (helpedItem?: string) =>
        residentLineFor(def, undefined, 1, 'spring', 'sunny', { ...none, helpedItem });
      expect(say(item)).toBe(HELPED_WITH[item]);
      expect(say('potato')).not.toBe(HELPED_WITH[item]);
      expect(ANIMAL_REQUESTS[def.requestKind]).toBe(item);
    }
  });
});
