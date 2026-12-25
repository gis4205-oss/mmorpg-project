// 반려동물 (docs/GAME_DATA.md 31장): 섬 집 앞 바구니에서 만난 강아지·고양이 한 마리와 삶. 골드 없음, 한 사람에 한 마리.
// 하루 한 번 쓰다듬기·하루 한 번 좋아하는 간식으로 하트가 오르고(최대 10), 찾아오지 않아도 하트가 줄거나 아프지 않음.
// 판정은 서버, 화면은 같은 규칙으로 안내만. 저장은 Character.pet (JSON)
import type { Season } from './gameClock.ts';
import { baseItemId } from './items.ts';
import { josa } from './josa.ts';
import type { SkillXp } from './skills.ts';
import { cleanChat, filterBadWords, takeChars } from './social.ts';

export type PetKind = 'dog' | 'cat';

export interface PetKindDef {
  name: string;
  /** 고를 수 있는 털 무늬 (id는 저장·그림에 씀) */
  coats: readonly { id: string; name: string }[];
  /** 좋아하는 간식 */
  likes: readonly string[];
}

export const PET_KINDS: Record<PetKind, PetKindDef> = {
  dog: {
    name: '강아지',
    coats: [
      { id: 'brown', name: '밤색' },
      { id: 'white', name: '흰색' },
      { id: 'black', name: '검정' },
      { id: 'spotted', name: '점박이' },
    ],
    likes: ['carrot', 'sweet_potato', 'roasted_sweet_potato', 'baked_potato', 'apple'],
  },
  cat: {
    name: '고양이',
    coats: [
      { id: 'cheese', name: '치즈' },
      { id: 'gray', name: '잿빛' },
      { id: 'tuxedo', name: '턱시도' },
      { id: 'calico', name: '삼색' },
    ],
    likes: ['crucian', 'horse_mackerel', 'mackerel', 'ice_smelt', 'grilled_fish'],
  },
};

export const isPetKind = (v: unknown): v is PetKind => v === 'dog' || v === 'cat';
export const isPetCoat = (kind: PetKind, coat: unknown): coat is string =>
  PET_KINDS[kind].coats.some((c) => c.id === coat);

export interface Pet {
  kind: PetKind;
  coat: string;
  name: string;
  hearts: number;
  /** 주인이 마지막으로 쓰다듬은·간식을 준·선물을 물고 온 게임 날짜 (-1이면 아직) */
  petDay: number;
  fedDay: number;
  giftDay: number;
  /** 재주 연습한 날 수 (PET_TRICKS id → 수. need만큼이면 배움) */
  tricks?: Record<string, number>;
  /** 마지막으로 재주를 연습한 게임 날짜 */
  trickDay?: number;
  /** 목줄 (PET_COLLARS id). 없으면 처음 하고 온 목줄 */
  collar?: string;
  /** 옷가게에서 산 옷 (PET_CLOTHES id, 목록 차례) */
  clothes?: string[];
  /** 입은 옷 (없으면 맨몸) */
  wear?: string;
}

export const PET_NAME_MAX = 8;
export const PET_MAX_HEARTS = 10;
/** 이 하트부터 집 안에도 들어옴 */
export const PET_HOUSE_HEARTS = 3;
/** 이 하트부터 하루 한 번 작은 것을 물고 옴 */
export const PET_GIFT_HEARTS = 6;
/** 숙련도 합이 이만큼이면 집 앞에 바구니가 놓임 (섬 생활에 조금 익숙해졌을 때) */
export const PET_MEET_XP = 100;
/** 간식 한 번 = 채집 숙련도 XP (친해지기 동물과 같음) */
export const PET_FEED_XP = 8;
/** 하트 10이면 받는 꾸미기 (팔 수 없음)와 칭호 */
export const PET_HOUSE_ITEM = 'pet_house';
export const PET_TITLE = '발자국 단짝';
/** 물고 오는 것 (흔한 채집물 하나) */
export const PET_GIFTS = ['wildflower', 'twig', 'pinecone', 'wild_berry', 'stone'] as const;

/**
 * 재주: 하트가 오르면 하나씩 가르칠 수 있고, 게임 하루에 한 번 연습 (need일이면 배움). 배운 것은 언제든 보여 줌.
 * 골드·숙련도는 없음 — 다 배우면 별 목줄과 칭호
 */
