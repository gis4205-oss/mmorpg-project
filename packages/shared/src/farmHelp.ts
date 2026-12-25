// 함께 농사: 주인이 밭일을 맡긴 친구는, 주인이 같은 섬에 있을 때 갈기·심기·수확·시든 덩굴 치우기를 함.
// 거둔 것은 주인 가방으로 (밭과 가방이 한 사람의 저장에 같이 실림), 씨앗·기력은 도운 사람 것 (docs/GAME_DATA.md)
import type { FarmTileRecord, Tool } from './farm.ts';

/** 도운 사람도 농사 숙련도를 받는 수확 칸 수 (게임 하루) */
export const HELP_XP_DAILY = 20;

/** 도운 사람이 받는 숙련도: 주인이 받는 것의 절반 (적어도 1) */
export const helpXp = (xp: number): number => (xp > 0 ? Math.max(1, Math.floor(xp / 2)) : 0);

/** 함께 거두기: 주인과 친구가 이 시간 안에 같이 거두면 */
export const TOGETHER_MS = 40_000;
/** 2개 나올 확률이 이만큼 높음 (거둔 것은 평소처럼 모두 주인 가방) */
export const TOGETHER_BONUS = 0.1;
export const TOGETHER_TEXT = '함께 거두는 중이에요! 한 칸에서 2개 나올 확률이 10% 더 높아요.';

/** 밭일을 맡은 친구가 이 칸에 이 도구를 쓸 수 없으면 까닭 */
export function helpToolProblem(tool: Tool, tile: FarmTileRecord | undefined): string | null {
  if (tool !== 'sickle' || !tile) return null;
  if (tile.sprinkler) return '스프링클러는 농장 주인만 거둘 수 있어요.';
  if (!tile.withered && !tile.crop) return '갈아 둔 땅은 농장 주인만 되돌릴 수 있어요.';
  return null;
}
