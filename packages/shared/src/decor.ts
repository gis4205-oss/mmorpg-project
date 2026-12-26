// 꾸미기(울타리·돌길·화분)와 보관 상자 (docs/GAME_DATA.md 9장), 집 안 가구 (21장).
// 주인만 내 농장·내 집에 놓고 거둠. 서버가 판정하고 클라이언트는 그림·충돌 예측에 같은 함수를 씀
import { PHOTO_FRAME, isPhoto } from './photoFrame.ts';
import { renameItemId } from './saveData.ts';
import type { Weather } from './weather.ts';
import { MAP_IDS, TILE_SIZE } from './constants.ts';
import { addItem, itemById, type Inventory } from './items.ts';
import { arrivalTile, mapInfo, tileBlocked, type CollisionGrid } from './world/collision.ts';
import { tileKey } from './farm.ts';
import { cleanChat, filterBadWords, takeChars } from './social.ts';
import { FISH, fishById, sizeLabel } from './fishing.ts';
import { josa } from './josa.ts';
import { encodeVaseBloom, isFavVase, vaseBloom } from './flowerBreed.ts';
import { DRYING_RACK, encodeRack, isIslandWork, rackLoad } from './islandWorks.ts';

export const DECOR_KINDS = [
  'fence',
  'stone_path',
  'flower_pot',
  'chest',
  // 떠돌이 상인 한정 (merchant.ts)
  'lantern',
  'bench',
  'scarecrow',
  // 섬 꾸미기 (잡화점, 밖에만)
  'flower_bed',
  'young_tree',
  'signpost',
  'bird_bath',
  'well',
  'apple_tree',
  'peach_tree',
  'chestnut_tree',
  // 겨울 눈 오는 날 눈덩이로 만드는 눈사람 (밖에만, 겨울이 지나면 녹은 모습)
  'snowman',
  // 가을 수확제 기념품 (harvest.ts, 밖에만)
  'harvest_scarecrow',
  // 겨울 별빛 축제 기념품 (starlight.ts, 밖에만)
  'star_tree',
  // 봄 꽃 축제·여름 바닷가 축제 기념품 (springSummerFest.ts, 밖에만)
  'flower_arch',
  'shell_chime',
  // 이번 주 꾸미기 (weeklyDecor.ts, 밖에만)
  'weathervane',
  'stone_lantern',
  'sunflower_pot',
  'birdhouse',
  // 별자리 보기 보상 (stars.ts, 집 안·밖 어디든)
  'telescope',
  // 찻집 단골 수첩 보상 (teaStall.ts, 집 안·밖 어디든)
  'tea_table',
  // 좋아하는 꽃 답례 꽃병 (flowerBreed.ts FAV_VASES, 집 안·밖 어디든)
  'fav_vase_white',
  'fav_vase_sky',
  'fav_vase_yellow',
  'fav_vase_orange',
  'fav_vase_purple',
  // 주민 이야기를 마치면 받는 꾸밈 (residentTales.ts gift, 집 안·밖 어디든)
  'tale_pressed',
  'tale_boat',
  'tale_bread',
  'tale_lamp',
  'tale_lighthouse',
  // 주민 별자리 다섯을 다 보면 (residentStars.ts)
  'neighbor_star_jar',
  // 마을 이야기 2부를 마치면 (townStory2.ts TOWN2_GIFT)
  'lantern_sapling',
  // 주민 이야기 둘째 장을 마치면 (residentTales2.ts gift)
  'tale2_notebook',
  'tale2_knot',
  'tale2_bundle',
  'tale2_brazier',
  'tale2_signal',
  // 단짝 이웃이 되면 (residentPal.ts gift). 이름판은 돌리면 글씨 색, 스위치는 돌리면 켜지고 꺼짐
  'pal_page',
  'pal_plate',
  'pal_mold',
  'pal_bowl',
  'pal_switch',
  // 마을 이야기 3부를 마치면 (townStory3.ts TOWN3_GIFT) — 등 빛이 게임 계절을 따름
  'season_lantern',
  // 마을 이야기 4부를 마치면 (townStory4.ts TOWN4_GIFT)
  'song_chime',
  // 마을 이야기 5부를 마치면 (townStory5.ts TOWN5_GIFT) — 밤에 빛남
  'sprout_lamp',
  // 잎등을 네 번 띄우면 너울의 편지로 (leafLantern.ts LEAF_GARLAND) — 밤에 은은히 빛남
  'leaf_garland',
  // 계절 소풍 넷에 도시락을 나누면 보리의 편지로 (picnic.ts PICNIC_BASKET)
  'picnic_basket',
  // 마을 낚시 대회 1등이면 물결의 편지로 (derby.ts DERBY_TROPHY)
  'derby_trophy',
  // 마을 요리 대회 1등이면 모락의 편지로 (cookoff.ts COOKOFF_TROPHY)
  'golden_ladle',
  // 반려동물과 하트 10이 되면 (pet.ts PET_HOUSE_ITEM) — 반려동물이 그 앞에서 쉼
  'pet_house',
  // 닭과 처음 하트 10이 되면 (coop.ts HEN_GIFT_ITEM)
  'feather_stand',
  // 소·양과 처음 하트 10이 되면 (barn.ts STOCK gift)
  'cow_bell',
  'sheep_doll',
  // 숨은 길 넷을 다 찾으면 (secrets.ts SECRET_PRIZE)
  'wish_cairn',
  // 새를 여덟·열여섯 종 보면 (birds.ts BIRD_GIFTS) — 모이대를 섬에 놓으면 새가 한 마리 더
  'bird_feeder',
  'wooden_duck',
  // 섬 설비 (islandWorks.ts, 작업대에서 만듦, 밖에만)
  'drying_rack',
  'beehive',
  // 닭장 (coop.ts, 목공방에서 지음)
  'coop',
  // 유리 온실 (greenhouse.ts, 목공방에서 지음)
  'greenhouse',
  // 외양간 (barn.ts, 목공방에서 지음)
  'barn',
  // 집 안 가구 (잡화점)
  'bed',
  'table',
  'chair',
  'rug',
  'bookshelf',
  'sofa',
  'floor_lamp',
  'grandfather_clock',
  // 작업대에서 만드는 가구
  'nightstand',
  'plant_shelf',
  'wood_stove',
  'fish_tank',
  // 계절 가구 (잡화점, 계절마다 둘)
  'cherry_vase',
  'pastel_rug',
  'shell_lamp',
  'hammock',
  'pumpkin_lamp',
  'maple_rug',
  'fireplace',
  'snowman_doll',
  // 벽에 거는 것
  'painting',
  'wall_clock',
  'wreath',
  // 작업대에서 만드는 벽걸이: 도감 크기 기록을 거는 액자
  'fish_print',
  // 작업대에서 어항을 넓힘: 물고기 여럿 (BIG_TANK_MAX)
  'big_tank',
  // 세트 가구 (furnitureSets.ts): 작업대·잡화점
  'stump_stool',
  'mushroom_lamp',
  'wave_painting',
  'bread_oven',
  'cupboard',
  'star_chart',
  'study_desk',
  'flower_stand',
  'knit_armchair',
  // 세트 가구 둘째 묶음 (솔바람 다실·달빛 음악실·도토리 아이방)
  'paper_lantern',
  'floor_cushion',
  'ink_scroll',
  'piano',
  'gramophone',
  'rocking_horse',
  'toy_chest',
  'star_mobile',
  // 동굴 아래층 주괴로 만드는 불빛 (caveFloors.ts)
  'silver_candle',
  'moon_lamp',
  'photo_frame',
  // 외양간 양털로 만드는 것 (barn.ts)
  'wool_rug',
  'knit_hanging',
  'yarn_basket',
] as const;
export type DecorKind = (typeof DECOR_KINDS)[number];
export const isDecorKind = (v: unknown): v is DecorKind => DECOR_KINDS.includes(v as DecorKind);

