// 차단·신고 (shared/src/social.ts): 차단하면 귓속말·전체 채팅·편지·이모트를 받지 않음, 풀면 다시. 신고는 DB에, 같은 사람은 10분에 한 번
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type BlocksMessage,
  type ChatMessage,
  type EmoteMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { SocialHub } from '../src/social.ts';
import type { Store } from '../src/store.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2637;
const AT_MAILBOX = { map: 'town', ...tileCenter({ tileX: 25, tileY: 17 }) };
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

describe('차단·신고', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let req = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(name: string) {
    const u = await t.makeUser(name, AT_MAILBOX);
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 1000,
        inventoryReady: true,
        inventory: emptyInventory(),
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: 1000, balance: 1000 }],
    );
    return u;
  }

  async function join(token: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const s = {
      room,
      notices: [] as string[],
      chats: [] as ChatMessage[],
      blocks: null as BlocksMessage | null,
      emotes: [] as EmoteMessage[],
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.chat, (m: ChatMessage) => s.chats.push(m));
    room.onMessage(MESSAGE.blocks, (m: BlocksMessage) => (s.blocks = m));
    room.onMessage(MESSAGE.emote, (m: EmoteMessage) => s.emotes.push(m));
    await wait(400);
    return s;
  }

  it('차단하면 귓속말·전체 채팅·편지·이모트를 받지 않고, 풀면 다시 받음', async () => {
    const ua = await user('bk1');
    const ub = await user('bk2');
    const a = await join(ua.token);
    const b = await join(ub.token);

    a.room.send(MESSAGE.block, { name: ub.character.name });
    await wait();
    expect(a.notices.at(-1)).toContain('차단했어요');
    expect(a.blocks?.blocked).toEqual([{ characterId: ub.character.id, name: ub.character.name }]);

    // 귓속말: 보낸 사람에게 거절
    b.room.send(MESSAGE.chat, { channel: 'whisper', to: ua.character.name, text: '안녕' });
    await wait();
    expect(b.notices.at(-1)).toContain('귓속말을 보낼 수 없어요');
    expect(a.chats.some((c) => c.text === '안녕')).toBe(false);
    // 전체 채팅: 차단한 사람에게만 안 보임
    b.room.send(MESSAGE.chat, { channel: 'all', text: '모두 안녕' });
    await wait();
    expect(a.chats.some((c) => c.text === '모두 안녕')).toBe(false);
    expect(b.chats.some((c) => c.text === '모두 안녕')).toBe(true);
    // 이모트(머리 위 그림)도 차단한 사람에게는 안 감, 보낸 사람 자신은 봄
    b.room.send(MESSAGE.emote, { id: 'wave' });
    await wait();
    expect(a.emotes).toEqual([]);
    expect(b.emotes.map((e) => e.id)).toEqual(['wave']);
    // 편지도 안 됨
    b.room.send(MESSAGE.mailSend, {
      req: `m${++req}`,
      to: ua.character.name,
      text: '편지',
      gold: 0,
    });
    await wait(500);
    expect(b.notices.at(-1)).toContain('편지를 보낼 수 없어요');
    expect(await t.store.listMail(ua.character.id)).toEqual([]);
    // 나는 차단 못 함
    a.room.send(MESSAGE.block, { name: ua.character.name });
    await wait();
    expect(a.notices.at(-1)).toContain('나를 차단');

    // 풀면 다시 받음
    a.room.send(MESSAGE.unblock, { name: ub.character.name });
    await wait();
    expect(a.blocks?.blocked).toEqual([]);
    b.room.send(MESSAGE.chat, { channel: 'whisper', to: ua.character.name, text: '다시 안녕' });
    await wait();
    expect(a.chats.some((c) => c.text === '다시 안녕')).toBe(true);
    b.room.send(MESSAGE.emote, { id: 'heart' });
    await wait();
    expect(a.emotes.map((e) => e.id)).toEqual(['heart']);

    // 다시 들어와도 차단은 그대로 (DB)
    a.room.send(MESSAGE.block, { name: ub.character.name });
    await wait();
    await a.room.leave();
    await wait(300);
    const again = await join(ua.token);
    b.room.send(MESSAGE.chat, { channel: 'whisper', to: ua.character.name, text: '또 안녕' });
    await wait();
    expect(again.chats.some((c) => c.text === '또 안녕')).toBe(false);
    await again.room.leave();
    await b.room.leave();
  }, 15_000);

  it('신고: 사유와 함께 저장, 같은 사람은 10분에 한 번, 빈 사유는 안 됨', async () => {
    const ua = await user('rp1');
    const ub = await user('rp2');
    const a = await join(ua.token);
    a.room.send(MESSAGE.report, { name: ub.character.name, reason: '   ' });
    await wait();
    expect(a.notices.at(-1)).toContain('사유를 적어');
    a.room.send(MESSAGE.report, { name: ub.character.name, reason: '  욕을   했어요 ' });
    await wait();
    expect(a.notices.at(-1)).toContain('신고했어요');
    a.room.send(MESSAGE.report, { name: ub.character.name, reason: '또' });
    await wait();
    expect(a.notices.at(-1)).toContain('이미 신고했어요');
    const reports = await t.store.listReports(10);
    expect(reports[0]).toMatchObject({
      reporterName: ua.character.name,
      targetName: ub.character.name,
      reason: '욕을 했어요',
    });
    expect(reports.filter((r) => r.reporterName === ua.character.name)).toHaveLength(1);
    await a.room.leave();
  });
});

describe('차단 목록을 읽기 전', () => {
  const player = (characterId: string) => ({
    accountId: `a-${characterId}`,
    characterId,
    name: characterId,
    sessionId: `s-${characterId}`,
    where: '마을 광장',
    send: () => {},
  });

  it('읽기 전에는 남의 말을 받지 않고, 실패하면 다시 읽음', async () => {
    vi.useFakeTimers();
    try {
      let fail = true;
      const listBlocks = vi.fn(async () => {
        if (fail) throw new Error('db down');
        return [{ characterId: 'bad', name: 'bad' }];
      });
      const store = { listBlocks, listFriends: async () => [] } as unknown as Store;
      const hub = new SocialHub(store);
      hub.register(player('me'));
      // 아직 못 읽음: 누구든 차단한 것으로
      expect(hub.blocks('me', 'friend')).toBe(true);
      expect(hub.blocks('nobody-online', 'me')).toBe(false);
      await vi.advanceTimersByTimeAsync(0);
      expect(listBlocks).toHaveBeenCalledTimes(1);
      expect(hub.blocks('me', 'friend')).toBe(true);
      fail = false;
      await vi.advanceTimersByTimeAsync(3000);
      expect(listBlocks).toHaveBeenCalledTimes(2);
      expect(hub.blocks('me', 'friend')).toBe(false);
      expect(hub.blocks('me', 'bad')).toBe(true);
      hub.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});
