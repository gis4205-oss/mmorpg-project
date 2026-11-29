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
      }),
    ).rejects.toMatchObject({ field: 'name' });

    await store.savePositions([
      { characterId: c.id, currentMap: 'farm', x: 1.5, y: 2.5, facing: 'up' },
    ]);
    const saved = await store.findCharacterByAccount(a.id);
    expect(saved).toMatchObject({ currentMap: 'farm', x: 1.5, y: 2.5, facing: 'up', look: 2 });

    await store.touchLogin(a.id);
    expect((await db!.account.findUnique({ where: { id: a.id } }))!.lastLoginAt).toBeInstanceOf(
      Date,
    );
  });
});
