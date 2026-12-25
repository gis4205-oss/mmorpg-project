// 오늘의 작은 운과 음식 덤 (docs/GAME_DATA.md 33장)
// - 작은 운: 게임 하루마다 하나, 모두에게 같음 (날씨처럼 날짜만으로 정해짐). 나쁜 운은 없음
// - 음식 덤: 요리를 먹으면 MEAL_BOOST_MS 동안 낚시·농사·채집·걸음 가운데 하나가 조금 잘 됨. 한 번에 하나, 새로 먹으면 바뀜
// 서버가 판정하고(낚시 잡기 칸·2개 나올 확률) 화면은 boosts 메시지로 보여 주기만 함
import { josa } from './josa.ts';
import { dayRandom } from './weather.ts';

export type BoostKind = 'fishing' | 'farming' | 'foraging' | 'walking';
export const BOOST_KINDS: readonly BoostKind[] = ['fishing', 'farming', 'foraging', 'walking'];

/** 덤 크기 (운·음식 하나마다) */
export const BOOST_BONUS = 0.05;

/** 걸음 덤: 이만큼(%) 빨리 걸음 — 음식으로만 (서버 상태 Player.pace, farm.ts walkSpeedFor) */
export const WALK_BOOST_PCT = 15;

/** 무엇이 얼마나 좋아지는지 (알림·설명 카드) */
export const BOOST_EFFECT: Readonly<Record<BoostKind, string>> = {
  fishing: '낚시 잡기 칸 +5%',
  farming: '수확 2배 확률 +5%',
  foraging: '채집 2배 확률 +5%',
  walking: `걸음 +${WALK_BOOST_PCT}%`,
};

// ── 오늘의 작은 운 ───────────────────────────────────────

export type LuckId = Exclude<BoostKind, 'walking'> | 'calm';

export interface DayLuck {
  id: LuckId;
  name: string;
}

const LUCKS: readonly DayLuck[] = [
  { id: 'fishing', name: '물결이 좋은 날' },
  { id: 'farming', name: '흙이 포근한 날' },
  { id: 'foraging', name: '숲이 너그러운 날' },
  // 덤이 없는 보통 날 (알리지 않음)
  { id: 'calm', name: '느긋한 날' },
];

const LUCK_SEED = 0x10cc;

/** 그날의 작은 운: 나흘마다 네 가지가 한 번씩, 차례는 나흘마다 섞임 → 한 가지만 오래 이어지지 않음 */
export function dayLuck(absoluteDay: number): DayLuck {
  const day = Math.max(0, Math.floor(absoluteDay));
  const n = LUCKS.length;
  const first = day - (day % n);
  const order = [...LUCKS];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(dayRandom(first + i, LUCK_SEED) * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order[day - first]!;
}

/** 아침 알림 (느긋한 날은 null) */
export function luckNotice(absoluteDay: number): string | null {
  const luck = dayLuck(absoluteDay);
  if (luck.id === 'calm') return null;
  return `오늘은 ${luck.name}! ${BOOST_EFFECT[luck.id]}`;
}

// ── 음식 덤 ──────────────────────────────────────────────

/** 음식 덤이 이어지는 시간: 실제 20분 (게임 4시간) */
export const MEAL_BOOST_MS = 20 * 60_000;

/** 요리마다 어디에 힘이 되는지: 바다 것은 낚시, 밭 것은 수확, 숲·나무 열매는 채집, 마실 것(주스·화채·차)은 걸음 */
export const MEAL_BOOSTS: Readonly<Record<string, BoostKind>> = {
  // 물고기·조개·해초
  grilled_fish: 'fishing',
  braised_fish: 'fishing',
  catfish_stew: 'fishing',
  seaweed_soup: 'fishing',
  clam_soup: 'fishing',
  grilled_conch: 'fishing',
  grilled_shrimp: 'fishing',
  crab_stew: 'fishing',
  snail_soup: 'fishing',
  dried_laver: 'fishing',
  dried_octopus: 'fishing',
  // 밭 작물
  baked_potato: 'farming',
  pumpkin_soup: 'farming',
  spinach_namul: 'farming',
  grilled_corn: 'farming',
  tomato_salad: 'farming',
  roasted_sweet_potato: 'farming',
  radish_soup: 'farming',
  cabbage_soup: 'farming',
  veggie_pancake: 'farming',
  winter_hotpot: 'farming',
  tteokguk: 'farming',
  kimchi: 'farming',
  kkakdugi: 'farming',
  tomato_pickle: 'farming',
  berry_jam: 'farming',
  egg_roll: 'farming',
  strawberry_cake: 'farming',
  cheese: 'farming',
  potato_gratin: 'farming',
  spinach_quiche: 'farming',
  strawberry_syrup: 'farming',
  dried_namul: 'farming',
  dried_sweet_potato: 'farming',
  dried_radish: 'farming',
  // 숲에서 얻은 것·나무 열매
  mushroom_saute: 'foraging',
  mushroom_skewer: 'foraging',
  mushroom_omelet: 'foraging',
  steamed_egg: 'foraging',
  mushroom_cream_soup: 'foraging',
  lotus_braise: 'foraging',
  pine_nut_porridge: 'foraging',
  roasted_chestnut: 'foraging',
  chestnut_potato: 'foraging',
  apple_pie: 'foraging',
  apple_jam: 'foraging',
  peach_syrup: 'foraging',
  apple_syrup: 'foraging',
  tangerine_syrup: 'foraging',
  lemon_syrup: 'foraging',
  dried_mushroom: 'foraging',
  // 마실 것
  berry_juice: 'walking',
  carrot_juice: 'walking',
  peach_juice: 'walking',
  fruit_punch: 'walking',
  watermelon_punch: 'walking',
  camellia_tea: 'walking',
  wildflower_tea: 'walking',
  strawberry_milk: 'walking',
};

/** 이 음식의 덤 (날로 먹는 것은 없음) */
export const mealBoostOf = (itemId: string | undefined): BoostKind | null =>
  itemId !== undefined && Object.hasOwn(MEAL_BOOSTS, itemId) ? MEAL_BOOSTS[itemId]! : null;

/** 남은 시간 "20분" (올림, 적어도 1분) */
export const mealMinutes = (leftMs: number) => `${Math.max(1, Math.ceil(leftMs / 60_000))}분`;

/** 먹었을 때 알림 뒤에 붙는 글 */
export const mealBoostText = (kind: BoostKind, ms = MEAL_BOOST_MS) =>
  `${BOOST_EFFECT[kind]} (${mealMinutes(ms)})`;

/** 기력이 가득할 때 덤만 받으러 먹은 알림 */
export const mealOnlyText = (name: string, kind: BoostKind, ms = MEAL_BOOST_MS) =>
  `${name}${josa(name, '을')} 먹었어요. ${mealBoostText(kind, ms)}`;

/** 운과 음식 덤을 더한 값 (낚시 잡기 칸·2개 나올 확률에 더함) */
export function boostBonus(
  kind: BoostKind,
  absoluteDay: number,
  meal: BoostKind | null | undefined,
): number {
  const n = (dayLuck(absoluteDay).id === kind ? 1 : 0) + (meal === kind ? 1 : 0);
  return n * BOOST_BONUS;
}
