// 주민 부탁 (docs/GAME_DATA.md 18장): 실제 하루(매일 오전 6시, 한국 시간에 새로)마다 사람마다 3개.
// 마을 게시판에서 물건을 내면 골드·숙련도 XP,
// 3개를 다 들어주면 보너스. 지금 계절에 구할 수 있는 흔한 것만 부탁함 (희귀템·도구가 필요한 것·조건이 까다로운 물고기는 빼고)
import { renameItemId } from './saveData.ts';
import { MAP_IDS } from './constants.ts';
import { caveFloor } from './caveFloors.ts';
import { RECIPES } from './crafting.ts';
import { CROPS } from './data/crops.ts';
import { FISH } from './fishing.ts';
import type { Season } from './gameClock.ts';
import { GATHER_KINDS } from './gathering.ts';
import { itemById } from './items.ts';
import type { Skill } from './skills.ts';
import { mapInfo } from './world/collision.ts';

export const REQUESTS_PER_DAY = 3;
/** 새 부탁이 오는 시각: 한국 시간 오전 6시 */
export const REQUEST_RESET_HOUR = 6;
const KST_OFFSET_MS = 9 * 3_600_000;
const DAY_MS = 86_400_000;

/** 부탁 날짜 번호: 한국 시간 오전 6시마다 1씩 (실제 시각, 게임 시계와 관계없음) */
export const requestDay = (nowMs: number) =>
  Math.floor((nowMs + KST_OFFSET_MS - REQUEST_RESET_HOUR * 3_600_000) / DAY_MS);

/** 다음 새 부탁이 오는 시각 (ms) */
export const nextRequestReset = (nowMs: number) =>
  (requestDay(nowMs) + 1) * DAY_MS - KST_OFFSET_MS + REQUEST_RESET_HOUR * 3_600_000;
/** 하루 3개를 다 들어주면 */
export const REQUEST_BONUS_GOLD = 100;
/** 부탁 하나 = 맞는 숙련도 XP */
export const REQUEST_XP = 10;
/** 부탁할 아이템의 판매가 상한 (이보다 비싼 것은 부탁하지 않음) */
const MAX_PRICE = 150;

export type RequestKind = 'forage' | 'fish' | 'crop' | 'food' | 'repair';

/** 부탁하는 주민 (이름만, 종류마다 한 명) */
export const REQUESTERS: Record<RequestKind, string> = {
  forage: '약초꾼 솔잎',
  fish: '어부 물결',
  crop: '빵집 보리',
  food: '식당 주인 모락',
  repair: '등대지기 너울',
};

export const SKILL_OF: Record<RequestKind, Skill> = {
  forage: 'foraging',
  fish: 'fishing',
  crop: 'farming',
  food: 'cooking',
  // 등대 고칠 재료(나무·돌·광석)도 채집 숙련도
  repair: 'foraging',
};

export interface DailyRequest {
  itemId: string;
  quantity: number;
  /** 들어주면 받는 골드 */
  reward: number;
  kind: RequestKind;
  /** 부탁한 주민 */
  from: string;
  /** XP를 받는 숙련도 */
  skill: Skill;
}

/**
 * 닭·소·양을 기르는 사람에게만 하는 부탁: 보리 달걀, 모락 우유, 너울 양털
 * (오늘 들어줄 수 있는 것만 — residentNews.ts animalGoods). 그 종류의 부탁 차례에 이만큼 확률로 대신함
 */
export const ANIMAL_REQUESTS: Partial<Record<RequestKind, string>> = {
  crop: 'egg',
  food: 'milk',
  repair: 'wool',
};
export const ANIMAL_REQUEST_CHANCE = 0.4;

/** 이 계절에 부탁할 수 있는 아이템 (종류별) */
export function requestCandidates(season: Season): Record<RequestKind, string[]> {
  const cheap = (id: string) => (itemById(id)?.sellPrice ?? Infinity) < MAX_PRICE;
  // 밧줄을 걸어야 가는 동굴 아래층에만 있는 것은 부탁하지 않음
  const onMaps = (kind: string) =>
    MAP_IDS.some((m) => !caveFloor(m) && mapInfo(m).gather.some((g) => g.kind === kind));
  const forage = new Set<string>();
  for (const k of GATHER_KINDS) {
    // 도끼·곡괭이가 없는 사람도 들어줄 수 있게 손으로 줍는 것만
    if (k.tool || !onMaps(k.id)) continue;
    for (const d of k.drops)
      if ((d.chance ?? 1) >= 0.5 && (!d.seasons || d.seasons.includes(season)) && cheap(d.itemId))
        forage.add(d.itemId);
  }
  // 등대 고칠 재료: 도끼·곡괭이로 얻는 것 (나무·돌·광석)
  const repair = new Set<string>();
  for (const k of GATHER_KINDS) {
    if (!k.tool || !onMaps(k.id)) continue;
    for (const d of k.drops)
      if ((d.chance ?? 1) >= 0.5 && (!d.seasons || d.seasons.includes(season)) && cheap(d.itemId))
        repair.add(d.itemId);
  }
  const fish = FISH.filter(
    (f) =>
      !f.unlock && !f.rain && !f.night && (!f.seasons || f.seasons.includes(season)) && cheap(f.id),
  ).map((f) => f.id);
  const crop = CROPS.filter((c) => c.season === season && !c.rare && cheap(c.id)).map((c) => c.id);
  // 요리: 처음부터 만들 수 있는(Lv1) 요리 중 재료를 이번 계절에 다 구할 수 있는 것만
  const have = new Set([...forage, ...fish, ...crop]);
  const ok = (ing: { itemId?: string; tag?: string }) =>
    ing.itemId ? have.has(ing.itemId) : ing.tag?.startsWith('fish') ? fish.length > 0 : false;
  const food = RECIPES.filter(
    (r) => r.station === 'cook' && r.level <= 1 && r.options.some((opt) => opt.every(ok)),
  ).map((r) => r.output.itemId);
  return { forage: [...forage], fish, crop, food: [...new Set(food)], repair: [...repair] };
}

