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
export const isTool = (v: unknown): v is Tool => TOOLS.includes(v as Tool);

export const TOOL_LABEL: Record<Tool, string> = {
  hoe: '괭이',
  water: '물뿌리개',
  seed: '씨앗',
  sickle: '낫',
};
export const ENERGY_COST: Record<Tool, number> = { hoe: 2, water: 1, seed: 0, sickle: 0 };

/** 비료 뿌린 칸: 수확 때 2개 나올 확률에 더함 (숙련도 확률과 합) */
export const FERTILIZER_BONUS = 0.2;

/** 이 칸 수확에서 2개 나올 확률 (숙련도 + 비료) */
export const harvestDoubleFor = (skillChance: number, fertilized: boolean | undefined) =>
  Math.min(1, skillChance + (fertilized ? FERTILIZER_BONUS : 0));

export type FertilizeResult = { ok: true; tile: FarmTileRecord } | { ok: false; reason: string };

/** 비료 뿌리기: 갈아 둔 칸(작물이 있어도 됨)에, 시든 덩굴·스프링클러·이미 뿌린 칸은 안 됨 */
export function fertilize(tile: FarmTileRecord | undefined): FertilizeResult {
  if (!tile) return { ok: false, reason: '괭이로 갈아 둔 땅에 뿌릴 수 있어요.' };
  if (tile.sprinkler || tile.withered)
    return { ok: false, reason: '여기엔 비료를 뿌릴 수 없어요.' };
  if (tile.fertilized) return { ok: false, reason: '이미 비료를 뿌린 칸이에요.' };
  return { ok: true, tile: { ...tile, fertilized: true } };
}

/** 경작한 칸 하나. DB에 이 모양 그대로 저장 */
export interface FarmTileRecord {
  x: number;
  y: number;
  /** 심은 작물 id (없으면 빈 경작지) */
  crop: string | null;
  /** 지금까지 자란 날 수 */
  growth: number;
  /** 마지막으로 물 준 게임 날짜 (absoluteDay), 안 줬으면 -1 */
  wateredDay: number;
  /** 계절이 지나 시든 덩굴 */
  withered: boolean;
  /** 이 칸을 마지막으로 계산한 게임 날짜 */
  day: number;
  /** 스프링클러가 놓인 칸 (작물 대신, 옆 4칸에 매일 물) */
  sprinkler?: boolean;
  /** 비료를 뿌린 칸: 수확 때 2개 나올 확률 +FERTILIZER_BONUS, 수확하면 다 씀 */
  fertilized?: boolean;
}

/** 스프링클러 옆 4칸 (위·아래·왼쪽·오른쪽)의 키 */
export function sprinkledKeys(tiles: Iterable<FarmTileRecord>): Set<string> {
  const keys = new Set<string>();
  for (const t of tiles) {
    if (!t.sprinkler) continue;
    for (const [dx, dy] of [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ])
      keys.add(tileKey(t.x + dx!, t.y + dy!));
  }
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
 * - 새 계절에 맞지 않는 작물은 시든 덩굴이 됨
 */
export function advanceTile(
  t: FarmTileRecord,
  today: number,
  weather: WeatherFn,
  /** 스프링클러 옆이면 매일 물을 먹음 */
  sprinkled = false,
): FarmTileRecord {
  if (today <= t.day) return t;
  const next = { ...t };
  for (let d = t.day; d < today; d++) {
    const crop = cropById(next.crop);
    if (!crop || next.withered) continue;
    const watered = sprinkled || next.wateredDay === d || watersCrops(weather(d));
    if (watered && next.growth < crop.growDays) next.growth++;
    if (seasonOfDay(d + 1) !== crop.season) next.withered = true;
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
    // 비료는 수확하면 다 씀 (다시 자라는 작물도)
    const after: FarmTileRecord =
      crop.regrowDays > 0
        ? { ...tile, growth: crop.growDays - crop.regrowDays, fertilized: false }
        : { ...tile, crop: null, growth: 0, fertilized: false };
    return { ok: true, tile: after, energyCost: 0, waterAfter: ctx.water, harvested: crop };
  }

  if (tile?.sprinkler) {
    if (tool === 'sickle')
      return { ok: true, ...base, tile: null, message: '스프링클러를 거뒀어요.' };
    return fail('스프링클러가 있어요. 낫으로 거둘 수 있어요.');
  }
  if (cost > 0 && ctx.energy < cost) return fail('기력이 없어요. 내일 아침이면 회복돼요.');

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
      return { ok: true, ...base, tile: { ...tile, crop: crop.id, growth: 0, withered: false } };
    }
    case 'sickle':
      if (tile?.withered) {
        return { ok: true, ...base, tile: { ...tile, crop: null, growth: 0, withered: false } };
      }
      if (tile && !tile.crop)
        return { ok: true, ...base, tile: null, message: '땅을 평평하게 골랐어요.' };
      return fail(tile ? '아직 덜 자랐어요.' : '낫으로 벨 것이 없어요.');
  }
}

/** 내가 선 칸에서 대상 칸까지 도구가 닿는지 */
export const inToolRange = (px: number, py: number, tx: number, ty: number) =>
  Math.max(Math.abs(px - tx), Math.abs(py - ty)) <= TOOL_RANGE;

/** 걷는 속도 (기력 0이면 느려짐). 서버 판정과 클라이언트 예측이 같은 값을 써야 함 */
export const walkSpeedFor = (energy: number) =>
  energy > 0 ? WALK_SPEED : WALK_SPEED * TIRED_SPEED_FACTOR;
