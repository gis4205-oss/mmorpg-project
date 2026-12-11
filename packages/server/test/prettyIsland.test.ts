// 이번 주 예쁜 섬·섬 여행 수첩: 손님이 남의 섬에 들어오면 기록, 게시판 순위, 지난주 1등 편지 (한 번만)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  PHOTO_H,
  PHOTO_W,
  PHOTO_WEEK_TOP,
  encodePhoto,
  photoKey,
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

  it('이번 주 사랑받은 사진: 손님 ♥ 많은 차례로 셋, 지난주 ♥는 안 셈, 차단·못 가는 집·내린 사진은 뺌', async () => {
    const viewer = await t.makeUser(`pr${++n}`);
    const owners: User[] = [];
    for (let i = 0; i < 7; i++) owners.push(await t.makeUser(`pr${++n}`));
    const pic = (c: number) => encodePhoto(Array.from({ length: PHOTO_W * PHOTO_H }, () => c));
    // 4번 집만 나를 친구로 추가하지 않음 (집에 못 감), 5번 집은 사진을 내림, 6번은 친구가 아님 + ♥ 가장 많음
    for (const [i, o] of owners.entries()) {
      if (i !== 4 && i !== 6) await t.store.addFriend(o.character.id, viewer.character.id);
      if (i === 5) continue;
      const eco = await t.store.loadEconomy(o.character.id);
      await t.store.saveEconomy(
        o.character.id,
        {
          ...eco,
          decor: [{ x: 6, y: 2, kind: 'photo_frame', map: 'house', label: pic(i + 1) }],
        },
        [],
        true,
      );
    }
    const week = weekKey();
    // owners[i]의 사진에 손님 (i+1)명이 ♥ — 3번 집이 가장 많음
    for (let i = 0; i < 4; i++)
      for (let g = 0; g <= i; g++) {
        const guest = await t.makeUser(`pr${++n}`);
        const label = pic(i + 1);
        const ok = await t.store.addPhotoLike(
          owners[i]!.character.id,
          guest.character.id,
          5,
          photoKey(label),
          { week, label },
        );
        expect(ok).toBe(true);
      }
    // 지난주 ♥는 이번 주 수에 안 들어감 (0번 집: 지난주 10개였다고 해도)
    const old = await t.makeUser(`pr${++n}`);
    await t.store.addPhotoLike(owners[0]!.character.id, old.character.id, 1, 'zz', {
      week: weekKey(Date.now() - WEEK),
      label: pic(9),
    });
    // 4·5·6번 집은 ♥가 더 많음
    for (const i of [4, 5, 6])
      for (let g = 0; g < 5; g++) {
        const guest = await t.makeUser(`pr${++n}`);
        const label = pic(i + 1);
        await t.store.addPhotoLike(
          owners[i]!.character.id,
          guest.character.id,
          5,
          photoKey(label),
          {
            week,
            label,
          },
        );
      }
    // 3번 집은 보는 사람이 차단함
    await t.store.setBlock(viewer.character.id, owners[3]!.character.id, true);
    const s = await join(viewer, 'town');
    s.room.send(MESSAGE.prettyIslands);
    await vi.waitFor(() => expect(s.pretty()?.photos?.length).toBe(PHOTO_WEEK_TOP));
    const photos = s.pretty()!.photos!;
    // 차단한 3번 집(♥4)·못 가는 4·6번·내린 5번은 빠지고 2번(3)·1번(2)·0번(1)
    expect(photos.map((p) => p.name)).toEqual([2, 1, 0].map((i) => owners[i]!.character.name));
    expect(photos.map((p) => p.hearts)).toEqual([3, 2, 1]);
    expect(photos[0]!.photo).toBe(pic(3));
    expect(s.pretty()!.photoPublic).toBe(false);
    // 6번 집이 사진을 모두에게 공개하면 친구가 아니어도 보임 (♥5로 첫째), 차단한 3번은 공개해도 안 보임
    await t.store.setPhotoPublic(owners[6]!.character.id, true);
    await t.store.setPhotoPublic(owners[3]!.character.id, true);
    s.room.send(MESSAGE.prettyIslands);
    await vi.waitFor(() => expect(s.pretty()?.photos?.[0]?.photo).toBe(pic(7)));
    expect(s.pretty()!.photos!.map((p) => p.hearts)).toEqual([5, 3, 2]);
    // 2번 집 주인이 오늘 나를 내보내면 (친구여도) 그 집 사진은 안 보임
    t.visits.kick(viewer.account.id, owners[2]!.account.id);
    s.room.send(MESSAGE.prettyIslands);
    await vi.waitFor(() => expect(s.pretty()!.photos!.map((p) => p.hearts)).toEqual([5, 2, 1]));
    // 모두에게 공개한 6번 집도 오늘 나를 내보내면 안 보임
    t.visits.kick(viewer.account.id, owners[6]!.account.id);
    s.room.send(MESSAGE.prettyIslands);
    await vi.waitFor(() => expect(s.pretty()!.photos!.map((p) => p.hearts)).toEqual([2, 1]));
    // 내 사진 공개 켜기 → 게시판을 다시 받음, 너무 빨리 또 켜면 무시, 끄기는 바로 받음
    s.room.send(MESSAGE.photoPublic, { on: true });
    await vi.waitFor(() => expect(s.pretty()?.photoPublic).toBe(true));
    expect(await t.store.photoPublic(viewer.character.id)).toBe(true);
    s.room.send(MESSAGE.photoPublic, { on: false });
    s.room.send(MESSAGE.photoPublic, { on: 'x' });
    await vi.waitFor(() => expect(s.pretty()?.photoPublic).toBe(false));
    expect(await t.store.photoPublic(viewer.character.id)).toBe(false);
    s.room.send(MESSAGE.photoPublic, { on: true });
    await new Promise((r) => setTimeout(r, 300));
    expect(await t.store.photoPublic(viewer.character.id)).toBe(false);
    await s.room.leave();
  });
});
