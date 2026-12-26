// 플레이어 도감 (docs/GAME_DATA.md 15장): 물고기·채집물·작물·요리를 처음 얻으면 기록.
// 모은 수가 정해진 수에 닿으면 골드 보상 (서버가 한 번씩만 줌)
import { cleanTitlePick } from './playerTitle.ts';
import { cleanTownStory, type TownStoryProgress } from './townStory.ts';
import { TOWN2_CHAPTERS } from './townStory2.ts';
import { TOWN3_CHAPTERS } from './townStory3.ts';
import { TOWN4_CHAPTERS } from './townStory4.ts';
import { TOWN5_CHAPTERS } from './townStory5.ts';
import {
  cleanLetterNotes,
  cleanStickers,
  cleanCover,
  type LetterCoverChoice,
  type LetterNote,
} from './residentLetters.ts';
import { FURNITURE_PAINTS } from './furniturePaint.ts';
import { BASE_FLOWERS, cleanFlower } from './flowerBreed.ts';
import { ITEMS, baseItemId, starItemId, type ItemDef, type ItemKind } from './items.ts';
import { fishById } from './fishing.ts';
import { CONSTELLATIONS, constellationById } from './stars.ts';
import { isResidentStar } from './residentStars.ts';
import { isCatalogFurniture } from './furnitureSets.ts';
import { cleanFestProgress, type FestProgress } from './festStories.ts';
import { cleanLeafProgress, type LeafProgress } from './leafLantern.ts';
import { cleanPicnicProgress, type PicnicProgress } from './picnic.ts';
import { cleanDerbyRecord, type DerbyRecord } from './derby.ts';
import { BIRD_GIFTS, cleanBirds, type BirdRecord } from './birds.ts';
import { cleanCookoff, type CookoffRecord } from './cookoff.ts';
import { cleanHide, type HideRecord } from './hideSeek.ts';
import { cleanKite, type KiteRecord } from './kite.ts';
import { cleanMuseum, type MuseumRecord } from './museum.ts';
import { cleanSecrets, type SecretRecord } from './secrets.ts';
import { SECRET_TALE_CHAPTERS } from './secretTale.ts';
import { cleanFestLantern, type FestLanternRecord } from './festLantern.ts';
import { cleanMarketFav, type MarketFav } from './market.ts';
import { cleanTraps, type TrapRecord } from './traps.ts';
import { cleanKings, type KingRecord } from './kingCrop.ts';
import { cleanCaveDepth } from './caveFloors.ts';
import { cleanDayLog, type DayLog } from './dayLog.ts';
import { SEASONS, type Season } from './gameClock.ts';

export type CollectionTab = 'fish' | 'bug' | 'forage' | 'crop' | 'food';

export const COLLECTION_TABS: readonly { id: CollectionTab; label: string }[] = [
  { id: 'fish', label: '물고기' },
  { id: 'bug', label: '곤충' },
  { id: 'forage', label: '채집물' },
  { id: 'crop', label: '작물' },
  { id: 'food', label: '요리·제작' },
];

const KIND_TAB: Partial<Record<ItemKind, CollectionTab>> = {
  fish: 'fish',
  bug: 'bug',
  forage: 'forage',
  crop: 'crop',
  food: 'food',
  craft: 'food',
};

/** 이 아이템이 도감의 어느 쪽에 들어가는지 (도구·씨앗·꾸미기, 귀속 물건(새해 떡국 등 한 해 한 번 받는 것)은 없음) */
export const collectionTab = (item: ItemDef | undefined): CollectionTab | null =>
  item && !item.bound && !item.star && !UNLISTED.has(item.id)
    ? (KIND_TAB[item.kind] ?? null)
    : null;

/**
 * 갖고 있으면 쓰고 팔 수 있지만 도감에는 없는 것: 더 구할 수 없는 예전 꽃다발(이제 색 꽃다발이 나옴),
 * 나중에 생긴 비료 갈래 (도감 수와 마지막 보상 조건이 바뀌지 않게), 옷장에 넣는 뜨개 (knit.ts)
 */
const UNLISTED: ReadonlySet<string> = new Set([
  'bouquet',
  'fertilizer_fine',
  'fertilizer_quick',
  'hen_feed',
  'fodder',
  'wool_earmuffs',
  'pet_beanie',
]);

