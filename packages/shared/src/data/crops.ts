import data from '../../data/crops.json' with { type: 'json' };
import type { Season } from '../gameClock.ts';

export interface Crop {
  id: string;
  name: string;
  season: Season;
  seedPrice: number;
  /** 심고 나서 다 자라기까지 물 받은 날 수 */
  growDays: number;
  /** 다 자란 뒤 다시 열리는 주기 (0이면 한 번 수확하고 끝) */
  regrowDays: number;
  sellPrice: number;
  xp: number;
  /** 희귀 씨앗: 떠돌이 상인만 팖 (잡화점에는 없음) */
  rare?: boolean;
}

export const CROPS: readonly Crop[] = data.crops as Crop[];
/** player.png처럼 crops.png의 줄 순서 = 이 배열 순서 */
export const CROP_INDEX: Record<string, number> = Object.fromEntries(
  CROPS.map((c, i) => [c.id, i]),
);
const byId = new Map(CROPS.map((c) => [c.id, c]));

export const cropById = (id: string | null | undefined): Crop | undefined =>
  id ? byId.get(id) : undefined;
export const cropsForSeason = (season: Season): Crop[] => CROPS.filter((c) => c.season === season);
