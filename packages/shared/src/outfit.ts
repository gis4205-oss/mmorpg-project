// 캐릭터 옷 (docs/GAME_DATA.md 10장): 잡화점에서 사서 옷장에 모으고, 옷장에서 골라 입음
// - 윗옷·아래옷·모자·장식(안경·머리핀·리본)·가방은 사야 함 (계절마다 파는 것이 바뀜). 머리 모양·색은 옷장에서 언제든 무료
// - 피부색은 캐릭터를 만들 때 고른 외형(look)에서 정해짐
// - 그림은 클라이언트가 이 조합대로 그림 (client/src/art/character.ts)
import type { Season } from './gameClock.ts';

export const HAIR_STYLES = ['short', 'long', 'pony', 'curly', 'bob', 'spiky'] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];
export const HAIR_STYLE_LABEL: Record<HairStyle, string> = {
  short: '짧은 머리',
  long: '긴 머리',
  pony: '포니테일',
  curly: '곱슬',
  bob: '단발',
  spiky: '삐죽 머리',
};

export const TOP_KINDS = ['tee', 'jacket', 'overalls', 'hoodie', 'sweater'] as const;
export type TopKind = (typeof TOP_KINDS)[number];
export const BOTTOM_KINDS = ['pants', 'skirt', 'shorts'] as const;
export type BottomKind = (typeof BOTTOM_KINDS)[number];
export const HAT_KINDS = ['none', 'straw', 'flower', 'beanie', 'cap'] as const;
export type HatKind = (typeof HAT_KINDS)[number];
/** 얼굴·머리 장식 */
export const ACC_KINDS = ['none', 'glasses', 'hairpin', 'ribbon', 'earmuffs'] as const;
export type AccKind = (typeof ACC_KINDS)[number];
/** 메는 가방 (꾸미기 — 가방 칸 수와는 상관없음) */
export const PACK_KINDS = ['none', 'backpack', 'satchel'] as const;
export type PackKind = (typeof PACK_KINDS)[number];
/** 옷 한 벌의 종류 (안 씀·안 멤은 빼고) */
export type WearKind =
  | TopKind
  | BottomKind
  | Exclude<HatKind, 'none'>
  | Exclude<AccKind, 'none'>
  | Exclude<PackKind, 'none'>;

export const KIND_LABEL: Record<WearKind, string> = {
  tee: '티셔츠',
  jacket: '재킷',
  overalls: '멜빵 셔츠',
  hoodie: '후드티',
  sweater: '스웨터',
  pants: '바지',
  skirt: '치마',
  shorts: '반바지',
  straw: '밀짚모자',
  flower: '꽃 화관',
  beanie: '털모자',
  cap: '야구모자',
  glasses: '동그란 안경',
  hairpin: '꽃 머리핀',
  ribbon: '큰 리본',
  earmuffs: '털실 귀마개',
  backpack: '배낭',
  satchel: '어깨 가방',
};

/** 색 하나: 기본 · 빛 · 그늘 (빛은 왼쪽 위) */
export interface Tone {
  name: string;
  base: string;
  light: string;
  dark: string;
}

export const HAIR_COLORS = {
  brown: { name: '갈색', base: '#5b3a29', light: '#7a503a', dark: '#40281c' },
  black: { name: '검정', base: '#2e2a33', light: '#4a4552', dark: '#1e1b22' },
  blonde: { name: '금발', base: '#e0b85a', light: '#f2d488', dark: '#b8903a' },
  red: { name: '빨강', base: '#b0563e', light: '#d0785c', dark: '#843e2c' },
  silver: { name: '은빛', base: '#c8c8d4', light: '#ececf4', dark: '#9a9aaa' },
  pink: { name: '분홍', base: '#e88aa8', light: '#f8b4cc', dark: '#b8607e' },
  blue: { name: '파랑', base: '#4a6aa8', light: '#7090c8', dark: '#344c80' },
  green: { name: '초록', base: '#4f8f5a', light: '#74b47c', dark: '#386a40' },
} as const satisfies Record<string, Tone>;
export type HairColor = keyof typeof HAIR_COLORS;

