// 새 시스템 운영자 명령: 주민 친밀도·화로 조회와 고치기, 마을 의뢰 기여 조회
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client } from '@colyseus/sdk';
import { MESSAGE, countItem, findResident, type ResidentsMessage } from '@mmo/shared';
import { runGmCommand } from '../src/admin/commands.ts';
import type { AdminRequest, AdminService } from '../src/admin/service.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2641;

describe('새 시스템 운영자 명령', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let gm: Awaited<ReturnType<typeof t.makeUser>>;
  let rid = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
    gm = await t.makeUser('sysgm');
    await t.store.setRole(gm.account.id, 'gm');
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const act = async (request: object, reason = '테스트') =>
    (await (
      await fetch(`${t.url}/api/admin/action`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${gm.adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: `gmsys-${++rid}-aaaa`, reason, request }),
      })
    ).json()) as { ok: boolean; lines: string[] };

  it('접속하지 않은 사람: 친밀도를 더하고 빼며 0~500 안, 화로는 다 된 것으로', async () => {
    const u = await t.makeUser('sysone');
    const eco = await t.store.loadEconomy(u.character.id);
    eco.inventoryReady = true;
    eco.smelting = [{ itemId: 'copper_bar', quantity: 2, readyDay: 99_999 }];
    await t.store.saveEconomy(u.character.id, eco, []);

    expect(
      (await act({ action: 'residentPoints', target: 'sysone', residentId: 'solip', delta: 150 }))
        .ok,
    ).toBe(true);
    expect((await t.store.loadEconomy(u.character.id)).residents?.solip?.points).toBe(150);
    await act({ action: 'residentPoints', target: 'sysone', residentId: 'solip', delta: 400 });
    expect((await t.store.loadEconomy(u.character.id)).residents?.solip?.points).toBe(500);
    await act({ action: 'residentPoints', target: 'sysone', residentId: 'solip', delta: -500 });
    expect((await t.store.loadEconomy(u.character.id)).residents?.solip?.points).toBe(0);

    expect((await act({ action: 'smeltFinish', target: 'sysone' })).ok).toBe(true);
    const after = await t.store.loadEconomy(u.character.id);
    expect(after.smelting![0]!.readyDay).toBeLessThan(99_999);
    // 빈 화로·없는 주민은 안 됨
    after.smelting = [];
    await t.store.saveEconomy(u.character.id, after, []);
    expect((await act({ action: 'smeltFinish', target: 'sysone' })).ok).toBe(false);
    expect(
      (await act({ action: 'residentPoints', target: 'sysone', residentId: 'nobody', delta: 5 }))
        .ok,
    ).not.toBe(true);
    const log = await t.store.listAdminActions(10);
    expect(log.map((a) => a.action)).toEqual(
      expect.arrayContaining(['residentPoints', 'smeltFinish']),
    );
  });

  it('접속한 사람: 바로 바뀌고 화면에 알림, 다 된 주괴는 가방으로', async () => {
    const u = await t.makeUser('systwo');
    const eco = await t.store.loadEconomy(u.character.id);
    eco.inventoryReady = true;
    eco.smelting = [{ itemId: 'copper_bar', quantity: 3, readyDay: 99_999 }];
    await t.store.saveEconomy(u.character.id, eco, []);
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('town', {});
    let bonds: ResidentsMessage | null = null;
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.residents, (m: ResidentsMessage) => (bonds = m));
    room.send(MESSAGE.inventory);
    await new Promise((r) => setTimeout(r, 300));

    expect(
      (await act({ action: 'residentPoints', target: 'systwo', residentId: 'bori', delta: 200 }))
        .ok,
    ).toBe(true);
    await vi.waitFor(() => expect(bonds?.bonds.bori?.points).toBe(200));
    const r = await act({ action: 'smeltFinish', target: 'systwo' });
    expect(r.ok, r.lines.join()).toBe(true);
    const info = await act({ action: 'snapshot', target: 'systwo' });
    expect(info.ok).toBe(true);
    await room.leave();
    await vi.waitFor(async () => {
      const e = await t.store.loadEconomy(u.character.id);
      expect(countItem(e.inventory, 'copper_bar')).toBe(3);
      expect(e.smelting ?? []).toEqual([]);
    });
  });

  it('채팅 명령: 주민은 이름 일부로, 점수는 +/-', async () => {
    expect(findResident('솔잎')?.id).toBe('solip');
    expect(findResident('없는사람')).toBeUndefined();
    const calls: AdminRequest[] = [];
    const service = {
      isGm: async () => true,
      run: async (_a: unknown, req: AdminRequest) => {
        calls.push(req);
        return { ok: true, lines: ['ok'] };
      },
      residentsInfo: async (n: string) => ({ ok: true, lines: [`주민 ${n}`] }),
      smeltingInfo: async (n: string) => ({ ok: true, lines: [`화로 ${n}`] }),
      contributionsInfo: async (n: string) => ({ ok: true, lines: [`기여 ${n}`] }),
    } as unknown as AdminService;
    const ctx = {
      actor: { accountId: 'a', name: 'gm', source: 'chat' as const },
      here: { map: 'town' as const, x: 0, y: 0 },
      scope: 'all' as const,
    };
    await runGmCommand(service, '/친밀도 바다 솔잎 +100 보상 누락', ctx);
    await runGmCommand(service, '/화로완료 바다', ctx);
    expect(calls).toEqual([
      { action: 'residentPoints', target: '바다', residentId: 'solip', delta: 100 },
      { action: 'smeltFinish', target: '바다' },
    ]);
    expect((await runGmCommand(service, '/친밀도 바다 아무개 +5', ctx)).ok).toBe(false);
    expect((await runGmCommand(service, '/친밀도 바다 솔잎 많이', ctx)).ok).toBe(false);
    expect((await runGmCommand(service, '/주민 바다', ctx)).lines).toEqual(['주민 바다']);
    expect((await runGmCommand(service, '/기여 바다', ctx)).lines).toEqual(['기여 바다']);
  });
});
