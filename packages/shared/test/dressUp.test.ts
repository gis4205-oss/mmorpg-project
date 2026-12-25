// 반려동물 옷 · 캐릭터 장신구 · 시세 찜 · 축제 등불 · 숨은 길 뒷이야기 (프로토콜 164)
import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  FEST_IDS,
  FEST_LANTERN_TITLE,
  MARKET_FAV_BONUS,
  OUTFIT_ITEMS,
  PET_CLOTHES,
  SEASONS,
  SECRETS,
  SECRET_TALE_CHAPTERS,
  SECRET_TALE_GIFT,
  SECRET_TALE_TITLE,
  TOWN3_CHAPTERS,
  TOWN_RESIDENTS,
  addPetClothes,
  cleanCollection,
  cleanPet,
  decodeOutfit,
  earnedTitles,
  emptyCollection,
  emptySkills,
  encodeOutfit,
  festLanternProblem,
  festLanternTitleDone,
  festOfDay,
  itemById,
  marketFavProblem,
  marketFavToday,
  marketMult,
  marketPicksFor,
  outfitFromLook,
  outfitStock,
  petClothesProblem,
  petClothesStock,
  petLook,
  petWearProblem,
  secretTaleDone,
  secretTaleStep,
  starterWardrobe,
  wearPet,
  wearProblem,
  type MarketPick,
  type Pet,
  type SecretRecord,
  type TownFacts,
  type TownStoryProgress,
} from '../src/index.ts';

const pet = (o: Partial<Pet> = {}): Pet => ({
  kind: 'dog',
  coat: 'brown',
  name: '콩이',
  hearts: 3,
  petDay: 1,
  fedDay: 1,
  giftDay: 1,
  ...o,
});

describe('반려동물 옷', () => {
  it('계절마다 살 것이 있고, id가 겹치지 않음', () => {
    for (const s of SEASONS) expect(petClothesStock(s).length).toBeGreaterThanOrEqual(2);
    expect(new Set(PET_CLOTHES.map((c) => c.id)).size).toBe(PET_CLOTHES.length);
  });
  it('반려동물이 있어야 사고, 같은 옷은 한 번, 계절이 아니면 못 삼', () => {
    expect(petClothesProblem(null, 'bow', 'spring')).toContain('반려동물');
    expect(petClothesProblem(pet(), 'crown', 'spring')).toContain('없는');
    expect(petClothesProblem(pet(), 'straw', 'winter')).toContain('계절');
    expect(petClothesProblem(pet(), 'bow', 'winter')).toBeNull();
    expect(petClothesProblem(addPetClothes(pet(), 'bow'), 'bow', 'winter')).toContain('이미');
  });
  it('가진 옷만 입히고, 벗기면 칸이 사라짐 (계절이 지나도 입을 수 있음)', () => {
    const p = addPetClothes(addPetClothes(pet(), 'scarf'), 'bow');
    expect(p.clothes).toEqual(['bow', 'scarf']);
    expect(petWearProblem(p, 'knit')).toContain('아직');
    expect(petWearProblem(p, 7)).not.toBeNull();
    expect(petWearProblem(p, 'scarf')).toBeNull();
    const on = wearPet(p, 'scarf');
    expect(petLook(on)).toBe('dog:brown::scarf');
    expect(petLook({ ...on, collar: 'blue' })).toBe('dog:brown:blue:scarf');
    expect(petWearProblem(on, '')).toBeNull();
    expect(wearPet(on, '')).toEqual(p);
  });
  it('저장 값 정리: 모르는 옷·갖지 않은 옷은 버림, 옛 값은 그대로', () => {
    expect(cleanPet(pet())).toEqual(pet());
    const on = wearPet(addPetClothes(pet(), 'knit'), 'knit');
    expect(cleanPet(JSON.parse(JSON.stringify(on)))).toEqual(on);
    expect(cleanPet({ ...pet(), clothes: ['crown', 'bow', 3], wear: 'scarf' })).toEqual({
      ...pet(),
      clothes: ['bow'],
    });
    expect(cleanPet({ ...pet(), clothes: 'bow', wear: 'bow' })).toEqual(pet());
  });
});

