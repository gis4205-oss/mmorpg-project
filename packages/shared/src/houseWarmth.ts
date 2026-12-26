// 집 온기 (docs/GAME_DATA.md 21장, 기획 docs/HOUSE_ECONOMY.md 5장): 집 안 가구로 방마다 점수를 매겨
// 등불 1~5단계와 이름("아늑한 집")만 보여 줌. 자세한 점수는 물어볼 때만 (집 안 등불 표를 누름). 벌칙 없음.
// 섬 별점(밖 꾸미기, islandRating.ts)과 따로 셈. 보상은 골드가 아니라 침대 잠 덤 기력 (부캐에 가구를 넘겨 받을 것이 없게)
import type { DecorKind } from './decor.ts';
import { DEFAULT_HOUSE_STYLE } from './houseStyle.ts';
import {
  ATTIC_LEVEL,
  CELLAR_LEVEL,
  HOUSE_ATTIC_END,
  HOUSE_MAIN_ROWS,
  HOUSE_PARTITION_X,
  HOUSE_RAISE_LEVEL,
} from './houseLevel.ts';
import { josa } from './josa.ts';
import { vaseBloom, vaseFresh } from './flowerBreed.ts';
import { WARMTH_SET_BONUS, completeSets, type FurnitureSet } from './furnitureSets.ts';

/** 가구의 쓰임 (방마다 쓰임이 고를수록 따뜻함) */
export type WarmthPart = 'rug' | 'light' | 'wall' | 'rest' | 'green' | 'life';

export const WARMTH_PARTS: readonly WarmthPart[] = [
  'rug',
  'light',
  'wall',
  'rest',
  'green',
  'life',
];

export const WARMTH_PART_NAMES: Readonly<Record<WarmthPart, string>> = {
  rug: '러그',
  light: '불빛',
  wall: '벽걸이',
  rest: '쉴 자리',
  green: '꽃·풀',
  life: '살림',
};

/** 가구 → 쓰임 (없는 것·보관 상자는 0점) */
export const WARMTH_PART_OF: Partial<Record<DecorKind, WarmthPart>> = {
  rug: 'rug',
  pastel_rug: 'rug',
  maple_rug: 'rug',
  floor_lamp: 'light',
  shell_lamp: 'light',
  pumpkin_lamp: 'light',
  lantern: 'light',
  fireplace: 'light',
  wood_stove: 'light',
  painting: 'wall',
  wall_clock: 'wall',
  wreath: 'wall',
  fish_print: 'wall',
  bed: 'rest',
  sofa: 'rest',
  chair: 'rest',
  hammock: 'rest',
  bench: 'rest',
  flower_pot: 'green',
  cherry_vase: 'green',
  plant_shelf: 'green',
  table: 'life',
  bookshelf: 'life',
  grandfather_clock: 'life',
  nightstand: 'life',
  fish_tank: 'life',
  big_tank: 'life',
  snowman_doll: 'life',
  telescope: 'life',
  tea_table: 'life',
  fav_vase_white: 'life',
  fav_vase_sky: 'life',
  fav_vase_yellow: 'life',
  fav_vase_orange: 'life',
  fav_vase_purple: 'life',
  tale_pressed: 'green',
  tale_boat: 'life',
  tale_bread: 'life',
  tale_lamp: 'light',
  tale_lighthouse: 'light',
  neighbor_star_jar: 'light',
  lantern_sapling: 'green',
  tale2_notebook: 'green',
  tale2_knot: 'life',
  tale2_bundle: 'life',
  tale2_brazier: 'light',
  tale2_signal: 'light',
  pal_page: 'green',
  pal_plate: 'life',
  pal_mold: 'life',
  pal_bowl: 'life',
  pal_switch: 'light',
  season_lantern: 'light',
  song_chime: 'life',
  sprout_lamp: 'light',
  leaf_garland: 'light',
  picnic_basket: 'life',
  derby_trophy: 'life',
  golden_ladle: 'life',
  pet_house: 'life',
  feather_stand: 'life',
  cow_bell: 'life',
  wooden_duck: 'life',
  sheep_doll: 'life',
  wish_cairn: 'life',
  stump_stool: 'rest',
  mushroom_lamp: 'light',
  wave_painting: 'wall',
  bread_oven: 'life',
  cupboard: 'life',
  star_chart: 'wall',
  study_desk: 'life',
  flower_stand: 'green',
  knit_armchair: 'rest',
  paper_lantern: 'light',
  floor_cushion: 'rest',
  ink_scroll: 'wall',
  piano: 'life',
  gramophone: 'life',
  rocking_horse: 'life',
  toy_chest: 'life',
  star_mobile: 'wall',
  silver_candle: 'light',
  moon_lamp: 'light',
  photo_frame: 'wall',
  wool_rug: 'rug',
  knit_hanging: 'wall',
  yarn_basket: 'life',
};

