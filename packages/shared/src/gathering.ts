// 채집 규칙 (docs/GAME_DATA.md 4장). 서버가 판정하고 클라이언트는 표시에 같은 함수를 씀
import data from '../data/gathering.json' with { type: 'json' };
import type { Season } from './gameClock.ts';
import { levelOf, type SkillXp } from './skills.ts';
import { gatherPerkBonus, type Perks } from './perks.ts';

/** 채집 도구 */
export type GatherTool = 'axe' | 'pickaxe';

export interface GatherDrop {
  itemId: string;
  quantity: number;
  /** 이 계절에만 (없으면 언제나) */
  seasons?: Season[];
  /** 이 확률로만 (0~1). 안 되면 다음 줄 */
  chance?: number;
  /** 희귀 채집물 (XP 15) */
  rare?: boolean;
}

export interface GatherKind {
  id: string;
  name: string;
  tool?: GatherTool;
  hits: number;
  xp: number;
  /** nodes.png 프레임 (계절별로 다르면 seasonFrames) */
  frame: number;
  seasonFrames?: Partial<Record<Season, number>>;
  /** 다 캐고 난 뒤 그림 (없으면 숨김) */
  emptyFrame?: number;
  drops: GatherDrop[];
}

export const GATHER_KINDS: readonly GatherKind[] = data.kinds as GatherKind[];
const byId = new Map(GATHER_KINDS.map((k) => [k.id, k]));
export const gatherKind = (id: string | undefined) => (id ? byId.get(id) : undefined);

/** 채집 지점 (맵 objects 레이어의 gather 오브젝트) */
export interface GatherPoint {
  /** 맵 안에서 하나뿐인 이름 (g1, g2 …) */
  id: string;
  kind: string;
  tileX: number;
  tileY: number;
}

/** 저장 키: "맵:지점" */
export const gatherKey = (mapId: string, pointId: string) => `${mapId}:${pointId}`;

/** 도구 한 번 = 기력 2 (나무 3번, 바위 2번). 맨손 채집은 0 */
export const GATHER_ENERGY = 2;

/** 이 계절에 이 지점에서 나오는 것이 있는지 (들꽃은 겨울에 없음) */
export const gatherAvailableIn = (kind: GatherKind, season: Season) =>
  kind.drops.some((d) => !d.seasons || d.seasons.includes(season));

export const gatherFrame = (kind: GatherKind, season: Season) =>
  kind.seasonFrames?.[season] ?? kind.frame;

export interface GatherResult {
  itemId: string;
  quantity: number;
  xp: number;
  rare: boolean;
  /** 두 배로 나옴 (숙련도·특기·오늘의 운·음식 덤) */
  doubled: boolean;
}

/** 채집 숙련도 보상: 2개 나올 확률 Lv2 20%, Lv5 35%, Lv7 42%, Lv8 50%, Lv9 60% */
export function doubleChance(foragingLevel: number): number {
  if (foragingLevel >= 9) return 0.6;
  if (foragingLevel >= 8) return 0.5;
  if (foragingLevel >= 7) return 0.42;
  if (foragingLevel >= 5) return 0.35;
  if (foragingLevel >= 2) return 0.2;
  return 0;
}

/**
 * 다 캔 지점에서 무엇이 나오는지. rand는 0~1 (테스트에서 고정).
 * 이번 계절에 나오는 것이 없으면 null
 */
export function rollGather(
  kind: GatherKind,
  season: Season,
  xp: SkillXp,
  rand: () => number = Math.random,
  perks?: Perks,
  /** 오늘의 운·음식 덤 (boosts.ts) */
  boost = 0,
): GatherResult | null {
  for (const d of kind.drops) {
    if (d.seasons && !d.seasons.includes(season)) continue;
    if (d.chance !== undefined && rand() >= d.chance) continue;
    const doubled = rand() < doubleChance(levelOf(xp.foraging)) + gatherPerkBonus(perks) + boost;
    return {
      itemId: d.itemId,
      quantity: d.quantity * (doubled ? 2 : 1),
      xp: d.rare ? 15 : kind.xp,
      rare: !!d.rare,
      doubled,
    };
  }
  return null;
}
