// 아이템 목록과 인벤토리 규칙 (docs/SPEC.md 3.6~3.7, docs/GAME_DATA.md 1장)
// 서버가 판정하고 클라이언트는 표시·안내에 같은 함수를 씀
import { CROPS, cropById, type Crop } from './data/crops.ts';
import fishData from '../data/fish.json' with { type: 'json' };
import bugData from '../data/bugs.json' with { type: 'json' };
import recipeData from '../data/recipes.json' with { type: 'json' };
import type { Tool } from './farm.ts';
import type { Season } from './gameClock.ts';
import type { InstrumentId } from './instruments.ts';
import type { KiteId } from './kite.ts';
import type { GatherTool } from './gathering.ts';
import { josa } from './josa.ts';
import { PREMIUM_FARMING_LEVEL, PREMIUM_GROW_DAYS, levelOf } from './skills.ts';

/** 처음 가방 칸 수 (확장하면 늘어남: bag.ts BAG_MAX까지) */
export const INVENTORY_SIZE = 24;
/** 가방이 가장 클 때 (bag.ts BAG_MAX와 같음) */
const INVENTORY_MAX = 36;
/** 숫자키 1~0으로 고르는 앞쪽 칸 수 */
export const TOOLBAR_SIZE = 10;
export const STACK_MAX = 99;
export const START_GOLD = 500;

export type ItemKind =
  'tool' | 'seed' | 'crop' | 'forage' | 'fish' | 'bug' | 'food' | 'craft' | 'decor' | 'ticket';
export type FishGrade = 'common' | 'fine' | 'rare';

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  /** 농사 도구면 어떤 도구인지 */
  tool?: Tool;
  /** 채집 도구면 (도끼·곡괭이) */
  gatherTool?: GatherTool;
  /** 낚싯대 */
  rod?: boolean;
  /** 잠자리채 (bugs.ts) */
  net?: boolean;
  /** 쌍안경 (birds.ts) */
  binoculars?: boolean;
  /** 악기 (instruments.ts) */
  instrument?: InstrumentId;
  /** 연 (kite.ts) */
  kite?: KiteId;
  /** 구리·철 도구: 괭이·물뿌리개가 한 번에 닿는 칸 수 (앞으로) */
  area?: number;
  /** 구리·철 물뿌리개 용량 */
  capacity?: number;
  /** 구리·철 도끼·곡괭이: 덜 쳐도 되는 횟수 (큰 나무·바위는 한 번에 1 + power) */
  power?: number;
  /** 칠 붓: 내 집 가구를 바라보고 Space로 다음 색 (furniturePaint.ts) */
  brush?: boolean;
  /** 낚싯대 게이지 보너스 (0.1 = +10%) */
  gauge?: number;
  /** 물고기·곤충 등급 */
  grade?: FishGrade;
  /** 음식: 먹으면 회복하는 기력 */
  energy?: number;
  /** 귀속: 거래·선물·판매 불가 (가방 확장권) */
  bound?: boolean;
  /** 씨앗·작물이면 어떤 작물인지 */
  crop?: string;
  /** 반짝 작물 (starItemId) — 원래 작물은 crop */
  star?: boolean;
  /** 잡화점 판매가 (없으면 상점에서 안 팜) */
  buyPrice?: number;
  /** 매입가·출하가 (없으면 팔 수 없음) */
  sellPrice?: number;
  stack: number;
  /** 그림: ui.png, crops.png, items.png의 프레임 */
  icon: { sheet: 'ui' | 'crops' | 'items' | 'produce'; frame: number };
}

/** 기본 농기구 값: 처음에 받고, 잃었을 때 잡화점에서 다시 삼 (팔 수는 없음) */
export const BASIC_TOOL_PRICE = 100;

/** 기본 농기구 (처음에 받음, 잡화점에서 다시 살 수 있음) */
const TOOL_ITEMS: ItemDef[] = [
  {
    id: 'hoe',
    name: '괭이',
    kind: 'tool',
    tool: 'hoe',
    buyPrice: BASIC_TOOL_PRICE,
    stack: 1,
    icon: { sheet: 'ui', frame: 0 },
  },
  {
    id: 'watering_can',
    name: '물뿌리개',
    kind: 'tool',
    tool: 'water',
    buyPrice: BASIC_TOOL_PRICE,
    stack: 1,
    icon: { sheet: 'ui', frame: 1 },
  },
  {
    id: 'sickle',
    name: '낫',
    kind: 'tool',
    tool: 'sickle',
    buyPrice: BASIC_TOOL_PRICE,
    stack: 1,
    icon: { sheet: 'ui', frame: 3 },
  },
];

/** 채집 도구 (잡화점 300G, GAME_DATA.md 7장) */
const GATHER_TOOL_ITEMS: ItemDef[] = [
  {
    id: 'axe',
    name: '도끼',
    kind: 'tool',
    gatherTool: 'axe',
    buyPrice: 300,
    stack: 1,
    icon: { sheet: 'items', frame: 13 },
  },
  {
    id: 'pickaxe',
    name: '곡괭이',
    kind: 'tool',
    gatherTool: 'pickaxe',
    buyPrice: 300,
    stack: 1,
    icon: { sheet: 'items', frame: 14 },
  },
  {
    id: 'fishing_rod',
    name: '낚싯대',
    kind: 'tool',
    rod: true,
    buyPrice: 400,
    stack: 1,
    icon: { sheet: 'items', frame: 15 },
  },
  {
    id: 'bug_net',
    name: '잠자리채',
    kind: 'tool',
    net: true,
    buyPrice: 300,
    stack: 1,
    icon: { sheet: 'items', frame: 15 },
  },
  {
    id: 'binoculars',
    name: '쌍안경',
    kind: 'tool',
    binoculars: true,
    buyPrice: 300,
    stack: 1,
    icon: { sheet: 'items', frame: 157 },
  },
];

/** 칠 붓 (목공방, 가구 칠하기 — furniturePaint.ts). items.png 176 */
const PAINT_TOOLS: ItemDef[] = [
  {
    id: 'paint_brush',
    name: '칠 붓',
    kind: 'tool',
    brush: true,
    buyPrice: 300,
    stack: 1,
    icon: { sheet: 'items', frame: 176 },
  },
];

/** 악기 (목공방, GAME_DATA.md 49장). 옛 화면에는 그림이 없어 칠 붓 칸을 같이 씀 */
const INSTRUMENT_ITEMS: ItemDef[] = (
  [
    ['ocarina', '오카리나', 600],
    ['kalimba', '칼림바', 900],
    ['ukulele', '우쿨렐레', 1500],
  ] as const
).map(([id, name, buyPrice]) => ({
  id,
  name,
  kind: 'tool',
  instrument: id,
  buyPrice,
  stack: 1,
  icon: { sheet: 'items', frame: 176 },
}));

