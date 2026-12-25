// 세트 가구·가구 도감 (docs/GAME_DATA.md 21장, 기획 docs/HOUSE_ECONOMY.md 5장).
// 세트 하나의 가구를 한 방에 다 놓으면 그 방에 장면 효과(반딧불·물빛·별…)가 생기고 집 온기에 덤.
// 가구 도감은 한 번이라도 가진 가구를 기록 (도감 110종 골드 보상과 따로). 모은 수 보상은 골드가 아닌 것만
// (한정 벽지·바닥, 칭호 — 부캐로 가구를 넘겨 받아도 팔거나 넘길 수 없는 것)
import { FURNITURE, type DecorKind } from './decor.ts';
import { titleOf, type SkillXp } from './skills.ts';
import { allStoriesDone, STORY_TITLE } from './keeperStories.ts';
import type { ResidentBonds } from './residents.ts';
import { allPaintsTried, PAINT_TITLE } from './furniturePaint.ts';
import { allLettersFrom, LETTER_TITLE, type LetterNote } from './residentLetters.ts';
import { allTalesDone, TALE_TITLE } from './residentTales.ts';
import { allTales2Done, TALE2_TITLE } from './residentTales2.ts';
import { town3Done, TOWN3_TITLE } from './townStory3.ts';
import { allFestErrandsDone, FEST_HELPER_TITLE, type FestProgress } from './festStories.ts';
import { leafTitleDone, LEAF_TITLE, type LeafProgress } from './leafLantern.ts';
import { picnicTitleDone, PICNIC_TITLE, type PicnicProgress } from './picnic.ts';
import { petTitleDone, PET_TITLE, type Pet } from './pet.ts';
import { henTitleDone, HEN_TITLE, type Coop } from './coop.ts';
import {
  museumDone,
  museumFriend,
  MUSEUM_FRIEND_TITLE,
  MUSEUM_TITLE,
  type MuseumRecord,
} from './museum.ts';
import { kingsDone, KING_TITLE, type KingRecord } from './kingCrop.ts';
import { townDone, TOWN_TITLE, type TownStoryProgress } from './townStory.ts';
import { allResidentStars, RESIDENT_STAR_TITLE } from './residentStars.ts';
import { STORYTELLER_TITLE, storytellerDone, town2Done, TOWN2_TITLE } from './townStory2.ts';
import { allFavKnown, allVasesSent, FLOWER_HEART_TITLE, VASE_OWNER_TITLE } from './flowerBreed.ts';

export type FurnitureSetId =
  | 'moss_cabin'
  | 'water_attic'
  | 'bread_kitchen'
  | 'star_study'
  | 'petal_greenhouse'
  | 'snow_lodge'
  | 'pine_tearoom'
  | 'moon_music'
  | 'acorn_nursery';

/** 세트를 다 모은 방의 장면 효과 (클라이언트 world/setGlow.ts가 그림) */
export type SetEffect =
  | 'fireflies'
  | 'ripples'
  | 'steam'
  | 'stars'
  | 'petals'
  | 'fluff'
  | 'needles'
  | 'notes'
  | 'bubbles';

export interface FurnitureSet {
  id: FurnitureSetId;
  name: string;
  pieces: readonly DecorKind[];
  effect: SetEffect;
  /** 효과 한마디 (도감·알림) */
  effectName: string;
}

