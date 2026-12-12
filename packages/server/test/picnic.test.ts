// 계절 소풍 (shared picnic.ts): 소풍 날 11~15시 돗자리 2칸 안에서 요리를 하나 펼침 — 소풍마다 한 번,
// 요리·기력·도감 기록, 요리가 아니면 안 됨, 서로 다른 계절 넷이면 보리의 편지로 소풍 바구니 한 번,
// 둘레 주민이 좋아하는 도시락이면 그 주민 친밀도 더·다섯 다 펼치면 칭호, 마을이 펼친 수(picnicSpread)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  DAYS_PER_SEASON,
  MESSAGE,
  PICNIC_BASKET,
  PICNIC_BASKET_LETTER,
  PICNIC_DAY,
  PICNIC_ENERGY,
  PICNIC_FAV_POINTS,
  PICNIC_MAT,
  PICNIC_POINTS,
  PICNIC_SEATS,
  PICNIC_TITLE,
  SEASONS,
  emptyBag,
  emptyInventory,
  emptySkills,
  isDish,
  tileCenter,
  type Collection,
  type Inventory,
  type NoticeMessage,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import { PICNIC_BASKET_KEY } from '../src/rooms/features/picnic.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2670;
const DISH = 'pumpkin_soup';
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));
const NEAR = {
  map: 'town',
  ...tileCenter({ tileX: PICNIC_MAT.x + 1, tileY: PICNIC_MAT.y - 1 }),
};
const FAR = { map: 'town', ...tileCenter({ tileX: PICNIC_MAT.x - 8, tileY: PICNIC_MAT.y }) };

