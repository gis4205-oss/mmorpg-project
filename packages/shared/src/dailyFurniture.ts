// 오늘의 가구 (docs/GAME_DATA.md 21장, 기획 docs/HOUSE_ECONOMY.md 5장): 잡화점이 시세판과 같은 때(한국 시간 06시)
// 평소 못 사는 가구 셋을 팖 — 다른 계절 가구, 작업대 가구. 가구 도감에 있는 것은 언제든 +20%로 다시 삼 (놓쳐도 괜찮게).
// 되팔면 평소 판매가(반값 이하) 그대로 — 사서 팔아 골드를 벌 수 없음.
// 세트 맞추기 도움: 모으기 시작한 세트에 빠진 가구 하나를 그 사람에게만 한 칸 더 (setHelper — 매일 바뀜)
import { FURNITURE_SETS, setProgress } from './furnitureSets.ts';
import { toGameTime, type Season } from './gameClock.ts';
import { furnitureSeason, itemById, type ItemDef } from './items.ts';
import { marketDay, marketDayStart } from './market.ts';

/** 오늘의 가구로 나오는 것과 그 값 (잡화점 계절 가구는 원래 값, 작업대 가구는 판매가의 2.5배 이상) */
export const DAILY_FURNITURE_PRICE: Readonly<Record<string, number>> = {
  // 계절 가구 (그 계절이 아닐 때)
  cherry_vase: 300,
  pastel_rug: 450,
  shell_lamp: 350,
  hammock: 600,
  pumpkin_lamp: 300,
  maple_rug: 450,
  fireplace: 900,
  snowman_doll: 350,
  knit_armchair: 550,
  // 작업대 가구
  nightstand: 150,
  plant_shelf: 300,
  wood_stove: 650,
  fish_tank: 1000,
  stump_stool: 120,
  mushroom_lamp: 180,
  bread_oven: 240,
  star_chart: 360,
  flower_stand: 120,
  // 작업대 가구 (2026-12-09 둘째 묶음)
  paper_lantern: 120,
  gramophone: 400,
  rocking_horse: 160,
  star_mobile: 320,
};
export const DAILY_FURNITURE_IDS: readonly string[] = Object.keys(DAILY_FURNITURE_PRICE);

/** 하루에 나오는 수 */
export const DAILY_FURNITURE_COUNT = 3;
/** 도감에서 다시 살 때 더 내는 비율 */
export const DAILY_REBUY_MULT = 1.2;

/** 오늘의 가구 날짜 번호 (시세판과 같음 — 한국 시간 06시마다) */
export const dailyFurnitureDay = (now: number) => marketDay(now);

/**
 * 오늘의 가구를 고를 때 쓰는 계절: 그 시세 날 06시의 게임 계절로 고정
 * (게임 계절은 하루 중 아무 때나 바뀜 — 바뀌어도 06시까지 목록·값이 그대로)
 */
export const dailyFurnitureSeason = (now: number, epochMs: number): Season =>
  toGameTime(marketDayStart(dailyFurnitureDay(now)), epochMs).season;

/** 그 계절에 잡화점이 원래 파는 계절 가구는 오늘의 가구·다시 사기에서 뺌 */
const inSeasonShop = (id: string, season: Season) => furnitureSeason(id) === season;

/** 날짜로 정해지는 섞기 (같은 날이면 서버·화면이 같은 셋) */
function dayHash(day: number, i: number): number {
  let h = (day * 2654435761 + i * 40503) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 3266489917) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** 그날의 가구 셋 (이번 계절 잡화점 가구는 빠짐) */
