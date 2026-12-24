// 가을 수확제 (shared/src/harvest.ts): 가을 22~28일 광장 바구니에 가을 작물, 끝나면 한 번 정산 편지
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  HARVEST_BATCH,
  HARVEST_GOAL,
  HARVEST_MIN,
  HARVEST_REWARD,
  HARVEST_SPOT,
  MESSAGE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  harvestEnd,
  harvestStart,
  harvestProject,
  harvestYear,
  tileCenter,
  type HarvestMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  FEST_LETTERS,
} from '@mmo/shared';

/** 축제 정산 편지만 (부탁 주민의 편지 festStories.ts FEST_LETTERS는 빼고) */
const sysMail = (s: MemoryStore) =>
  s.mail.filter((m) => !Object.values(FEST_LETTERS).includes(m.text));
import { HARVEST_SETTLE_DELAY_MS, HarvestBoard, harvestSettledKey } from '../src/harvest.ts';
import { FEST_LATE_MS } from '../src/seasonFest.ts';
import { SocialHub } from '../src/social.ts';
import { MemoryStore } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2648;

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

/** 내고 (방에서 하듯) 경제 저장과 함께 기여 저장 */
async function give(store: MemoryStore, board: HarvestBoard, id: string, name: string, n: number) {
  const r = board.offer(id, name, n);
  if (r.ok)
    await store.saveContribution(r.contribution, { characterId: id, economy: ECO, logs: [] });
  return r;
}

let ms = 0;
/** 끝난 것을 보고 (HARVEST_SETTLE_DELAY_MS 뒤에) 정산 */
async function settleLater(board: HarvestBoard) {
  await board.check();
  ms += HARVEST_SETTLE_DELAY_MS;
  await board.check();
}

