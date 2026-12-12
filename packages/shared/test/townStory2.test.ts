import { describe, expect, it } from 'vitest';
import {
  FAV_FLOWERS,
  FAV_VASES,
  FLOWER_HEART_TITLE,
  RESIDENT_TALES,
  STORYTELLER_TITLE,
  TOWN2_CHAPTERS,
  TOWN2_GIFT,
  TOWN2_STYLE,
  TOWN2_TITLE,
  TOWN_CHAPTERS,
  TOWN_RESIDENTS,
  TOWN_TITLE,
  VASE_OWNER_TITLE,
  cleanCollection,
  emptySkills,
  houseStyleById,
  itemById,
  itemSources,
  playerTitle,
  town2Done,
  town2Step,
  type ResidentBonds,
  type TownFacts,
  type TownStoryProgress,
} from '../src/index.ts';

const bonds = (hearts: number, extra: object = {}): ResidentBonds =>
  Object.fromEntries(
    TOWN_RESIDENTS.map((id) => [
      id,
      { points: hearts * 100, talkDay: -1, gifted: hearts, ...extra },
    ]),
  );
const facts = (over: Partial<TownFacts> = {}): TownFacts => ({
  bonds: bonds(4),
  stars: [],
  copper: false,
  hour: 12,
  weather: 'sunny',
  found: [],
  count: () => 0,
  bouquet: false,
  ...over,
});
const done1: TownStoryProgress = { ch: TOWN_CHAPTERS.length, day: 10, sent: true };

describe('마을 이야기 2부', () => {
  it('1부를 마친 다음 날부터, 하루에 한 장', () => {
    expect(town2Step(undefined, undefined, 'bori', 20, facts())).toBeNull();
    expect(town2Step({ ch: 7, day: 5 }, undefined, 'bori', 20, facts())).toBeNull();
    expect(town2Step(done1, undefined, 'bori', 10, facts())).toBeNull();
    expect(town2Step(done1, undefined, 'bori', 11, facts())).toMatchObject({ kind: 'done', ch: 0 });
    expect(town2Step(done1, undefined, 'morak', 11, facts())).toBeNull();
    // 2장: 솔잎 ♥4 + 이끼꽃 둘
    const p1 = { ch: 1, day: 11 };
    expect(town2Step(done1, p1, 'solip', 11, facts({ count: () => 2 }))).toBeNull();
    expect(town2Step(done1, p1, 'solip', 12, facts({ count: () => 1 }))).toBeNull();
    expect(town2Step(done1, p1, 'solip', 12, facts({ count: () => 2 }))).toMatchObject({
      kind: 'done',
      ch: 1,
    });
    expect(
      town2Step(done1, p1, 'solip', 12, facts({ bonds: bonds(3), count: () => 2 })),
    ).toBeNull();
  });

  it('3장은 네 주민에게 한 번씩, 4장 젖은 날·5장 밤·6장 등불고기·7장 꽃다발·8장 저녁 다섯 ♥4', () => {
    const met = town2Step(
      done1,
      { ch: 2, day: 12, met: ['bori', 'morak', 'neoul'] },
      'mulgyeol',
      13,
      facts(),
    );
    expect(met).toMatchObject({ kind: 'met', ch: 2, last: true });
    expect(town2Step(done1, { ch: 2, day: 12, met: ['bori'] }, 'bori', 13, facts())).toBeNull();
    expect(town2Step(done1, { ch: 2, day: 12 }, 'solip', 13, facts())).toBeNull();
    const at = (ch: number, who: string, f: Partial<TownFacts>) =>
      town2Step(done1, { ch, day: 20 }, who, 21, facts(f))?.kind === 'done';
    expect(at(3, 'morak', {})).toBe(false);
    expect(at(3, 'morak', { weather: 'rain' })).toBe(true);
    expect(at(3, 'morak', { weather: 'snow' })).toBe(true);
    expect(at(4, 'neoul', { hour: 12 })).toBe(false);
    expect(at(4, 'neoul', { hour: 22 })).toBe(true);
    expect(at(4, 'neoul', { hour: 3 })).toBe(true);
    expect(at(5, 'mulgyeol', {})).toBe(false);
    expect(at(5, 'mulgyeol', { found: ['lantern_fish'] })).toBe(true);
    expect(at(6, 'bori', {})).toBe(false);
    expect(at(6, 'bori', { bouquet: true })).toBe(true);
    expect(at(7, 'morak', { hour: 12 })).toBe(false);
    expect(at(7, 'morak', { hour: 18 })).toBe(true);
    expect(at(7, 'morak', { hour: 18, bonds: { ...bonds(4), bori: bonds(3).bori! } })).toBe(false);
    expect(town2Done({ ch: TOWN2_CHAPTERS.length, day: 30 })).toBe(true);
    expect(town2Step(done1, { ch: 8, day: 30 }, 'morak', 40, facts())).toBeNull();
  });

  it('저장 정리: 장 수는 2부 길이까지, 손길 들은 주민은 3장에서만', () => {
    const c = cleanCollection({
      found: {},
      rewarded: 0,
      filled: true,
      town2: { ch: 2, day: 5, met: ['bori', 'solip', 'x', 'bori'] },
    });
    expect(c.town2).toEqual({ ch: 2, day: 5, met: ['bori'] });
    expect(cleanCollection({ found: {}, town2: { ch: 99, day: 5, met: ['bori'] } }).town2).toEqual({
      ch: TOWN2_CHAPTERS.length,
      day: 5,
    });
  });

  it('보상·칭호: 등불나무 지기, 마을 이야기꾼(1·2부 + 주민 이야기), 꽃 칭호 둘', () => {
    expect(itemById(TOWN2_GIFT)?.name).toBe('등불나무 묘목');
    expect(itemSources(TOWN2_GIFT).join()).toContain('2부');
    expect(houseStyleById(TOWN2_STYLE)?.name).toBe('등불나무 벽지');
    const t2 = { ch: TOWN2_CHAPTERS.length, day: 30 };
    const title = (b?: ResidentBonds, town?: TownStoryProgress, town2?: TownStoryProgress) =>
      playerTitle(emptySkills(), undefined, b, undefined, undefined, town, undefined, town2);
    expect(title(undefined, done1)).toBe(TOWN_TITLE);
    expect(title(undefined, done1, t2)).toBe(TOWN2_TITLE);
    const tales = Object.fromEntries(
      Object.keys(RESIDENT_TALES).map((id) => [
        id,
        { points: 500, talkDay: -1, gifted: 5, tale: { n: 4, f: 2 as const, day: 1 } },
      ]),
    );
    expect(title(tales, done1, t2)).toBe(STORYTELLER_TITLE);
    const flowers = Object.fromEntries(
      Object.keys(FAV_FLOWERS).map((id) => [
        id,
        { points: 0, talkDay: -1, gifted: 0, favKnown: true },
      ]),
    );
    expect(title(flowers)).toBe(FLOWER_HEART_TITLE);
    const vases = Object.fromEntries(
      Object.keys(FAV_VASES).map((id) => [
        id,
        { points: 0, talkDay: -1, gifted: 0, vaseSent: true },
      ]),
    );
    expect(title(vases)).toBe(VASE_OWNER_TITLE);
  });
});
