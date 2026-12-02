// 주민과 친해지기 (docs/GAME_DATA.md 19장): 주민 부탁(requests.ts)을 하는 주민 4명이 마을을 돌아다님.
// 하루 한 번(매일 오전 6시 기준) 말을 걸면 친밀도 +10, 그 주민의 부탁을 들어주면 +25. 100마다 하트 1 (최대 5).
// 하트가 오르면 다음에 말을 걸 때 선물을 줌 (가방이 가득하면 다음에)
import type { Season } from './gameClock.ts';
import type { Outfit } from './outfit.ts';
import type { RequestKind } from './requests.ts';
import type { Weather } from './weather.ts';

export interface ResidentGift {
  itemId: string;
  quantity: number;
}

export interface ResidentDef {
  id: string;
  name: string;
  /** 이 주민이 하는 부탁 종류 (requests.ts REQUESTERS와 같은 사람) */
  requestKind: RequestKind;
  outfit: Outfit;
  /** 하트 1~5에 주는 선물 */
  gifts: readonly [ResidentGift, ResidentGift, ResidentGift, ResidentGift, ResidentGift];
  /** 아무 때나 하는 말 */
  lines: readonly string[];
  /** 계절마다 하는 말 */
  seasonLines: Record<Season, string>;
  /** 비 오는 날 (겨울에는 눈) */
  wetLine: string;
  /** 하트 3 이상이면 가끔 */
  closeLines: readonly string[];
}

export const RESIDENTS: readonly ResidentDef[] = [
  {
    id: 'solip',
    name: '약초꾼 솔잎',
    requestKind: 'forage',
    outfit: {
      skin: 1,
      hair: 'long',
      hairColor: 'green',
      top: 'overalls',
      topColor: 'green',
      bottom: 'pants',
      bottomColor: 'brown',
      hat: 'straw',
      hatColor: 'straw',
    },
    gifts: [
      { itemId: 'wild_berry', quantity: 5 },
      { itemId: 'mushroom', quantity: 3 },
      { itemId: 'moss_bloom', quantity: 2 },
      { itemId: 'golden_mushroom', quantity: 1 },
      { itemId: 'ancient_reishi', quantity: 1 },
    ],
    lines: [
      '숲길을 걷다 보면 발밑에 좋은 게 많아요.',
      '버섯은 비 온 다음 날 더 잘 보여요.',
      '흙더미가 들썩이면 괭이로 살짝 파 보세요.',
    ],
    seasonLines: {
      spring: '봄 들꽃 냄새, 좋지 않아요?',
      summer: '여름 산딸기는 해가 잘 드는 덤불에 많아요.',
      autumn: '가을 숲은 솔방울 천지예요.',
      winter: '겨울에도 숲은 조용히 살아 있어요.',
    },
    wetLine: '비 맞은 이끼는 더 반짝여요.',
    closeLines: [
      '당신이랑 같이 숲에 가면 하나도 안 무서워요.',
      '제 비밀 채집 자리, 언젠가 알려 줄게요.',
    ],
  },
  {
    id: 'mulgyeol',
    name: '어부 물결',
    requestKind: 'fish',
    outfit: {
      skin: 3,
      hair: 'short',
      hairColor: 'black',
      top: 'jacket',
      topColor: 'navy',
      bottom: 'pants',
      bottomColor: 'slate',
      hat: 'beanie',
      hatColor: 'navy',
    },
    gifts: [
      { itemId: 'bait', quantity: 5 },
      { itemId: 'carp', quantity: 2 },
      { itemId: 'sea_bream', quantity: 2 },
      { itemId: 'golden_carp', quantity: 1 },
      { itemId: 'pearl', quantity: 1 },
    ],
    lines: [
      '찌가 쑥 들어가면 그때 감아요. 서두르면 놓쳐요.',
      '물고기도 좋아하는 시간이 있어요.',
      '미끼를 쓰면 확실히 덜 도망가요.',
    ],
    seasonLines: {
      spring: '봄 연못은 붕어가 신났어요.',
      summer: '여름 바다는 고등어 철이죠.',
      autumn: '가을엔 메기가 살이 올라요.',
      winter: '겨울 물은 차가워도 고기는 있어요.',
    },
    wetLine: '비 오는 날이 진짜 낚시하기 좋은 날이에요.',
    closeLines: ['당신 낚시 솜씨, 이제 제법인데요?', '다음엔 같이 선착장 끝까지 가 봐요.'],
  },
  {
    id: 'bori',
    name: '빵집 보리',
    requestKind: 'crop',
    outfit: {
      skin: 2,
      hair: 'bob',
      hairColor: 'blonde',
      top: 'sweater',
      topColor: 'white',
      bottom: 'skirt',
      bottomColor: 'brown',
      hat: 'none',
      hatColor: 'white',
    },
    gifts: [
      { itemId: 'baked_potato', quantity: 2 },
      { itemId: 'berry_jam', quantity: 1 },
      { itemId: 'pumpkin_soup', quantity: 1 },
      { itemId: 'star_flower', quantity: 1 },
      { itemId: 'fairy_dust', quantity: 1 },
    ],
    lines: [
      '갓 수확한 채소로 만든 빵이 제일 맛있어요.',
      '물은 매일 주는 게 제일 중요해요.',
      '오늘도 오븐이 따끈따끈해요.',
    ],
    seasonLines: {
      spring: '봄엔 딸기 빵이 잘 팔려요.',
      summer: '여름엔 옥수수 빵이죠!',
      autumn: '가을 호박으로 파이를 구울 거예요.',
      winter: '겨울엔 따뜻한 무 수프를 끓여요.',
    },
    wetLine: '비 오는 날엔 밭에 물 안 줘도 돼서 좋죠?',
    closeLines: ['당신 몫으로 빵 하나 남겨 뒀어요.', '같이 밭 구경 가도 돼요?'],
  },
  {
    id: 'morak',
    name: '식당 주인 모락',
    requestKind: 'food',
    outfit: {
      skin: 0,
      hair: 'curly',
      hairColor: 'red',
      top: 'tee',
      topColor: 'white',
      bottom: 'pants',
      bottomColor: 'gray',
      hat: 'cap',
      hatColor: 'white',
    },
    gifts: [
      { itemId: 'seaweed_soup', quantity: 2 },
      { itemId: 'grilled_fish', quantity: 2 },
      { itemId: 'mushroom_saute', quantity: 2 },
      { itemId: 'catfish_stew', quantity: 1 },
      { itemId: 'golden_lotus', quantity: 1 },
    ],
    lines: [
      '요리는 재료가 반이에요.',
      '화덕 앞에 서면 마음이 편해져요.',
      '배고프면 아무것도 못 해요. 꼭 챙겨 먹어요!',
    ],
    seasonLines: {
      spring: '봄나물 볶음, 생각만 해도 군침 돌아요.',
      summer: '여름엔 시원한 해초국이 최고죠.',
      autumn: '가을 버섯은 볶기만 해도 맛있어요.',
      winter: '겨울엔 뜨끈한 매운탕!',
    },
    wetLine: '비 오는 날엔 국물 요리가 잘 나가요.',
    closeLines: ['당신은 우리 식당 단골이에요.', '새 요리 맛보기, 당신한테 제일 먼저!'],
  },
];