/** 쓰임마다 가구 하나의 점수 */
export const WARMTH_PART_POINTS: Readonly<Record<WarmthPart, number>> = {
  rug: 8,
  light: 7,
  wall: 5,
  rest: 6,
  green: 5,
  life: 4,
};
/** 같은 종류는 방마다 이만큼까지만 셈 (램프만 잔뜩 놓아서 채우지 않게) */
export const WARMTH_SAME_MAX = 2;
/** 방에 있는 쓰임 하나마다 덤 */
export const WARMTH_VARIETY = 3;
/** 처음 것이 아닌 벽지·바닥을 쓰면 방마다 덤 (하나에) */
export const WARMTH_STYLE = 4;
/** 방 하나의 최고 점수 */
export const WARMTH_ROOM_MAX = 60;
/** 등불 n단계가 되는 집 전체 점수 (index = 단계 - 1). 5단계는 방 둘이 있어야 (작은 방, houseLevel.ts) */
export const WARMTH_LEVELS = [0, 15, 35, 55, 90] as const;
export const WARMTH_NAMES = [
  '갓 지은 집',
  '정든 집',
  '아늑한 집',
  '포근한 집',
  '온기 가득한 집',
] as const;
/** 등불 단계마다 침대에서 잘 때 더 차는 기력 (sleep.ts SLEEP_BONUS 위에) */
export const WARMTH_SLEEP_BONUS = [0, 0, 5, 10, 15] as const;
export const WARMTH_SLEEP_MAX = WARMTH_SLEEP_BONUS[WARMTH_SLEEP_BONUS.length - 1]!;

export interface WarmthRoom {
  name: string;
  points: number;
  /** 이 방에 아직 없는 쓰임 (물어볼 때 한마디) */
  missing: WarmthPart[];
  /** 이 방에서 다 모은 세트 (furnitureSets.ts) */
  sets: FurnitureSet[];
}

export interface HouseWarmth {
  rooms: WarmthRoom[];
  total: number;
  /** 등불 단계 1~5 */
  level: number;
  name: string;
  /** 다음 단계까지 남은 점수 (5단계면 0) */
  toNext: number;
}

/** 집 단계의 방 이름 (작은 방이 생기면 둘, 다락까지 셋, 지하까지 넷) */
export const warmthRoomNames = (houseLevel: number): string[] =>
  houseLevel >= CELLAR_LEVEL
    ? ['거실', '작은 방', '다락', '지하']
    : houseLevel >= ATTIC_LEVEL
      ? ['거실', '작은 방', '다락']
      : houseLevel >= HOUSE_RAISE_LEVEL
        ? ['거실', '작은 방']
        : ['거실'];

/** 가구가 있는 방 (warmthRoomNames 차례): 지하 구역(23줄~) → 3, 다락 구역(12줄~) → 2, 칸막이 오른쪽 → 1, 그 밖 → 0 */
const roomOf = (rooms: number, d: { x: number; y?: number }): number =>
  rooms > 3 && (d.y ?? 0) >= HOUSE_ATTIC_END
    ? 3
    : rooms > 2 && (d.y ?? 0) >= HOUSE_MAIN_ROWS
      ? 2
      : rooms > 1 && d.x > HOUSE_PARTITION_X
        ? 1
        : 0;

/** 이 집 단계에서 가구가 있는 방 번호 (warmthRoomNames 차례 — 화면의 세트 효과도 같은 방 나누기) */
export const warmthRoomOf = (houseLevel: number, d: { x: number; y?: number }): number =>
  roomOf(warmthRoomNames(houseLevel).length, d);