export const CLOTH_COLORS = {
  blue: { name: '하늘색', base: '#6fa8dc', light: '#9cc6ec', dark: '#4f86b8' },
  green: { name: '풀색', base: '#7fbf7a', light: '#a6d8a0', dark: '#5c9a58' },
  red: { name: '빨강', base: '#e07a6e', light: '#f0a096', dark: '#bf5a50' },
  yellow: { name: '노랑', base: '#f0d070', light: '#fae6a0', dark: '#c9a84a' },
  white: { name: '흰색', base: '#ece8e0', light: '#ffffff', dark: '#c8c2b6' },
  pink: { name: '분홍', base: '#f0a8c0', light: '#fcc8d8', dark: '#c8809a' },
  navy: { name: '남색', base: '#4a5a7a', light: '#6a7a9a', dark: '#36425c' },
  brown: { name: '밤색', base: '#7a5a42', light: '#9a7a5a', dark: '#5a4232' },
  slate: { name: '청회색', base: '#3f5f6f', light: '#5f7f8f', dark: '#2e4652' },
  purple: { name: '보라', base: '#6a5a8a', light: '#8a7aaa', dark: '#4e4268' },
  gray: { name: '회색', base: '#9a9aa2', light: '#bcbcc4', dark: '#74747c' },
  straw: { name: '밀짚', base: '#e8c878', light: '#f8e0a0', dark: '#b89848' },
} as const satisfies Record<string, Tone>;
export type ClothColor = keyof typeof CLOTH_COLORS;

/** 피부색 (외형 번호 순서) */
export const SKINS = ['#f2c9a0', '#e8b98e', '#f6d2b0', '#d9a47a'] as const;

export interface Outfit {
  /** 0 ~ 3 (SKINS) */
  skin: number;
  hair: HairStyle;
  hairColor: HairColor;
  top: TopKind;
  topColor: ClothColor;
  bottom: BottomKind;
  bottomColor: ClothColor;
  hat: HatKind;
  /** 모자가 없으면 무시 */
  hatColor: ClothColor;
  /** 얼굴·머리 장식과 가방 (없으면 'none' — 예전에 저장한 옷에는 없음) */
  acc?: AccKind;
  accColor?: ClothColor;
  pack?: PackKind;
  packColor?: ClothColor;
}

export type OutfitSlot = 'top' | 'bottom' | 'hat' | 'acc' | 'pack';

/** 파는 옷 한 벌 (id = `종류_색`) */
export interface OutfitItem {
  id: string;
  slot: OutfitSlot;
  kind: WearKind;
  color: ClothColor;
  name: string;
  price: number;
  /** 이 계절에만 팖 (없으면 언제나) */
  seasons?: readonly Season[];
  /** 가게에서 팔지 않고 만들어서 얻음 (knit.ts) */
  made?: true;
}

export const outfitItemId = (kind: string, color: string) => `${kind}_${color}`;

const item = (
  slot: OutfitSlot,
  kind: OutfitItem['kind'],
  color: ClothColor,
  price: number,
  seasons?: readonly Season[],
): OutfitItem => ({
  id: outfitItemId(kind, color),
  slot,
  kind,
  color,
  name: `${CLOTH_COLORS[color].name} ${KIND_LABEL[kind]}`,
  price,
  ...(seasons ? { seasons } : {}),
});

