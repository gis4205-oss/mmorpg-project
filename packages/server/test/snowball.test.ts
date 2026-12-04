// 눈싸움 (shared/src/snowball.ts): 눈덩이를 들고 던지면 하나 쓰고, 바라보는 쪽 처음 닿은 사람이 맞음. 차단 사이는 안 맞고 안 보임
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  SNOWBALL_COOLDOWN_MS,
  addItem,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  type Inventory,
  type Slot,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type SnowThrownMessage,
} from '@mmo/shared';
import { bootTestServer } from './helpers.ts';

const PORT = 2649;
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

describe('눈싸움', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  /** 광장 (tileX, 19)에 왼쪽을 보고 선 사람, 눈덩이 n개 (툴바 0칸) */
  async function user(name: string, tileX: number, snowballs: number) {
    const u = await t.makeUser(name, { map: 'town', ...tileCenter({ tileX, tileY: 19 }) });
    let inventory = emptyInventory();
    if (snowballs) {
      const added = addItem(inventory, 'snowball', snowballs);
      if (added.ok) inventory = added.inventory;
    }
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
    return u;
  }

  async function join(token: string) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const s = {
      room,
      inv: [] as (Slot | null)[],
      notices: [] as string[],
      snow: [] as SnowThrownMessage[],
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => (s.inv = m.slots));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      for (const [i, slot] of m.slots ?? []) s.inv[i] = slot;
    });
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.snowball, (m: SnowThrownMessage) => s.snow.push(m));
    room.send(MESSAGE.inventory);
    await wait(400);
    return s;
  }

  it('던지면 하나 쓰고 앞사람이 맞음, 빨리 두 번은 한 번, 차단하면 지나감', async () => {
    const ua = await user('sb1', 27, 3);
    const ub = await user('sb2', 24, 0);
    const a = await join(ua.token);
    const b = await join(ub.token);

    a.room.send(MESSAGE.snowball, { slot: 0 });
    a.room.send(MESSAGE.snowball, { slot: 0 }); // 쿨다운 안: 버려짐
    await wait();
    expect(a.snow).toHaveLength(1);
    expect(a.snow[0]).toMatchObject({ session: a.room.sessionId, hit: b.room.sessionId });
    expect(b.snow.map((m) => m.hit)).toEqual([b.room.sessionId]);
    expect(countItem(a.inv as Inventory, 'snowball')).toBe(2);

    // 눈덩이가 없는 사람은 못 던짐
    b.room.send(MESSAGE.snowball, { slot: 0 });
    await wait();
    expect(b.notices.at(-1)).toContain('눈덩이를 들고');
    expect(a.snow).toHaveLength(1);

    // b가 a를 차단: 맞지 않고(지나감) b에게는 보이지 않음
    b.room.send(MESSAGE.block, { name: ua.character.name });
    await wait(SNOWBALL_COOLDOWN_MS);
    a.room.send(MESSAGE.snowball, { slot: 0 });
    await wait();
    expect(a.snow).toHaveLength(2);
    expect(a.snow[1]!.hit).toBeUndefined();
    expect(a.snow[1]!.toX).toBeLessThan(b.snow[0]!.toX);
    expect(b.snow).toHaveLength(1);
    expect(countItem(a.inv as Inventory, 'snowball')).toBe(1);

    // 누른 순간 바라본 쪽으로 (서버가 아직 왼쪽을 보고 있어도): 오른쪽은 아무도 없음
    b.room.send(MESSAGE.unblock, { name: ua.character.name });
    await wait(SNOWBALL_COOLDOWN_MS);
    a.room.send(MESSAGE.snowball, { slot: 0, facing: 'right' });
    await wait();
    expect(a.snow[2]!.hit).toBeUndefined();
    expect(a.snow[2]!.toX).toBeGreaterThan(a.snow[2]!.x);

    await a.room.leave();
    await b.room.leave();
  });
});
