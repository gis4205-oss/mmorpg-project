// 가방에 물건이 새로 들어온 것만 골라냄 (수확 손맛: 머리 위 "+N"과 칸 반짝임)
import { describe, expect, it } from 'vitest';
import { itemGains } from '../src/ui/inventory.ts';

const s = (itemId: string, quantity: number) => ({ itemId, quantity });

describe('itemGains', () => {
  it('수확: 있던 칸이 늘거나 빈 칸에 새로 생기면 그만큼', () => {
    expect(itemGains([s('potato', 2), null], [s('potato', 3), null], [0])).toEqual([
      { itemId: 'potato', n: 1, slots: [0] },
    ]);
    expect(itemGains([null, null], [null, s('carp', 1)], [1])).toEqual([
      { itemId: 'carp', n: 1, slots: [1] },
    ]);
  });

  it('칸 옮기기·바꾸기·정리(합치기)는 늘어난 게 없어서 빈 목록', () => {
    expect(itemGains([s('potato', 3), null], [null, s('potato', 3)], [0, 1])).toEqual([]);
    expect(
      itemGains([s('potato', 3), s('carp', 1)], [s('carp', 1), s('potato', 3)], [0, 1]),
    ).toEqual([]);
    expect(itemGains([s('wood', 4), s('wood', 5)], [s('wood', 9), null], [0, 1])).toEqual([]);
  });

  it('쓰거나 판 것(줄어듦)은 빼고, 같은 업데이트에서 다른 것이 늘면 그것만', () => {
    expect(
      itemGains([s('potato_seed', 5), null], [s('potato_seed', 4), s('potato', 1)], [0, 1]),
    ).toEqual([{ itemId: 'potato', n: 1, slots: [1] }]);
  });
});
