// 캐릭터 스냅샷·복원: 운영자 웹 API, 자동 스냅샷, 골드 기록 합계, 접속 중에는 복원 안 됨
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client } from '@colyseus/sdk';
import {
  MESSAGE,
  addItem,
  addPetClothes,
  cleanPet,
  countItem,
  emptyBag,
  emptyInventory,
  emptySkills,
  wearPet,
} from '@mmo/shared';
import { economyFromJson, SNAPSHOT_KEEP } from '../src/snapshot.ts';
import { emptyEconomy, MemoryStore } from '../src/store.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2639;

describe('캐릭터 스냅샷·복원', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let gm: Awaited<ReturnType<typeof t.makeUser>>;
  let rid = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { saveIntervalMs: 60_000 });
    gm = await t.makeUser('snapgm');
    await t.store.setRole(gm.account.id, 'gm');
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  const get = async <T>(path: string) =>
    (await (
      await fetch(`${t.url}${path}`, { headers: { Authorization: `Bearer ${gm.adminToken}` } })
    ).json()) as T;
  const act = async (request: object, reason = '테스트') =>
    (await (
      await fetch(`${t.url}/api/admin/action`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${gm.adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: `snapshot-${++rid}`, reason, request }),
      })
    ).json()) as { ok: boolean; lines: string[] };

  async function setEco(characterId: string, gold: number, items: [string, number][]) {
    let inventory = emptyInventory();
    for (const [id, q] of items) inventory = addItem(inventory, id, q).inventory;
    const before = (await t.store.loadEconomy(characterId)).gold;
    await t.store.saveEconomy(
      characterId,
      {
        gold,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 1,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'admin', delta: gold - before, balance: gold }],
    );
  }

  it('저장 → 바뀜 → 복원하면 골드·가방이 그때로, 복원 전 상태도 남음', async () => {
    const u = await t.makeUser('snapone');
    const cid = u.character.id;
    await setEco(cid, 1_000, [['wood', 30]]);
    const saved = await act({ action: 'snapshot', target: 'snapone', note: '처음' });
    expect(saved.ok).toBe(true);
    const [snap] = await get<
      { id: number; gold: number; items: number; kind: string; note: string }[]
    >('/api/admin/characters/snapone/snapshots');
    expect(snap).toMatchObject({ gold: 1_000, items: 30, kind: 'manual', note: '처음' });

    // 그 뒤에 잃어버림
    await setEco(cid, 200, [['stone', 5]]);
    const r = await act({ action: 'restore', id: snap!.id }, '버그로 사라짐');
    expect(r.ok, r.lines.join()).toBe(true);
    const eco = await t.store.loadEconomy(cid);
    expect(eco.gold).toBe(1_000);
    expect(countItem(eco.inventory, 'wood')).toBe(30);
    expect(countItem(eco.inventory, 'stone')).toBe(0);
    expect(eco.farmLevel).toBe(1);
    // 골드 기록 합계 = 골드
    const logs = await t.store.goldLogs(cid);
    expect(logs.reduce((s, l) => s + l.delta, 0)).toBe(1_000);
    // 복원 전 상태가 새 스냅샷으로
    const list = await get<{ id: number; kind: string; gold: number }[]>(
      '/api/admin/characters/snapone/snapshots',
    );
    expect(list[0]).toMatchObject({ kind: 'before-restore', gold: 200 });
    // 운영자 기록
    const log = await t.store.listAdminActions(5);
    expect(log.map((a) => a.action)).toEqual(expect.arrayContaining(['snapshot', 'restore']));
  });

  it('지금 닭장을 읽을 수 없으면 (새 버전이 적은 모양) 골드도 되돌리지 않음', async () => {
    const u = await t.makeUser('snapcoop');
    await setEco(u.character.id, 1_000, []);
    await act({ action: 'snapshot', target: 'snapcoop' });
    const [snap] = await get<{ id: number }[]>('/api/admin/characters/snapcoop/snapshots');
    await setEco(u.character.id, 200, []);
    const load = t.store.loadEconomy.bind(t.store);
    const spy = vi
      .spyOn(t.store, 'loadEconomy')
      .mockImplementation(async (id) => ({ ...(await load(id)), coop: undefined }));
    const r = await act({ action: 'restore', id: snap!.id });
    spy.mockRestore();
    expect(r.ok).toBe(false);
    expect(r.lines.join()).toContain('닭장을');
    expect((await t.store.loadEconomy(u.character.id)).gold).toBe(200);
  });

  it('스냅샷에 적힌 닭장을 읽을 수 없으면 되돌리지 않음 (넓힌 값만 돌려받지 않게)', async () => {
    const u = await t.makeUser('snapold');
    await setEco(u.character.id, 40_000, []);
    const load = t.store.loadEconomy.bind(t.store);
    const spy = vi
      .spyOn(t.store, 'loadEconomy')
      .mockImplementation(async (id) => ({ ...(await load(id)), coop: undefined }));
    await act({ action: 'snapshot', target: 'snapold' });
    spy.mockRestore();
    const [snap] = await get<{ id: number }[]>('/api/admin/characters/snapold/snapshots');
    await setEco(u.character.id, 15_000, []);
    const r = await act({ action: 'restore', id: snap!.id });
    expect(r.ok).toBe(false);
    expect(r.lines.join()).toContain('닭장을 읽을 수 없어');
    expect((await t.store.loadEconomy(u.character.id)).gold).toBe(15_000);
  });

  it('반려동물이 적히기 전 스냅샷: 아이는 그대로, 산 옷은 뺌 (옷값은 골드로 돌아오므로)', async () => {
    const u = await t.makeUser('snappet');
    const cid = u.character.id;
    await setEco(cid, 1_000, []);
    // 스냅샷에 pet 칸이 없는 옛 모양
    const load = t.store.loadEconomy.bind(t.store);
    const spy = vi
      .spyOn(t.store, 'loadEconomy')
      .mockImplementation(async (id) => ({ ...(await load(id)), pet: undefined }));
    await act({ action: 'snapshot', target: 'snappet' });
    spy.mockRestore();
    const [snap] = await get<{ id: number }[]>('/api/admin/characters/snappet/snapshots');
    const pet = cleanPet({ kind: 'dog', coat: 'brown', name: '콩이', hearts: 4 })!;
    await t.store.saveEconomy(
      cid,
      {
        ...(await t.store.loadEconomy(cid)),
        gold: 700,
        pet: wearPet(addPetClothes(pet, 'bow'), 'bow'),
      },
      [{ reason: 'admin', delta: -300, balance: 700 }],
    );
    expect((await t.store.loadEconomy(cid)).pet).toMatchObject({ clothes: ['bow'], wear: 'bow' });
    const r = await act({ action: 'restore', id: snap!.id });
    expect(r.ok, r.lines.join()).toBe(true);
    const eco = await t.store.loadEconomy(cid);
    expect(eco.gold).toBe(1_000);
    expect(eco.pet).toEqual(pet);
  });

  it('접속 중이면 복원하지 않음, 없는 번호도 안 됨', async () => {
    const u = await t.makeUser('snaptwo');
    const sdk = new Client(t.url);
    sdk.auth.token = u.token;
    const room = await sdk.joinOrCreate('town', {});
    room.onMessage('*', () => {});
    // 처음 들어오면 자동 스냅샷 하나
    await vi.waitFor(async () => {
      const list = await get<{ kind: string }[]>('/api/admin/characters/snaptwo/snapshots');
      expect(list.map((s) => s.kind)).toEqual(['auto']);
    });
    const [auto] = await get<{ id: number }[]>('/api/admin/characters/snaptwo/snapshots');
    const r = await act({ action: 'restore', id: auto!.id });
    expect(r.ok).toBe(false);
    expect(r.lines.join()).toContain('접속 중');
    // 접속 중에도 지금 상태 저장은 됨 (서버 메모리 기준)
    room.send(MESSAGE.inventory);
    expect((await act({ action: 'snapshot', target: 'snaptwo' })).ok).toBe(true);
    await room.leave();
    expect((await act({ action: 'restore', id: 99_999 })).lines.join()).toContain('없어요');
  });

  it('자동 스냅샷은 시간 간격, 캐릭터마다 SNAPSHOT_KEEP개만', async () => {
    const store = new MemoryStore();
    const base = { characterId: 'c1', characterName: 'c1', economy: emptyEconomy() };
    expect(await store.autoSnapshot(base, 60_000)).not.toBeNull();
    expect(await store.autoSnapshot(base, 60_000)).toBeNull();
    for (let i = 0; i < SNAPSHOT_KEEP + 5; i++)
      await store.addSnapshot({ ...base, kind: 'manual', takenBy: 'gm', note: `${i}` });
    const list = await store.listSnapshots('c1', 100);
    expect(list).toHaveLength(SNAPSHOT_KEEP);
    expect(list[0]!.note).toBe(`${SNAPSHOT_KEEP + 4}`);
  });

  it('특기: 옛 스냅샷(특기 없음)은 {} 로 덮고, 숙련도가 Lv5 아래인 특기는 빼고 되돌림', () => {
    const old = economyFromJson({ gold: 5, inventory: [], decor: [], skills: emptySkills() })!;
    expect(old.perks).toEqual({});
    const low = economyFromJson({
      gold: 5,
      inventory: [],
      decor: [],
      skills: { ...emptySkills(), fishing: 700 },
      perks: { farming5: 'market', fishing5: 'patient' },
    })!;
    expect(low.perks).toEqual({ fishing5: 'patient' });
  });

  it('깨진 스냅샷은 되돌리지 않음, 가방 길이는 칸 수에 맞춤', () => {
    expect(economyFromJson(null)).toBeNull();
    expect(economyFromJson({ gold: -1, inventory: [], decor: [] })).toBeNull();
    expect(economyFromJson({ gold: 5, inventory: 'x', decor: [] })).toBeNull();
    const e = economyFromJson({
      gold: 5,
      inventory: [{ itemId: 'wood', quantity: 3 }],
      decor: [],
      bag: { size: 30, tickets: 3, questsDone: 0, progress: {} },
    })!;
    expect(e.inventory).toHaveLength(30);
    expect(countItem(e.inventory, 'wood')).toBe(3);
  });
});
