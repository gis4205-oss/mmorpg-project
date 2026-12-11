// 집 안 꾸미기 (docs/GAME_DATA.md 21장): 농장 집 문 → 집 안. 가구는 집 안에만, 울타리 등은 밖에만.
// 같은 칸이라도 농장과 집 안의 꾸미기는 따로 저장
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  FURNITURE_PAINTS,
  PAINT_BOOK_STYLE,
  PAINT_TITLE,
  MESSAGE,
  type PhotoLikeMessage,
  type GuestbookMessage,
  PHOTO_H,
  PHOTO_W,
  addItem,
  encodePhoto,
  photoKey,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type DecorRecord,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2633;
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

interface Session {
  room: Room;
  slots: Inventory;
  notices: string[];
}

describe('집 안 꾸미기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000),
      saveIntervalMs: 60_000,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(token: string, map: 'farm' | 'house', owner: string): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room = await sdk.joinOrCreate(map, { owner });
    const s: Session = { room, slots: [], notices: [] };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });
    await wait(100);
    return s;
  }
  const state = (s: Session) => s.room.state as unknown as MapState;
  const slotOf = (s: Session, id: string) => s.slots.findIndex((x) => x?.itemId === id);
  const tool = async (s: Session, id: string, x: number, y: number) => {
    s.room.send(MESSAGE.useTool, { slot: slotOf(s, id), x, y });
    await wait();
  };

  it('가구는 집 안에, 울타리는 밖에. 농장 꾸미기와 따로 저장', async () => {
    const u = await t.makeUser('hs1', { map: 'house', ...tileCenter({ tileX: 5, tileY: 6 }) });
    let inv = emptyInventory();
    for (const [id, q] of [
      ['sickle', 1],
      ['bed', 2],
      ['rug', 1],
      ['chair', 1],
      ['table', 1],
      ['fence', 1],
    ] as const)
      inv = addItem(inv, id, q).inventory;
    // 농장 (6,6)에는 이미 울타리가 있음 (집 안 같은 칸과 섞이면 안 됨)
    const farmFence: DecorRecord = { x: 18, y: 12, kind: 'fence' };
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
        decor: [farmFence],
        bag: emptyBag(),
      },
      [],
      true,
    );

    const s = await join(u.token, 'house', u.account.id);
    expect(state(s).decor.size).toBe(0);
    // 침대는 2×2칸: (6,6)~(7,7)
    await tool(s, 'bed', 6, 6);
    expect(state(s).decor.get('6,6')?.kind).toBe('bed');
    expect(countItem(s.slots, 'bed')).toBe(1);
    // 침대의 다른 칸에 의자를 놓을 수 없음
    await tool(s, 'chair', 7, 7);
    expect(s.notices.at(-1)).toContain('이미');
    // 러그(3×2)는 침대 밑에도 깔 수 있고, 러그 위에 식탁(2×1)을 놓을 수 있음
    await tool(s, 'rug', 5, 7);
    expect(state(s).decor.get('5,7/u')?.kind).toBe('rug');
    await tool(s, 'table', 4, 8);
    expect(state(s).decor.get('4,8')?.kind).toBe('table');
    // 울타리는 집 안에 못 놓음
    await tool(s, 'fence', 4, 6);
    expect(s.notices.at(-1)).toContain('집 밖');
    expect(state(s).decor.has('4,6')).toBe(false);
    // 낫: 침대는 어느 칸을 바라봐도 거둠, 식탁이 있는 칸은 식탁 먼저, 빈 러그 칸은 러그
    await tool(s, 'sickle', 7, 6);
    expect(state(s).decor.has('6,6')).toBe(false);
    expect(countItem(s.slots, 'bed')).toBe(2);
    await tool(s, 'bed', 6, 6);
    await tool(s, 'sickle', 5, 8);
    expect(state(s).decor.has('4,8')).toBe(false);
    expect(state(s).decor.has('5,7/u')).toBe(true);
    await tool(s, 'sickle', 5, 8);
    expect(state(s).decor.has('5,7/u')).toBe(false);
    expect(countItem(s.slots, 'rug')).toBe(1);
    await s.room.leave();
    await wait(300);

    const saved = await t.store.loadEconomy(u.character.id);
    expect(saved.decor.map((d) => `${d.map ?? 'farm'}:${d.kind}@${d.x},${d.y}`).sort()).toEqual([
      'farm:fence@18,12',
      'house:bed@6,6',
    ]);

    // 농장에는 울타리만 (집 안 침대는 안 보임), 가구는 농장에 못 놓음
    const f = await join(u.token, 'farm', u.account.id);
    expect([...state(f).decor.values()].map((d) => d.kind)).toEqual(['fence']);
    const me = state(f).players.get(f.room.sessionId)!;
    const tx = Math.floor(me.x / 16);
    const ty = Math.floor(me.y / 16);
    await tool(f, 'bed', tx + 1, ty);
    expect(f.notices.at(-1)).toContain('집 안');
    await f.room.leave();
    await wait(300);
    const again = await t.store.loadEconomy(u.character.id);
    expect(again.decor).toHaveLength(2);
  });

  it('친구가 아니면 남의 집에 못 들어가고, 친구도 가구는 못 놓음', async () => {
    const owner = await t.makeUser('hs2', { map: 'house', ...tileCenter({ tileX: 5, tileY: 6 }) });
    const guest = await t.makeUser('hs3', { map: 'house', ...tileCenter({ tileX: 5, tileY: 6 }) });
    await expect(join(guest.token, 'house', owner.account.id)).rejects.toThrow();
    await t.store.addFriend(owner.character.id, guest.character.id);
    let inv = emptyInventory();
    inv = addItem(inv, 'chair', 1).inventory;
    await t.store.saveEconomy(
      guest.character.id,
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
    // 주인이 접속해 있을 때 (없으면 구경만 — invites.test.ts)
    const o = await join(owner.token, 'house', owner.account.id);
    t.visitAt(guest, 'house', owner.account.id, tileCenter({ tileX: 5, tileY: 6 }));
    const g = await join(guest.token, 'house', owner.account.id);
    await tool(g, 'chair', 6, 6);
    expect(g.notices.at(-1)).toContain('내 집에만');
    g.room.send(MESSAGE.decorTurn, { x: 6, y: 6 });
    await wait();
    expect(g.notices.at(-1)).toContain('내 집에서만');
    g.room.send(MESSAGE.decorPush, { x: 6, y: 6, dir: 'left' });
    await wait();
    expect(g.notices.at(-1)).toContain('내 집에서만 옮길');
    await g.room.leave();
    await o.room.leave();
  });

  it('가구 돌리기: 옆으로 돌리면 차지하는 칸이 바뀌고, 막히면 안 돌아감. 방향은 저장', async () => {
    const u = await t.makeUser('hs5', { map: 'house', ...tileCenter({ tileX: 5, tileY: 6 }) });
    let inv = emptyInventory();
    for (const [id, q] of [
      ['table', 1],
      ['chair', 2],
      ['bed', 1],
    ] as const)
      inv = addItem(inv, id, q).inventory;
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
    const s = await join(u.token, 'house', u.account.id);
    const turn = async (x: number, y: number) => {
      s.room.send(MESSAGE.decorTurn, { x, y });
      await wait();
    };
    // 식탁 (6,6)~(7,6) → 세로 (6,6)~(6,7) (좌우가 같아서 두 방향뿐)
    await tool(s, 'table', 6, 6);
    await turn(7, 6);
    expect(state(s).decor.get('6,6')?.rot).toBe(1);
    await tool(s, 'chair', 7, 6); // 비게 된 칸에 의자를 놓을 수 있음
    expect(state(s).decor.get('7,6')?.kind).toBe('chair');
    // 다시 가로로 돌리려면 (7,6)이 필요한데 의자가 있음 → 그대로
    await turn(6, 7);
    expect(state(s).decor.get('6,6')?.rot).toBe(1);
    expect(s.notices.at(-1)).toContain('돌릴 자리가 없어요');
    // 의자는 세 방향: 오른쪽 → 왼쪽 → 앞
    await turn(7, 6);
    expect(state(s).decor.get('7,6')?.rot).toBe(1);
    await turn(7, 6);
    expect(state(s).decor.get('7,6')?.rot).toBe(2);
    // 침대는 돌릴 수 없음
    await tool(s, 'bed', 3, 7);
    await turn(3, 7);
    expect(s.notices.at(-1)).toContain('돌릴 수 없어요');
    await s.room.leave();
    await wait(300);
    const saved = await t.store.loadEconomy(u.character.id);
    const rot = (k: string) => saved.decor.find((d) => d.kind === k)?.rot ?? 0;
    expect([rot('table'), rot('chair'), rot('bed')]).toEqual([1, 2, 0]);
  });

  it('가구 밀기: 바라보는 쪽으로 한 칸, 막히면 그대로, 방향은 따라감, 저장', async () => {
    const u = await t.makeUser('hs6', { map: 'house', ...tileCenter({ tileX: 5, tileY: 6 }) });
    let inv = emptyInventory();
    for (const [id, q] of [
      ['sofa', 1],
      ['chair', 1],
    ] as const)
      inv = addItem(inv, id, q).inventory;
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
    const s = await join(u.token, 'house', u.account.id);
    const push = async (x: number, y: number, dir: string) => {
      s.room.send(MESSAGE.decorPush, { x, y, dir });
      await wait();
    };
    // 소파 (6,6)~(7,6)을 오른쪽 칸 (7,6)을 잡고 오른쪽으로 → (7,6)~(8,6)
    await tool(s, 'sofa', 6, 6);
    s.room.send(MESSAGE.decorTurn, { x: 6, y: 6 }); // 세로로 돌린 채 밀어도 방향은 그대로
    await wait();
    await push(6, 7, 'right');
    expect(state(s).decor.has('6,6')).toBe(false);
    expect(state(s).decor.get('7,6')?.kind).toBe('sofa');
    expect(state(s).decor.get('7,6')?.rot).toBe(1);
    // 앞에 의자가 있으면 못 밈
    await tool(s, 'chair', 6, 6);
    await push(7, 6, 'left');
    expect(s.notices.at(-1)).toContain('더 밀 수 없어요');
    expect(state(s).decor.get('7,6')?.kind).toBe('sofa');
    // 위로 계속 밀면 벽(천장 쪽 벽지 줄) 앞에서 멈춤
    await push(7, 6, 'up');
    await push(7, 6, 'up');
    await push(7, 6, 'up');
    await push(7, 6, 'up');
    const top = [...state(s).decor.values()].find((d) => d.kind === 'sofa')!;
    expect(top.y).toBeGreaterThanOrEqual(3);
    expect(s.notices.at(-1)).toContain('더 밀 수 없어요');
    await s.room.leave();
    await wait(300);
    const saved = await t.store.loadEconomy(u.character.id);
    const sofa = saved.decor.find((d) => d.kind === 'sofa')!;
    expect([sofa.x, sofa.y, sofa.rot]).toEqual([7, top.y, 1]);
  });

  it('벽에 거는 것은 벽지 칸에만 (바닥·창문은 안 됨), 낫으로 거둠', async () => {
    const u = await t.makeUser('hs4', { map: 'house', ...tileCenter({ tileX: 6, tileY: 3 }) });
    let inv = emptyInventory();
    for (const [id, q] of [
      ['sickle', 1],
      ['painting', 2],
    ] as const)
      inv = addItem(inv, id, q).inventory;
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
    const s = await join(u.token, 'house', u.account.id);
    await tool(s, 'painting', 6, 4);
    expect(s.notices.at(-1)).toContain('벽');
    await tool(s, 'painting', 4, 1); // 창문
    expect(s.notices.at(-1)).toContain('벽');
    await tool(s, 'painting', 6, 2);
    expect(state(s).decor.get('6,2')?.kind).toBe('painting');
    await tool(s, 'painting', 6, 2);
    expect(s.notices.at(-1)).toContain('이미');
    await tool(s, 'sickle', 6, 2);
    expect(state(s).decor.has('6,2')).toBe(false);
    expect(countItem(s.slots, 'painting')).toBe(2);
    await s.room.leave();
  });

  it('물고기 탁본: E로 크기 기록이 있는 물고기를 차례로 걸고, 어항은 물고기를 들고 넣음·거두면 같이 돌아옴', async () => {
    const u = await t.makeUser('hs7', { map: 'house', ...tileCenter({ tileX: 6, tileY: 3 }) });
    let inv = emptyInventory();
    for (const [id, q] of [
      ['sickle', 1],
      ['fish_print', 1],
      ['fish_tank', 1],
      ['crucian', 2],
      ['carp', 1],
    ] as const)
      inv = addItem(inv, id, q).inventory;
    const eco = {
      gold: 0,
      inventoryReady: true,
      inventory: inv,
      shipping: [],
      skills: emptySkills(),
      gathered: {},
      farmLevel: 0,
      decor: [],
      bag: emptyBag(),
    };
    await t.store.saveEconomy(u.character.id, eco, []);
    let s = await join(u.token, 'house', u.account.id);
    const turn = async (x: number, y: number) => {
      s.room.send(MESSAGE.decorTurn, { x, y });
      await wait();
    };
    // 기록이 없으면 못 검
    await tool(s, 'fish_print', 6, 2);
    expect(state(s).decor.get('6,2')?.kind).toBe('fish_print');
    await turn(6, 2);
    expect(s.notices.at(-1)).toContain('크기 기록이 없어요');
    await s.room.leave();
    await wait(300);
    // 기록을 넣고 다시: 붕어 → 잉어 → 붕어 (도감 순서)
    const saved = await t.store.loadEconomy(u.character.id);
    await t.store.saveEconomy(
      u.character.id,
      {
        ...saved,
        collection: { found: {}, rewarded: 0, filled: true, sizes: { crucian: 21.5, carp: 55 } },
      },
      [],
    );
    s = await join(u.token, 'house', u.account.id);
    await turn(6, 2);
    expect(state(s).decor.get('6,2')?.label).toBe('crucian:21.5');
    expect(s.notices.at(-1)).toContain('붕어 21.5cm');
    await turn(6, 2);
    expect(state(s).decor.get('6,2')?.label).toBe('carp:55');
    await turn(6, 2);
    expect(state(s).decor.get('6,2')?.label).toBe('crucian:21.5');
    // 어항 (6,4)~(7,4): 붕어를 들고 넣음 → 잉어로 바꾸면 붕어는 놓아줌
    await tool(s, 'fish_tank', 6, 4);
    expect(state(s).decor.get('6,4')?.kind).toBe('fish_tank');
    await tool(s, 'crucian', 6, 4);
    expect(state(s).decor.get('6,4')?.label).toBe('crucian');
    expect(countItem(s.slots, 'crucian')).toBe(1);
    await tool(s, 'carp', 7, 4);
    expect(state(s).decor.get('6,4')?.label).toBe('carp');
    expect(countItem(s.slots, 'carp')).toBe(0);
    expect(s.notices.at(-1)).toContain('놓아줬어요');
    // 낫으로 거두면 어항과 잉어가 같이 가방으로
    await tool(s, 'sickle', 6, 4);
    expect(state(s).decor.has('6,4')).toBe(false);
    expect(countItem(s.slots, 'fish_tank')).toBe(1);
    expect(countItem(s.slots, 'carp')).toBe(1);
    await s.room.leave();
    await wait(300);
    // 탁본 물고기는 저장됨 (DB label 칸)
    const after = await t.store.loadEconomy(u.character.id);
    expect(after.decor.find((d) => d.kind === 'fish_print')?.label).toBe('crucian:21.5');
  });

  it('큰 어항: 물고기 넷까지, 다섯째는 먼저 넣은 물고기를 놓아줌, 거두면 넷 다 가방으로', async () => {
    const u = await t.makeUser('hs8', { map: 'house', ...tileCenter({ tileX: 6, tileY: 3 }) });
    let inv = emptyInventory();
    for (const [id, q] of [
      ['sickle', 1],
      ['big_tank', 1],
      ['crucian', 3],
      ['carp', 2],
    ] as const)
      inv = addItem(inv, id, q).inventory;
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
    const s = await join(u.token, 'house', u.account.id);
    // (6,4)~(8,4)
    await tool(s, 'big_tank', 6, 4);
    expect(state(s).decor.get('6,4')?.kind).toBe('big_tank');
    for (const [id, x] of [
      ['crucian', 6],
      ['carp', 7],
      ['crucian', 8],
      ['crucian', 6],
    ] as const)
      await tool(s, id, x, 4);
    expect(state(s).decor.get('6,4')?.label).toBe('crucian,carp,crucian,crucian');
    expect(s.notices.at(-1)).toContain('4/4');
    await tool(s, 'carp', 7, 4);
    expect(state(s).decor.get('6,4')?.label).toBe('carp,crucian,crucian,carp');
    expect(s.notices.at(-1)).toContain('먼저 넣은 붕어는 놓아줬어요');
    expect(countItem(s.slots, 'crucian')).toBe(0);
    await tool(s, 'sickle', 8, 4);
    expect(state(s).decor.has('6,4')).toBe(false);
    expect(countItem(s.slots, 'big_tank')).toBe(1);
    expect(countItem(s.slots, 'carp')).toBe(2);
    expect(countItem(s.slots, 'crucian')).toBe(2);
    await s.room.leave();
  });
  it('답례 꽃병: 색 꽃다발을 들고 꽂음 (하나 씀), 같은 색이 싱싱하면 그대로, 다른 색은 바꿈, 예전 꽃다발은 안 됨, 저장', async () => {
    const u = await t.makeUser('hs8v', { map: 'house', ...tileCenter({ tileX: 6, tileY: 3 }) });
    let inv = emptyInventory();
    for (const [id, q] of [
      ['fav_vase_white', 1],
      ['bouquet_red', 2],
      ['bouquet_sky', 1],
      ['bouquet_yellow', 1],
      ['bouquet', 1],
    ] as const)
      inv = addItem(inv, id, q).inventory;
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
    const s = await join(u.token, 'house', u.account.id);
    await tool(s, 'fav_vase_white', 6, 4);
    expect(state(s).decor.get('6,4')?.kind).toBe('fav_vase_white');
    const day = state(s).day;
    await tool(s, 'bouquet_red', 6, 4);
    expect(state(s).decor.get('6,4')?.label).toBe(`1:${day}`);
    expect(countItem(s.slots, 'bouquet_red')).toBe(1);
    expect(s.notices.at(-1)).toContain('빨간 꽃을 꽂았어요');
    // 같은 색이 아직 싱싱함: 꽃다발을 쓰지 않음
    await tool(s, 'bouquet_red', 6, 4);
    expect(countItem(s.slots, 'bouquet_red')).toBe(1);
    expect(s.notices.at(-1)).toContain('아직 싱싱');
    // 다른 색: 곁에 섞어 꽂음 (두 색)
    await tool(s, 'bouquet_sky', 6, 4);
    expect(state(s).decor.get('6,4')?.label).toBe(`1+7:${day}`);
    expect(countItem(s.slots, 'bouquet_sky')).toBe(0);
    expect(s.notices.at(-1)).toContain('빨간 꽃 곁에 하늘색 꽃을 섞어 꽂았어요');
    // 셋째 색: 먼저 꽂은 빨간 꽃을 정리하고 섞음
    await tool(s, 'bouquet_yellow', 6, 4);
    expect(state(s).decor.get('6,4')?.label).toBe(`7+2:${day}`);
    expect(s.notices.at(-1)).toContain('먼저 꽂은 빨간 꽃은 정리하고 노란 꽃을 섞어 꽂았어요');
    // 색이 없는 예전 꽃다발
    await tool(s, 'bouquet', 6, 4);
    expect(countItem(s.slots, 'bouquet')).toBe(1);
    expect(s.notices.at(-1)).toContain('색이 있는 꽃다발만');
    await s.room.leave();
    await wait(300);
    const saved = await t.store.loadEconomy(u.character.id);
    expect(saved.decor.find((d) => d.kind === 'fav_vase_white')?.label).toBe(`7+2:${day}`);
  });
  it('꾸미기 저장이 실패하는 사이 줄 선 가방 저장에 꾸미기도 같이 (꽂은 꽃다발만 빠지고 꽃병은 옛 그대로 남지 않게)', async () => {
    const u = await t.makeUser('hs8w', { map: 'house', ...tileCenter({ tileX: 6, tileY: 3 }) });
    let inv = emptyInventory();
    inv = addItem(inv, 'fav_vase_white', 1).inventory;
    inv = addItem(inv, 'bouquet_red', 2).inventory;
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
    const s = await join(u.token, 'house', u.account.id);
    await tool(s, 'fav_vase_white', 6, 4);
    await wait(200);
    const server = t.colyseus.getRoomById(s.room.roomId) as unknown as {
      flushEconomies(): void;
      sims: Map<string, { saveChain: Promise<void>; ecoDirty: boolean }>;
    };
    const sim = server.sims.get(s.room.sessionId)!;
    const orig = t.store.saveEconomy.bind(t.store);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const calls: boolean[] = [];
    const spy = vi.spyOn(t.store, 'saveEconomy').mockImplementation(async (...args) => {
      if (args[0] !== u.character.id) return orig(...args);
      calls.push(!!args[3]);
      if (calls.length === 1) {
        await gate;
        throw new Error('DB 잠깐 끊김');
      }
      return orig(...args);
    });
    try {
      const day = state(s).day;
      await tool(s, 'bouquet_red', 6, 4); // 꾸미기 저장 (멈춰 있다가 실패)
      sim.ecoDirty = true;
      server.flushEconomies(); // 그 사이 줄 선 가방 저장
      release();
      await vi.waitFor(() => expect(calls.length).toBe(2));
      await sim.saveChain;
      expect(calls).toEqual([true, true]);
      const saved = await t.store.loadEconomy(u.character.id);
      expect(countItem(saved.inventory, 'bouquet_red')).toBe(1);
      expect(saved.decor.find((d) => d.kind === 'fav_vase_white')?.label).toBe(`1:${day}`);
    } finally {
      spy.mockRestore();
    }
    await s.room.leave();
  });
  it('칠 붓: 내 집 가구를 바라보고 쓰면 다음 색, 다섯 번이면 본래 색, 친구는 못 칠함, 저장', async () => {
    const u = await t.makeUser('hs9', { map: 'house', ...tileCenter({ tileX: 6, tileY: 3 }) });
    const f = await t.makeUser('hs10', { map: 'house', ...tileCenter({ tileX: 6, tileY: 3 }) });
    await t.store.addFriend(u.character.id, f.character.id);
    let inv = emptyInventory();
    for (const [id, q] of [
      ['paint_brush', 1],
      ['chair', 1],
      ['fence', 1],
    ] as const)
      inv = addItem(inv, id, q).inventory;
    const eco = {
      gold: 0,
      inventoryReady: true,
      inventory: inv,
      shipping: [],
      skills: emptySkills(),
      gathered: {},
      farmLevel: 0,
      decor: [],
      bag: emptyBag(),
    };
    await t.store.saveEconomy(u.character.id, eco, []);
    await t.store.saveEconomy(
      f.character.id,
      { ...eco, inventory: addItem(emptyInventory(), 'paint_brush', 1).inventory },
      [],
    );
    const s = await join(u.token, 'house', u.account.id);
    await tool(s, 'chair', 6, 4);
    expect(state(s).decor.get('6,4')?.kind).toBe('chair');
    await tool(s, 'paint_brush', 6, 4);
    expect(state(s).decor.get('6,4')?.paint).toBe(1);
    expect(s.notices.at(-1)).toContain('호두나무 색');
    await tool(s, 'paint_brush', 6, 4);
    expect(state(s).decor.get('6,4')?.paint).toBe(2);
    // 친구는 칠하지 못함
    const g = await join(f.token, 'house', u.account.id);
    // 손님을 의자 옆으로 (집 문 앞에서 들어오므로)
    const server = t.colyseus.getRoomById(g.room.roomId) as unknown as { state: MapState };
    const guest = server.state.players.get(g.room.sessionId)!;
    guest.x = tileCenter({ tileX: 6, tileY: 3 }).x;
    guest.y = tileCenter({ tileX: 6, tileY: 3 }).y;
    await tool(g, 'paint_brush', 6, 4);
    expect(g.notices.at(-1)).toContain('칠할 수 없어요');
    expect(state(s).decor.get('6,4')?.paint).toBe(2);
    await g.room.leave();
    await s.room.leave();
    await wait(300);
    const saved = await t.store.loadEconomy(u.character.id);
    expect(saved.decor.find((d) => d.kind === 'chair')?.paint).toBe(2);
    // 다시 들어와 여섯 번 더: 2 → 본래 색(0)
    const s2 = await join(u.token, 'house', u.account.id);
    expect(state(s2).decor.get('6,4')?.paint).toBe(2);
    s2.room.send(MESSAGE.hello); // 보상 알림은 hello 뒤에
    await wait();
    for (let i = 0; i < FURNITURE_PAINTS.length - 2; i++) await tool(s2, 'paint_brush', 6, 4);
    expect(state(s2).decor.get('6,4')?.paint).toBe(0);
    expect(s2.notices.some((n) => n.includes('본래 색'))).toBe(true);
    // 일곱 색을 다 칠해 봤으니 한정 벽지·칭호
    await wait();
    expect(s2.notices.some((n) => n.includes("칠해 본 색 7가지! 한정 벽지 '칠 견본 벽지'"))).toBe(
      true,
    );
    expect(state(s2).players.get(s2.room.sessionId)?.title).toBe(PAINT_TITLE);
    await s2.room.leave();
    await wait(300);
    expect((await t.store.loadEconomy(u.character.id)).house?.owned).toContain(PAINT_BOOK_STYLE);
  });
  it('사진 액자: 벽에 2칸, 주인이 E로 사진을 걸고 바꿈, 이상한 사진은 안 됨, 저장', async () => {
    const u = await t.makeUser('hs11', { map: 'house', ...tileCenter({ tileX: 6, tileY: 3 }) });
    const inv = addItem(emptyInventory(), 'photo_frame', 1).inventory;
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
    const s = await join(u.token, 'house', u.account.id);
    await tool(s, 'photo_frame', 6, 2);
    expect(state(s).decor.get('6,2')?.kind).toBe('photo_frame');
    expect(state(s).decor.get('6,2')?.label).toBe('');
    const a = encodePhoto(Array.from({ length: PHOTO_W * PHOTO_H }, (_, i) => i % 16));
    const b = encodePhoto(Array.from({ length: PHOTO_W * PHOTO_H }, () => 10));
    // 액자 오른쪽 칸을 바라봐도 됨
    s.room.send(MESSAGE.photoFrame, { x: 7, y: 2, photo: a });
    await wait();
    expect(state(s).decor.get('6,2')?.label).toBe(a);
    expect(s.notices.at(-1)).toContain('사진을 걸었어요');
    // 너무 짧거나 다른 글자는 안 됨
    s.room.send(MESSAGE.photoFrame, { x: 6, y: 2, photo: 'p:00' });
    await wait();
    expect(s.notices.at(-1)).toContain('읽지 못했어요');
    s.room.send(MESSAGE.photoFrame, { x: 6, y: 2, photo: a.replace(/.$/, 'g') });
    await wait();
    expect(state(s).decor.get('6,2')?.label).toBe(a);
    s.room.send(MESSAGE.photoFrame, { x: 6, y: 2, photo: b });
    await wait();
    expect(state(s).decor.get('6,2')?.label).toBe(b);
    await s.room.leave();
    await wait(300);
    const saved = await t.store.loadEconomy(u.character.id);
    expect(saved.decor.find((d) => d.kind === 'photo_frame')?.label).toBe(b);
  });
  it('사진 액자 ♥: 손님만, 사진이 걸린 액자에, 이 집에 하루 한 번, 방 모두에게 ♥', async () => {
    const u = await t.makeUser('hs12', { map: 'house', ...tileCenter({ tileX: 6, tileY: 3 }) });
    const f = await t.makeUser('hs13', { map: 'house', ...tileCenter({ tileX: 6, tileY: 3 }) });
    await t.store.addFriend(u.character.id, f.character.id);
    const photo = encodePhoto(Array.from({ length: PHOTO_W * PHOTO_H }, () => 4));
    const eco = {
      gold: 0,
      inventoryReady: true,
      inventory: emptyInventory(),
      shipping: [],
      skills: emptySkills(),
      gathered: {},
      farmLevel: 0,
      decor: [
        { x: 6, y: 2, kind: 'photo_frame' as const, map: 'house' as const, label: photo },
        { x: 9, y: 2, kind: 'photo_frame' as const, map: 'house' as const },
      ],
      bag: emptyBag(),
    };
    await t.store.saveEconomy(u.character.id, eco, [], true);
    await t.store.saveEconomy(f.character.id, { ...eco, decor: [] }, []);
    const s = await join(u.token, 'house', u.account.id);
    const likes: PhotoLikeMessage[] = [];
    s.room.onMessage(MESSAGE.photoLike, (m: PhotoLikeMessage) => likes.push(m));
    // 주인은 내 액자에 ♥를 못 남김
    s.room.send(MESSAGE.photoLike, { x: 6, y: 2 });
    await wait();
    expect(s.notices.at(-1)).toContain('놀러 간 집');
    const g = await join(f.token, 'house', u.account.id);
    const server = t.colyseus.getRoomById(g.room.roomId) as unknown as { state: MapState };
    const guest = server.state.players.get(g.room.sessionId)!;
    guest.x = tileCenter({ tileX: 8, tileY: 3 }).x;
    guest.y = tileCenter({ tileX: 8, tileY: 3 }).y;
    // 빈 액자는 아무 일 없음
    g.room.send(MESSAGE.photoLike, { x: 9, y: 2 });
    await wait();
    expect(likes).toHaveLength(0);
    g.room.send(MESSAGE.photoLike, { x: 7, y: 2 });
    g.room.send(MESSAGE.photoLike, { x: 6, y: 2 });
    await wait(400);
    expect(likes).toEqual([{ x: 6, y: 2, name: f.character.name }]);
    expect(g.notices).toContain('사진에 ♥를 남겼어요!');
    // 끝난 뒤 또 누르면 오늘은 끝
    g.room.send(MESSAGE.photoLike, { x: 6, y: 2 });
    await wait();
    expect(g.notices.at(-1)).toContain('오늘은 이 집 사진에');
    expect(likes).toHaveLength(1);
    // 손님 쪽 기록(gathered)이 없어져도 DB가 하루 한 번을 지킴 (수와 날짜를 한 줄에)
    const guestSim = (
      t.colyseus.getRoomById(g.room.roomId) as unknown as {
        sims: Map<string, { eco: { gathered: Record<string, number> } }>;
      }
    ).sims.get(g.room.sessionId)!;
    guestSim.eco.gathered = {};
    g.room.send(MESSAGE.photoLike, { x: 6, y: 2 });
    await wait();
    expect(g.notices.at(-1)).toContain('오늘은 이 집 사진에');
    expect(likes).toHaveLength(1);
    expect(s.notices.at(-1)).toContain('사진 액자에 ♥');
    // 방명록에 쌓임: 손님마다 사진 ♥ 수, 모두 몇 개 (♥·한마디가 없어도 줄이 보임)
    const book = await new Promise<GuestbookMessage>((resolve) => {
      s.room.onMessage(MESSAGE.guestbook, resolve);
      s.room.send(MESSAGE.guestbook);
    });
    expect(book.photoLikes).toBe(1);
    expect(book.entries).toEqual([
      expect.objectContaining({ name: f.character.name, photoLikes: 1, liked: false }),
    ]);
    // 사진마다 ♥: 액자 상태에 ♥ 1 (리본), 방명록 사진 모음에 그 사진 (빈 액자는 없음)
    expect(state(s).decor.get('6,2')?.hearts).toBe(1);
    expect(state(s).decor.get('9,2')?.hearts).toBe(0);
    expect(book.photos).toEqual([{ photo, hearts: 1 }]);
    expect(await t.store.photoHearts(u.character.id)).toEqual({ [photoKey(photo)]: 1 });
    await g.room.leave();
    await s.room.leave();
    // 다시 들어와도 (룸을 새로 만들어도) 사진의 ♥가 이어짐
    await wait(300);
    const s2 = await join(u.token, 'house', u.account.id);
    await vi.waitFor(() => expect(state(s2).decor.get('6,2')?.hearts).toBe(1));
    await s2.room.leave();
  });
});
