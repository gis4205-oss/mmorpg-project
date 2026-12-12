// 축제 날 이야기 (festStories.ts): 때 고르기, 부탁 하루 한 번·그해 처음, 칭호, 정리
import { describe, expect, it } from 'vitest';
import {
  BLOSSOM_FEST,
  FEST_ERRANDS,
  FEST_HELPER_TITLE,
  FEST_IDS,
  FEST_LETTERS,
  FEST_TALK,
  HARVEST_FEST,
  SEASIDE_FEST,
  STARLIGHT_FEST,
  TOWN_RESIDENTS,
  cleanCollection,
  emptySkills,
  festEnd,
  festErrandDone,
  festErrandStep,
  festPhase,
  festStart,
  festTalkLine,
  festYear,
  itemById,
  playerTitle,
  residentLineFor,
  residentById,
} from '../src/index.ts';

const FESTS = [BLOSSOM_FEST, SEASIDE_FEST, HARVEST_FEST, STARLIGHT_FEST];
const y = 2;
const start = festStart(HARVEST_FEST, y);
const end = festEnd(HARVEST_FEST, y);

describe('축제 날 이야기', () => {
  it('네 축제 × 다섯 주민 × 네 줄, 부탁 물건·답례·편지가 다 있음', () => {
    expect(FESTS.map((f) => f.id).sort()).toEqual([...FEST_IDS].sort());
    for (const id of FEST_IDS) {
      for (const r of TOWN_RESIDENTS) {
        const l = FEST_TALK[id][r]!;
        expect(
          [l.first, l.mid, l.last, l.full].every((x) => x.length > 5),
          `${id} ${r}`,
        ).toBe(true);
      }
      const e = FEST_ERRANDS[id];
      expect(residentById(e.who)).toBeTruthy();
      for (const w of [...e.wants, e.gift]) expect(itemById(w.itemId), w.itemId).toBeTruthy();
      expect(FEST_LETTERS[id].length).toBeGreaterThan(20);
    }
  });

  it('첫날·가운데·마지막 날, 다 차면 다 참이 이김, 축제 밖은 없음', () => {
    expect(festPhase(HARVEST_FEST, start, 0)).toBe('first');
    expect(festPhase(HARVEST_FEST, start + 2, 10)).toBe('mid');
    expect(festPhase(HARVEST_FEST, end, 0)).toBe('last');
    expect(festPhase(HARVEST_FEST, start, HARVEST_FEST.goal)).toBe('full');
    expect(festPhase(HARVEST_FEST, start - 1, 0)).toBeNull();
    expect(festTalkLine('bori', HARVEST_FEST, start, 0)).toBe(FEST_TALK.harvest.bori!.first);
    expect(festTalkLine('bori', null, start, 0)).toBeUndefined();
  });

  it('축제 날엔 그날의 말 대신 축제 말 (생일·고마움이 먼저)', () => {
    const def = residentById('bori')!;
    const ctx = { helpedToday: false, festivalActive: false, sameField: false, hour: 9 };
    const festLine = FEST_TALK.harvest.bori!.mid;
    expect(residentLineFor(def, undefined, 5, 'autumn', 'sunny', { ...ctx, festLine })).toBe(
      festLine,
    );
    expect(
      residentLineFor(def, undefined, 5, 'autumn', 'sunny', {
        ...ctx,
        festLine,
        helpedToday: true,
      }),
    ).not.toBe(festLine);
  });

  it('부탁: 다 있으면 건넴(그해 처음만 first), 모자라면 짝수 시에만 부탁, 하루 한 번', () => {
    const all = (id: string) => (['pumpkin', 'sweet_potato', 'carrot'].includes(id) ? 1 : 0);
    const none = () => 0;
    expect(festErrandStep(HARVEST_FEST, 'solip', start, 8, undefined, all)).toBeNull();
    expect(festErrandStep(HARVEST_FEST, 'bori', start - 1, 8, undefined, all)).toBeNull();
    const s = festErrandStep(HARVEST_FEST, 'bori', start, 8, undefined, all);
    expect(s?.kind === 'deliver' && s.first).toBe(true);
    const p = festErrandDone(undefined, HARVEST_FEST, start);
    expect(festErrandStep(HARVEST_FEST, 'bori', start, 8, p, all)).toBeNull();
    const again = festErrandStep(HARVEST_FEST, 'bori', start + 1, 8, p, all);
    expect(again?.kind === 'deliver' && !again.first).toBe(true);
    expect(again?.line).toBe(FEST_ERRANDS.harvest.again);
    // 다음 해엔 다시 처음
    const next = festStart(HARVEST_FEST, y + 1);
    expect(festYear(next)).toBe(y + 1);
    const nextStep = festErrandStep(HARVEST_FEST, 'bori', next, 8, p, all);
    expect(nextStep?.kind === 'deliver' && nextStep.first).toBe(true);
    expect(festErrandStep(HARVEST_FEST, 'bori', start, 8, undefined, none)?.kind).toBe('ask');
    expect(festErrandStep(HARVEST_FEST, 'bori', start, 9, undefined, none)).toBeNull();
  });

  it('네 축제 부탁을 다 들어주면 칭호, 도감 정리', () => {
    let p = undefined as ReturnType<typeof festErrandDone> | undefined;
    for (const f of FESTS) p = festErrandDone(p, f, festStart(f, y));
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
        undefined,
        p,
      ),
    ).toBe(FEST_HELPER_TITLE);
    const c = cleanCollection({
      found: {},
      rewarded: 0,
      fest: { done: ['harvest', 'nope'], years: { harvest: 2, x: 3 }, day: -1 },
    });
    expect(c.fest).toEqual({ done: ['harvest'], years: { harvest: 2 } });
  });
});