/** 지나갈 수 없는 꾸미기 (돌길만 밟고 지나감) */
export const DECOR_BLOCKS: Record<DecorKind, boolean> = {
  fence: true,
  stone_path: false,
  flower_pot: true,
  chest: true,
  lantern: true,
  bench: true,
  scarecrow: true,
  snowman: true,
  harvest_scarecrow: true,
  star_tree: true,
  flower_arch: true,
  shell_chime: true,
  weathervane: true,
  stone_lantern: true,
  sunflower_pot: true,
  birdhouse: true,
  telescope: true,
  tea_table: true,
  fav_vase_white: true,
  fav_vase_sky: true,
  fav_vase_yellow: true,
  fav_vase_orange: true,
  fav_vase_purple: true,
  tale_pressed: true,
  tale_boat: true,
  tale_bread: true,
  tale_lamp: true,
  tale_lighthouse: true,
  neighbor_star_jar: true,
  lantern_sapling: true,
  tale2_notebook: true,
  tale2_knot: true,
  tale2_bundle: true,
  tale2_brazier: true,
  tale2_signal: true,
  pal_page: true,
  pal_plate: true,
  pal_mold: true,
  pal_bowl: true,
  pal_switch: true,
  season_lantern: true,
  song_chime: true,
  sprout_lamp: true,
  leaf_garland: true,
  picnic_basket: true,
  derby_trophy: true,
  golden_ladle: true,
  pet_house: true,
  feather_stand: true,
  cow_bell: true,
  sheep_doll: true,
  wish_cairn: true,
  bird_feeder: true,
  wooden_duck: true,
  drying_rack: true,
  beehive: true,
  coop: true,
  greenhouse: true,
  barn: true,
  flower_bed: true,
  young_tree: true,
  signpost: true,
  bird_bath: true,
  well: true,
  apple_tree: true,
  peach_tree: true,
  chestnut_tree: true,
  bed: true,
  table: true,
  chair: true,
  rug: false,
  bookshelf: true,
  sofa: true,
  floor_lamp: true,
  grandfather_clock: true,
  nightstand: true,
  plant_shelf: true,
  wood_stove: true,
  fish_tank: true,
  cherry_vase: true,
  pastel_rug: false,
  shell_lamp: true,
  hammock: true,
  pumpkin_lamp: true,
  maple_rug: false,
  fireplace: true,
  snowman_doll: true,
  painting: false,
  wall_clock: false,
  wreath: false,
  fish_print: false,
  big_tank: true,
  stump_stool: true,
  mushroom_lamp: true,
  wave_painting: false,
  bread_oven: true,
  cupboard: true,
  star_chart: false,
  study_desk: true,
  flower_stand: true,
  knit_armchair: true,
  paper_lantern: true,
  floor_cushion: true,
  ink_scroll: false,
  piano: true,
  gramophone: true,
  rocking_horse: true,
  toy_chest: true,
  star_mobile: false,
  silver_candle: true,
  moon_lamp: true,
  photo_frame: false,
  wool_rug: false,
  knit_hanging: false,
  yarn_basket: true,
};

