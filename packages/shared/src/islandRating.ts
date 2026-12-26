// 섬 별점 (docs/GAME_DATA.md 27장): 내 농장에 놓은 꾸미기·밭으로 점수를 매겨 별 1~5개.
// 처음으로 별이 오르면 골드 보상 (내려가도 받은 보상은 그대로, 최고 별은 저장)
import type { DecorKind } from './decor.ts';

/** 꾸미기 하나의 점수 (없는 것은 DECOR_POINT_DEFAULT, 보관 상자는 0) */
export const DECOR_POINTS: Partial<Record<DecorKind, number>> = {
  fence: 1,
  stone_path: 1,
  flower_pot: 4,
  chest: 0,
  lantern: 6,
  bench: 6,
  scarecrow: 6,
  flower_bed: 5,
  young_tree: 5,
  signpost: 3,
  bird_bath: 7,
  well: 9,
  apple_tree: 6,
  peach_tree: 6,
  chestnut_tree: 6,
  // 눈사람은 눈만 있으면 거저 만들어서 별점에 넣지 않음 (별 골드 보상)
  snowman: 0,
  harvest_scarecrow: 6,
  star_tree: 6,
  flower_arch: 6,
  shell_chime: 6,
  // 이번 주 꾸미기 (1000G)
  weathervane: 7,
  stone_lantern: 7,
  sunflower_pot: 7,
  birdhouse: 7,
  // 섬 설비 (islandWorks.ts)
  drying_rack: 5,
  beehive: 6,
  coop: 10,
  greenhouse: 12,
  barn: 12,
  // 별자리 보기 보상·찻집 단골 수첩 보상
  telescope: 6,
  tea_table: 6,
  // 좋아하는 꽃 답례 꽃병
  fav_vase_white: 6,
  fav_vase_sky: 6,
  fav_vase_yellow: 6,
  fav_vase_orange: 6,
  fav_vase_purple: 6,
  tale_pressed: 6,
  tale_boat: 6,
  tale_bread: 6,
  tale_lamp: 6,
  tale_lighthouse: 6,
  neighbor_star_jar: 6,
  lantern_sapling: 6,
  tale2_notebook: 6,
  tale2_knot: 6,
  tale2_bundle: 6,
  tale2_brazier: 6,
  tale2_signal: 6,
  pal_page: 6,
  pal_plate: 6,
  pal_mold: 6,
  pal_bowl: 6,
  pal_switch: 6,
  season_lantern: 6,
  song_chime: 6,
  sprout_lamp: 6,
  leaf_garland: 6,
  picnic_basket: 6,
  derby_trophy: 6,
  golden_ladle: 6,
  pet_house: 6,
  feather_stand: 6,
  cow_bell: 6,
  bird_feeder: 6,
  wooden_duck: 6,
  sheep_doll: 6,
  wish_cairn: 6,
};
export const DECOR_POINT_DEFAULT = 3;
/** 점수가 있는 꾸미기 종류마다 덤 */
export const VARIETY_POINTS = 4;
/** 작물 3칸에 1점, 최대 */
export const CROP_POINTS_MAX = 30;
/** 별 n개가 되는 점수 (index = 별 - 1) */
export const STAR_THRESHOLDS = [0, 25, 70, 150, 280] as const;
/** 처음으로 별 n개가 되면 받는 골드 */
/**
 * 별 골드 보상을 받는 섬 주인의 숙련도 XP 합. 이보다 적으면 별은 보이지만 보상은 미뤄 둠
 * (부캐에게 꾸미기를 우편으로 넘겨 놓게 하고 별 골드만 받아 가는 것을 막음)
 */
export const STAR_REWARD_MIN_XP = 300;
export const STAR_REWARDS: Readonly<Record<number, number>> = { 2: 300, 3: 800, 4: 1500, 5: 3000 };

export interface IslandRating {
  points: number;
  stars: number;
  /** 다음 별까지 남은 점수 (별 5개면 0) */
  toNext: number;
}

export function islandRating(decor: readonly { kind: string }[], crops: number): IslandRating {
  let points = 0;
  const kinds = new Set<string>();
  for (const d of decor) {
    const p = DECOR_POINTS[d.kind as DecorKind] ?? DECOR_POINT_DEFAULT;
    points += p;
    if (p > 0) kinds.add(d.kind);
  }
  points += kinds.size * VARIETY_POINTS;
  points += Math.min(CROP_POINTS_MAX, Math.floor(Math.max(0, crops) / 3));
  let stars = 1;
  for (let s = STAR_THRESHOLDS.length; s >= 1; s--)
    if (points >= STAR_THRESHOLDS[s - 1]!) {
      stars = s;
      break;
    }
  const next = STAR_THRESHOLDS[stars];
  return { points, stars, toNext: next === undefined ? 0 : next - points };
}

/** 최고 별 before → 지금 별 after가 되면서 새로 받는 골드 */
export function starRewards(before: number, after: number): { stars: number; gold: number }[] {
  const out: { stars: number; gold: number }[] = [];
  for (let s = Math.max(before, 1) + 1; s <= after; s++)
    if (STAR_REWARDS[s]) out.push({ stars: s, gold: STAR_REWARDS[s]! });
  return out;
}

/** "★★★☆☆" */
export const starText = (stars: number) =>
  '★'.repeat(Math.max(0, Math.min(5, stars))) + '☆'.repeat(5 - Math.max(0, Math.min(5, stars)));