/** 연 (목공방, GAME_DATA.md 51장). 별연은 팔지 않음 (100m를 처음 넘으면) */
const KITE_ITEMS: ItemDef[] = (
  [
    ['shield_kite', '방패연', 200],
    ['ray_kite', '가오리연', 200],
    ['butterfly_kite', '나비연', 250],
    ['fish_kite', '물고기연', 250],
    ['moon_kite', '반달연', 300],
    ['star_kite', '별연', 0],
  ] as const
).map(([id, name, buyPrice]) => ({
  id,
  name,
  kind: 'tool',
  kite: id,
  ...(buyPrice ? { buyPrice } : { bound: true }),
  stack: 1,
  icon: { sheet: 'items', frame: 176 },
}));

/** 구리 도구 (잡화점 업그레이드로만, GAME_DATA.md 7장) */
const UPGRADED_TOOLS: ItemDef[] = [
  {
    id: 'copper_watering_can',
    name: '구리 물뿌리개',
    kind: 'tool',
    tool: 'water',
    area: 3,
    capacity: 80,
    stack: 1,
    icon: { sheet: 'items', frame: 32 },
  },
  {
    id: 'copper_hoe',
    name: '구리 괭이',
    kind: 'tool',
    tool: 'hoe',
    area: 3,
    stack: 1,
    icon: { sheet: 'items', frame: 33 },
  },
  {
    id: 'copper_axe',
    name: '구리 도끼',
    kind: 'tool',
    gatherTool: 'axe',
    power: 1,
    stack: 1,
    icon: { sheet: 'items', frame: 34 },
  },
  {
    id: 'copper_pickaxe',
    name: '구리 곡괭이',
    kind: 'tool',
    gatherTool: 'pickaxe',
    power: 1,
    stack: 1,
    icon: { sheet: 'items', frame: 35 },
  },
  {
    id: 'good_rod',
    name: '좋은 낚싯대',
    kind: 'tool',
    rod: true,
    gauge: 0.1,
    stack: 1,
    icon: { sheet: 'items', frame: 36 },
  },
];

/** 철 도구 (구리 도구를 잡화점에서 한 번 더 업그레이드, GAME_DATA.md 7장). items.png 120번부터 */
const IRON_TOOLS: ItemDef[] = [
  {
    id: 'iron_watering_can',
    name: '철 물뿌리개',
    kind: 'tool',
    tool: 'water',
    area: 5,
    capacity: 120,
    stack: 1,
    icon: { sheet: 'items', frame: 120 },
  },
  {
    id: 'iron_hoe',
    name: '철 괭이',
    kind: 'tool',
    tool: 'hoe',
    area: 5,
    stack: 1,
    icon: { sheet: 'items', frame: 121 },
  },
  {
    id: 'iron_axe',
    name: '철 도끼',
    kind: 'tool',
    gatherTool: 'axe',
    power: 2,
    stack: 1,
    icon: { sheet: 'items', frame: 122 },
  },
  {
    id: 'iron_pickaxe',
    name: '철 곡괭이',
    kind: 'tool',
    gatherTool: 'pickaxe',
    power: 2,
    stack: 1,
    icon: { sheet: 'items', frame: 123 },
  },
];

/** 물고기 (GAME_DATA.md 5장). items.png 16번부터 (frame이 있으면 그 칸: 습지·동굴 물고기는 53번부터) */
const FISH_ITEMS: ItemDef[] = fishData.fish.map((f, i) => ({
  id: f.id,
  name: f.name,
  kind: 'fish',
  grade: f.grade as FishGrade,
  sellPrice: f.sellPrice,
  stack: STACK_MAX,
  icon: { sheet: 'items', frame: (f as { frame?: number }).frame ?? 16 + i },
}));

/** 곤충 (GAME_DATA.md 48장). 옛 화면에는 그림이 없어 같은 칸을 같이 씀 */
const BUG_ITEMS: ItemDef[] = bugData.bugs.map((b) => ({
  id: b.id,
  name: b.name,
  kind: 'bug',
  grade: b.grade as FishGrade,
  sellPrice: b.sellPrice,
  stack: STACK_MAX,
  icon: { sheet: 'items', frame: 16 },
}));

/** 음식 (GAME_DATA.md 8장). items.png 24번부터 (frame이 있으면 그 칸: 60번부터) */
const FOOD_ITEMS: ItemDef[] = recipeData.foods.map((f, i) => ({
  id: f.id,
  name: f.name,
  kind: 'food',
  energy: f.energy,
  sellPrice: f.sellPrice,
  stack: STACK_MAX,
  icon: { sheet: 'items', frame: (f as { frame?: number }).frame ?? 24 + i },
  // 새해 떡국(newYear.ts)처럼 편지로만 받는 음식: 거래·선물·판매·버리기 불가, 도감·마을 의뢰에서 빠짐
  ...((f as { bound?: boolean }).bound ? { bound: true } : {}),
}));

/**
 * 절임 항아리에서 나오는 것 (smelting.ts JAR_RECIPES, GAME_DATA.md 9장): 작물·열매 3개 → 다음 날 06:00 하나.
 * 먹을 수도 있음 (음식). 값은 넣은 것의 1.4배쯤. items.png 208번부터
 */
const JAR_ITEMS: ItemDef[] = (
  [
    ['kimchi', '배추김치', 45, 380, 208],
    ['kkakdugi', '깍두기', 35, 275, 209],
    ['strawberry_syrup', '딸기청', 25, 215, 210],
    ['peach_syrup', '복숭아청', 25, 245, 211],
    ['tomato_pickle', '토마토 절임', 25, 150, 212],
    ['apple_syrup', '사과청', 25, 185, 213],
    // 온실 과일 (옛 화면 그림은 비슷한 것으로)
    ['tangerine_syrup', '귤청', 25, 190, 211],
    ['lemon_syrup', '레몬청', 30, 250, 213],
    // 외양간의 우유로 (barn.ts)
    ['cheese', '치즈', 45, 630, 213],
  ] as const
).map(([id, name, energy, sellPrice, frame]) => ({
  id,
  name,
  kind: 'food',
  energy,
  sellPrice,
  stack: STACK_MAX,
  icon: { sheet: 'items', frame },
}));

