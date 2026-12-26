import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  GIVE_MIN_XP,
  MAIL_POSTAGE,
  MESSAGE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type MailInfo,
  type MailMessage,
  type MailboxMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { MemoryStore } from '../src/store.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2615;
const AT_MAILBOX = { map: 'town', ...tileCenter({ tileX: 25, tileY: 17 }) };
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

interface Session {
  room: Room;
  slots: Inventory;
  gold: number;
  letters: MailInfo[] | null;
  unread: number | null;
  sent: number;
  notices: NoticeMessage[];
}

describe('우편함', () => {
  let t: Booted;
  let req = 0;
  let n = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT);
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(items: [string, number][], gold: number, at = AT_MAILBOX, skilled = true) {
    const u = await t.makeUser(`ml${++n}`, at);
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold,
        inventoryReady: true,
        inventory,
        shipping: [],
        // 물건·골드를 주려면 숙련도가 조금 있어야 함 (GIVE_MIN_XP)
        skills: skilled ? { ...emptySkills(), cooking: GIVE_MIN_XP } : emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    return u;
  }

  async function join(u: User): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('town', {});
    const s: Session = {
      room,
      slots: [],
      gold: 0,
      letters: null,
      unread: null,
      sent: 0,
      notices: [],
    };
    for (const type of [MESSAGE.clock, MESSAGE.skills, MESSAGE.gathered, MESSAGE.projects])
      room.onMessage(type, () => {});
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
      s.slots = [...m.slots];
      s.gold = m.gold;
    });
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
      if (m.gold !== undefined) s.gold = m.gold;
    });
    room.onMessage(MESSAGE.mail, (m: MailMessage) => {
      if (m.letters) s.letters = m.letters;
      if (m.sent) s.sent++;
    });
    room.onMessage(MESSAGE.mailbox, (m: MailboxMessage) => (s.unread = m.unread));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.send(MESSAGE.inventory);
    await vi.waitFor(() => expect(s.unread).not.toBeNull());
    return s;
  }

  const slotOf = (s: Session, id: string) => s.slots.findIndex((x) => x?.itemId === id);
  const last = (s: Session) => s.notices.at(-1)?.text ?? '';
  const mails = () => (t.store as MemoryStore).mail;

  it('접속하지 않은 사람에게 물건·골드를 넣어 보내고, 다음 접속 때 받음 (한 번만)', async () => {
    const a = await user([['wild_berry', 8]], 500);
    const b = await user([], 0);
    const sa = await join(a);
    sa.room.send(MESSAGE.mailSend, {
      req: `m${++req}`,
      to: b.character.name.toUpperCase(),
      text: '산딸기 나눠요!',
      slot: slotOf(sa, 'wild_berry'),
      quantity: 5,
      gold: 100,
    });
    await vi.waitFor(() => expect(sa.sent).toBe(1));
    expect(sa.gold).toBe(500 - MAIL_POSTAGE - 100);
    expect(countItem(sa.slots, 'wild_berry')).toBe(3);
    expect(last(sa)).toContain('보냈어요');
    const logs = await t.store.goldLogs(a.character.id);
    expect(logs.at(-1)).toMatchObject({ reason: 'mail', delta: -110 });

    const sb = await join(b);
    expect(sb.unread).toBe(1);
    sb.room.send(MESSAGE.mailOpen);
    await vi.waitFor(() => expect(sb.letters).toHaveLength(1));
    expect(sb.unread).toBe(0);
    const letter = sb.letters![0]!;
    expect(letter).toMatchObject({ from: a.character.name, text: '산딸기 나눠요!', gold: 100 });
    // 받을 것이 남았으면 지울 수 없음
    sb.room.send(MESSAGE.mailDelete, { id: letter.id });
    await wait();
    expect(last(sb)).toContain('받은 뒤에');
    // 같은 편지를 두 번 받으려 해도 한 번만
    sb.room.send(MESSAGE.mailClaim, { req: `m${++req}`, id: letter.id });
    sb.room.send(MESSAGE.mailClaim, { req: `m${++req}`, id: letter.id });
    await vi.waitFor(() => expect(sb.letters?.[0]?.claimed).toBe(true));
    await wait();
    expect(countItem(sb.slots, 'wild_berry')).toBe(5);
    expect(sb.gold).toBe(100);
    sb.room.send(MESSAGE.mailClaim, { req: `m${++req}`, id: letter.id });
    await wait();
    expect(last(sb)).toContain('받을 것이 없는');
    expect(countItem(sb.slots, 'wild_berry')).toBe(5);
    // 받은 뒤에는 지울 수 있음
    sb.room.send(MESSAGE.mailDelete, { id: letter.id });
    await vi.waitFor(() => expect(sb.letters).toHaveLength(0));
    const eco = await t.store.loadEconomy(b.character.id);
    expect(countItem(eco.inventory, 'wild_berry')).toBe(5);
    expect(eco.gold).toBe(100);
    await sa.room.leave();
    await sb.room.leave();
  });

  it('접속해 있으면 깃발 알림이 바로 오고, 가방이 차 있으면 받지 못함 (편지는 그대로)', async () => {
    const a = await user([['stone', 3]], 100);
    const full: [string, number][] = Array.from({ length: 24 }, (_, i) => [
      i % 2 ? 'wood' : 'pinecone',
      99,
    ]);
    const b = await user(full, 0);
    const sa = await join(a);
    const sb = await join(b);
    expect(sb.unread).toBe(0);
    sa.room.send(MESSAGE.mailSend, {
      req: `m${++req}`,
      to: b.character.name,
      text: '돌 받아',
      slot: slotOf(sa, 'stone'),
      quantity: 3,
    });
    await vi.waitFor(() => expect(sb.unread).toBe(1));
    sb.room.send(MESSAGE.mailOpen);
    await vi.waitFor(() => expect(sb.letters).toHaveLength(1));
    sb.room.send(MESSAGE.mailClaim, { req: `m${++req}`, id: sb.letters![0]!.id });
    await wait();
    expect(last(sb)).toContain('자리가 없어요');
    expect(mails().find((m) => m.id === sb.letters![0]!.id)?.claimedAt).toBeNull();
    await sa.room.leave();
    await sb.room.leave();
  });

  it('보낼 수 없는 경우: 도구, 골드 부족, 나 자신, 없는 이름, 우편함에서 멀리', async () => {
    const other = await user([], 0);
    // 보내기 간격 제한은 계정별이라 경우마다 다른 사람이 보냄
    const tryOnce = async (items: [string, number][], gold: number, m: object, at = AT_MAILBOX) => {
      const s = await join(await user(items, gold, at));
      s.room.send(MESSAGE.mailSend, { req: `m${++req}`, text: '안녕', ...m });
      await vi.waitFor(() => expect(last(s)).not.toBe(''));
      await s.room.leave();
      return { text: last(s), gold: s.gold, slots: s.slots };
    };
    const before = mails().length;
    const tool = await tryOnce([['hoe', 1]], 500, {
      to: other.character.name,
      slot: 0,
      quantity: 1,
    });
    expect(tool.text).toContain('도구');
    expect(tool.gold).toBe(500);
    const poor = await tryOnce([], 5, { to: other.character.name });
    expect(poor.text).toContain('골드가 모자라요');
    const ghost = await tryOnce([], 500, { to: '없는사람' });
    expect(ghost.text).toContain('없어요');
    const far = await tryOnce(
      [],
      500,
      { to: other.character.name },
      { map: 'town', ...tileCenter({ tileX: 40, tileY: 30 }) },
    );
    expect(far.text).toContain('우편함 가까이');
    expect(mails()).toHaveLength(before);

    const me = await user([], 500);
    const sm = await join(me);
    sm.room.send(MESSAGE.mailSend, { req: `m${++req}`, to: me.character.name, text: '나야' });
    await vi.waitFor(() => expect(last(sm)).toContain('나에게는'));
    await sm.room.leave();
  });

  it('갓 만든 캐릭터는 물건·골드를 넣을 수 없고 글만 보냄 (부캐 골드 넘기기 막기)', async () => {
    const main = await user([], 0);
    const alt = await join(await user([['wild_berry', 5]], 500, AT_MAILBOX, false));
    const before = mails().length;
    alt.room.send(MESSAGE.mailSend, {
      req: `m${++req}`,
      to: main.character.name,
      text: '골드',
      gold: 400,
    });
    await vi.waitFor(() => expect(last(alt)).toContain('숙련도 합이'));
    expect(mails()).toHaveLength(before);
    // 막힌 편지는 보내기 간격에 세지 않음
    alt.room.send(MESSAGE.mailSend, { req: `m${++req}`, to: main.character.name, text: '안녕' });
    await vi.waitFor(() => expect(mails()).toHaveLength(before + 1), { timeout: 3000 });
    await alt.room.leave();
  });

  it('저장 뒤 알림·목록 조회가 실패해도 보낸 것·받은 것은 되돌리지 않음 (복제·소실 없음)', async () => {
    const a = await user([['wild_berry', 4]], 300);
    const b = await user([], 0);
    const sa = await join(a);
    const sb = await join(b);
    // 보내기: 편지는 저장됐는데 받는 사람 우편함 수 조회가 실패
    // (보내기 전 우편함 가득 찼는지 확인은 통과, 보낸 뒤 알림용 조회만 실패)
    const count = vi
      .spyOn(t.store, 'countMail')
      .mockResolvedValueOnce({ total: 0, unread: 0 })
      .mockRejectedValueOnce(new Error('조회 실패'));
    sa.room.send(MESSAGE.mailSend, {
      req: `m${++req}`,
      to: b.character.name,
      text: '받아요',
      slot: slotOf(sa, 'wild_berry'),
      quantity: 4,
      gold: 50,
    });
    await vi.waitFor(() => expect(sa.sent).toBe(1));
    await wait(400);
    count.mockRestore();
    expect(countItem(sa.slots, 'wild_berry')).toBe(0);
    expect(sa.gold).toBe(300 - MAIL_POSTAGE - 50);
    const ecoA = await t.store.loadEconomy(a.character.id);
    expect(countItem(ecoA.inventory, 'wild_berry')).toBe(0);
    expect(ecoA.gold).toBe(300 - MAIL_POSTAGE - 50);
    // 받기: 받음 표시는 저장됐는데 우편함 목록 다시 보내기가 실패
    sb.room.send(MESSAGE.mailOpen);
    await vi.waitFor(() => expect(sb.letters).toHaveLength(1));
    const list = vi.spyOn(t.store, 'listMail').mockRejectedValueOnce(new Error('목록 실패'));
    sb.room.send(MESSAGE.mailClaim, { req: `m${++req}`, id: sb.letters![0]!.id });
    await vi.waitFor(() => expect(last(sb)).toContain('받았어요'));
    await wait(400);
    list.mockRestore();
    expect(countItem(sb.slots, 'wild_berry')).toBe(4);
    expect(sb.gold).toBe(50);
    const ecoB = await t.store.loadEconomy(b.character.id);
    expect(countItem(ecoB.inventory, 'wild_berry')).toBe(4);
    expect(ecoB.gold).toBe(50);
    await sa.room.leave();
    await sb.room.leave();
  });

  it('받기 저장이 끝나기 전에 받은 골드를 쓸 수 없음 (실패하면 쓴 적도 없음)', async () => {
    const a = await user([], 1000);
    const b = await user([], 0);
    const c = await user([], 0);
    const sa = await join(a);
    sa.room.send(MESSAGE.mailSend, {
      req: `m${++req}`,
      to: b.character.name,
      text: '용돈',
      gold: 500,
    });
    await vi.waitFor(() => expect(sa.sent).toBe(1));
    const sb = await join(b);
    sb.room.send(MESSAGE.mailOpen);
    await vi.waitFor(() => expect(sb.letters).toHaveLength(1));
    // 받기 저장이 느리게 실패: 그사이 받은 골드로 편지를 보내려 해도 저장이 끝난 뒤에 처리됨
    const claim = vi.spyOn(t.store, 'claimMail').mockImplementationOnce(async () => {
      await wait(300);
      throw new Error('받기 저장 실패');
    });
    const before = mails().length;
    sb.room.send(MESSAGE.mailClaim, { req: `m${++req}`, id: sb.letters![0]!.id });
    await wait(50);
    sb.room.send(MESSAGE.mailSend, {
      req: `m${++req}`,
      to: c.character.name,
      text: '넘김',
      gold: 400,
    });
    await vi.waitFor(() => expect(last(sb)).toContain('골드가 모자라요'), { timeout: 3000 });
    claim.mockRestore();
    expect(mails()).toHaveLength(before);
    expect(sb.gold).toBe(0);
    expect((await t.store.loadEconomy(b.character.id)).gold).toBe(0);
    await sa.room.leave();
    await sb.room.leave();
  });
  it('운영자 지급 편지의 골드는 "운영자" 이유로 남아 번 골드로 세지 않음', async () => {
    const b = await user([], 0);
    // 이름만 같은 플레이어의 편지는 그대로 편지
    for (const fromCharacterId of ['system', b.character.id])
      await t.store.sendSystemMail({
        toCharacterId: b.character.id,
        fromCharacterId,
        fromName: '운영자',
        text: '보상',
        quantity: 0,
        gold: 40_000,
      });
    const sb = await join(b);
    sb.room.send(MESSAGE.mailOpen);
    await vi.waitFor(() => expect(sb.letters).toHaveLength(2));
    for (const l of sb.letters!) {
      sb.room.send(MESSAGE.mailClaim, { req: `m${++req}`, id: l.id });
      await vi.waitFor(async () =>
        expect((await t.store.getMail(l.id, b.character.id))?.claimedAt).toBeTruthy(),
      );
    }
    const reasons = (await t.store.goldLogs(b.character.id)).slice(-2).map((l) => l.reason);
    expect(reasons.sort()).toEqual(['admin', 'mail']);
    await sb.room.leave();
  });
  it('편지 두 통을 한꺼번에 받다가 첫 통 저장이 실패하면, 둘째 통 저장에 첫 통 골드가 실리지 않음', async () => {
    const b = await user([], 0);
    for (const gold of [100, 20])
      await t.store.sendSystemMail({
        toCharacterId: b.character.id,
        fromCharacterId: b.character.id,
        fromName: '운영',
        text: '용돈',
        quantity: 0,
        gold,
      });
    const sb = await join(b);
    sb.room.send(MESSAGE.mailOpen);
    await vi.waitFor(() => expect(sb.letters).toHaveLength(2));
    const big = sb.letters!.find((l) => l.gold === 100)!;
    const small = sb.letters!.find((l) => l.gold === 20)!;
    // 편지 읽기를 느리게 해서 두 받기 요청이 겹치게, 첫 통 저장만 실패
    const real = t.store.getMail.bind(t.store);
    const get = vi.spyOn(t.store, 'getMail').mockImplementation(async (...args) => {
      await wait(100);
      return real(...args);
    });
    const claim = vi.spyOn(t.store, 'claimMail').mockImplementationOnce(async () => {
      await wait(300);
      throw new Error('첫 통 저장 실패');
    });
    sb.room.send(MESSAGE.mailClaim, { req: `m${++req}`, id: big.id });
    sb.room.send(MESSAGE.mailClaim, { req: `m${++req}`, id: small.id });
    await vi.waitFor(() => expect(last(sb)).toContain('받았어요'), { timeout: 3000 });
    get.mockRestore();
    claim.mockRestore();
    expect((await t.store.loadEconomy(b.character.id)).gold).toBe(20);
    expect(sb.gold).toBe(20);
    expect((await t.store.getMail(big.id, b.character.id))?.claimedAt).toBeFalsy();
    await sb.room.leave();
  });
  it('받기 요청 세 개가 겹쳐 가운데 것만 실패해도, 셋째 저장에 그 골드가 실리지 않음', async () => {
    const b = await user([], 0);
    for (const gold of [1, 100, 7])
      await t.store.sendSystemMail({
        toCharacterId: b.character.id,
        fromCharacterId: b.character.id,
        fromName: '운영',
        text: '용돈',
        quantity: 0,
        gold,
      });
    const sb = await join(b);
    sb.room.send(MESSAGE.mailOpen);
    await vi.waitFor(() => expect(sb.letters).toHaveLength(3));
    const ids = [1, 100, 7].map((g) => sb.letters!.find((l) => l.gold === g)!.id);
    const real = t.store.getMail.bind(t.store);
    const get = vi.spyOn(t.store, 'getMail').mockImplementation(async (...args) => {
      await wait(100);
      return real(...args);
    });
    const realClaim = t.store.claimMail.bind(t.store);
    const claim = vi.spyOn(t.store, 'claimMail').mockImplementation(async (id, ...rest) => {
      if (id === ids[1]) {
        await wait(200);
        throw new Error('가운데 저장 실패');
      }
      return realClaim(id, ...rest);
    });
    for (const id of ids) sb.room.send(MESSAGE.mailClaim, { req: `m${++req}`, id });
    await vi.waitFor(
      async () => expect((await t.store.getMail(ids[2]!, b.character.id))?.claimedAt).toBeTruthy(),
      { timeout: 5000 },
    );
    await wait(300);
    get.mockRestore();
    claim.mockRestore();
    expect((await t.store.loadEconomy(b.character.id)).gold).toBe(8);
    expect(sb.gold).toBe(8);
    await sb.room.leave();
  });
});