/** 꾸미기를 놓는 맵 */
export type DecorMap = 'farm' | 'house';
/** 바닥에 까는 꾸미기 (캐릭터 아래에 그림) */
export const DECOR_FLAT: readonly DecorKind[] = [
  'stone_path',
  'rug',
  'pastel_rug',
  'maple_rug',
  'wool_rug',
];
/** 집 안 가구 (집 안에만) */
export const FURNITURE: readonly DecorKind[] = [
  'bed',
  'table',
  'chair',
  'rug',
  'bookshelf',
  'sofa',
  'floor_lamp',
  'grandfather_clock',
  'nightstand',
  'plant_shelf',
  'wood_stove',
  'fish_tank',
  'cherry_vase',
  'pastel_rug',
  'shell_lamp',
  'hammock',
  'pumpkin_lamp',
  'maple_rug',
  'fireplace',
  'snowman_doll',
  'painting',
  'wall_clock',
  'wreath',
  'fish_print',
  'big_tank',
  'stump_stool',
  'mushroom_lamp',
  'wave_painting',
  'bread_oven',
  'cupboard',
  'star_chart',
  'study_desk',
  'flower_stand',
  'knit_armchair',
  'paper_lantern',
  'floor_cushion',
  'ink_scroll',
  'piano',
  'gramophone',
  'rocking_horse',
  'toy_chest',
  'star_mobile',
  'silver_candle',
  'moon_lamp',
  'photo_frame',
  'wool_rug',
  'knit_hanging',
  'yarn_basket',
];
/** 벽에 거는 것: 집 안 벽(벽지 칸)에만, 벽을 바라보고 걸음 */
export const WALL_DECOR: readonly DecorKind[] = [
  'painting',
  'wall_clock',
  'wreath',
  'fish_print',
  'wave_painting',
  'star_chart',
  'ink_scroll',
  'star_mobile',
  'photo_frame',
  'knit_hanging',
];
export const isWallDecor = (kind: DecorKind) => WALL_DECOR.includes(kind);
/** 밖에만 놓는 꾸미기 (나머지 화분·상자·등불·벤치는 어디든) */
const OUTDOOR_ONLY: readonly DecorKind[] = [
  'fence',
  'stone_path',
  'scarecrow',
  'flower_bed',
  'young_tree',
  'signpost',
  'bird_bath',
  'well',
  'apple_tree',
  'peach_tree',
  'chestnut_tree',
  'snowman',
  'harvest_scarecrow',
  'star_tree',
  'flower_arch',
  'shell_chime',
  'weathervane',
  'stone_lantern',
  'sunflower_pot',
  'birdhouse',
  'bird_feeder',
  'drying_rack',
  'beehive',
  'coop',
  'greenhouse',
  'barn',
];

/** 이 꾸미기를 이 맵에 놓을 수 있는지 */
export function decorAllowed(kind: DecorKind, map: DecorMap): boolean {
  if (FURNITURE.includes(kind)) return map === 'house';
  if (OUTDOOR_ONLY.includes(kind)) return map === 'farm';
  return true;
}

/** 꾸미기가 놓인 맵 (map이 없으면 농장: 집이 생기기 전 기록) */
export const decorMapOf = (d: { map?: DecorMap }): DecorMap => d.map ?? 'farm';

/** 차지하는 칸 [가로, 세로] (없으면 1칸). (x, y)는 왼쪽 위 칸 */
export const DECOR_FOOT: Partial<Record<DecorKind, readonly [number, number]>> = {
  bed: [2, 2],
  table: [2, 1],
  bookshelf: [2, 1],
  sofa: [2, 1],
  rug: [3, 2],
  plant_shelf: [2, 1],
  fish_tank: [2, 1],
  big_tank: [3, 1],
  pastel_rug: [3, 2],
  hammock: [2, 1],
  maple_rug: [3, 2],
  wool_rug: [3, 2],
  fireplace: [2, 1],
  cupboard: [2, 1],
  study_desk: [2, 1],
  piano: [2, 1],
  photo_frame: [2, 1],
  coop: [3, 2],
  greenhouse: [4, 3],
  barn: [4, 3],
};
export const decorFoot = (kind: DecorKind, rot = 0): readonly [number, number] => {
  const [w, h] = DECOR_FOOT[kind] ?? [1, 1];
  return rot > 0 ? [h, w] : [w, h];
};