export const residentById = (id: string | undefined) => RESIDENTS.find((r) => r.id === id);

/** 운영자 명령용: id 또는 이름 일부(예: 솔잎)로 주민 찾기. 여러 명이 맞으면 undefined */
export function findResident(query: string): ResidentDef | undefined {
  const q = query.trim();
  if (!q) return undefined;
  const exact = RESIDENTS.find((r) => r.id === q || r.name === q);
  if (exact) return exact;
  const hits = RESIDENTS.filter((r) => r.name.includes(q));
  return hits.length === 1 ? hits[0] : undefined;
}
export const residentOfKind = (kind: RequestKind) => RESIDENTS.find((r) => r.requestKind === kind);

/** 친밀도 */
export const TALK_POINTS = 10;
export const REQUEST_POINTS = 25;
export const POINTS_PER_HEART = 100;
/** 고르기 대화가 열리는 하트 (residentTalk.ts) */
export const CHAT_HEARTS: readonly number[] = [2, 4];
export const RESIDENT_MAX_HEARTS = 5;
/** 친밀도 점수 최대 (하트 5개) */
export const RESIDENT_MAX_POINTS = RESIDENT_MAX_HEARTS * POINTS_PER_HEART;
const MAX_POINTS = POINTS_PER_HEART * RESIDENT_MAX_HEARTS;

export interface ResidentBond {
  points: number;
  /** 마지막으로 말을 건 날 (requestDay, 매일 오전 6시) */
  talkDay: number;
  /** 선물을 받은 하트 수 */
  gifted: number;
  /** 끝낸 고르기 대화 (하트 2·4, residentTalk.ts). 없으면 아직 */
  chats?: number[];
}

export type ResidentBonds = Record<string, ResidentBond>;

export const residentHearts = (points: number) =>
  Math.min(RESIDENT_MAX_HEARTS, Math.floor(points / POINTS_PER_HEART));

export const emptyBond = (): ResidentBond => ({ points: 0, talkDay: -1, gifted: 0 });

/** 친밀도 더하기 (최대 하트까지) */
export function addPoints(b: ResidentBond | undefined, n: number): ResidentBond {
  const base = b ?? emptyBond();
  return { ...base, points: Math.min(MAX_POINTS, base.points + n) };
}

/** 아직 받지 않은 선물 (다음 하트 것) */
export function giftDue(def: ResidentDef, b: ResidentBond): ResidentGift | null {
  return b.gifted < residentHearts(b.points) ? (def.gifts[b.gifted] ?? null) : null;
}

/** 오늘 할 말 (날짜·친밀도로 정해짐: 같은 날 다시 걸면 같은 말) */
export function residentLine(
  def: ResidentDef,
  b: ResidentBond | undefined,
  day: number,
  season: Season,
  weather: Weather,
): string {
  const pool = [...def.lines, def.seasonLines[season]];
  if (weather === 'rain') pool.push(def.wetLine, def.wetLine);
  if (residentHearts(b?.points ?? 0) >= 3) pool.push(...def.closeLines);
  const i = Math.abs((day * 31 + def.id.length) % pool.length);
  return pool[i]!;
}

/** DB 값 → 사이 (모르는 주민·이상한 값은 버림) */
export function cleanResidentBonds(raw: unknown): ResidentBonds {
  const out: ResidentBonds = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!residentById(id) || !v || typeof v !== 'object') continue;
    const o = v as Partial<ResidentBond>;
    const int = (x: unknown, d: number) => (typeof x === 'number' && Number.isInteger(x) ? x : d);
    const points = Math.max(0, Math.min(MAX_POINTS, int(o.points, 0)));
    const chats = Array.isArray(o.chats)
      ? [...new Set(o.chats.filter((h): h is number => CHAT_HEARTS.includes(h as number)))]
      : [];
    out[id] = {
      points,
      talkDay: int(o.talkDay, -1),
      gifted: Math.max(0, Math.min(residentHearts(points), int(o.gifted, 0))),
      ...(chats.length ? { chats } : {}),
    };
  }
  return out;
}
