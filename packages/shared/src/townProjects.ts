// 마을 의뢰 (공동 목표) 규칙. 서버가 판정하고 클라이언트는 게시판 표시에 같은 함수를 씀
import data from '../data/town_projects.json' with { type: 'json' };
import { cropsForSeason } from './data/crops.ts';
import type { Season } from './gameClock.ts';
import { baseItemId, itemById, type ItemDef } from './items.ts';
import { seasonOfDay } from './weather.ts';

export interface ProjectGoal {
  /** 이 아이템만 */
  itemId?: string;
  /** 이 종류 아무거나 (crop, fish) */
  kind?: string;
  label: string;
  amount: number;
}

export interface TownProjectDef {
  id: string;
  name: string;
  description: string;
  /** 달성하면 켜지는 해금 이름 (market, bridge, …) */
  unlock: string;
  unlockText: string;
  goals: ProjectGoal[];
}

export const TOWN_PROJECTS: readonly TownProjectDef[] = data.projects as TownProjectDef[];

/** 기여 보상: 판매가의 120% (팔기보다 조금 더 이득) */
export const CONTRIBUTE_REWARD_RATE = 1.2;

/** 떠돌이 상인 (장터 해금 후 주말): 이번 계절 씨앗 할인율 */
export const MERCHANT_PRICE_RATE = 0.8;

/** 의뢰 달성 감사 선물 (기여한 모두에게 편지로): 기여 순위 1·2·3등, 그 밖 */
export const PROJECT_THANKS_GOLD = [300, 200, 150] as const;
export const PROJECT_THANKS_BASE = 100;
export const projectThanksGold = (rank: number) => PROJECT_THANKS_GOLD[rank] ?? PROJECT_THANKS_BASE;

/** 감사 선물 받을 사람: 기여한 사람 모두, 많이 낸 순서 (같으면 이름순) */
export function projectThanksList<T extends { name: string; amount: number }>(players: T[]): T[] {
  return players
    .filter((p) => p.amount > 0)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
}

/** 게임 날짜(계절 안 1~28일)가 주말(매주 6·7일째)인지 */
export const isWeekend = (dayOfSeason: number) => {
  const w = ((dayOfSeason - 1) % 7) + 1;
  return w === 6 || w === 7;
};

/** 이 아이템이 이 목표에 맞는지 */
export function goalAccepts(goal: ProjectGoal, item: ItemDef | undefined): boolean {
  if (!item) return false;
  if (goal.itemId) return goal.itemId === baseItemId(item.id);
  // 귀속 물건(새해 떡국 등)은 "아무거나" 목표에 못 냄 (보상 골드로 바뀌지 않게)
  return !!goal.kind && goal.kind === item.kind && !item.bound;
}

/** 목표를 채울 수 있는 아이템이 게임에 있는지 */
export const goalAvailable = (goal: ProjectGoal) =>
  goal.itemId
    ? !!itemById(goal.itemId)
    : goal.kind === 'crop' || goal.kind === 'fish' || goal.kind === 'food';

export function projectDone(def: TownProjectDef, progress: number[] | undefined): boolean {
  return def.goals.every((g, i) => (progress?.[i] ?? 0) >= g.amount);
}

/** 지금 진행 중인 의뢰 = 순서대로 처음으로 끝나지 않은 것 (모두 끝났으면 undefined) */
export function activeProject(
  defs: readonly TownProjectDef[],
  completed: ReadonlySet<string>,
): TownProjectDef | undefined {
  return defs.find((d) => !completed.has(d.id));
}

export interface ContributionPlan {
  goalIndex: number;
  /** 실제로 받는 양 (남은 양까지만) */
  accepted: number;
  /** 받는 골드 */
  reward: number;
}

/** 기여 보상의 바탕 값: 반짝 작물을 내도 보통 값으로 */
export const contributePrice = (itemId: string) => itemById(baseItemId(itemId))?.sellPrice ?? 0;

/**
 * 이 아이템 quantity개를 기여하면 어떻게 되는지.
 * 맞는 목표가 없거나 이미 다 찼으면 null. 남은 양보다 많이 내면 남은 양만 받음.
 */
export function planContribution(
  def: TownProjectDef,
  progress: number[] | undefined,
  itemId: string,
  quantity: number,
): ContributionPlan | null {
  const item = itemById(itemId);
  for (let i = 0; i < def.goals.length; i++) {
    const goal = def.goals[i]!;
    if (!goalAccepts(goal, item)) continue;
    const left = goal.amount - (progress?.[i] ?? 0);
    if (left <= 0) continue;
    const accepted = Math.min(left, quantity);
    if (accepted <= 0) return null;
    return {
      goalIndex: i,
      accepted,
      reward: Math.floor(contributePrice(itemId) * accepted * CONTRIBUTE_REWARD_RATE),
    };
  }
  return null;
}

/** 개발 서버에서 목표량을 줄여 시험할 때 (scale 0.01 → 300개가 3개) */
export function scaleProjects(defs: readonly TownProjectDef[], scale: number): TownProjectDef[] {
  return defs.map((d) => ({
    ...d,
    goals: d.goals.map((g) => ({ ...g, amount: Math.max(1, Math.round(g.amount * scale)) })),
  }));
}

