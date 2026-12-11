// 이야기 (docs/STORY.md): 주민 이야기 residentTales.ts · 마을 이야기 townStory.ts
import { describe, expect, it } from 'vitest';
import {
  RESIDENTS,
  RESIDENT_TALES,
  TALE_FIRST_HEART,
  TALE_TITLE,
  TOWN_CHAPTERS,
  TOWN_KEY_ITEM,
  TOWN_LETTER,
  TOWN_RESIDENTS,
  TOWN_STYLE,
  TOWN_TITLE,
  MAIL_TEXT_MAX,
  allTalesDone,
  cleanResidentBonds,
  cleanTale,
  cleanTownStory,
  cleanCollection,
  emptySkills,
  houseStyleById,
  itemById,
  playerTitle,
  taleStep,
  townBoxDue,
  townDone,
  townLetterDue,
  townStep,
  type ResidentBond,
  type ResidentBonds,
  type TownFacts,
} from '../src/index.ts';

const bond = (hearts: number, more: Partial<ResidentBond> = {}): ResidentBond => ({
  points: hearts * 100,
  talkDay: -1,
  gifted: 0,
  chats: [1, 2, 3, 4, 5].filter((h) => h <= hearts),
  ...more,
});

describe('주민 이야기', () => {
  it('다섯 주민 모두 이야기·조각 넷·있는 아이템으로 부탁', () => {
    expect(Object.keys(RESIDENT_TALES).sort()).toEqual(RESIDENTS.map((r) => r.id).sort());
    for (const tale of Object.values(RESIDENT_TALES)) {
      expect(tale.pieces).toHaveLength(4);
      for (const n of tale.needs) expect(itemById(n.itemId), n.itemId).toBeTruthy();
      if (tale.also) expect(RESIDENTS.some((r) => r.id === tale.also!.id)).toBe(true);
    }
  });
  it('조각은 하트·그 하트의 대화를 마친 뒤 하루에 하나, 다 들으면 부탁, 가지고 오면 건넴', () => {
    const none = () => false;
    const all = () => true;
    // 하트 1이면 아직
    expect(taleStep('bori', bond(1), 10, none)).toBeNull();
    // 하트 2인데 하트 2 대화를 안 마침
    expect(taleStep('bori', bond(2, { chats: [1] }), 10, none)).toBeNull();
    expect(taleStep('bori', bond(2), 10, none)).toEqual({
      kind: 'piece',
      index: 0,
      line: RESIDENT_TALES.bori!.pieces[0],
    });
    // 같은 날 또는 안 됨, 다음 날 하트가 모자라면 안 됨
    expect(taleStep('bori', bond(2, { tale: { n: 1, day: 10 } }), 10, none)).toBeNull();
    expect(taleStep('bori', bond(2, { tale: { n: 1, day: 10 } }), 11, none)).toBeNull();
    expect(taleStep('bori', bond(3, { tale: { n: 1, day: 10 } }), 11, none)?.kind).toBe('piece');
    // 조각 넷 → 다음 날 부탁
    expect(taleStep('bori', bond(5, { tale: { n: 4, day: 10 } }), 10, none)).toBeNull();
    expect(taleStep('bori', bond(5, { tale: { n: 4, day: 10 } }), 11, none)).toEqual({
      kind: 'ask',
      line: RESIDENT_TALES.bori!.ask,
    });
    // 부탁을 들은 뒤엔 가지고 오면 같은 날도 건넴, 없으면 그냥 말
    const asked = bond(5, { tale: { n: 4, f: 1, day: 11 } });
    expect(taleStep('bori', asked, 11, none)).toBeNull();
    expect(taleStep('bori', asked, 11, all)?.kind).toBe('deliver');
    expect(taleStep('bori', bond(5, { tale: { n: 4, f: 2, g: 1, day: 11 } }), 20, all)).toBeNull();
    expect(taleStep('nobody', asked, 11, all)).toBeNull();
    expect(TALE_FIRST_HEART).toBe(2);
  });
  it('다섯 이야기를 모두 마치면 칭호, 저장 값 고치기', () => {
    const done: ResidentBonds = Object.fromEntries(
      RESIDENTS.map((r) => [r.id, bond(5, { tale: { n: 4, f: 2, day: 1 } })]),
    );
    expect(allTalesDone(done)).toBe(true);
    expect(playerTitle(emptySkills(), undefined, done)).toBe(TALE_TITLE);
    expect(allTalesDone({ ...done, bori: bond(5) })).toBe(false);
    expect(cleanTale({ n: 9, f: 3, day: 2 })).toEqual({ n: 4, day: 2 });
    expect(cleanTale({ n: 'x', day: 2 })).toBeUndefined();
    expect(
      cleanResidentBonds({ bori: { ...bond(5), tale: { n: 4, f: 1, day: 5 } } }).bori?.tale,
    ).toEqual({ n: 4, f: 1, day: 5 });
    // 꾸밈 받음 표시는 마친 뒤에만
    expect(cleanTale({ n: 4, f: 2, g: 1, day: 5 })).toEqual({ n: 4, f: 2, g: 1, day: 5 });
    expect(cleanTale({ n: 4, f: 1, g: 1, day: 5 })).toEqual({ n: 4, f: 1, day: 5 });
    expect(taleStep('bori', bond(5, { tale: { n: 4, f: 2, day: 5 } }), 9, () => true)?.kind).toBe(
      'gift',
    );
    expect(
      taleStep('bori', bond(5, { tale: { n: 4, f: 2, g: 1, day: 5 } }), 9, () => true),
    ).toBeNull();
    // 꾸밈은 팔 수 없는 꾸미기 아이템
    for (const t of Object.values(RESIDENT_TALES)) {
      expect(itemById(t.gift)?.kind).toBe('decor');
      expect(itemById(t.gift)?.sellPrice).toBe(0);
    }
    // 조각을 다 듣지 않았는데 부탁 표시가 있으면 버림 (부탁한 것을 빼 가지 않게)
    expect(cleanTale({ n: 2, f: 1, day: 5 })).toEqual({ n: 2, day: 5 });
    expect(
      taleStep('bori', bond(5, { tale: { n: 2, f: 1, day: 5 } }), 9, () => true)?.kind,
    ).not.toBe('deliver');
  });
});

