// 오늘의 귀한 것 (docs/HOUSE_ECONOMY.md 4장, docs/GAME_DATA.md 10장).
// 한국 시간 오전 6시마다(부탁과 같은 리듬 — requestDay) 작물 1·물고기 1·채집물 1이 기준가 × 1.3~1.5.
// - 값은 오르기만 함 (기준가 아래로 팔리는 날 없음). 팔고 사는 양으로 움직이지 않음
// - 고르는 씨앗은 서버만 앎 (ServerState 'market-seed') → 클라이언트는 오늘 값과 내일 단서 하나만 받음
// - 사람마다 하루 웃돈 합 MARKET_BONUS_CAP까지 (넘는 것은 기준가)
// - 가게에서 파는 물건(buyPrice)·희귀 작물·비싼 것(150G 이상)은 고르지 않음 → 사서 되팔기 차익 없음
import { baseItemId, itemById } from './items.ts';
import { josa } from './josa.ts';
import { requestCandidates, requestDay, nextRequestReset } from './requests.ts';
import type { Season } from './gameClock.ts';

export type MarketKind = 'crop' | 'fish' | 'forage';
export const MARKET_KINDS: readonly MarketKind[] = ['crop', 'fish', 'forage'];

/** 사람마다 하루(한국 시간 06시~) 귀한 값으로 더 받는 골드 합 상한 */
export const MARKET_BONUS_CAP = 800;
/** 귀한 것 배수 (1.3·1.4·1.5 중 하나) */
export const MARKET_MULTS = [1.3, 1.4, 1.5] as const;
/** 같은 물건이 다시 귀해지기까지 (날) */
export const MARKET_REPEAT_DAYS = 14;
/**
 * 찜: 오늘의 귀한 것 셋 가운데 하나를 하루 한 번 골라 배수를 이만큼 더 (그날은 바꿀 수 없음).
 * 하루 웃돈 상한은 그대로라 벌이의 끝은 같고, 무엇을 거두러 갈지 고르는 재미만 더함
 */
export const MARKET_FAV_BONUS = 0.3;

/** 시세 날짜 번호: 한국 시간 오전 6시마다 1씩 (부탁과 같음) */
export const marketDay = requestDay;
/** 다음 시세가 바뀌는 시각 (ms) */
export const nextMarketChange = nextRequestReset;
/** 그 시세 날이 시작되는 시각 (ms, 한국 시간 06:00) — 그날 고를 때의 게임 계절을 정함 */
export const marketDayStart = (day: number) => day * 86_400_000 - 9 * 3_600_000 + 6 * 3_600_000;

export interface MarketPick {
  itemId: string;
  kind: MarketKind;
  /** 1.3 ~ 1.5 */
  mult: number;
}

/** 주민이 들려주는 까닭 (게시판 시세 탭·아침 알림) */
export const MARKET_TELLERS: Record<MarketKind, string> = {
  crop: '빵집 보리',
  fish: '어부 물결',
  forage: '약초꾼 솔잎',
};

const candidateCache = new Map<Season, Record<MarketKind, string[]>>();

/** 이 계절에 귀해질 수 있는 것 (부탁 후보와 같음: 손으로 구하고, 판매가 10~149G, 가게에서 안 파는 것) */
export function marketCandidates(season: Season): Record<MarketKind, string[]> {
  const hit = candidateCache.get(season);
  if (hit) return hit;
  const pool = requestCandidates(season);
  const sellable = (id: string) => {
    const item = itemById(id);
    return !!item?.sellPrice && item.sellPrice >= 10 && !item.buyPrice && !item.bound;
  };
  const out = {
    crop: pool.crop.filter(sellable),
    fish: pool.fish.filter(sellable),
    forage: pool.forage.filter(sellable),
  };
  candidateCache.set(season, out);
  return out;
}