/** 잡화점 옷 목록 (300 ~ 1,500G). 계절 옷은 그 계절에만 */
export const OUTFIT_ITEMS: readonly OutfitItem[] = [
  // 윗옷
  item('top', 'tee', 'blue', 300),
  item('top', 'tee', 'green', 300),
  item('top', 'tee', 'white', 300),
  item('top', 'tee', 'red', 300, ['summer']),
  item('top', 'tee', 'yellow', 300, ['summer']),
  item('top', 'tee', 'pink', 300, ['spring']),
  item('top', 'overalls', 'red', 700),
  item('top', 'overalls', 'white', 700, ['summer']),
  item('top', 'jacket', 'yellow', 800, ['spring']),
  item('top', 'jacket', 'brown', 800, ['autumn']),
  item('top', 'jacket', 'navy', 800, ['autumn', 'winter']),
  item('top', 'hoodie', 'gray', 900, ['autumn', 'winter']),
  item('top', 'hoodie', 'green', 900, ['autumn']),
  item('top', 'hoodie', 'pink', 900, ['spring']),
  item('top', 'sweater', 'red', 1000, ['winter']),
  item('top', 'sweater', 'white', 1000, ['winter']),
  item('top', 'sweater', 'navy', 1000, ['winter']),
  // 아래옷
  item('bottom', 'pants', 'navy', 300),
  item('bottom', 'pants', 'brown', 300),
  item('bottom', 'pants', 'slate', 300, ['spring']),
  item('bottom', 'pants', 'purple', 300, ['autumn']),
  item('bottom', 'pants', 'gray', 300, ['winter']),
  item('bottom', 'skirt', 'brown', 400),
  item('bottom', 'skirt', 'pink', 400, ['spring']),
  item('bottom', 'skirt', 'navy', 400, ['autumn']),
  item('bottom', 'shorts', 'navy', 400, ['summer']),
  item('bottom', 'shorts', 'white', 400, ['summer']),
  // 모자
  item('hat', 'straw', 'straw', 600, ['summer']),
  item('hat', 'flower', 'pink', 1500, ['spring']),
  item('hat', 'beanie', 'red', 600, ['winter']),
  item('hat', 'beanie', 'navy', 600, ['winter']),
  item('hat', 'cap', 'green', 500, ['autumn']),
  item('hat', 'cap', 'brown', 500, ['autumn']),
  // 얼굴·머리 장식
  item('acc', 'glasses', 'brown', 500),
  item('acc', 'glasses', 'navy', 500),
  item('acc', 'glasses', 'red', 500, ['autumn']),
  item('acc', 'hairpin', 'yellow', 400),
  item('acc', 'hairpin', 'pink', 400, ['spring']),
  item('acc', 'hairpin', 'blue', 400, ['summer']),
  item('acc', 'ribbon', 'red', 600, ['winter', 'spring']),
  item('acc', 'ribbon', 'purple', 600, ['summer', 'autumn']),
  { ...item('acc', 'earmuffs', 'white', 0), made: true },
  // 가방
  item('pack', 'satchel', 'brown', 900),
  item('pack', 'satchel', 'navy', 900, ['autumn', 'winter']),
  item('pack', 'backpack', 'green', 1200),
  item('pack', 'backpack', 'red', 1200, ['spring', 'autumn']),
];

const byId = new Map(OUTFIT_ITEMS.map((i) => [i.id, i]));
export const outfitItemById = (id: string | undefined) => (id ? byId.get(id) : undefined);

/** 이번 계절 잡화점에서 파는 옷 */
export const outfitStock = (season: Season) =>
  OUTFIT_ITEMS.filter((i) => !i.made && (!i.seasons || i.seasons.includes(season)));

/** 외형 프리셋(캐릭터 만들 때 고른 것)의 옷. 처음 옷장 = 이 옷들 (무료) */
const LOOK_OUTFITS: readonly Outfit[] = [
  {
    skin: 0,
    hair: 'short',
    hairColor: 'brown',
    top: 'tee',
    topColor: 'blue',
    bottom: 'pants',
    bottomColor: 'navy',
    hat: 'none',
    hatColor: 'straw',
  },
  {
    skin: 1,
    hair: 'long',
    hairColor: 'black',
    top: 'tee',
    topColor: 'green',
    bottom: 'skirt',
    bottomColor: 'brown',
    hat: 'none',
    hatColor: 'straw',
  },
  {
    skin: 2,
    hair: 'pony',
    hairColor: 'blonde',
    top: 'overalls',
    topColor: 'red',
    bottom: 'pants',
    bottomColor: 'slate',
    hat: 'none',
    hatColor: 'straw',
  },
  {
    skin: 3,
    hair: 'curly',
    hairColor: 'red',
    top: 'jacket',
    topColor: 'yellow',
    bottom: 'pants',
    bottomColor: 'purple',
    hat: 'none',
    hatColor: 'straw',
  },
];

export function outfitFromLook(look: number): Outfit {
  return { ...(LOOK_OUTFITS[look] ?? LOOK_OUTFITS[0]!) };
}

/** 처음 옷장: 외형 프리셋에서 입고 있던 윗옷·아래옷 */
export function starterWardrobe(look: number): string[] {
  const o = outfitFromLook(look);
  return [outfitItemId(o.top, o.topColor), outfitItemId(o.bottom, o.bottomColor)];
}