/**
 * 돌릴 수 있는 가구와 방향 수 (docs/GAME_DATA.md 21장).
 * rot 0 = 앞모습(처음 놓을 때), 1 = 옆으로 돌림(오른쪽을 봄), 2 = 옆으로 돌려 왼쪽을 봄.
 * 옆으로 돌리면 차지하는 칸의 가로·세로가 바뀜. 좌우가 같은 가구는 0·1만
 */
export const DECOR_TURNS: Partial<Record<DecorKind, 2 | 3>> = {
  chair: 3,
  table: 2,
  rug: 2,
  bookshelf: 3,
  sofa: 3,
  plant_shelf: 3,
  fish_tank: 2,
  pastel_rug: 2,
  hammock: 2,
  maple_rug: 2,
  wool_rug: 2,
  fireplace: 3,
  // 눈사람: 돌리면 꾸밈이 바뀜 (0 모자, 1 목도리, 2 양동이)
  snowman: 3,
  // 파도소리호 이름판: 돌리면 글씨 색이 바뀜 (0 노을색, 1 바다색, 2 등불색 — residentPal.ts PAL_COLORS)
  pal_plate: 3,
  // 작은 등대 스위치: 돌리면 켜짐(1)·꺼짐(0)
  pal_switch: 2,
};
export const canTurn = (kind: DecorKind) => DECOR_TURNS[kind] !== undefined;
/** 한 번 돌린 다음 방향 */
export const nextRot = (kind: DecorKind, rot = 0) => (rot + 1) % (DECOR_TURNS[kind] ?? 1);
/** DB·메시지에서 온 방향 정리 (돌릴 수 없거나 잘못된 값이면 0) */
export const cleanRot = (kind: DecorKind, raw: unknown): number =>
  Number.isInteger(raw) && (raw as number) > 0 && (raw as number) < (DECOR_TURNS[kind] ?? 1)
    ? (raw as number)
    : 0;

/** 바닥에 깔려서 위에 다른 가구를 놓을 수 있는 것 (러그). 러그끼리는 겹치지 않음 */
export const isUnderlay = (kind: DecorKind) =>
  kind === 'rug' || kind === 'pastel_rug' || kind === 'maple_rug' || kind === 'wool_rug';

/** 룸·상태에서 꾸미기를 찾는 키: 왼쪽 위 칸 (러그는 위에 놓인 가구와 겹치지 않게 따로) */
export const decorKey = (d: { x: number; y: number; kind: DecorKind }) =>
  isUnderlay(d.kind) ? `${d.x},${d.y}/u` : tileKey(d.x, d.y);

/** 꾸미기가 차지하는 칸들 */
export function decorTiles(d: {
  x: number;
  y: number;
  kind: DecorKind;
  rot?: number;
}): [number, number][] {
  const [w, h] = decorFoot(d.kind, d.rot);
  const out: [number, number][] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.push([d.x + i, d.y + j]);
  return out;
}

/**
 * 바라보는 칸(front)에 놓을 때 왼쪽 위 칸: 바라보는 쪽으로 뻗어 나감
 * (위를 보면 위로, 왼쪽을 보면 왼쪽으로. 아래·오른쪽은 오른쪽 아래로)
 */
export function placeAnchor(
  kind: DecorKind,
  front: { x: number; y: number },
  facing: 'down' | 'left' | 'right' | 'up',
): { x: number; y: number } {
  const [w, h] = decorFoot(kind);
  return {
    x: facing === 'left' ? front.x - w + 1 : front.x,
    y: facing === 'up' ? front.y - h + 1 : front.y,
  };
}

/** 밀어서 옮길 수 있는 것: 집 안 가구와 농장 꾸미기 (벽에 건 것은 낫으로 거둔 뒤 다시 걺) */
export const canPush = (kind: DecorKind) => !isWallDecor(kind);

/** 미는 쪽 (바라보는 방향) */
export const PUSH_DIRS = ['down', 'left', 'right', 'up'] as const;
export type PushDir = (typeof PUSH_DIRS)[number];
export const isPushDir = (v: unknown): v is PushDir => PUSH_DIRS.includes(v as PushDir);

/** 바라보는 쪽으로 한 칸 민 자리 (왼쪽 위 칸이 한 칸 움직임, 방향·상자 내용은 그대로) */
export function pushedDecor<T extends { x: number; y: number }>(d: T, facing: PushDir): T {
  const [dx, dy] = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[facing];
  return { ...d, x: d.x + dx!, y: d.y + dy! };
}

/** (px, py)에서 꾸미기의 가장 가까운 칸까지 (칸 수, 대각선도 1) */
export function decorDistance(
  px: number,
  py: number,
  d: { x: number; y: number; kind: DecorKind; rot?: number },
) {
  const [w, h] = decorFoot(d.kind, d.rot);
  const dx = px < d.x ? d.x - px : px > d.x + w - 1 ? px - (d.x + w - 1) : 0;
  const dy = py < d.y ? d.y - py : py > d.y + h - 1 ? py - (d.y + h - 1) : 0;
  return Math.max(dx, dy);
}

/** 보관 상자 칸 수 */
export const CHEST_SIZE = 36;
/** 상자 이름표 길이 */
export const CHEST_LABEL_MAX = 8;

