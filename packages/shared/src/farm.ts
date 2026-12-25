// 농사 규칙 (docs/SPEC.md 3.4, docs/GAME_DATA.md 2~3장). 서버가 판정하고 클라이언트는 표시에 같은 함수를 씀
import { cropById, type Crop } from './data/crops.ts';
import { josa } from './josa.ts';
import { WALK_SPEED } from './constants.ts';
import type { Season } from './gameClock.ts';
import { seasonOfDay, watersCrops, type Weather } from './weather.ts';
import { CROP_ID_RENAMES, renameItemId } from './saveData.ts';

export const ENERGY_MAX = 150;
export const WATER_CAN_CAPACITY = 40;
/** 도구는 내가 선 칸에서 가로·세로·대각선 2칸 이내만 */
export const TOOL_RANGE = 2;
/** 도구 연속 사용 간격 (ms) */
export const TOOL_COOLDOWN_MS = 200;
/** 기력 0이면 걷는 속도 70% */
export const TIRED_SPEED_FACTOR = 0.7;

export const TOOLS = ['hoe', 'water', 'seed', 'sickle'] as const;
export type Tool = (typeof TOOLS)[number];
export const ENERGY_COST: Record<Tool, number> = { hoe: 2, water: 1, seed: 0, sickle: 0 };

/** 비료 갈래 (FarmTileRecord.fert): 한 칸에 하나 */
export const FERT = { none: 0, rich: 1, fine: 2, quick: 3 } as const;
const FERT_OF: Readonly<Record<string, number>> = {
  fertilizer: FERT.rich,
  fertilizer_fine: FERT.fine,
  fertilizer_quick: FERT.quick,
};
/** 비료 물건 → 갈래 (비료가 아니면 0) */
export const fertOf = (itemId: string | undefined): number =>
  itemId !== undefined && Object.hasOwn(FERT_OF, itemId) ? FERT_OF[itemId]! : FERT.none;

/** 비료 뿌린 칸: 수확 때 2개 나올 확률에 더함 (숙련도 확률과 합) */
export const FERTILIZER_BONUS = 0.2;
/** 고운 비료 뿌린 칸: 반짝 작물이 나올 확률에 더함 */
export const FINE_STAR_BONUS = 0.3;
/** 다시 열리는 작물은 비료가 시들 때까지 가는 대신 효과가 이만큼 */
export const REGROW_FERT = 0.5;
const fertPower = (crop: Pick<Crop, 'regrowDays'> | undefined) =>
  crop && crop.regrowDays > 0 ? REGROW_FERT : 1;

/** 빠른 비료가 줄여 주는 날: 성장일 5일마다 하루 (1~2일) */
export const quickDays = (growDays: number) => Math.min(2, Math.max(1, Math.floor(growDays / 5)));

/** 이 칸 수확에서 2개 나올 확률 (숙련도 + 비료) */
export const harvestDoubleFor = (
  skillChance: number,
  fert: number | undefined,
  crop?: Pick<Crop, 'regrowDays'>,
) => Math.min(1, skillChance + (fert === FERT.rich ? FERTILIZER_BONUS * fertPower(crop) : 0));

/** 자라는 동안 물을 하루도 거르지 않은 칸: 반짝 확률 덤 */
export const CARE_STAR_BONUS = 0.05;

/** 반짝 작물이 나올 확률: 농사 Lv1 3% ~ Lv10 12% + 정성 5% + 고운 비료 */
export const starChanceFor = (
  farmingLevel: number,
  tile: Pick<FarmTileRecord, 'fert' | 'missed'>,
  crop: Pick<Crop, 'regrowDays'>,
) =>
  (2 + farmingLevel) / 100 +
  (tile.missed ? 0 : CARE_STAR_BONUS) +
  (tile.fert === FERT.fine ? FINE_STAR_BONUS * fertPower(crop) : 0);

export type FertilizeResult = { ok: true; tile: FarmTileRecord } | { ok: false; reason: string };

