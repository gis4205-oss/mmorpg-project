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
  emptyCollection,
  recordDerby,
  type DerbyRecord,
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
import {
  DERBY_SETTLE_DELAY_MS,
  DERBY_SETTLE_MAX_WAIT_MS,
  DerbyBoard,
  derbySettledKey,
} from '../src/derby.ts';
import { SocialHub } from '../src/social.ts';
import { MemoryStore, type CharacterRecord } from '../src/store.ts';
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

/** 도감 기록을 DB에 저장된 것처럼 (경제 저장과 같은 자리) */
function saved(store: MemoryStore, id: string, rec: DerbyRecord) {
  if (!store.characters.has(id))
    store.characters.set(id, { id, name: id } as unknown as CharacterRecord);
  store.economies.set(id, { ...ECO, collection: { ...emptyCollection(), derby: rec } });
}
const rec = (fish: string, cm: number, at: number, ok = true): DerbyRecord =>
  recordDerby(undefined, SUMMER_DERBY, fish, cm, at, ok).rec;

describe('마을 낚시 대회 (순위·정산)', () => {
  it('끝나고 1분 뒤 DB 기록으로 등수 편지 한 번 — 같은 점수는 먼저 낚은 사람, 0점도 참가, 자격 없으면 미끼', async () => {
    const store = new MemoryStore();
    const clock = derbyClock(DERBY_FROM - 1);
    let ms = 0;
    const board = new DerbyBoard(store, new SocialHub(store), clock, () => ms);
    await board.ready;
    expect(board.message()).toMatchObject({ day: true, on: false });
    clock.setTime(DERBY_FROM, 0);
    expect(board.message().on).toBe(true);

    const put = (id: string, r: DerbyRecord) => {
      saved(store, id, r);
      return board.record(id, id, r);
    };
    // b와 c는 같은 점수 — b가 먼저 낚음 → b가 앞 (등수가 겹치지 않음)
    put('a', rec('carp', 80, 300));
    put('b', rec('crucian', 25, 100));
    put('c', rec('crucian', 25, 200));
    // 0점(가장 작은 크기)도 참가
    expect(put('d', rec('crucian', 0, 50))).toMatchObject({ n: 4 });
    // 새 캐릭터(숙련도 모자람)는 2등이어도 상금 대신 미끼
    put('e', rec('carp', 79.9, 10, false));
    expect(board.message().entries).toHaveLength(5);

    await board.check();
    expect(store.mail).toHaveLength(0);
    clock.setTime(DERBY_TO, 10);
    expect(board.message().on).toBe(false);
    await board.check();
    expect(store.mail).toHaveLength(0);
    ms += DERBY_SETTLE_DELAY_MS;
    await Promise.all([board.check(), board.check()]);
    await board.check();
    expect(store.mail).toHaveLength(5);
    const mail = (id: string) => store.mail.find((m) => m.toCharacterId === id)!;
    expect(mail('a')).toMatchObject({ gold: DERBY_PRIZES[0], itemId: DERBY_TROPHY });
    expect(mail('e')).toMatchObject({ gold: 0, itemId: DERBY_GIFT.itemId });
    expect(mail('e').text).toContain('2등');
    expect(mail('b')).toMatchObject({ gold: DERBY_PRIZES[2], quantity: 0 });
    expect(mail('c')).toMatchObject({ gold: 0, itemId: DERBY_GIFT.itemId });
    expect(mail('d')).toMatchObject({ gold: 0, itemId: DERBY_GIFT.itemId });
    // 트로피는 하나, 상금은 1·3등 (2등 자리는 자격 없음)
    expect(store.mail.filter((m) => m.itemId === DERBY_TROPHY)).toHaveLength(1);
    expect(await store.getServerState(derbySettledKey(SUMMER_DERBY))).toBeTruthy();

    // 다시 켜진 서버도 한 번만
    const again = new DerbyBoard(store, new SocialHub(store), clock, () => ms);
    await again.ready;
    await again.check();
    ms += DERBY_SETTLE_DELAY_MS;
    await again.check();
    expect(store.mail).toHaveLength(5);
  });

  it('화면 기록이 아직 DB에 없으면(저장 재시도 중) 기다렸다가, 너무 오래면 DB 기록으로', async () => {
    const store = new MemoryStore();
    const clock = derbyClock(DERBY_FROM + 1);
    let ms = 0;
    const board = new DerbyBoard(store, new SocialHub(store), clock, () => ms);
    await board.ready;
    saved(store, 'a', rec('crucian', 20, 100));
    board.record('a', 'a', rec('crucian', 20, 100));
    // b의 더 좋은 기록은 아직 저장 전 (메모리에만)
    saved(store, 'b', rec('crucian', 10, 50));
    board.record('b', 'b', rec('crucian', 26, 400));
    clock.setTime(DERBY_TO, 0);
    await board.check();
    ms += DERBY_SETTLE_DELAY_MS;
    await board.check();
    expect(store.mail).toHaveLength(0);
    // 저장이 끝나면 그 기록으로
    saved(store, 'b', rec('crucian', 26, 400));
    await board.check();
    expect(store.mail.find((m) => m.toCharacterId === 'b')).toMatchObject({
      gold: DERBY_PRIZES[0],
    });

    // 저장이 끝내 안 되면 정해진 시간 뒤 DB 기록으로
    const s2 = new MemoryStore();
    let ms2 = 0;
    const clock2 = derbyClock(DERBY_FROM + 1);
    const b2 = new DerbyBoard(s2, new SocialHub(s2), clock2, () => ms2);
    await b2.ready;
    saved(s2, 'a', rec('crucian', 20, 100));
    b2.record('a', 'a', rec('crucian', 20, 100));
    b2.record('b', 'b', rec('crucian', 26, 400));
    clock2.setTime(DERBY_TO, 0);
    await b2.check();
    ms2 += DERBY_SETTLE_DELAY_MS;
    await b2.check();
    expect(s2.mail).toHaveLength(0);
    ms2 += DERBY_SETTLE_MAX_WAIT_MS;
    await b2.check();
    expect(s2.mail).toHaveLength(1);
    expect(s2.mail[0]).toMatchObject({ toCharacterId: 'a', gold: DERBY_PRIZES[0] });
  });

  it('대회 중 켜진 서버는 저장된 오늘 기록으로 순위를 채우고, 놓친 지난 대회도 정산', async () => {
    const store = new MemoryStore();
    saved(store, 'a', rec('crucian', 20, 100));
    const clock = derbyClock(DERBY_FROM + 2);
    const board = new DerbyBoard(store, new SocialHub(store), clock, () => 0);
    await board.ready;
    expect(board.message().entries).toEqual([
      { name: 'a', score: derbyScore('crucian', 20), at: 100 },
    ]);
    // 다음 날 켜진 서버: 메모리는 비었어도 가장 최근 대회 날을 정산
    clock.addDays(1);
    let ms = 0;
    const next = new DerbyBoard(store, new SocialHub(store), clock, () => ms);
    await next.ready;
    await next.check();
    ms += DERBY_SETTLE_DELAY_MS;
    await next.check();
    expect(store.mail).toHaveLength(1);
  });

  it('대회 날이 아니면 비어 있음 (봄 16일)', async () => {
    const store = new MemoryStore();
    const clock = new WorldClock(Date.now() - 60 * 5000);
    clock.addDays(DERBY_DAY - 1);
    clock.setTime(10, 0);
    const board = new DerbyBoard(store, new SocialHub(store), clock);
    await board.ready;
    expect(board.message()).toEqual({ day: false, on: false, entries: [] });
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

  it('대회 중 낚으면 점수 알림·순위 메시지, 기록은 물고기와 함께 저장', async () => {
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
      expect(derby.at(-1)!.entries).toMatchObject([{ name: 'derby1', score }]);
    });
    // 기록은 물고기와 같은 경제 저장의 도감에 (숙련도가 모자란 새 캐릭터 — 상금 자격 없음)
    await vi.waitFor(async () => {
      const rows = await t.store.derbyEntries(SUMMER_DERBY);
      expect(rows).toMatchObject([
        { characterId: u.character.id, score, fish: end.itemId, ok: false },
      ]);
    });
    await room.leave();
  }, 20_000);
});
