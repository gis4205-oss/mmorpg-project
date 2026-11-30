import { describe, expect, it } from 'vitest';
import { SEASONS, cropById, itemById, startItemsFor } from '../src/index.ts';

describe('시작 아이템', () => {
  it('계절마다 그 계절에 심을 수 있는 씨앗을 줌', () => {
    for (const season of SEASONS) {
      const seed = startItemsFor(season).find((s) => itemById(s.itemId)?.kind === 'seed');
      const def = itemById(seed?.itemId);
      expect(def?.kind).toBe('seed');
      if (def?.kind === 'seed') expect(cropById(def.crop)?.season).toBe(season);
    }
    expect(startItemsFor('spring').map((s) => s.itemId)).toContain('spinach_seed');
  });
});
