// 마을 상점 (가게 거리 건물 안 — 맵 'shops'): 물건 분류마다 가게 주인이 따로 사고팜 (docs/GAME_DATA.md 12장).
// 마을 잡화점 건물 문으로 들어가면 여섯 가게가 한 줄로. 서버는 그 주인 가까이(맵 점 npc_<id>)에서만 사고팔게 하고,
// 어떤 물건을 누가 파는지(sellerOf)·누가 사 주는지(buyerOf)는 여기 한 곳에서 정함 — 화면도 같은 함수로 목록을 나눔
import { itemById, type ItemDef } from './items.ts';
import type { Outfit } from './outfit.ts';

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
    buysText: '작물·씨앗·과일·비료',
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
    buysText: '물고기·조개·해초·진주·미끼',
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

/** 바다에서 나는 채집물 → 낚시 가게 */
const SEA_FORAGE = new Set(['clam', 'seaweed', 'conch', 'pearl', 'black_pearl']);
/** 열매 (열매나무·밤) → 씨앗 가게 */
const FRUIT = new Set(['apple', 'peach', 'chestnut']);
/** 돌·광석·옛 물건 → 대장간 */
const MINERAL = new Set([
  'stone',
  'copper_ore',
  'iron_ore',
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
  bait: 'fish',
  copper_bar: 'smith',
  iron_bar: 'smith',
  sprinkler: 'smith',
};

/** 이 물건을 사 주는 가게 (팔 수 없는 물건이면 null) */
export function buyerOf(item: ItemDef | string | undefined): ShopKeeperId | null {
  const def = typeof item === 'string' ? itemById(item) : item;
  if (!def?.sellPrice) return null;
  switch (def.kind) {
    case 'crop':
    case 'seed':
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
  if (def.kind === 'decor') return 'carpenter';
  if (def.rod) return 'fish';
  if (def.gatherTool) return 'smith';
  return 'produce';
}