describe('계절 소풍', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60_000);

  beforeAll(async () => {
    // 다음 소풍 날(계절 10일) 낮 12시, 맑음
    while ((clock.today() % DAYS_PER_SEASON) + 1 !== PICNIC_DAY) clock.addDays(1);
    clock.setWeather('sunny');
    clock.setTime(12, 0);
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function seed(characterId: string, collection: Collection, items: [string, number][]) {
    const inventory: Inventory = emptyInventory();
    items.forEach(([itemId, quantity], i) => (inventory[i] = { itemId, quantity }));
    await t.store.saveEconomy(
      characterId,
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
        collection,
      },
      [],
    );
  }

  async function join(token: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const notices: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.send(MESSAGE.hello, {});
    await wait();
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const sim = () => [...server.sims.values()].find((s) => s.client.sessionId === room.sessionId)!;
    return { room, notices, sim, server };
  }

  it('돗자리 옆에서 요리를 펼침: 요리 하나·기력·기록, 소풍마다 한 번, 요리가 아니거나 멀면 안 됨', async () => {
    expect(isDish(DISH)).toBe(true);
    const u = await t.makeUser('pc1', NEAR);
    await seed(u.character.id, { found: {}, rewarded: 0, filled: true }, [
      ['wood', 3],
      [DISH, 2],
    ]);
    const s = await join(u.token);
    expect(s.server.state.picnicDay).toBe(true);
    // 접속 알림
    expect(s.notices.some((n) => n.includes('계절 소풍 중'))).toBe(true);
    // 요리가 아닌 칸
    s.room.send(MESSAGE.picnic, { slot: 0 });
    await vi.waitFor(() => expect(s.notices.some((n) => n.includes('요리를 들고'))).toBe(true));
    expect(s.sim().eco.inventory[0]).toEqual({ itemId: 'wood', quantity: 3 });
    const player = s.server.state.players.get(s.room.sessionId)!;
    player.energy = player.energyMax - 40;
    const before = player.energy;
    await wait(700);
    s.room.send(MESSAGE.picnic, { slot: 1 });
    await vi.waitFor(() =>
      expect(s.notices.some((n) => n.includes('돗자리에 펼쳤어요'))).toBe(true),
    );
    expect(s.sim().eco.inventory[1]).toEqual({ itemId: DISH, quantity: 1 });
    expect(player.energy).toBe(before + PICNIC_ENERGY);
    expect(s.sim().eco.collection?.picnic).toEqual({
      n: 1,
      day: clock.today(),
      seasons: [clock.time().season],
    });
    // 같은 소풍에 두 번은 안 됨
    await wait(700);
    s.room.send(MESSAGE.picnic, { slot: 1 });
    await vi.waitFor(() => expect(s.notices.some((n) => n.includes('벌써'))).toBe(true));
    expect(s.sim().eco.inventory[1]).toEqual({ itemId: DISH, quantity: 1 });
    await s.room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.picnic?.n).toBe(1);
      expect(eco.inventory[1]).toEqual({ itemId: DISH, quantity: 1 });
    });
    // 먼 곳
    const far = await t.makeUser('pc2', FAR);
    await seed(far.character.id, { found: {}, rewarded: 0, filled: true }, [[DISH, 1]]);
    const f = await join(far.token);
    f.room.send(MESSAGE.picnic, { slot: 0 });
    await vi.waitFor(() => expect(f.notices.some((n) => n.includes('가까이에서'))).toBe(true));
    expect(f.sim().eco.inventory[0]).toEqual({ itemId: DISH, quantity: 1 });
    await f.room.leave();
  });

  it('서로 다른 계절 넷째 소풍이면 보리의 편지로 소풍 바구니 한 번', async () => {
    const season = clock.time().season;
    const u = await t.makeUser('pc3', NEAR);
    await seed(
      u.character.id,
      {
        found: {},
        rewarded: 0,
        filled: true,
        picnic: { n: 3, day: clock.today() - 28, seasons: SEASONS.filter((x) => x !== season) },
      },
      [[DISH, 1]],
    );
    const s = await join(u.token);
    // 아침·잠 덤으로 최대보다 많은 기력은 깎이지 않음
    const player = s.server.state.players.get(s.room.sessionId)!;
    player.energy = player.energyMax + 20;
    s.room.send(MESSAGE.picnic, { slot: 0 });
    await vi.waitFor(() =>
      expect(s.notices.some((n) => n.includes('돗자리에 펼쳤어요'))).toBe(true),
    );
    expect(player.energy).toBe(player.energyMax + 20);
    await vi.waitFor(async () => {
      const mail = await t.store.listMail(u.character.id);
      expect(mail.filter((m) => m.itemId === PICNIC_BASKET)).toHaveLength(1);
    });
    const mail = await t.store.listMail(u.character.id);
    const letter = mail.find((m) => m.itemId === PICNIC_BASKET)!;
    expect(letter.fromName).toBe('빵집 보리');
    expect(letter.text).toBe(PICNIC_BASKET_LETTER);
    await vi.waitFor(() => expect(s.sim().eco.collection?.picnic?.basket).toBe(true));
    expect(await t.store.claimServerState(PICNIC_BASKET_KEY(u.character.id), true)).toBe(false);
    await s.room.leave();
  });

  it('둘레에 앉은 주민이 좋아하는 도시락이면 그 주민만 친밀도 더, 다섯 다 펼치면 칭호, 마을이 펼친 수 +1', async () => {
    const u = await t.makeUser('pc4', NEAR);
    await seed(
      u.character.id,
      {
        found: {},
        rewarded: 0,
        filled: true,
        picnic: {
          n: 4,
          day: clock.today() - 28,
          seasons: ['spring'],
          favs: ['solip', 'mulgyeol', 'morak', 'neoul'],
        },
      },
      [['apple_pie', 1]],
    );
    const s = await join(u.token);
    // 보리·모락을 돗자리 둘레 자리에 (주민 칸 = 칸 좌표)
    const placed: string[] = [];
    s.server.state.spawns.forEach((sp) => {
      if (sp.kind !== 'resident' || !['bori', 'morak'].includes(sp.item)) return;
      const seat = PICNIC_SEATS[sp.item]!;
      sp.x = seat.x;
      sp.y = seat.y;
      placed.push(sp.item);
    });
    expect(placed.sort()).toEqual(['bori', 'morak']);
    // 걸어오는 중(제자리 아님)이면 좋아하는 도시락 덤 없음 — 먼저 다른 사람으로 확인
    const w = await t.makeUser('pc5', NEAR);
    await seed(w.character.id, { found: {}, rewarded: 0, filled: true }, [['apple_pie', 1]]);
    const walker = await join(w.token);
    let boriSpawn: { x: number; y: number } | undefined;
    walker.server.state.spawns.forEach((sp) => {
      if (sp.kind === 'resident' && sp.item === 'bori') boriSpawn = sp;
    });
    boriSpawn!.x = PICNIC_SEATS.bori!.x - 1;
    const wb = walker.sim().eco.residents?.bori?.points ?? 0;
    walker.room.send(MESSAGE.picnic, { slot: 0 });
    await vi.waitFor(() =>
      expect(walker.notices.some((n) => n.includes('돗자리에 펼쳤어요'))).toBe(true),
    );
    expect((walker.sim().eco.residents?.bori?.points ?? 0) - wb).toBe(PICNIC_POINTS);
    expect(walker.sim().eco.collection?.picnic?.favs).toBeUndefined();
    await walker.room.leave();
    boriSpawn!.x = PICNIC_SEATS.bori!.x;
    const pts = (id: string) => s.sim().eco.residents?.[id]?.points ?? 0;
    const bori = pts('bori');
    const morak = pts('morak');
    const spread = s.server.state.picnicSpread;
    s.room.send(MESSAGE.picnic, { slot: 0 });
    await vi.waitFor(() => expect(s.notices.some((n) => n.includes('보리: "사과파이'))).toBe(true));
    expect(pts('bori') - bori).toBe(PICNIC_POINTS + PICNIC_FAV_POINTS);
    expect(pts('morak') - morak).toBe(PICNIC_POINTS);
    expect(s.sim().eco.collection?.picnic?.favs).toEqual([
      'solip',
      'mulgyeol',
      'bori',
      'morak',
      'neoul',
    ]);
    expect(s.server.state.players.get(s.room.sessionId)!.title).toBe(PICNIC_TITLE);
    expect(s.server.state.picnicSpread).toBe(spread + 1);
    await s.room.leave();
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.collection?.picnic?.favs).toHaveLength(5);
    });
  });
});
