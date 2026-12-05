import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  addItem,
  countItem,
  emptyInventory,
  emptyBag,
  emptySkills,
  mapInfo,
  tileCenter,
  type GatheredMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type MapId,
  type NoticeMessage,
  type SkillXp,
  type SkillsMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2605;
const tree = mapInfo('forest').gather.find((p) => p.kind === 'tree')!;
const bush = mapInfo('forest').gather.find((p) => p.kind === 'bush')!;
const AT_TREE = { map: 'forest', ...tileCenter(tree) };
const AT_BUSH = { map: 'forest', ...tileCenter(bush) };
const AT_SHOP = { map: 'town', ...tileCenter({ tileX: 17, tileY: 12 }) };

type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

interface Session {
  room: Room;
  slots: Inventory;
  gold: number;
  notices: NoticeMessage[];
  gathered: string[];
  skills: SkillXp | null;
}

const wait = (ms = 260) => new Promise((r) => setTimeout(r, ms));

describe('채집·숙련도', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000); // 봄 1일
    // 난수 0.99 → 2배·희귀 없음
    t = await bootTestServer(PORT, {
      clock,
      saveIntervalMs: 60_000,
      rand: () => 0.99,
      projectScale: 0.01,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(
    at: { map: string; x: number; y: number },
    items: [string, number][] = [],
    skills: Partial<SkillXp> = {},
    gold = 1000,
  ) {
    const u = await t.makeUser(`gat${++n}`, at);
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: { ...emptySkills(), ...skills },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: gold, balance: gold }],
    );
    return u;
  }

  async function join(u: User, map: MapId, owner?: string): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate(
      map,
      map === 'farm' ? { owner: owner ?? u.account.id } : {},
    );
    const s: Session = { room, slots: [], gold: -1, notices: [], gathered: [], skills: null };
    const ready = new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        s.gold = m.gold;
        resolve();
      });
    });
    for (const type of [MESSAGE.clock, MESSAGE.friends, MESSAGE.projects, MESSAGE.gatherHit])
      room.onMessage(type, () => {});
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      if (m.gold !== undefined) s.gold = m.gold;
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.skills, (m: SkillsMessage) => (s.skills = m.xp));
    room.onMessage(MESSAGE.gathered, (m: GatheredMessage) => {
      s.gathered = m.reset ? m.pointIds : [...s.gathered, ...m.pointIds];
    });
    room.send(MESSAGE.inventory);
    await ready;
    await wait(100);
    return s;
  }

  const gather = async (s: Session, pointId: string, slot = 0) => {
    s.room.send(MESSAGE.gather, { pointId, slot });
    await wait();
  };
  const lastNotice = (s: Session) => s.notices.at(-1)?.text ?? '';
  const me = (s: Session) => (s.room.state as unknown as MapState).players.get(s.room.sessionId)!;

  it('두 사람이 같은 나무를 각자 벨 수 있음 (도끼로 3번, 한 번에 기력 2)', async () => {
    const a = await join(await user(AT_TREE, [['axe', 1]]), 'forest');
    const b = await join(await user(AT_TREE, [['axe', 1]]), 'forest');
    for (let i = 0; i < 3; i++) await gather(a, tree.id);
    expect(countItem(a.slots, 'wood')).toBe(3);
    expect(me(a).energy).toBe(150 - 6);
    expect(a.gathered).toContain(tree.id);
    expect(a.skills?.foraging).toBe(5);

    // b는 a가 벤 나무를 그대로 벨 수 있음
    expect(b.gathered).not.toContain(tree.id);
    for (let i = 0; i < 3; i++) await gather(b, tree.id);
    expect(countItem(b.slots, 'wood')).toBe(3);

    // 같은 날 다시는 안 됨
    await gather(a, tree.id);
    expect(lastNotice(a)).toContain('이미 채집');
    expect(countItem(a.slots, 'wood')).toBe(3);

    // 다음 날 06:00에 다시 생김
    clock.addDays(1);
    await vi.waitFor(() => expect(a.gathered).toEqual([]));
    for (let i = 0; i < 3; i++) await gather(a, tree.id);
    expect(countItem(a.slots, 'wood')).toBe(6);

    // DB에도 오늘 채집한 지점과 XP가 남음
    await a.room.leave();
    await wait(200);
    const eco = await t.store.loadEconomy(
      [...t.store.characters.values()].find((c) => c.name === `gat${n - 1}`)!.id,
    );
    expect(eco.skills.foraging).toBe(10);
    expect(Object.keys(eco.gathered)).toEqual([`forest:${tree.id}`]);
    await b.room.leave();
  });

  it('도구가 없으면 못 베고, 덤불은 맨손으로 (봄: 산딸기)', async () => {
    const s = await join(await user(AT_BUSH), 'forest');
    await gather(s, bush.id);
    expect(countItem(s.slots, 'wild_berry')).toBe(2);
    const far = await join(await user(AT_BUSH), 'forest');
    await gather(far, tree.id);
    expect(lastNotice(far)).toMatch(/너무 멀어요|도끼/);
    await s.room.leave();
    await far.room.leave();
    const noAxe = await join(await user(AT_TREE, [['hoe', 1]]), 'forest');
    await gather(noAxe, tree.id);
    expect(lastNotice(noAxe)).toContain('도끼가 필요');
    await noAxe.room.leave();
  });

  it('레벨이 오르면 보상이 바로: 농사 Lv2 → 잡화점에 딸기 씨앗', async () => {
    const u = await user(AT_SHOP, [], { farming: 90 });
    const town = await join(u, 'town');
    const buy = async (itemId: string) => {
      town.room.send(MESSAGE.buy, { req: `b${++req}`, itemId, quantity: 1 });
      await wait();
    };
    await buy('strawberry_seed');
    expect(lastNotice(town)).toContain('팔지 않는');
    await town.room.leave();

    // 내 농장에서 다 자란 감자 수확 (농사 XP 15 → 105 = Lv2)
    const today = clock.today();
    await t.store.saveFarm(u.account.id, [
      { x: 20, y: 18, crop: 'potato', growth: 99, wateredDay: -1, withered: false, day: today },
    ]);
    const c = t.store.characters.get(u.character.id)!;
    Object.assign(c, { currentMap: 'farm', ...tileCenter({ tileX: 20, tileY: 18 }) });
    const farm = await join(u, 'farm');
    farm.room.send(MESSAGE.useTool, { slot: 0, x: 20, y: 18 });
    await wait();
    expect(farm.skills?.farming).toBe(105);
    expect(farm.notices.some((x) => x.text.includes('농사 숙련도 Lv2'))).toBe(true);
    await farm.room.leave();

    Object.assign(c, { currentMap: 'town', ...tileCenter({ tileX: 17, tileY: 12 }) });
    const again = await join(u, 'town');
    again.room.send(MESSAGE.buy, { req: `b${++req}`, itemId: 'strawberry_seed', quantity: 1 });
    await wait();
    expect(countItem(again.slots, 'strawberry_seed')).toBe(1);
    await again.room.leave();
  });

  it('깊은숲은 "숲 다리 수리" 달성 뒤에만, 꽃밭 달성하면 기력 최대치 +10이 바로', async () => {
    const u = await user({ map: 'forest', ...tileCenter({ tileX: 24, tileY: 3 }) });
    await expect(join(u, 'deep_forest')).rejects.toThrow();

    const s = await join(u, 'forest');
    expect(me(s).energyMax).toBe(150);
    // 의뢰 1·2·3을 게시판에서 바로 채움 (목표 × 0.01)
    const fill = (itemId: string, q: number) => t.board.contribute('x', '테스트', itemId, q);
    expect(fill('potato', 3)).toMatchObject({ ok: true, completed: true });
    t.board.announce(t.board.defs[0]!);
    fill('wood', 8);
    const bridge = fill('stone', 4);
    expect(bridge).toMatchObject({ ok: true, completed: true });
    t.board.announce(t.board.defs[1]!);
    fill('wildflower', 3);
    fill('wild_berry', 2);
    expect(fill('stone', 2)).toMatchObject({ ok: true, completed: true });
    t.board.announce(t.board.defs[2]!);
    await vi.waitFor(() => expect(me(s).energyMax).toBe(160));
    expect(me(s).energy).toBe(160);
    await s.room.leave();

    // 깊은숲에서 다시 접속 (함께 쓰는 맵은 포털로 오거나 마지막에 있던 맵만)
    const at = tileCenter(mapInfo('deep_forest').spawn);
    await t.store.savePositions([
      {
        characterId: u.character.id,
        currentMap: 'deep_forest',
        ...at,
        facing: 'down',
        energy: 150,
        energyDay: -1,
        water: 40,
      },
    ]);
    const deep = await join(u, 'deep_forest');
    expect(deep.room.name).toBe('deep_forest');
    await deep.room.leave();
  });
});