/** 글 → 128비트 (cyrb128). 32비트 하나로 줄이면 공개된 시세 몇 날로 상태를 맞혀 앞날을 알 수 있음 */
function hash128(str: string): [number, number, number, number] {
  let h1 = 1779033703,
    h2 = 3144134277,
    h3 = 1013904242,
    h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/** 씨앗·날·종류로 정해지는 0~1 수열 (sfc32, 상태 128비트) */
function rng(key: string) {
  let [a, b, c, d] = hash128(key);
  const next = () => {
    a |= 0;
    b |= 0;
    c |= 0;
    d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  // 앞 몇 개는 버림 (씨앗이 비슷해도 수열이 갈리게)
  for (let i = 0; i < 12; i++) next();
  return next;
}

/** 그날 그 종류의 순서 (앞에서부터 고름) */
function order(seed: string, day: number, kind: MarketKind, ids: readonly string[]): string[] {
  const rand = rng(`${seed}:${day}:${kind}`);
  const out = [...ids].sort();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * 고르기를 시작한 날 (2026-11-01 06:00 KST — 처음 내보내는 날보다 앞). 이날부터 하루씩 차례로 따라오며 고름 →
 * 어느 날을 물어도 같은 답이고, 앞뒤 날이 같은 기록을 이어 씀 (서버는 날마다 한 번 계산해 둠).
 * 이보다 앞 날(테스트 시계 등)은 그날 앞 28일부터
 */
export const MARKET_START_DAY = marketDay(Date.UTC(2026, 9, 31, 21, 0));

/**
 * 그날의 귀한 것 셋. 씨앗·날·계절로 정해짐 (서버가 여러 번 불러도, 다시 켜도 같음).
 * 2주 안에 나온 것은 피하고, 다 나왔으면 가장 오래전 것
 * @param seasonOf 그날 시작(06시) 때의 게임 계절
 */
export function marketPicks(
  seed: string,
  day: number,
  seasonOf: (day: number) => Season,
): MarketPick[] {
  const last = new Map<string, number>();
  let picks: MarketPick[] = [];
  const from = day >= MARKET_START_DAY ? MARKET_START_DAY : day - MARKET_REPEAT_DAYS * 2;
  for (let d = from; d <= day; d++) {
    const pool = marketCandidates(seasonOf(d));
    picks = [];
    for (const kind of MARKET_KINDS) {
      const list = order(seed, d, kind, pool[kind]);
      if (!list.length) continue;
      const fresh = list.find((id) => d - (last.get(id) ?? -Infinity) >= MARKET_REPEAT_DAYS);
      // 모두 2주 안에 나왔으면 가장 오래전에 나온 것 (같으면 그날 순서대로)
      const itemId =
        fresh ??
        list.reduce((a, b) => ((last.get(b) ?? -Infinity) < (last.get(a) ?? -Infinity) ? b : a));
      last.set(itemId, d);
      const rand = rng(`${seed}:${d}:${kind}:mult`);
      const mult = MARKET_MULTS[Math.floor(rand() * MARKET_MULTS.length)]!;
      picks.push({ itemId, kind, mult });
    }
  }
  return picks;
}

/** 찜한 것 (도감 JSON Collection.marketFav — DB 바뀜 없음) */
export type MarketFav = {
  /** 시세 날 */
  day: number;
  itemId: string;
};

export function cleanMarketFav(raw: unknown): MarketFav | undefined {
  const r = raw as Partial<MarketFav> | null;
  if (!r || typeof r !== 'object' || !Number.isSafeInteger(r.day)) return undefined;
  return typeof r.itemId === 'string' && itemById(r.itemId)
    ? { day: r.day as number, itemId: r.itemId }
    : undefined;
}

/** 오늘 찜한 물건 (없으면 null) */
export const marketFavToday = (
  f: MarketFav | undefined,
  day: number,
  picks: readonly MarketPick[],
): string | null => (f?.day === day && picks.some((p) => p.itemId === f.itemId) ? f.itemId : null);

/** 이 물건을 찜할 수 없으면 이유 */
export function marketFavProblem(
  f: MarketFav | undefined,
  picks: readonly MarketPick[],
  itemId: unknown,
  day: number,
): string | null {
  if (!picks.some((p) => p.itemId === itemId)) return '오늘의 귀한 것만 찜할 수 있어요.';
  // 더 뒤 날의 기록이 있으면(운영자가 시계를 되돌림) 웃돈처럼 다시 열리지 않음
  // 오늘 찜한 것이 오늘의 귀한 것에 없으면(업데이트로 후보가 바뀜) 다시 고를 수 있음
  const stale = f?.day === day && !picks.some((p) => p.itemId === f.itemId);
  if (f && f.day >= day && !stale) return '오늘은 벌써 찜했어요. 내일 아침 6시에 새로 골라요.';
  return null;
}

/** 이 사람의 오늘 배수: 찜한 것은 MARKET_FAV_BONUS만큼 더 */
export const marketPicksFor = (
  picks: readonly MarketPick[],
  f: MarketFav | undefined,
  day: number,
): MarketPick[] => {
  const fav = marketFavToday(f, day, picks);
  return picks.map((p) =>
    p.itemId === fav ? { ...p, mult: Math.round((p.mult + MARKET_FAV_BONUS) * 100) / 100 } : p,
  );
};

/** 이 물건의 오늘 배수 (귀하지 않으면 1) */
export function marketMult(picks: readonly MarketPick[], itemId: string): number {
  const base = baseItemId(itemId);
  return picks.find((p) => p.itemId === base)?.mult ?? 1;
}

export interface MarketSale {
  /** 개당 값 (귀하면 기준가 × 배수, 내림) */
  unit: number;
  /** 받는 골드 = 기준가 × 개수 + 웃돈 */
  total: number;
  /** 기준가보다 더 받은 골드 (오늘 남은 웃돈까지) */
  bonus: number;
}

/** 귀한 개당 값: 기준가 × 배수 내림. 배수는 정수 비율로 (45 × 1.4 = 62.999…가 62가 되지 않게) */
export function marketUnit(baseUnit: number, mult: number): number {
  if (mult <= 1) return baseUnit;
  return Math.floor((baseUnit * Math.round(mult * 100)) / 100);
}

/**
 * 팔 때 받는 골드. 웃돈(귀한 값 − 기준가)은 오늘 남은 만큼까지 — 넘는 것은 기준가 (아래로는 안 내려감)
 * @param baseUnit 기준가 (숙련도 덤 포함, sellPriceFor)
 */
export function marketSale(
  baseUnit: number,
  quantity: number,
  mult: number,
  bonusLeft: number,
): MarketSale {
  const unit = marketUnit(baseUnit, mult);
  const bonus = Math.max(0, Math.min((unit - baseUnit) * quantity, bonusLeft));
  return { unit, total: baseUnit * quantity + bonus, bonus };
}

/** 저장: 오늘(시세 날) 받은 웃돈 합 */
export interface MarketBonus {
  day: number;
  bonus: number;
}

/**
 * 오늘 더 받을 수 있는 웃돈 (날이 바뀌면 다시 가득).
 * 저장된 날이 오늘보다 뒤면(운영자가 시계를 되돌림) 0 — 되돌아간 날에 상한이 다시 열려 그날 몫을 또 받지 않게
 */
export function marketBonusLeft(state: MarketBonus | undefined, day: number): number {
  if (state && state.day > day) return 0;
  const used = state && state.day === day ? state.bonus : 0;
  return Math.max(0, MARKET_BONUS_CAP - used);
}

/** 웃돈을 더한 뒤의 저장 값 */
export function addMarketBonus(
  state: MarketBonus | undefined,
  day: number,
  bonus: number,
): MarketBonus {
  // 더 뒤 날의 기록은 지우지 않음 (시계를 되돌렸을 때 — 그때는 웃돈이 0이라 여기 오지 않지만 혹시라도)
  if (state && state.day > day) return state;
  const used = state && state.day === day ? state.bonus : 0;
  return { day, bonus: used + bonus };
}

const pct = (mult: number) => `+${Math.round((mult - 1) * 100)}%`;
/** "+40%" */
export const marketPctText = pct;

/** 게시판 시세 탭: 주민이 들려주는 오늘 귀한 까닭 (날마다 말이 조금 바뀜) */
export function marketLine(p: MarketPick, day: number): string {
  const n = itemById(p.itemId)?.name ?? p.itemId;
  const lines: Record<MarketKind, string[]> = {
    crop: [
      `${n}${josa(n, '으로')} 새 빵을 구워 보려고요. 오늘은 넉넉히 사 둘게요!`,
      `손님들이 ${n} 빵만 찾아요. 오늘은 ${n}${josa(n, '이')} 귀해요.`,
    ],
    fish: [
      `항구에 ${n} 주문이 몰렸대요. 오늘은 값을 잘 쳐준대요.`,
      `오늘 저녁 잔치에 ${n}${josa(n, '이')} 꼭 있어야 한대요.`,
    ],
    forage: [
      `요즘 약초 차에 ${n}${josa(n, '을')} 넣는 게 유행이래요.`,
      `${n}${josa(n, '을')} 찾는 사람이 많아요. 숲에 가면 챙겨 와요.`,
    ],
  };
  const list = lines[p.kind];
  return list[Math.abs(day) % list.length]!;
}

/** 저녁 주민 대화: 내일 귀해질 자기 분야 물건 하나 (보리 작물·물결 물고기·솔잎 채집물) */
export function marketHintLine(p: MarketPick): string {
  const n = itemById(p.itemId)?.name ?? p.itemId;
  if (p.kind === 'crop') return `내일은 ${n} 빵을 구울 거예요. ${n}, 조금 남겨 두면 좋을걸요?`;
  if (p.kind === 'fish')
    return `내일 항구에서 ${n}${josa(n, '을')} 많이 찾을 것 같아요. 미리 낚아 둬요.`;
  return `바람 냄새를 보니 내일은 ${n}${josa(n, '이')} 귀할 것 같아요.`;
}

/** 아침 알림: "오늘의 귀한 것: 감자 +40% · 도미 +30% · 숲버섯 +50% ✦ 게시판 시세 탭" */
export function marketNotice(picks: readonly MarketPick[]): string | null {
  if (!picks.length) return null;
  const list = picks.map((p) => `${itemById(p.itemId)?.name ?? p.itemId} ${pct(p.mult)}`);
  return `오늘의 귀한 것: ${list.join(' · ')} ✦ 마을 상점·출하함에서 더 받아요 (게시판 "시세" 탭에서 하나를 찜하면 +${Math.round(MARKET_FAV_BONUS * 100)}%)`;
}

/** 저녁 단서를 말하는 때: 한국 시간 18시부터 다음 06시 전까지 */
export function marketEvening(nowMs: number): boolean {
  const kstHour = new Date(nowMs + 9 * 3_600_000).getUTCHours();
  return kstHour >= 18 || kstHour < 6;
}