/** 섬 설비에서 나오는 것 (islandWorks.ts, GAME_DATA.md 38장): 건조대에 말린 것, 벌통의 꿀. items.png 231번부터 */
const WORK_ITEMS: ItemDef[] = (
  [
    ['dried_namul', '말린 나물', 30, 160, 231],
    ['wildflower_tea', '들꽃차', 20, 60, 232],
    ['dried_laver', '김', 15, 80, 233],
    ['dried_mushroom', '말린 버섯', 25, 170, 234],
    ['dried_sweet_potato', '고구마 말랭이', 60, 510, 235],
    ['dried_radish', '무말랭이', 35, 300, 236],
    ['dried_octopus', '말린 문어', 60, 690, 237],
    ['honey', '꿀', 25, 70, 238],
    ['flower_honey', '꽃꿀', 40, 120, 239],
    // 닭장의 알 (coop.ts, GAME_DATA.md 40장). 옛 화면 그림은 비슷한 것으로
    ['egg', '달걀', 15, 60, 238],
    ['big_egg', '큰 달걀', 25, 90, 238],
    // 외양간의 우유 (barn.ts, GAME_DATA.md 47장)
    ['milk', '우유', 25, 150, 238],
  ] as const
).map(([id, name, energy, sellPrice, frame]) => ({
  id,
  name,
  kind: 'food',
  energy,
  sellPrice,
  stack: STACK_MAX,
  icon: { sheet: 'items', frame },
}));

/** 제작품 (GAME_DATA.md 9장): 미끼(낚시 게이지 +5%, 1회용), 스프링클러(옆 4칸 매일 물), 주괴(화로 제련, smelting.ts) */
const CRAFT_ITEMS: ItemDef[] = [
  {
    // 씨앗 가게에서 사는 소모품: 갈아 둔 칸에 뿌리면 그 칸 수확 때 2개 나올 확률 +20% (farm.ts FERT)
    id: 'fertilizer',
    name: '풍성 비료',
    kind: 'craft',
    buyPrice: 20,
    sellPrice: 10,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 126 },
  },
  {
    // 닭장 모이통에 넣는 모이 (coop.ts): 한 봉지로 알 네 개
    id: 'hen_feed',
    name: '닭 모이',
    kind: 'craft',
    buyPrice: 20,
    sellPrice: 5,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 126 },
  },
  {
    // 외양간 여물통에 넣는 여물 (barn.ts): 한 단으로 우유 네 개
    id: 'fodder',
    name: '여물',
    kind: 'craft',
    buyPrice: 30,
    sellPrice: 7,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 126 },
  },
  {
    // 외양간의 양에게서 (barn.ts)
    id: 'wool',
    name: '양털',
    kind: 'craft',
    sellPrice: 190,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 126 },
  },
  {
    // 양털 둘로 (작업대). 팔아도 양털값 그대로 — 꾸미기 재료
    id: 'yarn',
    name: '털실',
    kind: 'craft',
    sellPrice: 380,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 126 },
  },
  {
    // 들고 사용하면 옷장에 (knit.ts)
    id: 'wool_earmuffs',
    name: '털실 귀마개',
    kind: 'craft',
    sellPrice: 400,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 126 },
  },
  {
    // 들고 사용하면 반려동물 옷장에 (knit.ts)
    id: 'pet_beanie',
    name: '반려동물 털모자',
    kind: 'craft',
    sellPrice: 280,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 126 },
  },
  {
    // 화덕에서 우유로 만드는 요리 재료 (그냥 먹지는 않음)
    id: 'butter',
    name: '버터',
    kind: 'craft',
    sellPrice: 150,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 126 },
  },
  {
    // 갈아 둔 칸에 뿌리면 그 칸에서 반짝 작물이 나올 확률이 오름
    id: 'fertilizer_fine',
    name: '고운 비료',
    kind: 'craft',
    buyPrice: 15,
    sellPrice: 5,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 126 },
  },
  {
    // 씨앗을 심고 싹이 트기 전에 뿌리면 하루나 이틀 빨리 자람
    id: 'fertilizer_quick',
    name: '빠른 비료',
    kind: 'craft',
    buyPrice: 20,
    sellPrice: 7,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 126 },
  },
  {
    id: 'copper_bar',
    name: '구리 주괴',
    kind: 'craft',
    sellPrice: 100,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 124 },
  },
  {
    id: 'iron_bar',
    name: '철 주괴',
    kind: 'craft',
    sellPrice: 170,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 125 },
  },
  {
    id: 'silver_bar',
    name: '은 주괴',
    kind: 'craft',
    sellPrice: 265,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 226 },
  },
  {
    id: 'moon_bar',
    name: '달빛 주괴',
    kind: 'craft',
    sellPrice: 425,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 228 },
  },
  {
    // 동굴 구덩이에 걸어 아래층으로 (caveFloors.ts)
    id: 'rope',
    name: '밧줄',
    kind: 'craft',
    sellPrice: 20,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 224 },
  },
  {
    // 눈 오는 날 섬에서 맨손으로 빈 땅에 서서 쓰면 하나 (기력 1). 눈사람 재료.
    // 기력만 있으면 끝없이 나오니 팔 수 없음 (부캐 골드 막기)
    id: 'snowball',
    name: '눈덩이',
    kind: 'craft',
    sellPrice: 0,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 145 },
  },
  {
    id: 'bait',
    name: '미끼',
    kind: 'craft',
    sellPrice: 5,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 30 },
  },
  {
    id: 'sprinkler',
    name: '스프링클러',
    kind: 'craft',
    sellPrice: 100,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 31 },
  },
  {
    // 둘레 8칸에 매일 물 (farm.ts SPRINKLERS)
    id: 'sprinkler_wide',
    name: '넓은 스프링클러',
    kind: 'craft',
    sellPrice: 300,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 31 },
  },
];