export function houseWarmth(
  decor: readonly { kind: string; x: number; y?: number; map?: string; label?: string }[],
  houseLevel: number,
  style: { wall?: string; floor?: string } = {},
  /** 오늘 게임 날짜: 답례 꽃병에 싱싱한 꽃이 꽂혀 있으면 '초록'으로도 셈 (없으면 세지 않음) */
  today?: number,
): HouseWarmth {
  const names = warmthRoomNames(houseLevel);
  const styleBonus =
    (style.wall && style.wall !== DEFAULT_HOUSE_STYLE.wall ? WARMTH_STYLE : 0) +
    (style.floor && style.floor !== DEFAULT_HOUSE_STYLE.floor ? WARMTH_STYLE : 0);
  const rooms = names.map((name, i) => {
    const counts = new Map<string, number>();
    const parts = new Set<WarmthPart>();
    const kinds: string[] = [];
    let points = 0;
    for (const d of decor) {
      if (d.map !== undefined && d.map !== 'house') continue;
      const room = roomOf(names.length, d);
      if (room !== i) continue;
      kinds.push(d.kind);
      const part = WARMTH_PART_OF[d.kind as DecorKind];
      if (!part) continue;
      const n = (counts.get(d.kind) ?? 0) + 1;
      counts.set(d.kind, n);
      if (n > WARMTH_SAME_MAX) continue;
      points += WARMTH_PART_POINTS[part];
      parts.add(part);
      // 꽃병에 꽂은 싱싱한 꽃: 초록 한 가지 더 (같은 꽃병 종류는 WARMTH_SAME_MAX까지라 위에서 걸러짐)
      if (today !== undefined && vaseFresh(vaseBloom(d.kind, d.label), today)) {
        points += WARMTH_PART_POINTS.green;
        parts.add('green');
      }
    }
    // 빈 방은 벽지 덤도 없음 (가구가 하나라도 있어야)
    if (parts.size) points += parts.size * WARMTH_VARIETY + styleBonus;
    const sets = completeSets(kinds);
    points += sets.length * WARMTH_SET_BONUS;
    return {
      name,
      points: Math.min(WARMTH_ROOM_MAX, points),
      missing: WARMTH_PARTS.filter((p) => !parts.has(p)),
      sets,
    };
  });
  const total = rooms.reduce((s, r) => s + r.points, 0);
  let level = 1;
  for (let l = WARMTH_LEVELS.length; l >= 1; l--)
    if (total >= WARMTH_LEVELS[l - 1]!) {
      level = l;
      break;
    }
  const next = WARMTH_LEVELS[level];
  return {
    rooms,
    total,
    level,
    name: WARMTH_NAMES[level - 1]!,
    toNext: next === undefined ? 0 : next - total,
  };
}

/** 이 등불 단계에서 잠 덤 (sleep.ts SLEEP_BONUS 위에 더) */
export const warmthSleepBonus = (level: number): number =>
  WARMTH_SLEEP_BONUS[Math.max(0, Math.min(WARMTH_SLEEP_BONUS.length, Math.floor(level)) - 1)] ?? 0;

/** 물어볼 때 보여 주는 자세한 줄: "거실 42/60 · 작은 방 18/60 — 작은 방엔 아직 러그·불빛이 없어요" */
export function warmthDetail(w: HouseWarmth): string {
  const rooms = w.rooms.map((r) => `${r.name} ${r.points}/${WARMTH_ROOM_MAX}`).join(' · ');
  const room = [...w.rooms].sort((a, b) => a.points - b.points).find((r) => r.missing.length);
  let tip = '';
  if (room && room.points < WARMTH_ROOM_MAX) {
    const what =
      room.missing
        .slice(0, 2)
        .map((p) => WARMTH_PART_NAMES[p])
        .join('·') + (room.missing.length > 2 ? ' 같은 것' : '');
    tip = ` — ${room.name}엔 아직 ${what}${josa(what, '이')} 없어요`;
  }
  // 방을 다 채워도 닿지 않는 단계 (작은 방이 없을 때 5단계)는 점수 대신 집 넓히기로 안내
  const reachable = w.total + w.toNext <= w.rooms.length * WARMTH_ROOM_MAX;
  const next =
    w.toNext <= 0
      ? ''
      : reachable
        ? ` (다음 등불까지 ${w.toNext}점)`
        : ' (다음 등불은 작은 방이 생기면)';
  const sets = w.rooms.flatMap((r) => r.sets.map((s) => s.name));
  return `${rooms}${next}${tip}${sets.length ? ` · 세트: ${sets.join('·')}` : ''}`;
}
