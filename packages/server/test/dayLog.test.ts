// 「오늘 하루」 기록 (shared dayLog.ts): 얻은 것은 거둔 자리에서 바로, 물건과 같은 저장본에
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  MESSAGE,
  addItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  tileCenter,
  LEVEL_XP,
  type FarmTileRecord,
} from '@mmo/shared';
import type { createMapRoom } from '../src/rooms/MapRoom.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2744;
const wait = (ms = 260) => new Promise((r) => setTimeout(r, ms));
const xpForLevel = (level: number) => LEVEL_XP[level - 1]!;
type Core = InstanceType<ReturnType<typeof createMapRoom>>;

describe('「오늘 하루」 기록', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000, rand: () => 0.99 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  /** 낫·스프링클러 하나, 다 자란 감자 한 칸. 농사는 다음 레벨 바로 앞 */
  async function setup(name: string, farming: number) {
    const u = await t.makeUser(name, { map: 'farm', ...tileCenter({ tileX: 20, tileY: 18 }) });
    let inventory = emptyInventory();
    for (const id of ['sickle', 'sprinkler']) inventory = addItem(inventory, id, 1).inventory;
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: { ...emptySkills(), farming, foraging: xpForLevel(3), fishing: xpForLevel(2) },
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
      true,
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('farm', { owner: u.account.id });
    room.onMessage('*', () => {});
    await wait(400);
    const core = t.colyseus.getRoomById(room.roomId) as unknown as Core;
    const sim = core.sims.get(room.sessionId)!;
    const put = (tile: Partial<FarmTileRecord>) => {
      const rec: FarmTileRecord = {
        x: 20,
        y: 18,
        crop: null,
        growth: 0,
        wateredDay: -1,
        withered: false,
        day: core.worldClock.today(),
        ...tile,
      };
      core.farm.set('20,18', rec);
      core.syncTile(rec);
    };
    const slot = (id: string) => sim.eco.inventory.findIndex((s) => s?.itemId === id);
    const use = async (id: string) => {
      room.send(MESSAGE.useTool, { slot: slot(id), x: 20, y: 18 });
      await wait();
    };
    return { u, room, core, sim, put, use };
  }

  it('숙련도 보상(확장권)이 같이 와도 거둔 것이 적힘', async () => {
    const s = await setup('dl1', xpForLevel(2) - 1);
    s.put({ crop: 'potato', growth: 5 });
    const tickets = s.sim.eco.bag.tickets;
    await s.use('sickle');
    expect(s.sim.eco.bag.tickets).toBeGreaterThan(tickets);
    expect(s.sim.eco.collection?.day?.got).toEqual({ potato: 1 });
    // 확장권 지급이 부른 첫 저장본에 물건과 기록이 함께
    await s.sim.saveChain;
    const saved = await t.store.loadEconomy(s.u.character.id);
    expect(saved.inventory.some((x) => x?.itemId === 'potato')).toBe(true);
    expect(saved.collection?.day?.got).toEqual({ potato: 1 });
    await s.room.leave();
  });

  it('스프링클러를 놓았다 거둬도 얻은 것이 아님', async () => {
    const s = await setup('dl2', xpForLevel(7));
    for (let i = 0; i < 2; i++) {
      s.put({});
      await s.use('sprinkler');
      expect(s.core.farm.get('20,18')?.sprinkler).toBe(true);
      await s.use('sickle');
      expect(s.sim.eco.inventory.some((x) => x?.itemId === 'sprinkler')).toBe(true);
    }
    expect(s.sim.eco.collection?.day?.got).toBeUndefined();
    await s.room.leave();
  });
});
