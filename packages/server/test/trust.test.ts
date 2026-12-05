// 서버가 클라이언트 말을 그대로 믿지 않는 것들: 거래에 도구, 멀리서 주민 대답, 친구 추가 도배·차단
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  emptyBag,
  emptyInventory,
  emptySkills,
  requestDay,
  validOffer,
  mapInfo,
  tileCenter,
  arrivalTile,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2656;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('서버 확인 (클라이언트 값)', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const join = async (token: string, map = 'town') => {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate(map, {});
    const notices: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    await new Promise<void>((res) => {
      if ((room.state as MapState | undefined)?.players?.get(room.sessionId)) return res();
      room.onStateChange.once(() => res());
    });
    return { room, notices };
  };

  it('거래에 도구는 못 올림 (선물·편지와 같음)', () => {
    expect(validOffer({ items: [{ itemId: 'copper_hoe', quantity: 1 }], gold: 0 })).toBe(false);
    expect(validOffer({ items: [{ itemId: 'hoe', quantity: 1 }], gold: 0 })).toBe(false);
    expect(validOffer({ items: [{ itemId: 'potato', quantity: 3 }], gold: 0 })).toBe(true);
  });

  it('고르기 대화 대답은 가까이서 말을 걸어 연 대화에만 (멀리서 대답만 보내면 무시)', async () => {
    const u = await t.makeUser('tr-chat');
    const day = requestDay(Date.now());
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
        residents: { bori: { points: 200, talkDay: day, gifted: 2, chats: [1] } },
      },
      [],
    );
    const { room } = await join(u.token);
    room.send(MESSAGE.residentChoice, { residentId: 'bori', heart: 2, choice: 0 });
    await wait(300);
    const core = t.colyseus.getRoomById(room.roomId) as unknown as {
      sims: Map<string, { eco: { residents?: Record<string, { points: number }> } }>;
    };
    expect(core.sims.get(room.sessionId)!.eco.residents!.bori!.points).toBe(200);
    await room.leave();
  });

  it('친구 추가: 나를 차단한 사람은 안 되고, 이미 친구면 상대에게 다시 알리지 않으며, 2초에 한 번', async () => {
    const a = await t.makeUser('tr-fa');
    const b = await t.makeUser('tr-fb');
    const c = await t.makeUser('tr-fc');
    await t.store.setBlock(c.character.id, a.character.id, true);
    const A = await join(a.token);
    const B = await join(b.token);
    A.room.send(MESSAGE.friendAdd, { name: c.character.name });
    await vi.waitFor(() => expect(A.notices.at(-1)).toContain('차단한 사이'));
    await wait(2100);
    A.room.send(MESSAGE.friendAdd, { name: b.character.name });
    await vi.waitFor(() =>
      expect(B.notices.some((n) => n.includes('친구로 추가했어요'))).toBe(true),
    );
    // 바로 또: 막힘
    A.room.send(MESSAGE.friendAdd, { name: b.character.name });
    await vi.waitFor(() => expect(A.notices.at(-1)).toContain('잠시 뒤에'));
    await wait(2100);
    const before = B.notices.length;
    A.room.send(MESSAGE.friendAdd, { name: b.character.name });
    await vi.waitFor(() => expect(A.notices.at(-1)).toContain('친구로 추가했어요'));
    await wait(300);
    expect(B.notices.length).toBe(before);
    await A.room.leave();
    await B.room.leave();
  });

  it('거래 신청: 답을 기다리는 중엔 다시 못 보내고, 다른 사람이 신청하면 이전 신청은 사라져 다시 보낼 수 있음', async () => {
    const at = { map: 'town', ...tileCenter(mapInfo('town').spawn) };
    const a = await t.makeUser('tr-ta', at);
    const b = await t.makeUser('tr-tb', at);
    const c = await t.makeUser('tr-tc', at);
    const A = await join(a.token);
    const B = await join(b.token);
    const C = await join(c.token);
    A.room.send(MESSAGE.tradeRequest, { target: B.room.sessionId });
    await vi.waitFor(() => expect(A.notices.at(-1)).toContain('거래를 신청했어요'));
    A.room.send(MESSAGE.tradeRequest, { target: B.room.sessionId });
    await vi.waitFor(() => expect(A.notices.at(-1)).toContain('답을 기다리는 중'));
    C.room.send(MESSAGE.tradeRequest, { target: B.room.sessionId });
    await vi.waitFor(() => expect(C.notices.at(-1)).toContain('거래를 신청했어요'));
    A.room.send(MESSAGE.tradeRequest, { target: B.room.sessionId });
    await vi.waitFor(() =>
      expect(A.notices.filter((n) => n.includes('거래를 신청했어요'))).toHaveLength(2),
    );
    for (const r of [A, B, C]) await r.room.leave();
  });

  it('채팅 도배 제한은 맵을 옮겨도 이어짐', async () => {
    const u = await t.makeUser('tr-chatlim');
    const A = await join(u.token);
    for (let i = 0; i < 5; i++) A.room.send(MESSAGE.chat, { channel: 'near', text: `안녕 ${i}` });
    await wait(200);
    await A.room.leave();
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const farm: Room = await sdk.joinOrCreate('farm', { owner: u.account.id, from: 'town' });
    const notices: string[] = [];
    farm.onMessage('*', () => {});
    farm.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    farm.send(MESSAGE.chat, { channel: 'near', text: '또 안녕' });
    await vi.waitFor(() => expect(notices.join()).toContain('채팅이 너무 빨라요'));
    await farm.leave();
  });

  it('섬: 집에서 나오지 않았는데 from "house"라고 하면 집 문 앞이 아니라 비행장 도착', async () => {
    const u = await t.makeUser('tr-fromhouse');
    const door = tileCenter(arrivalTile('farm', 'house'));
    const airport = tileCenter(arrivalTile('farm', 'town'));
    expect(door).not.toEqual(airport);
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const farm: Room = await sdk.joinOrCreate('farm', { owner: u.account.id, from: 'house' });
    farm.onMessage('*', () => {});
    await wait(200);
    const core = t.colyseus.getRoomById(farm.roomId) as unknown as {
      state: MapState;
    };
    const me = core.state.players.get(farm.sessionId)!;
    expect({ x: me.x, y: me.y }).toEqual(airport);
    await farm.leave();
  });

  it('남의 섬: from 없이 들어오면 저장된 위치(다른 섬에서 적은 것)가 아니라 비행장', async () => {
    const door = tileCenter(arrivalTile('farm', 'house'));
    const airport = tileCenter(arrivalTile('farm', 'town'));
    const owner = await t.makeUser('tr-own1');
    const guest = await t.makeUser('tr-gst1', { map: 'farm', ...door });
    await t.store.addFriend(owner.character.id, guest.character.id);
    const oSdk = new Client(`http://localhost:${PORT}`);
    oSdk.auth.token = owner.token;
    const o: Room = await oSdk.joinOrCreate('farm', { owner: owner.account.id, from: 'town' });
    o.onMessage('*', () => {});
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = guest.token;
    const g: Room = await sdk.joinOrCreate('farm', { owner: owner.account.id });
    g.onMessage('*', () => {});
    await wait(200);
    const core = t.colyseus.getRoomById(g.roomId) as unknown as { state: MapState };
    const me = core.state.players.get(g.sessionId)!;
    expect({ x: me.x, y: me.y }).toEqual(airport);
    await g.leave();
    await o.leave();
  });
});