/** 상자 이름표 정리: 한 줄, 금칙어 가림, 길이 제한 (빈 글 = 이름표 떼기) */
export function cleanChestLabel(text: unknown): string {
  if (typeof text !== 'string') return '';
  // 글자 단위로 자름 (이모지 반쪽이 남으면 jsonb 저장이 실패함 — social.ts takeChars)
  return takeChars(
    filterBadWords(cleanChat(takeChars(text, CHEST_LABEL_MAX * 2))),
    CHEST_LABEL_MAX,
  );
}
// ── 물고기 탁본·어항 (GAME_DATA.md 21장): label 칸에 물고기를 적음 ──
// 탁본 "crucian:23.4" = 주인 도감의 크기 기록을 그 순간 그대로 (E로 다음 물고기), 어항 "crucian" = 물고기를 들고 Space로 넣음
export const FISH_DECOR: readonly DecorKind[] = ['fish_print', 'fish_tank', 'big_tank'];
export const isFishDecor = (kind: string) => FISH_DECOR.includes(kind as DecorKind);
export interface DecorFish {
  id: string;
  /** 탁본만: 걸 때의 크기 기록 (cm) */
  cm?: number;
}
/** label → 물고기 (모르는 물고기·잘못된 값이면 undefined). 큰 어항은 tankFishes */
export function decorFish(kind: string, label: string | undefined): DecorFish | undefined {
  if (!label || !isFishDecor(kind) || kind === 'big_tank') return undefined;
  const [id, raw] = label.split(':');
  if (!id || !fishById(id)) return undefined;
  if (kind === 'fish_tank') return { id };
  const cm = Number(raw);
  return Number.isFinite(cm) && cm > 0 && cm < 1000
    ? { id, cm: Math.round(cm * 10) / 10 }
    : undefined;
}
export const encodeDecorFish = (f: DecorFish) => (f.cm ? `${f.id}:${f.cm}` : f.id);
/** DB에서 읽은 label 정리 (상자는 이름표, 탁본·어항은 물고기, 나머지는 없음) */
export function cleanDecorLabel(kind: string, label: unknown): string {
  if (kind === 'chest') return cleanChestLabel(label);
  // 사진 액자: 작은 사진 글 (photoFrame.ts)
  if (kind === PHOTO_FRAME) return isPhoto(label) ? label : '';
  if (typeof label !== 'string') return '';
  // 답례 꽃병: 꽂은 꽃 "색:날짜" (flowerBreed.ts vaseBloom)
  if (isFavVase(kind)) {
    const b = vaseBloom(kind, label);
    return b ? encodeVaseBloom(b) : '';
  }
  // 건조대: 널어 둔 것 "나오는 것:벌 수"
  if (kind === DRYING_RACK) {
    const l = rackLoad(label);
    return l ? encodeRack(l) : '';
  }
  if (kind === 'big_tank') return tankFishes(kind, label).join(',');
  const f = decorFish(kind, label);
  return f ? encodeDecorFish(f) : '';
}
// ── 어항 (작은 어항 1마리, 큰 어항 "crucian,carp,…" BIG_TANK_MAX마리) ──
export const BIG_TANK_MAX = 4;
export const isTank = (kind: string) => kind === 'fish_tank' || kind === 'big_tank';
export const tankCapacity = (kind: string) =>
  kind === 'big_tank' ? BIG_TANK_MAX : isTank(kind) ? 1 : 0;
/** 어항 속 물고기 id들 (넣은 차례, 모르는 물고기는 뺌) */
export function tankFishes(kind: string, label: string | undefined): string[] {
  if (!label || !isTank(kind)) return [];
  if (kind === 'fish_tank') {
    const f = decorFish(kind, label);
    return f ? [f.id] : [];
  }
  return label
    .split(',')
    .filter((id) => !!fishById(id))
    .slice(0, BIG_TANK_MAX);
}
/** 물고기 하나 더 넣은 label. 가득 차 있으면 가장 먼저 넣은 물고기를 놓아줌 (freed) */
export function addTankFish(
  kind: string,
  label: string | undefined,
  fishId: string,
): { label: string; freed?: string; count: number } {
  const list = [...tankFishes(kind, label), fishId];
  const freed = list.length > tankCapacity(kind) ? list.shift() : undefined;
  return { label: list.join(','), count: list.length, ...(freed ? { freed } : {}) };
}
/** 어항에 그릴 크기 (가방 아이콘 배율): 물고기의 보통 크기(잡히는 크기 가운데)를 따라 0.35 ~ 0.75 */
export function tankFishScale(fishId: string): number {
  const mid = (f: { size: readonly [number, number] }) => (f.size[0] + f.size[1]) / 2;
  const f = fishById(fishId);
  if (!f) return 0.5;
  const all = FISH.map(mid);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const t = hi > lo ? (mid(f) - lo) / (hi - lo) : 0.5;
  return Math.round((0.35 + 0.4 * Math.sqrt(t)) * 100) / 100;
}
/** 이름표 글: "붕어 23.4cm" (어항은 이름만) */
export function decorFishText(f: DecorFish): string {
  const name = fishName(f.id);
  return f.cm ? `${name} ${sizeLabel(f.cm)}` : name;
}
const fishName = (id: string) => itemById(id)?.name ?? id;
/** 탁본 E: 크기 기록이 있는 물고기 중 지금 다음 것 (도감 순서, 끝이면 처음). 기록이 없으면 undefined */
export function nextPrintFish(
  sizes: Record<string, number> | undefined,
  current: DecorFish | undefined,
): DecorFish | undefined {
  const have = FISH.filter((f) => (sizes?.[f.id] ?? 0) > 0);
  if (!have.length) return undefined;
  const at = have.findIndex((f) => f.id === current?.id);
  const next = have[(at + 1) % have.length]!;
  return { id: next.id, cm: sizes![next.id]! };
}

