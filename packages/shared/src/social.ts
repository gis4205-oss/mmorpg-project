// 소셜 규칙: 채팅(길이·도배·금칙어), 이모트, 1:1 거래·선물 교환. 서버가 판정하고 클라이언트는 같은 규칙으로 미리 보여 줌
import { VIEW_HEIGHT, VIEW_WIDTH } from './constants.ts';
import { josa } from './josa.ts';
import { addItem, itemById, type Inventory } from './items.ts';

// ── 채팅 ────────────────────────────────────────────────

export const CHAT_CHANNELS = ['near', 'all', 'whisper'] as const;
export type ChatChannel = (typeof CHAT_CHANNELS)[number];
export const isChatChannel = (v: unknown): v is ChatChannel =>
  CHAT_CHANNELS.includes(v as ChatChannel);

export const CHAT_MAX_LENGTH = 100;
/** 근처 채팅이 닿는 거리 = 기준 화면 크기 (내 화면 안에 보이는 사람) */
export const NEAR_RANGE_X = VIEW_WIDTH / 2;
export const NEAR_RANGE_Y = VIEW_HEIGHT / 2;

export const isNear = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) <= NEAR_RANGE_X && Math.abs(a.y - b.y) <= NEAR_RANGE_Y;

/** 제어 문자·보이지 않는 문자 (글자 폭 0, 글자 방향 바꾸기 등) */
const isHidden = (c: number) =>
  c < 32 || c === 127 || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e);

/**
 * 글자(코드 포인트) 단위로 n자까지 — UTF-16으로 자르면 이모지 반쪽(짝 잃은 서로게이트)이 남아
 * PostgreSQL jsonb 저장이 통째로 실패함. 짝 잃은 서로게이트는 버림
 */
export function takeChars(text: string, n: number): string {
  return [...text]
    .filter((ch) => {
      const c = ch.charCodeAt(0);
      return ch.length === 2 || c < 0xd800 || c > 0xdfff;
    })
    .slice(0, n)
    .join('');
}

/** 앞뒤 공백·제어 문자를 없애고 공백을 하나로, 길이 제한. 빈 문자열이면 보내지 않음 */
export function cleanChat(text: string): string {
  const visible = [...text].map((ch) => (isHidden(ch.codePointAt(0)!) ? ' ' : ch)).join('');
  return visible
    .replace(/[ \t\n\r\f\v]+/g, ' ')
    .trim()
    .slice(0, CHAT_MAX_LENGTH);
}

/**
 * 간단한 금칙어 (프로토타입). 글자 사이에 공백·기호를 끼워 넣어도 걸러짐.
 * 걸린 부분은 같은 길이의 *로 바꿈 (메시지는 그대로 보냄)
 */
const BAD_WORDS = [
  '시발',
  '씨발',
  'ㅅㅂ',
  '병신',
  'ㅂㅅ',
  '개새끼',
  '좆',
  '존나',
  'fuck',
  'shit',
  'bitch',
];
const SEPARATORS = '[\\s.,_\\-~!@#$%^&*0-9]*';
const BAD_PATTERNS = BAD_WORDS.map(
  (w) =>
    new RegExp(
      [...w].map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(SEPARATORS),
      'gi',
    ),
);

export function filterBadWords(text: string): string {
  let out = text;
  for (const re of BAD_PATTERNS) out = out.replace(re, (m) => '*'.repeat(m.length));
  return out;
}

/**
 * 도배 방지: windowMs 동안 max개까지. 같은 말을 연달아 sameMax번 넘게 보내도 막음.
 * 서버가 플레이어마다 하나씩 가짐 (시간은 밖에서 넘겨서 테스트하기 쉽게)
 */
export class ChatLimiter {
  private sent: number[] = [];
  private last = '';
  private repeats = 0;
  // shared는 Node가 타입만 지우고 바로 실행하기도 해서 생성자 매개변수 속성을 쓰지 않음
  private readonly max: number;
  private readonly windowMs: number;
  private readonly sameMax: number;

  constructor(max = 5, windowMs = 5000, sameMax = 3) {
    this.max = max;
    this.windowMs = windowMs;
    this.sameMax = sameMax;
  }

  /** 마지막으로 보낸 시각 (없으면 0) — 서버가 오래 안 쓴 것을 정리할 때 */
  get lastSent(): number {
    return this.sent.at(-1) ?? 0;
  }

