// 마을 낚시 대회 (shared/src/derby.ts): 여름·가을 16일 8~18시, 낚은 물고기 크기 점수로 겨루고 끝나면 물결의 편지 한 번
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  CATCH_TICK_MS,
  DERBY_DAY,
  DERBY_FROM,
  DERBY_GIFT,
  DERBY_PRIZES,
  DERBY_TO,
  DERBY_TROPHY,
  MESSAGE,
  addItem,
  createCatch,
  derbyProject,
  derbyScore,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type CatchParams,
  type DerbyMessage,
  type FishEndMessage,
  type FishStartMessage,
  type InventoryMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { DERBY_SETTLE_DELAY_MS, DerbyBoard, derbySettledKey } from '../src/derby.ts';
import { SocialHub } from '../src/social.ts';
import { MemoryStore } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2671;
/** 여름 16일 (게임 날짜) */
const SUMMER_DERBY = 28 + DERBY_DAY - 1;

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

/** 봄 1일 07시에서 시작하는 시계를 여름 16일 hour시로 */
function derbyClock(hour: number) {
  const clock = new WorldClock(Date.now() - 60 * 5000);
  clock.addDays(SUMMER_DERBY);
  clock.setTime(hour, 0);
  return clock;
}

describe('마을 낚시 대회 (보관·정산)', () => {
  it('대회 시각에만 받고, 더 좋은 기록만 오른 만큼 저장, 끝나면 등수 편지 한 번', async () => {
    const store = new MemoryStore();
    const clock = derbyClock(DERBY_FROM - 1);
    let ms = 0;
    const board = new DerbyBoard(store, new SocialHub(store), clock, () => ms);
    await board.ready;
    // 시작 전: 대회 날이지만 아직
    expect(board.record('a', '가', 'crucian', 20)).toBeNull();
    expect(board.message()).toMatchObject({ day: true, on: false });
    clock.setTime(DERBY_FROM, 0);
    expect(board.message().on).toBe(true);

    const save = async (id: string, fish: string, cm: number) => {
      const r = board.record(id, id, fish, cm)!;
      if (r.contribution)
        await store.saveContribution(r.contribution, { characterId: id, economy: ECO, logs: [] });
      return r;
    };
    const crucian = derbyScore('crucian', 25);
    const a1 = await save('a', 'crucian', 25);
    expect(a1).toMatchObject({ score: crucian, best: crucian, rank: 1, n: 1 });
    // 더 작은 것은 기록이 그대로 (저장할 것 없음)
    const a2 = await save('a', 'crucian', 18);
    expect(a2.contribution).toBeNull();
    expect(a2.best).toBe(crucian);
    await save('b', 'carp', 80);
    await save('c', 'crucian', 22);
    await save('d', 'crucian', 19.5);
    // 더 좋은 기록: 오른 만큼만 더함 → DB 합 = 가장 좋은 점수
    const better = derbyScore('crucian', 26);
    await save('a', 'crucian', 26);
    const rec = await store.loadTownProjects();
    const mine = rec.contributions.filter(
      (c) => c.projectId === derbyProject(SUMMER_DERBY) && c.characterId === 'a',
    );
    expect(mine.reduce((s, c) => s + c.amount, 0)).toBe(better);

    // 아직 대회 중이면 정산 안 함
    await board.check();
    expect(store.mail).toHaveLength(0);
    clock.setTime(DERBY_TO, 10);
    expect(board.message().on).toBe(false);
    expect(board.record('a', 'a', 'crucian', 27)).toBeNull();
    await board.check();
    expect(store.mail).toHaveLength(0);
    ms += DERBY_SETTLE_DELAY_MS;
    await Promise.all([board.check(), board.check()]);
    await board.check();
    expect(store.mail).toHaveLength(4);
    const scores = Object.fromEntries(
      ['a', 'b', 'c', 'd'].map((id) => [
        id,
        id === 'a'
          ? better
          : id === 'b'
            ? derbyScore('carp', 80)
            : derbyScore('crucian', id === 'c' ? 22 : 19.5),
      ]),
    );
    const order = Object.entries(scores)
      .sort((x, y) => y[1] - x[1])
      .map(([id]) => id);
    const mail = (id: string) => store.mail.find((m) => m.toCharacterId === id)!;
    expect(mail(order[0]!)).toMatchObject({ gold: DERBY_PRIZES[0], itemId: DERBY_TROPHY });
    expect(mail(order[1]!)).toMatchObject({ gold: DERBY_PRIZES[1], quantity: 0 });
    expect(mail(order[2]!)).toMatchObject({ gold: DERBY_PRIZES[2], quantity: 0 });
    expect(mail(order[3]!)).toMatchObject({
      gold: 0,
      itemId: DERBY_GIFT.itemId,
      quantity: DERBY_GIFT.quantity,
    });
    expect(await store.getServerState(derbySettledKey(SUMMER_DERBY))).toBeTruthy();

    // 다시 켜진 서버도 한 번만
    const again = new DerbyBoard(store, new SocialHub(store), clock, () => ms);
    await again.ready;
    ms += DERBY_SETTLE_DELAY_MS;
    await again.check();
    ms += DERBY_SETTLE_DELAY_MS;
    await again.check();
    expect(store.mail).toHaveLength(4);
  });

  it('대회 날이 아니면 비어 있음 (봄 16일)', async () => {
    const store = new MemoryStore();
    const clock = new WorldClock(Date.now() - 60 * 5000);
    clock.addDays(DERBY_DAY - 1);
    clock.setTime(10, 0);
    const board = new DerbyBoard(store, new SocialHub(store), clock);
    await board.ready;
    expect(board.message()).toEqual({ day: false, on: false, entries: [] });
    expect(board.record('a', '가', 'crucian', 20)).toBeNull();
  });
});