/** 도감에 실리는 아이템 (아이템 목록 순서) */
export const COLLECTIBLES: readonly ItemDef[] = ITEMS.filter((i) => collectionTab(i) !== null);
const COLLECTIBLE_IDS = new Set(COLLECTIBLES.map((i) => i.id));
export const isCollectible = (itemId: string) => COLLECTIBLE_IDS.has(itemId);

export interface Milestone {
  count: number;
  gold: number;
}

/** 모은 수 → 보상. 마지막은 전부 (전설 무지개 깃털 포함이라 아주 오래 걸림) */
export const COLLECTION_MILESTONES: readonly Milestone[] = [
  { count: 10, gold: 200 },
  { count: 25, gold: 500 },
  { count: 40, gold: 1000 },
  { count: 55, gold: 2000 },
  { count: COLLECTIBLES.length, gold: 5000 },
];

export interface Collection {
  /** 아이템 id → 처음 얻은 시각 (ms) */
  found: Record<string, number>;
  /** 받은 보상 수 (COLLECTION_MILESTONES 앞에서부터) */
  rewarded: number;
  /** 도감이 생기기 전에 가진 것(가방·상자)을 한 번 채웠는지 */
  filled: boolean;
  /** 물고기 id → 가장 큰 기록 (cm, fishing.ts fishSize) */
  sizes?: Record<string, number>;
  /** 별자리 id → 처음 본 시각 (ms, stars.ts) */
  stars?: Record<string, number>;
  /** 별자리를 다 보고 망원경을 받았는지 */
  starsRewarded?: boolean;
  /** 주민 별자리 다섯을 다 보고 이웃별 병을 받았는지 (residentStars.ts) */
  residentStarsRewarded?: boolean;
  /** 가구 도감: 가구 id → 처음 가진 시각 (ms, furnitureSets.ts — 골드 보상 없음) */
  furniture?: Record<string, number>;
  /** 찻집 단골 수첩: 계절 차를 마신 계절 (teaStall.ts recordTeaStamp, 계절 차례) */
  teas?: Season[];
  /** 네 계절 도장을 다 모아 작은 찻상을 받았는지 */
  teaRewarded?: boolean;
  /** 꽃 교배로 처음 피운 색: 색 번호(flowerBreed.ts FLOWER_COLORS) → 처음 피운 시각 (ms) */
  blooms?: Record<string, number>;
  /** 처음 칠해 본 가구 색: 칠 번호(furniturePaint.ts FURNITURE_PAINTS) → 시각 (ms) */
  paints?: Record<string, number>;
  /** 편지 모음첩: 받은 주민 편지의 재료 (residentLetters.ts LetterNote, 날짜 차례 최근 60통) */
  letters?: LetterNote[];
  /** 모음첩 스티커: 편지에 ★를 처음 달아 얻은 주민 id (residentLetters.ts LETTER_STICKERS) */
  stickers?: string[];
  /** 모음첩 표지·붙인 스티커 (residentLetters.ts LetterCoverChoice) */
  cover?: LetterCoverChoice;
  /** 마을 이야기 진행 (townStory.ts) */
  town?: TownStoryProgress;
  /** 마을 이야기 2부 진행 (townStory2.ts) */
  town2?: TownStoryProgress;
  /** 마을 이야기 3부 진행 (townStory3.ts) */
  town3?: TownStoryProgress;
  /** 마을 이야기 4부 진행 (townStory4.ts) */
  town4?: TownStoryProgress;
  /** 마을 이야기 5부 진행 (townStory5.ts) */
  town5?: TownStoryProgress;
  /** 축제 부탁 진행 (festStories.ts) */
  fest?: FestProgress;
  /** 잎등 띄운 기록 (leafLantern.ts) */
  leaf?: LeafProgress;
  /** 계절 소풍 도시락 나눈 기록 (picnic.ts) */
  picnic?: PicnicProgress;
  /** 마을 낚시 대회: 가장 최근 대회 날의 가장 좋은 한 마리 (derby.ts — 물고기와 같은 저장) */
  derby?: DerbyRecord;
  /** 마을 전시실에 맡긴 것: 아이템 id → 맡긴 시각 (ms, museum.ts — 마을 전시도 모두의 이 기록에서) */
  museum?: MuseumRecord;
  /** 물가에 놓아 둔 통발: 자리 → 수·건질 날·걸린 것 (traps.ts — 걸린 것은 건질 때까지 화면에 안 알림) */
  traps?: TrapRecord;
  /** 거둔 왕 작물: 작물 id → 거둔 수 (kingCrop.ts — 밭과 같은 저장) */
  kings?: KingRecord;
  /** 처음 거둔 반짝 작물: 원래 작물 id → 시각 (ms). 내가 거둔 것만 — 보상 없음, 도감 수에도 안 들어감 */
  shiny?: Record<string, number>;
  /** 밧줄을 걸어 갈 수 있는 가장 깊은 동굴 층 (caveFloors.ts — 없으면 1층) */
  caveDepth?: number;
  /** 찾은 숨은 길: id → 처음 찾은 시각 (ms, secrets.ts) */
  secrets?: SecretRecord;
  /** 숨은 길 뒷이야기 진행 (secretTale.ts) */
  secretTale?: TownStoryProgress;
  /** 축제 등불을 단 해 (festLantern.ts) */
  festLantern?: FestLanternRecord;
  /** 오늘의 귀한 것 가운데 찜한 것 (market.ts — 시세 메시지로만 알림) */
  marketFav?: MarketFav;
  /** 새 도감: 새 id → 처음 본 시각 (ms, birds.ts) */
  birds?: BirdRecord;
  /** 새 도감 선물을 받은 수 (birds.ts BIRD_GIFTS 앞에서부터) */
  birdGifts?: number;
  /** 연날리기: 가장 높은 기록·기력 받은 날·별연 (kite.ts) */
  kite?: KiteRecord;
  /** 요리 대회: 그날 가장 좋은 한 접시 (cookoff.ts) */
  cookoff?: CookoffRecord;
  /** 숨바꼭질: 판·찾은 수·끝까지 숨은 판 (hideSeek.ts) */
  hide?: HideRecord;
  /** 이름 아래에 보이기로 고른 칭호 (playerTitle.ts — 없으면 맨 앞 칭호, TITLE_NONE이면 안 보임) */
  title?: string;
  /** 「오늘 하루」 카드: 오늘 한 일 (dayLog.ts — 하루치만, 잘 때 sleep 메시지로만 알림) */
  day?: DayLog;
}