/** 농장에 놓을 수 있는 꾸미기 수 (DB·화면 부담 상한) */
export const DECOR_MAX = 400;

/** 눈덩이 하나에 드는 기력 (눈 오는 날 섬에서 맨손으로 땅을 보고 쓰기) */
export const SNOWBALL_ENERGY = 1;
/** 눈사람 꾸밈 이름 (rot 0~2) */
export const SNOWMAN_STYLES = ['모자', '목도리', '양동이'] as const;
/** decor.png 프레임: 30~32 겨울 눈사람 (꾸밈마다), 33 겨울이 지나 녹은 눈사람 */
export const snowmanFrame = (rot: number | undefined, season: string): number =>
  season === 'winter' ? 30 + Math.min(2, Math.max(0, rot ?? 0)) : 33;

/** 농장에 놓인 꾸미기 하나. 상자면 items (길이 CHEST_SIZE) */
export interface DecorRecord {
  x: number;
  y: number;
  kind: DecorKind;
  /** 집 안이면 'house' (없으면 농장) */
  map?: DecorMap;
  /** 돌린 방향 (DECOR_TURNS, 없으면 0) */
  rot?: number;
  items?: Inventory;
  /** 상자 이름표 (없으면 빈 글). 탁본·어항은 걸어 둔 물고기 (decorFish — DB label 칸을 같이 씀) */
  label?: string;
  /** 어린 나무를 심은 게임 날짜 (자라는 나무, TREE_GROW_DAYS) */
  planted?: number;
  /** 가구 칠 (furniturePaint.ts FURNITURE_PAINTS, 없으면 본래 색) */
  paint?: number;
}

// ── 자라는 나무 (GAME_DATA.md 10장): 어린 나무·열매나무 묘목을 놓고 TREE_GROW_DAYS일이 지나면 다 자람,
// 하루 한 번 흔들어 제철 열매 ──
export const TREE_GROW_DAYS = 7;
/**
 * 한 섬에 심을 수 있는 열매나무(어린 나무·묘목) 수. 나무는 씨앗·물 없이 매일 열매라서
 * 작물(한 칸 하루 최고 약 23G)보다 훨씬 벌이가 좋음 → 수와 열매 수로 조절 (docs/GAME_DATA.md)
 */
export const FRUIT_TREE_MAX = 8;
type Drop = { itemId: string; quantity: number };
/** 계절마다 떨어지는 열매 (어린 나무: 봄·여름 산딸기, 가을 숲버섯, 겨울 솔방울) */
export const TREE_FRUIT: Record<'spring' | 'summer' | 'autumn' | 'winter', Drop> = {
  spring: { itemId: 'wild_berry', quantity: 2 },
  summer: { itemId: 'wild_berry', quantity: 3 },
  autumn: { itemId: 'mushroom', quantity: 2 },
  winter: { itemId: 'pinecone', quantity: 3 },
};
/** 자라는 나무: 다 자란 그림(nodes.png 프레임)·제철 열매 (없는 계절은 쉼) */
export const FRUIT_TREES: Partial<
  Record<
    DecorKind,
    {
      grownFrame: number;
      /** 봄에 꽃이 핀 그림 (봄에 열매가 안 열리는 나무, nodes.png) */
      blossomFrame?: number;
      /** 겨울에 열매가 없는 나무: 겨울 동안 눈 쌓인 그림 */
      snowFrame?: number;
      fruit: Partial<Record<keyof typeof TREE_FRUIT, Drop>>;
    }
  >
> = {
  young_tree: { grownFrame: 27, fruit: TREE_FRUIT },
  apple_tree: {
    grownFrame: 28,
    blossomFrame: 31,
    snowFrame: 33,
    fruit: { summer: { itemId: 'apple', quantity: 1 }, autumn: { itemId: 'apple', quantity: 2 } },
  },
  peach_tree: {
    grownFrame: 29,
    snowFrame: 33,
    fruit: { spring: { itemId: 'peach', quantity: 1 }, summer: { itemId: 'peach', quantity: 2 } },
  },
  chestnut_tree: {
    grownFrame: 30,
    blossomFrame: 32,
    fruit: {
      autumn: { itemId: 'chestnut', quantity: 2 },
      winter: { itemId: 'chestnut', quantity: 1 },
    },
  },
};
/**
 * 오늘 흔들면 나오는 열매 (제철이 아니면 null). 날씨 덤 1개:
 * 바람 부는 날은 바람에 떨어진 열매까지(wind), 비 온 다음 날은 탐스럽게 하나 더(rain). 둘 다면 1개만
 */