export const PET_TRICKS: readonly PetTrick[] = [
  { id: 'sit', name: '앉아', hearts: 2, need: 2 },
  { id: 'paw', name: '손', hearts: 4, need: 2 },
  { id: 'spin', name: '빙글', hearts: 5, need: 3 },
  { id: 'roll', name: '구르기', hearts: 7, need: 3 },
  { id: 'sing', name: '노래', hearts: 9, need: 4 },
];
export interface PetTrick {
  id: string;
  name: string;
  /** 이 하트부터 가르칠 수 있음 */
  hearts: number;
  /** 연습할 날 수 */
  need: number;
}
export const PET_TRICK_TITLE = '재주 선생님';
/** 재주 하나를 보여 주는 시간 (그동안 다음 재주는 기다림) */
export const PET_TRICK_MS = 1_600;

/** 목줄 색. 별 목줄은 재주를 다 배운 아이만 */
export const PET_COLLARS: readonly { id: string; name: string; tricks?: true }[] = [
  { id: 'red', name: '빨강' },
  { id: 'orange', name: '주황' },
  { id: 'green', name: '초록' },
  { id: 'blue', name: '파랑' },
  { id: 'purple', name: '보라' },
  { id: 'pink', name: '분홍' },
  { id: 'star', name: '별', tricks: true },
];

/** 반려동물 옷 (마을 상점 옷가게에서 삼, 하나씩 입음). seasons가 있으면 그 계절에만 팖 — 입는 것은 언제나 */
export interface PetClothes {
  id: string;
  name: string;
  price: number;
  seasons?: readonly Season[];
  /** 옷가게에서 팔지 않고 만들어서 얻음 (knit.ts) */
  made?: true;
}
export const PET_CLOTHES: readonly PetClothes[] = [
  { id: 'bow', name: '나비 리본', price: 300 },
  { id: 'scarf', name: '빨간 목도리', price: 400, seasons: ['autumn', 'winter'] },
  { id: 'straw', name: '꼬마 밀짚모자', price: 500, seasons: ['summer'] },
  { id: 'wreath', name: '들꽃 화관', price: 600, seasons: ['spring'] },
  { id: 'raincoat', name: '노란 비옷', price: 800, seasons: ['spring', 'summer'] },
  { id: 'knit', name: '줄무늬 뜨개옷', price: 900, seasons: ['autumn', 'winter'] },
  { id: 'beanie', name: '방울 털모자', price: 0, made: true },
];
export const petClothesById = (id: unknown): PetClothes | undefined =>
  PET_CLOTHES.find((c) => c.id === id);
/** 이번 계절 옷가게에서 파는 반려동물 옷 */
export const petClothesStock = (season: Season) =>
  PET_CLOTHES.filter((c) => !c.made && (!c.seasons || c.seasons.includes(season)));

/** 이 옷을 살 수 없으면 이유 (골드는 따로) */
export function petClothesProblem(
  pet: Pet | null | undefined,
  id: unknown,
  season: Season,
): string | null {
  const c = petClothesById(id);
  if (!c) return '없는 옷이에요.';
  if (!pet) return '함께 사는 반려동물이 생기면 살 수 있어요.';
  if (pet.clothes?.includes(c.id)) return '이미 가지고 있는 옷이에요.';
  if (c.made) return '옷가게에서는 팔지 않는 옷이에요. 작업대에서 만들어요.';
  if (!petClothesStock(season).includes(c)) return '이번 계절에는 팔지 않는 옷이에요.';
  return null;
}

/** 산 옷을 더함 (목록 차례대로) */
export const addPetClothes = (pet: Pet, id: string): Pet => ({
  ...pet,
  clothes: PET_CLOTHES.filter((c) => c.id === id || pet.clothes?.includes(c.id)).map((c) => c.id),
});

/** 이 옷을 입힐 수 없으면 이유 ('' = 벗기) */
export function petWearProblem(pet: Pet, id: unknown): string | null {
  if (id === '') return null;
  if (!petClothesById(id)) return '없는 옷이에요.';
  return pet.clothes?.includes(id as string) ? null : '아직 가지고 있지 않은 옷이에요.';
}

/** 옷을 입히거나('' 이면) 벗김 */
export function wearPet(pet: Pet, id: string): Pet {
  const out = { ...pet };
  if (id) out.wear = id;
  else delete out.wear;
  return out;
}

/** 산 옷이 없던 때로 (옷이 생기기 전 스냅샷을 되돌릴 때 — 옷값은 골드로 돌아오므로) */
export function undressPet(pet: Pet): Pet {
  const out = { ...pet };
  delete out.clothes;
  delete out.wear;
  return out;
}