export const emptyCollection = (): Collection => ({ found: {}, rewarded: 0, filled: false });

/** DB 값 → 도감 (모르는 아이템·이상한 값은 버림) */
export function cleanCollection(raw: unknown): Collection {
  const out = emptyCollection();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as { found?: unknown; rewarded?: unknown; filled?: unknown };
  out.filled = r.filled === true;
  if (r.found && typeof r.found === 'object')
    for (const [id, at] of Object.entries(r.found as Record<string, unknown>))
      if (isCollectible(id) && typeof at === 'number' && Number.isFinite(at)) out.found[id] = at;
  if (typeof r.rewarded === 'number' && Number.isInteger(r.rewarded))
    out.rewarded = Math.max(0, Math.min(COLLECTION_MILESTONES.length, r.rewarded));
  const sizes = (raw as { sizes?: unknown }).sizes;
  if (sizes && typeof sizes === 'object')
    for (const [id, cm] of Object.entries(sizes as Record<string, unknown>))
      if (fishById(id) && typeof cm === 'number' && cm > 0 && cm < 1000)
        (out.sizes ??= {})[id] = cm;
  const stars = (raw as { stars?: unknown }).stars;
  if (stars && typeof stars === 'object')
    for (const [id, at] of Object.entries(stars as Record<string, unknown>))
      if (
        (constellationById(id) || isResidentStar(id)) &&
        typeof at === 'number' &&
        Number.isFinite(at)
      )
        (out.stars ??= {})[id] = at;
  if ((raw as { starsRewarded?: unknown }).starsRewarded === true) out.starsRewarded = true;
  if ((raw as { residentStarsRewarded?: unknown }).residentStarsRewarded === true)
    out.residentStarsRewarded = true;
  const furniture = (raw as { furniture?: unknown }).furniture;
  if (furniture && typeof furniture === 'object')
    for (const [id, at] of Object.entries(furniture as Record<string, unknown>))
      if (isCatalogFurniture(id) && typeof at === 'number' && Number.isFinite(at))
        (out.furniture ??= {})[id] = at;
  const teas = (raw as { teas?: unknown }).teas;
  if (Array.isArray(teas)) {
    const had = SEASONS.filter((s) => teas.includes(s));
    if (had.length) out.teas = had;
  }
  if ((raw as { teaRewarded?: unknown }).teaRewarded === true) out.teaRewarded = true;
  const blooms = (raw as { blooms?: unknown }).blooms;
  if (blooms && typeof blooms === 'object')
    for (const [id, at] of Object.entries(blooms as Record<string, unknown>))
      if (
        Number(id) > BASE_FLOWERS.length &&
        cleanFlower(Number(id)) === Number(id) &&
        typeof at === 'number' &&
        Number.isFinite(at)
      )
        (out.blooms ??= {})[id] = at;
  const paints = (raw as { paints?: unknown }).paints;
  if (paints && typeof paints === 'object')
    for (const [id, at] of Object.entries(paints as Record<string, unknown>))
      if (
        Number.isInteger(Number(id)) &&
        Number(id) > 0 &&
        Number(id) < FURNITURE_PAINTS.length &&
        typeof at === 'number' &&
        Number.isFinite(at)
      )
        (out.paints ??= {})[id] = at;
  const letters = cleanLetterNotes((raw as { letters?: unknown }).letters);
  if (letters) out.letters = letters;
  // 스티커가 생기기 전에 ★를 단 편지의 주민 것도 채움
  const stickers = cleanStickers([
    ...(Array.isArray((raw as { stickers?: unknown }).stickers)
      ? (raw as { stickers: unknown[] }).stickers
      : []),
    ...(letters ?? []).filter((n) => n.k).map((n) => n.r),
  ]);
  if (stickers) out.stickers = stickers;
  const cover = cleanCover((raw as { cover?: unknown }).cover, stickers);
  if (cover) out.cover = cover;
  const town = cleanTownStory((raw as { town?: unknown }).town);
  if (town) out.town = town;
  const town2 = cleanTownStory((raw as { town2?: unknown }).town2, TOWN2_CHAPTERS);
  if (town2) out.town2 = town2;
  const town3 = cleanTownStory((raw as { town3?: unknown }).town3, TOWN3_CHAPTERS);
  if (town3) out.town3 = town3;
  const town4 = cleanTownStory((raw as { town4?: unknown }).town4, TOWN4_CHAPTERS);
  if (town4) out.town4 = town4;
  const town5 = cleanTownStory((raw as { town5?: unknown }).town5, TOWN5_CHAPTERS);
  if (town5) out.town5 = town5;
  const fest = cleanFestProgress((raw as { fest?: unknown }).fest);
  if (fest) out.fest = fest;
  const leaf = cleanLeafProgress((raw as { leaf?: unknown }).leaf);
  if (leaf) out.leaf = leaf;
  const picnic = cleanPicnicProgress((raw as { picnic?: unknown }).picnic);
  if (picnic) out.picnic = picnic;
  const derby = cleanDerbyRecord((raw as { derby?: unknown }).derby);
  if (derby) out.derby = derby;
  const museum = cleanMuseum((raw as { museum?: unknown }).museum);
  if (museum) out.museum = museum;
  const traps = cleanTraps((raw as { traps?: unknown }).traps);
  if (traps) out.traps = traps;
  const kings = cleanKings((raw as { kings?: unknown }).kings);
  if (kings) out.kings = kings;
  const shiny = (raw as { shiny?: unknown }).shiny;
  if (shiny && typeof shiny === 'object')
    for (const [id, at] of Object.entries(shiny as Record<string, unknown>))
      if (starItemId(id) && typeof at === 'number' && Number.isFinite(at))
        (out.shiny ??= {})[id] = at;
  const caveDepth = cleanCaveDepth((raw as { caveDepth?: unknown }).caveDepth);
  if (caveDepth) out.caveDepth = caveDepth;
  const secrets = cleanSecrets((raw as { secrets?: unknown }).secrets);
  if (secrets) out.secrets = secrets;
  const secretTale = cleanTownStory(
    (raw as { secretTale?: unknown }).secretTale,
    SECRET_TALE_CHAPTERS,
  );
  if (secretTale) out.secretTale = secretTale;
  const festLantern = cleanFestLantern((raw as { festLantern?: unknown }).festLantern);
  if (festLantern) out.festLantern = festLantern;
  const marketFav = cleanMarketFav((raw as { marketFav?: unknown }).marketFav);
  if (marketFav) out.marketFav = marketFav;
  const birds = cleanBirds((raw as { birds?: unknown }).birds);
  if (birds) out.birds = birds;
  const birdGifts = (raw as { birdGifts?: unknown }).birdGifts;
  if (typeof birdGifts === 'number' && Number.isInteger(birdGifts) && birdGifts > 0)
    out.birdGifts = Math.min(BIRD_GIFTS.length, birdGifts);
  const kite = cleanKite((raw as { kite?: unknown }).kite);
  if (kite) out.kite = kite;
  const cookoff = cleanCookoff((raw as { cookoff?: unknown }).cookoff);
  if (cookoff) out.cookoff = cookoff;
  const hide = cleanHide((raw as { hide?: unknown }).hide);
  if (hide) out.hide = hide;
  const title = cleanTitlePick((raw as { title?: unknown }).title);
  if (title) out.title = title;
  const day = cleanDayLog((raw as { day?: unknown }).day);
  if (day) out.day = day;
  return out;
}