const facts = (over: Partial<TownFacts> = {}): TownFacts => ({
  bonds: Object.fromEntries(TOWN_RESIDENTS.map((id) => [id, bond(3)])),
  stars: [],
  copper: false,
  hour: 8,
  ...over,
});

describe('마을 이야기 「첫 등불의 씨앗」', () => {
  it('여덟 장, 주민·아이템·보상이 있음, 편지는 우편 글 한도 안', () => {
    expect(TOWN_CHAPTERS).toHaveLength(8);
    for (const c of TOWN_CHAPTERS) {
      if (c.who) expect(RESIDENTS.some((r) => r.id === c.who)).toBe(true);
      for (const id of c.each ?? []) expect(c.lines?.[id]).toBeTruthy();
    }
    expect(itemById(TOWN_KEY_ITEM)).toBeTruthy();
    expect(houseStyleById(TOWN_STYLE)?.part).toBe('wall');
    expect(TOWN_LETTER.length).toBeLessThanOrEqual(MAIL_TEXT_MAX);
  });
  it('1장은 너울 ♥2, 다음 장은 다음 날부터, 다른 주민은 그냥 말', () => {
    const low = facts({ bonds: { neoul: bond(1) } });
    expect(townStep(undefined, 'neoul', 10, low)).toBeNull();
    expect(townStep(undefined, 'neoul', 10, facts())?.kind).toBe('done');
    expect(townStep(undefined, 'bori', 10, facts())).toBeNull();
    // 2장 모락: 1장을 마친 날은 안 되고 다음 날
    expect(townStep({ ch: 1, day: 10 }, 'morak', 10, facts())).toBeNull();
    expect(townStep({ ch: 1, day: 10 }, 'morak', 11, facts())).toMatchObject({
      kind: 'done',
      ch: 1,
    });
  });
  it('3장은 넷에게 한 번씩 (같은 날 여럿), 넷째가 마지막', () => {
    expect(townStep({ ch: 2, day: 11 }, 'morak', 12, facts())).toBeNull();
    expect(townStep({ ch: 2, day: 11 }, 'solip', 12, facts())).toMatchObject({
      kind: 'met',
      last: false,
    });
    const three = { ch: 2, day: 11, met: ['solip', 'mulgyeol', 'bori'] };
    expect(townStep(three, 'bori', 12, facts())).toBeNull();
    expect(townStep(three, 'neoul', 12, facts())).toMatchObject({ kind: 'met', last: true });
  });
  it('4장은 씨앗 주머니 자리를 봐야, 7장은 구리 주괴, 8장은 다섯 ♥3·아침 — 모자라면 이틀에 하루 귀띔', () => {
    const p4 = { ch: 3, day: 1 };
    // day + ch가 짝수인 날 귀띔
    expect(townStep(p4, 'neoul', 5, facts())?.kind).toBe('hint');
    expect(townStep(p4, 'neoul', 6, facts())).toBeNull();
    expect(townStep(p4, 'neoul', 6, facts({ stars: ['seed_pouch'] }))?.kind).toBe('done');
    const p7 = { ch: 6, day: 1 };
    expect(townStep(p7, 'neoul', 6, facts())?.kind).toBe('hint');
    expect(townStep(p7, 'neoul', 6, facts({ copper: true }))?.kind).toBe('done');
    const p8 = { ch: 7, day: 1 };
    expect(townStep(p8, 'bori', 5, facts())?.kind).toBe('done');
    expect(townStep(p8, 'bori', 5, facts({ hour: 13 }))).toEqual({
      kind: 'hint',
      line: TOWN_CHAPTERS[7]!.hint!(facts({ hour: 13 })),
    });
    expect(townStep(p8, 'bori', 5, facts({ bonds: { bori: bond(5) } }))?.line).toContain('덜 친한');
  });
  it('6장은 동굴에 들어가면 (다음 날), 끝나면 칭호·편지·저장 값 고치기', () => {
    expect(townBoxDue({ ch: 5, day: 3 }, 3)).toBe(false);
    expect(townBoxDue({ ch: 5, day: 3 }, 4)).toBe(true);
    expect(townBoxDue({ ch: 4, day: 3 }, 4)).toBe(false);
    const done = { ch: 8, day: 9 };
    expect(townDone(done)).toBe(true);
    expect(townLetterDue(done)).toBe(true);
    expect(townLetterDue({ ...done, sent: true })).toBe(false);
    expect(playerTitle(emptySkills(), undefined, undefined, undefined, undefined, done)).toBe(
      TOWN_TITLE,
    );
    expect(cleanTownStory({ ch: 99, day: 2, met: ['bori'], sent: true })).toEqual({
      ch: 8,
      day: 2,
      sent: true,
    });
    expect(cleanTownStory({ ch: 2, day: 2, met: ['bori', 'x', 'bori', 'morak'] })).toEqual({
      ch: 2,
      day: 2,
      met: ['bori'],
    });
    expect(cleanTownStory('x')).toBeUndefined();
    expect(cleanCollection({ found: {}, rewarded: 0, town: { ch: 3, day: 1 } }).town).toEqual({
      ch: 3,
      day: 1,
    });
  });
});
