// 캐릭터 옷: 잡화점에서 사기, 옷장에서 입기, 다른 사람에게 보이기, 저장 (docs/GAME_DATA.md 10장)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  START_GOLD,
  decodeOutfit,
  encodeOutfit,
  outfitFromLook,
  tileCenter,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type NoticeMessage,
  type WardrobeMessage,
} from '@mmo/shared';
import type { MapState } from '../src/rooms/MapRoom.ts';
import { WorldClock } from '../src/worldClock.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2623;
/** 잡화점 주인(18,11) 바로 아래 길 */
const AT_SHOP = { map: 'town', ...tileCenter({ tileX: 17, tileY: 12 }) };
const FAR = { map: 'town', ...tileCenter({ tileX: 30, tileY: 20 }) };

interface Session {
  room: Room;
  gold: number;
  wardrobe: WardrobeMessage | null;
  notices: NoticeMessage[];
}

describe('캐릭터 옷', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let n = 0;
  let req = 0;

  beforeAll(async () => {
    // 봄 1일
    t = await bootTestServer(PORT, {
      clock: new WorldClock(Date.now() - 60 * 5000),
      saveIntervalMs: 60_000,
    });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(u: Awaited<ReturnType<typeof t.makeUser>>): Promise<Session> {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const s: Session = { room: null!, gold: -1, wardrobe: null, notices: [] };
    const room = await sdk.joinOrCreate('town', {});
    s.room = room;
    room.onMessage(MESSAGE.clock, () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.onMessage(MESSAGE.wardrobe, (m: WardrobeMessage) => (s.wardrobe = m));
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => {
      if (m.gold !== undefined) s.gold = m.gold;
    });
    const ready = new Promise<void>((resolve) =>
      room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => {
        s.gold = m.gold;
        resolve();
      }),
    );
    room.send(MESSAGE.inventory);
    room.send(MESSAGE.wardrobe);
    await ready;
    await vi.waitFor(() => expect(s.wardrobe).not.toBeNull());
    return s;
  }

  const send = async (s: Session, type: string, msg: object = {}) => {
    s.room.send(type, msg);
    await new Promise((r) => setTimeout(r, 150));
  };
  const last = (s: Session) => s.notices.at(-1)?.text ?? '';
  const lookOf = (u: { account: { id: string } }) =>
    [...t.store.characters.values()].find((x) => x.accountId === u.account.id)!.look;
  const state = (s: Session) => s.room.state as unknown as MapState;

  it('처음 옷장은 외형 프리셋의 옷, 입은 옷도 프리셋', async () => {
    const u = await t.makeUser(`dress${++n}`, AT_SHOP);
    const s = await join(u);
    const o = outfitFromLook(lookOf(u));
    expect(s.wardrobe!.owned.sort()).toEqual(
      [`${o.bottom}_${o.bottomColor}`, `${o.top}_${o.topColor}`].sort(),
    );
    expect(s.wardrobe!.outfit).toBe(encodeOutfit(o));
    expect(state(s).players.get(s.room.sessionId)?.outfit).toBe(s.wardrobe!.outfit);
    await s.room.leave();
  });

  it('잡화점 가까이에서 이번 계절 옷만, 골드가 있으면 한 번만 삼', async () => {
    const u = await t.makeUser(`dress${++n}`, AT_SHOP);
    const s = await join(u);
    expect(s.gold).toBe(START_GOLD);
    await send(s, MESSAGE.outfitBuy, { req: `o${++req}`, itemId: 'tee_white' });
    expect(s.gold).toBe(START_GOLD - 300);
    expect(s.wardrobe!.owned).toContain('tee_white');
    // 같은 옷 다시, 여름 옷(봄에는 안 팖), 없는 옷
    await send(s, MESSAGE.outfitBuy, { req: `o${++req}`, itemId: 'tee_white' });
    expect(last(s)).toContain('이미');
    await send(s, MESSAGE.outfitBuy, { req: `o${++req}`, itemId: 'straw_straw' });
    expect(last(s)).toContain('이번 계절');
    await send(s, MESSAGE.outfitBuy, { req: `o${++req}`, itemId: 'cape_gold' });
    expect(last(s)).toContain('이번 계절');
    // 골드가 모자람 (꽃 화관 1,500G)
    await send(s, MESSAGE.outfitBuy, { req: `o${++req}`, itemId: 'flower_pink' });
    expect(last(s)).toContain('골드가 모자라요');
    expect(s.gold).toBe(START_GOLD - 300);
    // 저장: 골드 기록 합계 = 골드, 옷장도 저장
    const c = [...t.store.characters.values()].find((x) => x.accountId === u.account.id)!;
    await vi.waitFor(async () => {
      const eco = await t.store.loadEconomy(c.id);
      expect(eco.gold).toBe(START_GOLD - 300);
      expect(eco.wardrobe).toContain('tee_white');
      const logs = await t.store.goldLogs(c.id);
      expect(logs.reduce((sum, l) => sum + l.delta, 0)).toBe(eco.gold);
    });
    await s.room.leave();
  });

  it('잡화점에서 멀면 못 삼', async () => {
    const u = await t.makeUser(`dress${++n}`, FAR);
    const s = await join(u);
    await send(s, MESSAGE.outfitBuy, { req: `o${++req}`, itemId: 'tee_white' });
    expect(last(s)).toContain('잡화점 주인 가까이');
    expect(s.gold).toBe(START_GOLD);
    await s.room.leave();
  });

  it('옷장에 있는 옷만 입고, 다른 사람에게 보이며, 다시 들어와도 그대로', async () => {
    const u = await t.makeUser(`dress${++n}`, AT_SHOP);
    const other = await t.makeUser(`dress${++n}`, AT_SHOP);
    const s = await join(u);
    const o = await join(other);
    await send(s, MESSAGE.outfitBuy, { req: `o${++req}`, itemId: 'skirt_pink' });
    const base = outfitFromLook(lookOf(u));
    const want = {
      ...base,
      hair: 'bob' as const,
      hairColor: 'pink' as const,
      bottom: 'skirt' as const,
      bottomColor: 'pink' as const,
    };
    await send(s, MESSAGE.outfitWear, { outfit: encodeOutfit(want) });
    expect(s.wardrobe!.outfit).toBe(encodeOutfit(want));
    await vi.waitFor(() =>
      expect(state(o).players.get(s.room.sessionId)?.outfit).toBe(encodeOutfit(want)),
    );
    // 안 산 모자, 피부색 바꾸기, 깨진 문자열은 거절
    await send(s, MESSAGE.outfitWear, {
      outfit: encodeOutfit({ ...want, hat: 'cap', hatColor: 'green' }),
    });
    expect(last(s)).toContain('모자');
    await send(s, MESSAGE.outfitWear, {
      outfit: encodeOutfit({ ...want, skin: (want.skin + 1) % 4 }),
    });
    expect(last(s)).toContain('피부색');
    await send(s, MESSAGE.outfitWear, { outfit: 'x.y.z' });
    expect(last(s)).toContain('입을 수 없는');
    expect(decodeOutfit(state(s).players.get(s.room.sessionId)?.outfit)).toEqual(want);
    await s.room.leave();
    await o.room.leave();
    await new Promise((r) => setTimeout(r, 300));
    const again = await join(u);
    expect(again.wardrobe!.outfit).toBe(encodeOutfit(want));
    expect(state(again).players.get(again.room.sessionId)?.outfit).toBe(encodeOutfit(want));
    await again.room.leave();
  });
});