export const petTrick = (id: unknown): PetTrick | undefined => PET_TRICKS.find((t) => t.id === id);
export const trickKnown = (pet: Pick<Pet, 'tricks'>, t: PetTrick): boolean =>
  (pet.tricks?.[t.id] ?? 0) >= t.need;
export const petTricksDone = (pet: Pet | null | undefined): boolean =>
  !!pet && PET_TRICKS.every((t) => trickKnown(pet, t));

/** 아직 배우지 않은 재주를 지금 연습할 수 없으면 이유 */
export function practiceProblem(pet: Pet, t: PetTrick, today: number): string | null {
  if (pet.hearts < t.hearts) return `조금 더 친해지면 가르칠 수 있어요. (하트 ${t.hearts})`;
  if (pet.trickDay === today) return '오늘 연습은 이만하면 됐어요. 내일 또 해 봐요.';
  return null;
}

/** 오늘 한 번 연습 (practiceProblem이 null일 때) */
export const practiceTrick = (pet: Pet, t: PetTrick, today: number): Pet => ({
  ...pet,
  trickDay: today,
  tricks: { ...pet.tricks, [t.id]: Math.min(t.need, (pet.tricks?.[t.id] ?? 0) + 1) },
});

/** 이 목줄을 맬 수 없으면 이유 */
export function collarProblem(pet: Pet, id: unknown): string | null {
  const c = PET_COLLARS.find((x) => x.id === id);
  if (!c) return '없는 목줄이에요.';
  return c.tricks && !petTricksDone(pet) ? '재주를 다 배우면 맬 수 있어요.' : null;
}

export const petTitleDone = (pet: Pet | null | undefined): boolean =>
  (pet?.hearts ?? 0) >= PET_MAX_HEARTS;

/** 집 앞에 바구니가 기다리는지. pet이 undefined면 (새 버전이 저장해 모르는 모양) 덮어쓰지 않게 기다리지 않음 */
export const petWaiting = (pet: Pet | null | undefined, xp: SkillXp): boolean =>
  pet === null && Object.values(xp).reduce((a, b) => a + b, 0) >= PET_MEET_XP;

/** 이름 정리: 한 줄, 전각·풀어 쓴 글자는 보통 글자로 */
export function cleanPetName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return cleanChat(takeChars(raw, PET_NAME_MAX * 4).normalize('NFKC'));
}

/** 이름을 지을 수 없으면 이유 (cleanPetName을 거친 글) */
export function petNameProblem(name: string): string | null {
  if (!name) return '이름을 지어 주세요.';
  if (takeChars(name, PET_NAME_MAX) !== name) return `이름은 ${PET_NAME_MAX}글자까지예요.`;
  if (filterBadWords(name) !== name) return '그 이름은 지어 줄 수 없어요. 다른 이름을 지어 주세요.';
  return null;
}

/** DB 값 → 반려동물 (모르는 종류·이상한 값이면 null). 모르는 무늬는 첫 무늬로 */
export function cleanPet(raw: unknown): Pet | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Partial<Record<keyof Pet, unknown>>;
  if (!isPetKind(r.kind)) return null;
  const day = (v: unknown) => (Number.isSafeInteger(v) ? Math.max(-1, v as number) : -1);
  const hearts = Number.isSafeInteger(r.hearts) ? (r.hearts as number) : 0;
  const practiced = (r.tricks && typeof r.tricks === 'object' ? r.tricks : {}) as Record<
    string,
    unknown
  >;
  const tricks = Object.fromEntries(
    PET_TRICKS.flatMap((t) => {
      const n = practiced[t.id];
      return Number.isSafeInteger(n) && (n as number) > 0
        ? [[t.id, Math.min(t.need, n as number)]]
        : [];
    }),
  );
  const collar = PET_COLLARS.find((c) => c.id === r.collar)?.id;
  const had: unknown[] = Array.isArray(r.clothes) ? r.clothes : [];
  const clothes = PET_CLOTHES.filter((c) => had.includes(c.id)).map((c) => c.id);
  const wear = clothes.find((id) => id === r.wear);
  return {
    kind: r.kind,
    coat: isPetCoat(r.kind, r.coat) ? r.coat : PET_KINDS[r.kind].coats[0]!.id,
    // 금칙어 목록이 나중에 늘어도 손님에게 보이는 이름은 가려서
    name: takeChars(filterBadWords(cleanPetName(r.name)), PET_NAME_MAX) || PET_KINDS[r.kind].name,
    hearts: Math.max(0, Math.min(PET_MAX_HEARTS, hearts)),
    petDay: day(r.petDay),
    fedDay: day(r.fedDay),
    giftDay: day(r.giftDay),
    ...(Object.keys(tricks).length ? { tricks } : {}),
    ...(day(r.trickDay) >= 0 ? { trickDay: day(r.trickDay) } : {}),
    ...(collar ? { collar } : {}),
    ...(clothes.length ? { clothes } : {}),
    ...(wear ? { wear } : {}),
  };
}

