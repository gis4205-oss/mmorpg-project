// 왕 작물 (docs/GAME_DATA.md 36장): 다 자란 같은 작물 셋이 가로로 나란하면, 아침(06:00)에 드물게 하나로 합쳐짐.
// - 저장은 밭 칸의 자란 날 수(growth)에 그대로: KING_GROWTH + 자리(0·1·2) → DB 칸을 새로 만들지 않음.
//   세 칸이 다 맞지 않으면(되돌리기 등) 그냥 다 자란 작물로 봄
// - 하루에 한 밭에서 하나까지, 밭에 있는 왕 작물은 셋까지
// - 굴림은 밭 주인·날짜로 정해짐 → 섬을 나갔다 들어와도 다시 뽑히지 않음
import { cropById } from './data/crops.ts';
import {
  FERT,
  NEIGHBOR_TEND_LEVEL,
  advanceTile,
  isRipe,
  sprinkledKeys,
  strawed,
  tendedKeys,
  tileKey,
  type FarmTileRecord,
  type WeatherFn,
} from './farm.ts';
import { watersCrops } from './weather.ts';
import { DAYS_PER_SEASON } from './gameClock.ts';
import { starItemId } from './items.ts';

/** 왕 작물이 되는 것 (한 번 거두는 것 중 계절마다 하나 이상) → 이름 */
export const KING_CROPS: Readonly<Record<string, string>> = {
  potato: '왕감자',
  watermelon: '왕수박',
  pumpkin: '왕호박',
  napa_cabbage: '왕배추',
  winter_radish: '왕겨울무',
};
export const isKingCrop = (id: string | null | undefined): id is string =>
  !!id && Object.hasOwn(KING_CROPS, id);

/** 가로로 이만큼 */
export const KING_WIDTH = 3;
/** 왕 작물 칸의 growth = 이 값 + 왼쪽부터의 자리 (가장 오래 자라는 작물보다 훨씬 큼, uint8 안) */
export const KING_GROWTH = 200;

/** 나란한 세 칸마다 하루 확률, 비료 뿌린 칸마다 더함 */
export const KING_CHANCE = 0.01;
export const KING_FERT_CHANCE = 0.01;
/** 밭 전체의 하루 확률은 여기까지 (넓은 밭도) */
export const KING_DAY_MAX = 0.25;
/** 한 밭에 같이 있을 수 있는 왕 작물 */
export const KING_FARM_MAX = 3;

/** 거두는 수: 8개, 비료 뿌린 칸마다 +1 */
export const KING_YIELD = 8;
/** 농사 XP는 그 작물의 이 배 */
export const KING_XP_TIMES = 4;

/** 다섯 가지를 모두 거두면 */
export const KING_TITLE = '큰손 농부';

type Tiles = ReadonlyMap<string, FarmTileRecord>;

/** (x, y)가 왕 작물의 한 칸이면 세 칸을 왼쪽부터, 아니면 null */
export function kingRow(tiles: Tiles, x: number, y: number): FarmTileRecord[] | null {
  const t = tiles.get(tileKey(x, y));
  if (!t || !isKingCrop(t.crop) || t.withered) return null;
  const at = t.growth - KING_GROWTH;
  if (!Number.isInteger(at) || at < 0 || at >= KING_WIDTH) return null;
  const row: FarmTileRecord[] = [];
  for (let i = 0; i < KING_WIDTH; i++) {
    const s = tiles.get(tileKey(x - at + i, y));
    if (!s || s.crop !== t.crop || s.withered || s.growth !== KING_GROWTH + i) return null;
    row.push(s);
  }
  return row;
}

/** 거두는 수 */
export const kingYield = (row: readonly Pick<FarmTileRecord, 'fert'>[]) =>
  KING_YIELD + row.filter((t) => t.fert).length;

/**
 * 그 가운데 반짝: 고운 비료를 뿌린 칸마다 하나.
 * promised = 합쳐지기 전에 반짝이 나왔는데 가방에 자리가 없어 남겨 둔 칸 (그 칸도 하나)
 */
export const kingStars = <T extends Pick<FarmTileRecord, 'fert'>>(
  row: readonly T[],
  promised: (tile: T) => boolean = () => false,
) => row.filter((t) => t.fert === FERT.fine || promised(t)).length;

/** 거두면 가방에 들어올 것 */
export function kingItems(
  row: readonly FarmTileRecord[],
  promised?: (tile: FarmTileRecord) => boolean,
): { itemId: string; quantity: number }[] {
  const crop = row[0]!.crop!;
  const stars = kingStars(row, promised);
  return [
    { itemId: crop, quantity: kingYield(row) - stars },
    ...(stars ? [{ itemId: starItemId(crop)!, quantity: stars }] : []),
  ];
}

/** 거둔 뒤의 세 칸: 빈 경작지, 비료는 다 씀 */
export const harvestKing = (row: readonly FarmTileRecord[]): FarmTileRecord[] =>
  row.map((t) => ({ ...t, crop: null, growth: 0, missed: 0, fert: FERT.none }));

