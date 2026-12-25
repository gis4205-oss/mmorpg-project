// 악기 (instruments.ts): 음 번호, 너무 빠른 음, 합주 거리, 파는 곳
import { describe, expect, it } from 'vitest';
import {
  ENSEMBLE_RANGE,
  INSTRUMENT_IDS,
  NOTE_BURST,
  NOTE_PER_SEC,
  TILE_SIZE,
  buyerOf,
  inEnsemble,
  isNote,
  itemById,
  itemUses,
  noteBudget,
  sellerOf,
} from '../src/index.ts';

describe('악기', () => {
  it('셋 다 목공방에서만 팔고, 되팔 수 없고, 쓰는 법이 나옴', () => {
    for (const id of INSTRUMENT_IDS) {
      expect(itemById(id)?.instrument).toBe(id);
      expect(sellerOf(id)).toBe('carpenter');
      expect(buyerOf(id)).toBeNull();
      expect(itemUses(id).join()).toContain('1~8');
    }
  });

  it('음은 0~7', () => {
    expect([0, 7].every(isNote)).toBe(true);
    expect([-1, 8, 1.5, '1', null, NaN].some(isNote)).toBe(false);
  });

  it('몰아 치면 막히고, 쉬면 다시 참 (한도보다 더 쌓이지 않음)', () => {
    let left = NOTE_BURST;
    for (let i = 0; i < NOTE_BURST; i++) left = noteBudget(left, 0, 0)!;
    expect(left).toBe(0);
    expect(noteBudget(left, 0, 0)).toBeNull();
    expect(noteBudget(left, 0, 1000)).toBeCloseTo(NOTE_PER_SEC - 1);
    expect(noteBudget(left, 0, 3_600_000)).toBe(NOTE_BURST - 1);
    // 시계가 거꾸로 가도 줄지 않음
    expect(noteBudget(5, 1000, 0)).toBe(4);
  });

  it('합주 거리', () => {
    const a = { x: 0, y: 0 };
    expect(inEnsemble(a, { x: ENSEMBLE_RANGE * TILE_SIZE, y: 0 })).toBe(true);
    expect(inEnsemble(a, { x: ENSEMBLE_RANGE * TILE_SIZE + 1, y: 0 })).toBe(false);
  });
});