/** 꾸미기·보관 상자 (GAME_DATA.md 9장): 작업대에서 만들어 내 농장에 놓음. items.png 37번부터 */
/** 꾸미기: 작업대에서 만드는 4종 + 떠돌이 상인 한정 3종 (merchant.ts). items.png 프레임 */
const DECOR_ITEMS: ItemDef[] = (
  [
    ['fence', '나무 울타리', 3, 37],
    ['stone_path', '돌길', 1, 38],
    ['flower_pot', '화분', 20, 39],
    ['chest', '보관 상자', 120, 40],
    ['lantern', '등불', 150, 42],
    ['bench', '나무 벤치', 100, 43],
    ['scarecrow', '허수아비', 200, 44],
    // 섬 꾸미기 (잡화점, 밖에만, GAME_DATA.md 9장): [.., 파는 값, 프레임, 잡화점 값]
    ['flower_bed', '꽃 화단', 75, 128, 300],
    ['young_tree', '어린 나무', 125, 129, 500],
    ['signpost', '나무 표지판', 100, 130, 400],
    ['bird_bath', '새 물그릇', 225, 131, 900],
    ['well', '작은 우물', 375, 132, 1500],
    // 열매나무 묘목: 7일 뒤 다 자라 제철에 열매 (decor.ts FRUIT_TREES)
    ['apple_tree', '사과나무 묘목', 200, 136, 800],
    ['peach_tree', '복숭아나무 묘목', 225, 137, 900],
    ['chestnut_tree', '밤나무 묘목', 175, 138, 700],
    // 겨울 눈사람 (작업대: 눈덩이 3 + 나뭇가지 2, 겨울에만 세움). 팔 수 없음
    ['snowman', '눈사람', 0, 146],
    // 가을 수확제 기념품 (harvest.ts, 편지로 받음). 팔 수 없음
    ['harvest_scarecrow', '호박 허수아비', 0, 147],
    // 겨울 별빛 축제 기념품 (starlight.ts, 편지로 받음). 팔 수 없음
    ['star_tree', '작은 별빛 트리', 0, 149],
    // 봄 꽃 축제·여름 바닷가 축제 기념품 (springSummerFest.ts, 편지로 받음). 팔 수 없음
    ['flower_arch', '작은 꽃 아치', 0, 151],
    ['shell_chime', '조개 풍경', 0, 152],
    // 이번 주 꾸미기 (weeklyDecor.ts, 잡화점이 주마다 하나를 WEEKLY_DECOR_PRICE에 팖 — 되팔면 1/4)
    ['weathervane', '풍향계', 250, 153],
    ['stone_lantern', '돌 등롱', 250, 154],
    ['sunflower_pot', '해바라기 화분', 250, 155],
    ['birdhouse', '새집', 250, 156],
    // 섬 설비 (islandWorks.ts, 작업대)
    ['drying_rack', '건조대', 40, 240],
    ['beehive', '벌통', 90, 241],
    // 닭장 (coop.ts, 목공방에서 지음). 한 사람에 하나라 귀속
    ['coop', '닭장', 0, 241],
    // 유리 온실 (greenhouse.ts, 목공방에서 지음). 한 사람에 하나라 귀속
    ['greenhouse', '유리 온실', 0, 241],
    // 외양간 (barn.ts, 목공방에서 지음). 한 사람에 하나라 귀속
    ['barn', '외양간', 0, 241],
    // 별자리 여섯 개를 다 보면 (stars.ts STAR_REWARD). 팔 수 없음
    ['telescope', '작은 망원경', 0, 157],
    // 찻집 단골 수첩 네 계절 도장 (teaStall.ts TEA_STAMP_REWARD). 팔 수 없음
    ['tea_table', '작은 찻상', 0, 167],
    // 좋아하는 꽃을 세 번 준 주민의 답례 꽃병 (flowerBreed.ts FAV_VASES, 편지로 받음). 팔 수 없음
    ['fav_vase_white', '하얀 꽃병', 0, 186],
    ['fav_vase_sky', '하늘색 꽃병', 0, 187],
    ['fav_vase_yellow', '노란 꽃병', 0, 188],
    ['fav_vase_orange', '주황 꽃병', 0, 189],
    ['fav_vase_purple', '보라 꽃병', 0, 190],
    // 주민 이야기를 마치면 그 주민이 주는 꾸밈 (residentTales.ts gift). 팔 수 없음
    ['tale_pressed', '언덕등불꽃 압화', 0, 192],
    ['tale_boat', '파도소리호 모형', 0, 193],
    ['tale_bread', '섬 아침빵 바구니', 0, 194],
    ['tale_lamp', '식당 창가 등', 0, 195],
    ['tale_lighthouse', '작은 등대', 0, 196],
    // 주민 별자리 다섯을 다 보면 (residentStars.ts RESIDENT_STAR_REWARD). 팔 수 없음
    ['neighbor_star_jar', '이웃별 병', 0, 197],
    // 마을 이야기 2부를 마치면 (townStory2.ts TOWN2_GIFT). 팔 수 없음
    ['lantern_sapling', '등불나무 묘목', 0, 198],
    // 주민 이야기 둘째 장을 마치면 그 주민이 주는 꾸밈 (residentTales2.ts gift). 팔 수 없음
    ['tale2_notebook', '펼친 숲 수첩', 0, 199],
    ['tale2_knot', '다시 묶이는 매듭 걸개', 0, 200],
    ['tale2_bundle', '매듭 빵 보따리', 0, 201],
    ['tale2_brazier', '불씨 화로', 0, 202],
    ['tale2_signal', '불빛 편지 등', 0, 203],
    // 단짝 이웃이 되면 (residentPal.ts gift). 주민마다 하나라 귀속
    ['pal_page', '둘이 채운 수첩 한 장', 0, 205],
    ['pal_plate', '파도소리호 이름판', 0, 205],
    ['pal_mold', '두 사람 빵틀', 0, 205],
    ['pal_bowl', '짝꿍 국그릇', 0, 205],
    ['pal_switch', '작은 등대 스위치', 0, 205],
    // 마을 이야기 3부를 마치면 (townStory3.ts TOWN3_GIFT). 팔 수 없음
    ['season_lantern', '계절 등불', 0, 204],
    // 마을 이야기 4부를 마치면 (townStory4.ts TOWN4_GIFT). 팔 수 없음, 옛 화면에는 그림이 없어 잎등 줄 칸을 같이 씀
    ['song_chime', '다섯 소리 풍경', 0, 205],
    // 마을 이야기 5부를 마치면 (townStory5.ts TOWN5_GIFT). 팔 수 없음
    ['sprout_lamp', '새싹 등', 0, 205],
    // 잎등을 네 번 띄우면 (leafLantern.ts LEAF_GARLAND). 팔 수 없음
    ['leaf_garland', '잎등 줄', 0, 205],
    // 서로 다른 계절 소풍 넷에 도시락을 나누면 (picnic.ts PICNIC_BASKET). 팔 수 없음
    ['picnic_basket', '소풍 바구니', 0, 206],
    // 마을 낚시 대회 1등 (derby.ts DERBY_TROPHY). 팔 수 없음
    ['derby_trophy', '낚시 대회 트로피', 0, 207],
    // 마을 요리 대회 1등 (cookoff.ts COOKOFF_TROPHY). 팔 수 없음
    ['golden_ladle', '금빛 국자', 0, 205],
    // 반려동물과 하트 10이 되면 (pet.ts PET_HOUSE_ITEM). 한 사람에 하나라 귀속 (팔기·거래·선물·버리기 불가)
    ['pet_house', '반려동물 집', 0, 214],
    // 처음으로 하트 10이 된 닭이 주는 깃털 (coop.ts HEN_GIFT_ITEM). 한 사람에 하나라 귀속
    ['feather_stand', '깃털 꽂이', 0, 205],
    // 처음으로 하트 10이 된 소와 양이 주는 것 (barn.ts STOCK gift). 한 사람에 하나씩이라 귀속
    ['cow_bell', '워낭 걸이', 0, 205],
    ['sheep_doll', '양 인형', 0, 205],
    // 숨은 길 넷을 다 찾으면 (secrets.ts SECRET_PRIZE). 한 사람에 하나라 귀속
    ['wish_cairn', '소원 돌탑', 0, 205],
    // 새를 여덟·열여섯 종 보면 (birds.ts BIRD_GIFTS). 한 사람에 하나라 귀속
    ['bird_feeder', '새 모이대', 0, 205],
    ['wooden_duck', '나무 오리', 0, 205],
  ] as const
).map(([id, name, sellPrice, frame, buy]: readonly [string, string, number, number, number?]) => ({
  id,
  name,
  kind: 'decor',
  sellPrice,
  stack: STACK_MAX,
  icon: { sheet: 'items', frame },
  ...(buy ? { buyPrice: buy } : {}),
  ...([
    'pet_house',
    'coop',
    'greenhouse',
    'barn',
    'feather_stand',
    'cow_bell',
    'sheep_doll',
    'wish_cairn',
    'pal_page',
    'pal_plate',
    'pal_mold',
    'pal_bowl',
    'pal_switch',
    'bird_feeder',
    'wooden_duck',
  ].includes(id)
    ? { bound: true }
    : {}),
}));

