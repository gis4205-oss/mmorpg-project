// 숙련도 갈래 (장르 비교 37번): Lv5와 Lv10에서 숙련도마다 특기 하나씩을 고름 (두 레벨은 서로 상관없이).
// Lv5 는 「더 많이 얻기」 / 「더 비싸게 팔기」, Lv10 은 「가끔 뜻밖의 덤」 / 「아끼고 오래」.
// 한 번 고르면 바꾸지 않음 (고르기 창이 먼저 확인). 저장은 Character.perks JSON { "farming5": "bumper", "farming10": "seedkeeper", … }
import { ITEMS, type ItemKind } from './items.ts';
import { levelOf, SKILLS, type Skill, type SkillXp } from './skills.ts';

/** 특기를 고르는 레벨 */
export const PERK_LEVELS = [5, 10] as const;
export type PerkLevel = (typeof PERK_LEVELS)[number];
/** 첫 특기 레벨 */
export const PERK_LEVEL = PERK_LEVELS[0];

export interface PerkDef {
  id: string;
  skill: Skill;
  level: PerkLevel;
  name: string;
  /** 고르기 창·숙련도 창 설명 */
  desc: string;
}

/** 숙련도·레벨마다 둘 */
export const PERKS: readonly PerkDef[] = [
  {
    id: 'bumper',
    skill: 'farming',
    level: 5,
    name: '풍성한 손',
    desc: '수확할 때 2개 나올 확률 +5%p',
  },
  { id: 'market', skill: 'farming', level: 5, name: '장터 농부', desc: '작물을 10% 비싸게 팔아요' },
  {
    id: 'gleaner',
    skill: 'foraging',
    level: 5,
    name: '덤 줍기',
    desc: '채집할 때 2개 나올 확률 +10%p',
  },
  {
    id: 'peddler',
    skill: 'foraging',
    level: 5,
    name: '숲 장사꾼',
    desc: '채집물을 10% 비싸게 팔아요',
  },
  { id: 'patient', skill: 'fishing', level: 5, name: '느긋한 찌', desc: '낚시 잡기 칸 +5%' },
  {
    id: 'fishmonger',
    skill: 'fishing',
    level: 5,
    name: '어시장 단골',
    desc: '물고기를 10% 비싸게 팔아요',
  },
  { id: 'hearty', skill: 'cooking', level: 5, name: '든든한 밥', desc: '음식 기력 회복 +10%' },
  { id: 'chef', skill: 'cooking', level: 5, name: '요리 장사', desc: '요리를 15% 비싸게 팔아요' },
  {
    id: 'seedkeeper',
    skill: 'farming',
    level: 10,
    name: '씨앗 갈무리',
    desc: '수확할 때 15% 확률로 그 씨앗 1개도 챙겨요',
  },
  {
    id: 'easytill',
    skill: 'farming',
    level: 10,
    name: '가벼운 밭일',
    desc: '괭이질·물 주기에 절반은 기력이 안 들어요',
  },
  {
    id: 'keeneye',
    skill: 'foraging',
    level: 10,
    name: '밝은 눈',
    desc: '채집하다 희귀한 것을 찾을 확률 2배',
  },
  {
    id: 'lighthand',
    skill: 'foraging',
    level: 10,
    name: '가벼운 손',
    desc: '도끼·곡괭이질과 땅 파기에 절반은 기력이 안 들어요',
  },
  { id: 'pair', skill: 'fishing', level: 10, name: '겹입질', desc: '낚을 때 15% 확률로 두 마리' },
  {
    id: 'thrifty',
    skill: 'fishing',
    level: 10,
    name: '알뜰한 낚시꾼',
    desc: '던질 때 절반은 기력이, 절반은 미끼가 그대로예요',
  },
  {
    id: 'bigpot',
    skill: 'cooking',
    level: 10,
    name: '넉넉한 솥',
    desc: '요리할 때 15% 확률로 하나 더',
  },
  {
    id: 'lasting',
    skill: 'cooking',
    level: 10,
    name: '오래가는 온기',
    desc: '요리를 먹고 받는 덤이 20분 대신 30분',
  },
];

/** 고른 특기: "<숙련도><레벨>" → 특기 id */
export type Perks = Record<string, string>;