export function dailyFurnitureIds(day: number, season: Season): string[] {
  const pool = DAILY_FURNITURE_IDS.filter((id) => !inSeasonShop(id, season));
  const out: string[] = [];
  for (let i = 0; out.length < DAILY_FURNITURE_COUNT && out.length < pool.length; i++) {
    const id = pool[dayHash(day, i) % pool.length]!;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

const priced = (id: string, price: number): ItemDef[] => {
  const item = itemById(id);
  return item ? [{ ...item, buyPrice: price }] : [];
};

/** 잡화점: 오늘의 가구 (값을 붙여서, epochMs는 게임 시계 기준 — 그날 06시 계절로 고름) */
export function dailyFurnitureStock(now: number, epochMs: number): ItemDef[] {
  const season = dailyFurnitureSeason(now, epochMs);
  return dailyFurnitureIds(dailyFurnitureDay(now), season).flatMap((id) =>
    priced(id, DAILY_FURNITURE_PRICE[id]!),
  );
}

/**
 * 세트 맞추기 도움 (그 사람에게만 한 칸): 하나라도 모은 세트에 빠진 가구 중 오늘의 가구로 나올 수 있는 것 하나.
 * 가장 많이 모은 세트를 먼저, 같으면 날짜로 섞어 고름. 오늘의 가구 셋·그날 06시 계절 잡화점 가구는 빠짐 (이미 팖).
 * 값은 오늘의 가구와 같음. 고를 것이 없으면 null
 */
export function setHelperPick(
  book: Readonly<Record<string, number>> | undefined,
  day: number,
  season: Season,
): { id: string; setName: string } | null {
  if (!book) return null;
  // 그날 06시의 도감으로 고름 — 도움 가구를 사서 도감에 들어가도 같은 날 다른 가구로 바뀌지 않게 (산 뒤엔 그 칸이 끝남)
  const start = marketDayStart(day);
  const full = book;
  book = Object.fromEntries(Object.entries(full).filter(([, at]) => at < start));
  const today = dailyFurnitureIds(day, season);
  let best = 0;
  let picks: { id: string; setName: string }[] = [];
  for (const set of FURNITURE_SETS) {
    const have = setProgress(set, book);
    if (have === 0 || have < best) continue;
    const missing = set.pieces.filter(
      (id) =>
        id in DAILY_FURNITURE_PRICE &&
        !(id in book) &&
        !(id === 'fish_tank' && 'big_tank' in book) &&
        !today.includes(id) &&
        !inSeasonShop(id, season),
    );
    if (!missing.length) continue;
    if (have > best) {
      best = have;
      picks = [];
    }
    for (const id of missing)
      if (!picks.some((p) => p.id === id)) picks.push({ id, setName: set.name });
  }
  if (!picks.length) return null;
  const pick = picks[dayHash(day, 99) % picks.length]!;
  return pick.id in full ? null : pick;
}

/** 잡화점: 세트 맞추기 도움 한 칸 (값을 붙여서, 없으면 빈 목록) */
export function setHelperStock(
  book: Readonly<Record<string, number>> | undefined,
  now: number,
  epochMs: number,
): ItemDef[] {
  const pick = setHelperPick(book, dailyFurnitureDay(now), dailyFurnitureSeason(now, epochMs));
  return pick ? priced(pick.id, DAILY_FURNITURE_PRICE[pick.id]!) : [];
}

/** 도감에서 다시 사는 값 (10G 단위로 올림) */
export const rebuyPrice = (id: string): number =>
  Math.ceil(((DAILY_FURNITURE_PRICE[id] ?? 0) * DAILY_REBUY_MULT) / 10) * 10;

/**
 * 잡화점: 가구 도감에 있는 것을 +20%로 (오늘의 가구·그날 06시 계절 잡화점 가구는 빠짐 — 더 싼 값으로 이미 팖).
 * 06시 뒤 게임 계절이 바뀌어 지금 계절 잡화점과 겹치면 잡화점 값이 먼저 (서버는 잡화점 목록을 앞에 두고, 화면은 겹치는 줄을 숨김)
 */
export function rebuyStock(
  book: Readonly<Record<string, number>> | undefined,
  now: number,
  epochMs: number,
): ItemDef[] {
  if (!book) return [];
  const season = dailyFurnitureSeason(now, epochMs);
  const today = dailyFurnitureIds(dailyFurnitureDay(now), season);
  return DAILY_FURNITURE_IDS.filter(
    (id) => id in book && !today.includes(id) && !inSeasonShop(id, season),
  ).flatMap((id) => priced(id, rebuyPrice(id)));
}