/** 가구 칠 색을 처음이면 기록하고 true (c를 바꿈, 본래 색은 기록하지 않음) */
export function recordPaint(c: Collection, paint: number, now: number): boolean {
  if (!Number.isInteger(paint) || paint <= 0 || paint >= FURNITURE_PAINTS.length) return false;
  if (c.paints?.[String(paint)] !== undefined) return false;
  (c.paints ??= {})[String(paint)] = now;
  return true;
}

/** 꽃 교배로 피운 색을 처음이면 기록하고 true (c를 바꿈, 기본 색·섞어 심기는 기록하지 않음) */
export function recordBloom(c: Collection, color: number, now: number): boolean {
  if (color <= BASE_FLOWERS.length || cleanFlower(color) !== color) return false;
  if (c.blooms?.[String(color)] !== undefined) return false;
  (c.blooms ??= {})[String(color)] = now;
  return true;
}

/** 반짝 작물을 처음 거두면 기록하고 true (c를 바꿈, cropId = 원래 작물) */
export function recordShiny(c: Collection, cropId: string, now: number): boolean {
  if (!starItemId(cropId) || c.shiny?.[cropId] !== undefined) return false;
  (c.shiny ??= {})[cropId] = now;
  return true;
}

/** 별자리를 처음 보면 기록하고 true (c를 바꿈) */
export function recordStar(c: Collection, id: string, now: number): boolean {
  if (!(constellationById(id) || isResidentStar(id)) || c.stars?.[id] !== undefined) return false;
  (c.stars ??= {})[id] = now;
  return true;
}

