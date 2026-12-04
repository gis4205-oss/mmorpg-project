// 겨울 별빛 축제 기간·걸 수 있는 것·트리 단계·알림, 수확제와 섞이지 않음
import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  DECOR_POINTS,
  HARVEST_FEST,
  STARLIGHT_FEST,
  decorAllowed,
  festDaysLeft,
  festEnd,
  festProject,
  festProjectYear,
  festStart,
  harvestProjectYear,
  isFestDay,
  itemById,
  itemSources,
  nearFest,
  starlightNotice,
  starlightStage,
} from '../src/index.ts';

/** 겨울(3) n일 */
const winter = (n: number, year = 0) => year * DAYS_PER_YEAR + 3 * DAYS_PER_SEASON + n - 1;
const F = STARLIGHT_FEST;

describe('겨울 별빛 축제', () => {
  it('해마다 겨울 22~28일 (한 해의 마지막 주)', () => {
    expect(festStart(F, 0)).toBe(winter(22));
    expect(festEnd(F, 0)).toBe(winter(28));
    expect(festEnd(F, 0)).toBe(DAYS_PER_YEAR - 1);
    expect(isFestDay(F, winter(21))).toBe(false);
    expect(isFestDay(F, winter(22, 2))).toBe(true);
    expect(isFestDay(F, winter(28) + 1)).toBe(false);
    expect(festDaysLeft(F, winter(25))).toBe(4);
    // 수확제와 겹치지 않음
    expect(isFestDay(HARVEST_FEST, winter(22))).toBe(false);
  });

  it('솔방울·동백꽃만, 트리 2칸 안', () => {
    expect(F.accepts('pinecone')).toBe(true);
    expect(F.accepts('camellia')).toBe(true);
    for (const id of ['snowball', 'winter_radish', 'pumpkin', 'wood'])
      expect(F.accepts(id)).toBe(false);
    expect(nearFest(F, F.spot.x - 2, F.spot.y + 2)).toBe(true);
    expect(nearFest(F, F.spot.x, F.spot.y + 3)).toBe(false);
  });

  it('트리 그림 단계: 1/3마다, 다 차면 별', () => {
    expect(starlightStage(0)).toBe(0);
    expect(starlightStage(F.goal / 3 - 1)).toBe(0);
    expect(starlightStage(F.goal / 3)).toBe(1);
    expect(starlightStage((F.goal * 2) / 3)).toBe(2);
    expect(starlightStage(F.goal - 1)).toBe(2);
    expect(starlightStage(F.goal)).toBe(3);
  });

  it('기념품은 팔 수 없는 밖 꾸미기, 의뢰 id는 수확제와 따로', () => {
    const item = itemById(F.reward.itemId)!;
    expect(item.kind).toBe('decor');
    expect(item.sellPrice).toBeFalsy();
    expect(decorAllowed('star_tree', 'farm')).toBe(true);
    expect(decorAllowed('star_tree', 'house')).toBe(false);
    expect(DECOR_POINTS.star_tree).toBe(6);
    expect(itemSources('star_tree').join(' ')).toContain('별빛 축제');
    expect(festProject(F, 3)).toBe('starlight-3');
    expect(festProjectYear(F, 'starlight-3')).toBe(3);
    expect(festProjectYear(F, 'harvest-3')).toBeNull();
    expect(harvestProjectYear('starlight-3')).toBeNull();
  });

  it('알림: 첫날은 모두에게, 그 뒤는 접속할 때만', () => {
    expect(starlightNotice(winter(22), false)).toContain('시작');
    expect(starlightNotice(winter(23), false)).toBeNull();
    expect(starlightNotice(winter(23), true)).toContain('6일 남음');
    expect(starlightNotice(winter(20), true)).toBeNull();
  });
});
