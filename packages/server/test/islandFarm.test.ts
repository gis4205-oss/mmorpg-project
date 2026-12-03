// 주인별 농장 섬: 농장 룸이 주인의 섬 지도(확장 구역·물·충돌)를 씀, 기존 캐릭터는 classic
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  islandLayout,
  tileCenter,
  tileKey,
  type FriendsMessage,
  type UseToolMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { emptyEconomy } from '../src/store.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2642;
const SEED = 'abc12345';

describe('주인별 농장 섬', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let n = 0;
  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function enter(
    island: string | undefined,
    at: { tileX: number; tileY: number },
    farmLevel = 0,
  ) {
    const u = await t.makeUser(`isle${++n}`, { map: 'farm', ...tileCenter(at) });
    const c = t.store.characters.get(u.character.id)!;
    if (island) c.island = island;
    await t.store.saveEconomy(u.character.id, { ...emptyEconomy(), farmLevel }, []);
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('farm', { owner: u.account.id });
    room.onMessage('*', () => {});
    room.send(MESSAGE.inventory);
    await new Promise((r) => setTimeout(r, 300));
    return { u, room, state: () => t.colyseus.getRoomById(room.roomId)!.state as MapState };
  }

  it('룸 상태에 섬 시드, 기존 캐릭터는 classic', async () => {
    const a = await enter(undefined, { tileX: 9, tileY: 9 });
    expect(a.state().island).toBe('classic');
    await a.room.leave();
    const b = await enter(SEED, { tileX: 9, tileY: 9 });
    expect(b.state().island).toBe(SEED);
    await b.room.leave();
  });

  it('섬의 확장 구역을 넓혔으면 그 자리를 괭이로 갈 수 있음', async () => {
    const [ex, ey] = islandLayout(SEED).expansions[0];
    const { room, state } = await enter(SEED, { tileX: ex, tileY: ey }, 1);
    const target = { x: ex + 1, y: ey };
    room.send(MESSAGE.useTool, { slot: 0, ...target } satisfies UseToolMessage);
    await vi.waitFor(() => expect(state().tiles.get(tileKey(target.x, target.y))).toBeDefined());
    await room.leave();
  });

  it('친구 목록에 친구의 섬 시드', async () => {
    const owner = await t.makeUser(`isle${++n}`);
    t.store.characters.get(owner.character.id)!.island = SEED;
    const guest = await t.makeUser(`isle${++n}`);
    await t.store.addFriend(guest.character.id, owner.character.id);
    const sdk = new Client(t.url);
    sdk.auth.token = guest.token;
    const room = await sdk.joinOrCreate('town', {});
    let got: FriendsMessage | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.friends, (m: FriendsMessage) => (got = m));
    room.send(MESSAGE.hello, {});
    await new Promise((r) => setTimeout(r, 500));
    room.send(MESSAGE.friends);
    await vi.waitFor(() => expect(got?.friends[0]?.island).toBe(SEED));
    await room.leave();
  });
});