export const FURNITURE_SETS: readonly FurnitureSet[] = [
  {
    id: 'moss_cabin',
    name: '이끼숲 오두막',
    pieces: ['wood_stove', 'nightstand', 'stump_stool', 'mushroom_lamp'],
    effect: 'fireflies',
    effectName: '반딧불',
  },
  {
    id: 'water_attic',
    name: '물빛 다락',
    pieces: ['fish_tank', 'shell_lamp', 'hammock', 'wave_painting'],
    effect: 'ripples',
    effectName: '물빛 일렁임',
  },
  {
    id: 'bread_kitchen',
    name: '보리빵 부엌',
    pieces: ['table', 'chair', 'bread_oven', 'cupboard'],
    effect: 'steam',
    effectName: '고소한 김',
  },
  {
    id: 'star_study',
    name: '별바라기 서재',
    pieces: ['bookshelf', 'grandfather_clock', 'study_desk', 'star_chart', 'telescope'],
    effect: 'stars',
    effectName: '천장 별',
  },
  {
    id: 'petal_greenhouse',
    name: '꽃잎 온실',
    pieces: ['cherry_vase', 'plant_shelf', 'flower_pot', 'flower_stand'],
    effect: 'petals',
    effectName: '꽃잎 날림',
  },
  {
    id: 'snow_lodge',
    name: '눈솜 산장',
    pieces: ['fireplace', 'snowman_doll', 'wreath', 'knit_armchair'],
    effect: 'fluff',
    effectName: '눈솜 날림',
  },
  {
    id: 'pine_tearoom',
    name: '솔바람 다실',
    pieces: ['tea_table', 'paper_lantern', 'floor_cushion', 'ink_scroll'],
    effect: 'needles',
    effectName: '솔잎 바람',
  },
  {
    id: 'moon_music',
    name: '달빛 음악실',
    pieces: ['piano', 'gramophone', 'sofa', 'floor_lamp'],
    effect: 'notes',
    effectName: '떠오르는 음표',
  },
  {
    id: 'acorn_nursery',
    name: '도토리 아이방',
    pieces: ['rocking_horse', 'toy_chest', 'star_mobile', 'pastel_rug'],
    effect: 'bubbles',
    effectName: '비눗방울',
  },
];

/** 세트에서 다른 가구로 대신 채울 수 있는 것 (큰 어항은 어항 자리) */
export const SET_STAND_IN: Partial<Record<DecorKind, DecorKind>> = { big_tank: 'fish_tank' };

const SET_OF = new Map<string, FurnitureSet>();
for (const set of FURNITURE_SETS) for (const p of set.pieces) SET_OF.set(p, set);

/** 이 가구가 들어가는 세트 (대신 채우는 것도) */
export const setOfKind = (kind: string): FurnitureSet | undefined =>
  SET_OF.get(SET_STAND_IN[kind as DecorKind] ?? kind);

export const furnitureSetById = (id: string) => FURNITURE_SETS.find((s) => s.id === id);

/** 세트를 다 모으면 그 방 온기 덤 (houseWarmth.ts, 방 최고 점수 안에서) */
export const WARMTH_SET_BONUS = 6;

/** 가구 종류 모음에서 다 모은 세트들 */
export function completeSets(kinds: Iterable<string>): FurnitureSet[] {
  const have = new Set<string>();
  for (const k of kinds) have.add(SET_STAND_IN[k as DecorKind] ?? k);
  return FURNITURE_SETS.filter((s) => s.pieces.every((p) => have.has(p)));
}

/** 가구 도감에 실리는 것: 집 안 가구 + 세트에 든 꾸미기 (화분·작은 망원경), 세트 차례 먼저 */
export const FURNITURE_CATALOG: readonly DecorKind[] = [
  ...new Set<DecorKind>([...FURNITURE_SETS.flatMap((s) => s.pieces), ...FURNITURE]),
];
const CATALOG_IDS = new Set<string>(FURNITURE_CATALOG);
export const isCatalogFurniture = (id: string) => CATALOG_IDS.has(id);

/** 새로 가진 가구를 기록. 처음 보는 것만 돌려줌 (book을 바꿈) */
export function discoverFurniture(
  book: Record<string, number>,
  ids: Iterable<string>,
  now: number,
): string[] {
  const added: string[] = [];
  for (const id of ids) {
    if (!isCatalogFurniture(id) || id in book) continue;
    book[id] = now;
    added.push(id);
  }
  return added;
}

/** 세트 진행 (도감): 이 세트에서 기록된 가구 수 */
export const setProgress = (set: FurnitureSet, book: Record<string, number>): number =>
  set.pieces.filter((p) => p in book || (p === 'fish_tank' && 'big_tank' in book)).length;

/** 가구 도감 모은 수 (도감에 실리는 것만 셈) */
export const furnitureCount = (book: Record<string, number> | undefined): number =>
  book ? Object.keys(book).filter(isCatalogFurniture).length : 0;