/** 잡화점 섬 꾸미기 (내 농장 밖에 놓는 것) */
export const outdoorDecorStock = (): ItemDef[] => DECOR_ITEMS.filter((i) => i.buyPrice);

/** 집 안 가구 (GAME_DATA.md 21장). items.png 88번부터 (88~95 처음 8종, 96~ 늘어난 것)
 * buy: 잡화점 값 (없으면 작업대에서 만듦), season: 그 계절에만 잡화점에서 팖 */
const FURNITURE_DEFS: {
  id: string;
  name: string;
  frame: number;
  buy?: number;
  sell?: number;
  season?: Season;
}[] = [
  { id: 'bed', name: '나무 침대', frame: 88, buy: 400 },
  { id: 'table', name: '식탁', frame: 89, buy: 250 },
  { id: 'chair', name: '나무 의자', frame: 90, buy: 120 },
  { id: 'rug', name: '꽃무늬 러그', frame: 91, buy: 150 },
  { id: 'bookshelf', name: '책장', frame: 92, buy: 300 },
  { id: 'sofa', name: '풀빛 소파', frame: 93, buy: 350 },
  { id: 'floor_lamp', name: '스탠드', frame: 94, buy: 200 },
  { id: 'grandfather_clock', name: '괘종시계', frame: 95, buy: 500 },
  // 작업대
  { id: 'nightstand', name: '협탁', frame: 96, sell: 45 },
  { id: 'plant_shelf', name: '화분 선반', frame: 97, sell: 100 },
  { id: 'wood_stove', name: '무쇠 난로', frame: 98, sell: 220 },
  { id: 'fish_tank', name: '어항', frame: 99, sell: 360 },
  // 계절
  { id: 'cherry_vase', name: '벚꽃 꽃병', frame: 100, buy: 300, season: 'spring' },
  { id: 'pastel_rug', name: '파스텔 러그', frame: 101, buy: 450, season: 'spring' },
  { id: 'shell_lamp', name: '조개 등', frame: 102, buy: 350, season: 'summer' },
  { id: 'hammock', name: '해먹', frame: 103, buy: 600, season: 'summer' },
  { id: 'pumpkin_lamp', name: '호박 등', frame: 104, buy: 300, season: 'autumn' },
  { id: 'maple_rug', name: '단풍 러그', frame: 105, buy: 450, season: 'autumn' },
  { id: 'fireplace', name: '벽난로', frame: 106, buy: 900, season: 'winter' },
  { id: 'snowman_doll', name: '눈사람 인형', frame: 107, buy: 350, season: 'winter' },
  // 벽에 거는 것
  { id: 'painting', name: '들판 그림', frame: 108, buy: 300 },
  { id: 'wall_clock', name: '벽시계', frame: 109, buy: 250 },
  { id: 'wreath', name: '꽃 화환', frame: 110, buy: 200 },
  // 작업대 벽걸이 (값은 재료값보다 낮게 — 만들어 팔아 골드를 벌지 못하게)
  { id: 'fish_print', name: '물고기 탁본', frame: 111, sell: 40 },
  // 어항 넓히기: 재료(어항 400 + 수정 360 + 철 주괴 300)보다 낮게
  { id: 'big_tank', name: '큰 어항', frame: 148, sell: 900 },
  // 세트 가구 (furnitureSets.ts). 작업대 것은 재료값보다 낮게 팖
  { id: 'stump_stool', name: '그루터기 의자', frame: 158, sell: 40 },
  { id: 'mushroom_lamp', name: '버섯 등', frame: 159, sell: 60 },
  { id: 'wave_painting', name: '물결 그림', frame: 160, buy: 350 },
  { id: 'bread_oven', name: '빵 화덕', frame: 161, sell: 80 },
  { id: 'cupboard', name: '그릇 찬장', frame: 162, buy: 450 },
  { id: 'star_chart', name: '별 지도', frame: 163, sell: 120 },
  { id: 'study_desk', name: '책상', frame: 164, buy: 400 },
  { id: 'flower_stand', name: '꽃 받침대', frame: 165, sell: 40 },
  { id: 'knit_armchair', name: '뜨개 안락의자', frame: 166, buy: 550, season: 'winter' },
  // 세트 가구 둘째 묶음: 목공방 것은 반값에 사 주고, 작업대 것은 재료값보다 낮게
  { id: 'paper_lantern', name: '종이 등', frame: 168, sell: 40 },
  { id: 'floor_cushion', name: '방석', frame: 169, buy: 250 },
  { id: 'ink_scroll', name: '먹 그림 족자', frame: 170, buy: 380 },
  { id: 'piano', name: '작은 피아노', frame: 171, buy: 1600 },
  { id: 'gramophone', name: '축음기', frame: 172, sell: 150 },
  { id: 'rocking_horse', name: '흔들 목마', frame: 173, sell: 60 },
  { id: 'toy_chest', name: '장난감 상자', frame: 174, buy: 420 },
  { id: 'star_mobile', name: '별 모빌', frame: 175, sell: 120 },
  // 동굴 아래층 주괴로 (작업대, 재료값보다 낮게)
  { id: 'silver_candle', name: '은 촛대', frame: 229, sell: 300 },
  { id: 'moon_lamp', name: '달빛 등', frame: 230, sell: 480 },
  // 털실 꾸미기 (barn.ts 양털로, 작업대, 재료값보다 낮게)
  { id: 'wool_rug', name: '양털 깔개', frame: 101, sell: 550 },
  { id: 'knit_hanging', name: '벽걸이 뜨개', frame: 110, sell: 550 },
  { id: 'yarn_basket', name: '털실 바구니', frame: 173, sell: 280 },
  // 사진 액자 (photoFrame.ts — 찍은 사진을 E로 걺)
  { id: 'photo_frame', name: '사진 액자', frame: 177, buy: 300 },
];
const FURNITURE_ITEMS: ItemDef[] = FURNITURE_DEFS.map((d) => ({
  id: d.id,
  name: d.name,
  kind: 'decor',
  ...(d.buy ? { buyPrice: d.buy } : {}),
  sellPrice: d.sell ?? Math.floor((d.buy ?? 0) / 2),
  stack: STACK_MAX,
  icon: { sheet: 'items', frame: d.frame },
}));

