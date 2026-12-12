// 봄 꽃 축제·여름 바닷가 축제 (shared/src/springSummerFest.ts): 수확제와 같은 틀. 기간마다 따로 받고 따로 한 번 정산
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  BLOSSOM_FEST,
  MESSAGE,
  SEASIDE_FEST,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  festEnd,
  festProject,
  festStart,
  festYear,
  tileCenter,
  type HarvestMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type SeasonFest,
  FEST_LETTERS,
} from '@mmo/shared';

/** 축제 정산 편지만 (부탁 주민의 편지 festStories.ts FEST_LETTERS는 빼고) */
const sysMail = (s: MemoryStore) =>
  s.mail.filter((m) => !Object.values(FEST_LETTERS).includes(m.text));
import { BlossomBoard, SeasideBoard, StarlightBoard } from '../src/harvest.ts';
import { FEST_SETTLE_DELAY_MS, festSettledKey, type SeasonFestBoard } from '../src/seasonFest.ts';
import { SocialHub } from '../src/social.ts';
import { MemoryStore } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import type { Sim } from '../src/rooms/roomTypes.ts';
import { queueEconomySave } from '../src/rooms/features/collection.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2655;

const ECO = {
  gold: 0,
  inventoryReady: true,
  inventory: emptyInventory(),
  shipping: [],
  skills: emptySkills(),
  gathered: {},
  farmLevel: 0,
  decor: [],
  bag: emptyBag(),
};

type BoardClass = new (
  store: MemoryStore,
  social: SocialHub,
  today: () => number,
  now?: () => number,
) => SeasonFestBoard;

describe.each<[SeasonFest, BoardClass, string, string]>([
  [BLOSSOM_FEST, BlossomBoard, 'flower_arch', '작은 꽃 아치를'],
  [SEASIDE_FEST, SeasideBoard, 'shell_chime', '조개 풍경을'],
])('%s.name 보관·정산', (F, Board, reward, rewardText) => {
  it('그 계절 축제 기간에만 받고, 끝나면 사람마다 편지 한 번 (다른 축제 기록과 섞이지 않음)', async () => {
    const store = new MemoryStore();
    const social = new SocialHub(store);
    let day = festStart(F, 0) - 1;
    let ms = 0;
    const board = new Board(
      store,
      social,
      () => day,
      () => ms,
    );
    const other = new StarlightBoard(
      store,
      social,
      () => day,
      () => ms,
    );
    await Promise.all([board.ready, other.ready]);
    const give = async (id: string, name: string, n: number) => {
      const r = board.offer(id, name, n);
      if (r.ok)
        await store.saveContribution(r.contribution, { characterId: id, economy: ECO, logs: [] });
      return r;
    };
    expect((await give('a', '가', 5)).ok).toBe(false);
    day = festStart(F, 0);
    expect(board.message().active).toBe(true);
    expect(other.message().active).toBe(false);
    await give('a', '가', F.goal - 3);
    expect(await give('b', '나', 3)).toMatchObject({ ok: true, total: F.goal, mine: 3 });
    day = festEnd(F, 0) + 1;
    expect((await give('a', '가', 5)).ok).toBe(false);
    await board.check();
    ms += FEST_SETTLE_DELAY_MS;
    await board.check();
    await other.check();
    const mails = [...sysMail(store)];
    expect(mails).toHaveLength(2);
    const a = mails.find((m) => m.toCharacterId === 'a')!;
    const b = mails.find((m) => m.toCharacterId === 'b')!;
    expect(a).toMatchObject({ itemId: reward, quantity: 1, fromName: F.name });
    expect(a.text).toContain(rewardText);
    expect(b.itemId ?? null).toBeNull();
    expect(b.text).toContain(`${F.min}개부터`);
    expect(await store.getServerState(festSettledKey(F, 0))).toBeTruthy();
    // 다시 켠 서버도 또 보내지 않음
    const again = new Board(
      store,
      social,
      () => day,
      () => ms,
    );
    await again.ready;
    await again.check();
    ms += FEST_SETTLE_DELAY_MS;
    await again.check();
    expect(sysMail(store).length).toBe(2);
  });
});

