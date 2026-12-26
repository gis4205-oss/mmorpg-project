// 마을 상점 (가게 거리 건물 안 — 맵 'shops'): 물건 분류마다 가게 주인이 따로 사고팜 (docs/GAME_DATA.md 12장).
// 마을 잡화점 건물 문으로 들어가면 여섯 가게가 한 줄로. 서버는 그 주인 가까이(맵 점 npc_<id>)에서만 사고팔게 하고,
// 어떤 물건을 누가 파는지(sellerOf)·누가 사 주는지(buyerOf)는 여기 한 곳에서 정함 — 화면도 같은 함수로 목록을 나눔
import { itemById, type ItemDef } from './items.ts';
import type { Outfit } from './outfit.ts';
import type { Season } from './gameClock.ts';
import type { Weather } from './weather.ts';
import { josa } from './josa.ts';

export type ShopKeeperId = 'produce' | 'fish' | 'smith' | 'carpenter' | 'tailor' | 'grocer';

/** 가게 창의 분류 (화면 탭) */
export type ShopSection =
  | 'seeds'
  | 'farm'
  | 'fishing'
  | 'tools'
  | 'upgrade'
  | 'furniture'
  | 'grow'
  | 'house'
  | 'outfit'
  | 'bag'
  | 'sell';

export interface ShopKeeper {
  id: ShopKeeperId;
  /** 가게 이름 (간판·창 제목) */
  shop: string;
  /** 머리 위 이름 */
  name: string;
  /** 맵 점 이름 */
  point: `npc_${ShopKeeperId}`;
  /** 파는 것 분류 (창 탭 차례). 사 주는 것은 'sell' */
  sections: readonly ShopSection[];
  /** 사 주는 물건 한마디 (창·안내) */
  buysText: string;
  outfit: Outfit;
}

export const SHOP_KEEPERS: readonly ShopKeeper[] = [
  {
    id: 'produce',
    shop: '씨앗 가게',
    name: '씨앗 가게 주인',
    point: 'npc_produce',
    sections: ['seeds', 'farm', 'sell'],
    buysText: '작물·씨앗·과일·비료·곤충',
    outfit: {
      skin: 0,
      hair: 'short',
      hairColor: 'brown',
      top: 'overalls',
      topColor: 'green',
      bottom: 'pants',
      bottomColor: 'brown',
      hat: 'straw',
      hatColor: 'straw',
    },
  },
  {
    id: 'fish',
    shop: '낚시 가게',
    name: '낚시 가게 주인',
    point: 'npc_fish',
    sections: ['fishing', 'sell'],
    buysText: '물고기·새우·게·조개·해초·진주·미끼',
    outfit: {
      skin: 2,
      hair: 'curly',
      hairColor: 'black',
      top: 'jacket',
      topColor: 'yellow',
      bottom: 'pants',
      bottomColor: 'navy',
      hat: 'beanie',
      hatColor: 'navy',
    },
  },
  {
    id: 'smith',
    shop: '대장간',
    name: '대장장이',
    point: 'npc_smith',
    sections: ['tools', 'upgrade', 'sell'],
    buysText: '돌·광석·주괴·수정·옛 물건',
    outfit: {
      skin: 3,
      hair: 'spiky',
      hairColor: 'red',
      top: 'tee',
      topColor: 'gray',
      bottom: 'pants',
      bottomColor: 'slate',
      hat: 'none',
      hatColor: 'red',
    },
  },
  {
    id: 'carpenter',
    shop: '목공방',
    name: '목수',
    point: 'npc_carpenter',
    sections: ['furniture', 'grow', 'house', 'sell'],
    buysText: '가구·꾸미기·나무·솔방울',
    outfit: {
      skin: 1,
      hair: 'bob',
      hairColor: 'blonde',
      top: 'overalls',
      topColor: 'brown',
      bottom: 'pants',
      bottomColor: 'blue',
      hat: 'cap',
      hatColor: 'red',
    },
  },
  {
    id: 'tailor',
    shop: '옷가게',
    name: '옷가게 주인',
    point: 'npc_tailor',
    sections: ['outfit', 'bag', 'sell'],
    buysText: '꽃·갈대·깃털 (물감·실 재료)',
    outfit: {
      skin: 0,
      hair: 'long',
      hairColor: 'pink',
      top: 'sweater',
      topColor: 'purple',
      bottom: 'skirt',
      bottomColor: 'pink',
      hat: 'flower',
      hatColor: 'pink',
    },
  },
  {
    id: 'grocer',
    shop: '먹거리 가게',
    name: '먹거리 가게 주인',
    point: 'npc_grocer',
    sections: ['sell'],
    buysText: '요리·버섯·산딸기·연근·나물',
    outfit: {
      skin: 2,
      hair: 'pony',
      hairColor: 'brown',
      top: 'tee',
      topColor: 'white',
      bottom: 'shorts',
      bottomColor: 'red',
      hat: 'none',
      hatColor: 'red',
    },
  },
];

export const shopKeeperById = (id: unknown): ShopKeeper | undefined =>
  SHOP_KEEPERS.find((k) => k.id === id);

