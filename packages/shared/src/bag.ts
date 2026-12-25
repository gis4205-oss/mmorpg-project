// 가방 확장 (docs/GAME_DATA.md 10장): 24칸 → 36칸.
// 1단계: 숙련도 합계가 8·12·16이 되면 "가방 확장권"을 받음 → 쓰면 +2칸 (30칸까지)
// 2단계: 확장권을 다 쓴 뒤 잡화점 주인의 특수 의뢰 3개 → 하나 끝낼 때마다 +2칸 (36칸까지)
import { renameItemId } from './saveData.ts';
import { josa } from './josa.ts';
import { countAny, removeAny } from './social.ts';
import { TOOLBAR_SIZE, baseItemId, itemById, type Inventory } from './items.ts';
import { SKILLS, levelOf, type SkillXp } from './skills.ts';

export const BAG_BASE = 24;
export const BAG_MAX = 36;
/** 확장권·의뢰 하나가 늘려 주는 칸 수 */
export const BAG_STEP = 2;
export const BAG_TICKET_ID = 'bag_ticket';
/** 이 숙련도 합계가 되면 확장권 1장 */
export const BAG_TICKET_LEVELS = [8, 12, 16] as const;
/** 확장권으로 늘릴 수 있는 끝 (24 + 3 × 2) */
export const BAG_TICKET_MAX = BAG_BASE + BAG_TICKET_LEVELS.length * BAG_STEP;

export interface BagQuest {
  id: string;
  name: string;
  /** 의뢰를 받을 수 있는 숙련도 합계 */
  minTotal: number;
  /** 내야 하는 것 (여러 번에 나눠 낼 수 있음) */
  goals: { itemId: string; quantity: number }[];
  /** 잡화점 주인의 부탁 */
  story: string;
}

export const BAG_QUESTS: readonly BagQuest[] = [
  {
    id: 'sturdy_strap',
    name: '튼튼한 끈',
    minTotal: 18,
    goals: [
      { itemId: 'wood', quantity: 60 },
      { itemId: 'pinecone', quantity: 20 },
      { itemId: 'wild_berry', quantity: 20 },
    ],
    story: '가방 끈을 새로 엮어 줄게요. 나무와 솔방울, 물들일 산딸기가 필요해요.',
  },
  {
    id: 'copper_buckle',
    name: '구리 버클',
    minTotal: 22,
    goals: [
      { itemId: 'copper_ore', quantity: 30 },
      { itemId: 'old_wood', quantity: 10 },
      { itemId: 'grilled_fish', quantity: 5 },
    ],
    story: '구리로 버클을 달면 더 많이 넣을 수 있어요. 대장장이 몫으로 생선구이도 부탁해요.',
  },
  {
    id: 'masters_bag',
    name: '장인의 가방',
    minTotal: 26,
    goals: [
      { itemId: 'moss_bloom', quantity: 10 },
      { itemId: 'golden_carp', quantity: 1 },
      { itemId: 'pumpkin_soup', quantity: 3 },
    ],
    story: '마지막이에요. 이끼꽃 염료와 행운의 금빛잉어, 그리고 밤샘 작업할 호박수프!',
  },
];

/** 가방 확장 진행 (캐릭터에 저장) */
export interface BagState {
  /** 지금 가방 칸 수 */
  size: number;
  /** 지금까지 받은 확장권 수 (다시 주지 않게) */
  tickets: number;
  /** 끝낸 특수 의뢰 수 (BAG_QUESTS 순서대로) */
  questsDone: number;
  /** 지금 의뢰에 낸 개수 (itemId → 개수) */
  progress: Record<string, number>;
}

export const emptyBag = (): BagState => ({
  size: BAG_BASE,
  tickets: 0,
  questsDone: 0,
  progress: {},
});

/** 숙련도 4종 레벨 합계 (처음 4, 최대 40) */
export const totalLevel = (xp: SkillXp) => SKILLS.reduce((n, s) => n + levelOf(xp[s]), 0);

/** 이 합계까지 받아야 하는 확장권 수 */
export const ticketsEarned = (total: number) =>
  BAG_TICKET_LEVELS.filter((lv) => total >= lv).length;

/** 다음 확장권을 받는 합계 (다 받았으면 null) */
export const nextTicketLevel = (tickets: number): number | null =>
  BAG_TICKET_LEVELS[tickets] ?? null;

/** 확장권을 쓸 수 없는 이유 (쓸 수 있으면 null) */
export function ticketProblem(bag: BagState): string | null {
  if (bag.size >= BAG_TICKET_MAX)
    return '확장권으로는 더 넓힐 수 없어요. 마을 상점 옷가게 주인의 특수 의뢰를 확인해 보세요.';
  return null;
}

/** 지금 받을 수 있는 특수 의뢰 (없으면 이유) */
export function currentQuest(
  bag: BagState,
  xp: SkillXp,
): { quest: BagQuest; locked: string | null } | { quest: null; locked: string } {
  if (bag.size < BAG_TICKET_MAX)
    return { quest: null, locked: '가방 확장권을 모두 쓴 뒤에 특수 의뢰를 받을 수 있어요.' };
  const quest = BAG_QUESTS[bag.questsDone];
  if (!quest) return { quest: null, locked: '가방을 끝까지 넓혔어요!' };
  const total = totalLevel(xp);
  return {
    quest,
    locked: total < quest.minTotal ? `숙련도 합계 ${quest.minTotal}부터 (지금 ${total})` : null,
  };
}

/** 의뢰 목표 하나에 더 내야 하는 개수 */
export const questRemaining = (quest: BagQuest, bag: BagState, itemId: string) => {
  const goal = quest.goals.find((g) => g.itemId === itemId);
  return goal ? Math.max(0, goal.quantity - (bag.progress[itemId] ?? 0)) : 0;
};