  /** 보내도 되면 null, 아니면 이유 */
  check(text: string, now: number): string | null {
    this.sent = this.sent.filter((t) => now - t < this.windowMs);
    if (this.sent.length >= this.max) return '채팅이 너무 빨라요. 잠시 뒤에 보내 주세요.';
    const same = text === this.last;
    if (same && this.repeats >= this.sameMax) return '같은 말을 너무 여러 번 보냈어요.';
    this.sent.push(now);
    this.repeats = same ? this.repeats + 1 : 1;
    this.last = text;
    return null;
  }
}

// ── 이모트 ──────────────────────────────────────────────

/** 이모트 6종. icon = emotes.png 프레임 번호 */
export const EMOTES = [
  { id: 'wave', name: '손 흔들기', key: '👋' },
  { id: 'heart', name: '하트', key: '❤' },
  { id: 'laugh', name: '웃음', key: '😄' },
  { id: 'surprise', name: '놀람', key: '!' },
  { id: 'sad', name: '슬픔', key: '…' },
  { id: 'music', name: '콧노래', key: '♪' },
] as const;
export type EmoteId = (typeof EMOTES)[number]['id'];
export const emoteIndex = (id: unknown) => EMOTES.findIndex((e) => e.id === id);
/** 이모트를 연달아 쓰는 간격 */
export const EMOTE_COOLDOWN_MS = 1000;

// ── 거래·선물 ───────────────────────────────────────────

/** 거래·선물이 되는 거리 (칸) */
export const TRADE_RANGE = 4;
/** 한 번에 올릴 수 있는 아이템 종류 수 */
export const TRADE_MAX_ITEMS = 8;
/** 거래 신청이 사라지기까지 */
export const TRADE_INVITE_MS = 30_000;

export interface OfferItem {
  itemId: string;
  quantity: number;
}

/** 한쪽이 내놓는 것. 칸이 아니라 "아이템 id + 개수"로 기억 → 거래 중 칸을 옮겨도 상관없음 */
export interface TradeOffer {
  items: OfferItem[];
  gold: number;
}

export const emptyOffer = (): TradeOffer => ({ items: [], gold: 0 });

/** 인벤토리 전체에서 이 아이템 개수 */
export function countItem(inv: Inventory, itemId: string): number {
  return inv.reduce((n, s) => n + (s?.itemId === itemId ? s.quantity : 0), 0);
}

/** 여러 칸에 걸쳐 itemId를 quantity개 빼기 (뒤 칸부터). 모자라면 아무것도 바꾸지 않음 */
export function removeItem(
  inv: Inventory,
  itemId: string,
  quantity: number,
): { ok: boolean; inventory: Inventory; changed: number[] } {
  if (quantity <= 0 || countItem(inv, itemId) < quantity) {
    return { ok: false, inventory: inv, changed: [] };
  }
  const next = inv.map((s) => (s ? { ...s } : null));
  const changed: number[] = [];
  let left = quantity;
  for (let i = next.length - 1; i >= 0 && left > 0; i--) {
    const s = next[i];
    if (s?.itemId !== itemId) continue;
    const take = Math.min(left, s.quantity);
    s.quantity -= take;
    left -= take;
    if (s.quantity === 0) next[i] = null;
    changed.push(i);
  }
  return { ok: true, inventory: next, changed };
}

/** 올린 내용이 말이 되는지 (아이템 종류·개수, 같은 아이템 중복 없음). 가진 양은 따로 확인 */
export function validOffer(v: unknown): v is TradeOffer {
  if (typeof v !== 'object' || v === null) return false;
  const { items, gold } = v as Partial<TradeOffer>;
  if (!Number.isSafeInteger(gold) || gold! < 0) return false;
  if (!Array.isArray(items) || items.length > TRADE_MAX_ITEMS) return false;
  const seen = new Set<string>();
  for (const it of items as unknown[]) {
    const { itemId, quantity } = (it ?? {}) as Partial<OfferItem>;
    if (typeof itemId !== 'string' || !itemById(itemId) || seen.has(itemId)) return false;
    // 귀속 물건·도구는 못 줌 (선물·편지와 같음 — 레벨로 막힌 구리·철 도구를 넘기지 못하게)
    const def = itemById(itemId)!;
    if (def.bound || def.kind === 'tool') return false;
    if (!Number.isSafeInteger(quantity) || quantity! < 1) return false;
    seen.add(itemId);
  }
  return true;
}

