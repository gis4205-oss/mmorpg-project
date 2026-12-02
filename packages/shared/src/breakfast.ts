// 든든한 아침 (docs/GAME_DATA.md 24장): 아침(06:00~10:00)에 그날 처음 먹는 요리(화덕·작업대에서 만든 것)는
// 기력이 BREAKFAST_BONUS만큼 더 차고, 기력이 가득해도 먹을 수 있으며 최대치를 넘어 찰 수 있음.
// 침대에서 자고 받은 덤(SLEEP_BONUS)과 합쳐 최대치 위로 OVERFULL_MAX까지. 하루에 한 번
import { RECIPES } from './crafting.ts';
import { DAY_START_HOUR } from './gameClock.ts';
import { SLEEP_BONUS } from './sleep.ts';

/** 아침 식사로 더 차는 기력 */
export const BREAKFAST_BONUS = 20;
/** 아침 식사가 되는 마지막 시각 (이 시각 전까지) */
export const BREAKFAST_END_HOUR = 10;
/** 최대치 위로 찰 수 있는 기력 (잠 덤 + 아침 덤) */
export const OVERFULL_MAX = SLEEP_BONUS + BREAKFAST_BONUS;

/** 아침 식사 시간인지 (게임 시각) */
export const isBreakfastTime = (hour: number) =>
  hour >= DAY_START_HOUR && hour < BREAKFAST_END_HOUR;

/** 아침 알림: 06:00에 날이 바뀔 때, 아침 시간에 접속했을 때 (아직 안 먹었으면) */
export const MORNING_NOTICE = `아침이에요! ${BREAKFAST_END_HOUR}시 전에 요리를 먹으면 든든한 아침: 가득해도 먹을 수 있고 기력 +${BREAKFAST_BONUS} 더`;

/** 아침 알림을 보낼지 */
export const wantsMorningNotice = (hour: number, eaten: boolean) => !eaten && isBreakfastTime(hour);

/** 요리로 만든 음식인지 (날로 먹는 열매·채집물은 아님) */
export const isDish = (itemId: string) =>
  RECIPES.some((r) => r.station === 'cook' && r.output.itemId === itemId);

export interface BreakfastContext {
  hour: number;
  itemId: string;
  /** 오늘 아침을 이미 먹었는지 */
  eaten: boolean;
}

/** 이 음식이 오늘의 든든한 아침이 되는지 */
export const isBreakfast = (c: BreakfastContext) =>
  !c.eaten && isBreakfastTime(c.hour) && isDish(c.itemId);

/** 아침을 먹은 뒤 기력: 음식 + 덤, 최대치 위로 OVERFULL_MAX까지 (이미 그보다 많으면 그대로) */
export function breakfastEnergy(energy: number, energyMax: number, food: number): number {
  const cap = energyMax + OVERFULL_MAX;
  return Math.max(energy, Math.min(cap, energy + food + BREAKFAST_BONUS));
}
