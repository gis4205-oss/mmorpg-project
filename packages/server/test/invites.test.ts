// 섬 초대장: 보내기 → 받은 사람이 쓰면 그 섬에 들어감, 주인이 없으면 구경만, 내보내면 그날 다시 못 옴
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  CLOSE_CODE,
  LOOK_ONLY_TEXT,
  MESSAGE,
  tileCenter,
  type AdminMoveMessage,
  type InviteGoMessage,
  type InvitesMessage,
  type OpenIslandsMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { KICK_GRACE } from '../src/rooms/features/invites.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2643;

describe('섬 초대장', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let n = 0;
  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  type User = Awaited<ReturnType<typeof t.makeUser>>;

  /** 룸에 들어가서 받은 메시지를 모아 둠 */
  async function join(u: User, map: string, options: Record<string, unknown> = {}) {
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, options);
    const notices: string[] = [];
    let invites: InvitesMessage | null = null;
    let go: InviteGoMessage | null = null;
    let moved: AdminMoveMessage | null = null;
    let open: OpenIslandsMessage | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.invites, (m: InvitesMessage) => (invites = m));
    room.onMessage(MESSAGE.inviteGo, (m: InviteGoMessage) => (go = m));
    room.onMessage(MESSAGE.adminMove, (m: AdminMoveMessage) => (moved = m));
    room.onMessage(MESSAGE.openIslands, (m: OpenIslandsMessage) => (open = m));
    room.send(MESSAGE.hello, {});
    await new Promise((r) => setTimeout(r, 300));
    return {
      room,
      notices,
      invites: () => invites as InvitesMessage | null,
      go: () => go as InviteGoMessage | null,
      moved: () => moved as AdminMoveMessage | null,
      open: () => open as OpenIslandsMessage | null,
      state: () => t.colyseus.getRoomById(room.roomId)!.state as MapState,
    };
  }

  const farmAt = () => ({ map: 'farm', ...tileCenter({ tileX: 9, tileY: 9 }) });

  /** 주인(마을)이 손님에게 초대장을 보내고, 손님(마을)이 받은 초대장을 씀 */
  async function inviteAndUse(owner: User, guest: User) {
    const o = await join(owner, 'town');
    const g = await join(guest, 'town');
    o.room.send(MESSAGE.inviteSend, { name: guest.character.name });
    await vi.waitFor(() => expect(g.invites()?.received[0]?.name).toBe(owner.character.name));
    expect(g.invites()!.received[0]!.owner).toBe(owner.account.id);
    g.room.send(MESSAGE.inviteUse, { characterId: owner.character.id });
    await vi.waitFor(() => expect(g.go()?.owner).toBe(owner.account.id));
    return { o, g };
  }

  it('초대장이 없으면 못 들어가고, 쓰면 들어감 (한 번 쓰면 사라짐)', async () => {
    const owner = await t.makeUser(`inv${++n}`, farmAt());
    const guest = await t.makeUser(`inv${++n}`);
    await expect(join(guest, 'farm', { owner: owner.account.id })).rejects.toThrow(/초대장/);
    const { o, g } = await inviteAndUse(owner, guest);
    expect(g.go()!.ownerName).toBe(owner.character.name);
    await vi.waitFor(() => expect(g.invites()?.received).toHaveLength(0));
    await g.room.leave();
    const visit = await join(guest, 'farm', { owner: owner.account.id, from: 'town' });
    expect(visit.state().ownerName).toBe(owner.character.name);
    await visit.room.leave();
    await o.room.leave();
  });

  it('주인이 접속하지 않았으면 방문객은 구경만', async () => {
    const owner = await t.makeUser(`inv${++n}`, farmAt());
    const guest = await t.makeUser(`inv${++n}`, farmAt());
    const { o, g } = await inviteAndUse(owner, guest);
    await g.room.leave();
    await o.room.leave();
    const visit = await join(guest, 'farm', { owner: owner.account.id });
    await vi.waitFor(() => expect(visit.state().ownerAway).toBe(true));
    visit.room.send(MESSAGE.useTool, { slot: 0, x: 9, y: 10 });
    await vi.waitFor(() => expect(visit.notices).toContain(LOOK_ONLY_TEXT));
    // 주인이 접속하면 구경만이 풀림
    const back = await join(owner, 'town');
    await vi.waitFor(() => expect(visit.state().ownerAway).toBe(false), { timeout: 3000 });
    await back.room.leave();
    await visit.room.leave();
  });

  it('주인이 내보내면 마을로, 그날은 다시 못 옴', async () => {
    const owner = await t.makeUser(`inv${++n}`, farmAt());
    const guest = await t.makeUser(`inv${++n}`, farmAt());
    const { o, g } = await inviteAndUse(owner, guest);
    await g.room.leave();
    await o.room.leave();
    const home = await join(owner, 'farm', { owner: owner.account.id });
    const visit = await join(guest, 'farm', { owner: owner.account.id });
    // 손님은 내보낼 수 없음
    visit.room.send(MESSAGE.visitorKick, { sessionId: home.room.sessionId });
    await vi.waitFor(() => expect(visit.notices).toContain('내 섬에서만 내보낼 수 있어요.'));
    home.room.send(MESSAGE.visitorKick, { sessionId: visit.room.sessionId });
    await vi.waitFor(() => expect(visit.moved()?.map).toBe('town'));
    await visit.room.leave();
    await expect(join(guest, 'farm', { owner: owner.account.id })).rejects.toThrow(/오늘은/);
    // 친구로 추가해도 그날은 못 옴
    await t.store.addFriend(owner.character.id, guest.character.id);
    await expect(join(guest, 'farm', { owner: owner.account.id })).rejects.toThrow(/오늘은/);
    await home.room.leave();
  });

  it('내보낸 손님이 마을로 옮겨 가지 않으면 서버가 끊고, 다시 접속하면 마을에서', async () => {
    const owner = await t.makeUser(`inv${++n}`, farmAt());
    const guest = await t.makeUser(`inv${++n}`, farmAt());
    const { o, g } = await inviteAndUse(owner, guest);
    await g.room.leave();
    await o.room.leave();
    const grace = KICK_GRACE.ms;
    KICK_GRACE.ms = 200;
    try {
      const home = await join(owner, 'farm', { owner: owner.account.id });
      const visit = await join(guest, 'farm', { owner: owner.account.id });
      let code = 0;
      visit.room.onLeave((c: number) => (code = c));
      const heard: string[] = [];
      home.room.onMessage(MESSAGE.chat, (m: { text: string }) => heard.push(m.text));
      home.room.send(MESSAGE.visitorKick, { sessionId: visit.room.sessionId });
      // 내보낸 뒤 끊길 때까지는 걷기만 — 채팅은 안 감
      await vi.waitFor(() => expect(t.colyseus.getRoomById(home.room.roomId)).toBeTruthy());
      visit.room.send(MESSAGE.chat, { channel: 'near', text: '안 나갈래요' });
      // 손님 화면이 마을로 옮겨 가지 않음 (그대로 둠)
      await vi.waitFor(() => expect(code).toBe(CLOSE_CODE.visitorKicked), { timeout: 3000 });
      await vi.waitFor(() =>
        expect(t.store.characters.get(guest.character.id)?.currentMap).toBe('town'),
      );
      expect(heard).toEqual([]);
      await home.room.leave();
    } finally {
      KICK_GRACE.ms = grace;
    }
  });

  it('같은 사람에게 초대장을 다시 보내면 기한만 늘고 상대에게 또 알리지 않음', async () => {
    const owner = await t.makeUser(`inv${++n}`);
    const guest = await t.makeUser(`inv${++n}`);
    const o = await join(owner, 'town');
    const g = await join(guest, 'town');
    o.room.send(MESSAGE.inviteSend, { name: guest.character.name });
    await vi.waitFor(() => expect(g.invites()?.received).toHaveLength(1));
    o.room.send(MESSAGE.inviteSend, { name: guest.character.name });
    await vi.waitFor(() =>
      expect(o.notices.filter((x) => x.includes('초대장을 보냈어요'))).toHaveLength(2),
    );
    await new Promise((r) => setTimeout(r, 300));
    expect(g.notices.filter((x) => x.includes('섬 초대장을 보냈어요'))).toHaveLength(1);
    await o.room.leave();
    await g.room.leave();
  });

  it('차단한 사이에는 초대장을 못 보냄, 보낸 초대장은 취소할 수 있음', async () => {
    const owner = await t.makeUser(`inv${++n}`);
    const guest = await t.makeUser(`inv${++n}`);
    const other = await t.makeUser(`inv${++n}`);
    await t.store.setBlock(guest.character.id, owner.character.id, true);
    const o = await join(owner, 'town');
    o.room.send(MESSAGE.inviteSend, { name: guest.character.name });
    await vi.waitFor(() => expect(o.notices).toContain('차단한 사이에는 초대장을 보낼 수 없어요.'));
    o.room.send(MESSAGE.inviteSend, { name: other.character.name });
    await vi.waitFor(() => expect(o.invites()?.sent[0]?.name).toBe(other.character.name));
    o.room.send(MESSAGE.inviteCancel, { characterId: other.character.id });
    await vi.waitFor(() => expect(o.invites()?.sent).toHaveLength(0));
    await o.room.leave();
  });

  it('섬 구경 공개: 목록에 올라가고 초대장 없이 갈 수 있음, 끄면 못 감', async () => {
    const owner = await t.makeUser(`inv${++n}`);
    const guest = await t.makeUser(`inv${++n}`);
    const o = await join(owner, 'town');
    const g = await join(guest, 'town');
    o.room.send(MESSAGE.islandOpen, { open: true });
    await vi.waitFor(() => expect(o.open()?.mine).toBe(true));
    g.room.send(MESSAGE.openIslands);
    await vi.waitFor(() =>
      expect(g.open()?.islands.some((i) => i.name === owner.character.name && i.online)).toBe(true),
    );
    expect(g.open()!.mine).toBe(false);
    g.room.send(MESSAGE.islandVisit, { characterId: owner.character.id });
    await vi.waitFor(() => expect(g.go()?.owner).toBe(owner.account.id));
    // 끄면 목록에서 빠지고 새로 가려는 사람은 못 감
    const late = await t.makeUser(`inv${++n}`);
    const l = await join(late, 'town');
    o.room.send(MESSAGE.islandOpen, { open: false });
    await vi.waitFor(() => expect(o.open()?.mine).toBe(false));
    l.room.send(MESSAGE.islandVisit, { characterId: owner.character.id });
    await vi.waitFor(() => expect(l.notices).toContain('이 섬은 지금 공개 중이 아니에요.'));
    await expect(join(late, 'farm', { owner: owner.account.id })).rejects.toThrow(/초대장/);
    for (const s of [o, g, l]) await s.room.leave();
  });
});