export function treeFruitToday(
  kind: DecorKind,
  season: keyof typeof TREE_FRUIT,
  today: Weather,
  yesterday: Weather,
): (Drop & { bonus?: 'wind' | 'rain' }) | null {
  const base = FRUIT_TREES[kind]?.fruit[season];
  if (!base) return null;
  const bonus = today === 'wind' ? 'wind' : yesterday === 'rain' ? 'rain' : undefined;
  return bonus ? { ...base, quantity: base.quantity + 1, bonus } : { ...base };
}

/** 다 자란 나무 그림: 봄에 꽃이 피는 나무는 봄에 꽃, 겨울에 쉬는 나무는 겨울에 눈 쌓인 그림 */
export const grownTreeFrame = (kind: DecorKind, season: keyof typeof TREE_FRUIT) => {
  const t = FRUIT_TREES[kind];
  if (!t) return undefined;
  if (season === 'spring' && t.blossomFrame !== undefined) return t.blossomFrame;
  if (season === 'winter' && t.snowFrame !== undefined) return t.snowFrame;
  return t.grownFrame;
};

export const isFruitTree = (kind: string): boolean => kind in FRUIT_TREES;
/** 날짜(planted)를 적는 꾸미기: 열매나무는 심은 날, 섬 설비는 널은 날·꿀을 거둔 날 */
export const keepsDay = (kind: string): boolean => isFruitTree(kind) || isIslandWork(kind);
/** 다 자랐는지 (심은 날을 모르는 옛 나무는 다 자란 것으로) */
export const treeGrown = (d: { kind: string; planted?: number }, today: number) =>
  isFruitTree(d.kind) &&
  (d.planted === undefined || d.planted < 0 || today - d.planted >= TREE_GROW_DAYS);
/** 다 자랄 때까지 남은 날 */
export const treeDaysLeft = (d: { planted?: number }, today: number) =>
  d.planted === undefined || d.planted < 0 ? 0 : Math.max(0, TREE_GROW_DAYS - (today - d.planted));

export const emptyChest = (): Inventory => Array.from({ length: CHEST_SIZE }, () => null);

/**
 * 꾸미기를 놓으면 안 되는 칸: 포털, 이 맵으로 들어올 때 서는 칸, 처음 위치, 이름 붙은 지점과 그 주변,
 * 채집 지점. (막으면 들어오자마자 갇히거나 출하함·화덕을 못 쓰게 됨)
 */
const reservedCache = new Map<string, Set<string>>();
export function reservedTiles(mapId: (typeof MAP_IDS)[number]): Set<string> {
  let set = reservedCache.get(mapId);
  if (set) return set;
  set = new Set();
  const info = mapInfo(mapId);
  const add = (x: number, y: number, r = 0) => {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) set!.add(tileKey(x + dx, y + dy));
  };
  for (const p of info.portals) {
    for (let y = Math.floor(p.y / TILE_SIZE); y < Math.ceil((p.y + p.height) / TILE_SIZE); y++)
      for (let x = Math.floor(p.x / TILE_SIZE); x < Math.ceil((p.x + p.width) / TILE_SIZE); x++)
        add(x, y, 1);
  }
  for (const from of MAP_IDS) {
    if (from === mapId) continue;
    if (!mapInfo(from).portals.some((p) => p.targetMap === mapId)) continue;
    const t = arrivalTile(mapId, from);
    add(t.tileX, t.tileY, 1);
  }
  add(info.spawn.tileX, info.spawn.tileY, 1);
  for (const p of Object.values(info.points)) add(p.tileX, p.tileY, 1);
  for (const g of info.gather) add(g.tileX, g.tileY);
  reservedCache.set(mapId, set);
  return set;
}

export interface PlaceContext {
  /** 벽에 거는 것인데 벽지 칸이 아님 (창문·천장·바닥) */
  notWall?: boolean;
  /** 이 맵에 놓을 수 없는 종류 (가구는 집 안, 울타리 등은 밖) */
  wrongMap?: DecorMap;
  /** 맵 자체 충돌 (나무·울타리·집) */
  mapBlocked: boolean;
  reserved: boolean;
  /** 갈아 둔 땅 (작물·스프링클러 포함) */
  tilled: boolean;
  /** 이미 꾸미기가 있음 */
  occupied: boolean;
  /** 물 칸 */
  water: boolean;
  /** 지나갈 수 없는 꾸미기인데 그 칸에 누가 서 있음 */
  someoneThere: boolean;
  /** 다락 계단·바닥 문으로 오가는 길을 끊음 (houseLevel.ts atticPathOk) */
  stairPath?: boolean;
  /** 지금 놓인 꾸미기 수 */
  count: number;
  /** 열매나무를 놓을 때만: 지금 섬에 있는 열매나무 수 (FRUIT_TREE_MAX) */
  trees?: number;
  /** 섬 설비를 놓을 때만: 그 종류의 이름·지금 놓인 수·한도 (islandWorks.ts WORK_MAX) */
  works?: { name: string; count: number; max: number };
  /** 눈사람인데 겨울이 아님 */
  notWinter?: boolean;
}

