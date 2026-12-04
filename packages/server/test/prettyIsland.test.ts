// 이번 주 예쁜 섬·섬 여행 수첩: 손님이 남의 섬에 들어오면 기록, 게시판 순위, 지난주 1등 편지 (한 번만)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  PRETTY_PRIZE,
  stampRewards,
  tileCenter,
  VISIT_MIN_XP,
  VISIT_GIFT,
  weekKey,
  weekStart,
  type PrettyIslandsMessage,
} from '@mmo/shared';
import { bootTestServer } from './helpers.ts';

const PORT = 2647;
const WEEK = 7 * 24 * 60 * 60_000;

describe('주 계산', () => {
  it('KST 월요일 0시가 주의 시작', () => {
    // 2026-12-03(목) 12:00 KST
    const thu = Date.UTC(2026, 11, 3, 3);
    expect(weekKey(thu)).toBe('2026-11-30');
    expect(new Date(weekStart(thu)).toISOString()).toBe('2026-11-29T15:00:00.000Z');
    // 일요일 23:59 KST는 지난주, 월요일 0시는 이번 주
    expect(weekKey(Date.UTC(2026, 10, 29, 14, 59))).toBe('2026-11-23');
    expect(weekKey(Date.UTC(2026, 10, 29, 15, 0))).toBe('2026-11-30');
    expect(stampRewards(9, 10)).toEqual([{ stamps: 10, gold: 500 }]);
    expect(stampRewards(10, 10)).toEqual([]);
  });
});

