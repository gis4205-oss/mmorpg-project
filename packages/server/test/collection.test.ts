// 도감 (shared/src/collection.ts): 접속할 때 가진 것은 조용히 기록, 새로 얻으면 알림,
// 모은 수가 닿으면 골드 보상 한 번, DB에 저장
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  GIVE_MIN_XP,
  COLLECTIBLES,
  COLLECTION_MILESTONES,
  MESSAGE,
  addItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  tileCenter,
  type CollectionMessage,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2628;
const bush = mapInfo('forest').gather.find((p) => p.kind === 'bush')!;

describe('도감', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000), // 봄 1일
      saveIntervalMs: 60_000,
      rand: () => 0.999, // 행운 굴림 없음
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('가진 것은 조용히 채우고, 새로 얻으면 기록 + 10종째에 보상', async () => {
    const first = COLLECTION_MILESTONES[0]!;
    const owned = COLLECTIBLES.filter((i) => i.id !== 'wild_berry')
      .slice(0, first.count - 1)
      .map((i) => i.id);
    let inv = addItem(emptyInventory(), 'hoe', 1).inventory;
    for (const id of owned) inv = addItem(inv, id, 1).inventory;
    const u = await t.makeUser('book1', { map: 'forest', ...tileCenter(bush) });
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: inv,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );

    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('forest', {});
    const notices: NoticeMessage[] = [];
    let book: CollectionMessage | null = null;
    let gold = 0;
    for (const type of [
      MESSAGE.clock,
      MESSAGE.gathered,
      MESSAGE.skills,
      MESSAGE.act,
      MESSAGE.wardrobe,
    ])
      room.onMessage(type, () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m));
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => (book = m));
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => (gold = m.gold));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      if (m.gold !== undefined) gold = m.gold;
    });
    room.send(MESSAGE.collection);
    await vi.waitFor(() => expect(book).not.toBeNull());
    expect(Object.keys(book!.found).sort()).toEqual([...owned].sort());
    expect(book!.rewarded).toBe(0);
    expect(notices.some((n) => n.text.includes('도감'))).toBe(false);

    room.send(MESSAGE.gather, { pointId: bush.id, slot: 0 });
    await vi.waitFor(() => expect(book!.added).toEqual(['wild_berry']));
    expect(book!.rewarded).toBe(1);
    await vi.waitFor(() => expect(gold).toBe(first.gold));
    expect(notices.some((n) => n.text.includes('도감에 새로 기록: 산딸기'))).toBe(true);
    expect(notices.some((n) => n.text.includes(`도감 ${first.count}종 달성`))).toBe(true);

    // 다른 사람이 준 선물은 도감에 오르지 않음 (보상을 주고받아 모으는 것을 막음)
    const g = await t.makeUser('book2', { map: 'forest', ...tileCenter(bush) });
    await t.store.saveEconomy(
      g.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: addItem(emptyInventory(), 'rainbow_feather', 1).inventory,
        shipping: [],
        skills: { ...emptySkills(), cooking: GIVE_MIN_XP },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    const sdk2 = new Client(`http://localhost:${PORT}`);
    sdk2.auth.token = g.token;
    const giver = await sdk2.joinOrCreate('forest', {});
    giver.onMessage('*', () => {});
    await new Promise((r) => setTimeout(r, 200));
    const before = notices.length;
    giver.send(MESSAGE.gift, { req: 'g1', target: room.sessionId, slot: 0, quantity: 1 });
    await vi.waitFor(() => expect(notices.length).toBeGreaterThan(before));
    await new Promise((r) => setTimeout(r, 200));
    expect(book!.found['rainbow_feather']).toBeUndefined();
    expect(notices.some((n) => n.text.includes('무지개 깃털') && n.text.includes('도감'))).toBe(
      false,
    );
    await giver.leave();

    await room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(Object.keys(eco.collection?.found ?? {})).toHaveLength(first.count);
      expect(eco.collection?.rewarded).toBe(1);
      expect(eco.gold).toBe(first.gold);
    });
  });

  it('가구 도감: 접속할 때 가진·놓은 가구를 조용히 기록 (선물 받은 도감 아이템은 기록하지 않음), DB에 저장', async () => {
    let inv = addItem(emptyInventory(), 'hoe', 1).inventory;
    inv = addItem(inv, 'cupboard', 1).inventory;
    inv = addItem(inv, 'rainbow_feather', 1).inventory;
    const u = await t.makeUser('book3', { map: 'forest', ...tileCenter(bush) });
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: inv,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [
          { x: 3, y: 4, kind: 'bed', map: 'house' },
          { x: 5, y: 5, kind: 'fence' },
        ],
        bag: emptyBag(),
        // 도감은 이미 채웠음 (그 뒤 선물로 받은 무지개 깃털은 도감에 오르면 안 됨)
        collection: { found: {}, rewarded: 0, filled: true },
      },
      [],
      true,
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('forest', {});
    const notices: NoticeMessage[] = [];
    let book: CollectionMessage | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m));
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => (book = m));
    room.send(MESSAGE.collection);
    await vi.waitFor(() => expect(book).not.toBeNull());
    expect(Object.keys(book!.furniture ?? {}).sort()).toEqual(['bed', 'cupboard']);
    expect(book!.found['rainbow_feather']).toBeUndefined();
    expect(notices.some((n) => n.text.includes('가구 도감'))).toBe(false);

    // 선물로 받은 가구는 가구 도감에 바로 기록 (보상이 없어서)
    const g = await t.makeUser('book4', { map: 'forest', ...tileCenter(bush) });
    await t.store.saveEconomy(
      g.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: addItem(emptyInventory(), 'study_desk', 1).inventory,
        shipping: [],
        skills: { ...emptySkills(), cooking: GIVE_MIN_XP },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    const sdk2 = new Client(`http://localhost:${PORT}`);
    sdk2.auth.token = g.token;
    const giver = await sdk2.joinOrCreate('forest', {});
    giver.onMessage('*', () => {});
    await new Promise((r) => setTimeout(r, 200));
    giver.send(MESSAGE.gift, { req: 'g2', target: room.sessionId, slot: 0, quantity: 1 });
    await vi.waitFor(() => expect(book!.furniture?.['study_desk']).toBeDefined());
    expect(book!.added).toEqual(['study_desk']);
    expect(notices.some((n) => n.text.includes('가구 도감에 새로 기록: 책상'))).toBe(true);
    await giver.leave();
    await room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(Object.keys(eco.collection?.furniture ?? {}).sort()).toEqual([
        'bed',
        'cupboard',
        'study_desk',
      ]);
      expect(eco.collection?.found['rainbow_feather']).toBeUndefined();
      expect(eco.gold).toBe(0);
    });
  });
});
