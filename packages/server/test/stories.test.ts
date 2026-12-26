// 이야기 (docs/STORY.md): 주민 이야기 조각·부탁·건네기, 마을 이야기 장 (구리 주괴·동굴 상자·끝 편지)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  RESIDENT_CONSTELLATIONS,
  RESIDENT_STAR_REWARD,
  RESIDENT_TALES,
  RESIDENT_TALES2,
  TALE2_TITLE,
  TALE_POINTS,
  TALE_TITLE,
  TOWN_LETTER_FROM,
  TOWN_POINTS,
  TOWN_RESIDENTS,
  TOWN_STYLE,
  TOWN_TITLE,
  TOWN2_GIFT,
  TOWN2_POINTS,
  TOWN2_STYLE,
  TOWN2_TITLE,
  FEST_ERRAND_FIRST_POINTS,
  HARVEST_FEST,
  festStart,
  festYear,
  isFestDay,
  TOWN3_GIFT,
  TOWN3_POINTS,
  TOWN3_STYLE,
  TOWN3_TITLE,
  TOWN4_GIFT,
  TOWN4_POINTS,
  TOWN4_SHELL,
  TOWN4_TITLE,
  TOWN5_GIFT,
  TOWN5_POINTS,
  TOWN5_TITLE,
  addChick,
  addItem,
  addStock,
  newBarn,
  newCoop,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  requestDay,
  tileCenter,
  type CollectionMessage,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type ResidentBonds,
  type ResidentsMessage,
  type ResidentTalkMessage,
  type StargazeMessage,
  type TownStoryProgress,
} from '@mmo/shared';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2668;
const town = mapInfo('town');
const hill = mapInfo('hill');

