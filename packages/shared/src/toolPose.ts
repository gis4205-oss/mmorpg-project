// 도구 쓰는 동작의 모양 (그림만): 들고 있는 아이템으로 정함. 나는 내 가방에서, 다른 사람은 서버 act 알림의 item으로
import { itemById } from './items.ts';

/** 괭이 · 물뿌리개 · 도끼 · 곡괭이 · 낫 · 낚싯대 · 맨손(던지기·놓기·건네기) */
export const TOOL_POSES = ['hoe', 'water', 'axe', 'pick', 'sickle', 'rod', 'hand'] as const;
export type ToolPose = (typeof TOOL_POSES)[number];

/** 아이템 id → 동작 모양 (모르는 아이템·빈 칸은 맨손) */
export function toolPose(itemId: string | undefined): ToolPose {
  const it = itemById(itemId);
  if (!it) return 'hand';
  if (it.tool === 'hoe') return 'hoe';
  if (it.tool === 'water') return 'water';
  if (it.tool === 'sickle') return 'sickle';
  if (it.gatherTool === 'axe') return 'axe';
  if (it.gatherTool === 'pickaxe') return 'pick';
  if (it.rod) return 'rod';
  return 'hand';
}
