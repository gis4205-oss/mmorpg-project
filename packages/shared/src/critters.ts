// 친해지기 (docs/GAME_DATA.md 16장): 맵마다 작은 동물이 돌아다님. 좋아하는 먹이를 주면 하트가 오름
// (동물마다 하루 한 번). 하트 3·6·10에 선물, 10(단짝)부터는 먹이를 줄 때 가끔 선물. 동물을 해치지 않음
import { baseItemId } from './items.ts';
import type { MapId } from './constants.ts';
import { josa } from './josa.ts';

export interface CritterGift {
  itemId: string;
  quantity: number;
}

export interface CritterDef {
  id: string;
  name: string;
  map: MapId;
  /** 맵에 한꺼번에 있는 수 */
  count: number;
  /** 좋아하는 먹이 (이것만 먹음) */
  likes: readonly string[];
  /** 하트 3·6·10에 한 번씩 받는 선물 (HEART_GIFTS 순서) */
  gifts: readonly [CritterGift, CritterGift, CritterGift];
  /** critters.png 줄 */
  frame: number;
}

export const CRITTERS: readonly CritterDef[] = [
  {
    id: 'stray_cat',
    name: '길고양이',
    map: 'town',
    count: 1,
    likes: ['crucian', 'horse_mackerel', 'grilled_fish'],
    gifts: [
      { itemId: 'twig', quantity: 5 },
      { itemId: 'old_coin', quantity: 1 },
      { itemId: 'shell_fossil', quantity: 1 },
    ],
    frame: 0,
  },
  {
    id: 'squirrel',
    name: '다람쥐',
    map: 'forest',
    count: 2,
    likes: ['pinecone', 'wild_berry'],
    gifts: [
      { itemId: 'pinecone', quantity: 5 },
      { itemId: 'mushroom', quantity: 3 },
      { itemId: 'fairy_acorn', quantity: 1 },
    ],
    frame: 1,
  },
  {
    id: 'rabbit',
    name: '산토끼',
    map: 'hill',
    count: 2,
    likes: ['carrot', 'wildflower', 'napa_cabbage'],
    gifts: [
      { itemId: 'wildflower', quantity: 5 },
      { itemId: 'arrowhead', quantity: 1 },
      { itemId: 'star_flower', quantity: 1 },
    ],
    frame: 2,
  },
  {
    id: 'hermit_crab',
    name: '소라게',
    map: 'beach',
    count: 2,
    likes: ['seaweed', 'clam'],
    gifts: [
      { itemId: 'clam', quantity: 5 },
      { itemId: 'conch', quantity: 2 },
      { itemId: 'pearl', quantity: 1 },
    ],
    frame: 3,
  },
  {
    id: 'frog',
    name: '개구리',
    map: 'marsh',
    count: 2,
    likes: ['bait', 'loach'],
    gifts: [
      { itemId: 'reed', quantity: 5 },
      { itemId: 'lotus_root', quantity: 3 },
      { itemId: 'white_lotus', quantity: 1 },
    ],
    frame: 4,
  },
  {
    id: 'bat',
    name: '박쥐',
    map: 'cave',
    count: 1,
    likes: ['strawberry', 'wild_berry', 'berry_jam'],
    gifts: [
      { itemId: 'cave_mushroom', quantity: 3 },
      { itemId: 'crystal', quantity: 1 },
      { itemId: 'geode', quantity: 1 },
    ],
    frame: 5,
  },
  {
    id: 'hedgehog',
    name: '고슴도치',
    map: 'deep_forest',
    count: 1,
    likes: ['mushroom', 'mushroom_saute'],
    gifts: [
      { itemId: 'mushroom', quantity: 3 },
      { itemId: 'old_wood', quantity: 3 },
      { itemId: 'golden_mushroom', quantity: 1 },
    ],
    frame: 6,
  },
];

export const critterById = (id: string | undefined) => CRITTERS.find((c) => c.id === id);
export const crittersOn = (map: MapId) => CRITTERS.filter((c) => c.map === map);

