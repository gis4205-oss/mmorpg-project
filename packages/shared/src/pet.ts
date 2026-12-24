// 반려동물 (docs/GAME_DATA.md 31장): 섬 집 앞 바구니에서 만난 강아지·고양이 한 마리와 삶. 골드 없음, 한 사람에 한 마리.
// 하루 한 번 쓰다듬기·하루 한 번 좋아하는 간식으로 하트가 오르고(최대 10), 찾아오지 않아도 하트가 줄거나 아프지 않음.
// 판정은 서버, 화면은 같은 규칙으로 안내만. 저장은 Character.pet (JSON)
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
  return {
    kind: r.kind,
    coat: isPetCoat(r.kind, r.coat) ? r.coat : PET_KINDS[r.kind].coats[0]!.id,
    // 금칙어 목록이 나중에 늘어도 손님에게 보이는 이름은 가려서
    name: takeChars(filterBadWords(cleanPetName(r.name)), PET_NAME_MAX) || PET_KINDS[r.kind].name,
    hearts: Math.max(0, Math.min(PET_MAX_HEARTS, hearts)),
    petDay: day(r.petDay),
    fedDay: day(r.fedDay),
    giftDay: day(r.giftDay),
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

/** Spawn.item: 아직 만나기 전 바구니 / "종류:무늬" */
export const PET_BASKET = 'basket';
export const petLook = (pet: Pick<Pet, 'kind' | 'coat'>) => `${pet.kind}:${pet.coat}`;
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