describe('캐릭터 장신구', () => {
  const base = outfitFromLook(0);
  const owned = [...starterWardrobe(0), 'glasses_brown', 'backpack_green'];
  it('장신구가 없으면 예전과 같은 글 (9칸), 있으면 13칸 — 되돌리면 같음', () => {
    expect(encodeOutfit(base).split('.')).toHaveLength(9);
    const both = {
      ...base,
      acc: 'glasses',
      accColor: 'brown',
      pack: 'backpack',
      packColor: 'green',
    } as const;
    expect(encodeOutfit(both)).toBe(`${encodeOutfit(base)}.glasses.brown.backpack.green`);
    expect(decodeOutfit(encodeOutfit(both))).toEqual(both);
    const one = { ...base, pack: 'satchel', packColor: 'navy' } as const;
    expect(decodeOutfit(encodeOutfit(one))).toEqual(one);
  });
  it('깨진 글은 null', () => {
    const c = encodeOutfit(base);
    for (const tail of [
      '.glasses',
      '.glasses.brown.none',
      '.crown.brown.none.brown',
      '.glasses.gold.none.brown',
      '.none.brown.none.brown.x',
    ])
      expect(decodeOutfit(c + tail)).toBeNull();
  });
  it('가진 것만 할 수 있음', () => {
    expect(wearProblem({ ...base, acc: 'glasses', accColor: 'brown' }, owned, 0)).toBeNull();
    expect(wearProblem({ ...base, acc: 'glasses', accColor: 'navy' }, owned, 0)).toContain('장식');
    expect(wearProblem({ ...base, acc: 'glasses' }, owned, 0)).toContain('장식');
    expect(wearProblem({ ...base, pack: 'satchel', packColor: 'brown' }, owned, 0)).toContain(
      '가방',
    );
    expect(wearProblem({ ...base, pack: 'backpack', packColor: 'green' }, owned, 0)).toBeNull();
  });
  it('계절마다 장식과 가방을 팖', () => {
    for (const s of SEASONS)
      for (const slot of ['acc', 'pack'])
        expect(outfitStock(s).some((i) => i.slot === slot)).toBe(true);
    expect(OUTFIT_ITEMS.find((i) => i.id === 'hairpin_yellow')!.name).toBe('노랑 꽃 머리핀');
  });
});

describe('시세 찜', () => {
  const picks: MarketPick[] = [
    { itemId: 'potato', kind: 'crop', mult: 1.4 },
    { itemId: 'carp', kind: 'fish', mult: 1.3 },
  ];
  it('찜한 것만 배수가 오르고, 그날만', () => {
    const f = { day: 10, itemId: 'potato' };
    const mine = marketPicksFor(picks, f, 10);
    expect(marketMult(mine, 'potato')).toBe(1.7);
    expect(marketMult(mine, 'potato_star')).toBe(1.7);
    expect(marketMult(mine, 'carp')).toBe(1.3);
    expect(marketPicksFor(picks, f, 11)).toEqual(picks);
    expect(marketFavToday(f, 10, picks)).toBe('potato');
    expect(marketFavToday(f, 11, picks)).toBeNull();
    expect(MARKET_FAV_BONUS).toBeLessThanOrEqual(0.3);
  });
  it('하루 한 번, 오늘의 셋 가운데서만. 시계를 되돌려도 다시 열리지 않음', () => {
    expect(marketFavProblem(undefined, picks, 'potato', 10)).toBeNull();
    expect(marketFavProblem(undefined, picks, 'corn', 10)).toContain('귀한 것만');
    expect(marketFavProblem(undefined, picks, null, 10)).not.toBeNull();
    expect(marketFavProblem({ day: 10, itemId: 'potato' }, picks, 'carp', 10)).toContain('벌써');
    expect(marketFavProblem({ day: 12, itemId: 'potato' }, picks, 'carp', 10)).toContain('벌써');
    expect(marketFavProblem({ day: 9, itemId: 'potato' }, picks, 'carp', 10)).toBeNull();
    // 업데이트로 후보가 바뀌어 오늘 찜한 것이 귀한 것에서 빠졌으면 다시 고름
    const gone = { day: 10, itemId: 'corn' };
    expect(marketFavToday(gone, 10, picks)).toBeNull();
    expect(marketFavProblem(gone, picks, 'carp', 10)).toBeNull();
  });
});