describe('가을 수확제 바구니 (보관·정산)', () => {
  it('기간에만 받고, 끝나면 목표·사람마다 편지 한 번 (기념품은 목표 + 5개 이상)', async () => {
    const store = new MemoryStore();
    let day = harvestStart(0) - 1;
    const board = new HarvestBoard(
      store,
      new SocialHub(store),
      () => day,
      () => ms,
    );
    await board.ready;
    expect((await give(store, board, 'a', '가', 5)).ok).toBe(false);
    day = harvestStart(0);
    expect(board.message().active).toBe(true);
    await give(store, board, 'a', '가', 5);
    await give(store, board, 'b', '나', 3);
    const r = await give(store, board, 'a', '가', HARVEST_GOAL - 8);
    expect(r).toMatchObject({ ok: true, total: HARVEST_GOAL, mine: HARVEST_GOAL - 3 });
    expect(board.message('b').mine).toBe(3);
    // 아직 기간이면 정산 안 함
    await board.check();
    expect(sysMail(store).length).toBe(0);
    day = harvestEnd(0) + 1;
    expect(board.message().active).toBe(false);
    expect((await give(store, board, 'a', '가', 5)).ok).toBe(false);
    await board.check();
    expect(sysMail(store).length).toBe(0);
    ms += HARVEST_SETTLE_DELAY_MS;
    await Promise.all([board.check(), board.check()]);
    await board.check();
    const mails = [...sysMail(store)];
    expect(mails).toHaveLength(2);
    const a = mails.find((m) => m.toCharacterId === 'a')!;
    const b = mails.find((m) => m.toCharacterId === 'b')!;
    expect(a).toMatchObject({ itemId: HARVEST_REWARD.itemId, quantity: 1, gold: 0 });
    expect(b.itemId ?? null).toBeNull();
    expect(b.text).toContain(`${HARVEST_MIN}개부터`);
    // 낸 사람 모두에게 보리의 편지 (물건 없음)
    const letters = store.mail.filter((m) => m.text === FEST_LETTERS.harvest);
    expect(letters.map((m) => m.toCharacterId).sort()).toEqual(['a', 'b']);
    expect(letters[0]).toMatchObject({ fromName: '빵집 보리', quantity: 0, gold: 0 });
    // 다시 켠 서버도 정산 키를 보고 또 보내지 않음
    const again = new HarvestBoard(
      store,
      new SocialHub(store),
      () => day,
      () => ms,
    );
    await again.ready;
    await settleLater(again);
    expect(sysMail(store).length).toBe(2);
    expect(await store.getServerState(harvestSettledKey(0))).toBeTruthy();
  });

  it('목표를 못 채우면 기념품 없이 고맙다는 편지, 저장 안 된 기여는 셈하지 않음', async () => {
    const store = new MemoryStore();
    let day = harvestStart(1);
    const board = new HarvestBoard(
      store,
      new SocialHub(store),
      () => day,
      () => ms,
    );
    await board.ready;
    await give(store, board, 'a', '가', 10);
    // 저장하지 못한 기여 (메모리에만): 정산은 DB 기준
    expect(board.offer('c', '다', 50).ok).toBe(true);
    day = harvestEnd(1) + 3;
    await settleLater(board);
    // 저장이 늦는 것일 수 있어 기다림. 끝내 저장되지 않으면 저장된 것만
    expect(sysMail(store)).toHaveLength(0);
    ms += FEST_LATE_MS;
    await board.check();
    expect(sysMail(store)).toHaveLength(1);
    expect(sysMail(store)[0]!.itemId ?? null).toBeNull();
    expect(sysMail(store)[0]!.text).toContain(`10/${HARVEST_GOAL}`);
  });

  it('마지막에 낸 것의 저장이 늦어도 기다렸다가 셈에 넣음 (기념품을 잃지 않게)', async () => {
    const store = new MemoryStore();
    let day = harvestStart(2);
    const board = new HarvestBoard(
      store,
      new SocialHub(store),
      () => day,
      () => ms,
    );
    await board.ready;
    await give(store, board, 'a', '가', HARVEST_GOAL - 5);
    const late = board.offer('b', '나', 5);
    if (!late.ok) throw new Error(late.reason);
    day = harvestEnd(2) + 1;
    // 다른 사람 것이 두 번 저장돼 합계가 같아 보여도, DB에 쓸 수 없는 채로 오래 지나도 기다림
    await store.saveContribution(
      { projectId: late.contribution.projectId, characterId: 'a', goalIndex: 0, add: 5 },
      { characterId: 'a', economy: ECO, logs: [] },
    );
    await settleLater(board);
    const down = vi.spyOn(store, 'setServerState').mockRejectedValue(new Error('쓰기 안 됨'));
    ms += FEST_LATE_MS * 2;
    await board.check();
    down.mockRestore();
    await board.check();
    expect(sysMail(store)).toHaveLength(0);
    await store.saveContribution(late.contribution, { characterId: 'b', economy: ECO, logs: [] });
    await board.check();
    expect(sysMail(store).map((m) => m.itemId)).toEqual([
      HARVEST_REWARD.itemId,
      HARVEST_REWARD.itemId,
    ]);
  });

  it('여러 해 지나 다시 켜도 정산 안 된 해를 찾아 보냄', async () => {
    const store = new MemoryStore();
    let day = harvestStart(0);
    const board = new HarvestBoard(
      store,
      new SocialHub(store),
      () => day,
      () => ms,
    );
    await board.ready;
    await give(store, board, 'a', '가', 6);
    day = harvestStart(5);
    const later = new HarvestBoard(
      store,
      new SocialHub(store),
      () => day,
      () => ms,
    );
    await later.ready;
    await settleLater(later);
    expect(sysMail(store)).toHaveLength(1);
    expect(later.message('a').mine).toBe(0);
  });

  it('처음 불러오기에 실패해도 확인할 때 다시 불러옴', async () => {
    const store = new MemoryStore();
    const real = store.loadTownProjects.bind(store);
    const spy = vi.spyOn(store, 'loadTownProjects').mockRejectedValueOnce(new Error('db'));
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    const day = harvestStart(2);
    const board = new HarvestBoard(
      store,
      new SocialHub(store),
      () => day,
      () => ms,
    );
    await board.ready;
    expect(board.offer('a', '가', 5).ok).toBe(false);
    spy.mockImplementation(real);
    await board.check();
    expect(board.offer('a', '가', 5).ok).toBe(true);
  });
});

