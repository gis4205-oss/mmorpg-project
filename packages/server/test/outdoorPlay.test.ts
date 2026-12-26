// 연날리기·요리 대회·숨바꼭질 서버 처리 (rooms/features/kite.ts·cookoff.ts·hideSeek.ts, src/cookoff.ts)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  COOKOFF_TABLE,
  COOKOFF_TROPHY,
  DAYS_PER_SEASON,
  HIDE_CATS,
  HIDE_DECOYS,
  HIDE_GATHER_MS,
  HIDE_HIDE_MS,
  HIDE_OUT_MS,
  HIDE_SEEK_MS,
  HIDE_SIGN,
  KITE_ENERGY,
  KITE_GIFT,
  KITE_START,
  MESSAGE,
  REAL_MS_PER_GAME_DAY,
  TILE_SIZE,
  addItem,
  cookScore,
  countItem,
  emptyBag,
  emptyCollection,
  emptyInventory,
  emptySkills,
  type CookoffMessage,
  type HideMessage,
  type KiteGustMessage,
  type KiteResultMessage,
  type MapId,
  type NoticeMessage,
} from '@mmo/shared';
import { CookoffBoard, cookoffSettledKey } from '../src/cookoff.ts';
import { CONTEST_SETTLE_DELAY_MS } from '../src/contestBoard.ts';
import { flightOf, tickKites } from '../src/rooms/features/kite.ts';
import { HIDE_PRESS_MS, tickHide } from '../src/rooms/features/hideSeek.ts';
import type { MapState, createMapRoom } from '../src/rooms/MapRoom.ts';
import { SocialHub } from '../src/social.ts';
import { MemoryStore, type CharacterRecord } from '../src/store.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2705;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;
type User = Awaited<ReturnType<Booted['makeUser']>>;
type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
/** 첫 봄 17일 */
const SPRING = 16;

/** 게임 날짜·시각에 맞춘 시계 (06시가 하루의 시작) */
const clockAt = (day: number, hour: number) =>
  new WorldClock(Date.now() - (day + (hour - 6) / 24) * REAL_MS_PER_GAME_DAY);