describe('축제 등불', () => {
  const done: TownStoryProgress = { ch: TOWN3_CHAPTERS.length, day: 1 };
  it('축제 이레 동안만, 3부를 마친 사람만, 축제마다 한 해에 한 번', () => {
    for (let s = 0; s < 4; s++) {
      const first = s * DAYS_PER_SEASON;
      expect(festOfDay(first + 20)).toBeUndefined();
      expect(festOfDay(first + 21)!.season).toBe(SEASONS[s]);
      expect(festOfDay(first + 27)!.season).toBe(SEASONS[s]);
    }
    expect(festLanternProblem(done, undefined, 5)).toContain('축제');
    expect(festLanternProblem(undefined, undefined, 22)).toContain('3부');
    expect(festLanternProblem(done, undefined, 22)).toBeNull();
    const id = festOfDay(22)!.id;
    expect(festLanternProblem(done, { [id]: 0 }, 23)).toContain('벌써');
    expect(festLanternProblem(done, { [id]: 0 }, 22 + DAYS_PER_YEAR)).toBeNull();
    // 게임 시계가 앞 해로 되돌아가도 다시 열리지 않음
    expect(festLanternProblem(done, { [id]: 1 }, 23)).toContain('벌써');
  });
  it('네 축제에 다 달면 칭호', () => {
    const all = Object.fromEntries(FEST_IDS.map((id) => [id, 0]));
    expect(festLanternTitleDone(all)).toBe(true);
    expect(festLanternTitleDone({ harvest: 3 })).toBe(false);
  });
});

describe('숨은 길 뒷이야기', () => {
  const all = Object.fromEntries(SECRETS.map((s) => [s.id, 1])) as SecretRecord;
  const facts = (o: Partial<TownFacts> = {}): TownFacts => ({
    bonds: undefined,
    stars: [],
    copper: false,
    hour: 18,
    weather: 'wind',
    ...o,
  });
  it('쪽지 넷을 다 찾아야 시작, 다섯 주민에게 하나씩, 하루 한 장', () => {
    expect(secretTaleStep({ cairn: 1 }, undefined, 'solip', 5, facts())).toBeNull();
    expect(SECRET_TALE_CHAPTERS.map((c) => c.who).sort()).toEqual([...TOWN_RESIDENTS].sort());
    let p: TownStoryProgress | undefined;
    let day = 5;
    for (const c of SECRET_TALE_CHAPTERS) {
      const step = secretTaleStep(all, p, c.who!, day, facts());
      expect(step?.kind).toBe('done');
      p = { ch: (p?.ch ?? 0) + 1, day };
      const next = SECRET_TALE_CHAPTERS[p.ch];
      if (next) expect(secretTaleStep(all, p, next.who!, day, facts())).toBeNull();
      day++;
    }
    expect(secretTaleDone(p)).toBe(true);
    for (const id of TOWN_RESIDENTS) expect(secretTaleStep(all, p, id, day, facts())).toBeNull();
  });
  it('너울은 바람 부는 날, 모락은 저녁 — 아니면 이틀에 하루 귀띔', () => {
    const p3 = { ch: 3, day: 1 };
    const kinds = [10, 11].map(
      (d) => secretTaleStep(all, p3, 'neoul', d, facts({ weather: 'sunny' }))?.kind,
    );
    expect(kinds.filter((k) => k === 'hint')).toHaveLength(1);
    const p4 = { ch: 4, day: 1 };
    for (const hour of [16, 21])
      expect(
        [10, 11].some((d) => secretTaleStep(all, p4, 'morak', d, facts({ hour }))?.kind === 'done'),
      ).toBe(false);
    expect(itemById(SECRET_TALE_GIFT.itemId)?.name).toBe('호박수프');
  });
});

it('도감 저장 값: 새 칸 셋은 그대로, 이상한 값은 버림', () => {
  const c = {
    ...emptyCollection(),
    secretTale: { ch: 2, day: 30 },
    festLantern: { harvest: 1 },
    marketFav: { day: 9, itemId: 'potato' },
  };
  expect(cleanCollection(JSON.parse(JSON.stringify(c)))).toEqual(c);
  const bad = cleanCollection({
    ...emptyCollection(),
    secretTale: { ch: 'x' },
    festLantern: { harvest: -1, moon: 3 },
    marketFav: { day: 1.5, itemId: 'potato' },
  });
  expect(bad.secretTale).toBeUndefined();
  expect(bad.festLantern).toBeUndefined();
  expect(bad.marketFav).toBeUndefined();
});

it('칭호 둘: 뒷이야기를 다 들음, 네 축제 등불', () => {
  const u = undefined;
  const got = (tale?: TownStoryProgress, rec?: Record<string, number>) =>
    earnedTitles(emptySkills(), u, u, u, u, u, u, u, u, u, u, u, u, u, u, u, u, u, tale, rec);
  expect(got()).toEqual([]);
  expect(got({ ch: SECRET_TALE_CHAPTERS.length, day: 1 })).toEqual([SECRET_TALE_TITLE]);
  expect(got(u, Object.fromEntries(FEST_IDS.map((id) => [id, 1])))).toEqual([FEST_LANTERN_TITLE]);
});
