// 마을 이야기 4부 「적어 두지 않은 노래」 (townStory4.ts): 3부 다음 날부터, 장마다 조건, 어느 계절에나 이어 갈 수 있음
import { describe, expect, it } from 'vitest';
import {
  SEASONS,
  TOWN3_CHAPTERS,
  TOWN4_CHAPTERS,
  TOWN4_GIFT,
  TOWN4_NIGHT_BUGS,
  TOWN4_TITLE,
  TOWN_RESIDENTS,
  allTitles,
  bugById,
  cleanCollection,
  decorAllowed,
  earnedTitles,
  emptySkills,
  itemById,
  itemSources,
  town4Done,
  town4Step,
  town4Use,
  type TownFacts,
} from '../src/index.ts';

const town3 = { ch: TOWN3_CHAPTERS.length, day: 10 };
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
  town4Step(town3, { ch, day: 11 }, who, day, f)?.kind ?? null;

describe('마을 이야기 4부', () => {
  it('3부를 마친 다음 날 보리부터', () => {
    expect(town4Step({ ch: 7, day: 1 }, undefined, 'bori', 20, facts())).toBeNull();
    expect(town4Step(town3, undefined, 'bori', 10, facts())).toBeNull();
    expect(town4Step(town3, undefined, 'bori', 11, facts())?.kind).toBe('done');
    expect(town4Step(town3, undefined, 'neoul', 11, facts())).toBeNull();
  });

  it('하루에 한 장, 3장은 네 집에 한 번씩', () => {
    expect(kind(1, 'neoul', facts(), 11)).toBeNull();
    expect(kind(1, 'neoul', facts())).toBe('done');
    const last = town4Step(
      town3,
      { ch: 2, day: 11, met: ['solip', 'bori', 'morak'] },
      'mulgyeol',
      12,
      facts(),
    );
    expect(last).toMatchObject({ kind: 'met', last: true });
    expect(town4Step(town3, { ch: 2, day: 11, met: ['solip'] }, 'solip', 12, facts())).toBeNull();
  });

  it('4장 악기(남음), 5장 밤에 나는 곤충, 6장 마른 밤, 7장 조개 다섯, 8장 저녁과 하트 넷', () => {
    expect(kind(3, 'solip', facts())).not.toBe('done');
    expect(kind(3, 'solip', facts({ count: (id) => (id === 'kalimba' ? 1 : 0) }))).toBe('done');
    expect(town4Use(3)).toBeNull();
    expect(kind(4, 'mulgyeol', facts({ found: ['ladybug'] }))).not.toBe('done');
    for (const id of TOWN4_NIGHT_BUGS)
      expect(kind(4, 'mulgyeol', facts({ found: [id] })), id).toBe('done');
    expect(kind(5, 'neoul', facts({ hour: 19 }))).not.toBe('done');
    expect(kind(5, 'neoul', facts({ hour: 20 }))).toBe('done');
    expect(kind(5, 'neoul', facts({ hour: 5 }))).toBe('done');
    expect(kind(5, 'neoul', facts({ hour: 6 }))).not.toBe('done');
    expect(kind(5, 'neoul', facts({ hour: 22, weather: 'rain' }))).not.toBe('done');
    expect(kind(6, 'bori', facts({ count: () => 4 }))).not.toBe('done');
    expect(kind(6, 'bori', facts({ count: () => 5 }))).toBe('done');
    expect(town4Use(6)).toEqual({ itemId: 'clam', n: 5 });
    expect(kind(7, 'morak', facts({ hour: 18 }))).toBe('done');
    expect(kind(7, 'morak', facts({ hour: 21 }))).not.toBe('done');
    expect(kind(7, 'morak', facts({ hour: 18, bonds: bonds(3) }))).not.toBe('done');
  });

  it('밤에 나는 곤충은 네 계절 모두 있음 (한 계절에 막히지 않게)', () => {
    for (const s of SEASONS)
      expect(
        TOWN4_NIGHT_BUGS.some((id) => bugById(id)!.seasons.includes(s)),
        s,
      ).toBe(true);
  });

  it('조건이 모자라면 이틀에 하루 귀띔이 꼭 나옴', () => {
    TOWN4_CHAPTERS.forEach((c, ch) => {
      if (!c.ok) return;
      const f = facts({ bonds: bonds(1), hour: 12 });
      expect([12, 13].map((d) => kind(ch, c.who!, f, d)).sort(), c.title).toEqual(['hint', null]);
    });
  });

  it('끝: 칭호·선물, 저장 값 정리', () => {
    const done = { ch: TOWN4_CHAPTERS.length, day: 30 };
    expect(town4Done(done)).toBe(true);
    expect(town4Done({ ch: 7, day: 1 })).toBe(false);
    expect(allTitles()).toContain(TOWN4_TITLE);
    // 4부 진행은 칭호 재료의 맨 끝 (앞의 스무 가지는 없음)
    const parts = [...Array(20).fill(undefined), done] as unknown as Parameters<
      typeof earnedTitles
    > extends [unknown, ...infer R]
      ? R
      : never;
    expect(earnedTitles(emptySkills(), ...parts)).toEqual([TOWN4_TITLE]);
    expect(itemById(TOWN4_GIFT)?.sellPrice).toBeFalsy();
    expect(itemSources(TOWN4_GIFT).join()).toContain('4부');
    expect(decorAllowed(TOWN4_GIFT, 'farm') && decorAllowed(TOWN4_GIFT, 'house')).toBe(true);
    const c = cleanCollection({
      found: {},
      rewarded: 0,
      town4: { ch: 2, day: 3, met: ['solip', 'neoul', 'x'] },
    });
    expect(c.town4).toEqual({ ch: 2, day: 3, met: ['solip'] });
    expect(
      cleanCollection({ found: {}, rewarded: 0, town4: { ch: 99, day: 3, met: ['solip'] } }).town4,
    ).toEqual({ ch: 8, day: 3 });
  });
});