/** 문자열 → 32비트 씨앗 */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 같은 씨앗이면 같은 수열 (mulberry32) */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 이 사람의 오늘 부탁 3개 (캐릭터 id·게임 날짜로 정해짐 → 서버·화면이 같은 것을 계산).
 * 종류가 겹치지 않게 고르고, 개수는 판매가가 쌀수록 많이.
 * goods = 이 사람이 기르는 동물에게서 오늘 얻을 수 있는 것 (없으면 예전과 똑같은 목록)
 */
export function dailyRequests(
  characterId: string,
  day: number,
  season: Season,
  goods: readonly string[] = [],
): DailyRequest[] {
  const rand = rng(hash(`${characterId}:${day}`));
  const pool = requestCandidates(season);
  const kinds = (Object.keys(pool) as RequestKind[]).filter((k) => pool[k].length > 0);
  // 종류를 섞어서 앞에서부터 (종류가 모자라면 다시 처음부터)
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!];
  }
  const out: DailyRequest[] = [];
  /** 동물 부탁으로 바꾸기 전에 고른 것 (남은 부탁이 달라지지 않게) */
  const drawn: string[] = [];
  for (let n = 0; n < REQUESTS_PER_DAY && kinds.length; n++) {
    const kind = kinds[n % kinds.length]!;
    const choices = pool[kind].filter((id) => !drawn.includes(id));
    if (!choices.length) continue;
    let itemId = choices[Math.floor(rand() * choices.length)]!;
    drawn.push(itemId);
    const mine = ANIMAL_REQUESTS[kind];
    if (mine && goods.includes(mine)) {
      const roll = hash(`${characterId}:${day}:${mine}`) / 4294967296;
      if (roll < ANIMAL_REQUEST_CHANCE) itemId = mine;
    }
    const price = itemById(itemId)?.sellPrice ?? 10;
    const quantity = kind === 'food' ? 1 : Math.max(1, Math.min(8, Math.round(60 / price)));
    const reward = Math.round((price * quantity * 1.6 + 20) / 5) * 5;
    out.push({ itemId, quantity, reward, kind, from: REQUESTERS[kind], skill: SKILL_OF[kind] });
  }
  return out;
}

/**
 * 저장: 오늘(부탁 날짜)의 부탁 목록과 들어준 번호. 목록은 그날 처음 볼 때 정해서 저장
 * (하루 사이에 게임 계절이 바뀌어도 목록이 바뀌지 않게)
 */
export interface RequestProgress {
  day: number;
  list: DailyRequest[];
  done: number[];
}

const KINDS = Object.keys(REQUESTERS) as RequestKind[];

export function cleanRequestProgress(raw: unknown): RequestProgress {
  const empty: RequestProgress = { day: -1, list: [], done: [] };
  if (!raw || typeof raw !== 'object') return empty;
  const r = raw as Partial<RequestProgress>;
  const day = typeof r.day === 'number' && Number.isInteger(r.day) ? r.day : -1;
  const valid = (x: unknown): x is DailyRequest => {
    if (!x || typeof x !== 'object') return false;
    const o = x as Partial<DailyRequest>;
    return (
      !!itemById(o.itemId) &&
      Number.isInteger(o.quantity) &&
      o.quantity! > 0 &&
      Number.isInteger(o.reward) &&
      o.reward! > 0 &&
      KINDS.includes(o.kind as RequestKind)
    );
  };
  // 옛 아이템 id는 새 id로 (saveData.ts)
  const raws = (Array.isArray(r.list) ? r.list.slice(0, REQUESTS_PER_DAY) : []).map((x: unknown) =>
    x && typeof x === 'object' && typeof (x as DailyRequest).itemId === 'string'
      ? { ...(x as DailyRequest), itemId: renameItemId((x as DailyRequest).itemId) }
      : x,
  );
  const doneRaw = new Set(Array.isArray(r.done) ? r.done : []);
  // 원래 번호로 들어줬는지 보고 나서 걸러냄 (아이템이 없어진 부탁을 빼도 번호가 밀리지 않게)
  const kept = raws.flatMap((x, i) =>
    valid(x)
      ? [
          {
            req: { ...x, from: REQUESTERS[x.kind], skill: SKILL_OF[x.kind] },
            done: doneRaw.has(i),
          },
        ]
      : [],
  );
  // 목록이 없으면(예전 저장) 그날은 새로 정함
  if (!kept.length) return { ...empty, day: -1 };
  return {
    day,
    list: kept.map((k) => k.req),
    done: kept.flatMap((k, i) => (k.done ? [i] : [])),
  };
}
