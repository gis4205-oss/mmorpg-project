// 가게 주인 심부름 이야기 (shared keeperStories.ts): 가게에서 맡기 → 주민에게 말 걸면 대답 → 가게로 돌아와 마치기
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  STORY_POINTS,
  STORY_TITLE,
  KEEPER_STORIES,
  type ResidentBonds,
  TALK_POINTS,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  requestDay,
  storyOfKeeper,
  tileCenter,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type ResidentsMessage,
  type ResidentTalkMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { atKeeper, bootTestServer } from './helpers.ts';

const PORT = 2664;
const town = mapInfo('town');
const story = storyOfKeeper('produce')!;

describe('가게 주인 심부름 이야기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  // 낮 (주민이 모두 마을에 있게)
  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(token: string, map: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate(map, {});
    const s = {
      room,
      slots: [] as Inventory,
      talk: [] as ResidentTalkMessage[],
      notices: [] as string[],
      bonds: null as ResidentsMessage | null,
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => s.talk.push(m));
    room.onMessage(MESSAGE.residents, (m: ResidentsMessage) => (s.bonds = m));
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
    room.send(MESSAGE.residents);
    await vi.waitFor(() => expect(s.bonds).not.toBeNull());
    return s;
  }
  const errand = (s: { room: Room }, op: 'take' | 'finish', keeper = 'produce') =>
    s.room.send(MESSAGE.errand, { req: `e${Math.random()}`, keeper, op });
  const mine = (s: { bonds: ResidentsMessage | null }) =>
    s.bonds?.bonds[story.resident]?.errands?.produce;

  /** 마을에서 그 주민을 내 발밑 옆으로 옮겨 말 걸기 */
  async function talkTo(s: Awaited<ReturnType<typeof join>>, resident: string) {
    const server = t.colyseus.getRoomById(s.room.roomId) as unknown as { state: MapState };
    let spawnId = '';
    server.state.spawns.forEach((sp, id) => {
      if (sp.kind === 'resident' && sp.item === resident) {
        spawnId = id;
        sp.x = town.spawn.tileX;
        sp.y = town.spawn.tileY - 1;
      }
    });
    expect(spawnId).not.toBe('');
    const n = s.talk.length;
    s.room.send(MESSAGE.spawnHit, { id: spawnId, slot: 0 });
    await vi.waitFor(() => expect(s.talk.length).toBe(n + 1));
    return s.talk[n]!.text;
  }

  it('맡기 → 주민 대답 → 마치면 친밀도 +20, 그날은 다음 장 없음, 장마다 하트 조건', async () => {
    const u = await t.makeUser('ks1', atKeeper('produce'));
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: emptyInventory(),
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    const shop = await join(u.token, 'shops');
    // 아직 맡지 않았으면 마칠 수 없음
    errand(shop, 'finish');
    await new Promise((r) => setTimeout(r, 200));
    expect(mine(shop)).toBeUndefined();
    errand(shop, 'take');
    await vi.waitFor(() => expect(mine(shop)).toEqual({ ch: 0, step: 'deliver', day: -1 }));
    expect(shop.notices.some((n) => n.includes(story.chapters[0].carry))).toBe(true);
    // 다른 가게 앞에서는 못 맡음
    errand(shop, 'take', 'fish');
    await vi.waitFor(() => expect(shop.notices.some((n) => n.includes('낚시 가게'))).toBe(true));
    expect(shop.bonds?.bonds.mulgyeol?.errands).toBeUndefined();
    // 주민에게 가기 전엔 마칠 수 없음
    errand(shop, 'finish');
    await new Promise((r) => setTimeout(r, 200));
    expect(mine(shop)?.step).toBe('deliver');
    await shop.room.leave();

    // 마을: 솔잎에게 말을 걸면 그 장의 대답 (평소 말 대신), 친밀도는 평소처럼 하루 한 번
    t.moveTo(u, 'town', tileCenter(town.spawn));
    const tw = await join(u.token, 'town');
    expect(await talkTo(tw, story.resident)).toContain(story.chapters[0].reply);
    await vi.waitFor(() => expect(mine(tw)?.step).toBe('return'));
    expect(tw.bonds?.bonds[story.resident]?.points).toBe(TALK_POINTS);
    // 다시 말을 걸면 평소 말
    await new Promise((r) => setTimeout(r, 300));
    expect(await talkTo(tw, story.resident)).not.toContain(story.chapters[0].reply);
    await tw.room.leave();

    // 가게로 돌아와 마치기: 친밀도 +20, 오늘은 다음 장을 맡지 않음
    t.moveTo(u, 'shops', atKeeper('produce'));
    const back = await join(u.token, 'shops');
    expect(mine(back)?.step).toBe('return');
    errand(back, 'finish');
    const today = requestDay(Date.now());
    await vi.waitFor(() => expect(mine(back)).toEqual({ ch: 1, day: today }));
    expect(back.bonds?.bonds[story.resident]?.points).toBe(TALK_POINTS + STORY_POINTS);
    errand(back, 'take');
    await new Promise((r) => setTimeout(r, 200));
    expect(mine(back)).toEqual({ ch: 1, day: today });
    await back.room.leave();
    // 저장됨
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(u.character.id);
      expect(eco.residents?.[story.resident]?.errands?.produce).toEqual({ ch: 1, day: today });
    });

    // 다음 날이어도 둘째 장은 하트 1부터 (지금 30점)
    const eco = await t.store.loadEconomy(u.character.id);
    eco.residents![story.resident]!.errands!.produce = { ch: 1, day: today - 1 };
    await t.store.saveEconomy(u.character.id, eco, [], true);
    t.moveTo(u, 'shops', atKeeper('produce'));
    const next = await join(u.token, 'shops');
    errand(next, 'take');
    await new Promise((r) => setTimeout(r, 200));
    expect(mine(next)?.step).toBeUndefined();
    await next.room.leave();
  });

  it('마지막 장을 마치면 작은 선물 (가방이 가득하면 마치지 않음), 다 마친 이야기는 다시 맡지 않음', async () => {
    const u = await t.makeUser('ks2', atKeeper('produce'));
    const full = emptyInventory().map(() => ({ itemId: 'wood', quantity: 99 }));
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: full,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: { ...emptyBag(), size: full.length },
        // 다른 다섯 이야기는 다 마침 → 이것까지 마치면 칭호
        residents: {
          ...Object.fromEntries(
            KEEPER_STORIES.filter((o) => o.resident !== story.resident).map((o) => [
              o.resident,
              {
                points: 0,
                talkDay: -1,
                gifted: 0,
                errands: Object.fromEntries(
                  KEEPER_STORIES.filter((x) => x.resident === o.resident).map((x) => [
                    x.keeper,
                    { ch: 3, day: 1 },
                  ]),
                ),
              },
            ]),
          ),
          [story.resident]: {
            points: 250,
            talkDay: -1,
            gifted: 2,
            errands: { produce: { ch: 2, step: 'return', day: requestDay(Date.now()) - 1 } },
          },
        } as ResidentBonds,
      },
      [],
    );
    const s = await join(u.token, 'shops');
    const title = () =>
      (
        t.colyseus.getRoomById(s.room.roomId) as unknown as {
          state: { players: Map<string, { title: string }> };
        }
      ).state.players.get(s.room.sessionId)?.title;
    expect(title()).toBe('');
    errand(s, 'finish');
    await vi.waitFor(() => expect(s.notices.some((n) => n.includes('가방을 비우고'))).toBe(true));
    expect(mine(s)?.step).toBe('return');
    // 한 칸 비우고 다시
    const server = t.colyseus.getRoomById(s.room.roomId) as unknown as {
      sims: Map<string, { eco: { inventory: Inventory } }>;
    };
    const sim = [...server.sims.values()][0]!;
    sim.eco.inventory = sim.eco.inventory.map((slot, i) => (i === 0 ? null : slot));
    errand(s, 'finish');
    await vi.waitFor(() => expect(countItem(s.slots, story.gift.itemId)).toBe(story.gift.quantity));
    await vi.waitFor(() => expect(mine(s)?.ch).toBe(3));
    expect(s.notices.some((n) => n.includes(`"${story.title}" 이야기를 마쳤어요`))).toBe(true);
    // 여섯 이야기를 다 마쳤으니 칭호
    await vi.waitFor(() => expect(title()).toBe(STORY_TITLE));
    errand(s, 'take');
    await new Promise((r) => setTimeout(r, 200));
    expect(mine(s)?.step).toBeUndefined();
    await s.room.leave();
  });
});
