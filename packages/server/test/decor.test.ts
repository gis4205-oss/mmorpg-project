import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  PLAYER_BOX,
  TILE_SIZE,
  addItem,
  countItem,
  emptyInventory,
  emptyBag,
  emptySkills,
  encodeInput,
  tileCenter,
  type ChestMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState, RoomCore } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2609;
/** 농장 집 오른쪽 풀밭 (경작지·시설과 떨어진 곳) */
const AT_LAWN = { map: 'farm', ...tileCenter({ tileX: 18, tileY: 12 }) };

type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

interface Session {
  room: Room;
  slots: Inventory;
  notices: NoticeMessage[];
  chests: ChestMessage[];
}

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

describe('꾸미기·보관 상자', () => {
  let t: Booted;
  let n = 0;
  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock,
      saveIntervalMs: 60_000,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(items: [string, number][], at = AT_LAWN) {
    const u = await t.makeUser(`dc${++n}`, at);
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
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

  async function join(u: User): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('farm', { owner: u.account.id });
    const s: Session = { room, slots: [], notices: [], chests: [] };
    const ready = new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        resolve();
      });
    });
    for (const type of [MESSAGE.clock, MESSAGE.skills, MESSAGE.gathered])
      room.onMessage(type, () => {});
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.chest, (m: ChestMessage) => s.chests.push(m));
    room.send(MESSAGE.inventory);
    await ready;
    await wait(100);
    return s;
  }

  const state = (s: Session) => s.room.state as unknown as MapState;
  const me = (s: Session) => state(s).players.get(s.room.sessionId)!;
  const slotOf = (s: Session, id: string) => s.slots.findIndex((x) => x?.itemId === id);
  const lastNotice = (s: Session) => s.notices.at(-1)?.text ?? '';
  const tool = async (s: Session, id: string, x: number, y: number) => {
    s.room.send(MESSAGE.useTool, { slot: slotOf(s, id), x, y });
    await wait();
  };

  it('울타리를 놓으면 막히고, 상자에 넣은 것은 다시 들어와도 그대로', async () => {
    const u = await user([
      ['sickle', 1],
      ['hoe', 1],
      ['fence', 3],
      ['stone_path', 1],
      ['chest', 1],
      ['wood', 20],
    ]);
    const s = await join(u);

    // 오른쪽 칸에 울타리
    await tool(s, 'fence', 19, 12);
    expect(state(s).decor.get('19,12')?.kind).toBe('fence');
    expect(countItem(s.slots, 'fence')).toBe(2);
    // 내가 서 있는 칸에는 못 놓음, 같은 칸에 또 못 놓음, 경작지에도 못 놓음
    await tool(s, 'fence', 18, 12);
    expect(lastNotice(s)).toContain('서 있는');
    await tool(s, 'fence', 19, 12);
    expect(lastNotice(s)).toContain('이미');

    // 오른쪽으로 걸어도 울타리 앞에서 멈춤
    const right = encodeInput({ up: false, down: false, left: false, right: true });
    for (let i = 1; i <= 15; i++) s.room.send(MESSAGE.move, { seq: i, input: right });
    await wait(1000);
    expect(me(s).x).toBeLessThanOrEqual(19 * TILE_SIZE - PLAYER_BOX.halfW);

    // 돌길은 밟고 지나갈 수 있고, 그 위에서는 괭이질 안 됨
    await tool(s, 'stone_path', 18, 11);
    expect(state(s).decor.get('18,11')?.kind).toBe('stone_path');
    await tool(s, 'hoe', 18, 11);
    expect(lastNotice(s)).toContain('꾸미기');

    // 상자: 나무 20을 넣음
    await tool(s, 'chest', 17, 12);
    expect(state(s).decor.get('17,12')?.kind).toBe('chest');
    s.room.send(MESSAGE.chestOpen, { x: 17, y: 12 });
    await vi.waitFor(() => expect(s.chests).toHaveLength(1));
    expect(s.chests[0]!.items.every((x) => !x)).toBe(true);
    s.room.send(MESSAGE.chestMove, { x: 17, y: 12, dir: 'put', slot: slotOf(s, 'wood') });
    await vi.waitFor(() => expect(s.chests).toHaveLength(2));
    expect(countItem(s.chests[1]!.items, 'wood')).toBe(20);
    expect(countItem(s.slots, 'wood')).toBe(0);
    // 비어 있지 않은 상자는 못 거둠
    await tool(s, 'sickle', 17, 12);
    expect(lastNotice(s)).toContain('비운');

    // 낫으로 울타리 거두기
    await tool(s, 'sickle', 19, 12);
    expect(state(s).decor.has('19,12')).toBe(false);
    expect(countItem(s.slots, 'fence')).toBe(3);
    await tool(s, 'fence', 19, 12);
    await s.room.leave();
    await wait(300);

    // DB(저장소)에 가방과 같이 저장됨
    const eco = await t.store.loadEconomy(u.character.id);
    expect(eco.decor.map((d) => `${d.kind}@${d.x},${d.y}`).sort()).toEqual([
      'chest@17,12',
      'fence@19,12',
      'stone_path@18,11',
    ]);
    expect(countItem(eco.decor.find((d) => d.kind === 'chest')!.items!, 'wood')).toBe(20);
    expect(countItem(eco.inventory, 'wood')).toBe(0);

    // 다시 들어와서 꺼내기
    const again = await join(u);
    expect(state(again).decor.size).toBe(3);
    again.room.send(MESSAGE.chestOpen, { x: 17, y: 12 });
    await vi.waitFor(() => expect(again.chests).toHaveLength(1));
    const woodSlot = again.chests[0]!.items.findIndex((x) => x?.itemId === 'wood');
    again.room.send(MESSAGE.chestMove, { x: 17, y: 12, dir: 'take', slot: woodSlot });
    await vi.waitFor(() => expect(countItem(again.slots, 'wood')).toBe(20));
    // 빈 상자는 거둠
    await tool(again, 'sickle', 17, 12);
    expect(state(again).decor.has('17,12')).toBe(false);
    expect(countItem(again.slots, 'chest')).toBe(1);
    await again.room.leave();
  }, 20_000);

  it('농장 꾸미기 밀기: 한 칸씩, 갈아 둔 땅으로는 못 밂, 상자는 안의 것과 함께', async () => {
    // 경작지 (20,18) 바로 위 풀밭 근처에 섬
    const u = await user(
      [
        ['hoe', 1],
        ['fence', 1],
        ['chest', 1],
        ['wood', 5],
      ],
      { map: 'farm', ...tileCenter({ tileX: 21, tileY: 16 }) },
    );
    const s = await join(u);
    const push = async (x: number, y: number, dir: string) => {
      s.room.send(MESSAGE.decorPush, { x, y, dir });
      await wait();
    };
    // 울타리 (20,17): 아래 갈아 둔 땅 (20,18)으로는 못 밂
    await tool(s, 'hoe', 20, 18);
    await tool(s, 'fence', 20, 17);
    expect(state(s).decor.get('20,17')?.kind).toBe('fence');
    await push(20, 17, 'down');
    expect(lastNotice(s)).toContain('갈아 둔 땅');
    expect(state(s).decor.get('20,17')?.kind).toBe('fence');
    // 위로는 한 칸 (20,16)
    await push(20, 17, 'up');
    expect(state(s).decor.has('20,17')).toBe(false);
    expect(state(s).decor.get('20,16')?.kind).toBe('fence');

    // 상자에 나무를 넣고 밀어도 그대로: (22,16) → (22,15)
    await tool(s, 'chest', 22, 16);
    expect(state(s).decor.get('22,16')?.kind).toBe('chest');
    s.room.send(MESSAGE.chestMove, { x: 22, y: 16, dir: 'put', slot: slotOf(s, 'wood') });
    await wait();
    // 이름표를 붙이면 상자 창과 모두의 화면에 보이고, 밀어도 따라감
    s.room.send(MESSAGE.chestLabel, { x: 22, y: 16, text: '  나무 상자 ' });
    await wait();
    expect(s.chests.at(-1)?.label).toBe('나무 상자');
    expect(state(s).decor.get('22,16')?.label).toBe('나무 상자');
    await push(22, 16, 'up');
    expect(state(s).decor.get('22,15')?.kind).toBe('chest');
    expect(state(s).decor.get('22,15')?.label).toBe('나무 상자');
    await s.room.leave();
    await wait(300);
    const saved = await t.store.loadEconomy(u.character.id);
    const chest = saved.decor.find((d) => d.kind === 'chest')!;
    expect([chest.x, chest.y, chest.label]).toEqual([22, 15, '나무 상자']);
    expect(countItem(chest.items!, 'wood')).toBe(5);
  });

  it('친구 농장에서는 꾸미기를 놓거나 상자를 열 수 없음', async () => {
    const owner = await user([['chest', 1]]);
    const guest = await user([
      ['fence', 1],
      ['sickle', 1],
    ]);
    await t.store.addFriend(owner.character.id, guest.character.id);
    const o = await join(owner);
    await tool(o, 'chest', 17, 12);
    expect(state(o).decor.get('17,12')?.kind).toBe('chest');

    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = guest.token;
    t.visitAt(guest, 'farm', owner.account.id, AT_LAWN);
    const room = await sdk.joinOrCreate('farm', { owner: owner.account.id });
    const g: Session = { room, slots: [], notices: [], chests: [] };
    for (const type of [MESSAGE.clock, MESSAGE.skills, MESSAGE.gathered, MESSAGE.inventory])
      room.onMessage(type, (m: InventoryMessage) => {
        if (type === MESSAGE.inventory) g.slots = m.slots;
      });
    room.onMessage(MESSAGE.inventoryUpdate, () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => g.notices.push(m));
    room.onMessage(MESSAGE.chest, (m: ChestMessage) => g.chests.push(m));
    room.send(MESSAGE.inventory);
    await vi.waitFor(() => expect(g.slots.length).toBeGreaterThan(0));
    await wait(100);

    await tool(g, 'fence', 18, 13);
    expect(lastNotice(g)).toContain('내 농장');
    await tool(g, 'sickle', 17, 12);
    expect(lastNotice(g)).toContain('거둘 수 없어요');
    room.send(MESSAGE.chestOpen, { x: 17, y: 12 });
    await wait();
    expect(lastNotice(g)).toContain('주인만');
    expect(g.chests).toHaveLength(0);
    // 친구는 이름표도 못 붙임
    room.send(MESSAGE.chestLabel, { x: 17, y: 12, text: '내 거' });
    await wait();
    expect(lastNotice(g)).toContain('주인만');
    expect(state(g).decor.get('17,12')?.label ?? '').toBe('');
    await room.leave();
    await o.room.leave();
  });

  it('눈사람: 눈 오는 날 맨손으로 눈덩이, 겨울에만 세움, E로 꾸밈 바꾸기', async () => {
    while (clock.time().season === 'winter') clock.nextSeason();
    clock.setWeather('sunny');
    // 경작지 (20,18) 위 풀밭
    const u = await user(
      [
        ['snowman', 1],
        ['hoe', 1],
      ],
      { map: 'farm', ...tileCenter({ tileX: 21, tileY: 16 }) },
    );
    const s = await join(u);
    const server = t.colyseus.getRoomById(s.room.roomId) as unknown as RoomCore;
    server.checkDay(true);
    const empty = () => s.slots.findIndex((x, i) => i < 10 && !x);
    const hand = async (x: number, y: number) => {
      s.room.send(MESSAGE.useTool, { slot: empty(), x, y });
      await wait();
    };
    // 겨울이 아니면 못 세움
    await tool(s, 'snowman', 22, 16);
    expect(lastNotice(s)).toContain('겨울에만');
    expect(state(s).decor.has('22,16')).toBe(false);
    // 눈이 안 오면 맨손으로는 아무것도
    await hand(21, 17);
    expect(slotOf(s, 'snowball')).toBe(-1);
    // 눈 오는 날: 빈 땅에서 눈덩이 하나, 기력 1
    clock.setWeather('snow');
    server.checkDay(true);
    const energy = me(s).energy;
    await hand(21, 17);
    await vi.waitFor(() => expect(countItem(s.slots, 'snowball')).toBe(1));
    expect(me(s).energy).toBe(energy - 1);
    // 갈아 둔 땅은 눈덩이가 아니라 원래 도구 처리
    await tool(s, 'hoe', 20, 18);
    await hand(20, 18);
    expect(countItem(s.slots, 'snowball')).toBe(1);
    // 겨울: 세우고, 맨손으로 눈사람을 봐도 눈덩이가 아님, E로 꾸밈 (모자 → 목도리)
    while (clock.time().season !== 'winter') clock.nextSeason();
    clock.setWeather('snow');
    server.checkDay(true);
    await tool(s, 'snowman', 22, 16);
    expect(state(s).decor.get('22,16')?.kind).toBe('snowman');
    await hand(22, 16);
    expect(countItem(s.slots, 'snowball')).toBe(1);
    await wait(300);
    s.room.send(MESSAGE.decorTurn, { x: 22, y: 16 });
    await vi.waitFor(() => expect(state(s).decor.get('22,16')?.rot).toBe(1));
    expect(lastNotice(s)).toContain('목도리');
    await s.room.leave();
  });
});
