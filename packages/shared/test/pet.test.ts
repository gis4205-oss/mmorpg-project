import { describe, expect, it } from 'vitest';
import {
  PET_GIFTS,
  PET_HOUSE_ITEM,
  PET_KINDS,
  PET_MAX_HEARTS,
  PET_MEET_XP,
  PET_TITLE,
  PET_COLLARS,
  PET_TRICKS,
  PET_TRICK_TITLE,
  collarProblem,
  petLook,
  petTricksDone,
  practiceProblem,
  practiceTrick,
  trickKnown,
  cleanPet,
  cleanPetName,
  emptySkills,
  feedPet,
  itemById,
  itemSources,
  loadPet,
  patPet,
  petGiftDue,
  petHeartNews,
  petNameProblem,
  petWaiting,
  playerTitle,
  type Pet,
} from '../src/index.ts';

const pet = (over: Partial<Pet> = {}): Pet => ({
  kind: 'dog',
  coat: 'brown',
  name: '초코',
  hearts: 0,
  petDay: -1,
  fedDay: -1,
  giftDay: -1,
  ...over,
});

describe('반려동물', () => {
  it('간식·선물·꾸미기 아이템은 모두 있고, 반려동물 집은 팔 수 없음', () => {
    for (const k of Object.values(PET_KINDS))
      for (const id of k.likes) expect(itemById(id), id).toBeTruthy();
    for (const id of PET_GIFTS) expect(itemById(id)!.sellPrice, id).toBeLessThanOrEqual(15);
    expect(itemById(PET_HOUSE_ITEM)).toMatchObject({ kind: 'decor', sellPrice: 0, bound: true });
    expect(itemSources(PET_HOUSE_ITEM)).toEqual(['섬의 반려동물과 하트 10이 되면']);
  });

  it('숙련도가 조금 쌓이고 아직 없을 때만 바구니가 기다림', () => {
    const xp = { ...emptySkills(), farming: PET_MEET_XP };
    expect(petWaiting(null, xp)).toBe(true);
    expect(petWaiting(null, emptySkills())).toBe(false);
    expect(petWaiting(pet(), xp)).toBe(false);
    // 읽을 수 없는 저장(새 버전)은 덮어쓰지 않음
    expect(petWaiting(undefined, xp)).toBe(false);
  });

  it('하루 한 번 쓰다듬기·한 번 간식, 하트는 최대 10', () => {
    const a = patPet(pet(), 5)!;
    expect(a).toMatchObject({ gained: true, reward: false, pet: { hearts: 1, petDay: 5 } });
    expect(patPet(a.pet, 5)).toBeNull();
    expect(patPet(a.pet, 6)!.pet.hearts).toBe(2);
    const b = feedPet(a.pet, 'carrot', 5)!;
    expect(b.pet).toMatchObject({ hearts: 2, fedDay: 5, petDay: 5 });
    expect(feedPet(b.pet, 'carrot', 5)).toBeNull();
    expect(feedPet(a.pet, 'crucian', 5)).toBeNull();
    expect(feedPet(a.pet, undefined, 5)).toBeNull();
    const top = patPet(pet({ hearts: PET_MAX_HEARTS - 1 }), 5)!;
    expect(top.reward).toBe(true);
    // 하트 10 선물은 한 번만
    expect(feedPet(top.pet, 'carrot', 6)).toMatchObject({ gained: false, reward: false });
  });

  it('하트 6부터 하루 한 번 물고 오고, 3·6·10에 알림', () => {
    expect(petGiftDue(pet({ hearts: 5 }), 3)).toBe(false);
    expect(petGiftDue(pet({ hearts: 6 }), 3)).toBe(true);
    expect(petGiftDue(pet({ hearts: 6, giftDay: 3 }), 3)).toBe(false);
    const news = Array.from({ length: 11 }, (_, h) => petHeartNews(pet({ hearts: h })) !== null);
    expect(news.flatMap((n, h) => (n ? [h] : []))).toEqual([3, 6, 10]);
  });

  it('이름: 여덟 글자까지, 보이지 않는 글자·금칙어는 안 됨', () => {
    expect(cleanPetName('  초코\u200b\n ')).toBe('초코');
    expect(petNameProblem('초코')).toBeNull();
    expect(petNameProblem(cleanPetName('\u3164'))).toContain('지어 주세요');
    expect(petNameProblem(cleanPetName(undefined))).not.toBeNull();
    expect(petNameProblem('가나다라마바사아')).toBeNull();
    expect(petNameProblem('가나다라마바사아자')).toContain('8글자');
    expect(petNameProblem(cleanPetName('시 발'))).toContain('지어 줄 수 없어요');
    expect(petNameProblem(cleanPetName('ｆｕｃｋ'))).toContain('지어 줄 수 없어요');
  });

  it('저장 값 읽기: 이상한 값은 고치고, 모르는 종류는 undefined', () => {
    expect(loadPet(null)).toBeNull();
    expect(loadPet(undefined)).toBeNull();
    expect(loadPet({ kind: 'dragon', name: '용' })).toBeUndefined();
    expect(loadPet([])).toBeUndefined();
    expect(
      cleanPet({ kind: 'cat', coat: 'neon', name: '  ', hearts: 99, petDay: 'x', fedDay: -7 }),
    ).toEqual({
      kind: 'cat',
      coat: 'cheese',
      name: '고양이',
      hearts: PET_MAX_HEARTS,
      petDay: -1,
      fedDay: -1,
      giftDay: -1,
    });
    const p = pet({ hearts: 4, petDay: 9, fedDay: 8, giftDay: 7 });
    expect(cleanPet(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('하트 10이면 칭호', () => {
    const u = undefined;
    const title = (p: Pet | null) => playerTitle(emptySkills(), u, u, u, u, u, u, u, u, u, u, u, p);
    expect(title(pet({ hearts: 10 }))).toBe(PET_TITLE);
    expect(title(pet({ hearts: 9 }))).toBe('');
    expect(title(null)).toBe('');
  });

  it('재주: 하트가 차야 가르치고, 하루 한 번씩 연습해 배움', () => {
    const sit = PET_TRICKS[0]!;
    expect(practiceProblem(pet({ hearts: sit.hearts - 1 }), sit, 3)).toContain('친해지면');
    let p = pet({ hearts: PET_MAX_HEARTS });
    for (let day = 1; day <= sit.need; day++) {
      expect(trickKnown(p, sit)).toBe(false);
      expect(practiceProblem(p, sit, day)).toBeNull();
      p = practiceTrick(p, sit, day);
      expect(practiceProblem(p, PET_TRICKS[1]!, day)).toContain('내일');
    }
    expect(trickKnown(p, sit)).toBe(true);
    expect(petTricksDone(p)).toBe(false);
    // 마지막 재주도 하트를 다 채우기 전에 열림
    expect(Math.max(...PET_TRICKS.map((x) => x.hearts))).toBeLessThan(PET_MAX_HEARTS);
  });

  it('목줄: 별 목줄은 재주를 다 배운 아이만, 칭호도', () => {
    const tricks = Object.fromEntries(PET_TRICKS.map((x) => [x.id, x.need]));
    for (const c of PET_COLLARS.filter((x) => !x.tricks))
      expect(collarProblem(pet(), c.id)).toBeNull();
    expect(collarProblem(pet(), 'star')).toContain('재주');
    expect(collarProblem(pet({ tricks }), 'star')).toBeNull();
    expect(collarProblem(pet(), '없는색')).toContain('없는');
    expect(petLook(pet())).toBe('dog:brown');
    expect(petLook(pet({ collar: 'blue' }))).toBe('dog:brown:blue');
    expect(PET_TRICK_TITLE).toBe('재주 선생님');
    expect(petTricksDone(pet({ tricks }))).toBe(true);
  });

  it('재주·목줄을 저장했다 읽음, 모르는 것은 버림', () => {
    const p = pet({ tricks: { sit: 2, paw: 1 }, trickDay: 4, collar: 'pink' });
    expect(cleanPet(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(cleanPet({ ...pet(), tricks: { sit: 99, fly: 1, paw: 'x' }, collar: 'gold' })).toEqual(
      pet({ tricks: { sit: 2 } }),
    );
  });
});