describe('놀이 셋', () => {
  let t: Booted;
  let n = 0;
  beforeAll(async () => {
    t = await bootTestServer(PORT, {
      clock: clockAt(SPRING, 11),
      saveIntervalMs: 60_000,
      rand: () => 0.4,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(map: MapId, items: [string, number][] = []) {
    const at =
      map === 'town'
        ? { x: HIDE_SIGN.x * TILE_SIZE + 8, y: HIDE_SIGN.y * TILE_SIZE + 8 }
        : { x: 20 * TILE_SIZE + 8, y: 20 * TILE_SIZE + 8 };
    const u = await t.makeUser(`play${++n}`, { map, ...at });
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 100,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: { ...emptySkills(), farming: 400 },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: 100, balance: 100 }],
    );
    return u;
  }

  interface Session {
    room: Room;
    notices: string[];
    hide: HideMessage[];
    cook: CookoffMessage[];
    gusts: KiteGustMessage[];
    kites: KiteResultMessage[];
  }
  async function join(u: User, map: MapId): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate(map, {});
    const s: Session = { room, notices: [], hide: [], cook: [], gusts: [], kites: [] };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.hide, (m: HideMessage) => s.hide.push(m));
    room.onMessage(MESSAGE.cookoff, (m: CookoffMessage) => s.cook.push(m));
    room.onMessage(MESSAGE.kiteGust, (m: KiteGustMessage) => s.gusts.push(m));
    room.onMessage(MESSAGE.kiteResult, (m: KiteResultMessage) => s.kites.push(m));
    room.send(MESSAGE.hello);
    await wait(200);
    return s;
  }
  const core = (s: Session) => t.colyseus.getRoomById(s.room.roomId) as unknown as RoomCore;
  const simOf = (s: Session) => core(s).sims.get(s.room.sessionId)!;
  const body = (s: Session) => (core(s).state as MapState).players.get(s.room.sessionId)!;
  const place = (s: Session, x: number, y: number) => {
    body(s).x = x * TILE_SIZE + 8;
    body(s).y = y * TILE_SIZE + 8;
  };

  describe('연날리기', () => {
    it('띄우면 남에게도 보이고, 신호에 맞춰 당기면 오르고, 움직이면 내려옴', async () => {
      const [ua, ub] = [await user('hill', [['shield_kite', 1]]), await user('hill')];
      const [a, b] = [await join(ua, 'hill'), await join(ub, 'hill')];
      core(a).state.weather = 'sunny';
      a.room.send(MESSAGE.kite, { slot: 0 });
      const seen = () =>
        (b.room.state as unknown as MapState).players.get(a.room.sessionId)?.act ?? '';
      await vi.waitFor(() => expect(seen()).toBe(`kite:shield_kite:${KITE_START}`));
      await vi.waitFor(() => expect(a.gusts).toHaveLength(1), { timeout: 3000 });
      await wait(a.gusts[0]!.in);
      a.room.send(MESSAGE.kitePull, { n: a.gusts[0]!.n, off: 20 });
      await vi.waitFor(() => expect(a.kites).toHaveLength(1));
      expect(a.kites[0]).toEqual({ n: 1, grade: 2, h: KITE_START + 14, best: true });
      // 같은 신호를 두 번 당기지 못함
      a.room.send(MESSAGE.kitePull, { n: 1, off: 0 });
      await wait(150);
      expect(a.kites).toHaveLength(1);
      await vi.waitFor(() => expect(seen()).toBe('kite:shield_kite:24'));
      body(a).x += 3;
      await vi.waitFor(() => expect(seen()).toBe(''));
      expect(flightOf(simOf(a))).toBeUndefined();
      await a.room.leave();
      await b.room.leave();
    }, 15_000);

    it('너무 이르게 온 소식은 빗나감, 그냥 보낸 신호는 조금 내려옴', async () => {
      const s = await join(await user('hill', [['ray_kite', 1]]), 'hill');
      core(s).state.weather = 'wind';
      s.room.send(MESSAGE.kite, { slot: 0 });
      await vi.waitFor(() => expect(flightOf(simOf(s))).toBeTruthy());
      const f = flightOf(simOf(s))!;
      f.h = 50;
      await vi.waitFor(() => expect(s.gusts).toHaveLength(1), { timeout: 3000 });
      // 바람이 닿기 한참 전인데 딱 맞았다고 하는 소식
      s.room.send(MESSAGE.kitePull, { n: 1, off: 0 });
      await vi.waitFor(() => expect(s.kites).toHaveLength(1));
      expect(s.kites[0]).toMatchObject({ grade: 0, h: 44 });
      for (const bad of [null, {}, { n: 1 }, { n: 2, off: 'x' }, { n: 2, off: NaN }])
        s.room.send(MESSAGE.kitePull, bad);
      f.n = 5;
      f.at = Date.now();
      tickKites(core(s), Date.now() + 10_000);
      await vi.waitFor(() => expect(s.kites).toHaveLength(2));
      expect(s.kites[1]).toMatchObject({ n: 5, grade: null, h: 41 });
      await s.room.leave();
    }, 15_000);

    it('60m에 하루 한 번 기력, 100m를 처음 넘으면 별연 하나', async () => {
      const s = await join(await user('hill', [['fish_kite', 1]]), 'hill');
      core(s).state.weather = 'wind';
      s.room.send(MESSAGE.kite, { slot: 0 });
      await vi.waitFor(() => expect(flightOf(simOf(s))).toBeTruthy());
      const f = flightOf(simOf(s))!;
      body(s).energy = 50;
      const pull = async (h: number) => {
        const k = s.kites.length;
        f.h = h;
        f.n += 1;
        f.at = Date.now();
        s.room.send(MESSAGE.kitePull, { n: f.n, off: 0 });
        await vi.waitFor(() => expect(s.kites).toHaveLength(k + 1));
      };
      await pull(50);
      expect(s.kites.at(-1)!.h).toBe(64);
      expect(body(s).energy).toBe(50 + KITE_ENERGY);
      await pull(60);
      expect(body(s).energy).toBe(50 + KITE_ENERGY);
      await pull(95);
      expect(countItem(simOf(s).eco.inventory, KITE_GIFT)).toBe(1);
      // 선물이 든 가방 갱신이 뒤따름을 한 번만 알림
      expect(s.kites.at(-1)!.gift).toBe(true);
      await pull(118);
      expect(s.kites.at(-1)!.gift).toBeUndefined();
      expect(s.kites.at(-1)!.h).toBe(120);
      expect(countItem(simOf(s).eco.inventory, KITE_GIFT)).toBe(1);
      expect(simOf(s).eco.collection!.kite).toMatchObject({ best: 120, gift: true });
      expect(simOf(s).titles).toContain('바람을 읽는 사람');
      // 비가 오면 내려옴
      core(s).state.weather = 'rain';
      await vi.waitFor(() => expect(body(s).act).toBe(''));
      await s.room.leave();
    }, 15_000);

    it('마을이나 연이 없을 때는 못 띄움', async () => {
      const s = await join(
        await user('town', [
          ['shield_kite', 1],
          ['axe', 1],
        ]),
        'town',
      );
      s.room.send(MESSAGE.kite, { slot: 0 });
      await vi.waitFor(() => expect(s.notices.join()).toContain('탁 트인 곳'));
      s.room.send(MESSAGE.kite, { slot: 1 });
      await vi.waitFor(() => expect(s.notices.join()).toContain('연을 고르세요'));
      s.room.send(MESSAGE.kite, null);
      await wait(100);
      expect(body(s).act).toBe('');
      await s.room.leave();
    });
  });

  describe('요리 대회', () => {
    it('심사 상에서 세 접시까지, 가장 좋은 접시가 기록·순위. 같은 요리는 새로움이 줄어듦', async () => {
      const items: [string, number][] = [
        ['radish_soup', 5],
        ['baked_potato', 2],
        ['axe', 1],
      ];
      const [ua, ub] = [await user('town', items), await user('town', items)];
      const [a, b] = [await join(ua, 'town'), await join(ub, 'town')];
      const enter = async (s: Session, slot: number) => {
        const k = s.notices.length;
        s.room.send(MESSAGE.cookoffEnter, { slot });
        await vi.waitFor(() => expect(s.notices.length).toBeGreaterThan(k));
        await wait(450);
      };
      place(a, COOKOFF_TABLE.x - 6, COOKOFF_TABLE.y);
      await enter(a, 0);
      expect(a.notices.at(-1)).toContain('심사 상 가까이');
      place(a, COOKOFF_TABLE.x, COOKOFF_TABLE.y + 1);
      place(b, COOKOFF_TABLE.x + 1, COOKOFF_TABLE.y + 1);
      await enter(a, 2);
      expect(a.notices.at(-1)).toContain('요리를 들고');
      expect(simOf(a).eco.collection?.cookoff).toBeUndefined();
      await enter(a, 1);
      const potato = cookScore('baked_potato', SPRING, 0).score;
      expect(simOf(a).eco.collection!.cookoff).toMatchObject({ score: potato, tries: 1, ok: true });
      await enter(a, 0);
      const soup = cookScore('radish_soup', SPRING, 0).score;
      expect(simOf(a).eco.collection!.cookoff).toMatchObject({ score: soup, tries: 2 });
      await enter(b, 0);
      expect(simOf(b).eco.collection!.cookoff!.score).toBe(soup - 40);
      // 자기가 낸 같은 요리는 새로움을 깎지 않음
      expect(core(a).ctx.cookoff.sameDish(SPRING, 'radish_soup', ub.character.id)).toBe(1);
      await enter(a, 0);
      await enter(a, 0);
      expect(a.notices.at(-1)).toContain('세 접시를 다 냈어요');
      expect(countItem(simOf(a).eco.inventory, 'radish_soup')).toBe(3);
      const m = b.cook.at(-1)!;
      expect(m.day && m.on).toBe(true);
      expect([...m.entries].sort((x, y) => y.score - x.score).map((e) => e.score)).toEqual([
        soup,
        soup - 40,
      ]);
      await a.room.leave();
      await b.room.leave();
    }, 20_000);

    it('끝나면 한 번만 정산: 1등 국자·상금, 자격이 없으면 참가 선물', async () => {
      const store = new MemoryStore();
      const ids = ['둘째', '첫째', '새내기'];
      for (const [i, score] of [700, 900, 500].entries()) {
        const id = ids[i]!;
        store.characters.set(id, { id, name: id } as unknown as CharacterRecord);
        store.economies.set(id, {
          gold: 0,
          inventoryReady: true,
          inventory: emptyInventory(),
          shipping: [],
          skills: emptySkills(),
          gathered: {},
          farmLevel: 0,
          decor: [],
          bag: emptyBag(),
          collection: {
            ...emptyCollection(),
            cookoff: { day: SPRING, score, dish: 'radish_soup', at: i, ok: i !== 2, tries: 1 },
          },
        });
      }
      let ms = 0;
      const board = new CookoffBoard(store, new SocialHub(store), clockAt(SPRING, 18.5), () => ms);
      await board.loaded;
      expect(board.sameDish(SPRING, 'radish_soup', 'x')).toBe(3);
      await board.check();
      ms += CONTEST_SETTLE_DELAY_MS;
      await board.check();
      expect(await store.getServerState(cookoffSettledKey(SPRING))).toBeTruthy();
      const mails = async (i: number) => store.mail.filter((m) => m.toCharacterId === ids[i]);
      const [first] = await mails(1);
      expect(first).toMatchObject({ itemId: COOKOFF_TROPHY, gold: 200 });
      expect((await mails(0))[0]).toMatchObject({ gold: 120 });
      expect((await mails(2))[0]).toMatchObject({ itemId: 'wild_berry', gold: 0 });
      // 다시 켜도 가장 좋은 접시 말고 낸 요리까지 셈. 게임 시계를 되돌린 뒤 다시 읽어도 같음
      store.economies.get('첫째')!.collection!.cookoff!.dishes = ['radish_soup', 'crab_stew'];
      const clock = clockAt(SPRING - 1, 12);
      const back = new CookoffBoard(store, new SocialHub(store), clock, () => ms);
      await back.loaded;
      expect(back.message().entries).toHaveLength(0);
      clock.restore({ offsetMs: REAL_MS_PER_GAME_DAY });
      await back.reload();
      expect(back.message().entries).toHaveLength(3);
      expect(back.sameDish(SPRING, 'crab_stew', 'x')).toBe(1);
      const again = new CookoffBoard(store, new SocialHub(store), clockAt(SPRING, 19), () => ms);
      await again.loaded;
      await again.check();
      ms += CONTEST_SETTLE_DELAY_MS;
      await again.check();
      expect(await mails(1)).toHaveLength(1);
    });
  });

  describe('숨바꼭질', () => {
    it('혼자면 술래, 고양이를 다 찾으면 끝나고 기록이 남음', async () => {
      const s = await join(await user('town'), 'town');
      const c = core(s);
      s.room.send(MESSAGE.hide);
      await vi.waitFor(() => expect(s.hide.at(-1)?.phase).toBe('gather'));
      // 바로 또 눌린 것은 버림
      s.room.send(MESSAGE.hide);
      await wait(HIDE_PRESS_MS + 50);
      expect(c.hide?.joined.size).toBe(1);
      // 한 번 더 누르면 빠지고, 아무도 없으면 판이 닫힘
      s.room.send(MESSAGE.hide);
      await vi.waitFor(() => expect(s.hide.at(-1)?.phase).toBe('end'));
      expect(c.hide).toBeNull();
      await wait(HIDE_PRESS_MS + 50);
      s.room.send(MESSAGE.hide);
      await vi.waitFor(() => expect(c.hide).toBeTruthy());
      let now = Date.now() + HIDE_GATHER_MS + 100;
      tickHide(c, now);
      expect(c.hide).toMatchObject({ phase: 'hide', total: HIDE_CATS });
      expect(c.hide!.props).toHaveLength(HIDE_CATS + HIDE_DECOYS);
      expect([...c.hide!.seekers.keys()]).toEqual([s.room.sessionId]);
      now += HIDE_HIDE_MS;
      tickHide(c, now);
      await vi.waitFor(() => expect(s.hide.at(-1)?.phase).toBe('seek'));
      // 고양이가 든 물건은 알려 주지 않음
      expect(Object.keys(s.hide.at(-1)!.props[0]!).sort()).toEqual(['i', 'kind', 'x', 'y']);
      const empty = c.hide!.props.find((p) => !p.cat)!;
      // 멀면 안 들춰짐
      place(s, empty.x + 5, empty.y);
      s.room.send(MESSAGE.hideFind, { i: empty.i });
      await wait(120);
      expect(c.hide!.props).toHaveLength(HIDE_CATS + HIDE_DECOYS);
      place(s, empty.x + 1, empty.y);
      s.room.send(MESSAGE.hideFind, { i: empty.i });
      await vi.waitFor(() => expect(c.hide!.props).toHaveLength(HIDE_CATS + HIDE_DECOYS - 1));
      const cats = c.hide!.props.filter((p) => p.cat);
      // 빈 물건을 들춘 바로 뒤에는 쉼
      place(s, cats[0]!.x + 1, cats[0]!.y);
      s.room.send(MESSAGE.hideFind, { i: cats[0]!.i });
      await wait(120);
      expect(c.hide!.found).toBe(0);
      c.hide!.seekers.get(s.room.sessionId)!.restUntil = 0;
      for (const bad of [null, {}, { i: 'x' }, { session: 'nobody' }])
        s.room.send(MESSAGE.hideFind, bad);
      for (const cat of cats) {
        place(s, cat.x + 1, cat.y);
        s.room.send(MESSAGE.hideFind, { i: cat.i });
        await wait(80);
      }
      await vi.waitFor(() => expect(c.hide).toBeNull());
      expect(simOf(s).eco.collection!.hide).toEqual({ games: 1, found: HIDE_CATS, escaped: 0 });
      expect(s.notices.at(-1)).toContain('모두 찾았어요');
      await s.room.leave();
    }, 15_000);

    it('여럿이면 숨은 사람은 물건으로 보이고, 들키거나 멀리 가면 드러남. 끝까지 숨으면 기록', async () => {
      const ss: Session[] = [];
      for (let i = 0; i < 4; i++) ss.push(await join(await user('town'), 'town'));
      const c = core(ss[0]!);
      for (const s of ss) s.room.send(MESSAGE.hide);
      await vi.waitFor(() => expect(c.hide?.joined.size).toBe(4));
      let now = Date.now() + HIDE_GATHER_MS + 100;
      tickHide(c, now);
      const g = c.hide!;
      expect(g.seekers.size).toBe(1);
      expect(g.hiders.size).toBe(3);
      expect(g.total).toBe(HIDE_CATS);
      const by = (id: string) => ss.find((s) => s.room.sessionId === id)!;
      const seeker = by([...g.seekers.keys()][0]!);
      const [h1, h2, h3] = [...g.hiders.keys()].map(by) as [Session, Session, Session];
      for (const h of [h1, h2, h3]) expect(body(h).act).toMatch(/^hide:/);
      expect(body(seeker).act).toBe('');
      now += HIDE_HIDE_MS;
      tickHide(c, now);
      // 숨은 사람은 못 들춤
      h2.room.send(MESSAGE.hideFind, { session: h1.room.sessionId });
      await wait(100);
      expect(g.found).toBe(0);
      place(seeker, 24, 18);
      place(h1, 25, 18);
      seeker.room.send(MESSAGE.hideFind, { session: h1.room.sessionId });
      await vi.waitFor(() => expect(g.found).toBe(1));
      expect(body(h1).act).toBe('');
      expect(h1.notices.at(-1)).toContain('들켰어요');
      // 놀이터를 벗어나 있으면 들킴
      place(h2, 55, 30);
      tickHide(c, now + 100);
      expect(g.found).toBe(1);
      tickHide(c, now + 100 + HIDE_OUT_MS);
      expect(g.found).toBe(2);
      expect(body(h2).act).toBe('');
      place(h3, 20, 17);
      // 한창일 때는 못 낌
      const late = await join(await user('town'), 'town');
      expect(late.hide.at(-1)?.phase).toBe('seek');
      late.room.send(MESSAGE.hide);
      await vi.waitFor(() => expect(late.notices.join()).toContain('한 판이 벌어지고'));
      tickHide(c, now + HIDE_SEEK_MS + 10);
      expect(c.hide).toBeNull();
      expect(simOf(h3).eco.collection!.hide).toEqual({ games: 1, found: 0, escaped: 1 });
      expect(simOf(h1).eco.collection!.hide).toEqual({ games: 1, found: 0, escaped: 0 });
      expect(simOf(seeker).eco.collection!.hide).toEqual({ games: 1, found: 1, escaped: 0 });
      expect(body(h3).act).toBe('');
      await Promise.all([...ss, late].map((s) => s.room.leave()));
    }, 20_000);

    it('술래가 모두 나가면 기록 없이 끝, 팻말에서 멀면 못 엶', async () => {
      const [a, b] = [
        await join(await user('town'), 'town'),
        await join(await user('town'), 'town'),
      ];
      const c = core(a);
      place(a, 40, 30);
      a.room.send(MESSAGE.hide);
      await vi.waitFor(() => expect(a.notices.join()).toContain('팻말 앞'));
      place(a, HIDE_SIGN.x, HIDE_SIGN.y);
      a.room.send(MESSAGE.hide);
      b.room.send(MESSAGE.hide);
      await vi.waitFor(() => expect(c.hide?.joined.size).toBe(2));
      let now = Date.now() + HIDE_GATHER_MS + 100;
      tickHide(c, now);
      now += HIDE_HIDE_MS;
      tickHide(c, now);
      const seekerId = [...c.hide!.seekers.keys()][0];
      const [seeker, hider] = a.room.sessionId === seekerId ? [a, b] : [b, a];
      await seeker.room.leave();
      await vi.waitFor(() => expect(c.hide).toBeNull(), { timeout: 3000 });
      expect(body(hider).act).toBe('');
      expect(simOf(hider).eco.collection?.hide?.escaped ?? 0).toBe(0);
      await hider.room.leave();
    }, 15_000);
  });

  it('열고 닫기를 되풀이해도 모집 알림은 1분에 한 번, 떠나는 술래는 저장 중이어도 없는 사람', async () => {
    const [a, b] = [await join(await user('town'), 'town'), await join(await user('town'), 'town')];
    const c = core(a);
    for (let i = 0; i < 3; i++) {
      a.room.send(MESSAGE.hide);
      await wait(HIDE_PRESS_MS + 50);
    }
    // 앞 시험이 같은 마을에서 1분 안에 알렸을 수 있음
    const calls = b.notices.filter((x) => x.includes('사람을 모아요')).length;
    expect(calls).toBeLessThanOrEqual(1);
    expect(c.hide?.joined.size).toBe(1);
    b.room.send(MESSAGE.hide);
    await vi.waitFor(() => expect(c.hide?.joined.size).toBe(2));
    let now = Date.now() + HIDE_GATHER_MS + 100;
    tickHide(c, now);
    now += HIDE_HIDE_MS;
    tickHide(c, now);
    const seekerId = [...c.hide!.seekers.keys()][0];
    const [seeker, hider] = a.room.sessionId === seekerId ? [a, b] : [b, a];
    // 나가며 마지막 저장을 기다리는 상태 (MapRoom.onLeave가 helloed를 끔)
    simOf(seeker).helloed = false;
    place(hider, 24, 18);
    tickHide(c, now + HIDE_SEEK_MS + 10);
    expect(c.hide).toBeNull();
    expect(simOf(hider).eco.collection?.hide?.escaped ?? 0).toBe(0);
    await a.room.leave();
    await b.room.leave();
  }, 15_000);

  it('요리 대회 날은 봄·겨울 17일', () => {
    expect(SPRING % DAYS_PER_SEASON).toBe(16);
  });
});
