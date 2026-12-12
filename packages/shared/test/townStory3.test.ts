// 마을 이야기 3부 「계절을 다는 나무」 (townStory3.ts): 2부 다음 날부터, 계절 등불은 그 계절이거나 담은 물건, 쓰는 것은 같은 facts로
import { describe, expect, it } from 'vitest';
import {
  TOWN3_CHAPTERS,
  TOWN3_DAWN,
  TOWN3_GIFT,
  TOWN3_SEASON_LANTERNS,
  TOWN3_STYLE,
  TOWN3_TITLE,
  TOWN_RESIDENTS,
  cleanCollection,
  emptySkills,
  houseStyleById,
  itemById,
  playerTitle,
  town3Done,
  town3Step,
  town3Use,
  type TownFacts,
} from '../src/index.ts';

const bonds = (hearts: number) =>
  Object.fromEntries(
    TOWN_RESIDENTS.map((id) => [id, { points: hearts * 100, talkDay: -1, gifted: hearts }]),
  );
const facts = (f: Partial<TownFacts> = {}): TownFacts => ({
  bonds: bonds(4),
  stars: [],
  copper: false,
  hour: 8,
  weather: 'sunny',
  season: 'autumn',
  ...f,
});
const town2 = { ch: 8, day: 10 };

describe('마을 이야기 3부', () => {
  it('2부를 마친 다음 날부터 너울이 첫 장', () => {
    expect(town3Step({ ch: 7, day: 9 }, undefined, 'neoul', 20, facts())).toBeNull();
    expect(town3Step(town2, undefined, 'neoul', 10, facts())).toBeNull();
    expect(town3Step(town2, undefined, 'neoul', 11, facts())?.kind).toBe('done');
  });

  it('갈대 넷이 있어야 2장, 쓰는 것은 갈대 넷', () => {
    const p = { ch: 1, day: 11 };
    const few = facts({ count: (id) => (id === 'reed' ? 3 : 0) });
    expect(town3Step(town2, p, 'morak', 12, few)?.kind ?? null).not.toBe('done');
    const ok = facts({ count: (id) => (id === 'reed' ? 4 : 0) });
    expect(town3Step(town2, p, 'morak', 12, ok)?.kind).toBe('done');
    expect(town3Use(1, ok)).toEqual({ itemId: 'reed', n: 4 });
  });

  it('계절 등불: 그 계절이면 말만, 아니면 담은 물건 하나를 씀', () => {
    TOWN3_SEASON_LANTERNS.forEach((s, i) => {
      const ch = i + 2;
      const p = { ch, day: 11 };
      expect(TOWN3_CHAPTERS[ch]!.who).toBe(s.who);
      expect(itemById(s.keepsake), s.keepsake).toBeTruthy();
      const inSeason = facts({ season: s.season });
      expect(town3Step(town2, p, s.who, 12, inSeason)?.kind).toBe('done');
      expect(town3Use(ch, inSeason)).toBeNull();
      const other = s.season === 'winter' ? 'spring' : 'winter';
      const off = facts({ season: other });
      expect(town3Step(town2, p, s.who, 12, off)?.kind ?? null).not.toBe('done');
      const carried = facts({ season: other, count: (id) => (id === s.keepsake ? 1 : 0) });
      expect(town3Step(town2, p, s.who, 12, carried)?.kind).toBe('done');
      expect(town3Use(ch, carried)).toEqual({ itemId: s.keepsake, n: 1 });
    });
  });

  it('7장 너울 ♥5·철 주괴, 끝 장은 다섯 주민 ♥4·새벽', () => {
    const iron = (id: string) => (id === 'iron_bar' ? 1 : 0);
    expect(
      town3Step(town2, { ch: 6, day: 11 }, 'neoul', 12, facts({ count: iron }))?.kind ?? null,
    ).not.toBe('done');
    expect(
      town3Step(town2, { ch: 6, day: 11 }, 'neoul', 12, facts({ bonds: bonds(5), count: iron }))
        ?.kind,
    ).toBe('done');
    const last = { ch: 7, day: 11 };
    expect(town3Step(town2, last, 'mulgyeol', 12, facts({ hour: TOWN3_DAWN[0] }))?.kind).toBe(
      'done',
    );
    expect(
      town3Step(town2, last, 'mulgyeol', 12, facts({ hour: TOWN3_DAWN[1] }))?.kind ?? null,
    ).not.toBe('done');
    expect(
      town3Step(town2, last, 'mulgyeol', 12, facts({ bonds: bonds(3), hour: 5 }))?.kind ?? null,
    ).not.toBe('done');
  });

  it('끝: 칭호·바닥·꾸밈, 도감 정리', () => {
    const p = { ch: TOWN3_CHAPTERS.length, day: 20 };
    expect(town3Done(p)).toBe(true);
    expect(
      playerTitle(
        emptySkills(),
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        p,
      ),
    ).toBe(TOWN3_TITLE);
    expect(houseStyleById(TOWN3_STYLE)?.part).toBe('floor');
    expect(itemById(TOWN3_GIFT)).toBeTruthy();
    const c = cleanCollection({ found: {}, rewarded: 0, town3: { ch: 99, day: 3, sent: true } });
    expect(c.town3).toEqual({ ch: TOWN3_CHAPTERS.length, day: 3, sent: true });
  });
});