/**
 * 비료 뿌리기: 갈아 둔 칸(작물이 있어도 됨)에, 시든 덩굴·스프링클러·이미 뿌린 칸은 안 됨.
 * 빠른 비료는 심은 씨앗이 싹트기 전에만 — 그 자리에서 하루이틀 자람
 */
export function fertilize(
  tile: FarmTileRecord | undefined,
  fert: number = FERT.rich,
): FertilizeResult {
  if (!tile) return { ok: false, reason: '괭이로 갈아 둔 땅에 뿌릴 수 있어요.' };
  if (tile.sprinkler || tile.withered)
    return { ok: false, reason: '여기엔 비료를 뿌릴 수 없어요.' };
  if (tile.fert) return { ok: false, reason: '이미 비료를 뿌린 칸이에요.' };
  if (fert === FERT.quick) {
    const crop = cropById(tile.crop);
    if (!crop) return { ok: false, reason: '빠른 비료는 씨앗을 심은 다음에 뿌려 주세요.' };
    if (tile.growth > 0)
      return { ok: false, reason: '벌써 싹이 텄어요. 빠른 비료는 싹이 트기 전에 뿌려야 해요.' };
    return { ok: true, tile: { ...tile, fert, growth: quickDays(crop.growDays) } };
  }
  return { ok: true, tile: { ...tile, fert } };
}

/** 경작한 칸 하나. DB에 이 모양 그대로 저장 */
export interface FarmTileRecord {
  x: number;
  y: number;
  /** 심은 작물 id (없으면 빈 경작지) */
  crop: string | null;
  /** 지금까지 자란 날 수. 스프링클러 칸은 작물이 없으니 스프링클러 종류를 적음 (SPRINKLERS) */
  growth: number;
  /** 마지막으로 물 준 게임 날짜 (absoluteDay), 안 줬으면 -1 */
  wateredDay: number;
  /** 계절이 지나 시든 덩굴 */
  withered: boolean;
  /** 이 칸을 마지막으로 계산한 게임 날짜 */
  day: number;
  /** 스프링클러가 놓인 칸 (작물 대신, 옆 칸에 매일 물). 종류는 growth */
  sprinkler?: boolean;
  /** 뿌린 비료 (FERT). 한 번 거두는 작물은 수확하면, 다시 열리는 작물은 시들면 다 씀 */
  fert?: number;
  /** 자라는 동안 물을 거른 날 수 (심을 때·거둘 때 0부터) — 0이면 반짝 확률 덤 */
  missed?: number;
}

type Around = readonly (readonly [number, number])[];
const CROSS: Around = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];
const RING: Around = [...CROSS, [-1, -1], [1, -1], [-1, 1], [1, 1]];

/**
 * 스프링클러 종류. 순서가 곧 칸의 growth에 적는 번호라 바꾸지 말 것 (DB 칸을 늘리지 않으려고 —
 * 작물이 없는 칸이라 자란 날 수를 쓰지 않음). 모르는 번호는 보통 스프링클러
 */
export const SPRINKLERS: readonly { itemId: string; name: string; around: Around }[] = [
  { itemId: 'sprinkler', name: '스프링클러', around: CROSS },
  { itemId: 'sprinkler_wide', name: '넓은 스프링클러', around: RING },
];
/** 이 아이템을 놓으면 칸의 growth에 적을 번호 (스프링클러가 아니면 -1) */
export const sprinklerKind = (itemId: string | undefined): number =>
  SPRINKLERS.findIndex((s) => s.itemId === itemId);
/** 이 칸에 놓인 스프링클러 (없으면 undefined) */
export const sprinklerOf = (t: Pick<FarmTileRecord, 'sprinkler' | 'growth'> | undefined) =>
  t?.sprinkler ? (SPRINKLERS[t.growth] ?? SPRINKLERS[0]!) : undefined;

/**
 * 한 섬의 스프링클러가 적실 수 있는 칸 (넓은 것 15개 몫). 게임 하루가 실제 2시간이라, 한도가 없으면
 * 비운 사이 밭 전체가 저절로 자라 벌이가 너무 커짐 (docs/GAME_DATA.md 9장). 놓을 때만 봄
 */