describe('이야기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
    // 아침 8시 (주민이 모두 마을에 있고 8장 아침 조건도 맞게)
    clock.setTime(8, 0);
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const full = (hearts: number) => ({
    points: hearts * 100,
    talkDay: -1,
    gifted: hearts,
    chats: [1, 2, 3, 4, 5].filter((h) => h <= hearts),
  });

  async function setup(
    id: string,
    residents: ResidentBonds,
    opts: {
      items?: [string, number][];
      town?: TownStoryProgress;
      town2?: TownStoryProgress;
      town3?: TownStoryProgress;
      town4?: TownStoryProgress;
      town5?: TownStoryProgress;
      kite?: number;
      stars?: string[];
    } = {},
  ) {
    let inv: Inventory = emptyInventory();
    for (const [item, n] of opts.items ?? []) inv = addItem(inv, item, n).inventory;
    await t.store.saveEconomy(
      id,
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
        residents,
        collection: {
          found: {},
          rewarded: 0,
          filled: true,
          ...(opts.town ? { town: opts.town } : {}),
          ...(opts.town2 ? { town2: opts.town2 } : {}),
          ...(opts.town3 ? { town3: opts.town3 } : {}),
          ...(opts.town4 ? { town4: opts.town4 } : {}),
          ...(opts.town5 ? { town5: opts.town5 } : {}),
          ...(opts.kite ? { kite: { best: opts.kite } } : {}),
          ...(opts.stars ? { stars: Object.fromEntries(opts.stars.map((s) => [s, 1])) } : {}),
        },
      },
      [],
    );
  }

  async function join(token: string, map = 'town') {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate(map, {});
    const s = {
      room,
      slots: [] as Inventory,
      talk: [] as ResidentTalkMessage[],
      notices: [] as string[],
      bonds: null as ResidentsMessage | null,
      col: null as CollectionMessage | null,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => s.talk.push(m));
    room.onMessage(MESSAGE.residents, (m: ResidentsMessage) => (s.bonds = m));
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => (s.col = m));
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
    room.send(MESSAGE.hello, {});
    room.send(MESSAGE.residents);
    room.send(MESSAGE.collection);
    await vi.waitFor(() => expect(s.bonds && s.col).toBeTruthy());
    return s;
  }

  async function talkTo(s: Awaited<ReturnType<typeof join>>, resident: string, slot = 23) {
    // 말 걸기 사이 잠깐 (서버가 너무 빠른 같은 요청을 거름)
    await new Promise((r) => setTimeout(r, 300));
    const server = t.colyseus.getRoomById(s.room.roomId) as unknown as { state: MapState };
    let spawnId = '';
    // 시계를 바꾼 뒤엔 주민이 이 맵으로 돌아올 때까지 (일과 자리는 서버 틱마다 맞춤)
    await vi.waitFor(() => {
      server.state.spawns.forEach((sp, id) => {
        if (sp.kind === 'resident' && sp.item === resident) {
          spawnId = id;
          const at = (s.room.name === 'hill' ? hill : town).spawn;
          sp.x = at.tileX;
          sp.y = at.tileY - 1;
        }
      });
      expect(spawnId).not.toBe('');
    });
    const n = s.talk.length;
    // 기본은 빈 칸을 든 채로 (꽃다발·생일 선물로 읽히지 않게)
    s.room.send(MESSAGE.spawnHit, { id: spawnId, slot });
    await vi.waitFor(() => expect(s.talk.length).toBe(n + 1));
    return s.talk[n]!.text;
  }

  it('주민 이야기: 조각은 하루에 하나, 다 들으면 부탁, 가방에 있으면 건네고 친밀도·모락은 물결도', async () => {
    const u = await t.makeUser('st1');
    const day = requestDay(Date.now());
    const tale = RESIDENT_TALES.morak!;
    await setup(u.character.id, { morak: full(2), mulgyeol: full(1) });
    const s = await join(u.token);
    expect(await talkTo(s, 'morak')).toContain(tale.pieces[0]);
    await vi.waitFor(() => expect(s.bonds?.bonds.morak?.tale).toEqual({ n: 1, day }));
    // 같은 날 다시 걸면 그냥 그날의 말
    expect(await talkTo(s, 'morak')).not.toContain(tale.pieces[1]);
    await s.room.leave();
    // 조각을 다 들은 다음 날 (저장 값을 어제로) → 부탁, 물건이 없으면 그냥 말
    await setup(
      u.character.id,
      { morak: { ...full(5), tale: { n: 4, day: day - 1 } }, mulgyeol: full(1) },
      { items: [['clam', 1]] },
    );
    const s2 = await join(u.token);
    expect(await talkTo(s2, 'morak')).toContain(tale.ask);
    await vi.waitFor(() => expect(s2.notices.some((n) => n.includes('모락의 부탁'))).toBe(true));
    expect(await talkTo(s2, 'morak')).not.toContain(tale.thanks);
    await s2.room.leave();
    // 조개 2·미나리 1을 가지고 오면 건넴
    await setup(
      u.character.id,
      {
        morak: { ...full(5), tale: { n: 4, f: 1, day } },
        mulgyeol: { ...full(1), talkDay: day },
      },
      {
        items: [
          ['clam', 3],
          ['water_parsley', 1],
        ],
      },
    );
    const s3 = await join(u.token);
    expect(await talkTo(s3, 'morak')).toContain(tale.thanks);
    await vi.waitFor(() => expect(s3.bonds?.bonds.morak?.tale?.f).toBe(2));
    expect(countItem(s3.slots, 'clam')).toBe(1);
    expect(countItem(s3.slots, 'water_parsley')).toBe(0);
    // 고마움의 꾸밈 (식당 창가 등)
    expect(countItem(s3.slots, tale.gift)).toBe(1);
    expect(s3.notices.some((n) => n.includes('식당 창가 등을 받았어요'))).toBe(true);
    expect(s3.bonds!.bonds.mulgyeol!.points).toBe(100 + tale.also!.points);
    // 모락은 하트 5(가득)라 더 오르지 않음 → 알림엔 물결 몫만
    const done = s3.notices.find((n) => n.includes(`「${tale.title}」를 마쳤어요`))!;
    expect(done).toContain(`물결 +${tale.also!.points}`);
    expect(done).not.toContain(`친밀도 +${TALE_POINTS}`);
    // 다시 걸어도 또 받지 않음
    expect(await talkTo(s3, 'morak')).not.toContain(tale.thanks);
    expect(countItem(s3.slots, 'clam')).toBe(1);
    await s3.room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.residents?.morak?.tale).toEqual({ n: 4, f: 2, g: 1, day });
      expect(countItem(eco.inventory, tale.gift)).toBe(1);
    });
  });

  it('주민 이야기 꾸밈: 꾸밈이 생기기 전에 마친 사람은 말을 걸면 받음, 가방이 차면 다음에', async () => {
    const u = await t.makeUser('st5');
    const day = requestDay(Date.now());
    const tale = RESIDENT_TALES.neoul!;
    // 가방을 나뭇가지로 가득
    const fill: [string, number][] = Array.from({ length: 24 }, (_, i) => [
      i % 2 ? 'reed' : 'clam',
      99,
    ]);
    await setup(
      u.character.id,
      { neoul: { ...full(5), tale: { n: 4, f: 2, day: day - 3 } } },
      { items: fill, town: { ch: 1, day } },
    );
    const s = await join(u.token);
    expect(await talkTo(s, 'neoul')).not.toContain(tale.giftLine);
    await vi.waitFor(() =>
      expect(s.notices.some((n) => n.includes('가방에 한 칸을 비우고'))).toBe(true),
    );
    expect(s.bonds?.bonds.neoul?.tale?.g).toBeUndefined();
    await s.room.leave();
    await setup(
      u.character.id,
      { neoul: { ...full(5), tale: { n: 4, f: 2, day: day - 3 } } },
      { town: { ch: 1, day } },
    );
    const s2 = await join(u.token);
    expect(await talkTo(s2, 'neoul')).toContain(tale.giftLine);
    await vi.waitFor(() => expect(countItem(s2.slots, tale.gift)).toBe(1));
    expect(s2.bonds?.bonds.neoul?.tale?.g).toBe(1);
    // 두 번은 안 줌
    expect(await talkTo(s2, 'neoul')).not.toContain(tale.giftLine);
    expect(countItem(s2.slots, tale.gift)).toBe(1);
    await s2.room.leave();
  });

  it('주민 이야기 둘째 장: 첫 장 다음 날부터 조건 맞는 조각, 부탁을 건네면 꾸밈·물결도·칭호', async () => {
    const u = await t.makeUser('st2b');
    const day = requestDay(Date.now());
    const tale = RESIDENT_TALES2.bori!;
    const first = { n: 4, f: 2 as const, g: 1 as const, day: day - 2 };
    // 단짝 이웃의 약속은 오늘 할 것을 마침 (bestie.ts — 이야기보다 먼저 나오지 않게)
    const pal = { n: 1 as const, day: 999_999 };
    // 다른 넷은 둘째 장을 마침 (보리를 마치면 칭호)
    const others = Object.fromEntries(
      Object.keys(RESIDENT_TALES2)
        .filter((id) => id !== 'bori')
        .map((id) => [
          id,
          { ...full(5), tale: first, tale2: { n: 3, f: 2 as const, g: 1 as const, day: day - 1 } },
        ]),
    );
    // 마을 이야기는 시작 전 (1부 첫 장은 너울 — 보리 대화를 가로채지 않고, 더 앞선 칭호도 없음)
    const town = {};
    await setup(u.character.id, { ...others, bori: { ...full(5), tale: first, pal } }, town);
    const s = await join(u.token);
    // 아침 8시 → 첫 조각 (아침)
    expect(await talkTo(s, 'bori')).toContain(tale.pieces[0].line);
    await vi.waitFor(() => expect(s.bonds?.bonds.bori?.tale2).toEqual({ n: 1, day }));
    await s.room.leave();
    // 셋째 조각: 산딸기잼을 가지고 (보기만, 쓰지 않음)
    await setup(
      u.character.id,
      { ...others, bori: { ...full(5), tale: first, pal, tale2: { n: 2, day: day - 1 } } },
      { ...town, items: [['berry_jam', 1]] },
    );
    const s2 = await join(u.token);
    expect(await talkTo(s2, 'bori')).toContain(tale.pieces[2].line);
    expect(countItem(s2.slots, 'berry_jam')).toBe(1);
    await s2.room.leave();
    // 부탁을 들은 뒤 산딸기잼 1·옥수수 2를 들고 오면 건넴 (손에 든 잼이 선물로 쓰이지 않음)
    await setup(
      u.character.id,
      {
        ...others,
        mulgyeol: { ...others.mulgyeol!, points: 300 },
        bori: { ...full(5), tale: first, pal, tale2: { n: 3, f: 1, day } },
      },
      {
        ...town,
        items: [
          ['berry_jam', 1],
          ['corn', 3],
        ],
      },
    );
    const s3 = await join(u.token);
    expect(await talkTo(s3, 'bori', 0)).toContain(tale.thanks);
    await vi.waitFor(() => expect(s3.bonds?.bonds.bori?.tale2?.f).toBe(2));
    expect(countItem(s3.slots, 'berry_jam')).toBe(0);
    expect(countItem(s3.slots, 'corn')).toBe(1);
    expect(countItem(s3.slots, tale.gift)).toBe(1);
    expect(s3.bonds!.bonds.mulgyeol!.points).toBe(300 + tale.also!.points);
    expect(s3.notices.some((n) => n.includes(`둘째 이야기 「${tale.title}」를 마쳤어요`))).toBe(
      true,
    );
    await vi.waitFor(() => expect(s3.notices.some((n) => n.includes(TALE2_TITLE))).toBe(true));
    await s3.room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.residents?.bori?.tale2).toEqual({ n: 3, f: 2, g: 1, day });
    });
  });

  it('주민 이야기 다섯을 모두 마치면 칭호', async () => {
    const u = await t.makeUser('st2');
    const day = requestDay(Date.now());
    const bonds: ResidentBonds = {};
    for (const id of Object.keys(RESIDENT_TALES))
      bonds[id] = { ...full(5), tale: { n: 4, f: id === 'neoul' ? 1 : 2, day } };
    // 마을 이야기는 오늘 2장(모락)을 기다리는 중 — 너울에게 말을 걸면 너울 이야기가 나옴
    await setup(u.character.id, bonds, { items: [['crystal', 1]], town: { ch: 1, day } });
    const s = await join(u.token);
    await talkTo(s, 'neoul');
    await vi.waitFor(() =>
      expect(s.notices.some((n) => n.includes(`새 칭호: "${TALE_TITLE}"`))).toBe(true),
    );
    await s.room.leave();
  });

  it('마을 이야기: 7장 구리 주괴를 쓰고, 다음 날 8장 아침에 다섯 주민 +30·칭호·벽지·편지 한 통', async () => {
    const u = await t.makeUser('st3');
    const day = requestDay(Date.now());
    const bonds = Object.fromEntries(TOWN_RESIDENTS.map((id) => [id, full(3)])) as ResidentBonds;
    // 7장, 구리가 없으면 귀띔(이틀에 하루) 또는 그냥 말 — 장은 안 넘어감
    await setup(u.character.id, bonds, { town: { ch: 6, day: day - 1 } });
    const s = await join(u.token);
    await talkTo(s, 'neoul');
    expect(s.col?.town?.ch).toBe(6);
    await s.room.leave();
    await setup(u.character.id, bonds, {
      town: { ch: 6, day: day - 1 },
      items: [['copper_bar', 2]],
    });
    const s2 = await join(u.token);
    expect(await talkTo(s2, 'neoul')).toContain('구리라면 열쇠를');
    await vi.waitFor(() => expect(s2.col?.town).toEqual({ ch: 7, day }));
    expect(countItem(s2.slots, 'copper_bar')).toBe(1);
    // 같은 날 보리는 아직
    await talkTo(s2, 'bori');
    expect(s2.col?.town?.ch).toBe(7);
    await s2.room.leave();
    // 다음 날(저장 값을 어제로) 아침 보리 → 끝
    await setup(u.character.id, bonds, { town: { ch: 7, day: day - 1 } });
    const s3 = await join(u.token);
    const townRoom = t.colyseus.getRoomById(s3.room.roomId) as unknown as { state: MapState };
    const before = townRoom.state.lanterns;
    expect(await talkTo(s3, 'bori')).toContain('씨앗 다섯 봉지');
    await vi.waitFor(() => expect(s3.col?.town?.ch).toBe(8));
    await vi.waitFor(() =>
      expect(s3.notices.some((n) => n.includes(`새 칭호: "${TOWN_TITLE}"`))).toBe(true),
    );
    for (const id of TOWN_RESIDENTS)
      expect(s3.bonds!.bonds[id]!.points).toBeGreaterThanOrEqual(300 + TOWN_POINTS);
    await vi.waitFor(async () => {
      const mail = await t.store.listMail(u.character.id);
      expect(mail.filter((m) => m.fromName === TOWN_LETTER_FROM)).toHaveLength(1);
    });
    // 광장 첫 등불 나무에 등불 하나 (마을 룸 상태 — DB에서 다시 셈)
    await vi.waitFor(() => expect(townRoom.state.lanterns).toBe(before + 1));
    expect(await t.store.countServerState('town-story:')).toBeGreaterThanOrEqual(1);
    await s3.room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.town?.sent).toBe(true);
      expect(eco.house?.owned).toContain(TOWN_STYLE);
    });
    // 다시 접속해도 편지는 한 통
    const s4 = await join(u.token);
    await new Promise((r) => setTimeout(r, 300));
    expect(
      (await t.store.listMail(u.character.id)).filter((m) => m.fromName === TOWN_LETTER_FROM),
    ).toHaveLength(1);
    // 다시 접속해도 등불은 그대로
    expect(townRoom.state.lanterns).toBe(before + 1);
    await s4.room.leave();
  });

  it('마을 이야기 6장: 둥근 이끼 다음 날 바람골 동굴에 들어가면 상자를 찾음', async () => {
    const cave = mapInfo('cave');
    const u = await t.makeUser('st4', { map: 'cave', ...tileCenter(cave.spawn) });
    const day = requestDay(Date.now());
    await setup(u.character.id, {}, { town: { ch: 5, day: day - 1 } });
    const s = await join(u.token, 'cave');
    await vi.waitFor(() => expect(s.col?.town).toEqual({ ch: 6, day }));
    expect(s.notices.some((n) => n.includes('작은 나무 상자'))).toBe(true);
    await s.room.leave();
  });
  describe('주민 별자리', () => {
    const lh = mapInfo('hill').points.lighthouse!;
    const NEAR = tileCenter({ tileX: lh.tileX, tileY: lh.tileY + 2 });
    /** 이야기·마을 이야기를 다 마쳐 별 이야기만 남은 하트 4 주민 */
    const done4 = (day: number) => ({
      ...full(4),
      tale: { n: 4, f: 2 as const, g: 1 as const, day },
    });

    async function gaze(u: { account: { id: string }; token: string }) {
      t.moveTo(u, 'hill', NEAR);
      const h = await join(u.token, 'hill');
      const seen: StargazeMessage[] = [];
      h.room.onMessage(MESSAGE.stargaze, (m: StargazeMessage) => seen.push(m));
      const sim = () =>
        [...(t.colyseus.getRoomById(h.room.roomId) as unknown as RoomCore).sims.values()].find(
          (x) => x.client.sessionId === h.room.sessionId,
        )!;
      return { ...h, seen, sim };
    }

    it('하트 4면 별자리를 알려 주고, 맑은 밤 등대 옆에서 계절과 상관없이 봄, 본 뒤 반가운 말 한 번', async () => {
      const u = await t.makeUser('rs1');
      const day = requestDay(Date.now());
      const con = RESIDENT_CONSTELLATIONS.find((c) => c.resident === 'bori')!;
      await setup(
        u.character.id,
        { bori: done4(day) },
        { town: { ch: 8, day: day - 5, sent: true }, town2: { ch: 8, day: day - 5 } },
      );
      const s = await join(u.token);
      expect(await talkTo(s, 'bori')).toContain(con.toldLine);
      await vi.waitFor(() => expect(s.bonds!.bonds.bori!.starTold).toBe(day));
      expect(s.notices.join()).toContain('알게 됐어요');
      // 다시 말을 걸면 별 이야기는 없음 (아직 못 봄)
      expect(await talkTo(s, 'bori')).not.toContain(con.toldLine);
      await s.room.leave();
      // 밤 22시 맑음, 겨울이 아니어도
      clock.setTime(22, 0);
      clock.setWeather('sunny');
      try {
        const h = await gaze(u);
        h.room.send(MESSAGE.stargaze, {});
        await vi.waitFor(() => expect(h.seen).toHaveLength(1));
        expect(h.seen[0]).toEqual({ id: con.id, isNew: true, count: 1, resident: 'bori' });
        expect(h.sim().eco.collection?.stars?.[con.id]).toBeTypeOf('number');
        await h.room.leave();
      } finally {
        clock.setTime(8, 0);
      }
      await new Promise((r) => setTimeout(r, 300));
      const saved = await t.store.loadEconomy(u.character.id);
      expect(saved.collection?.stars?.[con.id]).toBeTypeOf('number');
      expect(saved.residents?.bori?.starTold).toBe(day);
      // 본 뒤 첫 대화: 반가운 말 한 번
      t.moveTo(u, 'town', tileCenter(town.spawn));
      const s2 = await join(u.token);
      expect(await talkTo(s2, 'bori')).toContain(con.seenLines[0]);
      await vi.waitFor(() => expect(s2.bonds!.bonds.bori!.starSaid).toBe(true));
      expect(await talkTo(s2, 'bori')).not.toContain(con.seenLines[0]);
      await s2.room.leave();
    });

    it('다섯째를 보면 이웃별 병 한 번 (가방이 차면 비운 뒤 주민에게 말을 걸 때)', async () => {
      const u = await t.makeUser('rs2');
      const day = requestDay(Date.now());
      const bonds = Object.fromEntries(
        // talkDay 오늘: 그날 처음 말 걸 때의 작은 선물(treatDue — 날짜마다 다름)이 빈 칸을 먼저 채우지 않게
        RESIDENT_CONSTELLATIONS.map((c) => [
          c.resident,
          { ...done4(day), starTold: day - 1, talkDay: day },
        ]),
      ) as ResidentBonds;
      const last = RESIDENT_CONSTELLATIONS.at(-1)!;
      const fillers: [string, number][] = [];
      for (let i = 0; i < 24; i++) fillers.push([i % 2 ? 'reed' : 'clam', 99]);
      await setup(u.character.id, bonds, {
        town: { ch: 8, day: day - 5, sent: true },
        town2: { ch: 8, day: day - 5 },
        stars: RESIDENT_CONSTELLATIONS.slice(0, -1).map((c) => c.id),
        items: fillers,
      });
      clock.setTime(22, 0);
      clock.setWeather('sunny');
      try {
        const h = await gaze(u);
        h.room.send(MESSAGE.stargaze, {});
        await vi.waitFor(() => expect(h.seen).toHaveLength(1));
        expect(h.seen[0]).toMatchObject({ id: last.id, count: RESIDENT_CONSTELLATIONS.length });
        await vi.waitFor(() => expect(h.notices.join()).toContain('한 칸을 비우고'));
        expect(h.sim().eco.collection?.residentStarsRewarded).toBeFalsy();
        // 한 칸 비움 → 다음 주민 대화에서
        h.sim().eco.inventory[0] = null;
        h.sim().ecoDirty = true;
        await h.room.leave();
      } finally {
        // 10시: 아침 산책(9시까지) 주민이 그날 솔잎이면 산책 선물이 빈 칸을 먼저 채움 → 산책이 끝난 뒤로
        clock.setTime(10, 0);
      }
      await new Promise((r) => setTimeout(r, 300));
      t.moveTo(u, 'town', tileCenter(town.spawn));
      const s = await join(u.token);
      await talkTo(s, 'solip');
      await vi.waitFor(() => expect(s.notices.join()).toContain('선물로'));
      expect(countItem(s.slots, RESIDENT_STAR_REWARD)).toBe(1);
      // 또 말을 걸어도 다시 주지 않음
      await talkTo(s, 'morak');
      expect(countItem(s.slots, RESIDENT_STAR_REWARD)).toBe(1);
      await s.room.leave();
      await vi.waitFor(async () => {
        const eco = await t.store.loadEconomy(u.character.id);
        expect(eco.collection?.residentStarsRewarded).toBe(true);
        expect(countItem(eco.inventory, RESIDENT_STAR_REWARD)).toBe(1);
      });
    });
  });
  it('마을 이야기 3부: 계절 등불은 담은 물건을 손에 들어도 선물이 아니라 장으로, 새벽 물결 → 등불·바닥·칭호·광장 계절 등불', async () => {
    const u = await t.makeUser('t3a');
    const day = requestDay(Date.now());
    const bonds = Object.fromEntries(TOWN_RESIDENTS.map((id) => [id, full(4)])) as ResidentBonds;
    const town = { ch: 8, day: day - 9, sent: true as const };
    const town2 = { ch: 8, day: day - 8 };
    // 6장 겨울 등불 (모락): 겨울이 아니면 수정 하나를 씀
    await setup(u.character.id, bonds, {
      town,
      town2,
      town3: { ch: 5, day: day - 1 },
      items: [['crystal', 2]],
    });
    const winter = clock.time().season === 'winter';
    const s = await join(u.token);
    expect(await talkTo(s, 'morak', 0)).toContain('겨울 등불은 수정으로');
    await vi.waitFor(() => expect(s.col?.town3).toEqual({ ch: 6, day }));
    expect(countItem(s.slots, 'crystal')).toBe(winter ? 2 : 1);
    await s.room.leave();
    // 끝 장: 새벽 물결
    await setup(u.character.id, bonds, { town, town2, town3: { ch: 7, day: day - 1 } });
    clock.setTime(5, 0);
    try {
      const s2 = await join(u.token);
      const townRoom = t.colyseus.getRoomById(s2.room.roomId) as unknown as { state: MapState };
      const before = townRoom.state.seasonLanterns;
      expect(await talkTo(s2, 'mulgyeol')).toContain('한 살을 먹었네요');
      await vi.waitFor(() => expect(s2.col?.town3?.ch).toBe(8));
      expect(countItem(s2.slots, TOWN3_GIFT)).toBe(1);
      await vi.waitFor(() =>
        expect(s2.notices.some((n) => n.includes(`새 칭호: "${TOWN3_TITLE}"`))).toBe(true),
      );
      for (const id of TOWN_RESIDENTS)
        expect(s2.bonds!.bonds[id]!.points).toBeGreaterThanOrEqual(400 + TOWN3_POINTS);
      // 광장 나무 계절 등불 하나 (기록이 들어간 뒤 다시 셈)
      await vi.waitFor(() => expect(townRoom.state.seasonLanterns).toBe(before + 1));
      expect(await t.store.countServerState('town3-story:')).toBeGreaterThanOrEqual(1);
      await s2.room.leave();
    } finally {
      clock.setTime(8, 0);
    }
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.town3).toEqual({ ch: 8, day, sent: true });
      expect(eco.house?.owned).toContain(TOWN3_STYLE);
    });
  });

  it('마을 이야기 4부: 네 집 소절, 악기는 남고 조개는 다섯만, 끝 장 저녁 모락 → 풍경·칭호·친밀도, 가방이 차면 넘어가지 않음', async () => {
    const u = await t.makeUser('t4a');
    const day = requestDay(Date.now());
    const bonds = Object.fromEntries(TOWN_RESIDENTS.map((id) => [id, full(4)])) as ResidentBonds;
    const before = {
      town: { ch: 8, day: day - 20, sent: true as const },
      town2: { ch: 8, day: day - 15 },
      town3: { ch: 8, day: day - 9, sent: true as const },
    };
    // 3장: 세 집은 들었고 마지막 한 집
    await setup(u.character.id, bonds, {
      ...before,
      town4: { ch: 2, day: day - 1, met: ['solip', 'bori'] },
      items: [['ocarina', 1]],
    });
    const s = await join(u.token);
    expect(await talkTo(s, 'mulgyeol')).toContain('노 젓는 노래');
    await vi.waitFor(() =>
      expect(s.col?.town4).toEqual({ ch: 2, day: day - 1, met: ['solip', 'bori', 'mulgyeol'] }),
    );
    expect(await talkTo(s, 'morak')).toContain('국 저으면서 부르던');
    await vi.waitFor(() => expect(s.col?.town4).toEqual({ ch: 3, day }));
    await s.room.leave();
    // 4장: 악기는 보여 주기만
    await setup(u.character.id, bonds, {
      ...before,
      town4: { ch: 3, day: day - 1 },
      items: [['ocarina', 1]],
    });
    const s4 = await join(u.token);
    expect(await talkTo(s4, 'solip')).toContain('하루가 지나가요');
    await vi.waitFor(() => expect(s4.col?.town4?.ch).toBe(4));
    expect(countItem(s4.slots, 'ocarina')).toBe(1);
    await s4.room.leave();
    // 7장: 조개 다섯을 씀 (손에 들고 있어도 선물이 아님)
    await setup(u.character.id, bonds, {
      ...before,
      town4: { ch: 6, day: day - 1 },
      items: [[TOWN4_SHELL, 7]],
    });
    const s7 = await join(u.token);
    expect(await talkTo(s7, 'bori', 0)).toContain('소리도 다 달라요');
    await vi.waitFor(() => expect(s7.col?.town4?.ch).toBe(7));
    expect(countItem(s7.slots, TOWN4_SHELL)).toBe(2);
    await s7.room.leave();
    // 끝 장: 가방이 차면 그대로, 비우면 풍경
    clock.setTime(18, 0);
    try {
      const packed = Array.from(
        { length: emptyInventory().length },
        () => ['axe', 1] as [string, number],
      );
      await setup(u.character.id, bonds, {
        ...before,
        town4: { ch: 7, day: day - 1 },
        items: packed,
      });
      const f = await join(u.token);
      await talkTo(f, 'morak');
      expect(f.notices.some((n) => n.includes('가방이 가득'))).toBe(true);
      expect(f.col?.town4?.ch).toBe(7);
      await f.room.leave();
      await setup(u.character.id, bonds, { ...before, town4: { ch: 7, day: day - 1 } });
      const e = await join(u.token);
      expect(await talkTo(e, 'morak')).toContain('끝까지 불렀어요');
      await vi.waitFor(() => expect(e.col?.town4?.ch).toBe(8));
      expect(countItem(e.slots, TOWN4_GIFT)).toBe(1);
      await vi.waitFor(() =>
        expect(e.notices.some((n) => n.includes(`새 칭호: "${TOWN4_TITLE}"`))).toBe(true),
      );
      for (const id of TOWN_RESIDENTS)
        expect(e.bonds!.bonds[id]!.points).toBeGreaterThanOrEqual(400 + TOWN4_POINTS);
      // 다시 말을 걸어도 한 번만
      await talkTo(e, 'morak');
      expect(countItem(e.slots, TOWN4_GIFT)).toBe(1);
      await e.room.leave();
    } finally {
      clock.setTime(8, 0);
    }
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.town4).toEqual({ ch: 8, day });
    });
  }, 40_000);

  it('마을 이야기 5부: 연 기록·구리·집들이 요리(든 것 먼저, 없으면 싼 것), 끝 장 밤 너울 → 새싹 등·칭호·친밀도', async () => {
    const u = await t.makeUser('t5a');
    const day = requestDay(Date.now());
    const bonds = Object.fromEntries(TOWN_RESIDENTS.map((id) => [id, full(4)])) as ResidentBonds;
    const before = {
      town: { ch: 8, day: day - 20, sent: true as const },
      town2: { ch: 8, day: day - 15 },
      town3: { ch: 8, day: day - 9, sent: true as const },
      town4: { ch: 8, day: day - 1 },
    };
    // 1장: 4부를 마친 다음 날 너울
    await setup(u.character.id, bonds, before);
    const s = await join(u.token);
    expect(await talkTo(s, 'neoul')).toContain('홈은 여섯이에요');
    await vi.waitFor(() => expect(s.col?.town5).toEqual({ ch: 1, day }));
    // 같은 날은 다음 장이 없음
    expect(await talkTo(s, 'morak')).not.toContain('홈 여섯');
    await s.room.leave();
    // 4장: 연 기록이 있으면
    await setup(u.character.id, bonds, { ...before, town5: { ch: 3, day: day - 1 }, kite: 42 });
    const s4 = await join(u.token);
    expect(await talkTo(s4, 'mulgyeol')).toContain('새싹!');
    await vi.waitFor(() => expect(s4.col?.town5?.ch).toBe(4));
    await s4.room.leave();
    // 6장: 구리 하나만 씀
    await setup(u.character.id, bonds, {
      ...before,
      town5: { ch: 5, day: day - 1 },
      items: [['copper_bar', 2]],
    });
    const s6 = await join(u.token);
    expect(await talkTo(s6, 'neoul', 0)).toContain('빈 데를 채우네요');
    await vi.waitFor(() => expect(s6.col?.town5?.ch).toBe(6));
    expect(countItem(s6.slots, 'copper_bar')).toBe(1);
    await s6.room.leave();
    // 7장: 들고 있는 요리를 내고, 다른 요리는 그대로
    const dishes: [string, number][] = [
      ['wood', 1],
      ['winter_hotpot', 1],
      ['seaweed_soup', 2],
    ];
    const seven = { ...before, town5: { ch: 6, day: day - 1 }, items: dishes };
    await setup(u.character.id, bonds, seven);
    const s7 = await join(u.token);
    expect(await talkTo(s7, 'morak', 1)).toContain('꼭 맞네요');
    await vi.waitFor(() => expect(s7.col?.town5?.ch).toBe(7));
    expect(countItem(s7.slots, 'winter_hotpot')).toBe(0);
    expect(countItem(s7.slots, 'seaweed_soup')).toBe(2);
    expect(s7.notices.some((n) => n.includes('집들이에'))).toBe(true);
    await s7.room.leave();
    // 빈 칸을 들고 가면 싼 요리 하나 (비싼 것은 그대로)
    await setup(u.character.id, bonds, seven);
    const c7 = await join(u.token);
    expect(await talkTo(c7, 'morak')).toContain('꼭 맞네요');
    await vi.waitFor(() => expect(c7.col?.town5?.ch).toBe(7));
    expect(countItem(c7.slots, 'winter_hotpot')).toBe(1);
    expect(countItem(c7.slots, 'seaweed_soup')).toBe(1);
    await c7.room.leave();
    // 떡국(귀속)은 들고 있어도 남고 다른 요리를 냄, 떡국뿐이면 넘어가지 않음
    const rare: [string, number][] = [
      ['tteokguk', 1],
      ['seaweed_soup', 1],
    ];
    await setup(u.character.id, bonds, { ...seven, items: rare });
    const r7 = await join(u.token);
    expect(await talkTo(r7, 'morak', 0)).toContain('꼭 맞네요');
    await vi.waitFor(() => expect(r7.col?.town5?.ch).toBe(7));
    expect(countItem(r7.slots, 'tteokguk')).toBe(1);
    expect(countItem(r7.slots, 'seaweed_soup')).toBe(0);
    await r7.room.leave();
    await setup(u.character.id, bonds, { ...seven, items: rare.slice(0, 1) });
    const o7 = await join(u.token);
    expect(await talkTo(o7, 'morak', 0)).not.toContain('꼭 맞네요');
    expect(countItem(o7.slots, 'tteokguk')).toBe(1);
    await o7.room.leave();
    // 요리가 없으면 넘어가지 않음
    await setup(u.character.id, bonds, { ...before, town5: { ch: 6, day: day - 1 } });
    const n7 = await join(u.token);
    expect(await talkTo(n7, 'morak')).not.toContain('꼭 맞네요');
    expect(n7.col?.town5?.ch).toBe(6);
    await n7.room.leave();
  }, 40_000);

  it('마을 이야기 5부 끝 장: 가방이 차면 그대로, 비우면 새싹 등을 한 번만', async () => {
    const u = await t.makeUser('t5b', { ...tileCenter(hill.spawn), map: 'hill' });
    const day = requestDay(Date.now());
    const bonds = Object.fromEntries(TOWN_RESIDENTS.map((id) => [id, full(4)])) as ResidentBonds;
    const last = {
      town: { ch: 8, day: day - 20, sent: true as const },
      town2: { ch: 8, day: day - 15 },
      town3: { ch: 8, day: day - 12, sent: true as const },
      town4: { ch: 8, day: day - 9 },
      town5: { ch: 7, day: day - 1 },
    };
    // 밤에는 너울이 등대언덕에 있음
    clock.setTime(20, 30);
    try {
      const packed = Array.from(
        { length: emptyInventory().length },
        () => ['axe', 1] as [string, number],
      );
      await setup(u.character.id, bonds, { ...last, items: packed });
      const f = await join(u.token, 'hill');
      await talkTo(f, 'neoul');
      expect(f.notices.some((n) => n.includes('가방이 가득'))).toBe(true);
      expect(f.col?.town5?.ch).toBe(7);
      await f.room.leave();
      await setup(u.character.id, bonds, last);
      const e = await join(u.token, 'hill');
      expect(await talkTo(e, 'neoul')).toContain('여섯째 집 옴');
      await vi.waitFor(() => expect(e.col?.town5?.ch).toBe(8));
      expect(countItem(e.slots, TOWN5_GIFT)).toBe(1);
      await vi.waitFor(() =>
        expect(e.notices.some((n) => n.includes(`새 칭호: "${TOWN5_TITLE}"`))).toBe(true),
      );
      for (const id of TOWN_RESIDENTS)
        expect(e.bonds!.bonds[id]!.points).toBeGreaterThanOrEqual(400 + TOWN5_POINTS);
      await talkTo(e, 'neoul');
      expect(countItem(e.slots, TOWN5_GIFT)).toBe(1);
      await e.room.leave();
    } finally {
      clock.setTime(8, 0);
    }
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.town5).toEqual({ ch: 8, day });
    });
  }, 40_000);

  it('마을 이야기 2부: 1부 다음 날 보리, 이끼꽃 둘을 쓰는 솔잎, 끝 장 저녁 모락 → 묘목·벽지·칭호·친밀도', async () => {
    const u = await t.makeUser('t2a');
    const day = requestDay(Date.now());
    const bonds = Object.fromEntries(TOWN_RESIDENTS.map((id) => [id, full(4)])) as ResidentBonds;
    const town = { ch: 8, day: day - 5, sent: true as const };
    // 1장: 1부를 마친 다음 날 보리
    await setup(u.character.id, bonds, { town, items: [['moss_bloom', 3]] });
    const s = await join(u.token);
    expect(await talkTo(s, 'bori')).toContain('감감무소식');
    await vi.waitFor(() => expect(s.col?.town2).toEqual({ ch: 1, day }));
    // 같은 날 2장은 아직
    await talkTo(s, 'solip');
    expect(s.col?.town2?.ch).toBe(1);
    await s.room.leave();
    // 다음 날: 솔잎이 이끼꽃 둘을 씀
    await setup(u.character.id, bonds, {
      town,
      town2: { ch: 1, day: day - 1 },
      items: [['moss_bloom', 3]],
    });
    const s2 = await join(u.token);
    expect(await talkTo(s2, 'solip')).toContain('이끼꽃 이불');
    await vi.waitFor(() => expect(s2.col?.town2).toEqual({ ch: 2, day }));
    expect(countItem(s2.slots, 'moss_bloom')).toBe(1);
    await s2.room.leave();
    // 끝 장: 저녁 모락
    await setup(u.character.id, bonds, { town, town2: { ch: 7, day: day - 1 } });
    clock.setTime(18, 0);
    try {
      const s3 = await join(u.token);
      expect(await talkTo(s3, 'morak')).toContain('첫 등불은 당신이');
      await vi.waitFor(() => expect(s3.col?.town2?.ch).toBe(8));
      expect(countItem(s3.slots, TOWN2_GIFT)).toBe(1);
      await vi.waitFor(() =>
        expect(s3.notices.some((n) => n.includes(`새 칭호: "${TOWN2_TITLE}"`))).toBe(true),
      );
      for (const id of TOWN_RESIDENTS)
        expect(s3.bonds!.bonds[id]!.points).toBeGreaterThanOrEqual(400 + TOWN2_POINTS);
      await s3.room.leave();
    } finally {
      clock.setTime(8, 0);
    }
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.town2?.ch).toBe(8);
      expect(eco.house?.owned).toContain(TOWN2_STYLE);
      expect(countItem(eco.inventory, TOWN2_GIFT)).toBe(1);
    });
  });

  it('마을 이야기 2부 7장: 꽃다발을 손에 들고 보리에게 말을 걸어도 선물이 아니라 꽃 띠로', async () => {
    const u = await t.makeUser('t2b');
    const day = requestDay(Date.now());
    const bonds = Object.fromEntries(TOWN_RESIDENTS.map((id) => [id, full(4)])) as ResidentBonds;
    await setup(u.character.id, bonds, {
      town: { ch: 8, day: day - 5, sent: true },
      town2: { ch: 6, day: day - 1 },
      items: [['bouquet_red', 1]],
    });
    const s = await join(u.token);
    expect(await talkTo(s, 'bori', 0)).toContain('꽃 띠를 둘렀어요');
    await vi.waitFor(() => expect(s.col?.town2).toEqual({ ch: 7, day }));
    expect(countItem(s.slots, 'bouquet_red')).toBe(0);
    await s.room.leave();
    // 꽃다발 선물(하루 한 번 표시)로는 안 쓰임
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.town2?.ch).toBe(7);
      expect(eco.residents?.bori?.bouquetDay).toBeUndefined();
    });
  });

  it('가방 마지막 한 칸: 2부 끝 장 묘목이 먼저, 못 받은 이웃별 병은 다음에', async () => {
    const u = await t.makeUser('t2c');
    const day = requestDay(Date.now());
    const bonds = Object.fromEntries(TOWN_RESIDENTS.map((id) => [id, full(4)])) as ResidentBonds;
    const fillers: [string, number][] = [];
    for (let i = 0; i < 23; i++) fillers.push([i % 2 ? 'reed' : 'clam', 99]);
    await setup(u.character.id, bonds, {
      town: { ch: 8, day: day - 5, sent: true },
      town2: { ch: 7, day: day - 1 },
      stars: RESIDENT_CONSTELLATIONS.map((c) => c.id),
      items: fillers,
    });
    clock.setTime(18, 0);
    try {
      const s = await join(u.token);
      expect(await talkTo(s, 'morak')).toContain('첫 등불은 당신이');
      await vi.waitFor(() => expect(s.col?.town2?.ch).toBe(8));
      expect(countItem(s.slots, TOWN2_GIFT)).toBe(1);
      expect(countItem(s.slots, RESIDENT_STAR_REWARD)).toBe(0);
      await vi.waitFor(() => expect(s.notices.join()).toContain('한 칸을 비우고'));
      await s.room.leave();
    } finally {
      clock.setTime(8, 0);
    }
  });

  it('새 놀이를 알아봄: 닭장·소가 있으면 하루에 하나씩 한 번, 저장됨', async () => {
    const u = await t.makeUser('nw1');
    const day = requestDay(Date.now());
    const done = { ...full(1), tale: { n: 4, f: 2 as const, g: 1 as const, day } };
    await setup(
      u.character.id,
      { bori: done },
      { town: { ch: 8, day: day - 5, sent: true }, town2: { ch: 8, day: day - 5 } },
    );
    const eco = await t.store.loadEconomy(u.character.id);
    const today = clock.today();
    await t.store.saveEconomy(
      u.character.id,
      {
        ...eco,
        coop: addChick(newCoop(today), '노랑', 'white', today),
        barn: addStock(newBarn(today), 'cow', '누렁', 'brown', today),
      },
      [],
    );
    const s = await join(u.token);
    expect(await talkTo(s, 'bori')).toContain('닭장이 생겼다면서요');
    await vi.waitFor(() => expect(s.bonds!.bonds.bori).toMatchObject({ news: ['coop'] }));
    // 소 이야기는 다음 날에
    expect(await talkTo(s, 'bori')).not.toContain('소가 산다는');
    await s.room.leave();
    await vi.waitFor(async () => {
      const saved = await t.store.loadEconomy(u.character.id);
      expect(saved.residents?.bori).toMatchObject({ news: ['coop'], newsDay: day });
    });
  });

  // 마지막에 (등대를 켜면 이 파일의 다른 대화에 섞일 수 있어)
  it('등대 복구 뒤: 너울·물결·모락이 다음 대화에 한 번 등대 이야기, 다른 주민은 없음', async () => {
    const u = await t.makeUser('lh1');
    const day = requestDay(Date.now());
    const done = (h: number) => ({ ...full(h), tale: { n: 4, f: 2 as const, g: 1 as const, day } });
    await setup(
      u.character.id,
      { neoul: done(1), bori: done(1) },
      { town: { ch: 8, day: day - 5, sent: true }, town2: { ch: 8, day: day - 5 } },
    );
    const s = await join(u.token);
    expect(await talkTo(s, 'neoul')).not.toContain('마을 모두가 켬');
    await t.board.forceComplete('lighthouse');
    expect(await talkTo(s, 'neoul')).toContain('마을 모두가 켬');
    await vi.waitFor(() => expect(s.bonds!.bonds.neoul!.lightSaid).toBe(true));
    expect(await talkTo(s, 'neoul')).not.toContain('마을 모두가 켬');
    expect(s.bonds!.bonds.bori!.lightSaid).toBeUndefined();
    await talkTo(s, 'bori');
    expect(s.bonds!.bonds.bori!.lightSaid).toBeUndefined();
    await s.room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.residents?.neoul?.lightSaid).toBe(true);
    });
  });
  it('마을 이야기 3부 봄 등불: 봄에 분홍 꽃다발을 든 채 솔잎에게 말을 걸어도 선물이 아니라 장으로 (꽃다발은 그대로)', async () => {
    while (clock.time().season !== 'spring') clock.nextSeason();
    const u = await t.makeUser('t3b');
    const day = requestDay(Date.now());
    const bonds = Object.fromEntries(TOWN_RESIDENTS.map((id) => [id, full(4)])) as ResidentBonds;
    await setup(u.character.id, bonds, {
      town: { ch: 8, day: day - 9, sent: true },
      town2: { ch: 8, day: day - 8 },
      town3: { ch: 2, day: day - 1 },
      items: [['bouquet_pink', 1]],
    });
    const s = await join(u.token);
    const slot = s.slots.findIndex((x) => x?.itemId === 'bouquet_pink');
    expect(slot).toBeGreaterThanOrEqual(0);
    await talkTo(s, 'solip', slot);
    await vi.waitFor(() => expect(s.col?.town3).toEqual({ ch: 3, day }));
    expect(countItem(s.slots, 'bouquet_pink')).toBe(1);
    await s.room.leave();
  });

  it('축제 부탁: 수확제 날 보리에게 호박·고구마·당근을 건네면 그해 처음엔 수프와 +20, 같은 날 두 번은 없음', async () => {
    // 올해(또는 다음 해) 수확제 첫날로 — 이 파일의 마지막 테스트 (시계를 앞으로만 옮김)
    const y = festYear(clock.today());
    const start =
      festStart(HARVEST_FEST, y) >= clock.today()
        ? festStart(HARVEST_FEST, y)
        : festStart(HARVEST_FEST, y + 1);
    if (!isFestDay(HARVEST_FEST, clock.today())) clock.addDays(start - clock.today());
    expect(isFestDay(HARVEST_FEST, clock.today())).toBe(true);
    const u = await t.makeUser('fe1');
    const day = requestDay(Date.now());
    const bonds = Object.fromEntries(TOWN_RESIDENTS.map((id) => [id, full(4)])) as ResidentBonds;
    const done = { ch: 8, day: day - 9, sent: true as const };
    await setup(u.character.id, bonds, {
      town: done,
      town2: { ch: 8, day: day - 8 },
      town3: { ch: 8, day: day - 7, sent: true },
      items: [
        ['pumpkin', 2],
        ['sweet_potato', 1],
        ['carrot', 1],
      ],
    });
    const s = await join(u.token);
    // 평소 선물(residentGift)로 축제 부탁 물건은 받지 않음 (가진 개수와 상관없이)
    const server = t.colyseus.getRoomById(s.room.roomId) as unknown as { state: MapState };
    let boriId = '';
    await vi.waitFor(() => {
      server.state.spawns.forEach((sp, id) => {
        if (sp.kind === 'resident' && sp.item === 'bori') {
          boriId = id;
          sp.x = town.spawn.tileX;
          sp.y = town.spawn.tileY - 1;
        }
      });
      expect(boriId).not.toBe('');
    });
    const slot = s.slots.findIndex((x) => x?.itemId === 'carrot');
    const n = s.notices.length;
    s.room.send(MESSAGE.residentGift, { id: boriId, slot, itemId: 'carrot' });
    await vi.waitFor(() => expect(s.notices.length).toBeGreaterThan(n));
    expect(s.notices.at(-1)).toContain('부탁에 쓸');
    expect(countItem(s.slots, 'carrot')).toBe(1);
    expect(await talkTo(s, 'bori')).toContain('반죽에 다 들어갔어요');
    await vi.waitFor(() => expect(s.col?.fest?.done).toEqual(['harvest']));
    expect(s.col!.fest!.day).toBe(clock.today());
    expect(countItem(s.slots, 'pumpkin_soup')).toBe(1);
    expect(countItem(s.slots, 'pumpkin')).toBe(1);
    expect(countItem(s.slots, 'carrot')).toBe(0);
    expect(s.notices.some((n) => n.includes(`친밀도 +${FEST_ERRAND_FIRST_POINTS}`))).toBe(true);
    // 같은 날 다시 말을 걸면 부탁·고마움이 아님
    expect(await talkTo(s, 'bori')).not.toContain('반죽에 다 들어갔어요');
    await s.room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.fest?.done).toEqual(['harvest']);
    });
  });
});
