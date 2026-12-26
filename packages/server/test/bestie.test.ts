// 단짝 이웃 (server features/bestie.ts, shared residentPal.ts)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  PAL_TITLE,
  PAL_WALK_LOST,
  PAL_WALK_MS,
  RESIDENT_PALS,
  countAny,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type NoticeMessage,
  type PalProgress,
  type PalSceneEndMessage,
  type PalSceneMessage,
  type ResidentBonds,
  type ResidentTalkMessage,
  type Slot,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import type { RoomCore } from '../src/rooms/MapRoom.ts';
import type { Spawn } from '../src/rooms/schema.ts';
import { talkResident } from '../src/rooms/features/residents.ts';
import { wanderCritters } from '../src/rooms/features/spawns.ts';
import {
  cancelPalWalk,
  palWalking,
  tickPalLight,
  tickPalWalks,
} from '../src/rooms/features/bestie.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2753;
const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));

describe('단짝 이웃', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let clock: WorldClock;
  let n = 0;

  beforeAll(async () => {
    clock = new WorldClock(Date.now() - 60 * 5000);
    clock.setTime(13, 0);
    clock.setWeather('sunny');
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  /** 하트 5·고르기 대화 다섯·이야기 첫 장까지 마친 주민 */
  const ready = (pal?: PalProgress) => ({
    points: 500,
    talkDay: 0,
    gifted: 5,
    chats: [1, 2, 3, 4, 5],
    tale: { n: 9, f: 2 as const, g: 1 as const, day: 0 },
    ...(pal ? { pal } : {}),
  });

  async function join(
    residents: ResidentBonds,
    items: Slot[] = [],
    map: 'town' | 'beach' = 'town',
  ) {
    const at = tileCenter({ tileX: 12, tileY: 18 });
    const u = await t.makeUser(`pal${++n}`, { map, ...at });
    const inventory = emptyInventory();
    items.forEach((s, i) => (inventory[i] = s));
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
        residents,
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, {});
    const notices: string[] = [];
    const talk: ResidentTalkMessage[] = [];
    const scenes: PalSceneMessage[] = [];
    const ends: PalSceneEndMessage[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m.text));
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => talk.push(m));
    room.onMessage(MESSAGE.palScene, (m: PalSceneMessage) => scenes.push(m));
    room.onMessage(MESSAGE.palSceneEnd, (m: PalSceneEndMessage) => ends.push(m));
    await wait(150);
    const server = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const me = server.state.players.get(room.sessionId)!;
    const sim = server.sims.get(room.sessionId)!;
    /** 말 걸기 (일과 때문에 다른 맵에 있어도 말만) */
    const say = async (residentId: string, slot = -1) => {
      const r = resident(server, residentId);
      talkResident(
        server,
        sim,
        r?.id ?? 'none',
        (r?.s ?? { kind: 'resident', item: residentId, x: 0, y: 0 }) as Spawn,
        slot,
      );
      await wait();
    };
    /** 마지막에 받은 질문의 번호 */
    const q = () => sim.openChat?.q;
    const choose = async (residentId: string, choice: number, at = q()) => {
      room.send(MESSAGE.residentChoice, { residentId, heart: 0, choice, q: at });
      await wait();
    };
    const pal = (residentId: string) => sim.eco.residents?.[residentId]?.pal;
    return { u, room, notices, talk, scenes, ends, me, sim, server, say, choose, pal, q };
  }

  function resident(server: RoomCore, residentId: string) {
    let found: { id: string; s: { x: number; y: number } } | undefined;
    server.state.spawns.forEach((s, id) => {
      if (s.kind === 'resident' && s.item === residentId) found = { id, s };
    });
    return found;
  }

  /** 남은 이야기가 먼저라, 함께 걷자고 물을 때까지 말을 걸음 */
  async function untilAsk(s: Awaited<ReturnType<typeof join>>) {
    for (let i = 0; i < 6; i++) {
      await s.say('solip');
      if (s.talk.at(-1)?.chat) return;
    }
  }

  /** 다음 게임 날 그 시각으로 */
  async function nextDay(hour: number) {
    clock.addDays(1);
    clock.setTime(hour, 0);
    clock.setWeather('sunny');
    await wait(60);
  }

  it('보리: 약속 → 작물 보여 주기 → 밤에 반죽 덮기 → 아침의 약속의 하루, 하루에 한 걸음', async () => {
    clock.setTime(13, 0);
    const s = await join({ bori: ready() }, [
      { itemId: 'potato_star', quantity: 2 },
      { itemId: 'wood', quantity: 1 },
    ]);
    const def = RESIDENT_PALS.bori!;
    await s.say('bori');
    expect(s.talk.at(-1)!.text).toContain(def.promise);
    expect(s.pal('bori')).toEqual({ n: 1, day: clock.today() });
    expect(s.notices.some((x) => x.includes('보리와의 약속 (1/4)'))).toBe(true);

    // 같은 날에는 더 나아가지 않음
    await s.say('bori', 0);
    expect(s.pal('bori')!.n).toBe(1);

    await nextDay(12);
    // 작물이 아닌 것을 들면 묻지 않음
    await s.say('bori', 1);
    expect(s.talk.at(-1)!.chat).toBeUndefined();
    await s.say('bori', 0);
    expect(s.talk.at(-1)!.chat).toMatchObject({ residentId: 'bori', heart: 0 });
    // 다른 걸 가져올게요: 그대로
    await s.choose('bori', 1);
    expect([s.pal('bori')!.n, countAny(s.sim.eco.inventory, 'potato')]).toEqual([1, 2]);
    // 닫힌 대화에 대답만 보내면 무시
    await s.choose('bori', 0);
    expect(s.pal('bori')!.n).toBe(1);
    // 묻는 사이 그 칸이 바뀌면 받지 않음
    await s.say('bori', 0);
    const kept = s.sim.eco.inventory[0]!;
    s.sim.eco.inventory[0] = { itemId: 'wood', quantity: 1 };
    await s.choose('bori', 0);
    expect(s.pal('bori')!.n).toBe(1);
    s.sim.eco.inventory[0] = kept;
    // 감자를 보여 준 뒤 옥수수를 또 보여 줬으면, 앞 질문의 늦은 대답으로 옥수수가 나가지 않음
    await s.say('bori', 0);
    const first = s.talk.at(-1)!.chat!.q;
    s.sim.eco.inventory[2] = { itemId: 'corn', quantity: 1 };
    await s.say('bori', 2);
    expect(s.talk.at(-1)!.chat!.q).not.toBe(first);
    await s.choose('bori', 0, first);
    expect([s.pal('bori')!.n, countAny(s.sim.eco.inventory, 'corn')]).toEqual([1, 1]);
    await s.say('bori', 0);
    await s.choose('bori', 0);
    expect(s.pal('bori')).toEqual({ n: 2, day: clock.today(), pick: 'potato' });
    expect(countAny(s.sim.eco.inventory, 'potato')).toBe(1);
    expect(s.talk.at(-1)!.text).toContain('감자빵');

    // 다음 날 낮에는 아직, 밤에 들르면
    await nextDay(12);
    await s.say('bori');
    expect(s.pal('bori')!.n).toBe(2);
    clock.setTime(22, 0);
    await s.say('bori');
    expect(s.pal('bori')!.n).toBe(3);

    // 다음 날 아침: 약속의 하루
    await nextDay(7);
    await s.say('bori');
    const scene = s.scenes.at(-1)!;
    expect(scene).toMatchObject({ residentId: 'bori', place: def.scene.place, pick: 'potato' });
    expect(scene.options).toHaveLength(3);
    expect(scene.lines.join()).toContain('감자');
    // 고르기 전에는 아무것도 저장하지 않음 — 다시 말을 걸면 다시 엶
    expect(s.pal('bori')!.n).toBe(3);
    await s.say('bori');
    expect(s.scenes).toHaveLength(2);
    await s.choose('bori', 7);
    expect(s.pal('bori')!.n).toBe(3);
    await s.choose('bori', 1);
    expect(s.ends.at(-1)!.lines[0]).toBe(def.scene.options[1].reply);
    expect(s.pal('bori')).toEqual({ n: 4, day: clock.today(), pick: 'potato', c: 1, g: 1 });
    expect(countAny(s.sim.eco.inventory, 'pal_mold')).toBe(1);
    expect(s.notices.some((x) => x.includes('보리와 단짝 이웃이 됐어요!'))).toBe(true);
    expect(s.me.title === PAL_TITLE || s.notices.some((x) => x.includes(PAL_TITLE))).toBe(true);
    // 두 번 보내도 하나
    await s.choose('bori', 1);
    expect(countAny(s.sim.eco.inventory, 'pal_mold')).toBe(1);

    // 저장
    const id = s.sim.characterId;
    await s.room.leave();
    await wait(400);
    const eco = await t.store.loadEconomy(id);
    expect(eco.residents?.bori?.pal).toMatchObject({ n: 4, pick: 'potato', c: 1, g: 1 });
  });

  it('재료 가져다주기와 고르기 (물결), 준비 물건은 선물로 묻지 않음', async () => {
    await nextDay(12);
    const day = clock.today();
    const s = await join({ mulgyeol: ready({ n: 1, day: day - 1 }) }, [
      { itemId: 'wood', quantity: 2 },
    ]);
    const asks: unknown[] = [];
    s.room.onMessage(MESSAGE.residentGiftAsk, (m) => asks.push(m));
    await s.say('mulgyeol', 0);
    expect(s.pal('mulgyeol')!.n).toBe(1);
    expect(asks).toHaveLength(0);
    s.sim.eco.inventory[0] = { itemId: 'wood', quantity: 5 };
    await s.say('mulgyeol', 0);
    expect(s.pal('mulgyeol')!.n).toBe(2);
    expect(countAny(s.sim.eco.inventory, 'wood')).toBe(2);
    // 받자마자 남은 나무를 선물할지 묻지 않음
    expect(asks).toHaveLength(0);
    await nextDay(12);
    await s.say('mulgyeol');
    expect(s.talk.at(-1)!.chat?.options).toHaveLength(3);
    await s.choose('mulgyeol', 2);
    expect(s.pal('mulgyeol')).toMatchObject({ n: 3, pick: '2' });
    await s.room.leave();
  });

  it('가방이 가득하면 단짝은 되고, 물건은 비운 뒤 다시 말을 걸면', async () => {
    await nextDay(22);
    const day = clock.today();
    const s = await join({ morak: ready({ n: 3, day: day - 1, pick: 'seaweed_soup' }) });
    for (let i = 0; i < s.sim.eco.inventory.length; i++)
      s.sim.eco.inventory[i] = { itemId: 'old_boot', quantity: 999 };
    await s.say('morak');
    await s.choose('morak', 0);
    expect(s.pal('morak')!.n).toBe(4);
    expect(s.pal('morak')!.g).toBeUndefined();
    s.sim.eco.inventory[3] = null;
    await s.say('morak');
    expect(s.talk.at(-1)!.text).toContain(RESIDENT_PALS.morak!.giftLine);
    expect(s.pal('morak')!.g).toBe(1);
    expect(countAny(s.sim.eco.inventory, 'pal_bowl')).toBe(1);
    // 사흘 뒤 단짝의 말, 다음 말은 또 사흘 뒤
    await nextDay(12);
    await nextDay(12);
    await nextDay(12);
    await s.say('morak');
    expect(s.talk.at(-1)!.text).toContain(RESIDENT_PALS.morak!.talks[0]);
    expect(s.pal('morak')).toMatchObject({ said: clock.today(), i: 1 });
    await s.room.leave();
  });

  it('너울: 해 진 뒤 바닷가에 있으면 등대 불빛을 봄', async () => {
    await nextDay(12);
    const day = clock.today();
    const s = await join({ neoul: ready({ n: 1, day }) }, [], 'beach');
    s.sim.helloed = true;
    tickPalLight(s.server);
    expect(s.pal('neoul')!.seen).toBeUndefined();
    clock.setTime(22, 0);
    tickPalLight(s.server);
    expect(s.pal('neoul')).toEqual({ n: 1, day, seen: 1 });
    await wait();
    expect(s.notices.some((x) => x.includes('등대 불빛'))).toBe(true);
    await s.room.leave();
  });

  it('귀띔만 되풀이되는 날에도 함께 걷기를 묻고(실제 날짜의 홀짝), 떠나는 중의 대답은 받지 않음', async () => {
    await nextDay(13);
    const day = clock.today();
    const real = Date.now;
    for (const shift of [0, 86_400_000]) {
      const s = await join({ solip: ready({ n: 4, day, c: 0, g: 1, pick: 'reed' }) });
      let asked = false;
      for (let i = 0; i < 6 && !asked; i++) {
        const spy = vi.spyOn(Date, 'now').mockImplementation(() => real() + shift);
        const r = resident(s.server, 'solip')!;
        talkResident(s.server, s.sim, r.id, r.s as Spawn, -1);
        spy.mockRestore();
        await wait(60);
        asked = !!s.talk.at(-1)?.chat;
      }
      expect(asked, `${shift}`).toBe(true);
      // 저장을 기다리며 떠나는 중: 열린 질문은 버리고 뒤늦은 대답도 무시
      const q = s.q();
      const open = s.sim.openChat;
      cancelPalWalk(s.server, s.sim);
      expect(s.sim.openChat).toBeNull();
      s.sim.openChat = open;
      await s.choose('solip', 0, q);
      expect(palWalking(s.server, 'solip')).toBe(false);
      expect(s.pal('solip')!.walk).toBeUndefined();
      await s.room.leave();
    }
  });

  it('함께 걷기: 묻고, 곁을 따라오고, 시간이 되면 인사 (하루 한 번)', async () => {
    await nextDay(13);
    const day = clock.today();
    const pal: PalProgress = { n: 4, day, c: 0, g: 1, pick: 'reed' };
    const s = await join({ solip: ready(pal) });
    const other = await join({ solip: ready(pal) });
    const def = RESIDENT_PALS.solip!;
    const r = resident(s.server, 'solip')!;
    const stand = (x: number, y: number) => Object.assign(s.me, tileCenter({ tileX: x, tileY: y }));
    stand(r.s.x, r.s.y);
    Object.assign(other.me, { x: s.me.x, y: s.me.y });

    // 다음에요: 게임 한 시간은 다시 묻지 않음
    await untilAsk(s);
    expect(s.talk.at(-1)!.text).toContain(def.walk.ask);
    await s.choose('solip', 1);
    expect(s.talk.at(-1)!.text).toContain(def.walk.no);
    await s.say('solip');
    expect(s.talk.at(-1)!.chat).toBeUndefined();
    expect(palWalking(s.server, 'solip')).toBe(false);

    // 다른 사람이 걷기 시작하면 그 사람 곁을 따라옴
    await untilAsk(other);
    await other.choose('solip', 0);
    expect(other.talk.at(-1)!.text).toContain(def.walk.yes);
    expect(other.pal('solip')!.walk).toBe(day);
    expect(palWalking(s.server, 'solip')).toBe(true);
    const goal = { x: r.s.x + 6, y: r.s.y };
    Object.assign(other.me, tileCenter({ tileX: goal.x, tileY: goal.y }));
    const t0 = Date.now();
    for (let i = 0; i < 20; i++) {
      wanderCritters(s.server);
      tickPalWalks(s.server, t0);
    }
    expect(Math.abs(r.s.x - goal.x) + Math.abs(r.s.y - goal.y)).toBeLessThanOrEqual(2);
    tickPalWalks(s.server, t0 + PAL_WALK_MS / 2);
    await wait();
    expect(other.talk.at(-1)!.text).toContain(def.walk.mids[0]);
    tickPalWalks(s.server, t0 + PAL_WALK_MS + 1000);
    await wait();
    expect(other.talk.at(-1)!.text).toContain(def.walk.end);
    expect(palWalking(s.server, 'solip')).toBe(false);
    await other.say('solip');
    expect(other.talk.at(-1)!.chat).toBeUndefined();

    // 멀어지면 헤어짐, 맵을 떠나도 풀림
    await nextDay(13);
    for (const how of ['far', 'leave'] as const) {
      const who = how === 'far' ? s : other;
      const at = resident(who.server, 'solip')!;
      Object.assign(who.me, tileCenter({ tileX: at.s.x, tileY: at.s.y }));
      await untilAsk(who);
      await who.choose('solip', 0);
      expect(palWalking(who.server, 'solip')).toBe(true);
      if (how === 'far') {
        Object.assign(who.me, tileCenter({ tileX: at.s.x + PAL_WALK_LOST + 5, tileY: at.s.y }));
        tickPalWalks(who.server);
      } else {
        await who.room.leave();
        await wait(300);
      }
      expect(palWalking(s.server, 'solip')).toBe(false);
    }
    await s.room.leave();
  });
});