/** 본 별자리 수 */
/** 본 겨울 별자리 수 (주민 별자리는 residentStarCount — 망원경은 겨울 별자리 여섯으로만) */
export const starCount = (c: Pick<Collection, 'stars'>) =>
  Object.keys(c.stars ?? {}).filter((id) => constellationById(id)).length;

/** 별자리를 다 봤고 아직 망원경을 안 받았는지 */
export const starRewardDue = (c: Collection) =>
  !c.starsRewarded && starCount(c) >= CONSTELLATIONS.length;

/** 물고기 크기 기록: 가장 큰 것보다 크면 바꾸고 true (처음 잡은 것도 true, c를 바꿈) */
export function recordSize(c: Collection, fishId: string, cm: number): boolean {
  if (!fishById(fishId) || !(cm > 0)) return false;
  const best = c.sizes?.[fishId] ?? 0;
  if (cm <= best) return false;
  (c.sizes ??= {})[fishId] = cm;
  return true;
}

export const foundCount = (c: Collection) => Object.keys(c.found).filter(isCollectible).length;

/** 새로 얻은 아이템을 기록. 처음 보는 도감 아이템 id만 돌려줌 (c를 바꿈) */
export function discover(c: Collection, itemIds: Iterable<string>, now: number): string[] {
  const added: string[] = [];
  for (const raw of itemIds) {
    // 반짝 작물은 원래 작물로
    const id = baseItemId(raw);
    if (!isCollectible(id) || id in c.found) continue;
    c.found[id] = now;
    added.push(id);
  }
  return added;
}

/** 이제 받을 수 있는 보상들. 받으면 rewarded를 올림 (c를 바꿈) */
export function claimMilestones(c: Collection): Milestone[] {
  const n = foundCount(c);
  const due: Milestone[] = [];
  while (c.rewarded < COLLECTION_MILESTONES.length) {
    const m = COLLECTION_MILESTONES[c.rewarded]!;
    if (n < m.count) break;
    due.push(m);
    c.rewarded++;
  }
  return due;
}

/** 다음 보상 (다 받았으면 null) */
export const nextMilestone = (c: Collection): Milestone | null =>
  COLLECTION_MILESTONES[c.rewarded] ?? null;