export const perkGroup = (skill: Skill, level: PerkLevel = PERK_LEVEL) => `${skill}${level}`;
export const perkById = (id: unknown) => PERKS.find((p) => p.id === id);
export const perksOf = (skill: Skill, level: PerkLevel = PERK_LEVEL) =>
  PERKS.filter((p) => p.skill === skill && p.level === level);

/** 이 특기를 골랐는지 */
export const hasPerk = (perks: Perks | undefined, id: string) => {
  const p = perkById(id);
  return !!p && perks?.[perkGroup(p.skill, p.level)] === id;
};

/** DB·스냅샷에서 읽은 값 정리: 아는 갈래·특기만, xp 를 주면 그 숙련도가 고르는 레벨 이상인 것만
 * (숙련도가 낮은 옛 스냅샷으로 되돌려도 특기가 남지 않게) */
export function cleanPerks(raw: unknown, xp?: SkillXp): Perks {
  const out: Perks = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const skill of SKILLS) {
    for (const level of PERK_LEVELS) {
      if (xp && levelOf(xp[skill] ?? 0) < level) continue;
      const group = perkGroup(skill, level);
      const p = perkById((raw as Record<string, unknown>)[group]);
      if (p && p.skill === skill && p.level === level) out[group] = p.id;
    }
  }
  return out;
}

/** 고르기 판정: 고를 수 있으면 null, 아니면 알림 글 */
export function choosePerkProblem(perks: Perks, xp: SkillXp, id: unknown): string | null {
  const p = perkById(id);
  if (!p) return '그런 특기는 없어요.';
  if (levelOf(xp[p.skill]) < p.level) return `숙련도 Lv${p.level}부터 고를 수 있어요.`;
  if (perks[perkGroup(p.skill, p.level)]) return `이 숙련도의 Lv${p.level} 특기는 이미 골랐어요.`;
  return null;
}

/** 아직 고르지 않은, 고를 수 있는 숙련도와 레벨 */
export const perkPending = (perks: Perks, xp: SkillXp): { skill: Skill; level: PerkLevel }[] =>
  SKILLS.flatMap((skill) =>
    PERK_LEVELS.filter(
      (level) => levelOf(xp[skill]) >= level && !perks[perkGroup(skill, level)],
    ).map((level) => ({ skill, level })),
  );

// ── 특기 효과 (규칙 쪽에서 부름) ─────────────────────────────

/** 수확 2개 확률 더하기 */
export const harvestPerkBonus = (perks?: Perks) => (hasPerk(perks, 'bumper') ? 0.05 : 0);
/** 채집 2개 확률 더하기 */
export const gatherPerkBonus = (perks?: Perks) => (hasPerk(perks, 'gleaner') ? 0.1 : 0);
/** 낚시 잡기 칸 더하기 (skillGauge 와 같은 단위) */
export const fishGaugePerkBonus = (perks?: Perks) => (hasPerk(perks, 'patient') ? 0.05 : 0);
/** 음식 기력 배율 더하기 */
export const foodPerkBonus = (perks?: Perks) => (hasPerk(perks, 'hearty') ? 0.1 : 0);

// Lv10
/** 수확할 때 그 작물의 씨앗 1개도 챙길 확률 */
export const seedPerkChance = (perks?: Perks) => (hasPerk(perks, 'seedkeeper') ? 0.15 : 0);
/** 채집 행운 굴림(희귀·진귀·전설) 배율 */
export const luckPerkMult = (perks?: Perks) => (hasPerk(perks, 'keeneye') ? 2 : 1);
/** 낚은 물고기가 두 마리일 확률 */
export const pairPerkChance = (perks?: Perks) => (hasPerk(perks, 'pair') ? 0.15 : 0);
/** 요리가 하나 더 나올 확률 (만드는 하나마다) */
export const potPerkChance = (perks?: Perks) => (hasPerk(perks, 'bigpot') ? 0.15 : 0);
/** 음식 덤이 이어지는 시간 배율 (20분 → 30분) */
export const mealPerkMult = (perks?: Perks) => (hasPerk(perks, 'lasting') ? 1.5 : 1);
/** 이 일에 드는 것(기력·미끼)이 그대로일 확률 */
export const SPARE_PERKS = {
  farming: 'easytill',
  foraging: 'lighthand',
  fishing: 'thrifty',
} as const;
export const sparePerkChance = (perks: Perks | undefined, skill: keyof typeof SPARE_PERKS) =>
  hasPerk(perks, SPARE_PERKS[skill]) ? 0.5 : 0;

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
