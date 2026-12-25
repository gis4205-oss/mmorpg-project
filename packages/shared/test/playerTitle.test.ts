// 이름 아래 칭호 고르기 (playerTitle.ts)
import { describe, expect, it } from 'vitest';
import {
  HEN_TITLE,
  KING_CROPS,
  KING_TITLE,
  SKILL_TITLES,
  TITLE_NONE,
  allTitles,
  cleanCollection,
  cleanTitlePick,
  earnedTitles,
  emptySkills,
  newCoop,
  playerTitle,
  shownTitle,
  titlePickProblem,
  type Coop,
  type SkillXp,
} from '../src/index.ts';

const u = undefined;
const coop: Coop = { ...newCoop(0), friend: true };
const kings = Object.fromEntries(Object.keys(KING_CROPS).map((k) => [k, 1]));
const earned = (xp: SkillXp) =>
  earnedTitles(xp, u, u, u, u, u, u, u, u, u, u, u, u, u, kings, coop);

describe('칭호 고르기', () => {
  it('얻은 칭호를 모두 차례대로: 숙련도는 XP가 많은 것부터', () => {
    expect(earned(emptySkills())).toEqual([HEN_TITLE, KING_TITLE]);
    const xp = { ...emptySkills(), farming: 900_000, fishing: 999_999 };
    expect(earned(xp)).toEqual([SKILL_TITLES.fishing, SKILL_TITLES.farming, HEN_TITLE, KING_TITLE]);
    expect(playerTitle(xp)).toBe(SKILL_TITLES.fishing);
    expect(playerTitle(emptySkills())).toBe('');
  });

  it('고른 것이 이름 아래에: 안 골랐거나 지금 없는 것이면 맨 앞, 안 보이기도 됨', () => {
    const list = [HEN_TITLE, KING_TITLE];
    expect(shownTitle(list, u)).toBe(HEN_TITLE);
    expect(shownTitle(list, KING_TITLE)).toBe(KING_TITLE);
    expect(shownTitle(list, SKILL_TITLES.farming)).toBe(HEN_TITLE);
    expect(shownTitle(list, TITLE_NONE)).toBe('');
    expect(shownTitle([], u)).toBe('');
  });

  it('얻지 못한 칭호·이상한 값은 못 고름', () => {
    const list = [HEN_TITLE];
    for (const ok of ['', TITLE_NONE, HEN_TITLE]) expect(titlePickProblem(list, ok)).toBeNull();
    for (const bad of [KING_TITLE, '운영자', null, 3, {}, [HEN_TITLE]])
      expect(titlePickProblem(list, bad)).toContain('얻지 못한');
  });

  it('저장: 게임에 있는 칭호만 남기고, 고르지 않았으면 칸이 없음', () => {
    expect(new Set(allTitles()).size).toBe(allTitles().length);
    for (const t of [...allTitles(), TITLE_NONE]) expect(cleanTitlePick(t)).toBe(t);
    for (const bad of ['', '운영자', 3, null, u]) expect(cleanTitlePick(bad)).toBeUndefined();
    expect(cleanCollection({ title: KING_TITLE }).title).toBe(KING_TITLE);
    expect('title' in cleanCollection({ title: '운영자' })).toBe(false);
  });
});
