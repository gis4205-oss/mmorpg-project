import { describe, expect, it } from 'vitest';
import {
  BAG_MAX,
  BAG_QUESTS,
  BAG_TICKET_MAX,
  addItem,
  cleanBag,
  countItem,
  currentQuest,
  emptyBag,
  emptyInventory,
  emptySkills,
  giveToQuest,
  inBag,
  itemById,
  nextTicketLevel,
  ticketProblem,
  ticketsEarned,
  totalLevel,
  validOffer,
  widen,
  type BagState,
} from '../src/index.ts';

const maxed: BagState = { size: BAG_TICKET_MAX, tickets: 3, questsDone: 0, progress: {} };

describe('가방 확장권', () => {
  it('숙련도 합계 8·12·16에서 한 장씩', () => {
    expect(totalLevel(emptySkills())).toBe(4);
    expect(ticketsEarned(7)).toBe(0);
    expect(ticketsEarned(8)).toBe(1);
    expect(ticketsEarned(15)).toBe(2);
    expect(ticketsEarned(40)).toBe(3);
    expect(nextTicketLevel(1)).toBe(12);
    expect(nextTicketLevel(3)).toBeNull();
  });

  it('쓰면 +2칸 (빈 칸을 뒤에), 30칸부터는 특수 의뢰로', () => {
    const w = widen(emptyInventory(), emptyBag());
    expect(w.bag.size).toBe(26);
    expect(w.inventory).toHaveLength(26);
    expect(inBag(w.inventory, 25)).toBe(true);
    expect(inBag(emptyInventory(), 25)).toBe(false);
    expect(ticketProblem(emptyBag())).toBeNull();
    expect(ticketProblem(maxed)).toContain('특수 의뢰');
  });

  it('귀속: 거래에 올릴 수 없고 팔 수 없음', () => {
    expect(itemById('bag_ticket')?.bound).toBe(true);
    expect(itemById('bag_ticket')?.sellPrice).toBeUndefined();
    expect(validOffer({ items: [{ itemId: 'bag_ticket', quantity: 1 }], gold: 0 })).toBe(false);
    expect(validOffer({ items: [{ itemId: 'wood', quantity: 1 }], gold: 0 })).toBe(true);
  });
});

describe('가방 특수 의뢰', () => {
  const xp18 = { farming: 1900, foraging: 1000, fishing: 250, cooking: 0 };

  it('확장권을 다 쓰고, 숙련도 합계가 되어야 받음', () => {
    expect(currentQuest(emptyBag(), xp18).locked).toContain('확장권');
    expect(currentQuest(maxed, emptySkills()).locked).toContain('18');
    const c = currentQuest(maxed, xp18);
    expect(c.quest?.id).toBe(BAG_QUESTS[0]!.id);
    expect(c.locked).toBeNull();
    const done = { ...maxed, size: BAG_MAX, questsDone: BAG_QUESTS.length };
    expect(currentQuest(done, xp18).locked).toContain('끝까지');
  });

  it('가진 만큼만 내고, 다 내면 +2칸', () => {
    let inv = emptyInventory();
    while (inv.length < 30) inv.push(null);
    inv = addItem(inv, 'wood', 70).inventory;
    inv = addItem(inv, 'pinecone', 20).inventory;
    inv = addItem(inv, 'wild_berry', 20).inventory;
    let bag = maxed;
    for (const id of ['wood', 'pinecone']) {
      const r = giveToQuest(bag, xp18, inv, id);
      if (!r.ok) throw new Error(r.reason);
      inv = r.inventory;
      bag = r.bag;
    }
    expect(countItem(inv, 'wood')).toBe(10);
    expect(bag.size).toBe(30);
    const again = giveToQuest(bag, xp18, inv, 'wood');
    expect(again.ok).toBe(false);
    const last = giveToQuest(bag, xp18, inv, 'wild_berry');
    if (!last.ok) throw new Error(last.reason);
    expect(last.bag).toEqual({ size: 32, tickets: 3, questsDone: 1, progress: {} });
    expect(last.inventory).toHaveLength(32);
    expect(giveToQuest(maxed, xp18, emptyInventory(), 'stone').ok).toBe(false);
  });

  it('DB 값 정리', () => {
    expect(cleanBag(null)).toEqual(emptyBag());
    expect(
      cleanBag({ size: 99, tickets: 9, questsDone: -1, progress: { wood: 3, nope: 2 } }),
    ).toEqual({ size: BAG_MAX, tickets: 3, questsDone: 0, progress: { wood: 3 } });
  });
});
