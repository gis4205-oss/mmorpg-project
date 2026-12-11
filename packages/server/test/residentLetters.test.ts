// 주민 편지 (shared residentLetters.ts): 하트 3 이상 주민이 사흘에 한 번 우편함으로 안부 편지, 하루 한 통
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  LETTER_TITLE,
  LETTER_BOOK_STYLE,
  LETTER_WRITERS,
  letterNote,
  type CollectionMessage,
  LETTER_EVERY_DAYS,
  REPLY_POINTS,
  REPLY_PICKS,
  REPLY_GIFTS,
  letterSender,
  tileCenter,
  type MailInfo,
  type MailMessage,
  LETTER_ROOM,
  MAIL_INBOX_MAX,
  MESSAGE,
  RESIDENT_LETTERS,
  emptyBag,
  emptyInventory,
  emptySkills,
  residentById,
  type ResidentBonds,
  letterNoteText,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2666;

describe('주민 편지', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const setBonds = async (characterId: string, residents: ResidentBonds) =>
    t.store.saveEconomy(
      characterId,
      {
        gold: 0,
        inventoryReady: true,
        inventory: emptyInventory(),
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
        residents,
      },
      [],
    );

  it('편지 날 친한 주민의 편지 한 통, 다시 들어와도 같은 날은 또 없음, 하트가 모자라면 없음', async () => {
    // 편지 날로 (사흘에 한 번)
    const skip = (LETTER_EVERY_DAYS - (clock.today() % LETTER_EVERY_DAYS)) % LETTER_EVERY_DAYS;
    if (skip) clock.addDays(skip);
    const u = await t.makeUser('lt1');
    const far = await t.makeUser('lt2');
    await setBonds(u.character.id, { bori: { points: 300, talkDay: -1, gifted: 3 } });
    await setBonds(far.character.id, { bori: { points: 299, talkDay: -1, gifted: 2 } });
    const join = async (token: string) => {
      const sdk = new Client(`http://localhost:${PORT}`);
      sdk.auth.token = token;
      const room: Room = await sdk.joinOrCreate('town', {});
      const notices: string[] = [];
      room.onMessage('*', () => {});
      room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
      room.send(MESSAGE.hello, {});
      return { room, notices };
    };
    const a = await join(u.token);
    await vi.waitFor(() => expect(a.notices.some((n) => n.includes('편지가 왔어요'))).toBe(true));
    const mails = await t.store.listMail(u.character.id);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ fromName: residentById('bori')!.name, gold: 0, quantity: 0 });
    expect(mails[0]!.text.startsWith(RESIDENT_LETTERS.bori!.open)).toBe(true);
    await a.room.leave();

    const b = await join(u.token);
    await new Promise((r) => setTimeout(r, 400));
    expect(b.notices.some((n) => n.includes('편지가 왔어요'))).toBe(false);
    expect(await t.store.listMail(u.character.id)).toHaveLength(1);
    await b.room.leave();

    const c = await join(far.token);
    await new Promise((r) => setTimeout(r, 400));
    expect(c.notices.some((n) => n.includes('편지가 왔어요'))).toBe(false);
    expect(await t.store.listMail(far.character.id)).toHaveLength(0);
    await c.room.leave();

    // 다음 날은 편지 날이 아님
    clock.addDays(1);
    const d = await join(u.token);
    await new Promise((r) => setTimeout(r, 400));
    expect(await t.store.listMail(u.character.id)).toHaveLength(1);
    await d.room.leave();
  });
  it('우편함이 거의 차면(남은 자리 LETTER_ROOM 이하) 안부 편지는 쉼', async () => {
    const skip = (LETTER_EVERY_DAYS - (clock.today() % LETTER_EVERY_DAYS)) % LETTER_EVERY_DAYS;
    if (skip) clock.addDays(skip);
    const u = await t.makeUser('lt3');
    await setBonds(u.character.id, { bori: { points: 300, talkDay: -1, gifted: 3 } });
    const filler = Array.from({ length: MAIL_INBOX_MAX - LETTER_ROOM }, (_, i) => ({
      toCharacterId: u.character.id,
      fromCharacterId: 'system',
      fromName: '시험',
      text: `채움 ${i}`,
      quantity: 0,
      gold: 0,
    }));
    await t.store.claimServerState(`fill:${u.character.id}`, true, filler);
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    room.onMessage('*', () => {});
    room.send(MESSAGE.hello, {});
    await new Promise((r) => setTimeout(r, 500));
    expect(await t.store.listMail(u.character.id)).toHaveLength(MAIL_INBOX_MAX - LETTER_ROOM);
    await room.leave();
  });
  it('답장: 우편함 앞에서 주민 편지에 한 번, 친밀도 +5, 다음 편지 첫머리에 답이 오고 지워짐', async () => {
    const skip = (LETTER_EVERY_DAYS - (clock.today() % LETTER_EVERY_DAYS)) % LETTER_EVERY_DAYS;
    if (skip) clock.addDays(skip);
    const u = await t.makeUser('lt4', { map: 'town', ...tileCenter({ tileX: 25, tileY: 17 }) });
    await setBonds(u.character.id, { bori: { points: 300, talkDay: -1, gifted: 3 } });
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const notices: string[] = [];
    let letters: MailInfo[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
    room.onMessage(MESSAGE.mail, (m: MailMessage) => (letters = m.letters ?? letters));
    room.send(MESSAGE.hello, {});
    await vi.waitFor(() => expect(notices.some((n) => n.includes('편지가 왔어요'))).toBe(true));
    const [mail] = await t.store.listMail(u.character.id);
    expect(mail!.fromCharacterId).toBe(letterSender('bori'));
    room.send(MESSAGE.mailOpen);
    await vi.waitFor(() => expect(letters[0]?.reply).toBe(true));

    // 이상한 번호는 무시, 바른 답장은 한 번만 (두 번 보내도)
    room.send(MESSAGE.residentReply, { id: mail!.id, pick: 5 });
    room.send(MESSAGE.residentReply, { id: mail!.id, pick: 1 });
    room.send(MESSAGE.residentReply, { id: mail!.id, pick: 2 });
    await vi.waitFor(() => expect(notices.some((n) => n.includes('답장을 보냈어요'))).toBe(true));
    await new Promise((r) => setTimeout(r, 300));
    expect(notices.filter((n) => n.includes('답장을 보냈어요'))).toHaveLength(1);
    expect(letters[0]?.reply).toBeUndefined();
    await room.leave();
    await new Promise((r) => setTimeout(r, 300));
    let eco = await t.store.loadEconomy(u.character.id);
    expect(eco.residents?.bori).toMatchObject({ points: 300 + REPLY_POINTS, replied: mail!.id });
    const pick = eco.residents!.bori!.replyPick!;
    expect([1, 2]).toContain(pick);

    // 다음 편지 날: 첫머리에 답, 보낸 뒤 replyPick 지움
    clock.addDays(LETTER_EVERY_DAYS);
    const again = await sdk.joinOrCreate('town', {});
    again.onMessage('*', () => {});
    again.send(MESSAGE.hello, {});
    await vi.waitFor(async () => expect(await t.store.listMail(u.character.id)).toHaveLength(2));
    const newest = (await t.store.listMail(u.character.id)).find((m) => m.id !== mail!.id)!;
    expect(newest.text).toContain(RESIDENT_LETTERS.bori!.echo[pick]!);
    await again.leave();
    await new Promise((r) => setTimeout(r, 300));
    eco = await t.store.loadEconomy(u.character.id);
    expect(eco.residents?.bori?.replyPick).toBeUndefined();
    expect(eco.residents?.bori?.replied).toBe(mail!.id);
  });

  it('계절 인사 답장, 하트 5 주민은 다음 편지에 작은 선물 (우편함에서 받음)', async () => {
    const skip = (LETTER_EVERY_DAYS - (clock.today() % LETTER_EVERY_DAYS)) % LETTER_EVERY_DAYS;
    if (skip) clock.addDays(skip);
    const u = await t.makeUser('lt5', { map: 'town', ...tileCenter({ tileX: 25, tileY: 17 }) });
    await setBonds(u.character.id, { bori: { points: 500, talkDay: -1, gifted: 5 } });
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const notices: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
    room.send(MESSAGE.hello, {});
    await vi.waitFor(() => expect(notices.some((n) => n.includes('편지가 왔어요'))).toBe(true));
    const [mail] = await t.store.listMail(u.character.id);
    // 답장을 받기 전 편지엔 선물이 없음
    expect(mail!.itemId).toBeUndefined();
    room.send(MESSAGE.residentReply, { id: mail!.id, pick: REPLY_PICKS });
    room.send(MESSAGE.residentReply, { id: mail!.id, pick: 3 });
    await vi.waitFor(() => expect(notices.some((n) => n.includes('답장을 보냈어요'))).toBe(true));
    await room.leave();
    await new Promise((r) => setTimeout(r, 300));
    expect((await t.store.loadEconomy(u.character.id)).residents?.bori?.replyPick).toBe(3);

    clock.addDays(LETTER_EVERY_DAYS);
    const again: Room = await sdk.joinOrCreate('town', {});
    const notices2: string[] = [];
    again.onMessage('*', () => {});
    again.onMessage(MESSAGE.notice, (m: { text: string }) => notices2.push(m.text));
    again.send(MESSAGE.hello, {});
    await vi.waitFor(async () => expect(await t.store.listMail(u.character.id)).toHaveLength(2));
    const newest = (await t.store.listMail(u.character.id)).find((m) => m.id !== mail!.id)!;
    expect(newest.text).toContain(RESIDENT_LETTERS.bori!.echo[3]!);
    expect(newest.text).toContain(REPLY_GIFTS.bori!.line);
    expect(newest).toMatchObject({
      itemId: REPLY_GIFTS.bori!.itemId,
      quantity: REPLY_GIFTS.bori!.quantity,
      gold: 0,
    });
    // 우편함에서 받기
    again.send(MESSAGE.mailClaim, { req: 'gift1', id: newest.id });
    await vi.waitFor(() => expect(notices2.some((n) => n.includes('받았어요'))).toBe(true));
    await again.leave();
    await new Promise((r) => setTimeout(r, 300));
    const eco = await t.store.loadEconomy(u.character.id);
    // 편지 모음첩: 두 통의 재료가 남고, 다시 만든 글이 받은 편지와 같음 (선물 편지 표시)
    const notes = eco.collection?.letters ?? [];
    expect(notes).toHaveLength(2);
    expect(letterNoteText(notes[0]!)).toBe(mail!.text);
    expect(letterNoteText(notes[1]!)).toBe(newest.text);
    expect(notes[1]).toMatchObject({ r: 'bori', p: 3, g: true });
    expect(
      eco.inventory.some(
        (x) => x?.itemId === REPLY_GIFTS.bori!.itemId && x.quantity === REPLY_GIFTS.bori!.quantity,
      ),
    ).toBe(true);

    // 같은 답장(편지 번호)으로는 선물을 다시 주지 않음 — 접속 인계로 replyPick이 지워지지 않고 남았어도
    expect(eco.residents?.bori?.replyPick).toBeUndefined();
    await t.store.saveEconomy(
      u.character.id,
      { ...eco, residents: { ...eco.residents, bori: { ...eco.residents!.bori!, replyPick: 3 } } },
      [],
    );
    clock.addDays(LETTER_EVERY_DAYS);
    const third: Room = await sdk.joinOrCreate('town', {});
    third.onMessage('*', () => {});
    third.send(MESSAGE.hello, {});
    await vi.waitFor(async () => expect(await t.store.listMail(u.character.id)).toHaveLength(3));
    const last = (await t.store.listMail(u.character.id)).sort((a, b) => b.id - a.id)[0]!;
    expect(last.itemId).toBeUndefined();
    expect(last.text).not.toContain(REPLY_GIFTS.bori!.line);
    await third.leave();
  });
  it('편지 모음첩: 마지막 주민의 편지가 오면 칭호 "편지 친구", ★ 켜고 끄기·없는 편지는 안 됨, 저장', async () => {
    const skip = (LETTER_EVERY_DAYS - (clock.today() % LETTER_EVERY_DAYS)) % LETTER_EVERY_DAYS;
    if (skip) clock.addDays(skip);
    const u = await t.makeUser('lt9');
    const ctx = { season: 'spring', weather: 'sunny', houseLevel: 0, fishKinds: 0 } as const;
    // bori 말고 다른 주민의 편지는 이미 모음첩에
    const others = LETTER_WRITERS.filter((r) => r !== 'bori').map((r, i) =>
      letterNote(r, i + 1, ctx),
    );
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: emptyInventory(),
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
        residents: { bori: { points: 300, talkDay: -1, gifted: 3 } },
        collection: { found: {}, rewarded: 0, filled: true, letters: others },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const notices: string[] = [];
    let col: CollectionMessage | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => (col = m));
    room.send(MESSAGE.hello, {});
    await vi.waitFor(() =>
      expect(notices.some((n) => n.includes(`새 칭호: "${LETTER_TITLE}"`))).toBe(true),
    );
    const st = room.state as { players: Map<string, { title: string }> };
    // 칭호는 방 상태로 (알림보다 조금 늦게 올 수 있음)
    await vi.waitFor(() => expect(st.players.get(room.sessionId)?.title).toBe(LETTER_TITLE));
    const today = clock.today();
    // ★ 켜기 → 끄기 → 다시 켜기
    room.send(MESSAGE.letterKeep, { d: today });
    await vi.waitFor(() => expect(col?.letters?.find((n) => n.d === today)?.k).toBe(true));
    room.send(MESSAGE.letterKeep, { d: 1 });
    await vi.waitFor(() => expect(col?.letters?.find((n) => n.d === 1)?.k).toBe(true));
    room.send(MESSAGE.letterKeep, { d: 1 });
    await vi.waitFor(() => expect(col?.letters?.find((n) => n.d === 1)?.k).toBeUndefined());
    room.send(MESSAGE.letterKeep, { d: 9999 });
    await vi.waitFor(() => expect(notices.at(-1)).toContain('모음첩에 없는 편지'));
    room.send(MESSAGE.letterKeep, { d: 'x' });
    await room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.letters?.filter((n) => n.k).map((n) => n.d)).toEqual([today]);
    });
  });
  it('모음첩 꾸미기: 주민마다 ★를 처음 달면 스티커, 다섯 모두면 편지지 벽지, 표지·스티커 고르기 저장', async () => {
    const u = await t.makeUser('lt11');
    const ctx = { season: 'spring', weather: 'sunny', houseLevel: 0, fishKinds: 0 } as const;
    // 편지 12통 (주민 다섯이 돌아가며) — 들꽃 무늬 표지(10통)까지
    const notes = Array.from({ length: 12 }, (_, i) =>
      letterNote(LETTER_WRITERS[i % LETTER_WRITERS.length]!, i + 1, ctx),
    );
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: emptyInventory(),
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
        collection: { found: {}, rewarded: 0, filled: true, letters: notes },
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const notices: string[] = [];
    let col: CollectionMessage | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => (col = m));
    room.send(MESSAGE.hello, {});
    room.send(MESSAGE.collection);
    await vi.waitFor(() => expect(col?.letters).toHaveLength(12));
    // 없는 스티커는 못 붙임
    room.send(MESSAGE.letterCover, { c: 0, s: ['bori'] });
    await vi.waitFor(() => expect(notices.at(-1)).toContain('없는 스티커'));
    // 첫 다섯 통(주민 다섯)에 ★ → 스티커 다섯, 마지막에 벽지
    for (let d = 1; d <= LETTER_WRITERS.length; d++) {
      room.send(MESSAGE.letterKeep, { d });
      await vi.waitFor(() => expect(col?.stickers).toHaveLength(d));
    }
    expect(notices.filter((n) => n.includes('스티커') && n.includes('얻었어요'))).toHaveLength(
      LETTER_WRITERS.length,
    );
    await vi.waitFor(() => expect(notices.some((n) => n.includes('편지지 벽지'))).toBe(true));
    // ★를 풀었다 다시 달아도 스티커 알림은 다시 없음
    const before = notices.length;
    room.send(MESSAGE.letterKeep, { d: 1 });
    await vi.waitFor(() => expect(col?.letters?.find((n) => n.d === 1)?.k).toBeUndefined());
    room.send(MESSAGE.letterKeep, { d: 1 });
    await vi.waitFor(() => expect(col?.letters?.find((n) => n.d === 1)?.k).toBe(true));
    expect(notices.length).toBe(before);
    expect(col!.stickers).toHaveLength(LETTER_WRITERS.length);
    // 표지: 별빛 무늬(30통)는 아직, 들꽃 무늬 + 스티커 셋은 됨
    room.send(MESSAGE.letterCover, { c: 3, s: [] });
    await vi.waitFor(() => expect(notices.at(-1)).toContain('30통'));
    room.send(MESSAGE.letterCover, { c: 1, s: ['bori', 'neoul', 'solip'] });
    await vi.waitFor(() => expect(col?.cover).toEqual({ c: 1, s: ['bori', 'neoul', 'solip'] }));
    room.send(MESSAGE.letterCover, 'x');
    await room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.cover).toEqual({ c: 1, s: ['bori', 'neoul', 'solip'] });
      expect(eco.collection?.stickers).toHaveLength(LETTER_WRITERS.length);
      expect(eco.house?.owned).toContain(LETTER_BOOK_STYLE);
    });
  });
  it('편지를 보내는 사이 접속이 넘어가면 새 접속의 다음 인사 때 모음첩에 넣음', async () => {
    const skip = (LETTER_EVERY_DAYS - (clock.today() % LETTER_EVERY_DAYS)) % LETTER_EVERY_DAYS;
    if (skip) clock.addDays(skip);
    const u = await t.makeUser('lt10');
    await setBonds(u.character.id, { bori: { points: 300, talkDay: -1, gifted: 3 } });
    const today = clock.today();
    const orig = t.store.claimServerState.bind(t.store);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let held = false;
    const spy = vi.spyOn(t.store, 'claimServerState').mockImplementation(async (...args) => {
      const keys = typeof args[0] === 'string' ? [args[0]] : args[0];
      if (!held && keys.includes(`letter:${u.character.id}:${today}`)) {
        held = true;
        await gate;
      }
      return orig(...args);
    });
    const open = async () => {
      const sdk = new Client(`http://localhost:${PORT}`);
      sdk.auth.token = u.token;
      const room: Room = await sdk.joinOrCreate('town', {});
      let col: CollectionMessage | null = null;
      room.onMessage('*', () => {});
      room.onMessage(MESSAGE.collection, (m: CollectionMessage) => (col = m));
      return { room, col: () => col as CollectionMessage | null };
    };
    try {
      const a = await open();
      a.room.send(MESSAGE.hello, {});
      await vi.waitFor(() => expect(held).toBe(true));
      // 편지 저장이 끝나기 전에 다른 창으로 접속 (a는 밀려남)
      const b = await open();
      release();
      await vi.waitFor(async () => expect(await t.store.listMail(u.character.id)).toHaveLength(1));
      await new Promise((r) => setTimeout(r, 200));
      b.room.send(MESSAGE.hello, {});
      await vi.waitFor(() =>
        expect(b.col()?.letters?.some((n) => n.r === 'bori' && n.d === today)).toBe(true),
      );
      await b.room.leave();
    } finally {
      spy.mockRestore();
    }
  });
});