describe('여름 바닷가 축제 (마을 광장 모래성)', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60 * 5000);
  const F = SEASIDE_FEST;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('조개·소라·해초를 들고 모래성 가까이에서 5개씩, 다른 것·봄 꽃수레는 안 됨', async () => {
    let start = festStart(F, festYear(clock.today()));
    if (start < clock.today()) start = festStart(F, festYear(clock.today()) + 1);
    clock.addDays(start - clock.today());
    const u = await t.makeUser('ss1', {
      map: 'town',
      ...tileCenter({ tileX: F.spot.x, tileY: F.spot.y + 1 }),
    });
    let inventory = emptyInventory();
    inventory = addItem(inventory, 'clam', 7).inventory;
    inventory = addItem(inventory, 'wildflower', 3).inventory;
    await t.store.saveEconomy(u.character.id, { ...ECO, inventory }, []);
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    let slots: Inventory = [];
    const notices: string[] = [];
    const status: HarvestMessage[] = [];
    const blossom: HarvestMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.seaside, (m: HarvestMessage) => status.push(m));
    room.onMessage(MESSAGE.blossom, (m: HarvestMessage) => blossom.push(m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, s] of m.slots ?? []) slots[i] = s;
    });
    await new Promise<void>((resolve) => {
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        slots = m.slots;
        resolve();
      });
      room.send(MESSAGE.inventory);
    });
    room.send(MESSAGE.hello);
    room.send(MESSAGE.seaside);
    room.send(MESSAGE.blossom);
    await vi.waitFor(() => expect(status.at(-1)?.active).toBe(true));
    await vi.waitFor(() => expect(blossom.at(-1)?.active).toBe(false));
    await vi.waitFor(() =>
      expect(notices.some((n) => n.includes('여름 바닷가 축제가 시작됐어요'))).toBe(true),
    );
    const slotOf = (id: string) => slots.findIndex((s) => s?.itemId === id);
    const wait = () => new Promise((r) => setTimeout(r, 300));
    // 들꽃은 모래성에 안 붙고, 봄 꽃수레도 지금은 아님
    room.send(MESSAGE.seaside, { slot: slotOf('wildflower') });
    await vi.waitFor(() =>
      expect(notices.at(-1)).toContain('바닷가 채집물(조개·소라·해초)을 들고'),
    );
    await wait();
    room.send(MESSAGE.blossom, { slot: slotOf('wildflower') });
    await wait();
    expect(countItem(slots, 'wildflower')).toBe(3);
    room.send(MESSAGE.seaside, { slot: slotOf('clam') });
    await vi.waitFor(() => expect(countItem(slots, 'clam')).toBe(7 - F.batch));
    await vi.waitFor(() => expect(status.at(-1)?.mine).toBe(F.batch));
    expect(notices.at(-1)).toContain('모래성에 조개 5개를 붙였어요');
    await vi.waitFor(async () => {
      const rec = await t.store.loadTownProjects();
      const mine = rec.contributions.find(
        (c) => c.projectId === festProject(F, festYear(start)) && c.characterId === u.character.id,
      );
      expect(mine?.amount).toBe(F.batch);
    });
    await room.leave();
  });

  it('축제 저장이 실패하는 동안 미리 줄 선 다른 경제 저장이 돌려놓은 기여를 같이 실음 (가방만 저장되지 않게)', async () => {
    const u = await t.makeUser('ss2', {
      map: 'town',
      ...tileCenter({ tileX: F.spot.x, tileY: F.spot.y + 1 }),
    });
    const inventory = addItem(emptyInventory(), 'conch', 5).inventory;
    await t.store.saveEconomy(u.character.id, { ...ECO, inventory }, []);
    const real = t.store.saveEconomy.bind(t.store);
    const calls: { contributions: number }[] = [];
    let failed = false;
    t.store.saveEconomy = (async (...args: Parameters<typeof real>) => {
      calls.push({ contributions: args[4]?.contributions?.length ?? 0 });
      if (!failed && args[4]?.contributions?.length) {
        failed = true;
        await new Promise((r) => setTimeout(r, 200));
        throw new Error('테스트: 저장 실패');
      }
      return real(...args);
    }) as typeof real;
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const sdk = new Client(`http://localhost:${PORT}`);
      sdk.auth.token = u.token;
      const room: Room = await sdk.joinOrCreate('town', {});
      const status: HarvestMessage[] = [];
      room.onMessage('*', () => {});
      room.onMessage(MESSAGE.seaside, (m: HarvestMessage) => status.push(m));
      room.send(MESSAGE.seaside, { slot: 0 });
      await vi.waitFor(() => expect(status.at(-1)?.mine).toBe(F.batch));
      // 축제 저장이 끝나기 전에 다른 경제 저장이 줄을 섬
      const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore & {
        sims: Map<string, Sim>;
      };
      await queueEconomySave(core, core.sims.get(room.sessionId)!, []);
      expect(failed).toBe(true);
      // 뒤 저장이 돌려놓은 기여를 같이 실어 DB에 들어감
      expect(calls.at(-1)?.contributions).toBe(1);
      const rec = await t.store.loadTownProjects();
      expect(rec.contributions.find((c) => c.characterId === u.character.id)?.amount).toBe(F.batch);
      await room.leave();
    } finally {
      t.store.saveEconomy = real;
      errors.mockRestore();
    }
  });
});