export const SPRINKLER_WET_MAX = 120;

/**
 * 이웃의 물주기: 농사 Lv7(스프링클러를 만들 수 있는 때) 전까지, 섬이 비어 있던 날마다 이웃이 이만큼의 칸에 물을 줌.
 * 게임 하루가 실제 2시간이라, 하루 한 번 들르는 새 사람은 물 준 날이 모자라 거의 못 거두던 것 (docs/GAME_DATA.md 45장)
 */
export const NEIGHBOR_TEND_TILES = 12;
export const NEIGHBOR_TEND_LEVEL = 7;

/** 그날 이웃이 물을 줄 칸 (자라는 중인 작물, 스프링클러가 적시는 칸은 빼고, 저장 차례와 상관없이 위·왼쪽부터) */
export function tendedKeys(
  tiles: Iterable<FarmTileRecord>,
  farmingLevel: number,
  sprinkled?: ReadonlySet<string>,
): Set<string> {
  if (farmingLevel >= NEIGHBOR_TEND_LEVEL) return new Set();
  const all = [...tiles];
  const wet = sprinkled ?? sprinkledKeys(all);
  return new Set(
    all
      .filter((t) => cropById(t.crop) && !t.withered && !isRipe(t) && !wet.has(tileKey(t.x, t.y)))
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .slice(0, NEIGHBOR_TEND_TILES)
      .map((t) => tileKey(t.x, t.y)),
  );
}

/** 짚을 덮고 기다리는 칸: 다 자랐는데 계절이 지난 작물 */
export const strawed = (t: FarmTileRecord, today: number) =>
  isRipe(t) && cropById(t.crop)!.season !== seasonOfDay(today);

export const strawNotice = (n: number) =>
  `계절이 바뀌었지만 다 자란 작물 ${n}칸은 솔잎이 짚을 덮어 뒀어요. 시들지 않으니 천천히 거두세요.`;

export const tendedNotice = (n: number) =>
  `비운 사이 약초꾼 솔잎이 들러 밭 ${n}칸에 물을 주고 갔어요. 🌿`;

/** 스프링클러가 물을 주는 칸 (보통은 옆 4칸, 넓은 것은 둘레 8칸)의 키 */
export function sprinkledKeys(tiles: Iterable<FarmTileRecord>): Set<string> {
  const keys = new Set<string>();
  for (const t of tiles)
    for (const [dx, dy] of sprinklerOf(t)?.around ?? []) keys.add(tileKey(t.x + dx, t.y + dy));
  return keys;
}

export const tileKey = (x: number, y: number) => `${x},${y}`;

export type WeatherFn = (absoluteDay: number) => Weather;

/**
 * 저장된 밭 칸 정리 (불러올 때): 옛 작물 id는 새 id로, 목록에 없는 작물은 시든 덩굴로
 * (saveData.ts CROP_ID_RENAMES). 바뀐 것이 없으면 같은 객체
 */
export function cleanFarmTile<T extends Pick<FarmTileRecord, 'crop' | 'withered'>>(
  t: T,
  renames: Readonly<Record<string, string>> = CROP_ID_RENAMES,
): T {
  if (!t.crop) return t;
  const crop = renameItemId(t.crop, renames);
  if (cropById(crop)) return crop === t.crop ? t : { ...t, crop };
  return t.withered ? t : { ...t, withered: true };
}

export function isRipe(t: Pick<FarmTileRecord, 'crop' | 'growth' | 'withered'>): boolean {
  const crop = cropById(t.crop);
  return !!crop && !t.withered && t.growth >= crop.growDays;
}

/** 오늘 물을 먹었는지 (직접 줬거나 비·눈) */
export const isWatered = (
  t: FarmTileRecord,
  today: number,
  weather: WeatherFn,
  sprinkled = false,
) => sprinkled || t.wateredDay === today || watersCrops(weather(today));

