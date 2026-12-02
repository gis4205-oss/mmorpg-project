// 마을 의뢰 (공동 목표) 규칙. 서버가 판정하고 클라이언트는 게시판 표시에 같은 함수를 씀
import data from '../data/town_projects.json' with { type: 'json' };
import { itemById, type ItemDef } from './items.ts';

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
  if (goal.itemId) return goal.itemId === item.id;
  return !!goal.kind && goal.kind === item.kind;
}

/** 목표를 채울 수 있는 아이템이 게임에 있는지 */
export const goalAvailable = (goal: ProjectGoal) =>
  goal.itemId ? !!itemById(goal.itemId) : goal.kind === 'crop' || goal.kind === 'fish';

/** 진행 상황: 의뢰 id → 목표별 모인 양 */
export type ProjectProgress = Record<string, number[]>;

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
      reward: Math.floor((item?.sellPrice ?? 0) * accepted * CONTRIBUTE_REWARD_RATE),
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
