// 함께 농사 (shared farmHelp.ts, rooms/features/farmHelp.ts): 맡기기·거두기, 주인이 있을 때만, 거둔 것은 주인 가방, 숙련도, 저장
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  BAG_TICKET_ID,
  COLLECTIBLES,
  GIVE_MIN_XP,
  HELP_XP_DAILY,
  MESSAGE,
  TOGETHER_MS,
  TOGETHER_TEXT,
  TOOL_COOLDOWN_MS,
  addItem,
  countItem,
  cropById,
  emptyCollection,
  emptyInventory,
  emptySkills,
  helpToolProblem,
  helpXp,
  levelOf,
  tileCenter,
  type FarmHelpMessage,
  type FarmTileRecord,
  type FriendsMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { emptyEconomy, type Economy } from '../src/store.ts';
import type { createMapRoom, MapState } from '../src/rooms/MapRoom.ts';
import type { Sim } from '../src/rooms/roomTypes.ts';
import { JOINT_RETRY, queueEconomies, queueEconomySave } from '../src/rooms/features/collection.ts';
import { HELP_NOTICE } from '../src/rooms/features/farmHelp.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;

const PORT = 2689;
/** 경작지 한 칸 */
const FIELD = { tileX: 20, tileY: 19 };
const AT = { map: 'farm', ...tileCenter(FIELD) };
const POTATO = cropById('potato')!;

interface Session {
  room: Room;
  core: RoomCore;
  user: User;
  notices: string[];
  helps: FarmHelpMessage[];
  /** farmHelp·inventoryUpdate가 온 순서 */
  order: string[];
  friends: FriendsMessage['friends'];
}

const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));

describe('함께 농사 규칙', () => {
  const tile = (o: Partial<FarmTileRecord> = {}): FarmTileRecord => ({
    x: 1,
    y: 1,
    crop: null,
    growth: 0,
    wateredDay: -1,
    withered: false,
    day: 0,
    ...o,
  });
  it('낫으로 할 수 있는 것은 수확·시든 덩굴뿐', () => {
    expect(helpToolProblem('sickle', tile())).toContain('되돌릴');
    expect(helpToolProblem('sickle', tile({ sprinkler: true }))).toContain('스프링클러');
    expect(helpToolProblem('sickle', tile({ withered: true, crop: 'potato' }))).toBeNull();
    expect(helpToolProblem('sickle', tile({ crop: 'potato', growth: 99 }))).toBeNull();
    expect(helpToolProblem('sickle', undefined)).toBeNull();
    for (const tool of ['hoe', 'seed', 'water'] as const)
      expect(helpToolProblem(tool, tile())).toBeNull();
  });
  it('도운 사람 숙련도는 절반 (적어도 1)', () => {
    expect([0, 1, 5, 8].map(helpXp)).toEqual([0, 1, 2, 4]);
  });
});

