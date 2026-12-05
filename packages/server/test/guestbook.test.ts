// 집 구경 방명록 (shared/src/houseVisit.ts): 친구 집에 ♥·한마디, 주인은 보고 지우기, 낯선 사람은 못 들어감
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  tileCenter,
  type GuestbookMessage,
  type GuestVisitsMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { bootTestServer } from './helpers.ts';

const PORT = 2635;
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));
const at = { map: 'house', ...tileCenter({ tileX: 9, tileY: 9 }) };

describe('집 방명록', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(token: string, owner: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('house', { owner });
    const s = { room, notices: [] as string[], book: null as GuestbookMessage | null };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.guestbook, (m: GuestbookMessage) => (s.book = m));
    await wait(400);
    return s;
  }

  it('손님이 ♥·한마디를 남기면 주인에게 보이고 알림, 주인은 지울 수 있음', async () => {
    const owner = await t.makeUser('gb1', at);
    const guest = await t.makeUser('gb2', at);
    await t.store.addFriend(owner.character.id, guest.character.id);
    const o = await join(owner.token, owner.account.id);
    const g = await join(guest.token, owner.account.id);
    g.room.send(MESSAGE.guestbook);
    await wait();
    expect(g.book).toMatchObject({ ownerName: owner.character.name, likes: 0, entries: [] });

    g.room.send(MESSAGE.guestLike, { liked: true });
    await wait();
    expect(o.book?.likes).toBe(1);
    expect(o.notices.at(-1)).toContain('♥');
    g.room.send(MESSAGE.guestNote, { text: '  난로가   참 아늑해요!  ' });
    await wait();
    expect(g.book?.entries).toEqual([
      expect.objectContaining({
        name: guest.character.name,
        liked: true,
        note: '난로가 참 아늑해요!',
      }),
    ]);
    // 바로 또 쓰면 간격 제한
    g.room.send(MESSAGE.guestNote, { text: '또' });
    await wait();
    expect(g.notices.at(-1)).toContain('초 뒤');
    // ♥ 거두기
    g.room.send(MESSAGE.guestLike, { liked: false });
    await wait();
    expect(o.book?.likes).toBe(0);
    expect(o.book?.entries[0]?.note).toBe('난로가 참 아늑해요!');
    // ♥ 켰다 껐다는 30초에 6번까지 (4번 더 → 7번째는 막힘, 상태는 거둔 그대로)
    for (const liked of [true, false, true, false]) {
      g.room.send(MESSAGE.guestLike, { liked });
      await wait();
    }
    g.room.send(MESSAGE.guestLike, { liked: true });
    await vi.waitFor(() => expect(g.notices.at(-1)).toContain('잠시 뒤에'));
    await vi.waitFor(() => expect(o.book?.likes).toBe(0));

    // 주인은 남기지 못하고, 지울 수 있음
    o.room.send(MESSAGE.guestLike, { liked: true });
    await wait();
    expect(o.notices.at(-1)).toContain('손님만');
    g.room.send(MESSAGE.guestErase, { characterId: guest.character.id });
    await wait();
    expect(g.notices.at(-1)).toContain('내 집 방명록만');
    o.room.send(MESSAGE.guestErase, { characterId: guest.character.id });
    await wait();
    expect(o.book?.entries).toEqual([]);
    expect(await t.store.listHouseGuests(owner.character.id)).toEqual([]);
    await g.room.leave();
    await o.room.leave();
  });

  it('주인은 한마디에 답글, 손님에게 알림. 손님이 한마디를 고치면 답글은 지워짐', async () => {
    const owner = await t.makeUser('gb5', at);
    const guest = await t.makeUser('gb6', at);
    await t.store.addFriend(owner.character.id, guest.character.id);
    // 손님 한마디는 미리 저장 (쓰기 간격 제한을 피함)
    await t.store.saveHouseGuest(owner.character.id, guest.character.id, { note: '안녕하세요' });
    const o = await join(owner.token, owner.account.id);
    const g = await join(guest.token, owner.account.id);
    // 손님은 답글을 못 달고, 한마디가 없는 줄에는 주인도 못 닮
    g.room.send(MESSAGE.guestReply, { characterId: guest.character.id, text: '나도' });
    await wait();
    expect(g.notices.at(-1)).toContain('내 집 방명록에만');
    o.room.send(MESSAGE.guestReply, { characterId: owner.character.id, text: '누구?' });
    await wait();
    expect(o.notices.at(-1)).toContain('한마디가 있는');

    o.room.send(MESSAGE.guestReply, {
      characterId: guest.character.id,
      text: '  와 줘서   고마워요! ',
    });
    await wait();
    expect(o.book?.entries[0]).toMatchObject({ note: '안녕하세요', reply: '와 줘서 고마워요!' });
    expect(g.book?.entries[0]?.reply).toBe('와 줘서 고마워요!');
    expect(g.notices.at(-1)).toContain('답글');
    // 손님의 친구 창 "내 방명록 글"에도 답글이 보임
    const visits = new Promise<GuestVisitsMessage>((r) => g.room.onMessage(MESSAGE.guestVisits, r));
    g.room.send(MESSAGE.guestVisits);
    expect((await visits).visits).toEqual([
      expect.objectContaining({
        ownerName: owner.character.name,
        note: '안녕하세요',
        reply: '와 줘서 고마워요!',
      }),
    ]);

    // 손님이 한마디를 고치면 예전 답글은 지움
    g.room.send(MESSAGE.guestNote, { text: '또 놀러 올게요' });
    await wait();
    expect(o.book?.entries[0]).toMatchObject({ note: '또 놀러 올게요', reply: '' });
    await g.room.leave();
    await o.room.leave();
  });

  it('나를 친구로 추가하지 않은 사람의 집에는 못 들어감', async () => {
    const owner = await t.makeUser('gb3', at);
    const stranger = await t.makeUser('gb4', at);
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = stranger.token;
    await expect(sdk.joinOrCreate('house', { owner: owner.account.id })).rejects.toThrow();
  });
});
