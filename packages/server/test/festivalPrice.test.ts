// 축제 중에 판매가가 바뀐 새 판으로 서버가 켜졌을 때 (festival.ts)
import { describe, expect, it } from 'vitest';
import { itemById, type Festival } from '@mmo/shared';
import { FestivalBoard } from '../src/festival.ts';
import type { SocialHub } from '../src/social.ts';
import type { Store } from '../src/store.ts';

const NOW = 1_000_000;
const carp = { characterId: 'a', name: '먼저', itemId: 'carp', score: 9_999, at: 1 };

/** 저장된 상태 (setServerState가 바꿈) */
let saved: { entries: { score: number }[] } | null = null;

async function board(festival: Partial<Festival>) {
  saved = null;
  const state = {
    festival: {
      id: 'f',
      name: '물고기 축제',
      theme: 'fish',
      startsAt: 0,
      endsAt: NOW + 1,
      ...festival,
    },
    entries: [carp],
  };
  const store = {
    getServerState: async () => state,
    setServerState: async (_: string, v: typeof saved) => void (saved = v),
  };
  const social = { broadcast: () => {} };
  const b = new FestivalBoard(store as unknown as Store, social as unknown as SocialHub, () => NOW);
  await b.ready;
  return b;
}

describe('축제 중에 값이 바뀌면', () => {
  it('이미 낸 것도 지금 값으로 → 새로 내는 사람과 같은 잣대', async () => {
    const b = await board({});
    const price = itemById('carp')!.sellPrice!;
    expect(b.message('a').mine).toEqual({ rank: 1, itemId: 'carp', score: price });
    // 축제가 끝난 뒤 다시 켜져도 같은 순위로 정산되게 저장까지
    expect(saved!.entries[0]!.score).toBe(price);
    const better = { characterId: 'b', name: '나중', itemId: 'golden_carp' };
    expect(await b.enter({ ...better, score: itemById('golden_carp')!.sellPrice! })).toEqual({
      ok: true,
      rank: 1,
    });
  });

  it('이미 끝난 축제의 점수는 그대로', async () => {
    const b = await board({ endsAt: NOW - 1 });
    expect(b.message('a').mine?.score).toBe(9_999);
    expect(saved).toBeNull();
  });
});