describe('함께 농사', () => {
  let t: Booted;
  let clock: WorldClock;
  let n = 0;

  beforeAll(async () => {
    HELP_NOTICE.ms = 300;
    clock = new WorldClock(Date.now() - 60 * 5000); // 봄 1일 07:00쯤
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(items: [string, number][] = [], eco: Partial<Economy> = {}) {
    const u = await t.makeUser(`help${++n}`, AT);
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        ...emptyEconomy(),
        inventoryReady: true,
        inventory,
        skills: { ...emptySkills(), cooking: GIVE_MIN_XP },
        ...eco,
      },
      [],
    );
    return u;
  }

  async function join(u: User, map: 'town' | 'farm', owner = u.account.id): Promise<Session> {
    if (map === 'farm' && owner !== u.account.id) t.visitAt(u, 'farm', owner, tileCenter(FIELD));
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate(map, map === 'farm' ? { owner } : {});
    const s: Session = {
      room,
      core: t.colyseus.getRoomById(room.roomId) as unknown as RoomCore,
      user: u,
      notices: [],
      helps: [],
      order: [],
      friends: [],
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.friends, (m: FriendsMessage) => (s.friends = m.friends));
    room.onMessage(MESSAGE.farmHelp, (m: FarmHelpMessage) => {
      s.helps.push(m);
      s.order.push('help');
    });
    room.onMessage(MESSAGE.inventoryUpdate, () => s.order.push('bag'));
    room.send(MESSAGE.hello);
    await wait(120);
    return s;
  }

  const send = async (s: Session, type: string, msg?: object, ms = 200) => {
    s.room.send(type, msg);
    await wait(ms);
  };
  const use = (s: Session, slot: number, x: number, y: number) =>
    send(s, MESSAGE.useTool, { slot, x, y }, TOOL_COOLDOWN_MS + 60);
  const last = (s: Session) => s.notices.filter((x) => !x.startsWith('도감')).at(-1) ?? '';
  const tiles = (s: Session) => (s.room.state as unknown as MapState).tiles;
  const simOf = (s: Session) => s.core.sims.get(s.room.sessionId)!;
  const bag = (s: Session, id: string) => countItem(simOf(s).eco.inventory, id);
  const helper = (owner: Session, guest: { user: User }, on: boolean) =>
    send(owner, MESSAGE.friendHelper, { characterId: guest.user.character.id, on });

  const ripe = (x: number, y: number, o: Partial<FarmTileRecord> = {}): FarmTileRecord => ({
    x,
    y,
    crop: 'potato',
    growth: 99,
    wateredDay: -1,
    withered: false,
    day: clock.today(),
    ...o,
  });

  /** 주인이 자기 섬에 있고, 친구가 놀러 옴 */
  async function pair(
    guestItems: [string, number][],
    farm: FarmTileRecord[] = [],
    ownerItems: [string, number][] = [],
    guestEco: Partial<Economy> = {},
  ) {
    const ownerU = await user(ownerItems);
    const guestU = await user(guestItems, guestEco);
    await t.store.saveFarm(ownerU.account.id, farm);
    await t.store.addFriend(ownerU.character.id, guestU.character.id);
    const owner = await join(ownerU, 'farm');
    const guest = await join(guestU, 'farm', ownerU.account.id);
    return { owner, guest, ownerU, guestU };
  }
  const leave = async (...s: Session[]) => {
    for (const x of s) await x.room.leave();
  };

  it('맡기기 전에는 물주기만, 맡기면 갈고 심음 (씨앗·기력은 친구 것), 거두면 바로 막힘', async () => {
    const { owner, guest } = await pair([
      ['hoe', 1],
      ['potato_seed', 3],
    ]);
    await use(guest, 0, 20, 19);
    expect(last(guest)).toContain('물주기만');
    expect(tiles(guest).size).toBe(0);

    await helper(owner, guest, true);
    expect(last(owner)).toContain('밭일을 맡겼어요');
    expect(last(guest)).toContain('밭일을 맡겼어요');
    const joint = vi.spyOn(t.store, 'saveEconomies');
    await vi.waitFor(() => {
      expect(owner.friends[0]).toMatchObject({ helper: true, helps: false });
      expect(guest.friends[0]).toMatchObject({ helper: false, helps: true });
    });

    const energy = guest.core.state.players.get(guest.room.sessionId)!.energy;
    const ownerEnergy = guest.core.state.players.get(owner.room.sessionId)!.energy;
    await use(guest, 0, 20, 19);
    await use(guest, 1, 20, 19);
    expect(tiles(guest).get('20,19')?.crop).toBe('potato');
    expect(bag(guest, 'potato_seed')).toBe(2);
    // 심은 칸과 친구 가방의 씨앗은 한 트랜잭션에
    expect(joint).toHaveBeenCalledTimes(1);
    const [mine, theirs] = joint.mock.calls[0]![0];
    expect(mine!.farm?.tiles.find((x) => x.x === 20 && x.y === 19)?.crop).toBe('potato');
    expect(countItem(theirs!.economy.inventory, 'potato_seed')).toBe(2);
    joint.mockRestore();
    expect(guest.core.state.players.get(guest.room.sessionId)!.energy).toBe(energy - 2);
    expect(guest.core.state.players.get(owner.room.sessionId)!.energy).toBe(ownerEnergy);

    await helper(owner, guest, false);
    await use(guest, 0, 21, 19);
    expect(last(guest)).toContain('물주기만');
    expect(tiles(guest).has('21,19')).toBe(false);
    await leave(guest, owner);
  });

  it('거둔 것은 주인 가방으로, 숙련도는 주인 그대로·친구 절반, 주인에게는 모아서 알림, 밭과 가방은 같이 저장', async () => {
    const { owner, guest, ownerU, guestU } = await pair(
      [['sickle', 1]],
      [ripe(20, 19), ripe(21, 19)],
    );
    await helper(owner, guest, true);
    owner.order.length = 0;
    const save = vi.spyOn(t.store, 'saveEconomies');
    await use(guest, 0, 20, 19);
    await use(guest, 0, 21, 19);
    expect(bag(owner, 'potato')).toBe(2);
    expect(bag(guest, 'potato')).toBe(0);
    expect(owner.helps).toEqual([
      { name: guestU.character.name, itemId: 'potato', quantity: 1 },
      { name: guestU.character.name, itemId: 'potato', quantity: 1 },
    ]);
    // 가방 갱신보다 알림이 먼저 (화면이 자기 요청의 답과 헷갈리지 않게)
    expect(owner.order).toEqual(['help', 'bag', 'help', 'bag']);
    expect(simOf(owner).eco.skills.farming).toBe(POTATO.xp * 2);
    expect(simOf(guest).eco.skills.farming).toBe(helpXp(POTATO.xp) * 2);
    expect(guest.notices.some((x) => x.includes(`${ownerU.character.name}님 가방`))).toBe(true);
    await wait(400);
    const told = owner.notices.filter((x) => x.includes('거둬 가방에'));
    expect(told).toEqual([
      `${guestU.character.name}님이 ${POTATO.name} 2개를 거둬 가방에 넣어 줬어요.`,
    ]);

    // 밭의 작물이 없어진 것, 주인 가방, 친구 숙련도가 한 트랜잭션에
    const [mine, theirs] = save.mock.calls.at(-1)![0];
    expect(mine!.characterId).toBe(ownerU.character.id);
    expect(countItem(mine!.economy.inventory, 'potato')).toBe(2);
    expect(mine!.farm?.tiles.every((x) => x.crop === null)).toBe(true);
    expect(theirs!.economy.skills.farming).toBe(helpXp(POTATO.xp) * 2);
    save.mockRestore();
    await leave(guest, owner);
  });

  it('시든 덩굴은 치우지만, 갈아 둔 땅 되돌리기·스프링클러·비료는 주인만', async () => {
    const day = clock.today();
    const bare = { crop: null, growth: 0, wateredDay: -1, withered: false, day };
    const { owner, guest } = await pair(
      [
        ['sickle', 1],
        ['sprinkler', 1],
        ['fertilizer', 1],
      ],
      [
        { x: 20, y: 18, ...bare },
        { x: 21, y: 18, ...bare, sprinkler: true },
        ripe(20, 20, { withered: true, growth: 1 }),
      ],
    );
    await helper(owner, guest, true);
    await use(guest, 0, 20, 18);
    expect(last(guest)).toContain('되돌릴');
    await use(guest, 0, 21, 18);
    expect(last(guest)).toContain('스프링클러는');
    await use(guest, 1, 20, 18);
    expect(last(guest)).toContain('주인만');
    await use(guest, 2, 20, 18);
    expect(last(guest)).toContain('주인만');
    expect(tiles(guest).has('20,18')).toBe(true);
    expect(guest.core.farm.get('21,18')?.sprinkler).toBe(true);
    expect(bag(guest, 'sprinkler') + bag(guest, 'fertilizer')).toBe(2);
    await use(guest, 0, 20, 20);
    expect(guest.core.farm.get('20,20')).toMatchObject({ crop: null, withered: false });
    await leave(guest, owner);
  });

  it('주인 가방이 차거나 우편을 정리하는 중이면 거두지 않음', async () => {
    const { owner, guest } = await pair([['sickle', 1]], [ripe(20, 19)]);
    await helper(owner, guest, true);
    const sim = simOf(owner);
    const was = sim.eco.inventory;
    sim.eco.inventory = was.map(() => ({ itemId: 'hoe', quantity: 1 }));
    await use(guest, 0, 20, 19);
    expect(last(guest)).toContain('가방이 가득 차서');
    sim.eco.inventory = was;
    sim.mailPending = 1;
    await use(guest, 0, 20, 19);
    expect(last(guest)).toContain('정리하는 중');
    sim.mailPending = 0;
    expect(tiles(guest).get('20,19')?.crop).toBe('potato');
    expect(owner.helps).toHaveLength(0);
    await use(guest, 0, 20, 19);
    expect(bag(owner, 'potato')).toBe(1);
    await leave(guest, owner);
  });

  it('친구 몫 숙련도는 하루 20칸까지 (거두는 것은 계속)', async () => {
    const day = clock.today();
    const gathered = Object.fromEntries(
      Array.from({ length: HELP_XP_DAILY - 1 }, (_, i) => [`farmhelp#${i + 1}`, day]),
    );
    const { owner, guest } = await pair([['sickle', 1]], [ripe(20, 19), ripe(21, 19)], [], {
      gathered,
    });
    await helper(owner, guest, true);
    await use(guest, 0, 20, 19);
    await use(guest, 0, 21, 19);
    expect(simOf(guest).eco.skills.farming).toBe(helpXp(POTATO.xp));
    expect(bag(owner, 'potato')).toBe(2);
    await leave(guest, owner);
  });

  it('함께 거두기: 주인과 친구가 잇따라 거두면 2개 확률이 조금 높고, 시작할 때 둘에게 한 번 알림', async () => {
    const { owner, guest } = await pair(
      [['sickle', 1]],
      [ripe(20, 19), ripe(21, 19), ripe(20, 20), ripe(21, 20)],
      [['sickle', 1]],
    );
    await helper(owner, guest, true);
    const ctx = owner.core.ctx as { rand: () => number };
    const was = ctx.rand;
    // 숙련도 0이면 혼자서는 2개도 반짝(8%)도 나오지 않는 값
    ctx.rand = () => 0.09;
    try {
      await use(guest, 0, 20, 19);
      expect(bag(owner, 'potato')).toBe(1);
      expect(owner.notices).not.toContain(TOGETHER_TEXT);
      await use(owner, 0, 21, 19);
      expect(bag(owner, 'potato')).toBe(3);
      expect(owner.notices.some((x) => x.includes('함께 거두기 덤'))).toBe(true);
      await use(guest, 0, 20, 20);
      expect(bag(owner, 'potato')).toBe(5);
      expect(guest.notices.some((x) => x.includes('함께 거두기 덤'))).toBe(true);
      for (const s of [owner, guest])
        expect(s.notices.filter((x) => x === TOGETHER_TEXT)).toHaveLength(1);
      // 상대가 거둔 지 오래면 덤 없음
      owner.core.harvests.set(guest.user.account.id, Date.now() - TOGETHER_MS - 1);
      await use(owner, 0, 21, 20);
      expect(bag(owner, 'potato')).toBe(6);
    } finally {
      ctx.rand = was;
    }
    await leave(guest, owner);
  });

  it('주인이 다른 곳에 있으면 물주기만, 친구 삭제·차단하면 바로 끝', async () => {
    const { owner, guest, ownerU, guestU } = await pair([['hoe', 1]]);
    await helper(owner, guest, true);
    await owner.room.leave();
    const town = await join(ownerU, 'town');
    await use(guest, 0, 20, 19);
    expect(last(guest)).toContain('물주기만');
    await town.room.leave();
    const back = await join(ownerU, 'farm');
    await use(guest, 0, 20, 19);
    expect(tiles(guest).has('20,19')).toBe(true);

    await send(back, MESSAGE.block, { name: guestU.character.name });
    await use(guest, 0, 21, 19);
    expect(tiles(guest).has('21,19')).toBe(false);
    await send(back, MESSAGE.unblock, { name: guestU.character.name });
    await use(guest, 0, 21, 19);
    // 차단하면 맡긴 것이 끝남: 풀어도 다시 맡겨야 함
    expect(tiles(guest).has('21,19')).toBe(false);
    expect(back.friends[0]?.helper).toBe(false);
    await helper(back, guest, true);
    await use(guest, 0, 21, 19);
    expect(tiles(guest).has('21,19')).toBe(true);

    await send(back, MESSAGE.friendRemove, { characterId: guestU.character.id });
    await use(guest, 0, 22, 19);
    expect(tiles(guest).has('22,19')).toBe(false);
    // 다시 추가해도 꺼진 채로
    await t.store.addFriend(ownerU.character.id, guestU.character.id);
    expect(await t.store.listHelpers(ownerU.character.id)).toEqual([]);
    await leave(guest, back);
  });

  it('친구가 아닌 사람에게는 못 맡기고, 손님이 스스로 켤 수도 없음', async () => {
    const { owner, guest, ownerU } = await pair([['hoe', 1]]);
    const other = await user();
    await helper(owner, { user: other }, true);
    expect(last(owner)).toContain('내가 추가한 친구');
    await send(guest, MESSAGE.friendHelper, { characterId: ownerU.character.id, on: true });
    expect(last(guest)).toContain('내가 추가한 친구');
    for (const bad of [null, {}, { characterId: 3, on: true }, { characterId: 'x', on: 1 }])
      await send(owner, MESSAGE.friendHelper, bad as object, 40);
    expect(await t.store.listHelpers(ownerU.character.id)).toEqual([]);
    await use(guest, 0, 20, 19);
    expect(tiles(guest).size).toBe(0);
    await leave(guest, owner);
  });

  it('저장이 늦어도 마지막에 누른 대로 (맡기기가 늦게 끝나 거두기를 덮지 않음)', async () => {
    const { owner, guest, ownerU, guestU } = await pair([['hoe', 1]]);
    const { social } = owner.core.ctx;
    const [o, g] = [ownerU.character.id, guestU.character.id];
    const real = t.store.setHelper.bind(t.store);
    const slow = vi.spyOn(t.store, 'setHelper').mockImplementation(async (a, b, on) => {
      await wait(on ? 150 : 10);
      return real(a, b, on);
    });
    const on = social.setHelper(o, g, true);
    const off = social.setHelper(o, g, false);
    expect(social.helps(o, g)).toBe(false);
    await Promise.all([on, off]);
    expect(social.helps(o, g)).toBe(false);
    expect(await t.store.listHelpers(o)).toEqual([]);
    slow.mockRestore();
    await leave(guest, owner);
  });

  it('목록을 읽는 사이 친구를 지우고 다시 맡겨도 허락이 되살아나지 않음', async () => {
    const { owner, guest, ownerU, guestU } = await pair([['hoe', 1]]);
    const { social } = owner.core.ctx;
    const [o, g] = [ownerU.character.id, guestU.character.id];
    await social.setHelper(o, g, true);
    const real = t.store.listHelpers.bind(t.store);
    const slow = vi.spyOn(t.store, 'listHelpers').mockImplementation(async (id) => {
      const list = await real(id);
      await wait(150);
      return list;
    });
    await owner.room.leave();
    const joining = join(ownerU, 'farm');
    await vi.waitFor(() => expect(slow).toHaveBeenCalled());
    const removed = social.removeFriend(o, g);
    const again = social.setHelper(o, g, true);
    await removed;
    expect(await again).toBe(false);
    expect(social.helps(o, g)).toBe(false);
    slow.mockRestore();
    await leave(guest, await joining);
  });

  it('차단 저장이 늦어도 온 차례대로: 차단 중에 맡기기는 안 되고, 바로 풀면 풀린 채로', async () => {
    const { owner, guest, ownerU, guestU } = await pair([['hoe', 1]]);
    const { social } = owner.core.ctx;
    const [o, g] = [ownerU.character.id, guestU.character.id];
    await social.setHelper(o, g, true);
    const real = t.store.setBlock.bind(t.store);
    const slow = vi.spyOn(t.store, 'setBlock').mockImplementation(async (a, b, on) => {
      await wait(on ? 120 : 5);
      return real(a, b, on);
    });
    const block = social.setBlock(o, g, true);
    expect(social.helps(o, g)).toBe(false);
    const again = social.setHelper(o, g, true);
    const free = social.setBlock(o, g, false);
    await block;
    expect(await again).toBe(false);
    await free;
    expect(social.blocks(o, g)).toBe(false);
    expect(social.helps(o, g)).toBe(false);
    expect(await t.store.listHelpers(o)).toEqual([]);
    // 차단이 저장되지 않으면 맡긴 것도 그대로
    await social.setHelper(o, g, true);
    slow.mockRejectedValueOnce(new Error('DB'));
    await expect(social.setBlock(o, g, true)).rejects.toThrow('DB');
    await vi.waitFor(() => expect(social.helps(o, g)).toBe(true));
    // 화면의 차단 요청도 저장이 안 되면 까닭을 알리고 서버는 그대로
    slow.mockRejectedValueOnce(new Error('DB'));
    owner.room.send(MESSAGE.block, { name: guestU.character.name });
    await vi.waitFor(() => expect(last(owner)).toContain('바꾸지 못했어요'));
    // 차단이 저장되는 사이 맡기기가 줄을 서고 주인이 나가도 되살아나지 않음
    const late = social.setBlock(o, g, true);
    const revive = social.setHelper(o, g, true);
    social.unregister(ownerU.account.id, owner.room.sessionId);
    await late;
    expect(await revive).toBe(false);
    expect(await t.store.listHelpers(o)).toEqual([]);
    slow.mockRestore();
    await leave(guest, owner);
  });

  /** 함께 저장 한 번(다시 하기까지 세 번)을 모두 실패시킴 */
  const failJoint = () => {
    const spy = vi.spyOn(t.store, 'saveEconomies');
    for (let i = 0; i < 3; i++) spy.mockRejectedValueOnce(new Error('DB 잠깐 끊김'));
    return spy;
  };

  /** DB에 저장된 [밭에 심긴 것, 친구 씨앗] */
  const saved = async (owner: Session, guest: Session) => {
    const farm = await t.store.loadFarm(owner.user.account.id);
    const eco = await t.store.loadEconomy(guest.user.character.id);
    return [
      farm.find((x) => x.x === 20 && x.y === 19)?.crop ?? null,
      countItem(eco.inventory, 'potato_seed'),
    ];
  };

  it.each(['주인 저장이 먼저 줄 섬', '친구 저장이 먼저 줄 섬', '다음 주기'])(
    '친구가 심은 뒤 함께 저장이 실패하면 밭과 친구 가방은 늘 같이 저장 (%s)',
    async (when) => {
      const { owner, guest } = await pair(
        [['potato_seed', 2]],
        [ripe(20, 19, { crop: null, growth: 0 })],
      );
      await helper(owner, guest, true);
      const joint = failJoint();
      const seen: unknown[] = [];
      const real = t.store.saveEconomy.bind(t.store);
      // 함께 저장(메모리 저장소는 안에서 한 사람씩 부름)이 아닌 한 사람 저장만 셈
      let inside = false;
      const single = vi.spyOn(t.store, 'saveEconomy').mockImplementation(async (...a) => {
        await real(...a);
        if (!inside) seen.push(a[0]);
      });
      const realJoint = Object.getPrototypeOf(t.store).saveEconomies.bind(t.store);
      joint.mockImplementation(async (saves) => {
        inside = true;
        await realJoint(saves).finally(() => (inside = false));
      });
      try {
        await use(guest, 0, 20, 19);
        expect(bag(guest, 'potato_seed')).toBe(1);
        const core = owner.core;
        const [o, g] = [simOf(owner), simOf(guest)];
        if (when === '주인 저장이 먼저 줄 섬') void queueEconomySave(core, o, []);
        if (when === '친구 저장이 먼저 줄 섬') void queueEconomySave(core, g, []);
        await Promise.all([o.saveChain, g.saveChain]);
        // 실패한 뒤 바로 줄 서 있던 저장도 혼자 저장되지 않음
        expect(await saved(owner, guest)).toEqual([null, 2]);
        core.flushEconomies();
        await Promise.all([o.saveChain, g.saveChain]);
        expect(await saved(owner, guest)).toEqual(['potato', 1]);
        expect(seen).toEqual([]);
        expect([o.ecoDirty, g.ecoDirty]).toEqual([false, false]);
        // 묶음이 풀려 다시 따로
        await queueEconomySave(core, g, []);
        expect(seen).toEqual([guest.user.character.id]);
      } finally {
        joint.mockRestore();
        single.mockRestore();
      }
      await leave(guest, owner);
    },
  );

  it('심은 친구가 저장하지 못하고 떠나면 그 친구 것이 저장된 뒤에야 밭을 저장', async () => {
    const { owner, guest } = await pair(
      [['potato_seed', 2]],
      [ripe(20, 19, { crop: null, growth: 0 })],
    );
    await helper(owner, guest, true);
    const joint = vi.spyOn(t.store, 'saveEconomies').mockRejectedValue(new Error('DB 끊김'));
    const single = vi.spyOn(t.store, 'saveEconomy').mockRejectedValue(new Error('DB 끊김'));
    try {
      await use(guest, 0, 20, 19);
      const o = simOf(owner);
      await guest.room.leave();
      await vi.waitFor(() => expect(owner.core.sims.size).toBe(1), { timeout: 15_000 });
      single.mockRestore();
      owner.core.flushEconomies();
      await o.saveChain;
      expect(await saved(owner, guest)).toEqual([null, 2]);
      joint.mockRestore();
      owner.core.flushEconomies();
      await o.saveChain;
      expect(await saved(owner, guest)).toEqual(['potato', 1]);
    } finally {
      joint.mockRestore();
      single.mockRestore();
    }
    await leave(owner);
  }, 25_000);

  describe('거래 저장이 실패한 묶음', () => {
    /** 마을에 n명. gold(i) = DB의 골드, spend = 가방(골드)만 바꿈 */
    async function town(n: number) {
      const all: Session[] = [];
      for (let i = 0; i < n; i++) all.push(await join(await user(), 'town'));
      const core = all[0]!.core;
      const sims = all.map(simOf);
      const gold = async (i: number) => (await t.store.loadEconomy(all[i]!.user.character.id)).gold;
      const spend = (i: number) => (sims[i]!.eco.gold = 7000 + i);
      const settle = () => Promise.all(sims.map((s) => s.saveChain));
      return { all, core, sims, gold, spend, settle };
    }

    it('이어진 거래(A–B, B–C)는 셋이 함께, 상관없는 거래(D–E)는 막히지 않음', async () => {
      const { all, core, sims, gold, spend, settle } = await town(5);
      const [a, b, c, d, e] = sims as [Sim, Sim, Sim, Sim, Sim];
      const before = await Promise.all([0, 1, 2].map(gold));
      const joint = failJoint();
      try {
        [0, 1, 2, 3, 4].forEach(spend);
        void queueEconomies(core, [
          [a, []],
          [b, []],
        ]);
        void queueEconomies(core, [
          [b, []],
          [c, []],
        ]);
        await settle();
        // C만 따로 저장하려 해도 셋이 함께가 아니면 저장되지 않음
        expect(await Promise.all([0, 1, 2].map(gold))).toEqual(before);
        a.mailPending = 1;
        void queueEconomySave(core, c, []);
        void queueEconomies(core, [
          [d, []],
          [e, []],
        ]);
        await settle();
        expect(await Promise.all([0, 1, 2].map(gold))).toEqual(before);
        expect(await Promise.all([3, 4].map(gold))).toEqual([7003, 7004]);
        a.mailPending = 0;
        void queueEconomySave(core, c, []);
        await settle();
        expect(await Promise.all([0, 1, 2].map(gold))).toEqual([7000, 7001, 7002]);
      } finally {
        joint.mockRestore();
      }
      await leave(...all);
    }, 15_000);

    it('DB가 안 될 때의 실패는 세지 않고, DB는 되는데 거듭 거절되면 풀어 따로 저장', async () => {
      const { all, core, sims, gold, spend } = await town(2);
      const [a, b] = sims as [Sim, Sim];
      const joint = vi.spyOn(t.store, 'saveEconomies').mockRejectedValue(new Error('거절'));
      const probe = vi.spyOn(t.store, 'setServerState').mockRejectedValue(new Error('DB 끊김'));
      const ms = JOINT_RETRY.ms;
      JOINT_RETRY.ms = 1;
      try {
        [0, 1].forEach(spend);
        for (let i = 0; i < 6; i++)
          await queueEconomies(core, [
            [a, []],
            [b, []],
          ]);
        probe.mockRestore();
        for (let i = 0; i < 4; i++) await queueEconomySave(core, a, []);
        expect(await gold(0)).not.toBe(7000);
        await queueEconomySave(core, a, []); // 다섯 번째 거절: 풀림
        await queueEconomySave(core, a, []);
        expect(await gold(0)).toBe(7000);
      } finally {
        JOINT_RETRY.ms = ms;
        joint.mockRestore();
        probe.mockRestore();
      }
      await leave(...all);
    }, 15_000);

    it('줄 선 뒤에 또 바뀐 꾸미기의 표시는 다음 저장까지 남음', async () => {
      const { all, core, sims, settle } = await town(2);
      const [a, b] = sims as [Sim, Sim];
      const joint = vi.spyOn(t.store, 'saveEconomies');
      try {
        void queueEconomies(core, [
          [a, []],
          [b, []],
        ]);
        a.eco.decor = { ...a.eco.decor, changed: 1 } as unknown as Economy['decor'];
        a.decorDirty = true;
        await settle();
        expect(joint.mock.calls[0]![0][0]!.economy.decor).not.toHaveProperty('changed');
        expect(a.decorDirty).toBe(true);
      } finally {
        joint.mockRestore();
      }
      a.decorDirty = false;
      await leave(...all);
    });

    it('미뤄진 거래에 그사이 저장을 마친 사람을 다시 묶지 않음', async () => {
      const { all, core, sims, gold, spend, settle } = await town(4);
      const [a, b, c, d] = sims as [Sim, Sim, Sim, Sim];
      const joint = failJoint();
      const real = Object.getPrototypeOf(t.store).saveEconomies.bind(t.store);
      try {
        [0, 1].forEach(spend);
        // A–B 묶임
        await queueEconomies(core, [
          [a, []],
          [b, []],
        ]);
        // 다음 A–B는 되고 C–D는 끝내 실패
        const cd = new Set([c.characterId, d.characterId]);
        joint.mockImplementation(async (saves) => {
          if (saves.some((s) => cd.has(s.characterId))) throw new Error('거절');
          return real(saves);
        });
        void queueEconomySave(core, a, []);
        void queueEconomies(core, [
          [c, []],
          [d, []],
        ]);
        void queueEconomies(core, [
          [b, []],
          [c, []],
        ]);
        await settle();
        expect(await Promise.all([0, 1].map(gold))).toEqual([7000, 7001]);
        // D의 우편이 A의 저장을 막지 않음
        d.mailPending = 1;
        a.eco.gold = 7100;
        await queueEconomySave(core, a, []);
        expect(await gold(0)).toBe(7100);
        d.mailPending = 0;
      } finally {
        joint.mockRestore();
      }
      await leave(...all);
    }, 15_000);

    it('앞선 꾸미기 저장이 실패했으면 뒤의 함께 저장에 꾸미기도', async () => {
      const { all, core, sims, settle } = await town(2);
      const [a, b] = sims as [Sim, Sim];
      const single = vi.spyOn(t.store, 'saveEconomy').mockRejectedValueOnce(new Error('끊김'));
      const joint = vi.spyOn(t.store, 'saveEconomies');
      try {
        a.decorDirty = true;
        void queueEconomySave(core, a, []);
        void queueEconomies(core, [
          [a, []],
          [b, []],
        ]);
        await settle();
        expect(joint.mock.calls[0]![0].map((s) => s.withDecor)).toEqual([true, false]);
        expect(a.decorDirty).toBe(false);
      } finally {
        single.mockRestore();
        joint.mockRestore();
      }
      await leave(...all);
    });
  });

  it('함께 저장이 실패하면 뒤따른 도감 보상 저장도 가방만 저장하지 않음 (같은 작물을 다시 거두지 못하게)', async () => {
    const found = Object.fromEntries(
      COLLECTIBLES.filter((c) => c.id !== 'potato')
        .slice(0, 9)
        .map((c) => [c.id, 1]),
    );
    const { owner, guest } = await pair([['sickle', 1]], [ripe(20, 19)]);
    owner.core.sims.get(owner.room.sessionId)!.eco.collection = { ...emptyCollection(), found };
    await helper(owner, guest, true);
    const joint = failJoint();
    try {
      await use(guest, 0, 20, 19);
      expect(bag(owner, 'potato')).toBe(1);
      const inDb = async () => {
        const eco = await t.store.loadEconomy(owner.user.character.id);
        const farm = await t.store.loadFarm(owner.user.account.id);
        return [
          countItem(eco.inventory, 'potato'),
          farm.find((x) => x.x === 20 && x.y === 19)?.crop ?? null,
        ];
      };
      const o = simOf(owner);
      await o.saveChain;
      // 바로 뒤에 줄 서 있던 도감 보상 저장이 가방만 저장하지 않음
      expect(await inDb()).toEqual([0, 'potato']);
      owner.core.flushEconomies();
      await o.saveChain;
      expect(await inDb()).toEqual([1, null]);
    } finally {
      joint.mockRestore();
    }
    await leave(guest, owner);
  });

  it('거두다가 주인이 가방 확장권을 받아도 저장은 한 번에', async () => {
    const { owner, guest } = await pair([['sickle', 1]], [ripe(20, 19)]);
    await helper(owner, guest, true);
    const sim = simOf(owner);
    // 이번 수확으로 확장권을 받을 만큼 (받은 수를 하나 적게 되돌림)
    sim.eco.skills = { ...emptySkills(), farming: 5000, fishing: 5000, foraging: 5000 };
    sim.eco.bag = { ...sim.eco.bag, tickets: 0 };
    let next = 0;
    while (levelOf(next) < 4) next++;
    sim.eco.skills.farming = next - 1;
    const alone = vi.spyOn(t.store, 'saveEconomy');
    const joint = vi.spyOn(t.store, 'saveEconomies');
    await use(guest, 0, 20, 19);
    expect(countItem(sim.eco.inventory, BAG_TICKET_ID)).toBeGreaterThan(0);
    expect(joint).toHaveBeenCalledTimes(1);
    expect(countItem(joint.mock.calls[0]![0][0]!.economy.inventory, BAG_TICKET_ID)).toBeGreaterThan(
      0,
    );
    const first = joint.mock.invocationCallOrder[0]!;
    expect(alone.mock.invocationCallOrder.every((x) => x > first)).toBe(true);
    alone.mockRestore();
    joint.mockRestore();
    await leave(guest, owner);
  });

  it('숙련도가 모자란 새 캐릭터는 친구 밭에 심을 수 없음 (갈기는 됨)', async () => {
    const { owner, guest } = await pair(
      [
        ['hoe', 1],
        ['potato_seed', 1],
      ],
      [],
      [],
      { skills: emptySkills() },
    );
    await helper(owner, guest, true);
    await use(guest, 0, 20, 19);
    await use(guest, 1, 20, 19);
    expect(last(guest)).toContain('숙련도 합이');
    expect(tiles(guest).get('20,19')?.crop).toBeFalsy();
    expect(bag(guest, 'potato_seed')).toBe(1);
    await leave(guest, owner);
  });
});