/** 이 하트에 닿으면 선물 (gifts[0~2]) */
export const HEART_GIFTS = [3, 6, 10] as const;
export const MAX_HEARTS = 10;
/** 단짝(하트 10)이 된 뒤 먹이를 줄 때 첫 선물(gifts[0])을 받을 확률 */
export const BEST_FRIEND_GIFT_CHANCE = 0.3;
/** 먹이 한 번 = 채집 숙련도 XP */
export const FEED_XP = 8;
/** 돌아다니기: 1초마다 이 확률로 한 칸, 처음 자리에서 WANDER_RADIUS칸 안에서만 */
export const WANDER_CHANCE = 0.3;
export const WANDER_RADIUS = 4;

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** 다음 자리 (못 가면 그대로). blocked(x, y): 갈 수 없는 칸 (벽·물·포털·채집 지점·다른 것이 있는 칸) */
export function wanderStep(
  at: { x: number; y: number },
  home: { x: number; y: number },
  rand: () => number,
  blocked: (x: number, y: number) => boolean,
): { x: number; y: number } {
  if (rand() >= WANDER_CHANCE) return at;
  const [dx, dy] = STEPS[Math.floor(rand() * STEPS.length) % STEPS.length]!;
  const x = at.x + dx;
  const y = at.y + dy;
  if (Math.abs(x - home.x) > WANDER_RADIUS || Math.abs(y - home.y) > WANDER_RADIUS) return at;
  if (blocked(x, y)) return at;
  return { x, y };
}

/** 한 동물과의 사이 */
export interface CritterBond {
  hearts: number;
  /** 마지막으로 먹이를 준 게임 날짜 (-1이면 아직) */
  fedDay: number;
}

/** 내 동물 친구들: 동물 id → 사이 (만난 적 있으면 있음) */
export type CritterBonds = Record<string, CritterBond>;

/** DB 값 → 사이 (모르는 동물·이상한 값은 버림) */
export function cleanBonds(raw: unknown): CritterBonds {
  const out: CritterBonds = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!critterById(id) || !v || typeof v !== 'object') continue;
    const b = v as Partial<CritterBond>;
    const hearts = typeof b.hearts === 'number' ? Math.floor(b.hearts) : 0;
    const fedDay = typeof b.fedDay === 'number' ? Math.floor(b.fedDay) : -1;
    out[id] = { hearts: Math.max(0, Math.min(MAX_HEARTS, hearts)), fedDay };
  }
  return out;
}

export type FeedResult =
  | { ok: false; reason: 'dislike' | 'fed_today' }
  | {
      ok: true;
      bond: CritterBond;
      /** 하트가 올랐는지 (단짝이면 그대로) */
      gained: boolean;
      /** 받을 선물 (없으면 null) */
      gift: CritterGift | null;
    };

/**
 * 먹이 주기 판정 (순수 함수). 좋아하는 먹이여야 하고, 같은 동물은 하루 한 번.
 * 하트가 3·6·10에 닿으면 그 선물, 단짝이면 가끔 첫 선물
 */
export function feed(
  def: CritterDef,
  bond: CritterBond | undefined,
  itemId: string,
  day: number,
  rand: () => number,
): FeedResult {
  if (!def.likes.includes(baseItemId(itemId))) return { ok: false, reason: 'dislike' };
  const b = bond ?? { hearts: 0, fedDay: -1 };
  if (b.fedDay === day) return { ok: false, reason: 'fed_today' };
  if (b.hearts >= MAX_HEARTS) {
    const gift = rand() < BEST_FRIEND_GIFT_CHANCE ? def.gifts[0] : null;
    return { ok: true, bond: { hearts: MAX_HEARTS, fedDay: day }, gained: false, gift };
  }
  const hearts = b.hearts + 1;
  const at = HEART_GIFTS.indexOf(hearts as (typeof HEART_GIFTS)[number]);
  return {
    ok: true,
    bond: { hearts, fedDay: day },
    gained: true,
    gift: at >= 0 ? def.gifts[at]! : null,
  };
}

/**
 * 오늘 이미 먹이를 받은 동물에게 또 줄 때 안내. 하트는 동물 종류마다 하나라서
 * 두 마리 사는 동물은 다른 마리에게 처음 주는 것이어도 막힘 → 같이 쓴다는 것을 알려 줌
 */
export function fedTodayText(def: CritterDef): string {
  if (def.count > 1)
    return `오늘은 벌써 ${def.name} 한 마리에게 먹이를 줬어요 (${def.name}끼리 하트를 같이 써서 하루 한 번). 내일 또 와요.`;
  return `${def.name}${josa(def.name, '은')} 오늘 배불러요. 내일 또 와요.`;
}

/** 하트 표시 "♥♥♥♡♡…" */
export const heartsText = (hearts: number) =>
  '♥'.repeat(Math.max(0, Math.min(MAX_HEARTS, hearts))) +
  '♡'.repeat(Math.max(0, MAX_HEARTS - hearts));
