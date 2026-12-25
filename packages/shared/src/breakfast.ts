// 든든한 아침 (docs/GAME_DATA.md 24장): 아침(06:00~10:00)에 그날 처음 먹는 요리(화덕·작업대에서 만든 것)는
// 기력이 BREAKFAST_BONUS만큼 더 차고, 기력이 가득해도 먹을 수 있으며 최대치를 넘어 찰 수 있음.
// 침대에서 자고 받은 덤(SLEEP_BONUS)과 합쳐 최대치 위로 찰 수 있음. 하루에 한 번.
// 날씨에 맞는 요리(비·바람·겨울엔 따뜻한 국물, 여름 맑은 날엔 시원한 주스·샐러드)면 WEATHER_BONUS 더
import { RECIPES } from './crafting.ts';
import { DRY_RECIPES } from './islandWorks.ts';
import { itemById } from './items.ts';
import { smeltRecipesOf } from './smelting.ts';
import { DAY_START_HOUR, type Season } from './gameClock.ts';
import { SLEEP_BONUS } from './sleep.ts';
import { WARMTH_SLEEP_MAX } from './houseWarmth.ts';
import { WEATHER_LABEL, type Weather } from './weather.ts';
import { skyNotice, type SkyEvent } from './sky.ts';

/** 아침 식사로 더 차는 기력 */
export const BREAKFAST_BONUS = 20;
/** 아침 식사가 되는 마지막 시각 (이 시각 전까지) */
export const BREAKFAST_END_HOUR = 10;
/** 날씨에 맞는 아침이면 더 차는 기력 */
export const WEATHER_BONUS = 10;
/** 최대치 위로 찰 수 있는 기력 (잠 덤 + 집 온기 잠 덤 + 아침 덤 + 날씨 덤) */
export const OVERFULL_MAX = SLEEP_BONUS + WARMTH_SLEEP_MAX + BREAKFAST_BONUS + WEATHER_BONUS;

/** 따뜻한 요리 (국물·구이): 비·바람 부는 날, 겨울 */
export const WARM_DISHES: readonly string[] = [
  'seaweed_soup',
  'pumpkin_soup',
  'catfish_stew',
  'radish_soup',
  'clam_soup',
  'crab_stew',
  'snail_soup',
  'roasted_sweet_potato',
  'cabbage_soup',
  'pine_nut_porridge',
  'camellia_tea',
  'braised_fish',
  'winter_hotpot',
  'roasted_chestnut',
  'chestnut_potato',
  'tteokguk',
  'steamed_egg',
  'mushroom_cream_soup',
  'potato_gratin',
];
/** 시원한 요리 (주스·샐러드): 여름 맑은 날 */
export const COOL_DISHES: readonly string[] = [
  'berry_juice',
  'carrot_juice',
  'tomato_salad',
  'watermelon_punch',
  'peach_juice',
  'fruit_punch',
  'strawberry_milk',
];

/** 오늘 어울리는 아침: 따뜻한 것 / 시원한 것 / 아무거나 (null) */
export function breakfastMood(weather: Weather, season: Season): 'warm' | 'cool' | null {
  if (weather === 'rain' || weather === 'wind' || weather === 'snow' || season === 'winter')
    return 'warm';
  if (season === 'summer' && weather === 'sunny') return 'cool';
  return null;
}

/** 이 요리가 오늘 날씨에 맞는지 */
export function suitsWeather(itemId: string, weather: Weather, season: Season): boolean {
  const mood = breakfastMood(weather, season);
  if (mood === 'warm') return WARM_DISHES.includes(itemId);
  if (mood === 'cool') return COOL_DISHES.includes(itemId);
  return false;
}

/** 아침 식사 시간인지 (게임 시각) */
export const isBreakfastTime = (hour: number) =>
  hour >= DAY_START_HOUR && hour < BREAKFAST_END_HOUR;

/** 아침 알림: 06:00에 날이 바뀔 때, 아침 시간에 접속했을 때 (아직 안 먹었으면) */
export const MORNING_NOTICE = `아침이에요! ${BREAKFAST_END_HOUR}시 전에 요리를 먹으면 든든한 아침: 가득해도 먹을 수 있고 기력 +${BREAKFAST_BONUS} 더.`;

/** 오늘 날씨에 맞춘 아침 알림 (어울리는 요리가 있으면 한 줄 더, 내일 날씨를 알면 예보도) */
export function morningNotice(
  weather: Weather,
  season: Season,
  tomorrow?: Weather,
  sky?: SkyEvent | string,
): string {
  const forecast = tomorrow ? ` 내일은 ${WEATHER_LABEL[tomorrow]} 예보예요.` : '';
  return morningBase(weather, season) + skyNotice(sky ?? '') + forecast;
}

function morningBase(weather: Weather, season: Season): string {
  const mood = breakfastMood(weather, season);
  if (!mood) return MORNING_NOTICE;
  const why =
    weather === 'snow'
      ? '눈이 와서'
      : weather === 'rain'
        ? '비가 와서'
        : weather === 'wind'
          ? '바람이 불어서'
          : season === 'winter'
            ? '추운 겨울이라'
            : '더운 여름날이라';
  const what = mood === 'warm' ? '따뜻한 국물 요리' : '시원한 주스·샐러드';
  return `${MORNING_NOTICE} 오늘은 ${why} ${what}면 +${WEATHER_BONUS} 더!`;
}

/** 아침 알림을 보낼지 */
export const wantsMorningNotice = (hour: number, eaten: boolean) => !eaten && isBreakfastTime(hour);

/** 요리로 만든 음식인지 (날로 먹는 열매·채집물, 화덕에서 만들어도 재료일 뿐인 버터는 아님). 새해 떡국(newYear.ts, 모락이 보냄)·절임 항아리·건조대에서 나온 것도 요리 */
export const isDish = (itemId: string) =>
  itemId === 'tteokguk' ||
  (itemById(itemId)?.kind === 'food' &&
    RECIPES.some((r) => r.station === 'cook' && r.output.itemId === itemId)) ||
  smeltRecipesOf('jar').some((r) => r.id === itemId) ||
  DRY_RECIPES.some((r) => r.id === itemId);

export interface BreakfastContext {
  hour: number;
  itemId: string;
  /** 오늘 아침을 이미 먹었는지 */
  eaten: boolean;
}

/** 이 음식이 오늘의 든든한 아침이 되는지 */
export const isBreakfast = (c: BreakfastContext) =>
  !c.eaten && isBreakfastTime(c.hour) && isDish(c.itemId);

/**
 * 아침을 먹은 뒤 기력: 음식 + 아침 덤(+ 날씨 덤). 최대치 위로는 잠 덤 + 이번 덤까지
 * (집 온기 잠 덤은 아침으로 더 쌓이지 않음 — 침대에서 잔 사람만의 덤). 이미 그보다 많으면 그대로
 */
export function breakfastEnergy(
  energy: number,
  energyMax: number,
  food: number,
  weatherMatch = false,
): number {
  const extra = BREAKFAST_BONUS + (weatherMatch ? WEATHER_BONUS : 0);
  const cap = energyMax + SLEEP_BONUS + extra;
  return Math.max(energy, Math.min(cap, energy + food + extra));
}