/** 바다·물가에서 나는 채집물 → 낚시 가게 */
const SEA_FORAGE = new Set([
  'clam',
  'seaweed',
  'conch',
  'pearl',
  'black_pearl',
  // 통발에 걸린 것 (traps.ts)
  'shrimp',
  'blue_crab',
  'octopus',
  'river_snail',
  'river_shrimp',
  'mitten_crab',
]);
/** 열매 (열매나무·밤) → 씨앗 가게 */
const FRUIT = new Set(['apple', 'peach', 'chestnut', 'tangerine', 'lemon']);
/** 돌·광석·옛 물건 → 대장간 */
const MINERAL = new Set([
  'stone',
  'copper_ore',
  'iron_ore',
  'silver_ore',
  'moon_ore',
  'crystal',
  'geode',
  'meteor_shard',
  'rainbow_crystal',
  'pottery_shard',
  'arrowhead',
  'old_coin',
  'shell_fossil',
]);
/** 나무 → 목공방 */
const TIMBER = new Set(['twig', 'wood', 'old_wood', 'pinecone']);
/** 꽃·풀·깃털 (물감·실) → 옷가게 */
const FIBER = new Set([
  'wildflower',
  'camellia',
  'star_flower',
  'moss_bloom',
  'reed',
  'rainbow_feather',
  'fairy_dust',
]);
/** 만든 것: 비료는 씨앗 가게, 미끼는 낚시 가게, 주괴·스프링클러는 대장간 */
const CRAFT_BUYER: Record<string, ShopKeeperId> = {
  fertilizer: 'produce',
  fertilizer_fine: 'produce',
  fertilizer_quick: 'produce',
  hen_feed: 'produce',
  fodder: 'produce',
  butter: 'grocer',
  wool: 'tailor',
  yarn: 'tailor',
  wool_earmuffs: 'tailor',
  pet_beanie: 'tailor',
  bait: 'fish',
  copper_bar: 'smith',
  iron_bar: 'smith',
  sprinkler: 'smith',
  sprinkler_wide: 'smith',
};

/** 이 물건을 사 주는 가게 (팔 수 없는 물건이면 null) */
export function buyerOf(item: ItemDef | string | undefined): ShopKeeperId | null {
  const def = typeof item === 'string' ? itemById(item) : item;
  if (!def?.sellPrice) return null;
  switch (def.kind) {
    case 'crop':
    case 'seed':
    case 'bug': // 밭에 풀어 주면 꽃가루를 나르고 진딧물을 먹음
      return 'produce';
    case 'fish':
      return 'fish';
    case 'food':
      return 'grocer';
    case 'decor':
      return 'carpenter';
    case 'craft':
      return CRAFT_BUYER[def.id] ?? 'smith';
    case 'forage':
      if (FRUIT.has(def.id)) return 'produce';
      if (SEA_FORAGE.has(def.id)) return 'fish';
      if (MINERAL.has(def.id)) return 'smith';
      if (TIMBER.has(def.id)) return 'carpenter';
      if (FIBER.has(def.id)) return 'tailor';
      return 'grocer';
    default:
      return null;
  }
}

/** 이 물건을 파는 가게 (가게 물건 목록 — shopStock·가구·꾸미기 — 에 든 것) */
export function sellerOf(item: ItemDef | string | undefined): ShopKeeperId | null {
  const def = typeof item === 'string' ? itemById(item) : item;
  if (!def?.buyPrice) return null;
  if (def.kind === 'decor' || def.brush || def.instrument || def.kite) return 'carpenter';
  if (def.rod || def.net || def.binoculars) return 'fish';
  if (def.gatherTool) return 'smith';
  return 'produce';
}

// ── 가게 주인 인사 (가게 창 위 한 줄·머리 위 말풍선) ──

interface KeeperLines {
  hello: readonly string[];
  seasons: Readonly<Record<Season, string>>;
  rain: string;
  snow: string;
  /** 06~09시 */
  morning: string;
  /** 18시부터 */
  evening: string;
}

