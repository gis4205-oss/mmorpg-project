import {
  addChick,
  addStock,
  newBarn,
  newCoop,
  newGreenhouse,
  plantBeds,
  emptyBag,
  emptyChest,
  emptyCollection,
  emptySkills,
  sprinklerOf,
  type DecorRecord,
  type ResidentBond,
} from '@mmo/shared';
// 실제 PostgreSQL로 PrismaStore 확인. DATABASE_URL에 연결되지 않으면 건너뜀
// (로컬: pnpm db:up 후 실행, CI: postgres 서비스 사용)
import { afterAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createDb } from '../src/db.ts';
import { PrismaStore } from '../src/prismaStore.ts';
import { DuplicateError, emptyEconomy } from '../src/store.ts';

const envFile = new URL('../../../.env', import.meta.url);
if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile);
const url = process.env.DATABASE_URL;
const db = url ? createDb(url) : null;
const reachable = db
  ? await db.$queryRaw`SELECT 1`.then(
      () => true,
      () => false,
    )
  : false;

describe.skipIf(!reachable)('PrismaStore (PostgreSQL)', () => {
  const store = new PrismaStore(db!);
  const tag = randomBytes(4).toString('hex');
  const created: string[] = [];

  afterAll(async () => {
    await db!.account.deleteMany({ where: { id: { in: created } } });
    await db!.townProject.deleteMany({ where: { id: { startsWith: `test_${tag}` } } });
    await db!.serverState.deleteMany({ where: { key: { startsWith: `test_${tag}` } } });
    await db!.$disconnect();
  });

  it('운영자 기록: 먼저 적고 결과로 마무리, 같은 요청 번호는 한 번만 / 역할로 계정 찾기', async () => {
    const a = await store.createAccount(`t${tag}gmp`, 'x');
    created.push(a.id);
    await store.setRole(a.id, 'gmplay');
    expect((await store.listAccountsByRole('gmplay')).find((x) => x.id === a.id)).toEqual({
      id: a.id,
      username: `t${tag}gmp`,
      characterName: null,
    });
    const entry = {
      actorAccountId: a.id,
      actorName: 'test',
      source: 'web' as const,
      action: 'gold',
      targetAccountId: a.id,
      targetName: 'test',
      params: { delta: 5 },
      reason: '시험',
      requestId: `test-${tag}`,
      result: 'failed' as const,
      error: '처리 중',
    };
    const id = await store.addAdminAction(entry);
    try {
      await expect(store.addAdminAction(entry)).rejects.toBeInstanceOf(DuplicateError);
      await store.finishAdminAction(id, {
        result: 'ok',
        error: null,
        params: { delta: 5, mailIds: [3] },
        before: { gold: 1 },
        after: { gold: 6 },
      });
      expect(await store.getAdminAction(id)).toMatchObject({
        result: 'ok',
        error: null,
        params: { delta: 5, mailIds: [3] },
        before: { gold: 1 },
        after: { gold: 6 },
      });
      // 되돌릴 권리는 하나만
      const claims = await Promise.all([1, 2, 3].map((by) => store.claimRevert(id, by)));
      expect(claims.filter(Boolean)).toHaveLength(1);
      const winner = claims.indexOf(true) + 1;
      await store.releaseRevert(id, winner + 1);
      expect((await store.getAdminAction(id))!.revertedBy).toBe(winner);
      await store.releaseRevert(id, winner);
      expect(await store.claimRevert(id, 9)).toBe(true);
    } finally {
      await db!.adminAction.delete({ where: { id } });
    }

    // 역할과 토큰 버전은 한 번에, 비밀번호는 확인한 뒤로 바뀐 것이 없을 때만
    await store.setRole(a.id, 'player', true);
    expect(await store.findAccount(a.id)).toMatchObject({ role: 'player', tokenVersion: 1 });
    expect(await store.changePassword(a.id, 'y', 0)).toBeNull();
    expect(await store.changePassword(a.id, 'y', 1)).toBe(2);

    // 편지 여러 통은 한 번에: 하나가 안 되면 모두 안 감
    const c = await store.createCharacter({
      accountId: a.id,
      name: `gmp${tag}`,
      look: 0,
      currentMap: 'town',
      x: 0,
      y: 0,
      facing: 'down',
      energy: 150,
      energyDay: -1,
      water: 40,
    });
    const mail = (toCharacterId: string) => ({
      toCharacterId,
      fromCharacterId: 'system',
      fromName: '운영자',
      text: '시험',
      itemId: 'wild_berry',
      quantity: 1,
      gold: 0,
    });
    const ids = await store.sendSystemMails([mail(c.id), mail(c.id)]);
    expect(ids).toHaveLength(2);
    await expect(store.sendSystemMails([mail(c.id), mail('no-such')])).rejects.toThrow();
    expect(await db!.mail.count({ where: { toCharacterId: c.id } })).toBe(2);
    // 받지 않은 것만 한 번에 지움
    await db!.mail.update({ where: { id: ids[0]! }, data: { claimedAt: new Date() } });
    expect(await store.deleteUnclaimedMails(ids)).toBe(1);
    expect(await db!.mail.count({ where: { toCharacterId: c.id } })).toBe(1);
  });

  it('운영자 하루 기록·번 골드: 그날 것만, 벌지 않은 골드는 빼고', async () => {
    const make = async (n: string) => {
      const a = await store.createAccount(`t${tag}${n}`, 'x');
      created.push(a.id);
      return store.createCharacter({
        accountId: a.id,
        name: `${n}${tag}`,
        look: 0,
        currentMap: 'town',
        x: 0,
        y: 0,
        facing: 'down',
        energy: 150,
        energyDay: -1,
        water: 40,
      });
    };
    const c = await make('dy');
    const other = await make('dz');
    const day = 86_400_000;
    const now = Date.now();
    const log = (reason: string, delta: number, ago: number) => ({
      characterId: c.id,
      reason,
      delta,
      balance: 0,
      createdAt: new Date(now - ago),
    });
    await db!.goldLog.createMany({
      data: [
        log('sell', 700, 3 * day),
        log('start', 500, 1000),
        log('admin', 9000, 1000),
        log('houseFund', 400, 1000),
        log('buy', -50, 1000),
        log('sell', 100, 1000),
        log('ship', 300, 1000),
      ],
    });
    await store.saveReport({ reporterId: other.id, targetId: c.id, reason: '도배' });
    await store.sendSystemMail({
      toCharacterId: c.id,
      fromCharacterId: other.id,
      fromName: '새벽',
      text: 'x',
      quantity: 0,
      gold: 10,
    });
    const r = await store.dayRecords(
      { characterId: c.id, accountId: c.accountId },
      new Date(now - day),
      new Date(now + day),
    );
    expect(r.gold.map((g) => g.reason)).toEqual([
      'start',
      'admin',
      'houseFund',
      'buy',
      'sell',
      'ship',
    ]);
    expect(r.goldCut).toBe(false);
    expect(r.reports).toMatchObject([{ targetName: c.name, reporterName: other.name }]);
    expect(r.mails).toMatchObject([{ fromName: '새벽', gold: 10, claimedAt: null }]);
    expect([r.actions, r.snapshots, r.feedback]).toEqual([[], [], []]);
    const gains = await store.goldGains(new Date(now - 8 * day), new Date(now - day));
    expect(gains.find((g) => g.name === c.name)).toEqual({
      name: c.name,
      recent: 400,
      before: 700,
      topReason: 'ship',
    });
    expect(gains.some((g) => g.name === other.name)).toBe(false);
  });

  it('주민 사이: 모든 칸이 그대로 왕복 (저장 목록에 빠진 칸이 없게)', async () => {
    const a = await store.createAccount(`t${tag}rb`, 'x');
    created.push(a.id);
    const c = await store.createCharacter({
      accountId: a.id,
      name: `rb${tag}`,
      look: 0,
      currentMap: 'town',
      x: 0,
      y: 0,
      facing: 'down',
      energy: 150,
      energyDay: -1,
      water: 40,
    });
    // Required: 새 칸을 만들면 여기에도 적어야 형 검사를 지나감 → 저장 목록에서 빠지면 아래 비교에서 걸림
    const full: Required<ResidentBond> = {
      points: 260,
      talkDay: 9,
      gifted: 2,
      chats: [1, 2],
      bday: 8,
      thanked: 8,
      walkDay: 7,
      hiDay: 6,
      relay: 5,
      relayDone: 5,
      bouquetDay: 4,
      giftDay: 3,
      favKnown: true,
      favGifts: 2,
      vaseSent: true,
      replied: 12,
      replyPick: 1,
      errands: { grocer: { ch: 1, day: 3 } },
      tale: { n: 4, f: 2, g: 1, day: 9 },
      tale2: { n: 1, day: 9 },
      pal: { n: 4, day: 9, pick: 'potato', c: 1, g: 1, said: 12, i: 2, walk: 13 },
      starTold: 5,
      starSaid: true,
      lightSaid: true,
      news: ['coop', 'cow'],
      newsDay: 9,
    };
    await store.saveEconomy(c.id, { ...emptyEconomy(), residents: { bori: full } }, []);
    expect((await store.loadEconomy(c.id)).residents?.bori).toEqual(full);
  });

  it('마을 전시실에 맡긴 기록이 있는 캐릭터만 읽음', async () => {
    const ids: string[] = [];
    for (const k of ['m', 'n']) {
      const a = await store.createAccount(`t${tag}${k}`, 'x');
      created.push(a.id);
      const c = await store.createCharacter({
        accountId: a.id,
        name: `${k}${tag}`,
        look: 0,
        currentMap: 'town',
        x: 0,
        y: 0,
        facing: 'down',
        energy: 150,
        energyDay: -1,
        water: 40,
      });
      ids.push(c.id);
      const collection = emptyCollection();
      if (k === 'm') collection.museum = { old_coin: 1234 };
      // 통발도 같은 도감 JSON에 (걸린 것까지 그대로 왕복)
      const traps = { beach: { n: 2, readyDay: 7, got: [{ itemId: 'blue_crab', quantity: 2 }] } };
      if (k === 'n') collection.traps = traps;
      await store.saveEconomy(c.id, { ...emptyEconomy(), collection }, []);
      const back = (await store.loadEconomy(c.id)).collection;
      expect(back?.traps).toEqual(k === 'n' ? traps : undefined);
    }
    const rows = (await store.museumRows()).filter((r) => ids.includes(r.characterId));
    expect(rows).toEqual([{ characterId: ids[0], name: `m${tag}`, museum: { old_coin: 1234 } }]);
  });

  it('계정·캐릭터 만들기, 중복 막기, 위치 저장', async () => {
    const a = await store.createAccount(`t${tag}a`, '$argon2id$fake');
    created.push(a.id);
    await expect(store.createAccount(`t${tag}a`, 'x')).rejects.toBeInstanceOf(DuplicateError);

    const c = await store.createCharacter({
      accountId: a.id,
      name: `T${tag}`,
      look: 2,
      currentMap: 'town',
      x: 100,
      y: 200,
      facing: 'down',
      energy: 150,
      energyDay: -1,
      water: 40,
    });
    await expect(
      store.createCharacter({ ...c, accountId: a.id, name: 'other' + tag }),
    ).rejects.toMatchObject({ field: 'character' });

    // 첫 밭은 캐릭터와 한 번에: 이름이 겹쳐 못 만들면 밭도 없음, 밭에 이미 무엇이 있으면 그대로
    const tile = (x: number) => ({
      x,
      y: 1,
      crop: 'carrot',
      growth: 9,
      wateredDay: 3,
      withered: false,
      day: 3,
    });
    const f = await store.createAccount(`t${tag}f`, 'x');
    created.push(f.id);
    const { id, ...born } = { ...c, accountId: f.id };
    expect(id).toBe(c.id);
    await expect(store.createCharacter(born, [tile(1)])).rejects.toMatchObject({ field: 'name' });
    expect(await store.loadFarm(f.id)).toEqual([]);
    await store.saveFarm(f.id, [tile(5)]);
    await store.createCharacter({ ...born, name: `F${tag}` }, [tile(1), tile(2)]);
    expect((await store.loadFarm(f.id)).map((t) => t.x)).toEqual([5]);
    const g = await store.createAccount(`t${tag}g`, 'x');
    created.push(g.id);
    await store.createCharacter({ ...born, accountId: g.id, name: `G${tag}` }, [tile(1), tile(2)]);
    expect((await store.loadFarm(g.id)).length).toBe(2);

    const b = await store.createAccount(`t${tag}b`, 'x');
    created.push(b.id);
    // 이름은 대소문자 구분 없이 하나
    await expect(
      store.createCharacter({
        accountId: b.id,
        name: `t${tag}`,
        look: 0,
        currentMap: 'town',
        x: 0,
        y: 0,
        facing: 'down',
        energy: 150,
        energyDay: -1,
        water: 40,
      }),
    ).rejects.toMatchObject({ field: 'name' });

    await store.savePositions([
      {
        characterId: c.id,
        currentMap: 'farm',
        x: 1.5,
        y: 2.5,
        facing: 'up',
        energy: 99,
        energyDay: 7,
        water: 12,
      },
    ]);
    const saved = await store.findCharacterByAccount(a.id);
    expect(saved).toMatchObject({
      currentMap: 'farm',
      x: 1.5,
      y: 2.5,
      facing: 'up',
      look: 2,
      energy: 99,
      energyDay: 7,
      water: 12,
    });

    // 농장 칸: 통째로 저장하고 다시 읽기
    const tiles = [
      { x: 15, y: 19, crop: 'spinach', growth: 2, wateredDay: 6, withered: false, day: 7 },
      { x: 16, y: 19, crop: null, growth: 0, wateredDay: -1, withered: false, day: 7 },
    ];
    await store.saveFarm(a.id, tiles);
    await store.saveFarm(a.id, tiles.slice(0, 1));
    expect(await store.loadFarm(a.id)).toEqual(tiles.slice(0, 1));

    // 골드·인벤토리·출하함 + 골드 기록을 한 번에
    const inventory = Array.from({ length: 24 }, () => null) as ({
      itemId: string;
      quantity: number;
    } | null)[];
    inventory[0] = { itemId: 'hoe', quantity: 1 };
    inventory[5] = { itemId: 'spinach_seed', quantity: 12 };
    await store.saveEconomy(
      c.id,
      {
        gold: 500,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'start', delta: 500, balance: 500 }],
    );
    await store.saveEconomy(
      c.id,
      {
        gold: 460,
        inventoryReady: true,
        inventory,
        shipping: [{ itemId: 'spinach', quantity: 3, day: 9 }],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      [{ reason: 'buy', delta: -40, balance: 460, detail: 'spinach_seed x2' }],
    );
    const eco = await store.loadEconomy(c.id);
    expect(eco).toMatchObject({
      gold: 460,
      inventoryReady: true,
      shipping: [{ itemId: 'spinach', quantity: 3, day: 9 }],
    });
    expect(eco.inventory[5]).toEqual({ itemId: 'spinach_seed', quantity: 12 });
    expect(eco.inventory[1]).toBeNull();
    const logs = await store.goldLogs(c.id);
    expect(logs.reduce((sum, l) => sum + l.delta, 0)).toBe(eco.gold);

    await store.touchLogin(a.id);
    expect((await db!.account.findUnique({ where: { id: a.id } }))!.lastLoginAt).toBeInstanceOf(
      Date,
    );
  });

  it('친구: 한쪽 추가, 목록(서로 여부), 농장 방문 허락, 두 명 경제를 한 번에 저장', async () => {
    const mk = async (k: string) => {
      const acc = await store.createAccount(`f${tag}${k}`, 'x');
      created.push(acc.id);
      const ch = await store.createCharacter({
        accountId: acc.id,
        name: `F${tag}${k}`,
        look: 0,
        currentMap: 'town',
        x: 0,
        y: 0,
        facing: 'down',
        energy: 150,
        energyDay: -1,
        water: 40,
      });
      return { acc, ch };
    };
    const a = await mk('a');
    const b = await mk('b');
    expect((await store.findCharacterByName(`f${tag}a`))?.id).toBe(a.ch.id);

    await store.addFriend(a.ch.id, b.ch.id);
    await store.addFriend(a.ch.id, b.ch.id); // 두 번 해도 하나
    expect(await store.listFriends(a.ch.id)).toEqual([
      {
        characterId: b.ch.id,
        accountId: b.acc.id,
        name: b.ch.name,
        added: true,
        addedMe: false,
        helper: false,
        helps: false,
        island: 'classic',
      },
    ]);
    // 밭일 맡기기: 내가 추가한 친구에게만, 친구를 지웠다 다시 추가하면 꺼진 채로
    expect(await store.setHelper(b.ch.id, a.ch.id, true)).toBe(false);
    expect(await store.setHelper(a.ch.id, b.ch.id, true)).toBe(true);
    expect(await store.listHelpers(a.ch.id)).toEqual([b.ch.id]);
    expect(await store.listFriends(a.ch.id)).toMatchObject([{ helper: true, helps: false }]);
    expect(await store.listFriends(b.ch.id)).toMatchObject([{ helper: false, helps: true }]);
    await store.addFriend(a.ch.id, b.ch.id); // 이미 친구면 맡긴 것 그대로
    expect(await store.listHelpers(a.ch.id)).toEqual([b.ch.id]);
    await store.removeFriend(a.ch.id, b.ch.id);
    await store.addFriend(a.ch.id, b.ch.id);
    expect(await store.listHelpers(a.ch.id)).toEqual([]);
    // b의 목록에도 a가 보임 (나를 추가한 사람)
    expect(await store.listFriends(b.ch.id)).toMatchObject([
      { characterId: a.ch.id, added: false, addedMe: true },
    ]);
    expect(await store.friendedBy(b.ch.id)).toEqual([a.ch.id]);
    // a가 b를 추가했으니 b는 a의 농장에 갈 수 있음 (반대는 안 됨)
    expect(await store.canVisitFarm(a.acc.id, b.acc.id)).toBe(true);
    expect(await store.canVisitFarm(b.acc.id, a.acc.id)).toBe(false);

    await store.addFriend(b.ch.id, a.ch.id);
    expect((await store.listFriends(a.ch.id))[0]).toMatchObject({ added: true, addedMe: true });
    await store.removeFriend(a.ch.id, b.ch.id);
    expect(await store.canVisitFarm(a.acc.id, b.acc.id)).toBe(false);

    const inv = (id: string | null) => {
      const i = Array.from({ length: 24 }, () => null) as ({
        itemId: string;
        quantity: number;
      } | null)[];
      if (id) i[0] = { itemId: id, quantity: 3 };
      return i;
    };
    await store.saveEconomies([
      {
        characterId: a.ch.id,
        economy: {
          gold: 10,
          inventoryReady: true,
          inventory: inv(null),
          shipping: [],
          skills: emptySkills(),
          gathered: {},
          farmLevel: 0,
          decor: [],
          bag: emptyBag(),
        },
        logs: [{ reason: 'trade', delta: 10, balance: 10 }],
      },
      {
        characterId: b.ch.id,
        economy: {
          gold: 0,
          inventoryReady: true,
          inventory: inv('potato'),
          shipping: [],
          skills: emptySkills(),
          gathered: {},
          farmLevel: 0,
          decor: [],
          bag: emptyBag(),
        },
        logs: [],
      },
    ]);
    expect((await store.loadEconomy(a.ch.id)).gold).toBe(10);
    expect((await store.loadEconomy(b.ch.id)).inventory[0]).toEqual({
      itemId: 'potato',
      quantity: 3,
    });
  });

  it('마을 의뢰: 기여를 더하고, 달성 기록과 함께 다시 읽기', async () => {
    const acc = await store.createAccount(`p${tag}`, 'x');
    created.push(acc.id);
    const ch = await store.createCharacter({
      accountId: acc.id,
      name: `P${tag}`,
      look: 0,
      currentMap: 'town',
      x: 0,
      y: 0,
      facing: 'down',
      energy: 150,
      energyDay: -1,
      water: 40,
    });
    const projectId = `test_${tag}`;
    const inventory = Array.from({ length: 24 }, () => null);
    const economy = (gold: number) => ({
      characterId: ch.id,
      economy: {
        gold,
        inventoryReady: true,
        inventory,
        shipping: [],
        skills: emptySkills(),
        gathered: {},
        farmLevel: 0,
        decor: [],
        bag: emptyBag(),
      },
      logs: [{ reason: 'project' as const, delta: 10, balance: gold }],
    });
    await store.saveContribution(
      { projectId, characterId: ch.id, goalIndex: 0, add: 2 },
      economy(10),
    );
    await store.saveContribution(
      { projectId, characterId: ch.id, goalIndex: 0, add: 3, completeProject: true },
      economy(20),
    );
    const rec = await store.loadTownProjects();
    expect(rec.completed).toContain(projectId);
    expect(rec.contributions.filter((c) => c.projectId === projectId)).toEqual([
      { projectId, characterId: ch.id, name: ch.name, goalIndex: 0, amount: 5 },
    ]);
    expect((await store.loadEconomy(ch.id)).gold).toBe(20);
  });

  it('숙련도 XP와 오늘 채집한 지점을 경제와 함께 저장', async () => {
    const acc = await store.createAccount(`s${tag}`, 'x');
    created.push(acc.id);
    const ch = await store.createCharacter({
      accountId: acc.id,
      name: `S${tag}`,
      look: 0,
      currentMap: 'town',
      x: 0,
      y: 0,
      facing: 'down',
      energy: 150,
      energyDay: -1,
      water: 40,
    });
    const before = await store.loadEconomy(ch.id);
    expect(before.skills).toEqual(emptySkills());
    expect(before.gathered).toEqual({});
    expect(before.pet).toBeNull();
    const pet = {
      kind: 'cat' as const,
      coat: 'calico',
      name: '나비',
      hearts: 4,
      petDay: 7,
      fedDay: 6,
      giftDay: -1,
    };
    const coop = { ...addChick(newCoop(3), '콩이', 'brown', 3), feed: 4, eggs: 2 };
    const greenhouse = { ...plantBeds(newGreenhouse(3), 'pumpkin', 2).greenhouse, water: 5 };
    const barn = { ...addStock(newBarn(3), 'cow', '별이', 'brown', 3), feed: 2 };
    await store.saveEconomy(
      ch.id,
      {
        ...before,
        skills: { farming: 120, foraging: 30, fishing: 0, cooking: 5 },
        gathered: { 'forest:g1': 7, 'hill:g3': 7 },
        farmLevel: 2,
        decor: [],
        bag: emptyBag(),
        // 주민 생일 선물 날짜·물고기 크기 기록도 다시 읽혀야 함 (빠지면 생일 선물을 또 받음)
        residents: { solip: { points: 60, talkDay: 9, gifted: 0, bday: 9, thanked: 9 } },
        collection: { found: { crucian: 1 }, rewarded: 0, filled: true, sizes: { crucian: 23.4 } },
        pet,
        coop,
        greenhouse,
        barn,
      },
      [],
    );
    const after = await store.loadEconomy(ch.id);
    expect(after.pet).toEqual(pet);
    expect(after.coop).toEqual(coop);
    expect(after.greenhouse).toEqual(greenhouse);
    expect(after.barn).toEqual(barn);
    // undefined면 그대로 두고, null이면 지움
    const unknown = { pet: undefined, coop: undefined, greenhouse: undefined, barn: undefined };
    await store.saveEconomy(ch.id, { ...after, ...unknown }, []);
    expect(await store.loadEconomy(ch.id)).toMatchObject({ pet, coop, greenhouse, barn });
    const none = { pet: null, coop: null, greenhouse: null, barn: null };
    await store.saveEconomy(ch.id, { ...after, ...none }, []);
    expect(await store.loadEconomy(ch.id)).toMatchObject(none);
    expect(after.residents?.solip?.bday).toBe(9);
    expect(after.residents?.solip?.thanked).toBe(9);
    expect(after.collection?.sizes).toEqual({ crucian: 23.4 });
    expect(after.skills).toEqual({ farming: 120, foraging: 30, fishing: 0, cooking: 5 });
    expect(after.gathered).toEqual({ 'forest:g1': 7, 'hill:g3': 7 });
    expect(after.farmLevel).toBe(2);

    // 스프링클러 칸도 농장과 함께 저장
    const tiles = [
      {
        x: 5,
        y: 19,
        crop: null,
        growth: 0,
        wateredDay: -1,
        withered: false,
        day: 7,
        sprinkler: true,
      },
      { x: 5, y: 18, crop: 'potato', growth: 1, wateredDay: -1, withered: false, day: 7 },
      // 넓은 스프링클러: 종류는 growth에
      {
        x: 9,
        y: 9,
        crop: null,
        growth: 1,
        wateredDay: -1,
        withered: false,
        day: 7,
        sprinkler: true,
      },
    ];
    await store.saveFarm(acc.id, tiles);
    const farm = await store.loadFarm(acc.id);
    expect(sprinklerOf(farm.find((t) => t.y === 19))?.itemId).toBe('sprinkler');
    expect(sprinklerOf(farm.find((t) => t.y === 9))?.itemId).toBe('sprinkler_wide');
    expect(farm.find((t) => t.y === 18)?.sprinkler).toBeUndefined();
  });

  it('꾸미기·보관 상자: withDecor일 때만 가방과 같이 저장', async () => {
    const acc = await store.createAccount(`d${tag}`, 'x');
    created.push(acc.id);
    const ch = await store.createCharacter({
      accountId: acc.id,
      name: `D${tag}`,
      look: 0,
      currentMap: 'farm',
      x: 0,
      y: 0,
      facing: 'down',
      energy: 150,
      energyDay: -1,
      water: 40,
    });
    const base = await store.loadEconomy(ch.id);
    const items = emptyChest();
    items[3] = { itemId: 'wood', quantity: 20 };
    const decor: DecorRecord[] = [
      { x: 19, y: 12, kind: 'fence' },
      { x: 17, y: 12, kind: 'chest', items },
      // 집 안 같은 칸 (맵이 다르면 따로)
      { x: 19, y: 12, kind: 'bed', map: 'house' },
      // 탁본·어항의 물고기는 label 칸에
      { x: 6, y: 2, kind: 'fish_print', map: 'house', label: 'crucian:21.5' },
    ];
    await store.saveEconomy(ch.id, { ...base, decor }, [], true);
    const saved = await store.loadEconomy(ch.id);
    expect(saved.decor).toHaveLength(4);
    expect(saved.decor.find((d) => d.kind === 'fish_print')?.label).toBe('crucian:21.5');
    expect(saved.decor.find((d) => d.kind === 'bed')?.map).toBe('house');
    expect(saved.decor.find((d) => d.kind === 'fence')?.map).toBeUndefined();
    expect(saved.decor.find((d) => d.kind === 'chest')?.items?.[3]).toEqual({
      itemId: 'wood',
      quantity: 20,
    });
    expect(saved.decor.find((d) => d.kind === 'fence')?.items).toBeUndefined();
    // withDecor 없이 저장하면 (마을에서 사고팔기 등) 꾸미기는 그대로
    await store.saveEconomy(ch.id, { ...saved, gold: 7, decor: [] }, []);
    const kept = await store.loadEconomy(ch.id);
    expect(kept.gold).toBe(7);
    expect(kept.decor).toHaveLength(4);
  });

  it('가방 확장: 칸 수만큼 가방을 읽고, 진행을 저장', async () => {
    const acc = await store.createAccount(`b${tag}`, 'x');
    created.push(acc.id);
    const ch = await store.createCharacter({
      accountId: acc.id,
      name: `B${tag}`,
      look: 0,
      currentMap: 'town',
      x: 0,
      y: 0,
      facing: 'down',
      energy: 150,
      energyDay: -1,
      water: 40,
    });
    const base = await store.loadEconomy(ch.id);
    expect(base.bag.size).toBe(24);
    expect(base.inventory).toHaveLength(24);
    const inventory = [...base.inventory, null, null, null, null, null, null];
    inventory[29] = { itemId: 'wood', quantity: 5 };
    await store.saveEconomy(
      ch.id,
      { ...base, inventory, bag: { size: 30, tickets: 3, questsDone: 0, progress: { wood: 7 } } },
      [],
    );
    const after = await store.loadEconomy(ch.id);
    expect(after.bag).toEqual({ size: 30, tickets: 3, questsDone: 0, progress: { wood: 7 } });
    expect(after.inventory).toHaveLength(30);
    expect(after.inventory[29]).toEqual({ itemId: 'wood', quantity: 5 });
  });

  it('집 넓히기·시세: 단계·저금통·공사·상량한 날, 웃돈 기록, 출하 값을 저장하고 다시 읽기', async () => {
    const acc = await store.createAccount(`h${tag}`, 'x');
    created.push(acc.id);
    const ch = await store.createCharacter({
      accountId: acc.id,
      name: `H${tag}`,
      look: 0,
      currentMap: 'town',
      x: 0,
      y: 0,
      facing: 'down',
      energy: 150,
      energyDay: -1,
      water: 40,
    });
    const base = await store.loadEconomy(ch.id);
    await store.saveEconomy(
      ch.id,
      {
        ...base,
        house: {
          wall: 'wall_cream',
          floor: 'floor_wood',
          level: 2,
          fund: 300,
          raised: 41,
          // 바깥 꾸밈: 산 것은 저장, 처음 것(크림 회벽)은 저장하지 않음
          owned: ['roof_plum', 'mailbox_shell', 'nameplate_log'],
          roof: 'roof_plum',
          siding: 'siding_cream',
          mailbox: 'mailbox_shell',
          nameplate: 'nameplate_log',
        },
        market: { day: 20800, bonus: 120 },
        shipping: [{ itemId: 'potato', quantity: 4, day: 7, value: 480 }],
      },
      [],
    );
    const after = await store.loadEconomy(ch.id);
    expect(after.house).toMatchObject({
      level: 2,
      fund: 300,
      raised: 41,
      owned: ['roof_plum', 'mailbox_shell', 'nameplate_log'],
      roof: 'roof_plum',
      mailbox: 'mailbox_shell',
      nameplate: 'nameplate_log',
    });
    expect(after.house?.siding).toBeUndefined();
    expect(after.market).toEqual({ day: 20800, bonus: 120 });
    expect(after.shipping).toEqual([{ itemId: 'potato', quantity: 4, day: 7, value: 480 }]);
  });

  it('플레이테스트 의견: 저장하고 날짜 이후만 읽기', async () => {
    const before = new Date(Date.now() - 1000);
    await store.addFeedback({
      accountId: `fb-${tag}`,
      characterName: `F${tag}`,
      kind: 'bug',
      text: `test ${tag}`,
      map: '마을 광장',
      tileX: 3,
      tileY: 4,
      gameTime: '1년차 봄 1일 06:00',
      appVersion: 'test',
    });
    const mine = (await store.listFeedback(before)).filter((f) => f.text === `test ${tag}`);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ kind: 'bug', tileX: 3, client: undefined });
    expect(
      (await store.listFeedback(new Date(Date.now() + 60_000))).some(
        (f) => f.text === `test ${tag}`,
      ),
    ).toBe(false);
    await db!.feedback.deleteMany({ where: { accountId: `fb-${tag}` } });
  });

  it('우편함: 보내기와 받기를 가방과 한 트랜잭션으로, 두 번 받기는 거부', async () => {
    const mk = async (k: string) => {
      const acc = await store.createAccount(`${k}${tag}`, 'x');
      created.push(acc.id);
      return store.createCharacter({
        accountId: acc.id,
        name: `${k.toUpperCase()}${tag}`,
        look: 0,
        currentMap: 'town',
        x: 0,
        y: 0,
        facing: 'down',
        energy: 150,
        energyDay: -1,
        water: 40,
      });
    };
    const a = await mk('ma');
    const b = await mk('mb');
    const ea = await store.loadEconomy(a.id);
    await store.sendMail(
      {
        toCharacterId: b.id,
        fromCharacterId: a.id,
        fromName: a.name,
        text: '안녕',
        itemId: 'wood',
        quantity: 3,
        gold: 20,
      },
      {
        characterId: a.id,
        economy: { ...ea, gold: 70 },
        logs: [{ reason: 'mail', delta: -30, balance: 70 }],
      },
    );
    expect((await store.loadEconomy(a.id)).gold).toBe(70);
    expect(await store.countMail(b.id)).toEqual({ total: 1, unread: 1 });
    const [m] = await store.listMail(b.id, true);
    expect(m).toMatchObject({ fromName: a.name, itemId: 'wood', quantity: 3, gold: 20 });
    expect(await store.countMail(b.id)).toEqual({ total: 1, unread: 0 });
    expect(await store.deleteMail(m!.id, b.id)).toBe(false);

    const eb = await store.loadEconomy(b.id);
    const save = (gold: number) => ({
      characterId: b.id,
      economy: { ...eb, gold },
      logs: [{ reason: 'mail' as const, delta: 20, balance: gold }],
    });
    expect(await store.claimMail(m!.id, b.id, save(20))).toBe(true);
    // 두 번째 받기: 아무것도 저장하지 않음 (골드가 그대로 20)
    expect(await store.claimMail(m!.id, b.id, save(40))).toBe(false);
    expect((await store.loadEconomy(b.id)).gold).toBe(20);
    expect(await store.claimMail(m!.id, a.id, save(40))).toBe(false);
    expect(await store.deleteMail(m!.id, b.id)).toBe(true);
    expect(await store.countMail(b.id)).toEqual({ total: 0, unread: 0 });
  });

  it('claimServerState: 키를 처음 넣을 때만 편지도 (동시에 해도 한 통)', async () => {
    const acc = await store.createAccount(`cl${tag}`, 'x');
    created.push(acc.id);
    const c = await store.createCharacter({
      accountId: acc.id,
      name: `CL${tag}`,
      look: 0,
      currentMap: 'town',
      x: 0,
      y: 0,
      facing: 'down',
      energy: 150,
      energyDay: -1,
      water: 40,
    });
    const mail = {
      toCharacterId: c.id,
      fromCharacterId: 'system',
      fromName: '약초꾼 솔잎',
      text: '고마워요',
      itemId: 'camellia_tea',
      quantity: 1,
      gold: 0,
    };
    const key = `test_${tag}_thanks`;
    const results = await Promise.all([
      store.claimServerState(key, true, [mail]),
      store.claimServerState(key, true, [mail]),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await store.claimServerState(key, true, [mail])).toBe(false);
    expect(await store.getServerState(key)).toBe(true);
    expect((await store.listMail(c.id)).length).toBe(1);
  });

  it('사진 ♥: 하루 한 번과 사진마다 수를 함께 (동시에 눌러도 하나), 도감 편지·꽃 답례 기록 저장', async () => {
    const mk = async (n: string) => {
      const acc = await store.createAccount(`${n}${tag}`, 'x');
      created.push(acc.id);
      return store.createCharacter({
        accountId: acc.id,
        name: `${n.toUpperCase()}${tag}`,
        look: 0,
        currentMap: 'town',
        x: 0,
        y: 0,
        facing: 'down',
        energy: 150,
        energyDay: -1,
        water: 40,
      });
    };
    const owner = await mk('po');
    const guest = await mk('pg');
    // 처음 (줄이 없음): 두 접속이 같이 눌러도 하나만
    const first = await Promise.all([
      store.addPhotoLike(owner.id, guest.id, 5, 'k1'),
      store.addPhotoLike(owner.id, guest.id, 5, 'k1'),
    ]);
    expect(first.filter(Boolean)).toHaveLength(1);
    expect(await store.addPhotoLike(owner.id, guest.id, 5, 'k2')).toBe(false);
    // 다음 날, 방명록 ♥로 이미 있는 줄에도 더함
    await store.saveHouseGuest(owner.id, guest.id, { liked: true, note: '안녕' });
    expect(await store.addPhotoLike(owner.id, guest.id, 6, 'k1')).toBe(true);
    expect(await store.addPhotoLike(owner.id, guest.id, 7, 'k2')).toBe(true);
    expect(await store.photoHearts(owner.id)).toEqual({ k1: 2, k2: 1 });
    // 이번 주 ♥: 같은 주면 더하고, 주가 바뀌면 1부터, 주를 안 주면 그대로
    const g2 = await mk('pw');
    const g3 = await mk('px');
    // 게시판에는 지금도 걸린 사진만 (p:b·p:c를 액자에 걸어 둠)
    const eco0 = await store.loadEconomy(owner.id);
    await store.saveEconomy(
      owner.id,
      {
        ...eco0,
        decor: [
          { x: 6, y: 2, kind: 'photo_frame', map: 'house', label: 'p:b' },
          { x: 8, y: 2, kind: 'photo_frame', map: 'house', label: 'p:c' },
        ],
      },
      [],
      true,
    );
    const mine = [owner.id];
    expect(await store.addPhotoLike(owner.id, g2.id, 8, 'k1', { week: 'w1', label: 'p:a' })).toBe(
      true,
    );
    expect(await store.addPhotoLike(owner.id, g3.id, 8, 'k1', { week: 'w1', label: 'p:b' })).toBe(
      true,
    );
    expect(await store.weeklyPhotos('w1', 3, guest.id, mine)).toEqual([
      { ownerId: owner.id, name: owner.name, label: 'p:b', likes: 2 },
    ]);
    // 갈 수 없는 집(owners에 없음)은 안 보임
    expect(await store.weeklyPhotos('w1', 3, guest.id, [guest.id])).toEqual([]);
    expect(await store.addPhotoLike(owner.id, g2.id, 9, 'k1', { week: 'w2', label: 'p:c' })).toBe(
      true,
    );
    expect(await store.addPhotoLike(owner.id, g3.id, 9, 'k1')).toBe(true);
    expect(await store.weeklyPhotos('w1', 3, guest.id, mine)).toEqual([]);
    expect(await store.weeklyPhotos('w2', 3, guest.id, mine)).toEqual([
      { ownerId: owner.id, name: owner.name, label: 'p:c', likes: 1 },
    ]);
    // 월요일 0시 무렵 지난주(w1) ♥가 늦게 와도 이번 주(w2) 수·사진은 그대로 (전체 수만 +1)
    const g4 = await mk('py');
    expect(await store.addPhotoLike(owner.id, g4.id, 10, 'k1', { week: 'w1', label: 'p:b' })).toBe(
      true,
    );
    expect(await store.weeklyPhotos('w2', 3, guest.id, mine)).toEqual([
      { ownerId: owner.id, name: owner.name, label: 'p:c', likes: 1 },
    ]);
    // 주인이 공개하면 갈 수 없는 사람에게도 보이고, 어느 쪽이든 차단이 있으면 안 보임
    expect(await store.weeklyPhotos('w2', 3, g4.id, [])).toEqual([]);
    expect(await store.photoPublic(owner.id)).toBe(false);
    await store.setPhotoPublic(owner.id, true);
    expect(await store.photoPublic(owner.id)).toBe(true);
    expect((await store.weeklyPhotos('w2', 3, g4.id, [])).map((r) => r.label)).toEqual(['p:c']);
    // 오늘 나를 내보낸 집은 공개해도 뺌
    expect(await store.weeklyPhotos('w2', 3, g4.id, [], [owner.id])).toEqual([]);
    await store.setBlock(owner.id, g4.id, true);
    expect(await store.weeklyPhotos('w2', 3, g4.id, [])).toEqual([]);
    await store.setBlock(owner.id, g4.id, false);
    await store.setBlock(g4.id, owner.id, true);
    expect(await store.weeklyPhotos('w2', 3, g4.id, [])).toEqual([]);
    // 액자에서 내린 사진은 게시판에서 빠짐
    await store.saveEconomy(
      owner.id,
      { ...(await store.loadEconomy(owner.id)), decor: [] },
      [],
      true,
    );
    expect(await store.weeklyPhotos('w2', 3, guest.id, mine)).toEqual([]);
    // 앞의 2개 + 이번 주 다섯
    expect((await store.photoHearts(owner.id)).k1).toBe(7);
    // 줄 차례는 정해져 있지 않음 → 첫 손님 줄을 찾아서
    const row = (await store.listHouseGuests(owner.id)).find((r) => r.characterId === guest.id);
    expect(row).toMatchObject({ liked: true, note: '안녕', photoLikes: 3 });

    // 편지 모음첩(도감 JSON)과 좋아하는 꽃 답례 기록이 다시 읽힘
    const before = await store.loadEconomy(owner.id);
    const note = {
      r: 'bori',
      d: 33,
      s: 'autumn' as const,
      w: 'rain' as const,
      h: 1,
      f: 4,
      p: 3,
      g: true as const,
    };
    await store.saveEconomy(
      owner.id,
      {
        ...before,
        collection: { found: {}, rewarded: 0, filled: true, letters: [note] },
        residents: {
          solip: {
            points: 300,
            talkDay: -1,
            gifted: 0,
            favKnown: true,
            favGifts: 3,
            vaseSent: true,
          },
        },
      },
      [],
    );
    const after = await store.loadEconomy(owner.id);
    expect(after.collection?.letters).toEqual([note]);
    expect(after.residents?.solip).toMatchObject({ favGifts: 3, vaseSent: true });
  });
});
