// 겨울 별빛 축제 (shared/src/starlight.ts): 수확제와 같은 틀(seasonFest.ts). 겨울 22~28일 광장 별빛 트리에 겨울 장식, 끝나면 한 번 정산 편지
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  STARLIGHT_FEST,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  festEnd,
  festProject,
  festStart,
  festYear,
  harvestStart,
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
import { HarvestBoard, StarlightBoard } from '../src/harvest.ts';
import { FEST_SETTLE_DELAY_MS, festSettledKey } from '../src/seasonFest.ts';
import { SocialHub } from '../src/social.ts';
import { MemoryStore } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2650;
const F = STARLIGHT_FEST;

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

describe('겨울 별빛 축제 트리 (보관·정산)', () => {
  it('겨울에만 받고, 끝나면 목표·사람마다 편지 한 번 (기념품 작은 별빛 트리), 수확제 기록과 섞이지 않음', async () => {
    const store = new MemoryStore();
    const social = new SocialHub(store);
    let day = festStart(F, 0) - 1;
    let ms = 0;
    const board = new StarlightBoard(
      store,
      social,
      () => day,
      () => ms,
    );
    const harvest = new HarvestBoard(
      store,
      social,
      () => day,
      () => ms,
    );
    await Promise.all([board.ready, harvest.ready]);
    const give = async (id: string, name: string, n: number) => {
      const r = board.offer(id, name, n);
      if (r.ok)
        await store.saveContribution(r.contribution, { characterId: id, economy: ECO, logs: [] });
      return r;
    };
    expect((await give('a', '가', 5)).ok).toBe(false);
    day = festStart(F, 0);
    expect(board.message().active).toBe(true);
    // 같은 날 수확제는 아님
    expect(harvest.message().active).toBe(false);
    await give('a', '가', F.goal - 3);
    const r = await give('b', '나', 3);
    expect(r).toMatchObject({ ok: true, total: F.goal, mine: 3 });
    day = festEnd(F, 0) + 1;
    await board.check();
    ms += FEST_SETTLE_DELAY_MS;
    await board.check();
    await harvest.check();
    ms += FEST_SETTLE_DELAY_MS;
    await harvest.check();
    const mails = [...sysMail(store)];
    expect(mails).toHaveLength(2);
    const a = mails.find((m) => m.toCharacterId === 'a')!;
    const b = mails.find((m) => m.toCharacterId === 'b')!;
    expect(a).toMatchObject({ itemId: 'star_tree', quantity: 1, fromName: '겨울 별빛 축제' });
    expect(a.text).toContain('작은 별빛 트리를');
    expect(b.itemId ?? null).toBeNull();
    expect(b.text).toContain(`${F.min}개부터`);
    expect(await store.getServerState(festSettledKey(F, 0))).toBeTruthy();
    expect(await store.getServerState('harvest-settled:0')).toBeFalsy();
    // 다시 켠 서버도 또 보내지 않음
    const again = new StarlightBoard(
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

describe('겨울 별빛 축제 (마을 광장)', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('겨울 장식을 들고 트리 가까이에서 5개씩, 다른 것은 안 받고 수확제 바구니로도 안 감', async () => {
    // 올해 별빛 축제 첫날로 (지났으면 내년)
    let start = festStart(F, festYear(clock.today()));
    if (start < clock.today()) start = festStart(F, festYear(clock.today()) + 1);
    clock.addDays(start - clock.today());
    expect(clock.today()).toBe(start);
    expect(harvestStart(festYear(start))).toBeLessThan(start);
    const u = await t.makeUser('sl1', {
      map: 'town',
      ...tileCenter({ tileX: F.spot.x, tileY: F.spot.y + 1 }),
    });
    let inventory = emptyInventory();
    inventory = addItem(inventory, 'pinecone', 7).inventory;
    inventory = addItem(inventory, 'pumpkin', 3).inventory;
    await t.store.saveEconomy(u.character.id, { ...ECO, inventory }, []);
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    let slots: Inventory = [];
    const notices: string[] = [];
    const status: HarvestMessage[] = [];
    const harvestStatus: HarvestMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.starlight, (m: HarvestMessage) => status.push(m));
    room.onMessage(MESSAGE.harvest, (m: HarvestMessage) => harvestStatus.push(m));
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
    room.send(MESSAGE.starlight);
    await vi.waitFor(() => expect(status.at(-1)?.active).toBe(true));
    await vi.waitFor(() =>
      expect(notices.some((n) => n.includes('겨울 별빛 축제가 시작됐어요'))).toBe(true),
    );
    const slotOf = (id: string) => slots.findIndex((s) => s?.itemId === id);
    const wait = () => new Promise((r) => setTimeout(r, 300));
    // 호박은 안 받음, 수확제 바구니도 지금은 아님
    room.send(MESSAGE.starlight, { slot: slotOf('pumpkin') });
    await vi.waitFor(() => expect(notices.at(-1)).toContain('겨울 장식(솔방울·동백꽃)을 들고'));
    await wait();
    room.send(MESSAGE.harvest, { slot: slotOf('pumpkin') });
    await wait();
    expect(countItem(slots, 'pumpkin')).toBe(3);
    room.send(MESSAGE.starlight, { slot: slotOf('pinecone') });
    await vi.waitFor(() => expect(countItem(slots, 'pinecone')).toBe(7 - F.batch));
    await vi.waitFor(() => expect(status.at(-1)?.mine).toBe(F.batch));
    expect(notices.at(-1)).toContain('별빛 트리에 솔방울 5개를 걸었어요');
    expect(harvestStatus.every((m) => !m.active)).toBe(true);
    await vi.waitFor(async () => {
      const rec = await t.store.loadTownProjects();
      const mine = rec.contributions.find(
        (c) => c.projectId === festProject(F, festYear(start)) && c.characterId === u.character.id,
      );
      expect(mine?.amount).toBe(F.batch);
    });
    await room.leave();
  });

  it('장식을 건 저장이 실패하고 바로 나가도 기여는 남음 (나갈 때 다시 저장)', async () => {
    const u = await t.makeUser('sl2', {
      map: 'town',
      ...tileCenter({ tileX: F.spot.x, tileY: F.spot.y + 1 }),
    });
    const inventory = addItem(emptyInventory(), 'camellia', 5).inventory;
    await t.store.saveEconomy(u.character.id, { ...ECO, inventory }, []);
    // 기여가 실린 첫 저장만 (조금 늦게) 실패
    const real = t.store.saveEconomy.bind(t.store);
    let failed = false;
    t.store.saveEconomy = (async (...args: Parameters<typeof real>) => {
      if (!failed && args[4]?.contributions?.length) {
        failed = true;
        // 늦게 실패 → 나가기 시작한 뒤에 실패가 알려짐
        await new Promise((r) => setTimeout(r, 300));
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
      room.onMessage(MESSAGE.starlight, (m: HarvestMessage) => status.push(m));
      room.send(MESSAGE.starlight, { slot: 0 });
      await vi.waitFor(() => expect(status.at(-1)?.mine).toBeGreaterThan(0));
      await room.leave();
      await vi.waitFor(async () => {
        const rec = await t.store.loadTownProjects();
        const mine = rec.contributions.find((c) => c.characterId === u.character.id);
        expect(mine?.amount).toBe(F.batch);
      });
      expect(failed).toBe(true);
      const eco = await t.store.loadEconomy(u.character.id);
      expect(countItem(eco.inventory, 'camellia')).toBe(0);
    } finally {
      t.store.saveEconomy = real;
      errors.mockRestore();
    }
  });
});
