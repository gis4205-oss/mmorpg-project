// 집 고치기: 잡화점에서 벽지·바닥 사기·바꾸기, 골드 기록, 집 안 상태 (docs/GAME_DATA.md 10장)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  tileCenter,
  type HouseStyleMessage,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { FarmEvents } from '../src/farms.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2638;
/** 잡화점 주인(18,11) 바로 아래 길 */
const AT_SHOP = { map: 'town', ...tileCenter({ tileX: 17, tileY: 12 }) };
const FAR = { map: 'town', ...tileCenter({ tileX: 30, tileY: 20 }) };
const IN_HOUSE = { map: 'house', ...tileCenter({ tileX: 5, tileY: 6 }) };

interface Session {
  room: Room;
  gold: number;
  style: HouseStyleMessage | null;
  notices: string[];
}

describe('집 고치기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const charOf = (u: { account: { id: string } }) =>
    [...t.store.characters.values()].find((x) => x.accountId === u.account.id)!;

  /** 골드를 넉넉히 (처음 선물은 받은 것으로) */
  async function rich(u: { account: { id: string } }, gold: number) {
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    eco.gold = gold;
    eco.inventoryReady = true;
    await t.store.saveEconomy(c.id, eco, [{ reason: 'admin', delta: gold, balance: gold }]);
  }

  async function join(
    u: Awaited<ReturnType<typeof t.makeUser>>,
    map: 'town' | 'house' = 'town',
  ): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate(map, map === 'house' ? { owner: u.account.id } : {});
    const s: Session = { room, gold: -1, style: null, notices: [] };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.houseStyle, (m: HouseStyleMessage) => (s.style = m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      if (m.gold !== undefined) s.gold = m.gold;
    });
    const ready = new Promise<void>((resolve) =>
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.gold = m.gold;
        resolve();
      }),
    );
    room.send(MESSAGE.inventory);
    room.send(MESSAGE.houseStyle);
    await ready;
    await vi.waitFor(() => expect(s.style).not.toBeNull());
    return s;
  }

  const send = async (s: Session, msg: object) => {
    s.room.send(MESSAGE.houseStyle, msg);
    await new Promise((r) => setTimeout(r, 150));
  };
  const last = (s: Session) => s.notices.at(-1) ?? '';

  it('처음은 크림 벽지·밝은 마루, 사면 골드가 줄고 가진 것은 무료로 바꿈', async () => {
    const u = await t.makeUser(`home${++n}`, AT_SHOP);
    await rich(u, 10_000);
    const s = await join(u);
    expect(s.style).toEqual({
      owned: [],
      wall: 'wall_cream',
      floor: 'floor_wood',
      level: 0,
      fund: 0,
    });

    await send(s, { req: `h${++req}`, id: 'wall_mint' });
    expect(s.gold).toBe(7_000);
    expect(s.style).toEqual({
      owned: ['wall_mint'],
      wall: 'wall_mint',
      floor: 'floor_wood',
      level: 0,
      fund: 0,
    });
    // 처음 벽지로 되돌렸다가 다시 민트: 골드 그대로
    await send(s, { req: `h${++req}`, id: 'wall_cream' });
    await send(s, { req: `h${++req}`, id: 'wall_mint' });
    expect(s.gold).toBe(7_000);
    expect(s.style?.wall).toBe('wall_mint');
    // 같은 요청 번호는 한 번만
    await send(s, { req: `h${req}`, id: 'floor_stone' });
    expect(s.style?.floor).toBe('floor_wood');
    // 모자람 (카펫 8,000G), 이미 쓰는 것
    await send(s, { req: `h${++req}`, id: 'floor_carpet' });
    expect(last(s)).toContain('골드가 모자라요');
    await send(s, { req: `h${++req}`, id: 'wall_mint' });
    expect(last(s)).toContain('이미');
    expect(s.gold).toBe(7_000);

    // 저장: 골드 기록 합계 = 골드, 'house' 기록
    const c = charOf(u);
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(c.id);
      expect(eco.gold).toBe(7_000);
      expect(eco.house).toEqual({ owned: ['wall_mint'], wall: 'wall_mint', floor: 'floor_wood' });
      const logs = await t.store.goldLogs(c.id);
      expect(logs.reduce((sum, l) => sum + l.delta, 0)).toBe(eco.gold);
      expect(logs.some((l) => l.reason === 'house' && l.delta === -3_000)).toBe(true);
    });
    await s.room.leave();
  });

  it('잡화점에서 멀면 못 삼', async () => {
    const u = await t.makeUser(`home${++n}`, FAR);
    await rich(u, 10_000);
    const s = await join(u);
    await send(s, { req: `h${++req}`, id: 'wall_sky' });
    expect(last(s)).toContain('잡화점 주인 가까이');
    expect(s.gold).toBe(10_000);
    await s.room.leave();
  });

  it('집 안 상태에 벽지·바닥이 실림', async () => {
    const u = await t.makeUser(`home${++n}`, IN_HOUSE);
    const c = charOf(u);
    const eco = await t.store.loadEconomy(c.id);
    eco.inventoryReady = true;
    eco.house = { owned: ['floor_check'], wall: 'wall_cream', floor: 'floor_check' };
    await t.store.saveEconomy(c.id, eco, []);
    const s = await join(u, 'house');
    const state = () => s.room.state as unknown as MapState;
    await vi.waitFor(() => expect(state().floor).toBe('floor_check'));
    expect(state().wall).toBe('wall_cream');
    await s.room.leave();
  });

  it('바뀌면 열려 있는 집 룸에 알림 (계정마다)', () => {
    const farms = new FarmEvents();
    const got: string[] = [];
    const stop = farms.onStyle('a', (h) => got.push(h.floor));
    farms.setStyle('b', { owned: [], wall: 'wall_cream', floor: 'floor_wood' });
    farms.setStyle('a', { owned: ['floor_dark'], wall: 'wall_cream', floor: 'floor_dark' });
    stop();
    farms.setStyle('a', { owned: [], wall: 'wall_cream', floor: 'floor_wood' });
    expect(got).toEqual(['floor_dark']);
  });
});
