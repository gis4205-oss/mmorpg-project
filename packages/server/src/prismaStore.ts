import { Prisma } from './generated/prisma/client.ts';
import { emptyInventory, type FarmTileRecord } from '@mmo/shared';
import type { Db } from './db.ts';
import {
  DuplicateError,
  type CharacterRecord,
  type Economy,
  type GoldLogEntry,
  type PositionUpdate,
  type Store,
} from './store.ts';

/** Prisma 고유 제약 위반(P2002)을 DuplicateError로 바꿈 */
function rethrowDuplicate(err: unknown, field: DuplicateError['field']): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    throw new DuplicateError(field);
  }
  throw err;
}

export class PrismaStore implements Store {
  readonly kind = 'postgres';

  constructor(private db: Db) {}

  async createAccount(username: string, passwordHash: string) {
    try {
      return await this.db.account.create({ data: { username, passwordHash } });
    } catch (err) {
      rethrowDuplicate(err, 'username');
    }
  }

  findAccountByUsername(username: string) {
    return this.db.account.findUnique({ where: { username } });
  }

  findAccount(id: string) {
    return this.db.account.findUnique({ where: { id } });
  }

  async touchLogin(accountId: string) {
    await this.db.account.update({ where: { id: accountId }, data: { lastLoginAt: new Date() } });
  }

  async createCharacter(data: Omit<CharacterRecord, 'id'>) {
    if (await this.db.character.findUnique({ where: { accountId: data.accountId } })) {
      throw new DuplicateError('character');
    }
    // 이름은 대소문자 구분 없이 하나만 (DB 고유 제약은 대소문자를 구분하므로 먼저 확인)
    const same = await this.db.character.findFirst({
      where: { name: { equals: data.name, mode: 'insensitive' } },
    });
    if (same) throw new DuplicateError('name');
    try {
      return await this.db.character.create({ data });
    } catch (err) {
      rethrowDuplicate(err, 'name');
    }
  }

  findCharacterByAccount(accountId: string) {
    return this.db.character.findUnique({ where: { accountId } });
  }

  async savePositions(updates: PositionUpdate[]) {
    if (updates.length === 0) return;
    await this.db.$transaction(
      updates.map((u) =>
        this.db.character.update({
          where: { id: u.characterId },
          data: {
            currentMap: u.currentMap,
            x: u.x,
            y: u.y,
            facing: u.facing,
            energy: u.energy,
            energyDay: u.energyDay,
            water: u.water,
          },
        }),
      ),
    );
  }

  async loadFarm(ownerId: string): Promise<FarmTileRecord[]> {
    const rows = await this.db.farmTile.findMany({ where: { ownerId } });
    return rows.map(({ ownerId: _o, ...t }) => t);
  }

  async saveFarm(ownerId: string, tiles: FarmTileRecord[]) {
    // 칸 수가 많지 않아서(최대 백여 칸) 통째로 바꿈
    await this.db.$transaction([
      this.db.farmTile.deleteMany({ where: { ownerId } }),
      this.db.farmTile.createMany({ data: tiles.map((t) => ({ ownerId, ...t })) }),
    ]);
  }

  async loadEconomy(characterId: string): Promise<Economy> {
    const c = await this.db.character.findUnique({
      where: { id: characterId },
      select: { gold: true, inventoryReady: true, inventory: true, shipping: true },
    });
    const inventory = emptyInventory();
    for (const s of c?.inventory ?? []) {
      if (s.slotIndex >= 0 && s.slotIndex < inventory.length) {
        inventory[s.slotIndex] = { itemId: s.itemId, quantity: s.quantity };
      }
    }
    return {
      gold: c?.gold ?? 0,
      inventoryReady: c?.inventoryReady ?? false,
      inventory,
      shipping: (c?.shipping ?? []).map(({ itemId, quantity, day }) => ({ itemId, quantity, day })),
    };
  }

  async saveEconomy(characterId: string, e: Economy, logs: GoldLogEntry[]) {
    const slots = e.inventory.flatMap((s, slotIndex) =>
      s ? [{ characterId, slotIndex, itemId: s.itemId, quantity: s.quantity }] : [],
    );
    await this.db.$transaction([
      this.db.character.update({
        where: { id: characterId },
        data: { gold: e.gold, inventoryReady: e.inventoryReady },
      }),
      this.db.inventorySlot.deleteMany({ where: { characterId } }),
      this.db.inventorySlot.createMany({ data: slots }),
      this.db.shippingItem.deleteMany({ where: { characterId } }),
      this.db.shippingItem.createMany({ data: e.shipping.map((s) => ({ characterId, ...s })) }),
      this.db.goldLog.createMany({ data: logs.map((l) => ({ characterId, ...l })) }),
    ]);
  }

  async goldLogs(characterId: string): Promise<GoldLogEntry[]> {
    const rows = await this.db.goldLog.findMany({ where: { characterId }, orderBy: { id: 'asc' } });
    return rows.map((r) => ({
      reason: r.reason as GoldLogEntry['reason'],
      delta: r.delta,
      balance: r.balance,
      detail: r.detail ?? undefined,
    }));
  }
}