/**
 * 06:00에 날이 바뀔 때마다 한 번씩 적용 (접속하지 않은 동안 지난 날도 한꺼번에 계산).
 * - 전날 물을 먹었으면(직접 또는 비·눈) 1일 성장. 안 먹었으면 그대로 (죽지 않음)
 * - 새 계절에 맞지 않는 작물은 시든 덩굴이 됨 (straw면 다 자란 것은 그대로)
 */
export function advanceTile(
  t: FarmTileRecord,
  today: number,
  weather: WeatherFn,
  /** 스프링클러 옆이면 매일 물을 먹음 */
  sprinkled = false,
  /** 다 자란 작물은 계절이 바뀌어도 짚을 덮고 기다림 (주인이 농사 Lv7 전 — strawed) */
  straw = false,
): FarmTileRecord {
  if (today <= t.day) return t;
  const next = { ...t };
  for (let d = t.day; d < today; d++) {
    const crop = cropById(next.crop);
    if (!crop || next.withered) continue;
    const watered = sprinkled || next.wateredDay === d || watersCrops(weather(d));
    if (next.growth < crop.growDays) {
      if (watered) next.growth++;
      else next.missed = Math.min(99, (next.missed ?? 0) + 1);
    }
    // 이미 짚을 덮은 칸은 그사이 농사 Lv7이 되어도 거둘 때까지 그대로
    const keep = next.growth >= crop.growDays && (straw || seasonOfDay(d) !== crop.season);
    if (seasonOfDay(d + 1) !== crop.season && !keep) next.withered = true;
  }
  next.day = today;
  return next;
}

/** 그림 단계: 0 씨앗, 1 새싹, 2 자라는 중, 3 다 자람 */
export function cropStage(t: Pick<FarmTileRecord, 'crop' | 'growth'>): 0 | 1 | 2 | 3 {
  const crop = cropById(t.crop);
  if (!crop) return 0;
  if (t.growth >= crop.growDays) return 3;
  if (t.growth === 0) return 0;
  return t.growth * 2 < crop.growDays ? 1 : 2;
}

export interface ToolContext {
  tool: Tool;
  /** 대상 칸 좌표 */
  x: number;
  y: number;
  /** 씨앗을 심을 때 고른 작물 */
  cropId?: string;
  /** 대상 칸의 현재 기록 (경작 안 했으면 undefined) */
  tile: FarmTileRecord | undefined;
  /** 경작할 수 있는 흙인지 (맵의 SOIL) */
  tillable: boolean;
  /** 물을 뜰 수 있는 칸인지 (연못·우물) */
  waterSource: boolean;
  /** 물이 얼었음 (눈 오는 날 연못·습지): 얼음을 깨서 채움 */
  frozen?: boolean;
  today: number;
  season: Season;
  energy: number;
  water: number;
  /** 물뿌리개 용량 (구리 물뿌리개 80) */
  capacity?: number;
}

export type ToolResult =
  | {
      ok: true;
      /** 바뀐 칸 (null이면 칸 기록을 지움) */
      tile: FarmTileRecord | null | undefined;
      energyCost: number;
      waterAfter: number;
      harvested?: Crop;
      message?: string;
    }
  | { ok: false; reason: string };

const fail = (reason: string): ToolResult => ({ ok: false, reason });

