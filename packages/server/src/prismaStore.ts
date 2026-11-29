import { Prisma } from './generated/prisma/client.ts';
import {
  cleanBag,
  cleanChest,
  emptyInventory,
  isDecorKind,
  type DecorRecord,
  type FarmTileRecord,
} from '@mmo/shared';
import type { Db } from './db.ts';
import {
  DuplicateError,
  type CharacterRecord,
  type Economy,
  type ContributionSave,
  type EconomySave,
  type TownProjectsRecord,
  type FriendRecord,
  type GoldLogEntry,
  type PositionUpdate,
  type Store,
  type FeedbackEntry,
  type MailNew,
  type MailRecord,
  type FeedbackRecord,
} from './store.ts';

/** 일반 클라이언트와 트랜잭션 안의 클라이언트 둘 다 */
type Tx = Prisma.TransactionClient;

type MailRow = Omit<MailRecord, 'itemId'> & { itemId: string | null };
const toMail = (r: MailRow): MailRecord => ({ ...r, itemId: r.itemId ?? undefined });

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
    return rows.map(({ ownerId: _o, sprinkler, ...t }) => (sprinkler ? { ...t, sprinkler } : t));
  }

  async saveFarm(ownerId: string, tiles: FarmTileRecord[]) {
    // 칸 수가 많지 않아서(최대 백여 칸) 통째로 바꿈
    await this.db.$transaction([
      this.db.farmTile.deleteMany({ where: { ownerId } }),
      this.db.farmTile.createMany({
        data: tiles.map((t) => ({ ownerId, ...t, sprinkler: t.sprinkler ?? false })),
      }),
    ]);
  }

  async loadEconomy(characterId: string): Promise<Economy> {
    const c = await this.db.character.findUnique({
      where: { id: characterId },
      select: {
        gold: true,
        inventoryReady: true,
        inventory: true,
        shipping: true,
        gathered: true,
        farmingXp: true,
        foragingXp: true,
        fishingXp: true,
        cookingXp: true,
        farmLevel: true,
        decor: true,
        bagSize: true,
        bagTickets: true,
        bagQuestsDone: true,
        bagProgress: true,
      },
    });
    const bag = cleanBag({
      size: c?.bagSize,
      tickets: c?.bagTickets,
      questsDone: c?.bagQuestsDone,
      progress: (c?.bagProgress ?? {}) as Record<string, number>,
    });
    // 가방 길이 = 지금 칸 수 (확장하면 늘어남)
    const inventory = emptyInventory();
    while (inventory.length < bag.size) inventory.push(null);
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
      skills: {
        farming: c?.farmingXp ?? 0,
        foraging: c?.foragingXp ?? 0,
        fishing: c?.fishingXp ?? 0,
        cooking: c?.cookingXp ?? 0,
      },
      gathered: Object.fromEntries((c?.gathered ?? []).map((g) => [g.pointKey, g.day])),
      farmLevel: c?.farmLevel ?? 0,
      bag,
      decor: (c?.decor ?? []).flatMap(({ x, y, kind, items }): DecorRecord[] =>
        isDecorKind(kind)
          ? [kind === 'chest' ? { x, y, kind, items: cleanChest(items) } : { x, y, kind }]
          : [],
      ),
    };
  }

  async saveEconomy(characterId: string, e: Economy, logs: GoldLogEntry[], withDecor = false) {
    await this.saveEconomies([{ characterId, economy: e, logs, withDecor }]);
  }

  /** 여러 캐릭터를 한 트랜잭션으로 (거래·선물) */
  async saveEconomies(saves: EconomySave[]) {
    await this.db.$transaction(
      saves.flatMap((s) => [
        ...this.economyOps(s.characterId, s.economy, s.logs),
        ...(s.withDecor ? this.decorOps(s.characterId, s.economy.decor) : []),
      ]),
    );
  }

  private economyOps(characterId: string, e: Economy, logs: GoldLogEntry[], db: Tx = this.db) {
    const slots = e.inventory.flatMap((s, slotIndex) =>
      s ? [{ characterId, slotIndex, itemId: s.itemId, quantity: s.quantity }] : [],
    );
    return [
      db.character.update({
        where: { id: characterId },
        data: {
          gold: e.gold,
          inventoryReady: e.inventoryReady,
          farmingXp: e.skills.farming,
          foragingXp: e.skills.foraging,
          fishingXp: e.skills.fishing,
          cookingXp: e.skills.cooking,
          farmLevel: e.farmLevel,
          bagSize: e.bag.size,
          bagTickets: e.bag.tickets,
          bagQuestsDone: e.bag.questsDone,
          bagProgress: e.bag.progress,
        },
      }),
      db.gatheredPoint.deleteMany({ where: { characterId } }),
      db.gatheredPoint.createMany({
        data: Object.entries(e.gathered).map(([pointKey, day]) => ({ characterId, pointKey, day })),
      }),
      db.inventorySlot.deleteMany({ where: { characterId } }),
      db.inventorySlot.createMany({ data: slots }),
      db.shippingItem.deleteMany({ where: { characterId } }),
      db.shippingItem.createMany({ data: e.shipping.map((s) => ({ characterId, ...s })) }),
      db.goldLog.createMany({ data: logs.map((l) => ({ characterId, ...l })) }),
    ];
  }

  /** 꾸미기·상자 전부를 이 내용으로 (수백 개 이하) */
  private decorOps(characterId: string, decor: DecorRecord[], db: Tx = this.db) {
    return [
      db.farmDecor.deleteMany({ where: { characterId } }),
      db.farmDecor.createMany({
        data: decor.map((d) => ({
          characterId,
          x: d.x,
          y: d.y,
          kind: d.kind,
          ...(d.items ? { items: d.items.map((s) => (s ? { ...s } : null)) } : {}),
        })),
      }),
    ];
  }

  findCharacterByName(name: string) {
    return this.db.character.findFirst({ where: { name: { equals: name, mode: 'insensitive' } } });
  }

  async addFriend(characterId: string, friendId: string) {
    await this.db.friendship.upsert({
      where: { characterId_friendId: { characterId, friendId } },
      create: { characterId, friendId },
      update: {},
    });
  }

  async removeFriend(characterId: string, friendId: string) {
    await this.db.friendship.deleteMany({ where: { characterId, friendId } });
  }

  async listFriends(characterId: string): Promise<FriendRecord[]> {
    const pick = { select: { id: true, accountId: true, name: true } } as const;
    const [mine, theirs] = await Promise.all([
      this.db.friendship.findMany({ where: { characterId }, select: { friend: pick } }),
      this.db.friendship.findMany({
        where: { friendId: characterId },
        select: { character: pick },
      }),
    ]);
    const byId = new Map<string, FriendRecord>();
    const row = (c: { id: string; accountId: string; name: string }) =>
      byId.get(c.id) ??
      byId
        .set(c.id, {
          characterId: c.id,
          accountId: c.accountId,
          name: c.name,
          added: false,
          addedMe: false,
        })
        .get(c.id)!;
    for (const { friend } of mine) row(friend).added = true;
    for (const { character } of theirs) row(character).addedMe = true;
    return [...byId.values()].sort((x, y) => x.name.localeCompare(y.name));
  }

  async friendedBy(characterId: string) {
    const rows = await this.db.friendship.findMany({
      where: { friendId: characterId },
      select: { characterId: true },
    });
    return rows.map((r) => r.characterId);
  }

  async canVisitFarm(ownerAccountId: string, visitorAccountId: string) {
    const n = await this.db.friendship.count({
      where: { character: { accountId: ownerAccountId }, friend: { accountId: visitorAccountId } },
    });
    return n > 0;
  }

  async loadTownProjects(): Promise<TownProjectsRecord> {
    const [projects, rows] = await Promise.all([
      this.db.townProject.findMany({ where: { completedAt: { not: null } }, select: { id: true } }),
      this.db.contribution.findMany({
        select: {
          projectId: true,
          characterId: true,
          goalIndex: true,
          amount: true,
          character: { select: { name: true } },
        },
      }),
    ]);
    return {
      completed: projects.map((p) => p.id),
      contributions: rows.map(({ character, ...r }) => ({ ...r, name: character.name })),
    };
  }

  async saveContribution(c: ContributionSave, e: EconomySave) {
    const { projectId, characterId, goalIndex, add } = c;
    await this.db.$transaction([
      this.db.townProject.upsert({
        where: { id: projectId },
        create: { id: projectId, completedAt: c.completeProject ? new Date() : null },
        update: c.completeProject ? { completedAt: new Date() } : {},
      }),
      this.db.contribution.upsert({
        where: { projectId_characterId_goalIndex: { projectId, characterId, goalIndex } },
        create: { projectId, characterId, goalIndex, amount: add },
        update: { amount: { increment: add } },
      }),
      ...this.economyOps(e.characterId, e.economy, e.logs),
    ]);
  }

  async sendMail(mail: MailNew, s: EconomySave) {
    await this.db.$transaction([
      this.db.mail.create({ data: { ...mail, itemId: mail.itemId ?? null } }),
      ...this.economyOps(s.characterId, s.economy, s.logs),
      ...(s.withDecor ? this.decorOps(s.characterId, s.economy.decor) : []),
    ]);
  }

  async listMail(characterId: string, markRead = false): Promise<MailRecord[]> {
    const rows = await this.db.mail.findMany({
      where: { toCharacterId: characterId },
      orderBy: { id: 'desc' },
    });
    if (markRead && rows.some((r) => !r.readAt)) {
      await this.db.mail.updateMany({
        where: { toCharacterId: characterId, readAt: null },
        data: { readAt: new Date() },
      });
    }
    return rows.map(toMail);
  }

  async countMail(characterId: string) {
    const [total, unread] = await Promise.all([
      this.db.mail.count({ where: { toCharacterId: characterId } }),
      this.db.mail.count({ where: { toCharacterId: characterId, readAt: null } }),
    ]);
    return { total, unread };
  }

  async getMail(id: number, characterId: string) {
    const r = await this.db.mail.findFirst({ where: { id, toCharacterId: characterId } });
    return r ? toMail(r) : null;
  }

  async claimMail(id: number, characterId: string, s: EconomySave) {
    // 받음 표시가 실제로 바뀐 경우에만 가방을 저장 (두 번 받기 방지). 아니면 되돌림
    return this.db.$transaction(async (tx) => {
      const marked = await tx.mail.updateMany({
        where: { id, toCharacterId: characterId, claimedAt: null },
        data: { claimedAt: new Date() },
      });
      if (marked.count !== 1) return false;
      for (const op of this.economyOps(s.characterId, s.economy, s.logs, tx)) await op;
      if (s.withDecor) for (const op of this.decorOps(s.characterId, s.economy.decor, tx)) await op;
      return true;
    });
  }

  async deleteMail(id: number, characterId: string) {
    const r = await this.db.mail.deleteMany({
      where: {
        id,
        toCharacterId: characterId,
        OR: [{ claimedAt: { not: null } }, { itemId: null, gold: 0 }],
      },
    });
    return r.count === 1;
  }

  async addFeedback(f: FeedbackRecord) {
    await this.db.feedback.create({ data: { ...f, client: f.client ?? null } });
  }

  async listFeedback(since?: Date): Promise<FeedbackEntry[]> {
    const rows = await this.db.feedback.findMany({
      where: since ? { createdAt: { gte: since } } : {},
      orderBy: { id: 'asc' },
    });
    return rows.map((r) => ({ ...r, client: r.client ?? undefined }));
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
