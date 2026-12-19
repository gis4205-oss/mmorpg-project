// 숙련도 갈래 (장르 비교 37번): Lv5가 되면 숙련도마다 특기 하나를 고름 — 「더 많이 얻기」 / 「더 비싸게 팔기」.
// 한 번 고르면 바꾸지 않음 (고르기 창이 먼저 확인). 저장은 Character.perks JSON { "farming5": "bumper", … }
import { ITEMS, type ItemKind } from './items.ts';
import { levelOf, SKILLS, type Skill, type SkillXp } from './skills.ts';

/** 특기를 고르는 레벨 */
export const PERK_LEVEL = 5;

export interface PerkDef {
  id: string;
  skill: Skill;
  name: string;
  /** 고르기 창·숙련도 창 설명 */
  desc: string;
}

/** 숙련도마다 둘 — 앞이 「더 많이」, 뒤가 「더 비싸게」 */
export const PERKS: readonly PerkDef[] = [
  { id: 'bumper', skill: 'farming', name: '풍성한 손', desc: '수확할 때 2개 나올 확률 +5%p' },
  { id: 'market', skill: 'farming', name: '장터 농부', desc: '작물을 10% 비싸게 팔아요' },
  { id: 'gleaner', skill: 'foraging', name: '덤 줍기', desc: '채집할 때 2개 나올 확률 +10%p' },
  { id: 'peddler', skill: 'foraging', name: '숲 장사꾼', desc: '채집물을 10% 비싸게 팔아요' },
  { id: 'patient', skill: 'fishing', name: '느긋한 찌', desc: '낚시 잡기 칸 +5%' },
  { id: 'fishmonger', skill: 'fishing', name: '어시장 단골', desc: '물고기를 10% 비싸게 팔아요' },
  { id: 'hearty', skill: 'cooking', name: '든든한 밥', desc: '음식 기력 회복 +10%' },
  { id: 'chef', skill: 'cooking', name: '요리 장사', desc: '요리를 15% 비싸게 팔아요' },
];

/** 고른 특기: "<숙련도><레벨>" → 특기 id */
export type Perks = Record<string, string>;

export const perkGroup = (skill: Skill, level = PERK_LEVEL) => `${skill}${level}`;
export const perkById = (id: unknown) => PERKS.find((p) => p.id === id);
export const perksOf = (skill: Skill) => PERKS.filter((p) => p.skill === skill);

/** 이 특기를 골랐는지 */
export const hasPerk = (perks: Perks | undefined, id: string) => {
  const p = perkById(id);
  return !!p && perks?.[perkGroup(p.skill)] === id;
};

/** DB·스냅샷에서 읽은 값 정리: 아는 갈래·특기만, xp 를 주면 그 숙련도가 Lv5 이상인 것만
 * (숙련도가 낮은 옛 스냅샷으로 되돌려도 특기가 남지 않게) */
export function cleanPerks(raw: unknown, xp?: SkillXp): Perks {
  const out: Perks = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const skill of SKILLS) {
    if (xp && levelOf(xp[skill] ?? 0) < PERK_LEVEL) continue;
    const v = (raw as Record<string, unknown>)[perkGroup(skill)];
    const p = perkById(v);
    if (p && p.skill === skill) out[perkGroup(skill)] = p.id;
  }
  return out;
}

/** 고르기 판정: 고를 수 있으면 null, 아니면 알림 글 */
export function choosePerkProblem(perks: Perks, xp: SkillXp, id: unknown): string | null {
  const p = perkById(id);
  if (!p) return '그런 특기는 없어요.';
  if (levelOf(xp[p.skill]) < PERK_LEVEL) return `숙련도 Lv${PERK_LEVEL}부터 고를 수 있어요.`;
  if (perks[perkGroup(p.skill)]) return '이 숙련도의 특기는 이미 골랐어요.';
  return null;
}

/** 아직 고르지 않은, 고를 수 있는 숙련도 */
export const perkPending = (perks: Perks, xp: SkillXp): Skill[] =>
  SKILLS.filter((s) => levelOf(xp[s]) >= PERK_LEVEL && !perks[perkGroup(s)]);

// ── 특기 효과 (규칙 쪽에서 부름) ─────────────────────────────

/** 수확 2개 확률 더하기 */
export const harvestPerkBonus = (perks?: Perks) => (hasPerk(perks, 'bumper') ? 0.05 : 0);
/** 채집 2개 확률 더하기 */
export const gatherPerkBonus = (perks?: Perks) => (hasPerk(perks, 'gleaner') ? 0.1 : 0);
/** 낚시 잡기 칸 더하기 (skillGauge 와 같은 단위) */
export const fishGaugePerkBonus = (perks?: Perks) => (hasPerk(perks, 'patient') ? 0.05 : 0);
/** 음식 기력 배율 더하기 */
export const foodPerkBonus = (perks?: Perks) => (hasPerk(perks, 'hearty') ? 0.1 : 0);

/** 파는 값 덤: 물건 종류 → 특기·덤(%) (화면도 같은 표). 정수 %라 부동소수 오차 없음 */
export const SELL_PERKS: Partial<Record<ItemKind, { id: string; pct: number }>> = {
  crop: { id: 'market', pct: 10 },
  forage: { id: 'peddler', pct: 10 },
  fish: { id: 'fishmonger', pct: 10 },
  food: { id: 'chef', pct: 15 },
};

/** 파는 값 덤 % (물건 종류마다 그 특기를 골랐으면) */
export function sellPerkBonus(itemId: string, perks?: Perks): number {
  const kind = ITEMS.find((i) => i.id === itemId)?.kind;
  const s = kind ? SELL_PERKS[kind] : undefined;
  return s && hasPerk(perks, s.id) ? s.pct : 0;
}