// ── 저장·전송용 문자열: "피부.머리.머리색.윗옷.색.아래옷.색.모자.색" + 장신구가 있으면 ".장식.색.가방.색" ──

export function encodeOutfit(o: Outfit): string {
  const acc = o.acc ?? 'none';
  const pack = o.pack ?? 'none';
  return [
    o.skin,
    o.hair,
    o.hairColor,
    o.top,
    o.topColor,
    o.bottom,
    o.bottomColor,
    o.hat,
    o.hatColor,
    // 장신구가 없으면 예전과 같은 글 (그려 둔 그림·주민 옷이 그대로)
    ...(acc === 'none' && pack === 'none'
      ? []
      : [acc, o.accColor ?? 'brown', pack, o.packColor ?? 'brown']),
  ].join('.');
}

const isOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (list as readonly string[]).includes(v);
const isColor = (v: unknown): v is ClothColor => typeof v === 'string' && v in CLOTH_COLORS;
const isHairColor = (v: unknown): v is HairColor => typeof v === 'string' && v in HAIR_COLORS;

/** 문자열 → 옷 (모양이 틀리면 null) */
export function decodeOutfit(code: unknown): Outfit | null {
  if (typeof code !== 'string' || code.length > 120) return null;
  const parts = code.split('.');
  const [skin, hair, hairColor, top, topColor, bottom, bottomColor, hat, hatColor] = parts;
  const s = Number(skin);
  if (!Number.isInteger(s) || s < 0 || s >= SKINS.length) return null;
  if (!isOf(HAIR_STYLES, hair) || !isHairColor(hairColor)) return null;
  if (!isOf(TOP_KINDS, top) || !isColor(topColor)) return null;
  if (!isOf(BOTTOM_KINDS, bottom) || !isColor(bottomColor)) return null;
  if (!isOf(HAT_KINDS, hat) || !isColor(hatColor)) return null;
  const o: Outfit = { skin: s, hair, hairColor, top, topColor, bottom, bottomColor, hat, hatColor };
  if (parts.length === 9) return o;
  const [acc, accColor, pack, packColor] = parts.slice(9);
  if (parts.length !== 13 || !isOf(ACC_KINDS, acc) || !isOf(PACK_KINDS, pack)) return null;
  if (!isColor(accColor) || !isColor(packColor)) return null;
  return {
    ...o,
    ...(acc !== 'none' ? { acc, accColor } : {}),
    ...(pack !== 'none' ? { pack, packColor } : {}),
  };
}

/**
 * 입을 수 있는지: 윗옷·아래옷·모자·장식·가방이 옷장에 있어야 함 (머리는 자유).
 * 피부색은 캐릭터 외형 그대로여야 함. 문제가 있으면 이유, 없으면 null
 */
export function wearProblem(o: Outfit, owned: readonly string[], look: number): string | null {
  if (o.skin !== outfitFromLook(look).skin) return '피부색은 바꿀 수 없어요.';
  const has = (id: string) => owned.includes(id);
  if (!has(outfitItemId(o.top, o.topColor))) return '옷장에 없는 윗옷이에요.';
  if (!has(outfitItemId(o.bottom, o.bottomColor))) return '옷장에 없는 아래옷이에요.';
  if (o.hat !== 'none' && !has(outfitItemId(o.hat, o.hatColor))) return '옷장에 없는 모자예요.';
  if (o.acc && o.acc !== 'none' && !has(outfitItemId(o.acc, o.accColor ?? '')))
    return '옷장에 없는 장식이에요.';
  if (o.pack && o.pack !== 'none' && !has(outfitItemId(o.pack, o.packColor ?? '')))
    return '옷장에 없는 가방이에요.';
  return null;
}

/** 저장된 옷장 정리: 아는 옷만, 겹치지 않게, 처음 옷은 언제나 있음 */
export function cleanWardrobe(raw: unknown, look: number): string[] {
  const list = Array.isArray(raw)
    ? raw.filter((v): v is string => typeof v === 'string' && byId.has(v))
    : [];
  return [...new Set([...starterWardrobe(look), ...list])];
}
