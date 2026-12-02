import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  CLOSE_CODE,
  MESSAGE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  tileCenter,
  type ChatMessage,
  type GmReplyMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { CLOCK_STATE_KEY } from '../src/admin/service.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2619;
const TOWN = (tileX: number, tileY: number) => ({ map: 'town', ...tileCenter({ tileX, tileY }) });
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));

type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

interface Session {
  room: Room;
  user: User;
  slots: Inventory;
  gold: number;
  replies: GmReplyMessage[];
  notices: NoticeMessage[];
  chats: ChatMessage[];
  left: number | null;
}

describe('운영자 명령 (채팅)', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(items: [string, number][] = [], gold = 100, at = TOWN(25, 20)) {
    const u = await t.makeUser(`gm${++n}`, at);
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    return u;
  }

  async function gm() {
    const u = await user();
    await t.store.setRole(u.account.id, 'gm');
    return u;
  }

  async function join(u: User): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('town', {});
    const s: Session = {
      room,
      user: u,
      slots: [],
      gold: 0,
      replies: [],
      notices: [],
      chats: [],
      left: null,
    };
    for (const type of [
      MESSAGE.clock,
      MESSAGE.skills,
      MESSAGE.gathered,
      MESSAGE.projects,
      MESSAGE.mailbox,
      MESSAGE.adminMove,
      MESSAGE.friends,
    ])
      room.onMessage(type, () => {});
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
      s.slots = [...m.slots];
      s.gold = m.gold;
    });
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
      if (m.gold !== undefined) s.gold = m.gold;
    });
    room.onMessage(MESSAGE.gmReply, (m: GmReplyMessage) => s.replies.push(m));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.chat, (m: ChatMessage) => s.chats.push(m));
    room.onLeave((code) => (s.left = code));
    room.send(MESSAGE.inventory);
    await vi.waitFor(() => expect(s.slots.length).toBeGreaterThan(0));
    return s;
  }

  /** 명령 보내고 답을 기다림 */
  async function cmd(s: Session, text: string): Promise<GmReplyMessage> {
    const before = s.replies.length;
    s.room.send(MESSAGE.dev, { command: text });
    await vi.waitFor(() => expect(s.replies.length).toBeGreaterThan(before));
    return s.replies.at(-1)!;
  }
  const said = (r: GmReplyMessage) => r.lines.join('\n');
  /** 확인이 필요한 명령: 보내고 답에 나온 코드로 /확인 */
  async function confirmed(s: Session, text: string): Promise<GmReplyMessage> {
    const ask = said(await cmd(s, text));
    const code = /\/확인 ([A-Z0-9]{4})/.exec(ask)?.[1];
    expect(code, ask).toBeTruthy();
    return cmd(s, `/확인 ${code}`);
  }

  it('운영자가 아니면 쓸 수 없고, 운영자는 /도움으로 목록을 봄', async () => {
    const p = await join(await user());
    // 일반 플레이어: 운영자 명령은 없는 명령처럼, /도움은 플레이어 도움말 (운영자 명령을 알리지 않음)
    const denied = await cmd(p, '/지급 아무개 산딸기 1');
    expect(said(denied)).toContain('모르는 명령');
    expect(said(denied)).not.toContain('운영자');
    const playerHelp = await cmd(p, '/도움');
    expect(playerHelp.kind).toBe('info');
    expect(said(playerHelp)).toContain('/귓 이름 내용');
    expect(said(playerHelp)).not.toMatch(/운영자|\/지급/);
    expect(said(await cmd(p, '/help'))).toContain('채팅 도움말');
    const g = await join(await gm());
    const help = said(await cmd(g, '/도움'));
    expect(help).toContain('[지급] /지급 /회수 /골드');
    expect(said(await cmd(g, '/help give'))).toContain('/지급 이름 아이템 개수');
    expect(said(await cmd(g, '/없는명령'))).toContain('모르는 명령');
    await p.room.leave();
    await g.room.leave();
  });

  it('지급·회수·골드, 운영자 기록과 되돌리기 (접속 중이면 가방으로)', async () => {
    const g = await join(await gm());
    const p = await join(await user([], 100));
    const name = p.user.character.name;
    expect(said(await cmd(g, '/접속자'))).toContain(name);
    const r = await cmd(g, `/지급 ${name} 시금치 씨앗 12 버그 보상`);
    expect(r.kind).toBe('info');
    await vi.waitFor(() => expect(countItem(p.slots, 'spinach_seed')).toBe(12));
    expect(p.notices.some((x) => x.text.includes('운영자가'))).toBe(true);
    const giveId = Number(/#(\d+)/.exec(said(r))![1]);

    await cmd(g, `/골드 ${name} +500 테스트`);
    await vi.waitFor(() => expect(p.gold).toBe(600));
    expect(said(await cmd(g, `/골드 ${name} -9999`))).toContain('600G뿐');
    expect(said(await cmd(g, `/회수 ${name} 시금치씨앗 2`))).toContain('뺐어요');
    await vi.waitFor(() => expect(countItem(p.slots, 'spinach_seed')).toBe(10));
    expect(said(await cmd(g, `/회수 ${name} 산딸기 1`))).toContain('0개뿐');
    expect(said(await cmd(g, `/정보 ${name}`))).toMatch(/골드 600G[\s\S]*시금치 씨앗×10/);

    // 기록: 이유와 함께 남음
    const logs = t.store.adminActions;
    const give = logs.find((a) => a.id === giveId)!;
    expect(give).toMatchObject({
      action: 'give',
      targetName: name,
      reason: '버그 보상',
      source: 'chat',
      result: 'ok',
    });
    expect(said(await cmd(g, '/기록 3'))).toContain('회수');
    // 지급 되돌리기 → 12개 빼기 (지금 10개라 실패), 골드 되돌리기
    expect(said(await cmd(g, `/되돌리기 ${giveId}`))).toContain('10개뿐');
    const goldId = logs.find((a) => a.action === 'gold' && a.result === 'ok')!.id;
    expect(said(await cmd(g, `/되돌리기 #${goldId} 실수`))).toContain('되돌림');
    await vi.waitFor(() => expect(p.gold).toBe(100));
    expect(said(await cmd(g, `/되돌리기 ${goldId}`))).toContain('이미 되돌렸어요');
    // 골드 기록 합계 = 골드 (운영자 기록도 이유 admin으로)
    await p.room.leave();
    await wait(300);
    const eco = await t.store.loadEconomy(p.user.character.id);
    const gl = await t.store.goldLogs(p.user.character.id);
    expect(eco.gold).toBe(100);
    expect(gl.filter((l) => l.reason === 'admin').reduce((a, l) => a + l.delta, 0)).toBe(0);
    await g.room.leave();
  });

  it('접속하지 않은 사람에게는 운영자 편지, 빼기는 거부, 받기 전 되돌리면 편지가 지워짐', async () => {
    const g = await join(await gm());
    const off = await user();
    const name = off.character.name;
    const r = await confirmed(g, `/지급 ${name} 산딸기 150 보상`);
    expect(said(r)).toContain('운영자 편지');
    const mails = t.store.mail.filter((m) => m.toCharacterId === off.character.id);
    expect(mails.map((m) => m.quantity)).toEqual([99, 51]);
    expect(mails[0]).toMatchObject({ fromName: '운영자', itemId: 'wild_berry', text: '보상' });
    expect(said(await cmd(g, `/골드 ${name} -5`))).toContain('접속해 있을 때만');
    expect(said(await cmd(g, `/회수 ${name} 산딸기 1`))).toContain('접속해 있을 때만');
    const id = Number(/#(\d+)/.exec(said(r))![1]);
    expect(said(await cmd(g, `/되돌리기 ${id}`))).toContain('편지를 지웠어요');
    expect(t.store.mail.filter((m) => m.toCharacterId === off.character.id)).toHaveLength(0);
    await g.room.leave();
  });

  it('채팅금지·채팅허용, 차단하면 끊기고 다시 못 들어옴', async () => {
    const g = await join(await gm());
    const p = await join(await user());
    const name = p.user.character.name;
    await cmd(g, `/채팅금지 ${name} 30분 도배`);
    p.room.send(MESSAGE.chat, { channel: 'near', text: '안녕' });
    await vi.waitFor(() => expect(p.notices.at(-1)?.text).toContain('채팅을 금지'));
    expect(said(await cmd(g, `/정보 ${name}`))).toContain('채팅 금지');
    await cmd(g, `/채팅허용 ${name}`);
    p.room.send(MESSAGE.chat, { channel: 'near', text: '안녕' });
    await vi.waitFor(() => expect(p.chats.some((c) => c.text === '안녕')).toBe(true));

    expect(said(await cmd(g, `/차단 ${name} 1일 테스트`))).toContain('차단 1일');
    await vi.waitFor(() => expect(p.left).toBe(CLOSE_CODE.banned));
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = p.user.token;
    await expect(sdk.joinOrCreate('town', {})).rejects.toThrow(/차단/);
    expect(said(await cmd(g, `/차단해제 ${name}`))).toContain('풀었어요');
    // 차단하면 예전 로그인 토큰은 모두 무효 → 풀린 뒤에도 다시 로그인해야 함
    await expect(sdk.joinOrCreate('town', {})).rejects.toThrow(/다시 로그인/);
    const account = await t.store.findAccount(p.user.account.id);
    sdk.auth.token = await t.tokens.sign({
      sub: p.user.account.id,
      username: p.user.account.username,
      tv: account!.tokenVersion,
    });
    const again = await sdk.joinOrCreate('town', {});
    await again.leave();
    await g.room.leave();
  });

  it('구출(오프라인: 다음 접속 때 광장), 소환(같은 맵: 내 옆으로), 추방', async () => {
    const g = await join(await gm());
    const off = await user([], 100, { map: 'forest', ...tileCenter({ tileX: 10, tileY: 10 }) });
    expect(said(await cmd(g, `/구출 ${off.character.name}`))).toContain('다음 접속 때');
    const c = await t.store.findCharacterByAccount(off.account.id);
    expect(c).toMatchObject({ currentMap: 'town', ...tileCenter(mapInfo('town').spawn) });

    const p = await join(await user([], 100, TOWN(40, 30)));
    await cmd(g, `/소환 ${p.user.character.name}`);
    const me = (g.room.state as unknown as MapState).players.get(g.room.sessionId)!;
    await vi.waitFor(() => {
      const them = (p.room.state as unknown as MapState).players.get(p.room.sessionId)!;
      expect([them.x, them.y]).toEqual([me.x, me.y]);
    });
    await cmd(g, `/추방 ${p.user.character.name} 새로고침`);
    await vi.waitFor(() => expect(p.left).toBe(CLOSE_CODE.kicked));
    await g.room.leave();
  });

  it('되돌릴 수 없는 명령·큰 지급은 /확인 코드를 30초 안에 한 번 더 (틀리거나 다른 명령을 쓰면 취소)', async () => {
    const g = await join(await gm());
    const p = await join(await user([], 0));
    const name = p.user.character.name;
    const day = clock.today();
    const codeOf = (text: string) => /\/확인 ([A-Z0-9]{4})/.exec(text)![1];
    const ask = said(await cmd(g, '/계절'));
    expect(ask).toContain('확인이 필요해요');
    expect(clock.today()).toBe(day); // 아직 안 함
    expect(said(await cmd(g, '/확인 ZZZZ'))).toContain('코드가 달라요');
    // 틀리면 그 명령은 취소됨
    expect(said(await cmd(g, `/확인 ${codeOf(ask)}`))).toContain('기다리는 명령이 없어요');
    // 다른 명령을 쓰면 취소
    const ask2 = said(await cmd(g, `/골드 ${name} +20000`));
    expect(ask2).toContain('+20,000');
    await cmd(g, '/접속자');
    expect(said(await cmd(g, `/확인 ${codeOf(ask2)}`))).toContain('기다리는 명령이 없어요');
    expect(p.gold).toBe(0);
    // 맞는 코드면 실행, 작은 지급은 바로
    await confirmed(g, `/골드 ${name} +20000 테스트`);
    await vi.waitFor(() => expect(p.gold).toBe(20000));
    expect(said(await cmd(g, `/지급 ${name} 시금치 씨앗 5`))).not.toContain('확인이 필요해요');
    await vi.waitFor(() => expect(countItem(p.slots, 'spinach_seed')).toBe(5));
    expect(said(await cmd(g, `/지급 ${name} 시금치 씨앗 100`))).toContain('확인이 필요해요');
    await p.room.leave();
    await g.room.leave();
  });

  it('시계 변경은 모두에게, DB에 저장돼 다시 켜도 이어짐 / 의뢰완료로 장터를 엶', async () => {
    const g = await join(await gm());
    const day = clock.today();
    expect(said(await confirmed(g, '/날짜 2'))).toContain('시계 변경');
    expect(clock.today()).toBe(day + 2);
    await cmd(g, '/날씨 비');
    expect(clock.weather(clock.today())).toBe('rain');
    const saved = await t.store.getServerState(CLOCK_STATE_KEY);
    const restarted = new WorldClock(clock.epochMs);
    restarted.restore(saved);
    expect(restarted.today()).toBe(day + 2);
    expect(restarted.weather(restarted.today())).toBe('rain');
    expect(said(await cmd(g, '/시간 25:00'))).toContain('/시간');

    expect(said(await confirmed(g, '/의뢰완료'))).toContain('달성 처리');
    expect(t.board.isUnlocked('market')).toBe(true);
    expect(t.store.completedProjects.has('market')).toBe(true);
    expect(said(await confirmed(g, '/의뢰완료 1'))).toContain('이미 달성');
    expect(said(await cmd(g, '/공지 곧 점검합니다'))).toContain('공지');
    await vi.waitFor(() =>
      expect(g.notices.some((x) => x.text === '[운영자] 곧 점검합니다')).toBe(true),
    );
    await g.room.leave();
  });
});
