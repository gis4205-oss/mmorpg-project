// 실제 PostgreSQL로 PrismaStore 확인. DATABASE_URL에 연결되지 않으면 건너뜀
// (로컬: pnpm db:up 후 실행, CI: postgres 서비스 사용)
import { afterAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createDb } from '../src/db.ts';
import { PrismaStore } from '../src/prismaStore.ts';
import { DuplicateError } from '../src/store.ts';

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
    await db!.$disconnect();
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
    await store.saveEconomy(c.id, { gold: 500, inventoryReady: true, inventory, shipping: [] }, [
      { reason: 'start', delta: 500, balance: 500 },
    ]);
    await store.saveEconomy(
      c.id,
      {
        gold: 460,
        inventoryReady: true,
        inventory,
        shipping: [{ itemId: 'spinach', quantity: 3, day: 9 }],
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
});
