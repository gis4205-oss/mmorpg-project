// 가을 수확제 기간·낼 수 있는 것·기념품 조건·알림
import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  HARVEST_GOAL,
  HARVEST_MIN,
  HARVEST_REWARD,
  DECOR_POINTS,
  decorAllowed,
  harvestDaysLeft,
  harvestEnd,
  harvestNotice,
  harvestRewardOk,
  harvestStart,
  harvestProject,
  harvestProjectYear,
  isHarvestCrop,
  isHarvestDay,
  itemById,
  nearHarvest,
  HARVEST_SPOT,
} from '../src/index.ts';

/** 가을(2) n일 */
const autumn = (n: number, year = 0) => year * DAYS_PER_YEAR + 2 * DAYS_PER_SEASON + n - 1;

describe('가을 수확제', () => {
  it('해마다 가을 22~28일', () => {
    expect(harvestStart(0)).toBe(autumn(22));
    expect(harvestEnd(0)).toBe(autumn(28));
    expect(isHarvestDay(autumn(21))).toBe(false);
    expect(isHarvestDay(autumn(22))).toBe(true);
    expect(isHarvestDay(autumn(28, 3))).toBe(true);
    expect(isHarvestDay(autumn(28) + 1)).toBe(false);
    expect(harvestDaysLeft(autumn(24))).toBe(5);
    expect(harvestDaysLeft(autumn(28))).toBe(1);
    expect(harvestDaysLeft(autumn(10))).toBe(0);
    // 운영 서버 날짜 79 = 가을 24일
    expect(isHarvestDay(79)).toBe(true);
  });

  it('가을 작물만, 바구니 2칸 안', () => {
    for (const id of ['carrot', 'sweet_potato', 'pumpkin', 'violet_corn'])
      expect(isHarvestCrop(id)).toBe(true);
    for (const id of ['tomato', 'pumpkin_seed', 'apple', undefined])
      expect(isHarvestCrop(id)).toBe(false);
    expect(nearHarvest(HARVEST_SPOT.x + 2, HARVEST_SPOT.y - 2)).toBe(true);
    expect(nearHarvest(HARVEST_SPOT.x + 3, HARVEST_SPOT.y)).toBe(false);
  });

  it('기념품: 목표를 채우고 5개 이상, 팔 수 없는 밖 꾸미기', () => {
    expect(harvestRewardOk(HARVEST_GOAL, HARVEST_MIN)).toBe(true);
    expect(harvestRewardOk(HARVEST_GOAL - 1, 100)).toBe(false);
    expect(harvestRewardOk(HARVEST_GOAL, HARVEST_MIN - 1)).toBe(false);
    const item = itemById(HARVEST_REWARD.itemId)!;
    expect(item.kind).toBe('decor');
    expect(item.sellPrice).toBeFalsy();
    expect(decorAllowed('harvest_scarecrow', 'farm')).toBe(true);
    expect(decorAllowed('harvest_scarecrow', 'house')).toBe(false);
    expect(DECOR_POINTS.harvest_scarecrow).toBeGreaterThan(0);
  });

  it('보관 의뢰 id, 알림', () => {
    expect(harvestProjectYear(harvestProject(3))).toBe(3);
    expect(harvestProjectYear('market')).toBeNull();
    expect(harvestProjectYear('harvest-x')).toBeNull();
    expect(harvestNotice(autumn(22), false)).toContain('시작');
    expect(harvestNotice(autumn(23), false)).toBeNull();
    expect(harvestNotice(autumn(23), true)).toContain('6일 남음');
    expect(harvestNotice(autumn(10), true)).toBeNull();
  });
});
