// 함께 채집: 반짝이는 희귀 채집물(모두 자기 몫), 큰 나무(친 사람 모두 전리품)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  ITEMS,
  MESSAGE,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  mapInfo,
  tileCenter,
  type Inventory,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2625;
const forest = mapInfo('forest');
/** 숲 처음 위치 */
const HERE = { map: 'forest', ...tileCenter(forest.spawn) };

interface Session {
  room: Room;
  slots: Inventory;
  notices: NoticeMessage[];
  picked: string[];
  charId: string;
}

const wait = (ms = 230) => new Promise((r) => setTimeout(r, ms));

describe('함께 채집', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let n = 0;

  beforeAll(async () => {
    // 난수 0.99: 확률 전리품 없음, 자리는 목록 끝쪽
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000),
      saveIntervalMs: 60_000,
      rand: () => 0.99,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function user(items: [string, number][] = []) {
    const u = await t.makeUser(`spw${++n}`, HERE);
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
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
    const s: Session = { room: null!, slots: [], notices: [], picked: [], charId: u.character.id };
    const room = await sdk.joinOrCreate('forest', {});
    s.room = room;
    for (const type of [
      MESSAGE.clock,
      MESSAGE.gathered,
      MESSAGE.skills,
      MESSAGE.act,
      MESSAGE.wardrobe,
    ])
      room.onMessage(type, () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.spawnPicked, (m: { id: string }) => s.picked.push(m.id));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.slots[i] = slot;
    });
    const ready = new Promise<void>((resolve) =>
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.slots = m.slots;
        resolve();
      }),
    );
    room.send(MESSAGE.inventory);
    await ready;
    return s;
  }

  /** 서버의 함께 채집물을 내 발밑으로 옮김 (테스트용: 자리가 무작위라서) */
  function bring(s: Session, kind: 'rare' | 'dig' | 'giant' | 'critter') {
    const room = t.colyseus.getRoomById(s.room.roomId) as unknown as { state: MapState };
    let found = '';
    room.state.spawns.forEach((sp, id) => {
      if (!found && sp.kind === kind) {
        sp.x = forest.spawn.tileX;
        sp.y = forest.spawn.tileY - 1;
        found = id;
      }
    });
    return found;
  }

  const hit = async (s: Session, id: string, slot = 0) => {
    s.room.send(MESSAGE.spawnHit, { id, slot });
    await wait();
  };
  // 도감 기록 알림은 얻은 알림 뒤에 따로 옴 → 빼고 봄
  const last = (s: Session) =>
    s.notices.filter((n) => !n.text.startsWith('도감')).at(-1)?.text ?? '';

  it('숲에는 희귀 채집물 2개, 땅 파기 자리 3개, 다람쥐 2마리, 큰 나무 1그루가 있음', async () => {
    const a = await user();
    const state = a.room.state as unknown as MapState;
    await vi.waitFor(() => expect(state.spawns.size).toBe(8));
    const kinds: string[] = [];
    state.spawns.forEach((s) => kinds.push(s.kind));
    expect(kinds.sort()).toEqual([
      'critter',
      'critter',
      'dig',
      'dig',
      'dig',
      'giant',
      'rare',
      'rare',
    ]);
    await a.room.leave();
  });

  it('반짝이는 자리: 근처 사람은 각자 기본 보상, 같은 사람은 한 번만 (난수 0.99 → 희귀템 없음)', async () => {
    const a = await user();
    const b = await user();
    const id = bring(a, 'rare');
    await hit(a, id);
    expect(countItem(a.slots, 'wild_berry')).toBe(3);
    expect(countItem(a.slots, 'golden_mushroom')).toBe(0);
    expect(a.picked).toEqual([id]);
    expect(b.notices.some((x) => x.text.includes('반짝이는 자리를 찾았어요'))).toBe(true);
    await hit(b, id);
    expect(countItem(b.slots, 'wild_berry')).toBe(3);
    await hit(a, id);
    expect(last(a)).toContain('이미 주웠어요');
    expect(countItem(a.slots, 'wild_berry')).toBe(3);
    // 처음 주운 뒤에도 남아 있음 (2분)
    expect((a.room.state as unknown as MapState).spawns.has(id)).toBe(true);
    await a.room.leave();
    await b.room.leave();
  });

  it('모두 나갔다 다시 들어와도 같은 룸·같은 자리 (반짝이는 자리가 새로 생기지 않음)', async () => {
    const a = await user();
    const roomId = a.room.roomId;
    const before: string[] = [];
    (a.room.state as unknown as MapState).spawns.forEach((sp, id) => {
      if (sp.kind === 'rare' || sp.kind === 'dig' || sp.kind === 'giant')
        before.push(`${id}@${sp.x},${sp.y}`);
    });
    await a.room.leave();
    await wait(500);
    const b = await user();
    expect(b.room.roomId).toBe(roomId);
    const after: string[] = [];
    (b.room.state as unknown as MapState).spawns.forEach((sp, id) => {
      if (sp.kind === 'rare' || sp.kind === 'dig' || sp.kind === 'giant')
        after.push(`${id}@${sp.x},${sp.y}`);
    });
    expect(after.sort()).toEqual(before.sort());
    await b.room.leave();
  });

  it('땅 파기 자리: 괭이가 필요하고, 사람마다 한 번씩 흙 속 물건 (난수 0.99 → 표의 마지막 솔방울)', async () => {
    const a = await user([['hoe', 1]]);
    const b = await user([['hoe', 1]]);
    const id = bring(a, 'dig');
    await hit(a, id, 5); // 빈 칸
    expect(last(a)).toContain('괭이가 필요해요');
    await hit(a, id);
    expect(countItem(a.slots, 'pinecone')).toBe(2);
    expect(last(a)).toContain('땅을 팠어요: +2 솔방울');
    expect(a.picked).toEqual([id]);
    expect(b.notices.some((x) => x.text.includes('땅 파기 자리를 찾았어요'))).toBe(true);
    await hit(a, id);
    expect(last(a)).toContain('이미 팠어요');
    expect(countItem(a.slots, 'pinecone')).toBe(2);
    await hit(b, id);
    expect(countItem(b.slots, 'pinecone')).toBe(2);
    await a.room.leave();
    await b.room.leave();
  });

  it('친해지기: 좋아하는 먹이만, 하루 한 번 하트 +1, 하트 3에 선물', async () => {
    const a = await user([
      ['wild_berry', 3],
      ['stone', 1],
    ]);
    const id = bring(a, 'critter');
    const room = t.colyseus.getRoomById(a.room.roomId) as unknown as {
      sims: Map<string, { eco: { critters?: Record<string, { hearts: number; fedDay: number }> } }>;
    };
    const sim = room.sims.get(a.room.sessionId)!;
    // 싫어하는 것 → 그대로, 만난 것으로 기록
    await hit(a, id, 1);
    expect(last(a)).toContain('고개를 돌렸어요');
    expect(countItem(a.slots, 'stone')).toBe(1);
    expect(sim.eco.critters?.squirrel).toEqual({ hearts: 0, fedDay: -1 });
    // 좋아하는 산딸기 → 하트 1, 산딸기 하나 줄어듦
    await hit(a, id, 0);
    expect(last(a)).toContain('♥ 1/10');
    expect(countItem(a.slots, 'wild_berry')).toBe(2);
    // 같은 날 또 → 막힘
    await hit(a, id, 0);
    expect(last(a)).toContain('다람쥐끼리 하트를 같이 써서 하루 한 번');
    expect(countItem(a.slots, 'wild_berry')).toBe(2);
    // 다른 다람쥐에게 처음 줘도 → 하트를 같이 써서 막힘 (먹이 그대로)
    const state = (t.colyseus.getRoomById(a.room.roomId) as unknown as { state: MapState }).state;
    const first = state.spawns.get(id)!;
    let other = '';
    state.spawns.forEach((sp, sid) => {
      if (!other && sid !== id && sp.kind === 'critter' && sp.item === 'squirrel') other = sid;
    });
    expect(other).not.toBe('');
    const second = state.spawns.get(other)!;
    second.x = first.x;
    second.y = first.y;
    first.x += 4;
    await hit(a, other, 0);
    expect(last(a)).toContain('오늘은 벌써 다람쥐 한 마리에게 먹이를 줬어요');
    expect(countItem(a.slots, 'wild_berry')).toBe(2);
    second.x += 4;
    first.x -= 4;
    // 어제 먹이를 준 하트 2 → 오늘 3이 되면서 선물 (솔방울 5)
    sim.eco.critters!.squirrel = { hearts: 2, fedDay: -5 };
    await hit(a, id, 0);
    expect(countItem(a.slots, 'pinecone')).toBe(5);
    expect(a.notices.some((n) => n.text.includes('선물을 줬어요: 솔방울 ×5'))).toBe(true);
    await a.room.leave();
    // 나가면 저장됨
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(a.charId);
      expect(eco.critters?.squirrel?.hearts).toBe(3);
    });
  });

  it('친해지기: 가방이 가득해서 선물을 못 받으면 먹이를 주지 않음 (선물을 잃지 않게)', async () => {
    const fill = ITEMS.filter(
      (i) => i.kind === 'forage' && !['wild_berry', 'pinecone'].includes(i.id),
    )
      .slice(0, 23)
      .map((i): [string, number] => [i.id, 1]);
    const a = await user([['wild_berry', 3], ...fill]);
    const id = bring(a, 'critter');
    const room = t.colyseus.getRoomById(a.room.roomId) as unknown as {
      sims: Map<string, { eco: { critters?: Record<string, { hearts: number; fedDay: number }> } }>;
    };
    const sim = room.sims.get(a.room.sessionId)!;
    sim.eco.critters = { squirrel: { hearts: 2, fedDay: -5 } };
    await hit(a, id, 0);
    expect(last(a)).toContain('가방을 한 칸 비우고');
    expect(sim.eco.critters.squirrel).toEqual({ hearts: 2, fedDay: -5 });
    expect(countItem(a.slots, 'wild_berry')).toBe(3);
    await a.room.leave();
  });

  it('큰 나무: 도끼가 필요하고, 친 사람 모두 같은 전리품을 받음', async () => {
    const a = await user([['axe', 1]]);
    const b = await user([['axe', 1]]);
    const c = await user([['axe', 1]]); // 치지 않은 사람
    const id = bring(a, 'giant');
    const room = t.colyseus.getRoomById(a.room.roomId) as unknown as {
      giant: { hp: number; hitBy: Set<string> };
      state: MapState;
    };
    // 도끼 없이 (빈 칸)
    await hit(a, id, 5);
    expect(last(a)).toContain('도끼가 필요해요');
    await hit(a, id);
    await hit(b, id);
    // 둘 다 친 것으로 기록 (체력은 1초마다 2씩 회복해서 한 대씩은 금방 메워짐 → 체력 대신 친 사람으로 확인)
    expect(room.giant.hitBy.size).toBe(2);
    // 거의 다 친 것으로 만들고 마지막 한 번
    room.giant.hp = 1;
    await hit(b, id);
    for (const s of [a, b]) {
      expect(countItem(s.slots, 'wood')).toBe(12);
      expect(countItem(s.slots, 'old_wood')).toBe(3);
      expect(last(s)).toContain('함께 친 2명');
    }
    expect(countItem(c.slots, 'wood')).toBe(0);
    expect(last(c)).toContain('내일 아침');
    expect(room.state.spawns.has(id)).toBe(false);
    for (const s of [a, b, c]) await s.room.leave();
  });
});