/**
 * 저장된 값 → 경제의 pet: 없으면 null, 읽을 수 없는 모양이면 undefined
 * (undefined는 저장하지 않으므로, 새 버전이 적은 값을 옛 서버가 지우지 않음)
 */
export const loadPet = (raw: unknown): Pet | null | undefined =>
  raw === null || raw === undefined ? null : (cleanPet(raw) ?? undefined);

export interface PetCare {
  pet: Pet;
  /** 하트가 올랐는지 */
  gained: boolean;
  /** 이번에 하트 10이 됨 → 꾸미기 선물 */
  reward: boolean;
}

const care = (pet: Pet, day: Partial<Pet>): PetCare => {
  const hearts = Math.min(PET_MAX_HEARTS, pet.hearts + 1);
  const gained = hearts > pet.hearts;
  return { pet: { ...pet, ...day, hearts }, gained, reward: gained && hearts === PET_MAX_HEARTS };
};

/** 주인이 쓰다듬음. 오늘 이미 쓰다듬었으면 null (하트는 그대로, 반응만) */
export const patPet = (pet: Pet, today: number): PetCare | null =>
  pet.petDay === today ? null : care(pet, { petDay: today });

/** 주인이 간식을 줌. 좋아하지 않거나 오늘 이미 줬으면 null */
export const feedPet = (pet: Pet, itemId: string | undefined, today: number): PetCare | null =>
  !itemId || !PET_KINDS[pet.kind].likes.includes(baseItemId(itemId)) || pet.fedDay === today
    ? null
    : care(pet, { fedDay: today });

/** 오늘 물고 올 것이 남았는지 */
export const petGiftDue = (pet: Pet, today: number): boolean =>
  pet.hearts >= PET_GIFT_HEARTS && pet.giftDay !== today;

/** 하트가 이 수가 됐을 때 달라지는 것 (없으면 null) */
export function petHeartNews(pet: Pet): string | null {
  const n = pet.name;
  if (pet.hearts === PET_HOUSE_HEARTS) return `이제 ${n}${josa(n, '이')} 집 안에도 따라 들어와요.`;
  if (pet.hearts === PET_GIFT_HEARTS)
    return `이제 ${n}${josa(n, '이')} 하루에 한 번 작은 선물을 물고 와요.`;
  if (pet.hearts === PET_MAX_HEARTS) return `${n}${josa(n, '와')} 둘도 없는 단짝이 됐어요!`;
  return null;
}

// ── 섬·집 룸에서 보이는 모습 (Spawn: kind 'pet') ─────────────────

/** Spawn.item: 아직 만나기 전 바구니 / "종류:무늬[:목줄[:옷]]" (옷만 입었으면 목줄 칸이 빔 "dog:brown::scarf") */
export const PET_BASKET = 'basket';
export const petLook = (pet: Pick<Pet, 'kind' | 'coat' | 'collar' | 'wear'>) =>
  `${pet.kind}:${pet.coat}${pet.collar || pet.wear ? `:${pet.collar ?? ''}` : ''}${pet.wear ? `:${pet.wear}` : ''}`;
/** Spawn.hp: 자세 (maxHp는 하트 수) */
export const PET_POSE = { stand: 0, sit: 1, sleep: 2 } as const;
/** 한 칸 옮기는 간격 (걷는 사람과 같은 빠르기 — 초당 다섯 칸) */
export const PET_STEP_MS = 200;
/** 반기러 달려와 따라다니는 시간, 쓰다듬은 뒤 다시 따라다니는 시간 */
export const PET_GREET_MS = 45_000;
export const PET_FOLLOW_MS = 20_000;
/** 쓰다듬는 동안 앉아 있는 시간 */
export const PET_SIT_MS = 2_500;
/** 밤 22시~아침 6시에는 자리에서 잠 */
export const petAsleep = (hour: number) => hour >= 22 || hour < 6;