const KEEPER_LINES: Readonly<Record<ShopKeeperId, KeeperLines>> = {
  produce: {
    hello: ['어서 와요. 오늘은 뭘 심어 볼까요?', '흙 냄새 좋은 날이에요. 천천히 골라요.'],
    seasons: {
      spring: '봄이에요! 새싹 보러 밭에 자주 들러요.',
      summer: '여름 해가 길어요. 물 주는 거 잊지 마요.',
      autumn: '가을 밭은 거둘 게 많아서 바쁘죠?',
      winter: '겨울에 자라는 씨앗도 있어요. 둘러봐요.',
    },
    rain: '비 오는 날엔 밭 흙이 촉촉해 보여요.',
    snow: '눈 덮인 밭도 봄을 기다리는 중이래요.',
    morning: '일찍 왔네요! 아침 이슬 맞은 씨앗이에요.',
    evening: '저녁이에요. 오늘 밭일 수고했어요.',
  },
  fish: {
    hello: ['물때 잘 맞춰 왔네요.', '오늘 바다 기분이 좋아 보여요.'],
    seasons: {
      spring: '봄 바다는 아직 차가워도 손맛은 좋죠.',
      summer: '여름엔 그늘에서 낚싯대 드리우기 딱이에요.',
      autumn: '가을 물고기는 살이 올라 묵직해요.',
      winter: '겨울 낚시는 손이 시려요. 따뜻하게 입어요.',
    },
    rain: '비 오는 날에만 올라오는 물고기도 있대요.',
    snow: '눈 오는 바다는 조용해서 좋아요.',
    morning: '새벽 바다 다녀왔어요? 바닷바람 냄새가 나요.',
    evening: '노을 질 때 낚시가 제일 예뻐요.',
  },
  smith: {
    hello: ['쇠는 뜨거울 때 두드려야죠! 뭐 필요해요?', '도구가 손에 잘 맞아야 일이 즐거워요.'],
    seasons: {
      spring: '봄엔 괭이 손보러 오는 사람이 많아요.',
      summer: '여름 화덕 앞은 정말 덥다니까요.',
      autumn: '가을엔 도끼 날 세우러들 와요.',
      winter: '겨울엔 화덕 옆이 마을에서 제일 따뜻해요.',
    },
    rain: '비 오면 쇠가 녹슬기 쉬워요. 도구 잘 말려요.',
    snow: '눈 오는 날엔 망치 소리가 더 멀리 가요.',
    morning: '아침부터 불 지펴 놨어요.',
    evening: '오늘 두드린 쇠만 서른 개예요. 휴.',
  },
  carpenter: {
    hello: ['결 좋은 나무가 들어왔어요. 구경해요.', '집이 예뻐지면 저도 기뻐요.'],
    seasons: {
      spring: '봄엔 창가에 둘 가구가 잘 나가요.',
      summer: '여름엔 시원한 나무 의자가 최고죠.',
      autumn: '가을엔 집 안을 아늑하게 꾸밀 때예요.',
      winter: '겨울밤엔 따뜻한 가구 하나가 큰 힘이 돼요.',
    },
    rain: '비 오는 날엔 나무 냄새가 더 짙어요.',
    snow: '눈 쌓인 지붕을 보니 집 고칠 사람이 많겠어요.',
    morning: '대패질 소리에 잠 깼어요? 미안해요.',
    evening: '하루 끝엔 흔들의자에 앉고 싶어요.',
  },
  tailor: {
    hello: ['오늘 옷 정말 잘 어울려요!', '새 옷감이 들어왔어요. 만져 봐요.'],
    seasons: {
      spring: '봄엔 꽃물 들인 옷이 예뻐요.',
      summer: '여름엔 가볍고 시원한 옷이죠.',
      autumn: '가을 색이 옷감에 제일 잘 어울려요.',
      winter: '겨울엔 포근한 털실 옷이 최고예요.',
    },
    rain: '비 오는 날엔 우산 색도 옷이랑 맞춰 봐요.',
    snow: '눈 오는 날엔 목도리 꼭 해요.',
    morning: '아침 햇살에 실 색이 제일 잘 보여요.',
    evening: '저녁엔 바느질이 잘돼요. 조용해서요.',
  },
  grocer: {
    hello: ['배고프죠? 맛있게 만든 거 있으면 가져와요.', '좋은 냄새 나는 거 들고 왔어요?'],
    seasons: {
      spring: '봄나물 들어오는 철이에요.',
      summer: '여름엔 시원한 요리가 잘 나가요.',
      autumn: '가을은 뭘 먹어도 맛있어요.',
      winter: '겨울엔 따뜻한 국물 요리가 최고죠.',
    },
    rain: '비 오는 날엔 부침개 생각이 나요.',
    snow: '눈 오는 날엔 따끈한 요리가 생각나요.',
    morning: '아침 먹었어요? 든든히 먹어야 해요.',
    evening: '오늘도 들러 줘서 고마워요.',
  },
};

export interface GreetingContext {
  season: Season;
  hour: number;
  weather?: Weather | string;
  /** 오늘의 귀한 것 중 이 가게가 사 주는 것 (이름) */
  bonusNames?: readonly string[];
  /** 몇 번째로 여는지 (열 때마다 다른 말) */
  n: number;
}

/** 가게 주인 인사 한마디: 오늘의 귀한 것·날씨·시간·계절·평소 말 중 열 때마다 돌아가며 */
export function keeperGreeting(id: ShopKeeperId, ctx: GreetingContext): string {
  const l = KEEPER_LINES[id];
  const lines: string[] = [];
  const bonus = ctx.bonusNames?.[0];
  if (bonus)
    lines.push(`오늘은 ${bonus}${josa(bonus, '이')} 귀한 날이에요. 가져오면 더 쳐 줄게요!`);
  if (ctx.weather === 'rain') lines.push(l.rain);
  if (ctx.weather === 'snow') lines.push(l.snow);
  if (ctx.hour >= 6 && ctx.hour < 9) lines.push(l.morning);
  if (ctx.hour >= 18) lines.push(l.evening);
  lines.push(l.seasons[ctx.season], ...l.hello);
  return lines[((ctx.n % lines.length) + lines.length) % lines.length]!;
}