/** 그 계절에만 파는 가구의 계절 */
export const furnitureSeason = (id: string): Season | undefined =>
  FURNITURE_DEFS.find((d) => d.id === id)?.season;

/** 잡화점 가구: 늘 파는 것 + 이번 계절 가구 (작업대에서 만드는 것은 빠짐) */
export const furnitureStock = (season: Season): ItemDef[] =>
  FURNITURE_ITEMS.filter((i) => {
    const s = furnitureSeason(i.id);
    return i.buyPrice && (!s || s === season);
  });

/** 가방 확장권 (숙련도 합계 보상, 쓰면 가방 +2칸). 귀속. items.png 41번 */
const TICKET_ITEMS: ItemDef[] = [
  {
    id: 'bag_ticket',
    name: '가방 확장권',
    kind: 'ticket',
    bound: true,
    stack: STACK_MAX,
    icon: { sheet: 'items', frame: 41 },
  },
];

/** 채집물 (GAME_DATA.md 4장). items.png 프레임 = 이 순서 (frame이 있으면 그 칸: 습지·동굴 채집물은 48번부터) */
const FORAGE: [id: string, name: string, sellPrice: number, frame?: number][] = [
  ['twig', '나뭇가지', 2],
  ['wood', '나무', 5],
  ['wild_berry', '산딸기', 15],
  ['mushroom', '숲버섯', 25],
  ['pinecone', '솔방울', 10],
  ['clam', '조개', 20],
  ['seaweed', '해초', 10],
  ['conch', '소라', 40],
  ['wildflower', '들꽃', 12],
  ['stone', '돌', 2],
  ['copper_ore', '구리 광석', 15],
  ['moss_bloom', '이끼꽃', 60],
  ['old_wood', '고목', 30],
  // 물안개 습지·바람골 동굴
  ['reed', '갈대', 8, 48],
  ['lotus_root', '연근', 35, 49],
  ['cave_mushroom', '동굴버섯', 30, 50],
  ['iron_ore', '철광석', 25, 51],
  ['crystal', '수정', 120, 52],
  // 반짝이는 희귀 채집물 (맵마다 하나, spawns.ts)
  ['golden_mushroom', '황금버섯', 200, 63],
  ['fairy_acorn', '요정 도토리', 240, 64],
  ['pearl', '진주', 300, 65],
  ['star_flower', '별꽃', 180, 66],
  ['white_lotus', '흰 연꽃', 220, 67],
  ['geode', '정동석', 260, 68],
  // 진귀 (맵마다 하나, 행운 굴림 rarity.ts) · 전설 (어디서나 극악의 확률)
  ['ancient_reishi', '천년 영지', 900, 69],
  ['fairy_dust', '요정 가루', 1200, 70],
  ['black_pearl', '흑진주', 1500, 71],
  ['meteor_shard', '유성 조각', 1000, 72],
  ['golden_lotus', '금빛 연꽃', 1100, 73],
  ['rainbow_crystal', '무지개 수정', 1400, 74],
  ['rainbow_feather', '무지개 깃털', 20000, 75],
  // 땅 파기 자리에서 나오는 옛 물건 (spawns.ts DIG_SPOTS)
  ['pottery_shard', '토기 조각', 25, 76],
  ['arrowhead', '돌 화살촉', 45, 77],
  ['old_coin', '옛 동전', 80, 78],
  ['shell_fossil', '조개 화석', 160, 79],
  // 섬 꽃 화단에서 꺾은 꽃다발 (flowerBreed.ts — 주민에게 주면 친밀도)
  ['bouquet', '꽃다발', 10, 178],
  // 색 꽃다발 (화단 색 그대로 — flowerBreed.ts BOUQUET_IDS, 드문 색일수록 조금 비쌈)
  ['bouquet_red', '빨간 꽃다발', 10, 179],
  ['bouquet_yellow', '노란 꽃다발', 10, 180],
  ['bouquet_white', '하얀 꽃다발', 10, 181],
  ['bouquet_pink', '분홍 꽃다발', 14, 182],
  ['bouquet_orange', '주황 꽃다발', 14, 183],
  ['bouquet_purple', '보라 꽃다발', 20, 184],
  ['bouquet_sky', '하늘색 꽃다발', 28, 185],
  // 섬의 열매나무에서 (decor.ts FRUIT_TREES)
  ['apple', '사과', 40, 133],
  ['peach', '복숭아', 50, 134],
  ['chestnut', '밤', 30, 135],
  // 온실의 과일나무 화분에서 (greenhouse.ts GREENHOUSE_POTS). 옛 화면 그림은 비슷한 것으로
  ['tangerine', '귤', 45, 134],
  ['lemon', '레몬', 60, 133],
  // 계절 채집물: 봄 연꽃 자리의 미나리, 겨울 들꽃 자리의 동백꽃
  ['water_parsley', '미나리', 18, 46],
  ['camellia', '동백꽃', 15, 47],
  // 물가 통발에 걸리는 것 (traps.ts)
  ['shrimp', '보리새우', 18, 215],
  ['blue_crab', '꽃게', 60, 216],
  ['octopus', '문어', 150, 217],
  ['river_snail', '우렁이', 16, 218],
  ['river_shrimp', '민물새우', 18, 219],
  ['mitten_crab', '참게', 130, 220],
  // 동굴 아래층 (caveFloors.ts)
  ['silver_ore', '은 광석', 40, 225],
  ['moon_ore', '달빛 광석', 65, 227],
];
const FORAGE_ITEMS: ItemDef[] = FORAGE.map(([id, name, sellPrice, frame], i) => ({
  id,
  name,
  kind: 'forage',
  sellPrice,
  stack: STACK_MAX,
  icon: { sheet: 'items', frame: frame ?? i },
}));

/** crops.png: 1줄부터 작물, 열 0 = 씨앗, 3 = 다 자람 */
const cropRow = (i: number) => (i + 1) * 4;

