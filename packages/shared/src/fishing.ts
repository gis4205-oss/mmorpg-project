// 낚시 (docs/GAME_DATA.md 5장). 미니게임은 시드로 정해지는 결정적 시뮬레이션:
// 서버가 물고기·시드를 정하고, 클라이언트는 같은 함수로 화면을 그리며 "누르고 뗀 틱"만 기록해 보냄.
// 서버는 그 기록으로 똑같이 다시 돌려서 성공을 판정 → 지연(150ms 등)이 결과를 바꾸지 않음.
import data from '../data/fish.json' with { type: 'json' };
import type { Season } from './gameClock.ts';
import type { FishGrade } from './items.ts';
import { levelOf } from './skills.ts';
import type { Weather } from './weather.ts';

/** pond 연못, sea 바다, dock 선착장 끝, marsh 물안개 습지, cave 바람골 동굴 호수 */
export type FishSpot = 'pond' | 'sea' | 'dock' | 'marsh' | 'cave';

export interface FishDef {
  id: string;
  name: string;
  grade: FishGrade;
  spots: FishSpot[];
  sellPrice: number;
  /** 비 오는 날만 */
  rain?: boolean;
  /** 이 계절만 */
  seasons?: Season[];
  /** 밤(20:00~05:59)만 */
  night?: boolean;
  /** 이 해금 뒤에만 (lighthouse) */
  unlock?: string;
  /** 잡을 때 크기 [최소, 최대] cm */
  size: [number, number];
}

export const FISH: readonly FishDef[] = data.fish as FishDef[];
export const fishById = (id: string) => FISH.find((f) => f.id === id);

/**
 * 잡은 물고기 크기 (cm, 소수 첫째 자리). r = 0~1 난수: 큰 것일수록 드묾 (r^1.8).
 * 크기는 기록만 (판매가·요리는 그대로)
 */
export function fishSize(fishId: string, r: number): number {
  const f = fishById(fishId);
  if (!f) return 0;
  const [lo, hi] = f.size;
  const k = Math.min(1, Math.max(0, r)) ** 1.8;
  return Math.round((lo + (hi - lo) * k) * 10) / 10;
}

/** "23.4cm" */
export const sizeLabel = (cm: number) => `${cm.toFixed(1)}cm`;

/** 낚싯대 던지기 기력 */
export const CAST_ENERGY = 3;
/** 낚시 XP: 일반 10, 고급 20, 희귀 40 */
export const FISH_XP: Record<FishGrade, number> = { common: 10, fine: 20, rare: 40 };

export interface FishConditions {
  weather: Weather;
  season: Season;
  hour: number;
  unlocks: readonly string[];
}

const isNight = (hour: number) => hour >= 20 || hour < 6;

/** 지금 이 자리에서 낚일 수 있는 물고기 */
export function fishAvailable(spot: FishSpot, c: FishConditions): FishDef[] {
  return FISH.filter(
    (f) =>
      f.spots.includes(spot) &&
      (!f.rain || c.weather === 'rain') &&
      (!f.seasons || f.seasons.includes(c.season)) &&
      (!f.night || isNight(c.hour)) &&
      (!f.unlock || c.unlocks.includes(f.unlock)),
  );
}

/** 희귀 확률: 기본 5% + 레벨마다 0.5%p (Lv1은 0), Lv7부터 +1%p, Lv9부터 +1%p 더 */
export function rareChance(fishingXp: number): number {
  const level = levelOf(fishingXp);
  return 0.05 + 0.005 * (level - 1) + (level >= 7 ? 0.01 : 0) + (level >= 9 ? 0.01 : 0);
}

/** 어떤 물고기가 무는지. 그 등급이 없으면 한 단계 낮은 등급 */
export function rollFish(
  spot: FishSpot,
  c: FishConditions,
  fishingXp: number,
  rand: () => number = Math.random,
): FishDef | null {
  const pool = fishAvailable(spot, c);
  if (pool.length === 0) return null;
  const r = rand();
  const rare = rareChance(fishingXp);
  const order: FishGrade[] =
    r < rare ? ['rare', 'fine', 'common'] : r < rare + 0.25 ? ['fine', 'common'] : ['common'];
  for (const grade of order) {
    const g = pool.filter((f) => f.grade === grade);
    if (g.length > 0) return g[Math.floor(rand() * g.length)]!;
  }
  return pool[0]!;
}

// ── 미니게임 ────────────────────────────────────────────

