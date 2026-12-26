// 운영자 페이지의 접속자 지도·달력·물건 그림, 그리고 화면에 오는 「오늘 하루」
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  ITEMS,
  MAP_IDS,
  MESSAGE,
  addItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  islandLayout,
  mapInfo,
  tileBlocked,
  tileCenter,
  type DayLog,
} from '@mmo/shared';
import { AdminHub, type LivePlayer } from '../src/admin/hub.ts';
import { iconFrame } from '../src/admin/http.ts';
import { mapView } from '../src/admin/mapView.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2998;
const DAY = 86_400_000;

describe('운영자 지도·달력·물건 그림', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let gm: Awaited<ReturnType<typeof t.makeUser>>;
  let n = 0;
  beforeAll(async () => {
    t = await bootTestServer(PORT);
    gm = await t.makeUser('boardgm');
    await t.store.setRole(gm.account.id, 'gm');
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const get = async (path: string) =>
    (
      await fetch(`${t.url}/api/admin${path}`, {
        headers: { Authorization: `Bearer ${gm.adminToken}` },
      })
    ).json();
  const action = async (request: unknown) =>
    (
      await fetch(`${t.url}/api/admin/action`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${gm.adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: `boards-req-${++n}`, reason: '달력', request }),
      })
    ).json() as Promise<{ ok: boolean; lines?: string[]; error?: string }>;

  it('지도: 막힌 칸은 막힌 색, 걸을 수 있는 칸은 땅 색', () => {
    const BLOCKED = 'wthkbfcrx';
    for (const id of MAP_IDS) {
      const v = mapView(id);
      if (id === 'house') {
        expect(v).toBeNull();
        continue;
      }
      expect(v!.codes).toHaveLength(v!.width * v!.height);
      const grid = mapInfo(id).grid;
      const wrong = [...v!.codes].flatMap((c, i) => {
        const [x, y] = [i % v!.width, Math.floor(i / v!.width)];
        return tileBlocked(grid, x, y) === BLOCKED.includes(c) ? [] : [`${id} ${x},${y} ${c}`];
      });
      expect(wrong).toEqual([]);
    }
    // 섬은 주인마다 다른 모양
    const seed = 'i1-forest-7';
    expect(mapView('farm', seed)!.codes).toHaveLength(
      islandLayout(seed).map.width * islandLayout(seed).map.height,
    );
  });

  it('가만히 있은 시간: 자리가 바뀌면 새로 셈', () => {
    const hub = new AdminHub();
    let x = 10;
    hub.register({ accountId: 'a', position: () => ({ x, y: 5 }) } as unknown as LivePlayer);
    const now = Date.now();
    hub.watch(now);
    hub.watch(now + 60_000);
    expect(hub.stillMs('a', now + 60_000)).toBe(60_000);
    x = 11;
    hub.watch(now + 70_000);
    expect(hub.stillMs('a', now + 75_000)).toBe(5_000);
    expect(hub.stillMs('없음')).toBe(0);
  });

  it('물건 그림: 모든 물건이 그림판에 있음 (없으면 meadow-godot tools/export_item_icons.gd로 다시 뽑기)', async () => {
    expect(ITEMS.filter((i) => iconFrame(i.id) === null).map((i) => i.id)).toEqual([]);
    expect(new Set(ITEMS.map((i) => iconFrame(i.id))).size).toBe(ITEMS.length);
    const png = await fetch(`${t.url}/admin/items.png`);
    expect(png.status).toBe(200);
    expect(png.headers.get('content-type')).toBe('image/png');
    const buf = Buffer.from(await png.arrayBuffer());
    const cat = (await get('/items/catalog')) as { sheet: { cols: number; rows: number } };
    // PNG 머리말의 너비·높이 = 칸 16px × 줄·칸 수
    expect([buf.readUInt32BE(16), buf.readUInt32BE(20)]).toEqual([
      cat.sheet.cols * 16,
      cat.sheet.rows * 16,
    ]);
  });

  it('달력: 예정한 이벤트·축제·공지를 옮기고, 시작한 것은 못 옮김', async () => {
    const now = Date.now();
    const plan = { startsAt: now + 2 * DAY, endsAt: now + 3 * DAY };
    await action({ action: 'eventStart', name: '주말', luck: 2, xp: 1, ...plan });
    await action({ action: 'festivalStart', name: '봄 축제', theme: 'crop', ...plan });
    await action({ action: 'scheduleNotice', at: now + DAY, text: '곧 만나요' });
    const ev = t.events.list()[0]!;
    const fe = t.festival.current()!;
    const no = t.schedule.notices()[0]!;
    const later = { startsAt: now + 9 * DAY, endsAt: now + 10 * DAY };

    expect(await action({ action: 'eventMove', id: ev.id, ...later })).toMatchObject({ ok: true });
    expect(t.events.list()[0]).toMatchObject({ id: ev.id, name: '주말', ...later });
    expect(await action({ action: 'festivalMove', id: fe.id, ...later })).toMatchObject({
      ok: true,
    });
    expect(t.festival.current()).toMatchObject({ id: fe.id, ...later });
    expect(await action({ action: 'noticeMove', id: no.id, at: now + 20 * DAY })).toMatchObject({
      ok: true,
    });
    expect(t.schedule.notices()).toEqual([{ ...no, at: now + 20 * DAY }]);
    // 앞뒤 값이 운영 기록에
    const log = t.store.adminActions.find((a) => a.action === 'eventMove')!;
    expect(log.before).toMatchObject(plan);
    expect(log.after).toMatchObject(later);

    // 너무 먼 때·거꾸로 된 기간·없는 번호
    for (const bad of [
      { action: 'noticeMove', id: no.id, at: now + 40 * DAY },
      { action: 'noticeMove', id: 999, at: now + DAY },
      { action: 'eventMove', id: ev.id, startsAt: later.endsAt, endsAt: later.startsAt },
      { action: 'eventMove', id: 'nope', ...later },
      { action: 'festivalMove', id: 'nope', ...later },
    ])
      expect((await action(bad)).ok).toBe(false);
    // 점검은 7일 안 그대로
    expect((await action({ action: 'maintenance', at: now + 8 * DAY, text: '' })).ok).toBe(false);
    expect(t.schedule.notices()).toHaveLength(1);

    await action({ action: 'eventMove', id: ev.id, startsAt: now - 1000, endsAt: now + DAY });
    expect((await action({ action: 'eventMove', id: ev.id, ...later })).ok).toBe(false);
  });

  it('「오늘 하루」: 도감을 물으면 오고, 거두면 다시 옴. 접속자 지도에 맵과 자리', async () => {
    const bush = mapInfo('forest').gather.find((p) => p.kind === 'bush')!;
    const u = await t.makeUser('daylog', { map: 'forest', ...tileCenter(bush) });
    await t.store.saveEconomy(
      u.character.id,
      {
        gold: 0,
        inventoryReady: true,
        inventory: addItem(emptyInventory(), 'hoe', 1).inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [],
    );
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    const room: Room = await sdk.joinOrCreate('forest', {});
    const days: DayLog[] = [];
    room.onMessage('*', () => {});
    room.onMessage(MESSAGE.dayLog, (m: DayLog) => days.push(m));
    room.send(MESSAGE.collection);
    await vi.waitFor(() => expect(days).toHaveLength(1));
    expect(days[0]!.got).toBeUndefined();
    room.send(MESSAGE.gather, { pointId: bush.id, slot: 0 });
    await vi.waitFor(() => expect(Object.keys(days.at(-1)?.got ?? {})).not.toEqual([]), {
      timeout: 3000,
    });

    const s = (await get('/status')) as { online: Record<string, unknown>[] };
    expect(s.online).toEqual([
      expect.objectContaining({
        name: 'daylog',
        map: 'forest',
        tileX: bush.tileX,
        tileY: bush.tileY,
        stillMs: expect.any(Number) as number,
      }),
    ]);
    const m = (await get('/map/forest')) as { view: { width: number } };
    expect(m.view.width).toBeGreaterThan(10);
    expect(await get('/map/house')).toEqual({ view: null });
    expect(await get('/map/nowhere')).toHaveProperty('error');
    await room.leave();
  });
});
