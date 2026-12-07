// 세트 가구·가구 도감 (docs/GAME_DATA.md 21장, 기획 docs/HOUSE_ECONOMY.md 5장).
// 세트 하나의 가구를 한 방에 다 놓으면 그 방에 장면 효과(반딧불·물빛·별…)가 생기고 집 온기에 덤.
// 가구 도감은 한 번이라도 가진 가구를 기록 (도감 110종 골드 보상과 따로, 보상 없음 — 부캐로 넘겨 받을 것이 없게)
import { FURNITURE, type DecorKind } from './decor.ts';

export type FurnitureSetId =
  'moss_cabin' | 'water_attic' | 'bread_kitchen' | 'star_study' | 'petal_greenhouse' | 'snow_lodge';

/** 세트를 다 모은 방의 장면 효과 (클라이언트 world/setGlow.ts가 그림) */
export type SetEffect = 'fireflies' | 'ripples' | 'steam' | 'stars' | 'petals' | 'fluff';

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
