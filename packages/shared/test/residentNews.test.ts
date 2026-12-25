// 주민이 내 새 놀이를 알아봄: 한 번 하는 말·이야깃거리·달걀·우유·양털 부탁
import { describe, expect, it } from 'vitest';
import {
  ANIMAL_REQUESTS,
  EXHIBITS,
  HELPED_WITH,
  NEWS_IDS,
  REQUEST_BONUS_GOLD,
  RESIDENTS,
  RESIDENT_NEWS,
  addChick,
  addStock,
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
  collection: { traps: { beach: { n: 1, readyDay: 2, got: [] } }, museum: { [EXHIBITS[0]!]: 1 } },
};

describe('새 놀이를 알아보는 주민', () => {
  it('있는 것만 이야깃거리, 놀이마다 알아보는 주민이 둘 이상, 말은 말풍선에 들어갈 길이', () => {
    expect(newsOf({})).toEqual([]);
    expect(newsOf({ coop: newCoop(0), barn: newBarn(0), collection: {} })).toEqual([]);
    expect(newsOf(all)).toEqual([...NEWS_IDS]);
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
    expect(heard).toEqual(['pet', 'coop', 'cow', 'greenhouse']);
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
    expect(animalGoods({}, [{ itemId: 'milk' }], 5)).toEqual([]);
    // 어리고 굶은 동물뿐이면 없음
    expect(animalGoods(all, [], 1)).toEqual([]);
    expect(animalGoods(all, [null, { itemId: 'wool' }], 1)).toEqual(['wool']);
    expect(animalGoods({ coop: { ...coop(), feed: 2 } }, [], 20)).toEqual(['egg']);
    const b = barn();
    const fed = (prog: number): Barn => ({
      ...b,
      day: 20,
      animals: b.animals.map((a) => ({ ...a, fed: true, prog })),
    });
    // 소는 엿새면 나오고, 양은 여드레라 이틀 지난 뒤부터
    expect(animalGoods({ barn: fed(0) }, [], 20)).toEqual(['milk']);
    expect(animalGoods({ barn: fed(0) }, [], 22)).toEqual(['milk', 'wool']);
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
