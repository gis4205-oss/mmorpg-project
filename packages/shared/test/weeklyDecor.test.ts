// 이번 주 꾸미기: 주(KST 월요일 0시)마다 하나, 4주마다 다시, 값·되팔기·밖에만
import { describe, expect, it } from 'vitest';
import {
  DECOR_POINTS,
  WEEKLY_DECOR,
  WEEKLY_DECOR_PRICE,
  decorAllowed,
  itemById,
  itemSources,
  outdoorDecorStock,
  weekStart,
  weeklyDecorDaysLeft,
  weeklyDecorNextChange,
  weeklyDecorId,
  weeklyDecorStock,
  type DecorKind,
} from '../src/index.ts';

const WEEK = 7 * 24 * 60 * 60_000;

describe('이번 주 꾸미기', () => {
  it('한 주 동안 같고, 월요일 0시(KST)에 다음 것으로, 4주마다 다시', () => {
    const mon = weekStart(Date.UTC(2026, 11, 9, 3));
    const seen = new Set<string>();
    for (let w = 0; w < WEEKLY_DECOR.length; w++) {
      const start = mon + w * WEEK;
      const id = weeklyDecorId(start);
      expect(weeklyDecorId(start + WEEK - 1)).toBe(id);
      seen.add(id);
    }
    expect(seen.size).toBe(WEEKLY_DECOR.length);
    expect(weeklyDecorId(mon + WEEKLY_DECOR.length * WEEK)).toBe(weeklyDecorId(mon));
  });

  it('잡화점 값 1000G, 되팔면 1/4, 늘 파는 섬 꾸미기에는 없음', () => {
    const [item] = weeklyDecorStock();
    expect(item?.buyPrice).toBe(WEEKLY_DECOR_PRICE);
    for (const id of WEEKLY_DECOR) {
      expect(itemById(id)?.sellPrice).toBe(WEEKLY_DECOR_PRICE / 4);
      expect(itemById(id)?.buyPrice).toBeUndefined();
      expect(outdoorDecorStock().some((i) => i.id === id)).toBe(false);
      expect(decorAllowed(id as DecorKind, 'farm')).toBe(true);
      expect(decorAllowed(id as DecorKind, 'house')).toBe(false);
      expect(DECOR_POINTS[id as DecorKind]).toBe(7);
      expect(itemSources(id).join()).toContain('이번 주 꾸미기');
    }
  });

  it('바뀌기까지 남은 날 1~7', () => {
    const mon = weekStart(Date.UTC(2026, 11, 9, 3));
    expect(weeklyDecorDaysLeft(mon)).toBe(7);
    expect(weeklyDecorDaysLeft(mon + WEEK - 1)).toBe(1);
    expect(weeklyDecorNextChange(mon + 5)).toBe(mon + WEEK);
    expect(weeklyDecorId(weeklyDecorNextChange(mon))).not.toBe(weeklyDecorId(mon));
  });
});