/** 0 이상 1 미만, 같은 글이면 늘 같은 값 (FNV-1a + 섞기) */
export function hash01(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** 이 날 아침 왕 작물이 되는 세 칸 (없으면 null). skip = 새로 고르지 않는 칸 (이미 있는 왕 작물 수에는 듦) */
export function rollKing(
  tiles: Tiles,
  day: number,
  seed: string,
  skip?: (t: FarmTileRecord) => boolean,
): FarmTileRecord[] | null {
  // 이미 왕 작물인 칸은 빼고 (표시가 일부만 남은 칸은 그냥 다 자란 작물이라 다시 뽑힘)
  const taken = new Set<string>();
  for (const t of tiles.values())
    if (t.growth === KING_GROWTH)
      for (const s of kingRow(tiles, t.x, t.y) ?? []) taken.add(tileKey(s.x, s.y));
  const rows: { row: FarmTileRecord[]; w: number }[] = [];
  for (const t of tiles.values()) {
    if (!isKingCrop(t.crop) || !isRipe(t) || skip?.(t) || taken.has(tileKey(t.x, t.y))) continue;
    const row = [t];
    for (let i = 1; i < KING_WIDTH; i++) {
      const key = tileKey(t.x + i, t.y);
      const s = tiles.get(key);
      if (!s || s.crop !== t.crop || !isRipe(s) || taken.has(key)) break;
      row.push(s);
    }
    if (row.length < KING_WIDTH) continue;
    rows.push({
      row,
      w: KING_CHANCE + KING_FERT_CHANCE * row.filter((s) => s.fert).length,
    });
  }
  if (!rows.length || taken.size >= KING_FARM_MAX * KING_WIDTH) return null;
  // 저장에서 읽은 칸의 차례와 상관없이 같은 결과
  rows.sort((a, b) => a.row[0]!.y - b.row[0]!.y || a.row[0]!.x - b.row[0]!.x);
  const total = rows.reduce((a, r) => a + r.w, 0);
  if (hash01(`king|${seed}|${day}`) >= Math.min(KING_DAY_MAX, total)) return null;
  let r = hash01(`king-at|${seed}|${day}`) * total;
  for (const { row, w } of rows) {
    r -= w;
    if (r < 0) return row;
  }
  return rows.at(-1)!.row;
}

/**
 * 밭 전체를 오늘까지: 칸마다 자라고(advanceTile), 아침마다 왕 작물을 한 번 굴림.
 * 바뀐 칸만 새 객체. seed = 밭 주인.
 * tend = 섬이 비어 있었음: 마지막으로 본 날 다음부터 날마다 이웃이 물을 줌 (farm.ts tendedKeys),
 * tend.keys에 정말 물을 준 칸을 적음 (비 온 날은 빼고). away = 이날부터 주인이 없었음 (손님이 열어 둔 방)
 */
export function advanceFarm(
  tiles: Tiles,
  today: number,
  weather: WeatherFn,
  seed: string,
  tend?: { farmingLevel: number; keys: Set<string>; away?: number },
  /** 주인이 농사 Lv7 전: 다 자란 작물은 계절이 바뀌어도 기다림 */
  straw = false,
): Map<string, FarmTileRecord> {
  const out = new Map(tiles);
  const wet = sprinkledKeys(out.values());
  const to = (day: number) => {
    // 바로 어제 하루: 다 자란 칸은 빠지고 그다음 칸이 물을 받게 날마다 새로 고름
    const y = day - 1;
    const helped =
      tend && !watersCrops(weather(y))
        ? tendedKeys(
            [...out]
              .filter(
                ([key, t]) =>
                  t.day === y && (y > tiles.get(key)!.day || y >= (tend.away ?? Infinity)),
              )
              .map(([, t]) => t),
            tend.farmingLevel,
            wet,
          )
        : undefined;
    for (const [key, t] of out)
      out.set(key, advanceTile(t, day, weather, wet.has(key) || !!helped?.has(key), straw));
    helped?.forEach((key) => tend!.keys.add(key));
  };
  let from = today;
  let any = false;
  for (const t of out.values()) {
    from = Math.min(from, t.day);
    any ||= isKingCrop(t.crop);
  }
  // 오래 비운 밭은 마지막 한 계절만 하루씩 (그 앞의 작물은 계절이 바뀌며 다 시듦).
  // 짚을 덮는 밭은 첫 한 계절도 하루씩 — 그사이 다 자란 것은 그 뒤로도 기다리므로 (한 계절이 지나면 모두 다 자랐거나 시듦)
  if (any || (tend && tend.farmingLevel < NEIGHBOR_TEND_LEVEL))
    for (let d = from + 1; d <= today; d++) {
      if (d < today - DAYS_PER_SEASON && !(straw && d <= from + DAYS_PER_SEASON)) continue;
      to(d);
      if (any)
        // 짚을 덮고 기다리는 지난 계절 작물은 새로 뽑지 않음
        rollKing(out, d, seed, (t) => strawed(t, d))?.forEach((t, i) =>
          out.set(tileKey(t.x, t.y), { ...t, growth: KING_GROWTH + i }),
        );
    }
  else to(today);
  return out;
}

/** 거둔 왕 작물: 작물 id → 거둔 수 (도감 JSON collection.kings) */
export type KingRecord = Record<string, number>;

export function cleanKings(raw: unknown): KingRecord | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: KingRecord = {};
  for (const [id, n] of Object.entries(raw as Record<string, unknown>))
    if (isKingCrop(id) && typeof n === 'number' && Number.isInteger(n) && n > 0) out[id] = n;
  return Object.keys(out).length ? out : undefined;
}

export const kingsDone = (r: KingRecord | undefined) =>
  !!r && Object.keys(KING_CROPS).every((id) => (r[id] ?? 0) > 0);

/** 왕 작물이 될 수 있는지 (씨앗·작물 설명용) */
export const kingName = (cropId: string): string | undefined =>
  isKingCrop(cropId) && cropById(cropId) ? KING_CROPS[cropId] : undefined;
