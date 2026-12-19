// 숙련도 특기 고르기 (shared/src/perks.ts): Lv5부터 숙련도마다 하나, 바꾸지 않음, 저장됨
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  LEVEL_XP,
  MESSAGE,
  PERK_LEVEL,
  emptyBag,
  emptyInventory,
  emptySkills,
  type NoticeMessage,
  type SkillsMessage,
} from '@mmo/shared';
import { bootTestServer } from './helpers.ts';

const PORT = 2673;

describe('숙련도 특기 고르기', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  async function join(name: string) {
    const u = await t.makeUser(name);
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: emptyInventory(),
        shipping: [],
        skills: { ...emptySkills(), farming: LEVEL_XP[PERK_LEVEL - 1]! },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('town', {});
    const s = { room, u, skills: null as SkillsMessage | null, notices: [] as NoticeMessage[] };
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.skills, (m: SkillsMessage) => (s.skills = m));
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => s.notices.push(m));
    room.send(MESSAGE.skills);
    await vi.waitFor(() => expect(s.skills).not.toBeNull());
    return s;
  }

  it('Lv5 숙련도는 하나 고르고, 다시 못 바꾸고, Lv5 전 숙련도는 못 고름, 나갔다 와도 그대로', async () => {
    const a = await join('perk1');
    expect(a.skills!.perks).toEqual({});

    a.room.send(MESSAGE.skillPerk, { perk: 'gleaner' });
    await vi.waitFor(() => expect(a.notices.some((n) => n.text.includes('Lv5'))).toBe(true));

    a.room.send(MESSAGE.skillPerk, { perk: 'bumper' });
    await vi.waitFor(() => expect(a.skills!.perks).toEqual({ farming5: 'bumper' }));

    a.room.send(MESSAGE.skillPerk, { perk: 'market' });
    await vi.waitFor(() => expect(a.notices.some((n) => n.text.includes('이미'))).toBe(true));
    a.room.send(MESSAGE.skillPerk, { perk: 42 });
    await vi.waitFor(() => expect(a.notices.some((n) => n.text.includes('없어요'))).toBe(true));
    expect(a.skills!.perks).toEqual({ farming5: 'bumper' });

    await a.room.leave();
    await vi.waitFor(async () =>
      expect((await t.store.loadEconomy(a.u.character.id)).perks).toEqual({ farming5: 'bumper' }),
    );
  });
});