const SEED_ITEMS: ItemDef[] = CROPS.map((c, i) => ({
  id: `${c.id}_seed`,
  name: `${c.name} 씨앗`,
  kind: 'seed',
  crop: c.id,
  buyPrice: c.seedPrice,
  sellPrice: Math.floor(c.seedPrice / 2),
  stack: STACK_MAX,
  icon: { sheet: 'crops', frame: cropRow(i) },
}));

const CROP_ITEMS: ItemDef[] = CROPS.map((c, i) => ({
  id: c.id,
  name: c.name,
  kind: 'crop',
  crop: c.id,
  sellPrice: c.sellPrice,
  stack: STACK_MAX,
  // produce.png: 수확한 작물 아이콘 (crops.json 순서, 8열)
  icon: { sheet: 'produce', frame: i },
}));

/** 반짝 작물 값 = 보통의 1.5배 */
export const STAR_PRICE = 1.5;
const STAR_SUFFIX = '_star';

/**
 * 반짝 작물: 거둘 때 가끔 나오는 좋은 작물. 가방·상자·우편·거래·출하함에는 보통과 다른 물건으로 담기고,
 * 요리·부탁·의뢰·축제처럼 "그 작물"을 찾는 곳에서는 baseItemId·countAny·removeAny로 보통과 같이 봄
 */
const STAR_ITEMS: ItemDef[] = CROP_ITEMS.map((c) => ({
  ...c,
  id: `${c.id}${STAR_SUFFIX}`,
  name: `반짝 ${c.name}`,
  star: true,
  sellPrice: Math.floor(c.sellPrice! * STAR_PRICE),
}));

export const ITEMS: readonly ItemDef[] = [
  ...TOOL_ITEMS,
  ...GATHER_TOOL_ITEMS,
  ...PAINT_TOOLS,
  ...INSTRUMENT_ITEMS,
  ...KITE_ITEMS,
  ...SEED_ITEMS,
  ...CROP_ITEMS,
  ...STAR_ITEMS,
  ...FORAGE_ITEMS,
  ...UPGRADED_TOOLS,
  ...IRON_TOOLS,
  ...FISH_ITEMS,
  ...BUG_ITEMS,
  ...FOOD_ITEMS,
  ...JAR_ITEMS,
  ...WORK_ITEMS,
  ...CRAFT_ITEMS,
  ...DECOR_ITEMS,
  ...FURNITURE_ITEMS,
  ...TICKET_ITEMS,
];
const byId = new Map(ITEMS.map((i) => [i.id, i]));
export const itemById = (id: string | null | undefined): ItemDef | undefined =>
  id ? byId.get(id) : undefined;

/** 이 작물의 반짝 물건 id (작물이 아니면 undefined) */
export function starItemId(cropId: string): string | undefined {
  const id = `${cropId}${STAR_SUFFIX}`;
  return byId.get(id)?.star ? id : undefined;
}

/** 반짝 작물이면 원래 작물 id, 아니면 그대로 */
export function baseItemId(itemId: string): string {
  const def = byId.get(itemId);
  return def?.star ? def.crop! : itemId;
}

/** 이 물건을 찾는 곳에서 받아 주는 것: 보통, 반짝 차례 (쓸 때도 보통부터). 반짝 id를 주면 그것만 */
export function itemVariants(itemId: string): string[] {
  const star = starItemId(itemId);
  return star ? [itemId, star] : [itemId];
}

/** 요리에서만 다른 재료로도 쳐 주는 것: 큰 달걀은 달걀 하나로 (도감·선물에서는 다른 물건) */
const COOKS_AS: Readonly<Record<string, string>> = { big_egg: 'egg' };
/** 요리 재료로 볼 때의 물건 id (반짝 작물은 원래 작물, 큰 달걀은 달걀) */
export const cookItemId = (itemId: string): string =>
  Object.hasOwn(COOKS_AS, itemId) ? COOKS_AS[itemId]! : baseItemId(itemId);
/** 이 재료 자리에 쓸 수 있는 것 (쓰는 차례: 보통 → 반짝·큰 것) */
export const cookVariants = (itemId: string): string[] => [
  ...itemVariants(itemId),
  ...Object.keys(COOKS_AS).filter((id) => COOKS_AS[id] === itemId),
];

/** 비료 갈래 */
export const FERTILIZER_IDS = ['fertilizer', 'fertilizer_fine', 'fertilizer_quick'] as const;
export const isFertilizer = (itemId: string | undefined) =>
  (FERTILIZER_IDS as readonly (string | undefined)[]).includes(itemId);

export const seedItemId = (crop: Crop | string) =>
  `${typeof crop === 'string' ? crop : crop.id}_seed`;

/** 희귀 씨앗 (떠돌이 상인만 팖) */
export const isRareSeed = (item: ItemDef) => item.kind === 'seed' && !!cropById(item.crop)?.rare;

/** 잡화점에서 파는 이번 계절 씨앗 (희귀 씨앗 제외) */
const regularSeeds = (season: Season) =>
  SEED_ITEMS.filter((s) => cropById(s.crop)?.season === season && !isRareSeed(s));

/** 고급 씨앗 (성장일이 긴 작물) — 농사 Lv2부터 */
export const isPremiumSeed = (item: ItemDef) =>
  item.kind === 'seed' && (cropById(item.crop)?.growDays ?? 0) >= PREMIUM_GROW_DAYS;

/**
 * 잡화점에서 지금 파는 것: 이번 계절 씨앗 (고급 씨앗은 농사 Lv2부터) + 도끼·곡괭이·낚싯대 + 비료 + 기본 농기구(잃었을 때).
 * farmingXp를 넘기지 않으면 고급 씨앗은 빠짐
 */
export const shopStock = (season: Season, farmingXp = 0): ItemDef[] => [
  ...regularSeeds(season).filter(
    (s) => !isPremiumSeed(s) || levelOf(farmingXp) >= PREMIUM_FARMING_LEVEL,
  ),
  ...GATHER_TOOL_ITEMS,
  ...FERTILIZER_IDS.map((id) => itemById(id)!),
  itemById('hen_feed')!,
  itemById('fodder')!,
  ...TOOL_ITEMS,
  ...PAINT_TOOLS,
  ...INSTRUMENT_ITEMS,
  ...KITE_ITEMS.filter((k) => k.buyPrice),
];

/** 이번 계절 씨앗 중 아직 잠긴 고급 씨앗 (상점에 "농사 Lv2" 안내) */
export const lockedSeeds = (season: Season, farmingXp: number): ItemDef[] =>
  levelOf(farmingXp) >= PREMIUM_FARMING_LEVEL ? [] : regularSeeds(season).filter(isPremiumSeed);

/** 아이템 아이콘 그림판 (게임 화면·운영자 페이지가 같이 씀). 파일은 client/public/assets/ */
export const ICON_SHEETS: Record<
  ItemDef['icon']['sheet'],
  { file: string; cols: number; rows: number }
