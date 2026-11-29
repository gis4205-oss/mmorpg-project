import { describe, expect, it } from 'vitest';
import {
  CHAT_MAX_LENGTH,
  ChatLimiter,
  addItem,
  cleanChat,
  countItem,
  emptyInventory,
  exchange,
  filterBadWords,
  isNear,
  moveSlot,
  removeItem,
  validOffer,
  type Inventory,
} from '../src/index.ts';

function inv(...items: [string, number][]): Inventory {
  let i = emptyInventory();
  for (const [id, q] of items) i = addItem(i, id, q).inventory;
  return i;
}

describe('채팅', () => {
  it('공백·제어 문자를 정리하고 길이를 자름', () => {
    expect(cleanChat('  안녕\n\t  하세요\u0000  ')).toBe('안녕 하세요');
    expect(cleanChat('가'.repeat(300))).toHaveLength(CHAT_MAX_LENGTH);
    expect(cleanChat('   ')).toBe('');
  });

  it('금칙어는 *로 가림 (사이에 공백·기호를 넣어도)', () => {
    expect(filterBadWords('아 시발 진짜')).toBe('아 ** 진짜');
    expect(filterBadWords('씨 . 발')).toBe('*****');
    expect(filterBadWords('FUCK this')).toBe('**** this');
    expect(filterBadWords('감자 시장 가요')).toBe('감자 시장 가요');
  });

  it('도배 방지: 5초에 5개, 같은 말 3번까지', () => {
    const l = new ChatLimiter();
    for (let i = 0; i < 5; i++) expect(l.check(`말${i}`, 1000 + i)).toBeNull();
    expect(l.check('하나 더', 1010)).not.toBeNull();
    expect(l.check('시간 지남', 7000)).toBeNull();

    const same = new ChatLimiter();
    expect(same.check('ㅋ', 0)).toBeNull();
    expect(same.check('ㅋ', 2000)).toBeNull();
    expect(same.check('ㅋ', 4000)).toBeNull();
    expect(same.check('ㅋ', 6000)).not.toBeNull();
    expect(same.check('다른 말', 6100)).toBeNull();
  });

  it('근처 = 기준 화면 안', () => {
    expect(isNear({ x: 0, y: 0 }, { x: 240, y: 135 })).toBe(true);
    expect(isNear({ x: 0, y: 0 }, { x: 241, y: 0 })).toBe(false);
    expect(isNear({ x: 0, y: 0 }, { x: 0, y: 136 })).toBe(false);
  });
});

describe('거래 교환', () => {
  it('여러 칸에 걸친 아이템을 세고 뺌 (모자라면 그대로)', () => {
    let i = inv(['potato', 99], ['potato', 10]);
    expect(countItem(i, 'potato')).toBe(109);
    const r = removeItem(i, 'potato', 105);
    expect(r.ok).toBe(true);
    expect(countItem(r.inventory, 'potato')).toBe(4);
    i = r.inventory;
    expect(removeItem(i, 'potato', 5).ok).toBe(false);
    expect(countItem(i, 'potato')).toBe(4);
  });

  it('양쪽이 낸 것을 한 번에 바꿈, 골드 합계는 그대로', () => {
    const a = { inventory: inv(['potato', 5]), gold: 100 };
    const b = { inventory: inv(['strawberry', 3]), gold: 50 };
    const r = exchange(a, { items: [{ itemId: 'potato', quantity: 5 }], gold: 30 }, b, {
      items: [{ itemId: 'strawberry', quantity: 2 }],
      gold: 0,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(countItem(r.a.inventory, 'potato')).toBe(0);
    expect(countItem(r.a.inventory, 'strawberry')).toBe(2);
    expect(countItem(r.b.inventory, 'potato')).toBe(5);
    expect(countItem(r.b.inventory, 'strawberry')).toBe(1);
    expect(r.a.gold + r.b.gold).toBe(150);
    expect(r.b.gold).toBe(80);
    // 입력은 바뀌지 않음
    expect(countItem(a.inventory, 'potato')).toBe(5);
  });

  it('올린 뒤 칸을 옮겨도 개수만 보므로 복사되지 않음', () => {
    let aInv = inv(['potato', 10]);
    const offer = { items: [{ itemId: 'potato', quantity: 10 }], gold: 0 };
    // 거래 중에 칸을 이리저리 옮김
    aInv = moveSlot(aInv, 0, 15);
    aInv = moveSlot(aInv, 15, 3);
    const r = exchange(
      { inventory: aInv, gold: 0 },
      offer,
      { inventory: emptyInventory(), gold: 0 },
      {
        items: [],
        gold: 0,
      },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(countItem(r.a.inventory, 'potato') + countItem(r.b.inventory, 'potato')).toBe(10);
  });

  it('올린 뒤 팔아서 모자라면 아무것도 바뀌지 않음', () => {
    const a = { inventory: inv(['potato', 2]), gold: 0 };
    const b = { inventory: emptyInventory(), gold: 500 };
    const r = exchange(a, { items: [{ itemId: 'potato', quantity: 5 }], gold: 0 }, b, {
      items: [],
      gold: 100,
    });
    expect(r.ok).toBe(false);
  });

  it('받는 쪽 가방이 가득 차면 실패', () => {
    const full = emptyInventory();
    for (let k = 0; k < full.length; k++) full[k] = { itemId: 'hoe', quantity: 1 };
    const r = exchange(
      { inventory: inv(['potato', 1]), gold: 0 },
      { items: [{ itemId: 'potato', quantity: 1 }], gold: 0 },
      { inventory: full, gold: 0 },
      { items: [], gold: 0 },
    );
    expect(r.ok).toBe(false);
  });

  it('잘못된 내용은 거름', () => {
    expect(validOffer({ items: [], gold: 0 })).toBe(true);
    expect(validOffer({ items: [{ itemId: 'potato', quantity: 1 }], gold: 10 })).toBe(true);
    expect(validOffer({ items: [], gold: -1 })).toBe(false);
    expect(validOffer({ items: [{ itemId: 'nope', quantity: 1 }], gold: 0 })).toBe(false);
    expect(validOffer({ items: [{ itemId: 'potato', quantity: 0 }], gold: 0 })).toBe(false);
    expect(
      validOffer({
        items: [
          { itemId: 'potato', quantity: 1 },
          { itemId: 'potato', quantity: 1 },
        ],
        gold: 0,
      }),
    ).toBe(false);
    expect(validOffer(null)).toBe(false);
  });
});
