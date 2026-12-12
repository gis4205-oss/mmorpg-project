// 주민 이야기 둘째 장 (residentTales2.ts): 첫 장을 마치고 꾸밈까지 받은 다음 날부터, 조각마다 조건, 귀띔은 이틀에 하루
import { describe, expect, it } from 'vitest';
import {
  RESIDENT_TALES2,
  TALE2_TITLE,
  allTales2Done,
  cleanTale2,
  itemById,
  playerTitle,
  emptySkills,
  tale2Step,
  type ResidentBond,
  type TownFacts,
} from '../src/index.ts';

const facts = (f: Partial<TownFacts> = {}): TownFacts => ({
  bonds: undefined,
  stars: [],
  copper: false,
  hour: 8,
  weather: 'sunny',
  ...f,
});
const done = (day: number): ResidentBond => ({
  points: 500,
  talkDay: -1,
  gifted: 5,
  tale: { n: 4, f: 2, g: 1, day },
});
const have = () => true;

describe('주민 이야기 둘째 장', () => {
  it('다섯 주민 모두, 꾸밈은 아이템이고 부탁 물건도 있는 아이템', () => {
    expect(Object.keys(RESIDENT_TALES2).sort()).toEqual(
      ['bori', 'morak', 'mulgyeol', 'neoul', 'solip'].sort(),
    );
    for (const tale of Object.values(RESIDENT_TALES2)) {
      expect(itemById(tale.gift)).toBeTruthy();
      for (const n of tale.needs) expect(itemById(n.itemId), n.itemId).toBeTruthy();
      expect(tale.pieces).toHaveLength(3);
    }
  });

  it('첫 장을 마치고 꾸밈을 받은 다음 날부터', () => {
    expect(
      tale2Step('bori', { ...done(10), tale: { n: 4, f: 2, day: 9 } }, 11, facts(), have),
    ).toBeNull();
    expect(tale2Step('bori', done(10), 10, facts(), have)).toBeNull();
    expect(tale2Step('bori', done(10), 11, facts({ hour: 8 }), have)).toEqual({
      kind: 'piece',
      index: 0,
      line: RESIDENT_TALES2.bori!.pieces[0].line,
    });
  });

  it('조건이 모자라면 이틀에 하루 귀띔, 하루에 한 조각, 셋 다음 날 부탁', () => {
    const tale = RESIDENT_TALES2.solip!;
    const calm = facts({ weather: 'sunny' });
    // 첫 조각은 바람 부는 날
    const even = tale2Step('solip', done(1), 10, calm, have);
    const odd = tale2Step('solip', done(1), 11, calm, have);
    expect([even, odd]).toContainEqual({ kind: 'hint', line: tale.pieces[0].hint });
    expect([even, odd]).toContain(null);
    // 같은 날 두 조각은 안 됨
    const b1 = { ...done(1), tale2: { n: 1, day: 10 } };
    expect(tale2Step('solip', b1, 10, facts({ hour: 8 }), have)).toBeNull();
    expect(tale2Step('solip', b1, 11, facts({ hour: 8 }), have)?.kind).toBe('piece');
    const b3 = { ...done(1), tale2: { n: 3, day: 10 } };
    expect(tale2Step('solip', b3, 11, calm, have)).toEqual({ kind: 'ask', line: tale.ask });
    // 부탁을 들은 뒤엔 물건이 있을 때만 건넴
    const asked = { ...done(1), tale2: { n: 3, f: 1 as const, day: 11 } };
    expect(tale2Step('solip', asked, 11, calm, () => false)).toBeNull();
    expect(tale2Step('solip', asked, 11, calm, have)).toEqual({
      kind: 'deliver',
      line: tale.thanks,
    });
    // 마쳤는데 꾸밈을 못 받았으면 꾸밈
    const fin = { ...done(1), tale2: { n: 3, f: 2 as const, day: 11 } };
    expect(tale2Step('solip', fin, 12, calm, have)?.kind).toBe('gift');
    expect(
      tale2Step('solip', { ...fin, tale2: { ...fin.tale2, g: 1 as const } }, 12, calm, have),
    ).toBeNull();
  });

  it('조각 조건: 계절·무지개·도감·가방', () => {
    const b = (n: number) => ({ ...done(1), tale2: { n, day: 1 } });
    expect(tale2Step('bori', b(1), 5, facts({ season: 'spring' }), have)?.kind).toBe('piece');
    expect(tale2Step('morak', b(1), 5, facts({ season: 'winter' }), have)?.kind).toBe('piece');
    expect(tale2Step('neoul', b(2), 5, facts({ sky: 'rainbow' }), have)?.kind).toBe('piece');
    expect(tale2Step('mulgyeol', b(2), 5, facts({ found: ['sea_bream'] }), have)?.kind).toBe(
      'piece',
    );
    expect(
      tale2Step('bori', b(2), 5, facts({ count: (id) => (id === 'berry_jam' ? 1 : 0) }), have)
        ?.kind,
    ).toBe('piece');
  });

  it('다섯 다 마치면 칭호, 값 정리', () => {
    const bonds = Object.fromEntries(
      Object.keys(RESIDENT_TALES2).map((id) => [
        id,
        { ...done(1), tale2: { n: 3, f: 2 as const, g: 1 as const, day: 3 } },
      ]),
    );
    expect(allTales2Done(bonds)).toBe(true);
    expect(playerTitle(emptySkills(), undefined, bonds)).toBe(TALE2_TITLE);
    expect(cleanTale2({ n: 9, f: 2, g: 1, day: 4 })).toEqual({ n: 3, f: 2, g: 1, day: 4 });
    expect(cleanTale2({ n: 2, f: 2, day: 4 })).toEqual({ n: 2, day: 4 });
    expect(cleanTale2({ n: 'x', day: 4 })).toBeUndefined();
  });
});
