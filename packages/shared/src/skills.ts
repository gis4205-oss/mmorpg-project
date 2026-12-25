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
    2: '딸기·수박·호박·브로콜리 같은 고급 씨앗을 씨앗 가게에서 살 수 있어요',
    3: '물뿌리개를 구리 물뿌리개로 업그레이드할 수 있어요',
    4: '수확할 때 3% 확률로 2개',
    5: '수확할 때 5% 확률로 2개 · 구리 괭이를 철 괭이로 업그레이드할 수 있어요',
    6: '구리 물뿌리개를 철 물뿌리개로 업그레이드할 수 있어요',
    7: '스프링클러를 만들 수 있어요',
    8: '수확할 때 2개 나올 확률 10%',
    9: '수확할 때 2개 나올 확률 15% · 넓은 스프링클러를 만들 수 있어요',
    10: '칭호 "섬의 농부" (이름 아래에 보여요)',
  },
  foraging: {
    2: '채집할 때 가끔(20%) 2개',
    3: '깊은숲 채집물(이끼꽃·고목)을 10% 비싸게 팔아요',
    4: '구리 도끼·곡괭이를 철 도끼·곡괭이로 업그레이드할 수 있어요',
    5: '채집할 때 2개 나올 확률 35%',
    6: '깊은숲 채집물을 20% 비싸게 팔아요',
    7: '채집할 때 2개 나올 확률 42%',
    8: '채집할 때 2개 나올 확률 50%',
    9: '채집할 때 2개 나올 확률 60%',
    10: '칭호 "숲의 친구" (이름 아래에 보여요)',
  },
  fishing: {
    2: '낚시 잡기 칸 +5%',
    3: '미끼를 만들 수 있어요 (작업대)',
    4: '낚시 잡기 칸 +7%',
    5: '낚시 잡기 칸 +10% · 통발을 한 자리에 3개까지',
    6: '낚시 잡기 칸 +12%',
    7: '희귀 물고기 확률 +1%p',
    8: '낚시 잡기 칸 +15% · 통발을 한 자리에 4개까지',
    9: '희귀 물고기 확률 +1%p 더',
    10: '칭호 "바다의 친구" (이름 아래에 보여요)',
  },
  cooking: {
    ...cookingRewards(),
    8: '음식 기력 회복 +20%',
    9: '음식 기력 회복 +30%',
    10: '칭호 "섬의 요리사" (이름 아래에 보여요)',
  },
};

/** 숙련도 Lv10 칭호 (docs/GAME_DATA.md 6장) */
export const SKILL_TITLES: Record<Skill, string> = {
  farming: '섬의 농부',
  foraging: '숲의 친구',
  fishing: '바다의 친구',
  cooking: '섬의 요리사',
};

/** Lv10인 숙련도의 칭호들 (XP가 많은 것부터) */
export const titlesOf = (xp: SkillXp): string[] =>
  SKILLS.filter((s) => levelOf(xp[s]) >= MAX_LEVEL)
    .sort((a, b) => xp[b] - xp[a])
    .map((s) => SKILL_TITLES[s]);

/** Lv10인 숙련도 중 XP가 가장 많은 것의 칭호 (없으면 빈 글) */
export const titleOf = (xp: SkillXp): string => titlesOf(xp)[0] ?? '';

/** 요리 숙련도 보상: 레벨마다 새로 만들 수 있는 요리 (recipes.json에서) + Lv5 기력 회복 +10% */
function cookingRewards(): Record<number, string> {
  // 버터는 음식이 아니라 요리 재료 (items.ts — 여기서 읽으면 서로 물림)
  const names = new Map([
    ...recipeData.foods.map((f) => [f.id, f.name] as const),
    ['butter', '버터'],
  ]);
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

/** 수확 2배 확률: 농사 Lv4 3%, Lv5 5%, Lv8 10%, Lv9 15% */
export const harvestDoubleChance = (farmingXp: number) => {
  const level = levelOf(farmingXp);
  return level >= 9 ? 0.15 : level >= 8 ? 0.1 : level >= 5 ? 0.05 : level >= 4 ? 0.03 : 0;
};

/** 깊은숲 채집물: 채집 Lv3부터 판매가 +10%, Lv6부터 +20% */
export const DEEP_FOREST_ITEMS: readonly string[] = ['moss_bloom', 'old_wood'];
/** 파는 값: 깊은숲 채집물 덤 + 숙련도 특기 덤 %(perks.ts sellPerkBonus — 물건 종류마다).
 * 덤은 정수 %로 더해 정수로 나눔 (1.15 같은 소수 곱은 Math.floor 에서 1G 모자랄 수 있음) */
export function sellPriceFor(itemId: string, base: number, xp: SkillXp, perkPct = 0): number {
  let pct = 100 + perkPct;
  if (DEEP_FOREST_ITEMS.includes(itemId)) {
    const level = levelOf(xp.foraging);
    pct += level >= 6 ? 20 : level >= 3 ? 10 : 0;
  }
  return pct === 100 ? base : Math.floor((base * pct) / 100);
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