describe('가을 수확제 (마을 광장)', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('가을 작물을 들고 바구니 가까이에서 5개씩, 가을 작물이 아니면 안 받음', async () => {
    // 올해 수확제 첫날로
    const start = harvestStart(harvestYear(clock.today()));
    clock.addDays(start > clock.today() ? start - clock.today() : 0);
    if (clock.today() < start || clock.today() > harvestEnd(harvestYear(clock.today()))) {
      clock.addDays(harvestStart(harvestYear(clock.today()) + 1) - clock.today());
    }
    const u = await t.makeUser('hv1', {
      map: 'town',
      ...tileCenter({ tileX: HARVEST_SPOT.x, tileY: HARVEST_SPOT.y + 1 }),
    });
    let inventory = emptyInventory();
    inventory = addItem(inventory, 'pumpkin', 7).inventory;
    inventory = addItem(inventory, 'tomato', 3).inventory;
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
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    let slots: Inventory = [];
    const notices: string[] = [];
    const status: HarvestMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.harvest, (m: HarvestMessage) => status.push(m));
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
    room.send(MESSAGE.harvest);
    await vi.waitFor(() => expect(status.at(-1)?.active).toBe(true));
    const slotOf = (id: string) => slots.findIndex((s) => s?.itemId === id);
    const wait = () => new Promise((r) => setTimeout(r, 300));
    // 토마토(여름)는 안 받음
    room.send(MESSAGE.harvest, { slot: slotOf('tomato') });
    await vi.waitFor(() => expect(notices.at(-1)).toContain('가을 작물'));
    expect(countItem(slots, 'tomato')).toBe(3);
    await wait();
    // 첫 저장은 실패 → 다음 내기의 저장에 같이 실림 (빠지지 않음)
    const save = t.store.saveEconomy.bind(t.store);
    let failed = 0;
    const spy = vi.spyOn(t.store, 'saveEconomy').mockImplementation((...a) => {
      if (!failed && a[4]?.contributions?.length) {
        failed++;
        return Promise.reject(new Error('db'));
      }
      return save(...a);
    });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    room.send(MESSAGE.harvest, { slot: slotOf('pumpkin') });
    await vi.waitFor(() => expect(countItem(slots, 'pumpkin')).toBe(7 - HARVEST_BATCH));
    await vi.waitFor(() => expect(failed).toBe(1));
    err.mockRestore();
    await vi.waitFor(() => expect(status.at(-1)?.mine).toBe(HARVEST_BATCH));
    await wait();
    room.send(MESSAGE.harvest, { slot: slotOf('pumpkin') });
    await vi.waitFor(() => expect(countItem(slots, 'pumpkin')).toBe(0));
    await vi.waitFor(() => expect(status.at(-1)?.mine).toBe(7));
    // 가방과 기여가 함께 저장됨
    await vi.waitFor(async () => {
      const rec = await t.store.loadTownProjects();
      const mine = rec.contributions.find(
        (c) =>
          c.projectId === harvestProject(harvestYear(clock.today())) &&
          c.characterId === u.character.id,
      );
      expect(mine?.amount).toBe(7);
      expect(countItem((await t.store.loadEconomy(u.character.id)).inventory, 'pumpkin')).toBe(0);
    });
    spy.mockRestore();
    await room.leave();
    await vi.waitFor(async () =>
      expect(countItem((await t.store.loadEconomy(u.character.id)).inventory, 'pumpkin')).toBe(0),
    );
  });
});