// ── 주민들의 손길: 사람이 적은 마을에서도 의뢰가 끝나게 주민들이 날마다 조금씩 보탬 (docs/GAME_DATA.md 11장) ──

/** 고정 의뢰: 열린 뒤 게임 하루마다 목표의 이만큼 */
export const RESIDENT_HELP_DAILY = 0.01;
/** 이번 주 목표: 주 첫날 뒤 게임 하루마다 */
export const RESIDENT_HELP_WEEKLY = 0.1;
/** 주민들이 보태는 몫의 끝 (나머지는 사람들이) */
export const RESIDENT_HELP_MAX = 0.7;
export const RESIDENT_HELP_TEXT = '주민들도 날마다 조금씩 보태요.';

/** 열린 지 days일 된 의뢰에 주민들이 보탠 양 (목표마다, 내림) */
export function residentHelp(def: TownProjectDef, days: number): number[] {
  const daily = weeklyWeek(def.id) === null ? RESIDENT_HELP_DAILY : RESIDENT_HELP_WEEKLY;
  const share = Math.min(RESIDENT_HELP_MAX, daily * Math.max(0, Math.floor(days)));
  // 0.07 × 100 = 7.000000000000001 같은 소수 오차에 걸리지 않게 아주 조금 더해 내림
  return def.goals.map((g) => Math.floor(g.amount * share + 1e-6));
}

// ── 이번 주 마을 목표 (고정 의뢰 4개를 다 끝낸 뒤, 게임 7일마다 새로) ──

/** 한 주 = 게임 7일 (계절 28일 = 4주, 계절 첫날이 주의 첫날) */
export const WEEK_DAYS = 7;
export const WEEKLY_PREFIX = 'week-';
export const weekOfDay = (absoluteDay: number) => Math.floor(absoluteDay / WEEK_DAYS);
/** 이번 주가 끝날 때까지 남은 날 (오늘 포함, 1~7) */
export const weekDaysLeft = (absoluteDay: number) => WEEK_DAYS - (absoluteDay % WEEK_DAYS);
/** "week-12" → 12 (주간 목표가 아니면 null) */
export function weeklyWeek(id: string): number | null {
  if (!id.startsWith(WEEKLY_PREFIX)) return null;
  const n = Number(id.slice(WEEKLY_PREFIX.length));
  return Number.isInteger(n) && n >= 0 ? n : null;
}

const WEEKLY_THEME: Record<Season, { name: string; description: string }> = {
  spring: {
    name: '봄맞이 마을 잔치',
    description: '광장에서 봄맞이 잔치를 열어요. 이번 주 안에 함께 모아요!',
  },
  summer: {
    name: '여름 물놀이 축제 준비',
    description: '해변 물놀이 축제를 준비해요. 이번 주 안에 함께 모아요!',
  },
  autumn: {
    name: '가을 추수 감사 창고',
    description: '마을 창고를 가을걷이로 채워요. 이번 주 안에 함께 모아요!',
  },
  winter: {
    name: '겨울나기 양식 모으기',
    description: '긴 겨울을 함께 나도록 양식을 모아요. 이번 주 안에 함께 모아요!',
  },
};

/** 두 번째 목표 (주마다 돌아가며) */
const WEEKLY_EXTRA: readonly ProjectGoal[] = [
  { itemId: 'wood', label: '나무', amount: 300 },
  { itemId: 'stone', label: '돌', amount: 250 },
  { kind: 'fish', label: '생선 (아무 종류)', amount: 80 },
  { itemId: 'copper_ore', label: '구리 광석', amount: 120 },
  { kind: 'food', label: '요리 (아무거나)', amount: 60 },
  { itemId: 'clam', label: '조개', amount: 120 },
];

/** 주 번호로 정해지는 값 (같은 주면 누구에게나 같은 목표) */
const weekHash = (week: number, salt: number) =>
  ((Math.imul(week + 1, 0x9e3779b1) ^ salt) >>> 0) % 997;

/**
 * 이 주의 마을 목표: 그 계절 작물 하나(값이 쌀수록 많이) + 돌아가며 하나.
 * 해금은 없고, 기여 보상(판매가 120%)과 달성 감사 선물은 고정 의뢰와 같음
 */
export function weeklyProject(week: number, scale = 1): TownProjectDef {
  const season = seasonOfDay(week * WEEK_DAYS);
  const crops = cropsForSeason(season).filter((c) => !c.rare);
  const crop = crops[weekHash(week, 0x51) % crops.length]!;
  const cropAmount = Math.min(200, Math.max(60, Math.round(4000 / crop.sellPrice / 10) * 10));
  const extra = WEEKLY_EXTRA[weekHash(week, 0xa7) % WEEKLY_EXTRA.length]!;
  const theme = WEEKLY_THEME[season];
  const scaled = (n: number) => Math.max(1, Math.round(n * scale));
  return {
    id: `${WEEKLY_PREFIX}${week}`,
    name: `이번 주 목표: ${theme.name}`,
    description: theme.description,
    unlock: '',
    unlockText: '기여한 모두에게 감사 선물 편지가 가요.',
    goals: [
      { itemId: crop.id, label: crop.name, amount: scaled(cropAmount) },
      { ...extra, amount: scaled(extra.amount) },
    ],
  };
}