describe('예쁜 섬 (서버)', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let n = 0;
  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  type User = Awaited<ReturnType<typeof t.makeUser>>;
  async function join(u: User, map: string, options: Record<string, unknown> = {}) {
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate(map, options);
    let pretty: PrettyIslandsMessage | null = null;
    const notices: string[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.prettyIslands, (m: PrettyIslandsMessage) => (pretty = m));
    room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
    room.send(MESSAGE.hello, {});
    await new Promise((r) => setTimeout(r, 300));
    return { room, notices, pretty: () => pretty as PrettyIslandsMessage | null };
  }
  const farm = () => ({ map: 'farm', ...tileCenter({ tileX: 9, tileY: 9 }) });
  /** 손님으로 세려면 숙련도 XP가 조금 있어야 함 (VISIT_MIN_XP) */
  async function skilled(u: User, gold?: number) {
    const eco = await t.store.loadEconomy(u.character.id);
    eco.inventoryReady = true;
    eco.skills = { ...eco.skills, farming: VISIT_MIN_XP };
    if (gold !== undefined) eco.gold = gold;
    await t.store.saveEconomy(u.character.id, eco, []);
  }

  // 정산은 이 주에 누가 처음 들어올 때 한 번 → 다른 테스트보다 먼저
  it('지난주 1등에게 편지로 골드, 한 번만', async () => {
    const owner = await t.makeUser(`pr${++n}`);
    const viewer = await t.makeUser(`pr${++n}`);
    const lastWeek = weekKey(Date.now() - WEEK);
    for (let i = 0; i < 3; i++) {
      const v = await t.makeUser(`pr${++n}`);
      await t.store.recordIslandVisit(v.character.id, owner.character.id, lastWeek);
    }
    const s = await join(viewer, 'town');
    s.room.send(MESSAGE.prettyIslands);
    await vi.waitFor(() => expect(s.pretty()?.last?.name).toBe(owner.character.name));
    expect(s.pretty()!.last!.visitors).toBe(3);
    const mail = await t.store.listMail(owner.character.id);
    expect(mail.filter((m) => m.gold === PRETTY_PRIZE)).toHaveLength(1);
    s.room.send(MESSAGE.prettyIslands);
    await new Promise((r) => setTimeout(r, 300));
    expect(
      (await t.store.listMail(owner.character.id)).filter((m) => m.gold === PRETTY_PRIZE),
    ).toHaveLength(1);
    await s.room.leave();
  });

  it('친구가 내 섬에 오면 이번 주 순위에 오르고, 손님 도장이 하나', async () => {
    const owner = await t.makeUser(`pr${++n}`);
    const guest = await t.makeUser(`pr${++n}`, farm());
    await skilled(owner);
    await skilled(guest);
    await t.store.addFriend(owner.character.id, guest.character.id);
    const o = await join(owner, 'town');
    const visit = await join(guest, 'farm', { owner: owner.account.id });
    await vi.waitFor(() =>
      expect(visit.notices.some((x) => x.includes('섬 여행 수첩') && x.includes('1곳째'))).toBe(
        true,
      ),
    );
    await visit.room.leave();
    // 다시 와도 한 번만
    const again = await join(guest, 'farm', { owner: owner.account.id });
    await new Promise((r) => setTimeout(r, 300));
    expect(again.notices.some((x) => x.includes('섬 여행 수첩'))).toBe(false);
    await again.room.leave();
    // 처음 온 손님의 방문 기념품: 주인 우편함에 들꽃 한 송이 (두 번째 방문은 없음)
    const gifts = (await t.store.listMail(owner.character.id)).filter(
      (m) => m.itemId === VISIT_GIFT.itemId,
    );
    expect(gifts).toHaveLength(1);
    expect(gifts[0]!.fromName).toBe(guest.character.name);
    const g = await join(guest, 'town');
    g.room.send(MESSAGE.prettyIslands);
    await vi.waitFor(() => expect(g.pretty()?.stamps).toBe(1));
    expect(g.pretty()!.top).toEqual([{ name: owner.character.name, stars: 0, visitors: 1 }]);
    await g.room.leave();
    await o.room.leave();
  });

  it('도장 10곳째면 500G (우편함으로)', async () => {
    const guest = await t.makeUser(`pr${++n}`, farm());
    await skilled(guest, 0);
    for (let i = 0; i < 9; i++) {
      const o = await t.makeUser(`pr${++n}`);
      await t.store.recordIslandVisit(guest.character.id, o.character.id, weekKey());
    }
    const owner = await t.makeUser(`pr${++n}`);
    await skilled(owner);
    await t.store.addFriend(owner.character.id, guest.character.id);
    const visit = await join(guest, 'farm', { owner: owner.account.id });
    await vi.waitFor(() =>
      expect(visit.notices.some((x) => x.includes('10곳째') && x.includes('500G'))).toBe(true),
    );
    await visit.room.leave();
    // 보상은 도장과 같은 트랜잭션의 편지로 (도장만 남고 보상이 빠지지 않게)
    const prize = t.store.mail.filter(
      (m) => m.toCharacterId === guest.character.id && m.gold === 500,
    );
    expect(prize).toHaveLength(1);
    expect(prize[0]!.fromName).toBe('여행 수첩');
  });

  it('갓 만든 캐릭터(숙련도 XP가 적음)는 방문으로 세지 않음', async () => {
    const owner = await t.makeUser(`pr${++n}`);
    const alt = await t.makeUser(`pr${++n}`, farm());
    await t.store.addFriend(owner.character.id, alt.character.id);
    const visit = await join(alt, 'farm', { owner: owner.account.id });
    await new Promise((r) => setTimeout(r, 400));
    expect(visit.notices.some((x) => x.includes('여행 수첩'))).toBe(false);
    await visit.room.leave();
    expect(await t.store.countStamps(alt.character.id)).toBe(0);
  });

  it('갓 만든 캐릭터의 섬에 가도 도장·기념품 없음 (부캐 섬 돌기 막기)', async () => {
    const alt = await t.makeUser(`pr${++n}`);
    const guest = await t.makeUser(`pr${++n}`, farm());
    await skilled(guest);
    await t.store.addFriend(alt.character.id, guest.character.id);
    const visit = await join(guest, 'farm', { owner: alt.account.id });
    await new Promise((r) => setTimeout(r, 400));
    expect(visit.notices.some((x) => x.includes('여행 수첩'))).toBe(false);
    await visit.room.leave();
    expect(await t.store.countStamps(guest.character.id)).toBe(0);
    expect(await t.store.listMail(alt.character.id)).toHaveLength(0);
  });
});