/** 게이지 높이 (단위) */
export const GAUGE = 100;
/** 한 틱 = 50ms (서버 틱과 같음) */
export const CATCH_TICK_MS = 50;
/** 최대 20초 */
export const CATCH_MAX_TICKS = 400;
/** 3초(60틱) 동안 안에 붙잡으면 성공 */
const FILL_PER_TICK = 1 / 60;
const DRAIN_PER_TICK = 1 / 90;
const START_PROGRESS = 0.3;
/** 기본 잡기 칸 크기 */
export const BASE_BAR = 30;
/** 잡기 칸 움직임: 가속, 감쇠, 최고 속도 (단위/틱) */
const BAR_ACCEL = 0.35;
const BAR_DAMPING = 0.92;
const BAR_MAX_SPEED = 3;
/** 물고기는 20틱(1초)마다 새 목표로, 틱당 최대 속도 × 0.8 */
const FISH_RETARGET_TICKS = 20;
const FISH_MOVE = 0.8;
/** 등급별 물고기 움직임 속도 */
export const FISH_SPEED: Record<FishGrade, number> = { common: 1, fine: 1.6, rare: 2.4 };

/** 낚시 숙련도 게이지 보너스: Lv2 +5%, Lv4 +7%, Lv5 +10%, Lv6 +12%, Lv8 +15% */
export function skillGauge(fishingXp: number): number {
  const level = levelOf(fishingXp);
  if (level >= 8) return 0.15;
  if (level >= 6) return 0.12;
  if (level >= 5) return 0.1;
  if (level >= 4) return 0.07;
  if (level >= 2) return 0.05;
  return 0;
}

/** 잡기 칸 크기 = 기본 × (1 + 숙련도 + 낚싯대 + 미끼) */
export const barSize = (bonus: number) => Math.round(BASE_BAR * (1 + bonus) * 100) / 100;

export interface CatchParams {
  seed: number;
  speed: number;
  bar: number;
}

export interface CatchState {
  tick: number;
  /** 잡기 칸 아래쪽 위치 (0 ~ GAUGE - bar) */
  barPos: number;
  barVel: number;
  fish: number;
  target: number;
  /** 0~1, 1이면 성공 */
  progress: number;
  done: 'caught' | 'escaped' | null;
}

/** 시드로 정해지는 난수 (mulberry32) */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 한 틱씩 진행하는 미니게임. 클라이언트는 화면용으로, 서버는 판정용으로 같은 코드를 씀 */
export function createCatch(p: CatchParams) {
  const rand = rng(p.seed);
  const state: CatchState = {
    tick: 0,
    barPos: 0,
    barVel: 0,
    fish: GAUGE / 2,
    target: GAUGE / 2,
    progress: START_PROGRESS,
    done: null,
  };
  const top = GAUGE - p.bar;
  return {
    state,
    step(holding: boolean): CatchState {
      if (state.done) return state;
      // 천천히 가속·감속 (사람 반응 200ms 정도로도 따라갈 수 있게. 조정 기록: docs/GAME_DATA.md 5장)
      state.barVel = Math.max(
        -BAR_MAX_SPEED,
        Math.min(BAR_MAX_SPEED, state.barVel * BAR_DAMPING + (holding ? BAR_ACCEL : -BAR_ACCEL)),
      );
      state.barPos += state.barVel;
      if (state.barPos < 0) {
        state.barPos = 0;
        state.barVel = 0;
      } else if (state.barPos > top) {
        state.barPos = top;
        state.barVel = 0;
      }
      if (state.tick % FISH_RETARGET_TICKS === 0 || Math.abs(state.target - state.fish) < 1) {
        state.target = rand() * GAUGE;
      }
      const maxMove = p.speed * FISH_MOVE;
      state.fish += Math.max(-maxMove, Math.min(maxMove, state.target - state.fish));
      const inside = state.fish >= state.barPos && state.fish <= state.barPos + p.bar;
      state.progress += inside ? FILL_PER_TICK : -DRAIN_PER_TICK;
      state.tick++;
      if (state.progress >= 1) state.done = 'caught';
      else if (state.progress <= 0 || state.tick >= CATCH_MAX_TICKS) state.done = 'escaped';
      return state;
    },
  };
}

/**
 * 서버 판정: "누르기 시작·떼기"가 일어난 틱 번호들(toggles, 오름차순)로 처음부터 다시 돌림.
 * 결과와 끝난 틱을 돌려줌 (끝난 틱으로 실제 걸린 시간이 말이 되는지도 확인)
 */
export function simulateCatch(p: CatchParams, toggles: readonly number[]) {
  const game = createCatch(p);
  let holding = false;
  let i = 0;
  while (!game.state.done) {
    while (i < toggles.length && toggles[i]! <= game.state.tick) {
      holding = !holding;
      i++;
    }
    game.step(holding);
  }
  return { caught: game.state.done === 'caught', ticks: game.state.tick };
}

export const validToggles = (v: unknown): v is number[] =>
  Array.isArray(v) &&
  v.length <= CATCH_MAX_TICKS &&
  v.every(
    (t, i) =>
      Number.isInteger(t) &&
      t >= 0 &&
      t <= CATCH_MAX_TICKS &&
      (i === 0 || t >= (v[i - 1] as number)),
  );
