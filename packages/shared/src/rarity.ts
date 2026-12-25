// 아이템 등급과 행운 굴림 (docs/GAME_DATA.md 14장)
// - 모든 아이템은 등급이 있음: 일반 → 고급 → 희귀 → 진귀 → 전설. 등급이 높을수록 얻을 확률이 급격히 낮아짐
// - 채집·낚시·반짝이는 자리·큰 나무에서 기본 보상과 따로 "행운 굴림"을 함: 그 맵의 희귀·진귀템, 어디서나 전설템
// - 같은 자리에서 여럿이 주워도 굴림은 사람마다 따로 → 희귀템은 운 좋은 사람만 (먼저 줍기 경쟁 없음)
import type { MapId } from './constants.ts';
import { itemById, type ItemDef } from './items.ts';
import { levelOf, type SkillXp } from './skills.ts';
import { IRON_TOOL_IDS, UPGRADES } from './crafting.ts';

/** 잡화점에서 업그레이드해야 얻는 도구 (구리·철 도구·좋은 낚싯대) */
const UPGRADED = new Set(UPGRADES.map((u) => u.to));

export const GRADES = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
export type Grade = (typeof GRADES)[number];

export const GRADE_LABEL: Record<Grade, string> = {
  common: '일반',
  uncommon: '고급',
  rare: '희귀',
  epic: '진귀',
  legendary: '전설',
};

/** 이름·칸 테두리 색 (어두운 UI 바탕에서 잘 보이게) */
export const GRADE_COLOR: Record<Grade, string> = {
  common: '#f4e9d8',
  uncommon: '#8fd066',
  rare: '#6fb4ff',
  epic: '#c88aff',
  legendary: '#ffb03a',
};

/** 판매가로 정하는 등급 기준 (이상): 고급 50G, 희귀 150G, 진귀 600G, 전설 5,000G */
export const GRADE_PRICE: Record<Exclude<Grade, 'common'>, number> = {
  uncommon: 50,
  rare: 150,
  epic: 600,
  legendary: 5000,
};

/** 아이템 등급: 물고기는 정해진 등급(일반·고급·희귀), 나머지는 판매가로 */
export function itemGrade(item: ItemDef | undefined): Grade {
  if (!item) return 'common';
  // 반짝 작물은 원래 작물과 같은 등급 색 (별 표시로 가름)
  if (item.star) return itemGrade(itemById(item.crop));
  if (item.grade === 'rare') return 'rare';
  if (item.grade === 'fine') return 'uncommon';
  if (item.grade === 'common') return 'common';
  // 도구: 철 도구는 희귀, 구리 도구·좋은 낚싯대는 고급, 나머지·확장권은 일반
  if (item.kind === 'tool')
    return IRON_TOOL_IDS.has(item.id) ? 'rare' : UPGRADED.has(item.id) ? 'uncommon' : 'common';
  if (item.kind === 'ticket') return 'common';
  const price = item.sellPrice ?? 0;
  if (price >= GRADE_PRICE.legendary) return 'legendary';
  if (price >= GRADE_PRICE.epic) return 'epic';
  if (price >= GRADE_PRICE.rare) return 'rare';
  if (price >= GRADE_PRICE.uncommon) return 'uncommon';
  return 'common';
}

export const gradeOf = (itemId: string | undefined) => itemGrade(itemById(itemId));

/** 맵마다 행운 굴림으로 나오는 희귀·진귀템 */
export const MAP_TREASURE: Partial<Record<MapId, { rare: string; epic: string }>> = {
  forest: { rare: 'golden_mushroom', epic: 'ancient_reishi' },
  deep_forest: { rare: 'fairy_acorn', epic: 'fairy_dust' },
  beach: { rare: 'pearl', epic: 'black_pearl' },
  hill: { rare: 'star_flower', epic: 'meteor_shard' },
  marsh: { rare: 'white_lotus', epic: 'golden_lotus' },
  cave: { rare: 'geode', epic: 'rainbow_crystal' },
  cave2: { rare: 'geode', epic: 'rainbow_crystal' },
  cave3: { rare: 'geode', epic: 'meteor_shard' },
};

/** 어디서나 아주 드물게 나오는 전설템 */
export const LEGENDARY_ITEM = 'rainbow_feather';

/** 행운 굴림의 종류: 보통 채집·낚시 / 반짝이는 자리 / 큰 나무 등 (협동이라 조금 후함) */
export type LuckSource = 'normal' | 'dig' | 'sparkle' | 'giant';

/** 한 번 굴릴 때 확률 (숙련도 보정 전). 등급이 오를수록 10배씩 드물게, 전설은 극악 */
export const LUCK_ODDS: Record<LuckSource, { rare: number; epic: number; legendary: number }> = {
  normal: { rare: 0.01, epic: 0.001, legendary: 0.00005 }, // 1/100, 1/1,000, 1/20,000
  dig: { rare: 0.03, epic: 0.003, legendary: 0.00015 }, // 약 1/33, 1/333, 약 1/6,667
  sparkle: { rare: 0.08, epic: 0.008, legendary: 0.0004 }, // 1/12.5, 1/125, 1/2,500
  giant: { rare: 0.12, epic: 0.012, legendary: 0.0006 }, // 1/8, 1/80, 약 1/1,667
};

/** 숙련도 보정: 레벨마다 +5% (Lv10이면 1.45배). 확률이 너무 커지지 않게 상한 1.5배 */
export const luckMultiplier = (level: number) => Math.min(1.5, 1 + Math.max(0, level - 1) * 0.05);

export interface LuckResult {
  itemId: string;
  grade: Grade;
}

/**
 * 행운 굴림 한 번 (난수 하나). 전설 → 진귀 → 희귀 순으로 확률 구간을 나눔.
 * 그 맵에 희귀·진귀템이 없으면(마을·농장) 전설만 굴림
 */
export function rollLuck(
  map: MapId,
  source: LuckSource,
  rand: () => number,
  level = 1,
  /** 운영자 이벤트 배수 (events.ts, 기본 1) */
  boost = 1,
): LuckResult | null {
  const odds = LUCK_ODDS[source];
  const m = luckMultiplier(level) * Math.max(1, boost);
  const r = rand();
  let edge = odds.legendary * m;
  if (r < edge) return { itemId: LEGENDARY_ITEM, grade: 'legendary' };
  const t = MAP_TREASURE[map];
  if (!t) return null;
  edge += odds.epic * m;
  if (r < edge) return { itemId: t.epic, grade: 'epic' };
  edge += odds.rare * m;
  if (r < edge) return { itemId: t.rare, grade: 'rare' };
  return null;
}

/** 채집 굴림은 채집 숙련도, 낚시 굴림은 낚시 숙련도 레벨로 */
export const luckLevel = (skills: SkillXp, skill: 'foraging' | 'fishing') => levelOf(skills[skill]);