/** 지금 인벤토리·골드로 이 내용을 낼 수 있는지 */
export function canAfford(inv: Inventory, gold: number, offer: TradeOffer): string | null {
  if (offer.gold > gold) return '골드가 모자라요.';
  for (const it of offer.items) {
    if (countItem(inv, it.itemId) < it.quantity) {
      return `${itemById(it.itemId)?.name ?? it.itemId}${josa(itemById(it.itemId)?.name ?? it.itemId, '이')} 모자라요.`;
    }
  }
  return null;
}

export interface Party {
  inventory: Inventory;
  gold: number;
}

export type ExchangeResult =
  | { ok: true; a: Party; b: Party; changedA: number[]; changedB: number[] }
  | { ok: false; reason: string; who?: 'a' | 'b' };

/**
 * 양쪽이 내놓은 것을 한 번에 교환 (선물 = 받는 쪽이 아무것도 안 내는 교환).
 * 먼저 양쪽에서 빼고 → 상대에게 넣음. 하나라도 안 되면 아무것도 바꾸지 않음 (all-or-nothing).
 * 입력은 바꾸지 않고 새 값을 돌려줌.
 */
export function exchange(
  a: Party,
  offerA: TradeOffer,
  b: Party,
  offerB: TradeOffer,
): ExchangeResult {
  const shortA = canAfford(a.inventory, a.gold, offerA);
  if (shortA) return { ok: false, reason: shortA, who: 'a' };
  const shortB = canAfford(b.inventory, b.gold, offerB);
  if (shortB) return { ok: false, reason: shortB, who: 'b' };

  let invA = a.inventory;
  let invB = b.inventory;
  const changedA: number[] = [];
  const changedB: number[] = [];
  for (const it of offerA.items) {
    const r = removeItem(invA, it.itemId, it.quantity);
    invA = r.inventory;
    changedA.push(...r.changed);
  }
  for (const it of offerB.items) {
    const r = removeItem(invB, it.itemId, it.quantity);
    invB = r.inventory;
    changedB.push(...r.changed);
  }
  for (const it of offerA.items) {
    const r = addItem(invB, it.itemId, it.quantity);
    if (!r.ok) return { ok: false, reason: '받는 쪽 가방에 자리가 없어요.', who: 'b' };
    invB = r.inventory;
    changedB.push(...r.changed);
  }
  for (const it of offerB.items) {
    const r = addItem(invA, it.itemId, it.quantity);
    if (!r.ok) return { ok: false, reason: '받는 쪽 가방에 자리가 없어요.', who: 'a' };
    invA = r.inventory;
    changedA.push(...r.changed);
  }
  return {
    ok: true,
    a: { inventory: invA, gold: a.gold - offerA.gold + offerB.gold },
    b: { inventory: invB, gold: b.gold - offerB.gold + offerA.gold },
    changedA: [...new Set(changedA)],
    changedB: [...new Set(changedB)],
  };
}

/** 로그·알림용 한 줄: "감자 ×3, 100G" */
export function describeOffer(o: TradeOffer): string {
  const parts = o.items.map((it) => `${itemById(it.itemId)?.name ?? it.itemId} ×${it.quantity}`);
  if (o.gold > 0) parts.push(`${o.gold}G`);
  return parts.length > 0 ? parts.join(', ') : '없음';
}

// ── 차단·신고 ──

/** 신고 사유 길이 */
export const REPORT_REASON_MAX = 200;
/** 같은 사람을 다시 신고하려면 이만큼 기다림 */
export const REPORT_GAP_MS = 10 * 60_000;
/** 차단할 수 있는 사람 수 */
export const BLOCK_MAX = 100;

/** 신고 사유 정리: 한 줄, 길이 제한 (욕설도 그대로 남겨야 운영자가 보니 가리지 않음) */
export function cleanReportReason(text: unknown): string {
  if (typeof text !== 'string') return '';
  return cleanChat(text.slice(0, REPORT_REASON_MAX * 2)).slice(0, REPORT_REASON_MAX);
}
