// 이름 아래 칭호 고르기 (shared playerTitle.ts, rooms/features/collection.ts handleTitles·refreshTitle)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  HEN_TITLE,
  KING_CROPS,
  KING_TITLE,
  MESSAGE,
  SKILL_TITLES,
  TITLE_NONE,
  allTitles,
  emptyCollection,
  emptySkills,
  newCoop,
  type NoticeMessage,
  type TitlesMessage,
} from '@mmo/shared';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { refreshTitle } from '../src/rooms/features/collection.ts';
import { emptyEconomy, type Economy } from '../src/store.ts';
import { bootTestServer } from './helpers.ts';

type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;
type Booted = Awaited<ReturnType<typeof bootTestServer>>;
const PORT = 2721;

describe('칭호 고르기', () => {
  let t: Booted;
  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  type User = Awaited<ReturnType<Booted['makeUser']>>;
  async function user(name: string, eco: Partial<Economy>) {
    const u = await t.makeUser(name);
    await t.store.saveEconomy(
      u.character.id,
      { ...emptyEconomy(), inventoryReady: true, ...eco },
      [],
      true,
    );
    return u;
  }
  async function connect(u: User) {
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town');
    const core = t.colyseus.getRoomById(room.roomId) as unknown as RoomCore;
    const s = {
      room,
      core,
      notices: [] as string[],
      titles: [] as TitlesMessage[],
      sim: () => core.sims.get(room.sessionId)!,
      shown: () => core.state.players.get(room.sessionId)!.title,
      ask: async (m?: unknown) => {
        const n = s.titles.length;
        room.send(MESSAGE.titles, m);
        await vi.waitFor(() => expect(s.titles.length).toBeGreaterThan(n));
        return s.titles.at(-1)!;
      },
    };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m.text));
    room.onMessage(MESSAGE.titles, (m: TitlesMessage) => s.titles.push(m));
    room.send(MESSAGE.hello);
    await vi.waitFor(() => expect(s.sim().helloed).toBe(true));
    return s;
  }
  const kings = Object.fromEntries(Object.keys(KING_CROPS).map((k) => [k, 1]));
  const both = {
    coop: { ...newCoop(0), friend: true as const },
    collection: { ...emptyCollection(), kings },
  };

  it('얻은 칭호 가운데 고르고, 나갔다 와도 그대로 / 없는 칭호는 거절', async () => {
    const u = await user('title1', both);
    const s = await connect(u);
    expect(s.shown()).toBe(HEN_TITLE);
    expect(await s.ask()).toEqual({
      titles: [HEN_TITLE, KING_TITLE],
      pick: '',
      total: allTitles().length,
    });
    expect((await s.ask({ pick: KING_TITLE })).pick).toBe(KING_TITLE);
    expect(s.shown()).toBe(KING_TITLE);
    for (const pick of [SKILL_TITLES.farming, '운영자', 7, null])
      expect((await s.ask({ pick })).pick).toBe(KING_TITLE);
    expect(s.notices.filter((n) => n.includes('얻지 못한'))).toHaveLength(4);
    expect(s.shown()).toBe(KING_TITLE);
    await s.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(u.character.id)).collection?.title).toBe(KING_TITLE),
    );
    const s2 = await connect(u);
    expect(s2.shown()).toBe(KING_TITLE);
    expect((await s2.ask({ pick: TITLE_NONE })).pick).toBe(TITLE_NONE);
    expect(s2.shown()).toBe('');
    expect((await s2.ask({ pick: '' })).pick).toBe('');
    expect(s2.shown()).toBe(HEN_TITLE);
    expect('title' in s2.sim().eco.collection!).toBe(false);
    await s2.room.leave();
  });

  it('새 칭호는 이름 아래에 안 보여도 한 번 알림', async () => {
    const s = await connect(await user('title2', both));
    expect(s.notices.some((n) => n.includes('새 칭호'))).toBe(false);
    await s.ask({ pick: KING_TITLE });
    const sim = s.sim();
    sim.eco.skills = { ...emptySkills(), farming: 999_999 };
    refreshTitle(s.core, sim);
    refreshTitle(s.core, sim);
    await vi.waitFor(() =>
      expect(s.notices.filter((n) => n.includes('새 칭호'))).toEqual([
        `새 칭호: "${SKILL_TITLES.farming}"! 옷장에서 골라 이름 아래에 보일 수 있어요.`,
      ]),
    );
    expect(s.titles.at(-1)!.titles[0]).toBe(SKILL_TITLES.farming);
    expect(s.shown()).toBe(KING_TITLE);
    // Lv10 숙련도끼리 차례가 바뀐 뒤 자동을 다시 고르면 목록의 맨 앞과 이름 아래가 같음
    await s.ask({ pick: '' });
    expect(s.shown()).toBe(SKILL_TITLES.farming);
    sim.eco.skills = { ...sim.eco.skills, fishing: 9_999_999 };
    expect((await s.ask({ pick: '' })).titles[0]).toBe(SKILL_TITLES.fishing);
    expect(s.shown()).toBe(SKILL_TITLES.fishing);
    // 칭호가 사라져도 목록이 옴 (알림은 없음)
    const [heard, n] = [s.notices.length, s.titles.length];
    delete sim.eco.collection!.kings;
    refreshTitle(s.core, sim);
    await vi.waitFor(() => expect(s.titles.length).toBe(n + 1));
    expect(s.titles.at(-1)!.titles).not.toContain(KING_TITLE);
    expect(s.notices.length).toBe(heard);
    await s.room.leave();
  });
});
