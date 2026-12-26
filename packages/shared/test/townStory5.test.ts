// 마을 이야기 5부 「여섯째 자리」 (townStory5.ts): 4부 다음 날부터, 장마다 조건, 집들이 요리는 아무거나
import { describe, expect, it } from 'vitest';
import {
  CROPS,
  TOWN4_CHAPTERS,
  TOWN5_CHAPTERS,
  TOWN5_GIFT,
  TOWN5_KITE,
  TOWN5_TITLE,
  TOWN_RESIDENTS,
  allTitles,
  cleanCollection,
  decorAllowed,
  earnedTitles,
  emptySkills,
  itemById,
  itemSources,
  kiteCap,
  town5Done,
  town5Step,
  town5Use,
  town5Wants,
  type TownFacts,
} from '../src/index.ts';

const town4 = { ch: TOWN4_CHAPTERS.length, day: 10 };
const bonds = (h: number) =>
  Object.fromEntries(
    TOWN_RESIDENTS.map((id) => [id, { points: h * 100, talkDay: 0, gifted: 0 }]),
  ) as unknown as TownFacts['bonds'];
const facts = (over: Partial<TownFacts> = {}): TownFacts => ({
  bonds: bonds(5),
  stars: [],
  copper: false,
  hour: 12,
  weather: 'sunny',
  found: [],
  count: () => 0,
  ...over,
});
const kind = (ch: number, who: string, f: TownFacts, day = 12) =>
  town5Step(town4, { ch, day: 11 }, who, day, f)?.kind ?? null;

describe('마을 이야기 5부', () => {
  it('4부를 마친 다음 날 너울부터, 하루에 한 장', () => {
    expect(town5Step({ ch: 7, day: 1 }, undefined, 'neoul', 20, facts())).toBeNull();
    expect(town5Step(town4, undefined, 'neoul', 10, facts())).toBeNull();
    expect(town5Step(town4, undefined, 'neoul', 11, facts())?.kind).toBe('done');
    expect(town5Step(town4, undefined, 'bori', 11, facts())).toBeNull();
    expect(kind(1, 'morak', facts(), 11)).toBeNull();
    expect(kind(1, 'morak', facts())).toBe('done');
  });

  it('3장은 네 집에 한 번씩, 마지막 집에서 넘어감', () => {
    const met = { ch: 2, day: 11, met: ['solip', 'mulgyeol', 'bori'] };
    expect(town5Step(town4, met, 'neoul', 12, facts())).toMatchObject({ kind: 'met', last: true });
    expect(town5Step(town4, met, 'bori', 12, facts())).toBeNull();
    expect(town5Step(town4, met, 'morak', 12, facts())).toBeNull();
  });

  it('4장 연 30m, 5장 작물 다섯, 6장 구리, 7장 요리, 8장 밤과 하트 넷', () => {
    expect(kind(3, 'mulgyeol', facts({ kite: TOWN5_KITE - 1 }))).not.toBe('done');
    expect(kind(3, 'mulgyeol', facts({ kite: TOWN5_KITE }))).toBe('done');
    const crops = CROPS.map((c) => c.id);
    expect(kind(4, 'solip', facts({ found: crops.slice(0, 4) }))).not.toBe('done');
    expect(kind(4, 'solip', facts({ found: crops.slice(0, 5) }))).toBe('done');
    expect(kind(5, 'neoul', facts())).not.toBe('done');
    expect(kind(5, 'neoul', facts({ count: (id) => (id === 'copper_bar' ? 1 : 0) }))).toBe('done');
    expect(kind(6, 'morak', facts())).not.toBe('done');
    expect(kind(6, 'morak', facts({ dish: true }))).toBe('done');
    const hill = (over: Partial<TownFacts>) => kind(7, 'neoul', facts({ place: 'hill', ...over }));
    expect(hill({ hour: 19 })).not.toBe('done');
    expect(hill({ hour: 20 })).toBe('done');
    expect(hill({ hour: 5 })).toBe('done');
    expect(hill({ hour: 6 })).not.toBe('done');
    expect(hill({ hour: 22, bonds: bonds(3) })).not.toBe('done');
    // 잎등 밤에 광장에 와 있는 너울에게는 아직 (판은 등대에서 끼움)
    expect(hill({ hour: 22, place: 'town' })).not.toBe('done');
  });

  it('쓰는 것: 6장 구리 주괴, 7장 만든 요리 아무거나 (열매·물고기는 아님)', () => {
    expect([0, 1, 2, 3, 4, 7].map(town5Use)).toEqual([null, null, null, null, null, null]);
    expect(town5Wants(5, 'copper_bar')).toBe(true);
    expect(town5Wants(5, 'seaweed_soup')).toBe(false);
    for (const id of ['seaweed_soup', 'pumpkin_soup']) expect(town5Wants(6, id), id).toBe(true);
    // 떡국은 새해 편지로만 오는 귀속 음식이라 안 씀
    for (const id of ['clam', 'copper_bar', 'wood', 'tteokguk'])
      expect(town5Wants(6, id), id).toBe(false);
  });

  it('연 30m는 맑은 날에도 세 곳 모두 닿음 (바람 부는 날을 기다리지 않게)', () => {
    for (const map of ['hill', 'beach', 'farm'] as const)
      expect(kiteCap(map, 'sunny'), map).toBeGreaterThanOrEqual(TOWN5_KITE);
  });

  it('조건이 모자라면 이틀에 하루 귀띔이 꼭 나옴', () => {
    TOWN5_CHAPTERS.forEach((c, ch) => {
      if (!c.ok) return;
      const f = facts({ bonds: bonds(1), hour: 12 });
      expect([12, 13].map((d) => kind(ch, c.who!, f, d)).sort(), c.title).toEqual(['hint', null]);
    });
  });

  it('끝: 칭호·선물, 저장 값 정리', () => {
    const done = { ch: TOWN5_CHAPTERS.length, day: 30 };
    expect(town5Done(done)).toBe(true);
    expect(town5Done({ ch: 7, day: 1 })).toBe(false);
    expect(allTitles()).toContain(TOWN5_TITLE);
    const parts = [...Array(22).fill(undefined), done] as unknown as Parameters<
      typeof earnedTitles
    > extends [unknown, ...infer R]
      ? R
      : never;
    expect(earnedTitles(emptySkills(), ...parts)).toEqual([TOWN5_TITLE]);
    expect(itemById(TOWN5_GIFT)?.sellPrice).toBeFalsy();
    expect(itemSources(TOWN5_GIFT).join()).toContain('5부');
    expect(decorAllowed(TOWN5_GIFT, 'farm') && decorAllowed(TOWN5_GIFT, 'house')).toBe(true);
    const clean = (town5: unknown) => cleanCollection({ found: {}, rewarded: 0, town5 }).town5;
    expect(clean({ ch: 2, day: 3, met: ['solip', 'morak', 'x'] })).toEqual({
      ch: 2,
      day: 3,
      met: ['solip'],
    });
    expect(clean({ ch: 99, day: 3 })).toEqual({ ch: 8, day: 3 });
  });
});