/**
 * 가구 도감 보상 (docs/GAME_DATA.md 21장): 모은 수가 닿으면 한정 벽지·바닥·우체통·문패 (houseStyle.ts의 reward와 같은 수).
 * 집 고치기 산 목록(house.owned)에 넣어 둠 — 골드가 아니라서 부캐로 가구를 넘겨 받아도 팔거나 넘길 것이 없음
 */
export const FURNITURE_BOOK_STYLES: readonly { count: number; style: string }[] = [
  { count: 12, style: 'wall_acorn' },
  { count: 18, style: 'mailbox_star' },
  { count: 24, style: 'floor_petal' },
  { count: 30, style: 'nameplate_acorn' },
  { count: 36, style: 'wall_starry' },
];

/** 모은 수로 받을 한정 꾸밈 중 아직 산 목록에 없는 것 */
export function bookStylesDue(
  book: Record<string, number> | undefined,
  owned: readonly string[],
): string[] {
  const n = furnitureCount(book);
  return FURNITURE_BOOK_STYLES.filter((r) => n >= r.count && !owned.includes(r.style)).map(
    (r) => r.style,
  );
}

/** 세트 가구를 모두 도감에 기록하면 받는 칭호 (숙련도 Lv10 칭호가 없을 때 이름 아래에) */
export const FURNITURE_TITLE = '가구 수집가';

/** 모든 세트의 가구를 도감에 기록했는지 */
export const allSetsRecorded = (book: Record<string, number> | undefined): boolean =>
  !!book && FURNITURE_SETS.every((s) => setProgress(s, book) === s.pieces.length);

/** 이름 아래 칭호: 숙련도 Lv10 칭호가 먼저, 없으면 가구 수집가 (없으면 빈 글) */
export const playerTitle = (
  xp: SkillXp,
  book: Record<string, number> | undefined,
  bonds?: ResidentBonds,
  paints?: Readonly<Record<string, number>>,
  letters?: readonly LetterNote[],
  town?: TownStoryProgress,
  stars?: Readonly<Record<string, number>>,
  town2?: TownStoryProgress,
  town3?: TownStoryProgress,
  fest?: FestProgress,
  leaf?: LeafProgress,
  picnic?: PicnicProgress,
  pet?: Pet | null,
  museum?: MuseumRecord,
  kings?: KingRecord,
  coop?: Coop | null,
): string =>
  titleOf(xp) ||
  (storytellerDone(town, town2, bonds) ? STORYTELLER_TITLE : '') ||
  (town3Done(town3) ? TOWN3_TITLE : '') ||
  (town2Done(town2) ? TOWN2_TITLE : '') ||
  (townDone(town) ? TOWN_TITLE : '') ||
  (allTales2Done(bonds) ? TALE2_TITLE : '') ||
  (allTalesDone(bonds) ? TALE_TITLE : '') ||
  (allSetsRecorded(book) ? FURNITURE_TITLE : '') ||
  (allStoriesDone(bonds) ? STORY_TITLE : '') ||
  (allFestErrandsDone(fest) ? FEST_HELPER_TITLE : '') ||
  (leafTitleDone(leaf) ? LEAF_TITLE : '') ||
  (picnicTitleDone(picnic) ? PICNIC_TITLE : '') ||
  (petTitleDone(pet) ? PET_TITLE : '') ||
  (henTitleDone(coop) ? HEN_TITLE : '') ||
  (museumDone(museum) ? MUSEUM_TITLE : '') ||
  (kingsDone(kings) ? KING_TITLE : '') ||
  (allVasesSent(bonds) ? VASE_OWNER_TITLE : '') ||
  (allPaintsTried(paints) ? PAINT_TITLE : '') ||
  (allLettersFrom(letters) ? LETTER_TITLE : '') ||
  (allFavKnown(bonds) ? FLOWER_HEART_TITLE : '') ||
  (allResidentStars(stars) ? RESIDENT_STAR_TITLE : '') ||
  (museumFriend(museum) ? MUSEUM_FRIEND_TITLE : '');