/** 화면에서 사람이 하듯 물고기를 따라가며 누르고 뗀 틱 (fishcraft.test.ts와 같음) */
function play(p: CatchParams) {
  const g = createCatch(p);
  const toggles: number[] = [];
  let holding = false;
  while (!g.state.done) {
    const want = g.state.fish > g.state.barPos + p.bar / 2;
    if (want !== holding) {
      holding = want;
      toggles.push(g.state.tick);
    }
    g.step(holding);
  }
  return { toggles, ticks: g.state.tick };
}

describe('마을 낚시 대회 (낚시와 함께)', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock: derbyClock(DERBY_FROM + 1),
      saveIntervalMs: 60_000,
      rand: () => 0.5,
    });
    await t.derby.ready;
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('대회 중 낚으면 점수 알림·순위 메시지, 기여는 물고기와 함께 저장', async () => {
    const at = { map: 'farm', ...tileCenter({ tileX: 31, tileY: 22 }) };
    const u = await t.makeUser('derby1', at);
    await t.store.saveEconomy(
      u.character.id,
      {
        ...ECO,
        inventory: addItem(emptyInventory(), 'fishing_rod', 1).inventory,
        gold: 100,
      },
      [{ reason: 'start', delta: 100, balance: 100 }],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('farm', { owner: u.account.id });
    const notices: NoticeMessage[] = [];
    const derby: DerbyMessage[] = [];
    const starts: FishStartMessage[] = [];
    const ends: FishEndMessage[] = [];
    const ready = new Promise<void>((resolve) =>
      room.onMessage(MESSAGE.inventory, (_m: InventoryMessage) => resolve()),
    );
    for (const type of [
      MESSAGE.clock,
      MESSAGE.friends,
      MESSAGE.projects,
      MESSAGE.gathered,
      MESSAGE.inventoryUpdate,
      MESSAGE.skills,
    ])
      room.onMessage(type, () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m));
    room.onMessage(MESSAGE.derby, (m: DerbyMessage) => derby.push(m));
    room.onMessage(MESSAGE.fishStart, (m: FishStartMessage) => starts.push(m));
    room.onMessage(MESSAGE.fishEnd, (m: FishEndMessage) => ends.push(m));
    room.send(MESSAGE.inventory);
    await ready;
    room.send(MESSAGE.derby);
    await vi.waitFor(() => expect(derby.at(-1)).toMatchObject({ day: true, on: true }));

    room.send(MESSAGE.fishCast, { slot: 0, x: 32, y: 22 });
    await vi.waitFor(() => expect(starts).toHaveLength(1), { timeout: 3000 });
    const start = starts[0]!;
    const played = play(start);
    await wait(start.biteMs + played.ticks * CATCH_TICK_MS);
    room.send(MESSAGE.fishResult, { castId: start.castId, toggles: played.toggles });
    await vi.waitFor(() => expect(ends).toHaveLength(1), { timeout: 3000 });
    const end = ends[0]!;
    expect(end.caught).toBe(true);
    const score = derbyScore(end.itemId!, end.size!);
    await vi.waitFor(() => {
      expect(notices.some((n) => n.text.includes('대회 기록'))).toBe(true);
      expect(derby.at(-1)!.entries).toEqual([{ name: 'derby1', score }]);
    });
    // 경제 저장에 기여가 같이 (물고기가 가방에 저장된 때 기록도)
    await vi.waitFor(async () => {
      const rec = await t.store.loadTownProjects();
      const c = rec.contributions.find((x) => x.characterId === u.character.id);
      expect(c?.amount).toBe(score);
    });
    await room.leave();
  }, 20_000);
});