/** 도구 한 번 사용의 결과 (서버 판정용, 순수 함수) */
export function useToolOn(ctx: ToolContext): ToolResult {
  const { tool, tile, today } = ctx;
  const cost = ENERGY_COST[tool];
  const base = { energyCost: cost, waterAfter: ctx.water };

  // 다 자란 작물은 어떤 도구로든 수확 (기력 소모 없음)
  if (tile && isRipe(tile)) {
    const crop = cropById(tile.crop)!;
    // 비료는 수확하면 다 씀. 다시 자라는 작물은 시들 때까지 감 (빠른 비료는 첫 수확까지)
    const after: FarmTileRecord =
      crop.regrowDays > 0
        ? {
            ...tile,
            growth: crop.growDays - crop.regrowDays,
            missed: 0,
            fert: tile.fert === FERT.quick ? FERT.none : (tile.fert ?? FERT.none),
          }
        : { ...tile, crop: null, growth: 0, missed: 0, fert: FERT.none };
    return { ok: true, tile: after, energyCost: 0, waterAfter: ctx.water, harvested: crop };
  }

  if (tile?.sprinkler) {
    if (tool === 'sickle')
      return {
        ok: true,
        ...base,
        tile: null,
        message: `${sprinklerOf(tile)!.name}를 거뒀어요.`,
      };
    return fail('스프링클러가 있어요. 낫으로 거둘 수 있어요.');
  }
  // 물뿌리개 채우기는 기력이 들지 않음 → 기력이 0이어도 됨
  const refill = tool === 'water' && ctx.waterSource;
  if (cost > 0 && ctx.energy < cost && !refill)
    return fail('기력이 없어요. 내일 아침이면 회복돼요.');

  switch (tool) {
    case 'hoe':
      if (tile) return fail('이미 갈아 둔 땅이에요.');
      if (!ctx.tillable) return fail('여기는 갈 수 없어요.');
      return {
        ok: true,
        ...base,
        tile: {
          x: ctx.x,
          y: ctx.y,
          crop: null,
          growth: 0,
          wateredDay: -1,
          withered: false,
          day: today,
        },
      };
    case 'water':
      if (ctx.waterSource) {
        return {
          ok: true,
          tile: undefined,
          energyCost: 0,
          waterAfter: ctx.capacity ?? WATER_CAN_CAPACITY,
          message: ctx.frozen ? '얼음을 깨서 물을 가득 채웠어요.' : '물을 가득 채웠어요.',
        };
      }
      if (!tile) return fail('갈아 둔 땅에 물을 주세요.');
      if (ctx.water <= 0) return fail('물뿌리개가 비었어요. 연못에서 채우세요.');
      if (tile.wateredDay === today) return fail('오늘은 이미 물을 줬어요.');
      return { ok: true, ...base, waterAfter: ctx.water - 1, tile: { ...tile, wateredDay: today } };
    case 'seed': {
      const crop = cropById(ctx.cropId);
      if (!crop) return fail('심을 씨앗을 골라 주세요.');
      if (crop.season !== ctx.season)
        return fail(`${crop.name}${josa(crop.name, '은')} 지금 계절에 심을 수 없어요.`);
      if (!tile) return fail('먼저 괭이로 땅을 갈아 주세요.');
      if (tile.crop || tile.withered) return fail('이미 무언가 있어요.');
      return {
        ok: true,
        ...base,
        tile: { ...tile, crop: crop.id, growth: 0, missed: 0, withered: false },
      };
    }
    case 'sickle':
      if (tile?.withered) {
        // 다시 열리는 작물에 준 비료와 빠른 비료는 이미 쓴 것
        const used = tile.fert === FERT.quick || !!cropById(tile.crop)?.regrowDays;
        return {
          ok: true,
          ...base,
          tile: {
            ...tile,
            crop: null,
            growth: 0,
            missed: 0,
            withered: false,
            fert: used ? FERT.none : (tile.fert ?? FERT.none),
          },
        };
      }
      if (tile && !tile.crop)
        return { ok: true, ...base, tile: null, message: '땅을 평평하게 골랐어요.' };
      return fail(tile ? '아직 덜 자랐어요.' : '낫으로 벨 것이 없어요.');
  }
}

/** 내가 선 칸에서 대상 칸까지 도구가 닿는지 */
export const inToolRange = (px: number, py: number, tx: number, ty: number) =>
  Math.max(Math.abs(px - tx), Math.abs(py - ty)) <= TOOL_RANGE;

/** 걷는 속도 (기력 0이면 느려짐, pace = 걸음 덤 %). 서버 판정과 클라이언트 예측이 같은 값을 써야 함 */
export const walkSpeedFor = (energy: number, pace = 0) =>
  ((energy > 0 ? WALK_SPEED : WALK_SPEED * TIRED_SPEED_FACTOR) * (100 + pace)) / 100;
