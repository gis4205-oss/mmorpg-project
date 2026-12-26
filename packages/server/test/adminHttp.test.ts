import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ITEMS } from '@mmo/shared';
import { bootTestServer } from './helpers.ts';

const PORT = 2617;

describe('웹 관리 페이지 (/admin, /api/admin)', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let gm: Awaited<ReturnType<typeof t.makeUser>>;
  let player: Awaited<ReturnType<typeof t.makeUser>>;
  const seed = ITEMS.find((i) => i.kind === 'seed')!;

  beforeAll(async () => {
    t = await bootTestServer(PORT);
    gm = await t.makeUser('webgm');
    player = await t.makeUser('webpc');
    await t.store.setRole(gm.account.id, 'gm');
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const get = (path: string, token?: string) =>
    fetch(`${t.url}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const post = (body: unknown, token = gm.adminToken) =>
    fetch(`${t.url}/api/admin/action`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  it('토큰이 없거나 틀리면 401', async () => {
    expect((await get('/api/admin/status')).status).toBe(401);
    expect((await get('/api/admin/status', 'not-a-jwt')).status).toBe(401);
  });

  it('운영자가 아니면 403', async () => {
    const r = await get('/api/admin/status', player.adminToken);
    expect(r.status).toBe(403);
    expect(((await r.json()) as { error: string }).error).toBe('운영자 계정이 아니에요.');
    expect(
      (
        await post(
          { requestId: 'aaaaaaaa-1', reason: 'x', request: { action: 'season' } },
          player.adminToken,
        )
      ).status,
    ).toBe(403);
  });

  it('운영자는 상태·캐릭터를 볼 수 있음', async () => {
    const s = await get('/api/admin/status', gm.adminToken);
    expect(s.status).toBe(200);
    expect(s.headers.get('cache-control')).toBe('no-store');
    const status = (await s.json()) as {
      online: unknown[];
      gameTime: string;
      weather: string;
      stats: unknown[];
      db: { pingMs: number; sizeMb: number | null } | null;
      errors: { count: number };
    };
    expect(status.online).toEqual([]);
    expect(status.gameTime).toContain('년차');
    // 상태 그래프(테스트 서버는 모으지 않아 비어 있음), DB 상태, 오류 수
    expect(Array.isArray(status.stats)).toBe(true);
    expect(status.db).toEqual({ pingMs: 0, sizeMb: null });
    expect(typeof status.errors.count).toBe('number');
    // DB 백업 시각: 기록이 없으면 null, deploy/pg-dump-backup.sh가 남기면 그 시각
    expect((status as { lastBackupAt?: string | null }).lastBackupAt).toBeNull();
    await t.store.setServerState('lastBackup', '2026-12-04T19:30:00Z');
    const again = (await (await get('/api/admin/status', gm.adminToken)).json()) as {
      lastBackupAt: string | null;
    };
    expect(again.lastBackupAt).toBe('2026-12-04T19:30:00Z');

    const list = (await (await get('/api/admin/characters?q=web', gm.adminToken)).json()) as {
      name: string;
    }[];
    expect(list.map((c) => c.name).sort()).toEqual(['webgm', 'webpc']);

    const d = (await (await get('/api/admin/characters/webpc', gm.adminToken)).json()) as {
      name: string;
      online: boolean;
      gold: number;
    };
    expect(d).toMatchObject({ name: 'webpc', online: false });
    expect((await get('/api/admin/characters/nobody', gm.adminToken)).status).toBe(404);

    // 상세: 화로·주민·꾸미기·의뢰 기여 등 (DB 기준), 골드 기록은 쪽으로 (최근 것부터)
    const eco = await t.store.loadEconomy(player.character.id);
    await t.store.saveEconomy(
      player.character.id,
      {
        ...eco,
        gold: 30,
        smelting: [{ itemId: 'iron_bar', quantity: 2, readyDay: 9 }],
        residents: { bori: { points: 230, talkDay: 1, gifted: 2, chats: [2] } },
        decor: [
          { x: 1, y: 1, kind: 'chest', items: [{ itemId: 'wood', quantity: 7 }, null] },
          { x: 2, y: 1, kind: 'fence' },
        ],
      },
      Array.from({ length: 60 }, (_, i) => ({
        reason: 'sell' as const,
        delta: 1,
        balance: i + 1,
        detail: `n${i + 1}`,
      })),
      true,
    );
    const full = (await (await get('/api/admin/characters/webpc', gm.adminToken)).json()) as {
      goldLogs: { id: number; detail: string }[];
      more: {
        smelting: unknown[];
        residents: { id: string; hearts: number; chats: number[] }[];
        decor: { kind: string; count: number }[];
        chestItems: number;
      };
    };
    expect(full.more.smelting).toEqual([{ itemId: 'iron_bar', quantity: 2, readyDay: 9 }]);
    expect(full.more.residents).toEqual([
      expect.objectContaining({ id: 'bori', hearts: 2, chats: [2] }),
    ]);
    expect(full.more.chestItems).toBe(7);
    // 섬: classic = 처음 농장, 미리보기 글자 40 × 30
    const isl = (full as unknown as { island: { seed: string; codes: string; warpUntil: null } })
      .island;
    expect(isl.seed).toBe('classic');
    expect(isl.codes).toHaveLength(40 * 30);
    expect(isl.warpUntil).toBeNull();
    expect(full.more.decor.map((x) => x.kind).sort()).toEqual(['chest', 'fence']);
    expect(full.goldLogs).toHaveLength(15);
    expect(full.goldLogs[0]!.detail).toBe('n60');
    const page = (await (
      await get(
        `/api/admin/characters/webpc/goldlog?before=${full.goldLogs.at(-1)!.id}`,
        gm.adminToken,
      )
    ).json()) as { detail: string }[];
    expect(page).toHaveLength(45);
    expect(page[0]!.detail).toBe('n45');
    expect(page.at(-1)!.detail).toBe('n1');

    expect((await get('/api/admin/commands', gm.adminToken)).status).toBe(200);
    const items = (await (await get('/api/admin/items', gm.adminToken)).json()) as { id: string }[];
    expect(items.some((i) => i.id === seed.id)).toBe(true);

    // 아이템 도감 (읽기 전용): 등급·아이콘 그림판·얻는 곳
    const cat = (await (await get('/api/admin/items/catalog', gm.adminToken)).json()) as {
      items: { id: string; grade: string; icon: number | null; sources: string[] }[];
    };
    const feather = cat.items.find((i) => i.id === 'rainbow_feather')!;
    expect(feather.grade).toBe('legendary');
    expect(feather.icon).toEqual(expect.any(Number));
    expect(feather.sources.length).toBeGreaterThan(0);
    // 게임 토큰으로는 못 봄
    expect((await get('/api/admin/items/catalog', gm.token)).status).toBe(401);
  });

  it('접속하지 않은 사람에게 지급 → 운영자 편지 + 기록, 같은 요청 번호는 한 번만', async () => {
    const body = {
      requestId: '11111111-2222-4333-8444-555555555555',
      reason: '버그 보상',
      request: { action: 'give', target: 'webpc', itemId: seed.id, quantity: 3 },
    };
    const r1 = (await (await post(body)).json()) as { ok: boolean; actionId: number };
    expect(r1.ok).toBe(true);
    const mail = t.store.mail.filter((m) => m.toCharacterId === player.character.id);
    expect(mail).toHaveLength(1);
    expect(mail[0]).toMatchObject({ itemId: seed.id, quantity: 3 });
    const rows = t.store.adminActions.filter((a) => a.action === 'give');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      source: 'web',
      actorName: 'webgm',
      targetName: 'webpc',
      reason: '버그 보상',
    });

    const r2 = (await (await post(body)).json()) as { ok: boolean; actionId: number };
    expect(r2.ok).toBe(true);
    expect(r2.actionId).toBe(r1.actionId);
    expect(t.store.mail.filter((m) => m.toCharacterId === player.character.id)).toHaveLength(1);
    expect(t.store.adminActions.filter((a) => a.action === 'give')).toHaveLength(1);

    const log = (await (await get('/api/admin/actions?target=webpc', gm.adminToken)).json()) as {
      id: number;
      revertible: boolean;
      text: string;
    }[];
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ id: r1.actionId, revertible: true });
  });

  it('소환·가기는 웹에서 거절, 이유가 없으면 거절', async () => {
    const before = t.store.adminActions.length;
    const summon = await post({
      requestId: 'summon-0001',
      reason: '테스트',
      request: { action: 'summon', target: 'webpc', to: { map: 'town', x: 1, y: 1 } },
    });
    expect(summon.status).toBe(400);
    const goto = await post({
      requestId: 'goto-00001',
      reason: '테스트',
      request: { action: 'goto', target: 'webpc' },
    });
    expect(goto.status).toBe(400);
    const noReason = await post({
      requestId: 'noreason-01',
      reason: '   ',
      request: { action: 'gold', target: 'webpc', delta: 10 },
    });
    expect(noReason.status).toBe(400);
    expect(((await noReason.json()) as { error: string }).error).toBe('이유를 적어 주세요.');
    const extra = await post({
      requestId: 'extra-0001',
      reason: '테스트',
      request: { action: 'gold', target: 'webpc', delta: 10, evil: 1 },
    });
    expect(extra.status).toBe(400);
    expect(t.store.adminActions.length).toBe(before);
  });

  it('영구 채팅 금지는 "forever"로 보냄', async () => {
    const r = (await (
      await post({
        requestId: 'mute-forever-1',
        reason: '도배',
        request: { action: 'mute', target: 'webpc', durationMs: 'forever' },
      })
    ).json()) as { ok: boolean };
    expect(r.ok).toBe(true);
    const a = await t.store.findAccount(player.account.id);
    expect(a?.mutedUntil?.getFullYear()).toBe(9999);
  });

  it('신고: 새 신고 수·여러 번 신고된 사람, 처리하면 상태·처리한 운영자·기록, 다시 열기', async () => {
    type Report = { id: number; status: string; handledBy: string | null; note: string | null };
    type List = { reports: Report[]; openCount: number; repeat: { name: string; count: number }[] };
    const reporter = await t.makeUser('repa');
    for (const reason of ['욕설', '도배'])
      await t.store.saveReport({
        reporterId: reporter.character.id,
        targetId: player.character.id,
        reason,
      });
    const list = async (q = '') =>
      (await (await get(`/api/admin/reports${q}`, gm.adminToken)).json()) as List;
    const all = await list('?status=open');
    expect(all.openCount).toBe(2);
    expect(all.repeat).toEqual([{ name: 'webpc', count: 2 }]);
    expect((await get('/api/admin/reports', player.adminToken)).status).toBe(403);

    const id = all.reports[0]!.id;
    // 이상한 상태는 거절
    expect(
      (
        await post({
          requestId: 'report-0000',
          reason: '신고',
          request: { action: 'reportResolve', id, status: 'x' },
        })
      ).status,
    ).toBe(400);
    const r = await post({
      requestId: 'report-0001',
      reason: `신고 #${id}`,
      request: { action: 'reportResolve', id, status: 'resolved', note: '경고함' },
    });
    expect(((await r.json()) as { ok: boolean }).ok).toBe(true);
    const after = await list();
    expect(after.openCount).toBe(1);
    expect(after.repeat).toEqual([]);
    expect(after.reports.find((x) => x.id === id)).toMatchObject({
      status: 'resolved',
      handledBy: 'webgm',
      note: '경고함',
    });
    expect((await list('?status=resolved')).reports.map((x) => x.id)).toEqual([id]);
    // 운영자 기록에 남음
    const log = t.store.adminActions.at(-1)!;
    expect(log).toMatchObject({ action: 'reportResolve', targetName: 'webpc', result: 'ok' });
    // 다시 열기
    await post({
      requestId: 'report-0002',
      reason: `신고 #${id}`,
      request: { action: 'reportResolve', id, status: 'open' },
    });
    expect((await list()).reports.find((x) => x.id === id)).toMatchObject({
      status: 'open',
      handledBy: null,
    });
  });

  it('경제 모니터링: 통화량·흐름·회수율·시장 (운영자만, 기간은 1~90일)', async () => {
    expect((await get('/api/admin/economy/report', player.adminToken)).status).toBe(403);
    const r = (await (await get('/api/admin/economy/report?days=999', gm.adminToken)).json()) as {
      period: number;
      supply: { total: number; characters: number };
      flow: { created: number; removed: number; recovery: number };
      market: { topSold: unknown[] };
      warnings: string[];
    };
    expect(r.period).toBe(90);
    expect(r.supply.characters).toBeGreaterThan(0);
    expect(typeof r.flow.recovery).toBe('number');
    expect(Array.isArray(r.market.topSold)).toBe(true);
    expect(Array.isArray(r.warnings)).toBe(true);
  });

  it('/admin 은 CSP가 붙은 HTML, 화면 파일 세 개만', async () => {
    const r = await get('/admin');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/html');
    expect(r.headers.get('content-security-policy')).toContain("script-src 'self'");
    expect(r.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(r.headers.get('x-frame-options')).toBe('DENY');
    const html = await r.text();
    expect(html).toContain('/admin/admin.js');
    // 화면의 지문 = 관리 API가 답마다 알려 주는 지문 (다르면 옛 화면이 스스로 새로 고침)
    const version = /name="page-version" content="([0-9a-f]{12})"/.exec(html)?.[1];
    expect(version).toBeTruthy();
    expect((await get('/api/admin/status')).headers.get('x-admin-page')).toBe(version);
    const js = await get('/admin/admin.js');
    expect(js.status).toBe(200);
    expect(js.headers.get('content-type')).toContain('javascript');
    expect((await get('/admin/admin.css')).status).toBe(200);
    expect((await get('/admin/http.ts')).status).toBe(404);
  });
});