export const questComplete = (quest: BagQuest, bag: BagState) =>
  quest.goals.every((g) => (bag.progress[g.itemId] ?? 0) >= g.quantity);

export type QuestGiveResult =
  | { ok: true; inventory: Inventory; changed: number[]; given: number; bag: BagState }
  | { ok: false; reason: string };

/** 가진 만큼(남은 만큼까지) 내기. 의뢰를 끝내면 칸이 늘어남 (bag.size) */
export function giveToQuest(
  bag: BagState,
  xp: SkillXp,
  inv: Inventory,
  itemId: string,
): QuestGiveResult {
  const cur = currentQuest(bag, xp);
  if (!cur.quest || cur.locked) return { ok: false, reason: cur.locked ?? '' };
  const need = questRemaining(cur.quest, bag, itemId);
  if (need <= 0) return { ok: false, reason: '이미 다 냈어요.' };
  const given = Math.min(need, countAny(inv, itemId));
  if (given <= 0)
    return {
      ok: false,
      reason: `${itemById(itemId)?.name ?? itemId}${josa(itemById(itemId)?.name ?? itemId, '이')} 가방에 없어요.`,
    };
  const r = removeAny(inv, itemId, given);
  let next: BagState = {
    ...bag,
    progress: { ...bag.progress, [itemId]: (bag.progress[itemId] ?? 0) + given },
  };
  let inventory = r.inventory;
  if (questComplete(cur.quest, next)) {
    const w = widen(inventory, { ...next, questsDone: next.questsDone + 1, progress: {} });
    inventory = w.inventory;
    next = w.bag;
  }
  return { ok: true, inventory, changed: r.changed, given, bag: next };
}

/** 가방을 BAG_STEP칸 넓힘 (빈 칸을 뒤에 붙임) */
export function widen(inv: Inventory, bag: BagState): { inventory: Inventory; bag: BagState } {
  const size = Math.min(BAG_MAX, bag.size + BAG_STEP);
  const inventory = [...inv];
  while (inventory.length < size) inventory.push(null);
  return { inventory, bag: { ...bag, size } };
}

/** DB에서 읽은 진행 정리 */
export function cleanBag(raw: Partial<BagState> | null | undefined): BagState {
  const size = Number.isInteger(raw?.size) ? raw!.size! : BAG_BASE;
  const progress: Record<string, number> = {};
  if (raw?.progress && typeof raw.progress === 'object')
    for (const [old, v] of Object.entries(raw.progress)) {
      const k = renameItemId(old);
      if (itemById(k) && Number.isInteger(v) && v > 0) progress[k] = (progress[k] ?? 0) + v;
    }
  return {
    size: Math.max(BAG_BASE, Math.min(BAG_MAX, size)),
    tickets: Math.max(0, Math.min(BAG_TICKET_LEVELS.length, raw?.tickets ?? 0)),
    questsDone: Math.max(0, Math.min(BAG_QUESTS.length, raw?.questsDone ?? 0)),
    progress,
  };
}

// ── 가방 정리 (툴바 칸은 그대로) ──

/** 정리 순서: 도구 → 씨앗 → 작물 → 채집물 → 물고기 → 곤충 → 요리 → 제작품 → 꾸미기 → 그 밖 */
const SORT_KINDS = [
  'tool',
  'seed',
  'crop',
  'forage',
  'fish',
  'bug',
  'food',
  'craft',
  'decor',
  'ticket',
];

/**
 * 툴바(앞 TOOLBAR_SIZE칸)는 자리 그대로 두고(같은 물건이 가방에 있으면 그 칸을 묶음 최대까지 채움)
 * 나머지 가방 칸을 정리: 같은 물건은 한 칸에 모으고(최대 묶음까지)
 * 종류 → 이름 순으로 앞에서부터 채움. 빈 칸은 뒤로. 물건 수는 그대로
 */
export function sortBag(inv: Inventory, toolbar = TOOLBAR_SIZE): Inventory {
  const counts = new Map<string, number>();
  for (const s of inv.slice(toolbar))
    if (s) counts.set(s.itemId, (counts.get(s.itemId) ?? 0) + s.quantity);
  // 툴바에 같은 물건이 있으면 가방 것으로 먼저 채움 (칸 자리·물건은 그대로, 개수만 늘어남)
  const head = inv.slice(0, toolbar).map((s) => {
    const left = s ? (counts.get(s.itemId) ?? 0) : 0;
    if (!s || left === 0) return s;
    const add = Math.min(left, (itemById(s.itemId)?.stack ?? 1) - s.quantity);
    if (add <= 0) return s;
    counts.set(s.itemId, left - add);
    return { ...s, quantity: s.quantity + add };
  });
  const kindRank = (id: string) => {
    const i = SORT_KINDS.indexOf(itemById(id)?.kind ?? '');
    return i < 0 ? SORT_KINDS.length : i;
  };
  // 반짝 작물은 보통 바로 다음 칸에 (이름 앞의 "반짝"으로 따로 모이지 않게)
  const nameOf = (id: string) => itemById(baseItemId(id))?.name ?? id;
  const ids = [...counts.keys()].sort(
    (a, b) => kindRank(a) - kindRank(b) || nameOf(a).localeCompare(nameOf(b)) || a.localeCompare(b),
  );
  const tail: Inventory = [];
  for (const id of ids) {
    let left = counts.get(id)!;
    if (left <= 0) continue;
    const max = itemById(id)?.stack ?? 1;
    while (left > 0) {
      const q = Math.min(max, left);
      tail.push({ itemId: id, quantity: q });
      left -= q;
    }
  }
  const size = inv.length - toolbar;
  while (tail.length < size) tail.push(null);
  return [...head, ...tail.slice(0, size)];
}