/** 놓을 수 없는 이유 (놓을 수 있으면 null) */
export function placeProblem(c: PlaceContext): string | null {
  if (c.wrongMap === 'house') return '가구는 집 안에 놓을 수 있어요.';
  if (c.wrongMap === 'farm') return '이건 집 밖(농장)에 놓을 수 있어요.';
  if (c.notWall) return '벽(벽지)을 바라보고 걸어 주세요.';
  if (c.count >= DECOR_MAX) return `꾸미기는 ${DECOR_MAX}개까지 놓을 수 있어요.`;
  if (c.notWinter) return '눈사람은 겨울에만 세울 수 있어요.';
  if (c.trees !== undefined && c.trees >= FRUIT_TREE_MAX)
    return `열매나무(어린 나무·묘목)는 섬에 ${FRUIT_TREE_MAX}그루까지 심을 수 있어요.`;
  if (c.works && c.works.count >= c.works.max)
    return `${c.works.name}${josa(c.works.name, '은')} 섬에 ${c.works.max}개까지 놓을 수 있어요.`;
  if (c.mapBlocked || c.water) return '여기에는 놓을 수 없어요.';
  if (c.reserved) return '길목이나 시설 가까이에는 놓을 수 없어요.';
  if (c.occupied) return '이미 무언가 놓여 있어요.';
  if (c.stairPath) return '다락 계단으로 오가는 길을 막게 돼요. 다른 자리에 놓아 주세요.';
  if (c.tilled) return '갈아 둔 땅에는 놓을 수 없어요. 낫으로 평평하게 고른 뒤 놓으세요.';
  if (c.someoneThere) return '누가 서 있는 자리에는 놓을 수 없어요.';
  return null;
}

/** 맵 충돌 + 지나갈 수 없는 꾸미기 (농장 룸마다 따로). 여러 칸 가구는 모든 칸이 막힘 */
export function decorGrid(base: CollisionGrid, decor: Iterable<DecorRecord>): CollisionGrid {
  const blocked = base.blocked.slice();
  for (const d of decor) {
    if (!DECOR_BLOCKS[d.kind]) continue;
    for (const [x, y] of decorTiles(d)) {
      if (tileBlocked(base, x, y)) continue;
      blocked[y * base.width + x] = 1;
    }
  }
  return { width: base.width, height: base.height, blocked };
}

/** 울타리 그림: 옆 울타리와 이어짐 (위 1, 오른쪽 2, 아래 4, 왼쪽 8) */
export function fenceMask(isFence: (x: number, y: number) => boolean, x: number, y: number) {
  return (
    (isFence(x, y - 1) ? 1 : 0) |
    (isFence(x + 1, y) ? 2 : 0) |
    (isFence(x, y + 1) ? 4 : 0) |
    (isFence(x - 1, y) ? 8 : 0)
  );
}

// ── 보관 상자 ───────────────────────────────────────────

export type ChestMoveResult =
  | { ok: true; inventory: Inventory; chest: Inventory; bagSlots: number[]; chestSlots: number[] }
  | { ok: false; reason: string };

/** 가방 칸 하나를 통째로 상자에 넣기 (상자가 모자라면 아무것도 안 바뀜) */
export function putInChest(inv: Inventory, chest: Inventory, slot: number): ChestMoveResult {
  const s = inv[slot];
  if (!s) return { ok: false, reason: '빈 칸이에요.' };
  const r = addItem(chest, s.itemId, s.quantity);
  if (!r.ok) return { ok: false, reason: '상자에 자리가 없어요.' };
  const inventory = [...inv];
  inventory[slot] = null;
  return { ok: true, inventory, chest: r.inventory, bagSlots: [slot], chestSlots: r.changed };
}

/** 상자 칸 하나를 통째로 가방에 (가방이 모자라면 아무것도 안 바뀜) */
export function takeFromChest(inv: Inventory, chest: Inventory, slot: number): ChestMoveResult {
  const s = chest[slot];
  if (!s) return { ok: false, reason: '빈 칸이에요.' };
  const r = addItem(inv, s.itemId, s.quantity);
  if (!r.ok) return { ok: false, reason: '가방에 자리가 없어요.' };
  const next = [...chest];
  next[slot] = null;
  return { ok: true, inventory: r.inventory, chest: next, bagSlots: r.changed, chestSlots: [slot] };
}

/** DB에서 읽은 상자 내용 정리 (모르는 아이템·잘못된 개수는 버림, 길이 CHEST_SIZE) */
export function cleanChest(raw: unknown): Inventory {
  const out = emptyChest();
  if (!Array.isArray(raw)) return out;
  raw.slice(0, CHEST_SIZE).forEach((s: unknown, i) => {
    const slot = s as { itemId?: unknown; quantity?: unknown } | null;
    // 옛 아이템 id는 새 id로 (saveData.ts, 상자 안 물건이 사라지지 않게)
    const def = itemById(typeof slot?.itemId === 'string' ? renameItemId(slot.itemId) : null);
    const q = slot?.quantity;
    if (def && Number.isInteger(q) && (q as number) >= 1 && (q as number) <= def.stack)
      out[i] = { itemId: def.id, quantity: q as number };
  });
  return out;
}

export const chestEmpty = (chest: Inventory | undefined) => !chest || chest.every((s) => !s);