> = {
  ui: { file: 'ui.png', cols: 9, rows: 1 },
  // 0줄 = 흙·덩굴, 그 아래로 작물마다 한 줄
  crops: { file: 'crops.png', cols: 4, rows: CROPS.length + 1 },
  items: { file: 'items.png', cols: 8, rows: 31 },
  // 수확한 작물 (crops.json 순서)
  produce: { file: 'produce.png', cols: 8, rows: Math.ceil(CROPS.length / 8) },
};

/** 시작 아이템 (GAME_DATA.md 1장) */
export const START_ITEMS: { itemId: string; quantity: number }[] = [
  { itemId: 'hoe', quantity: 1 },
  { itemId: 'watering_can', quantity: 1 },
  { itemId: 'sickle', quantity: 1 },
  { itemId: 'spinach_seed', quantity: 15 },
];

/**
 * 처음 접속했을 때 받는 것: 계절에 맞는 씨앗 (봄이 아니면 시금치를 심을 수 없으니
 * 그 계절에 잡화점에서 파는 가장 싼 씨앗으로 바꿈)
 */
export function startItemsFor(season: Season): { itemId: string; quantity: number }[] {
  const seeds = ITEMS.filter(
    (i): i is ItemDef & { kind: 'seed'; crop: string } =>
      i.kind === 'seed' &&
      cropById(i.crop)?.season === season &&
      !cropById(i.crop)?.rare &&
      !isPremiumSeed(i) &&
      (i.buyPrice ?? 0) > 0,
  ).sort((a, b) => (a.buyPrice ?? 0) - (b.buyPrice ?? 0));
  const seed = seeds[0]?.id ?? 'spinach_seed';
  return START_ITEMS.map((s) => (s.itemId === 'spinach_seed' ? { ...s, itemId: seed } : s));
}

// ── 인벤토리 ────────────────────────────────────────────

export interface Slot {
  itemId: string;
  quantity: number;
}

/** 칸 배열. 빈 칸은 null. 길이 = 지금 가방 칸 수 (처음 INVENTORY_SIZE, 확장하면 늘어남) */
export type Inventory = (Slot | null)[];

export const emptyInventory = (): Inventory => Array.from({ length: INVENTORY_SIZE }, () => null);

/** 여러 물건을 한 번에 넣기. 하나라도 안 들어가면 아무것도 바꾸지 않음 */
export function addItems(
  inv: Inventory,
  items: readonly { itemId: string; quantity: number }[],
): { ok: boolean; inventory: Inventory; changed: number[] } {
  let next = inv;
  const changed: number[] = [];
  for (const it of items) {
    const r = addItem(next, it.itemId, it.quantity);
    if (!r.ok) return { ok: false, inventory: inv, changed: [] };
    next = r.inventory;
    changed.push(...r.changed);
  }
  return { ok: true, inventory: next, changed };
}

/** 같은 아이템 칸에 먼저 채우고, 남으면 빈 칸에. 다 못 넣으면 아무것도 바꾸지 않음 (all-or-nothing) */
export function addItem(
  inv: Inventory,
  itemId: string,
  quantity: number,
): { ok: boolean; inventory: Inventory; changed: number[] } {
  const def = itemById(itemId);
  if (!def || quantity <= 0) return { ok: false, inventory: inv, changed: [] };
  const next = inv.map((s) => (s ? { ...s } : null));
  const changed: number[] = [];
  let left = quantity;
  for (let i = 0; i < next.length && left > 0; i++) {
    const s = next[i];
    if (s && s.itemId === itemId && s.quantity < def.stack) {
      const put = Math.min(left, def.stack - s.quantity);
      s.quantity += put;
      left -= put;
      changed.push(i);
    }
  }
  for (let i = 0; i < next.length && left > 0; i++) {
    if (!next[i]) {
      const put = Math.min(left, def.stack);
      next[i] = { itemId, quantity: put };
      left -= put;
      changed.push(i);
    }
  }
  if (left > 0) return { ok: false, inventory: inv, changed: [] };
  return { ok: true, inventory: next, changed };
}

/** index 칸에서 quantity개 빼기. 모자라면 실패 */
/**
 * 가방 칸을 버릴 수 없는 이유 (버릴 수 있으면 null). 귀속 물건, 그리고 가방에 하나뿐인 농기구
 * (괭이·물뿌리개·낫 — 구리·철로 바꾼 것 포함, 같은 종류가 하나 더 있으면 버릴 수 있음)
 */
export function discardProblem(inv: Inventory, slot: number): string | null {
  const item = itemById(inv[slot]?.itemId);
  if (!item) return null;
  if (item.bound) return `${item.name}${josa(item.name, '은')} 버릴 수 없어요.`;
  if (item.tool) {
    const spare = inv.some((s, i) => i !== slot && itemById(s?.itemId)?.tool === item.tool);
    if (!spare)
      return `밭일에 꼭 필요한 ${item.name}${josa(item.name, '은')} 버릴 수 없어요. (같은 도구가 하나 더 있으면 버릴 수 있어요)`;
  }
  return null;
}

export function removeAt(
  inv: Inventory,
  index: number,
  quantity: number,
): { ok: boolean; inventory: Inventory } {
  const s = inv[index];
  if (!s || quantity <= 0 || s.quantity < quantity) return { ok: false, inventory: inv };
  const next = [...inv];
  next[index] = s.quantity === quantity ? null : { ...s, quantity: s.quantity - quantity };
  return { ok: true, inventory: next };
}

/** 칸 옮기기: 같은 아이템이면 합치고(넘치면 남김), 아니면 자리 바꿈 */
export function moveSlot(inv: Inventory, from: number, to: number): Inventory {
  if (from === to || !inv[from]) return inv;
  const next = inv.map((s) => (s ? { ...s } : null));
  const a = next[from]!;
  const b = next[to];
  const stack = itemById(a.itemId)?.stack ?? 1;
  if (b && b.itemId === a.itemId && stack > 1) {
    const put = Math.min(a.quantity, stack - b.quantity);
    b.quantity += put;
    a.quantity -= put;
    next[from] = a.quantity > 0 ? a : null;
  } else {
    next[to] = a;
    next[from] = b ?? null;
  }
  return next;
}

export const isSlotIndex = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) < INVENTORY_MAX;

/** 이 가방에 있는 칸 번호인지 (확장 전 가방이면 뒤쪽 칸은 없음) */
export const inBag = (inv: Inventory, v: unknown): v is number =>
  isSlotIndex(v) && (v as number) < inv.length;

/** 상호작용 거리: 잡화점 주인·출하함에서 이 칸 수 안 */
export const INTERACT_RANGE = 2;
