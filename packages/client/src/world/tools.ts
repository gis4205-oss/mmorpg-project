// 도구 고르기(1~4)와 씨앗 종류 바꾸기. HUD는 registry('hotbar')를 읽어 그림
import { TOOLS, cropsForSeason, type Season, type Tool } from '@mmo/shared';

export interface HotbarState {
  tool: Tool;
  /** 씨앗 칸에서 고른 작물 id */
  crop: string;
}

export class ToolBelt {
  tool: Tool = 'hoe';
  private seedIndex = 0;

  constructor(private season: () => Season) {}

  /** 1~4번 키. 씨앗 칸을 다시 누르면 이번 계절 작물이 차례로 바뀜 */
  select(index: number) {
    const tool = TOOLS[index];
    if (!tool) return;
    if (tool === 'seed' && this.tool === 'seed') this.seedIndex++;
    this.tool = tool;
  }

  crop(): string {
    const list = cropsForSeason(this.season());
    return list[this.seedIndex % list.length]?.id ?? '';
  }

  state(): HotbarState {
    return { tool: this.tool, crop: this.crop() };
  }
}
