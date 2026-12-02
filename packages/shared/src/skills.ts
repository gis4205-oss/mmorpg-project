// 숙련도 4종 (docs/GAME_DATA.md 6장): 농사·채집·낚시·요리. 모두 같은 경험치 표
import recipeData from '../data/recipes.json' with { type: 'json' };
export const SKILLS = ['farming', 'foraging', 'fishing', 'cooking'] as const;
export type Skill = (typeof SKILLS)[number];

export const SKILL_NAMES: Record<Skill, string> = {
  farming: '농사',
  foraging: '채집',
  fishing: '낚시',
  cooking: '요리',
};

export type SkillXp = Record<Skill, number>;
export const emptySkills = (): SkillXp => ({ farming: 0, foraging: 0, fishing: 0, cooking: 0 });

/** 레벨 n이 되는 누적 XP (index 0 = Lv1) */
export const LEVEL_XP = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200] as const;
export const MAX_LEVEL = LEVEL_XP.length;

export function levelOf(xp: number): number {
  let level = 1;
  for (let i = 1; i < LEVEL_XP.length; i++) if (xp >= LEVEL_XP[i]!) level = i + 1;
  return level;
}

/** 다음 레벨까지: [이번 레벨 시작 XP, 다음 레벨 XP] (최고 레벨이면 null) */
export function levelRange(xp: number): [number, number] | null {
  const level = levelOf(xp);
  if (level >= MAX_LEVEL) return null;
  return [LEVEL_XP[level - 1]!, LEVEL_XP[level]!];
}

/** 레벨마다 받는 보상 설명 (지금 구현된 것만) */
export const LEVEL_REWARDS: Partial<Record<Skill, Record<number, string>>> = {
  farming: {
    2: '딸기·수박·호박·브로콜리 같은 고급 씨앗을 잡화점에서 살 수 있어요',
    3: '물뿌리개를 구리 물뿌리개로 업그레이드할 수 있어요',
    5: '수확할 때 5% 확률로 2개',
    7: '스프링클러를 만들 수 있어요',
  },
  foraging: {
    2: '채집할 때 가끔(20%) 2개',
    3: '깊은숲 채집물(이끼꽃·고목)을 10% 비싸게 팔아요',
    5: '채집할 때 2개 나올 확률 35%',
  },
  fishing: {
    2: '낚시 잡기 칸 +5%',
    3: '미끼를 만들 수 있어요 (작업대)',
    5: '낚시 잡기 칸 +10%',
    7: '희귀 물고기 확률 +1%p',
  },
  cooking: cookingRewards(),
};

/** 요리 숙련도 보상: 레벨마다 새로 만들 수 있는 요리 (recipes.json에서) + Lv5 기력 회복 +10% */
function cookingRewards(): Record<number, string> {
  const names = new Map(recipeData.foods.map((f) => [f.id, f.name]));
  const byLevel = new Map<number, string[]>();
  for (const r of recipeData.recipes) {
    if (r.station !== 'cook') continue;
    const list = byLevel.get(r.level) ?? [];
    list.push(names.get(r.output.itemId) ?? r.output.itemId);
    byLevel.set(r.level, list);
  }
  const out: Record<number, string> = {};
  for (const [lv, list] of [...byLevel].sort((a, b) => a[0] - b[0])) out[lv] = list.join('·');
  out[5] = out[5] ? `${out[5]}, 음식 기력 회복 +10%` : '음식 기력 회복 +10%';
  return out;
}

/** 농사 Lv2부터 파는 고급 씨앗 = 성장일 7일 이상 */
export const PREMIUM_GROW_DAYS = 7;
export const PREMIUM_FARMING_LEVEL = 2;

/** 농사 Lv5부터 수확 2배 확률 */
export const harvestDoubleChance = (farmingXp: number) => (levelOf(farmingXp) >= 5 ? 0.05 : 0);

/** 깊은숲 채집물: 채집 Lv3부터 판매가 +10% */
export const DEEP_FOREST_ITEMS: readonly string[] = ['moss_bloom', 'old_wood'];
export function sellPriceFor(itemId: string, base: number, xp: SkillXp): number {
  if (DEEP_FOREST_ITEMS.includes(itemId) && levelOf(xp.foraging) >= 3)
    return Math.floor(base * 1.1);
  return base;
}

/** XP를 더한 뒤 레벨이 올랐으면 새 레벨 */
export function addXp(
  xp: SkillXp,
  skill: Skill,
  amount: number,
): { xp: SkillXp; levelUp: number | null } {
  const before = levelOf(xp[skill]);
  const next = { ...xp, [skill]: xp[skill] + amount };
  const after = levelOf(next[skill]);
  return { xp: next, levelUp: after > before ? after : null };
}
