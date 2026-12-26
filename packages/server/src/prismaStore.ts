import { Prisma } from './generated/prisma/client.ts';
import {
  cleanBag,
  cleanCollection,
  type Collection,
  cleanBonds,
  cleanRequestProgress,
  cleanResidentBonds,
  cleanSmelting,
  cleanHouseStyle,
  cleanChest,
  emptyInventory,
  cleanRot,
  cleanPaint,
  cleanDecorLabel,
  decorMapOf,
  isDecorKind,
  DECOR_KINDS,
  ITEM_ID_RENAMES,
  SAVE_VERSION,
  renameItemId,
  cleanFarmTile,
  type DecorRecord,
  type GuestbookEntry,
  type GuestVisit,
  type FarmTileRecord,
  keepsDay,
  DEFAULT_EXTERIOR,
  EXTERIOR_PARTS,
  FERT,
  cleanCookoff,
  cleanDerbyRecord,
  cleanMuseum,
} from '@mmo/shared';
import type { Db } from './db.ts';
import { PRETTY_MAIL_PREFIX, SAPLING_IDS, type EconomyRaw } from './economyReport.ts';
import { NOT_EARNED, type GoldGain } from './admin/inbox.ts';
import { DAY_GOLD_MAX, type DayRecords } from './admin/timeline.ts';
import { upgradeEconomy } from './saveMigrate.ts';
import {
  SNAPSHOT_KEEP,
  economyToJson,
  itemCount,
  type SnapshotKind,
  type SnapshotNew,
  type SnapshotRow,
} from './snapshot.ts';
import {
  REPORT_STATUSES,
  cleanPerks,
  loadBarn,
  loadCoop,
  loadGreenhouse,
  loadPet,
  type ReportStatus,
} from '@mmo/shared';
import {
  DuplicateError,
  type CharacterRecord,
  type Economy,
  type ContributionSave,
  type EconomySave,
  type EconomyExtra,
  type FarmSave,
  type TownProjectsRecord,
  type FriendRecord,
  type InviteRecord,
  type GoldLogEntry,
  type PositionUpdate,
  type Store,
  type FeedbackEntry,
  type MailNew,
  type MailRecord,
  type ReportRecord,
  type FeedbackRecord,
  type AdminActionEntry,
  type AdminActionOutcome,
  type AdminActionRecord,
  type CharacterSummary,
  type EconomySummary,
  type CookoffRow,
  type DerbyRow,
  type MuseumRow,
} from './store.ts';

/** 일반 클라이언트와 트랜잭션 안의 클라이언트 둘 다 */
type Tx = Prisma.TransactionClient;

type MailRow = Omit<MailRecord, 'itemId'> & { itemId: string | null };
const toMail = (r: MailRow): MailRecord => ({
  ...r,
  itemId: r.itemId ? renameItemId(r.itemId) : undefined,
});

type SummaryRow = {
  id: string;
  accountId: string;
  name: string;
  currentMap: string;
  x: number;
  y: number;
  gold: number;
  createdAt: Date;
  account: {
    username: string;
    role: string;
    mutedUntil: Date | null;
    bannedUntil: Date | null;
    banReason: string | null;
    lastLoginAt: Date | null;
  };
};
const toSummary = (r: SummaryRow): CharacterSummary => ({
  characterId: r.id,
  accountId: r.accountId,
  name: r.name,
  username: r.account.username,
  role: r.account.role,
  currentMap: r.currentMap,
  x: r.x,
  y: r.y,
  gold: r.gold,
  mutedUntil: r.account.mutedUntil,
  bannedUntil: r.account.bannedUntil,
  banReason: r.account.banReason,
  createdAt: r.createdAt,
  lastLoginAt: r.account.lastLoginAt,
});

type ActionRow = Omit<AdminActionEntry, 'params' | 'source' | 'result'> & {
  params: unknown;
  source: string;
  result: string;
};
const toReport = (r: {
  id: number;
  reason: string;
  createdAt: Date;
  status: string;
  handledBy: string | null;
  handledAt: Date | null;
  note: string | null;
  reporter: { name: string };
  target: { name: string };
}): ReportRecord => ({
  id: r.id,
  reporterName: r.reporter.name,
  targetName: r.target.name,
  reason: r.reason,
  createdAt: r.createdAt,
  status: (REPORT_STATUSES as readonly string[]).includes(r.status)
    ? (r.status as ReportStatus)
    : 'open',
  handledBy: r.handledBy,
  handledAt: r.handledAt,
  note: r.note,
});

const toAdminAction = (r: ActionRow): AdminActionEntry => ({
  ...r,
  params: (r.params ?? {}) as Record<string, unknown>,
  source: r.source as AdminActionEntry['source'],
  result: r.result as AdminActionEntry['result'],
  before: r.before ?? undefined,
  after: r.after ?? undefined,
});

/** Prisma 고유 제약 위반(P2002)을 DuplicateError로 바꿈 */
function rethrowDuplicate(err: unknown, field: DuplicateError['field']): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    throw new DuplicateError(field);
  }
  throw err;
}

/** 도감 → DB Json (편지 모음첩·통발은 인터페이스라 보통 객체로) */
function collectionJson(c: Collection) {
  const { letters, traps, day, ...rest } = c;
  return {
    ...rest,
    ...(day ? { day: { ...day } } : {}),
    ...(letters ? { letters: letters.map((n) => ({ ...n })) } : {}),
    ...(traps
      ? {
          traps: Object.fromEntries(
            Object.entries(traps).map(([id, t]) => [
              id,
              { ...t, got: t.got.map((g) => ({ ...g })) },
            ]),
          ),
        }
      : {}),
  };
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

  async createCharacter(data: Omit<CharacterRecord, 'id'>, farm: FarmTileRecord[] = []) {
    if (await this.db.character.findUnique({ where: { accountId: data.accountId } })) {
      throw new DuplicateError('character');
    }
    // 이름은 대소문자 구분 없이 하나만 (DB 고유 제약은 대소문자를 구분하므로 먼저 확인)
    const same = await this.db.character.findFirst({
      where: { name: { equals: data.name, mode: 'insensitive' } },
    });
    if (same) throw new DuplicateError('name');
    try {
      return await this.db.$transaction(async (tx) => {
        const c = await tx.character.create({ data });
        const ownerId = data.accountId;
        if (farm.length && !(await tx.farmTile.count({ where: { ownerId } })))
          await tx.farmTile.createMany({ data: farm.map((t) => this.farmRow(ownerId, t)) });
        return c;
      });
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
            breakfastDay: u.breakfastDay,
            fireDay: u.fireDay,
            fireWarmth: u.fireWarmth,
            teaDay: u.teaDay,
            water: u.water,
          },
        }),
      ),
    );
  }

  async loadFarm(ownerId: string): Promise<FarmTileRecord[]> {
    const rows = await this.db.farmTile.findMany({ where: { ownerId } });
    // 옛 작물 id는 새 id로, 목록에 없는 작물은 시든 덩굴로 (shared saveData.ts)
    return rows.map(({ ownerId: _o, sprinkler, fertilized, fert, missed, ...t }) => {
      // fertilized = 비료 갈래가 생기기 전의 기록 (그 버전으로 되돌렸다가 다시 올려도 비료가 남게 읽고 같이 적음)
      const kind = fert || (fertilized ? FERT.rich : FERT.none);
      return cleanFarmTile({
        ...t,
        ...(sprinkler ? { sprinkler } : {}),
        ...(kind ? { fert: kind } : {}),
        ...(missed ? { missed } : {}),
      });
    });
  }

  async saveFarm(ownerId: string, tiles: FarmTileRecord[]) {
    await this.db.$transaction(this.farmOps({ ownerId, tiles }));
  }

  /** 칸 수가 많지 않아서(최대 백여 칸) 통째로 바꿈 */
  private farmOps({ ownerId, tiles }: FarmSave) {
    return [
      this.db.farmTile.deleteMany({ where: { ownerId } }),
      this.db.farmTile.createMany({
        data: tiles.map((t) => this.farmRow(ownerId, t)),
      }),
    ];
  }

  private farmRow(ownerId: string, t: FarmTileRecord) {
    return {
      ownerId,
      ...t,
      sprinkler: t.sprinkler ?? false,
      fert: t.fert ?? FERT.none,
      missed: t.missed ?? 0,
      fertilized: t.fert === FERT.rich,
    };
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
        wardrobe: true,
        outfit: true,
        collection: true,
        critters: true,
        requests: true,
        residents: true,
        smelting: true,
        house: true,
        islandStars: true,
        perks: true,
        pet: true,
        coop: true,
        greenhouse: true,
        barn: true,
        marketDay: true,
        marketBonus: true,
        saveVersion: true,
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
    const loaded: Economy = {
      gold: c?.gold ?? 0,
      inventoryReady: c?.inventoryReady ?? false,
      inventory,
      shipping: (c?.shipping ?? []).map(({ itemId, quantity, day, value }) => ({
        itemId,
        quantity,
        day,
        ...(value != null ? { value } : {}),
      })),
      skills: {
        farming: c?.farmingXp ?? 0,
        foraging: c?.foragingXp ?? 0,
        fishing: c?.fishingXp ?? 0,
        cooking: c?.cookingXp ?? 0,
      },
      gathered: Object.fromEntries((c?.gathered ?? []).map((g) => [g.pointKey, g.day])),
      farmLevel: c?.farmLevel ?? 0,
      bag,
      wardrobe: Array.isArray(c?.wardrobe)
        ? (c.wardrobe as unknown[]).filter((v): v is string => typeof v === 'string')
        : [],
      outfit: c?.outfit ?? null,
      collection: cleanCollection(c?.collection),
      critters: cleanBonds(c?.critters),
      pet: loadPet(c?.pet),
      coop: loadCoop(c?.coop),
      greenhouse: loadGreenhouse(c?.greenhouse),
      barn: loadBarn(c?.barn),
      requests: cleanRequestProgress(c?.requests),
      residents: cleanResidentBonds(c?.residents),
      smelting: cleanSmelting(c?.smelting),
      house: cleanHouseStyle(c?.house),
      islandStars: c?.islandStars ?? 0,
      perks: cleanPerks(c?.perks, {
        farming: c?.farmingXp ?? 0,
        foraging: c?.foragingXp ?? 0,
        fishing: c?.fishingXp ?? 0,
        cooking: c?.cookingXp ?? 0,
      }),
      market: { day: c?.marketDay ?? -1, bonus: c?.marketBonus ?? 0 },
      decor: (c?.decor ?? []).flatMap(
        ({ map, x, y, kind: rawKind, rot, items, label, planted, paint }): DecorRecord[] => {
          // 옛 아이템 id는 새 id로. 모르는 것은 화면에 없고 DB에는 그대로 남음 (decorOps)
          const kind = renameItemId(rawKind);
          return isDecorKind(kind)
            ? [
                {
                  x,
                  y,
                  kind,
                  ...(map === 'house' ? { map: 'house' as const } : {}),
                  ...(cleanRot(kind, rot) ? { rot: cleanRot(kind, rot) } : {}),
                  ...(kind === 'chest' ? { items: cleanChest(items) } : {}),
                  ...(cleanDecorLabel(kind, label) ? { label: cleanDecorLabel(kind, label) } : {}),
                  ...(keepsDay(kind) && planted >= 0 ? { planted } : {}),
                  ...(cleanPaint(kind, paint) ? { paint: cleanPaint(kind, paint) } : {}),
                },
              ]
            : [];
        },
      ),
    };
    // 옛 저장 버전·옛 아이템 id 올리기 (다음 저장 때 새 모양으로 저장됨)
    const up = upgradeEconomy(loaded, c ? c.saveVersion : SAVE_VERSION);
    if (up.unknown.length)
      console.warn(`[save] ${characterId}: 아이템 목록에 없는 id ${up.unknown.join(', ')}`);
    return up.economy;
  }

  async saveEconomy(
    characterId: string,
    e: Economy,
    logs: GoldLogEntry[],
    withDecor = false,
    extra: EconomyExtra = {},
  ) {
    await this.saveEconomies([{ characterId, economy: e, logs, withDecor, ...extra }]);
  }

  /** 여러 캐릭터를 한 트랜잭션으로 (거래·선물) */
  async saveEconomies(saves: EconomySave[]) {
    await this.db.$transaction(
      saves.flatMap((s) => [
        ...this.economyOps(s.characterId, s.economy, s.logs),
        ...(s.withDecor ? this.decorOps(s.characterId, s.economy.decor) : []),
        ...(s.farm ? this.farmOps(s.farm) : []),
        ...(s.contributions ?? []).flatMap((c) => this.contributionOps(c)),
        ...(s.island || s.vitals
          ? [
              this.db.character.update({
                where: { id: s.characterId },
                data: { ...(s.island ? { island: s.island } : {}), ...(s.vitals ?? {}) },
              }),
            ]
          : []),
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
          saveVersion: SAVE_VERSION,
          bagSize: e.bag.size,
          bagTickets: e.bag.tickets,
          bagQuestsDone: e.bag.questsDone,
          bagProgress: e.bag.progress,
          ...(e.wardrobe ? { wardrobe: e.wardrobe } : {}),
          ...(e.outfit !== undefined ? { outfit: e.outfit } : {}),
          ...(e.collection ? { collection: collectionJson(e.collection) } : {}),
          ...(e.islandStars !== undefined ? { islandStars: e.islandStars } : {}),
          ...(e.perks ? { perks: e.perks } : {}),
          ...(e.pet !== undefined ? { pet: e.pet ? { ...e.pet } : Prisma.DbNull } : {}),
          ...(e.coop !== undefined
            ? {
                coop: e.coop
                  ? { ...e.coop, hens: e.coop.hens.map((h) => ({ ...h })) }
                  : Prisma.DbNull,
              }
            : {}),
          ...(e.greenhouse !== undefined
            ? {
                greenhouse: e.greenhouse
                  ? { ...e.greenhouse, beds: e.greenhouse.beds.map((b) => ({ ...b })) }
                  : Prisma.DbNull,
              }
            : {}),
          ...(e.barn !== undefined
            ? {
                barn: e.barn
                  ? { ...e.barn, animals: e.barn.animals.map((a) => ({ ...a })) }
                  : Prisma.DbNull,
              }
            : {}),
          ...(e.market ? { marketDay: e.market.day, marketBonus: e.market.bonus } : {}),
          ...(e.house
            ? {
                house: {
                  owned: [...e.house.owned],
                  wall: e.house.wall,
                  floor: e.house.floor,
                  // 집 넓히기 (houseLevel.ts): 단계·저금통·공사
                  ...(e.house.level ? { level: e.house.level } : {}),
                  ...(e.house.fund ? { fund: e.house.fund } : {}),
                  ...(e.house.build ? { build: { ...e.house.build } } : {}),
                  // 상량한 날 (작은 방 대들보 글씨)
                  ...(e.house.raised !== undefined ? { raised: e.house.raised } : {}),
                  // 문패 글 (houseStyle.ts cleanPlateText)
                  ...(e.house.plateText ? { plateText: e.house.plateText } : {}),
                  // 바깥 꾸밈 (houseStyle.ts): 처음 것이면 저장하지 않음
                  ...Object.fromEntries(
                    EXTERIOR_PARTS.filter(
                      (p) => e.house![p] && e.house![p] !== DEFAULT_EXTERIOR[p],
                    ).map((p) => [p, e.house![p]]),
                  ),
                },
              }
            : {}),
          ...(e.smelting
            ? {
                smelting: e.smelting.map((j) => ({
                  itemId: j.itemId,
                  quantity: j.quantity,
                  readyDay: j.readyDay,
                })),
              }
            : {}),
          ...(e.residents
            ? {
                residents: Object.fromEntries(
                  Object.entries(e.residents).map(([k, v]) => [
                    k,
                    {
                      points: v.points,
                      talkDay: v.talkDay,
                      gifted: v.gifted,
                      ...(v.chats?.length ? { chats: v.chats } : {}),
                      // 생일 선물 날짜: 빠지면 다시 읽을 때 같은 생일에 또 받을 수 있음
                      ...(v.bday !== undefined ? { bday: v.bday } : {}),
                      ...(v.thanked !== undefined ? { thanked: v.thanked } : {}),
                      // 함께 걷기 날짜: 빠지면 다시 접속해 같은 날 또 받을 수 있음
                      ...(v.walkDay !== undefined ? { walkDay: v.walkDay } : {}),
                      // 아침 인사 날짜: 빠지면 다시 접속해 같은 날 또 받을 수 있음
                      ...(v.hiDay !== undefined ? { hiDay: v.hiDay } : {}),
                      // 주민끼리 심부름 (residentRelay.ts): 빠지면 같은 날 또 전할 수 있음
                      ...(v.relay !== undefined ? { relay: v.relay } : {}),
                      ...(v.relayDone !== undefined ? { relayDone: v.relayDone } : {}),
                      // 꽃다발 받은 날: 빠지면 같은 날 또 줄 수 있음
                      ...(v.bouquetDay !== undefined ? { bouquetDay: v.bouquetDay } : {}),
                      // 평소 선물 받은 날: 빠지면 같은 날 또 줄 수 있음
                      ...(v.giftDay !== undefined ? { giftDay: v.giftDay } : {}),
                      ...(v.favKnown ? { favKnown: true } : {}),
                      // 좋아하는 꽃 횟수·답례 꽃병: 빠지면 꽃병 편지가 또 오거나 영영 안 옴
                      ...(v.favGifts ? { favGifts: v.favGifts } : {}),
                      ...(v.vaseSent ? { vaseSent: true } : {}),
                      // 주민 편지 답장: 빠지면 같은 편지에 또 답장해 친밀도를 받을 수 있음
                      ...(v.replied !== undefined ? { replied: v.replied } : {}),
                      ...(v.replyPick !== undefined ? { replyPick: v.replyPick } : {}),
                      // 가게 주인 심부름 진행: 빠지면 다시 접속해 마친 장을 또 마칠 수 있음
                      ...(v.errands
                        ? {
                            errands: Object.fromEntries(
                              Object.entries(v.errands).map(([keeper, e]) => [
                                keeper,
                                { ch: e!.ch, day: e!.day, ...(e!.step ? { step: e!.step } : {}) },
                              ]),
                            ),
                          }
                        : {}),
                      // 주민 이야기 진행: 빠지면 다시 접속해 같은 부탁을 또 마칠 수 있음
                      ...(v.tale
                        ? {
                            tale: {
                              n: v.tale.n,
                              day: v.tale.day,
                              ...(v.tale.f ? { f: v.tale.f } : {}),
                              ...(v.tale.g ? { g: v.tale.g } : {}),
                            },
                          }
                        : {}),
                      ...(v.tale2
                        ? {
                            tale2: {
                              n: v.tale2.n,
                              day: v.tale2.day,
                              ...(v.tale2.f ? { f: v.tale2.f } : {}),
                              ...(v.tale2.g ? { g: v.tale2.g } : {}),
                            },
                          }
                        : {}),
                      // 단짝 이웃: 빠지면 다시 접속해 약속을 처음부터 또 하고 꾸미기를 또 받음
                      ...(v.pal ? { pal: { ...v.pal } } : {}),
                      // 주민 별자리: 빠지면 알려 준 별자리를 잊거나 반가운 말을 또 함
                      ...(v.starTold !== undefined ? { starTold: v.starTold } : {}),
                      ...(v.starSaid ? { starSaid: true } : {}),
                      // 등대 한마디: 빠지면 같은 말을 또 함
                      ...(v.lightSaid ? { lightSaid: true } : {}),
                      // 알아본 새 놀이: 빠지면 다시 접속해 같은 말을 또 함
                      ...(v.news?.length ? { news: v.news } : {}),
                      ...(v.newsDay !== undefined ? { newsDay: v.newsDay } : {}),
                    },
                  ]),
                ),
              }
            : {}),
          ...(e.requests
            ? {
                requests: {
                  day: e.requests.day,
                  done: [...e.requests.done],
                  list: e.requests.list.map((r) => ({ ...r })),
                },
              }
            : {}),
          ...(e.critters
            ? {
                critters: Object.fromEntries(
                  Object.entries(e.critters).map(([k, v]) => [
                    k,
                    { hearts: v.hearts, fedDay: v.fedDay },
                  ]),
                ),
              }
            : {}),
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
      // 아는 종류(+ 옛 id)만 지우고 다시 씀: 모르는 종류는 지우지 않고 남김 (아이템을 없앴어도 상자째 사라지지 않게)
      db.farmDecor.deleteMany({
        where: { characterId, kind: { in: [...DECOR_KINDS, ...Object.keys(ITEM_ID_RENAMES)] } },
      }),
      db.farmDecor.createMany({
        data: decor.map((d) => ({
          characterId,
          map: decorMapOf(d),
          x: d.x,
          y: d.y,
          kind: d.kind,
          rot: d.rot ?? 0,
          label: d.label ?? '',
          planted: d.planted ?? -1,
          paint: d.paint ?? 0,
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

  async setHelper(characterId: string, friendId: string, on: boolean) {
    const r = await this.db.friendship.updateMany({
      where: { characterId, friendId },
      data: { helper: on },
    });
    return r.count > 0;
  }

  async listHelpers(characterId: string) {
    const rows = await this.db.friendship.findMany({
      where: { characterId, helper: true },
      select: { friendId: true },
    });
    return rows.map((r) => r.friendId);
  }

  async listFriends(characterId: string): Promise<FriendRecord[]> {
    const pick = { select: { id: true, accountId: true, name: true, island: true } } as const;
    const [mine, theirs] = await Promise.all([
      this.db.friendship.findMany({
        where: { characterId },
        select: { friend: pick, helper: true },
      }),
      this.db.friendship.findMany({
        where: { friendId: characterId },
        select: { character: pick, helper: true },
      }),
    ]);
    const byId = new Map<string, FriendRecord>();
    const row = (c: { id: string; accountId: string; name: string; island: string }) =>
      byId.get(c.id) ??
      byId
        .set(c.id, {
          characterId: c.id,
          accountId: c.accountId,
          name: c.name,
          added: false,
          addedMe: false,
          helper: false,
          helps: false,
          island: c.island,
        })
        .get(c.id)!;
    for (const { friend, helper } of mine) Object.assign(row(friend), { added: true, helper });
    for (const { character, helper } of theirs)
      Object.assign(row(character), { addedMe: true, helps: helper });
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

  async listHouseGuests(ownerId: string): Promise<GuestbookEntry[]> {
    const rows = await this.db.houseGuest.findMany({
      where: { ownerId },
      include: { guest: { select: { name: true } } },
    });
    return rows.map((r) => ({
      characterId: r.guestId,
      name: r.guest.name,
      liked: r.liked,
      note: r.note,
      reply: r.reply,
      at: r.updatedAt.getTime(),
      photoLikes: r.photoLikes,
    }));
  }

  async saveHouseGuest(
    ownerId: string,
    guestId: string,
    change: { liked?: boolean; note?: string; reply?: string },
  ) {
    const r = await this.db.houseGuest.upsert({
      where: { ownerId_guestId: { ownerId, guestId } },
      create: { ownerId, guestId, ...change },
      update: change,
      include: { guest: { select: { name: true } } },
    });
    return {
      characterId: r.guestId,
      name: r.guest.name,
      liked: r.liked,
      note: r.note,
      reply: r.reply,
      at: r.updatedAt.getTime(),
    };
  }

  async deleteHouseGuest(ownerId: string, guestId: string) {
    await this.db.houseGuest.deleteMany({ where: { ownerId, guestId } });
  }

  async addPhotoLike(
    ownerId: string,
    guestId: string,
    day: number,
    photo?: string,
    weekly?: { week: string; label: string },
  ) {
    // 하루 한 번(방명록 줄의 photoLikeDay)과 사진마다 수를 한 트랜잭션에 — 둘 중 하나만 남지 않게.
    // ON CONFLICT 한 문장씩이라 두 접속이 같이 눌러도 트랜잭션이 깨지지 않음 (줄이 없으면 만들고, 그날 처음일 때만 더함)
    return this.db.$transaction(async (tx) => {
      const n = await tx.$executeRaw`
        INSERT INTO "HouseGuest" ("ownerId", "guestId", "photoLikes", "photoLikeDay", "updatedAt")
        VALUES (${ownerId}, ${guestId}, 1, ${day}, now())
        ON CONFLICT ("ownerId", "guestId") DO UPDATE
          SET "photoLikes" = "HouseGuest"."photoLikes" + 1,
              "photoLikeDay" = EXCLUDED."photoLikeDay",
              "updatedAt" = now()
          WHERE "HouseGuest"."photoLikeDay" < EXCLUDED."photoLikeDay"`;
      if (n === 0) return false;
      // 이번 주 ♥: 같은 주면 더하고, 새 주면 1부터 (week·label은 이번에 누른 것으로).
      // 월요일 0시 무렵 지난주 ♥가 늦게 오면 이번 주 수·사진은 그대로 (주 이름은 날짜라 글자 순서 = 시간 순서)
      const week = weekly?.week ?? '';
      const label = weekly?.label ?? '';
      const first = weekly ? 1 : 0;
      if (photo)
        await tx.$executeRaw`
          INSERT INTO "PhotoHeart" ("ownerId", "photo", "likes", "week", "weekLikes", "label")
          VALUES (${ownerId}, ${photo}, 1, ${week}, ${first}, ${label})
          ON CONFLICT ("ownerId", "photo") DO UPDATE
            SET "likes" = "PhotoHeart"."likes" + 1,
                "weekLikes" = CASE
                  WHEN EXCLUDED."week" = '' OR EXCLUDED."week" < "PhotoHeart"."week" THEN "PhotoHeart"."weekLikes"
                  WHEN "PhotoHeart"."week" = EXCLUDED."week" THEN "PhotoHeart"."weekLikes" + 1
                  ELSE 1 END,
                "week" = CASE
                  WHEN EXCLUDED."week" = '' OR EXCLUDED."week" < "PhotoHeart"."week" THEN "PhotoHeart"."week"
                  ELSE EXCLUDED."week" END,
                "label" = CASE
                  WHEN EXCLUDED."label" = '' OR EXCLUDED."week" < "PhotoHeart"."week" THEN "PhotoHeart"."label"
                  ELSE EXCLUDED."label" END`;
      return true;
    });
  }

  async weeklyPhotos(
    week: string,
    limit: number,
    viewer: string,
    owners: readonly string[],
    hide: readonly string[] = [],
  ) {
    // 걸러 낸 뒤에 limit (차단·못 가는 집·내린 사진이 앞자리를 채워 볼 수 있는 사진이 빠지지 않게)
    const rows = await this.db.$queryRaw<
      { ownerId: string; name: string; label: string; weekLikes: number }[]
    >`
      SELECT p."ownerId", c."name", p."label", p."weekLikes"
      FROM "PhotoHeart" p JOIN "Character" c ON c."id" = p."ownerId"
      WHERE p."week" = ${week} AND p."weekLikes" > 0
        AND (p."ownerId" = ANY(${[...owners]}::text[]) OR c."photoPublic")
        AND NOT (p."ownerId" = ANY(${[...hide]}::text[]))
        AND NOT EXISTS (SELECT 1 FROM "Block" b
          WHERE (b."ownerId" = ${viewer} AND b."blockedId" = p."ownerId")
             OR (b."ownerId" = p."ownerId" AND b."blockedId" = ${viewer}))
        AND EXISTS (SELECT 1 FROM "FarmDecor" d WHERE d."characterId" = p."ownerId" AND d."label" = p."label")
      ORDER BY p."weekLikes" DESC, p."ownerId" ASC
      LIMIT ${limit}`;
    return rows.map((r) => ({
      ownerId: r.ownerId,
      name: r.name,
      label: r.label,
      likes: Number(r.weekLikes),
    }));
  }

  async photoPublic(characterId: string) {
    const c = await this.db.character.findUnique({
      where: { id: characterId },
      select: { photoPublic: true },
    });
    return c?.photoPublic ?? false;
  }

  async setPhotoPublic(characterId: string, on: boolean) {
    await this.db.character.update({ where: { id: characterId }, data: { photoPublic: on } });
  }

  async photoHearts(ownerId: string) {
    const rows = await this.db.photoHeart.findMany({
      where: { ownerId },
      select: { photo: true, likes: true },
    });
    return Object.fromEntries(rows.map((r) => [r.photo, r.likes]));
  }

  async recordIslandVisit(
    visitorId: string,
    ownerId: string,
    week: string,
    mails?: (stamps: number) => MailNew[],
  ) {
    // 도장·이번 주 방문·도장 보상 편지를 한 트랜잭션으로 (도장만 남고 보상이 빠지면 다시는 못 받으니까)
    return this.db.$transaction(async (tx) => {
      // 같은 사람의 도장 트랜잭션은 차례로 (둘이 겹치면 서로의 새 도장을 못 보고 세어서 이정표 보상이 두 번 가거나 빠짐).
      // NO KEY UPDATE: 도장 행의 외래 키 검사(KEY SHARE)와는 부딪치지 않음 — 서로의 섬을 동시에 방문해도 교착 없음
      await tx.$queryRaw`SELECT id FROM "Character" WHERE id = ${visitorId} FOR NO KEY UPDATE`;
      const created = await tx.islandStamp.createMany({
        data: [{ visitorId, ownerId }],
        skipDuplicates: true,
      });
      await tx.islandWeekVisit.createMany({
        data: [{ week, ownerId, visitorId }],
        skipDuplicates: true,
      });
      const stamps = await tx.islandStamp.count({ where: { visitorId } });
      const first = created.count > 0;
      const out = first ? (mails?.(stamps) ?? []) : [];
      if (out.length)
        await tx.mail.createMany({ data: out.map((m) => ({ ...m, itemId: m.itemId ?? null })) });
      return { first, stamps };
    });
  }

  countStamps(visitorId: string) {
    return this.db.islandStamp.count({ where: { visitorId } });
  }

  async prettyIslands(week: string, limit: number) {
    const groups = await this.db.islandWeekVisit.groupBy({
      by: ['ownerId'],
      where: { week },
      _count: { visitorId: true },
    });
    if (groups.length === 0) return [];
    const chars = await this.db.character.findMany({
      where: { id: { in: groups.map((g) => g.ownerId) } },
      select: { id: true, name: true, islandStars: true },
    });
    const byId = new Map(chars.map((c) => [c.id, c]));
    return groups
      .flatMap((g) => {
        const c = byId.get(g.ownerId);
        return c
          ? [
              {
                characterId: c.id,
                name: c.name,
                stars: c.islandStars,
                visitors: g._count.visitorId,
              },
            ]
          : [];
      })
      .sort((a, b) => b.visitors - a.visitors || b.stars - a.stars || a.name.localeCompare(b.name))
      .slice(0, limit);
  }

  async findWeeklyIsland(week: string) {
    const row = await this.db.weeklyIsland.findUnique({ where: { week } });
    return row ? { ownerId: row.ownerId, visitors: row.visitors } : undefined;
  }

  async saveWeeklyIsland(week: string, ownerId: string | null, visitors: number, prize?: MailNew) {
    // 기록과 상금 편지를 한 트랜잭션으로 (기록만 남고 편지가 빠지면 다시는 주지 않으니까)
    return this.db.$transaction(async (tx) => {
      const r = await tx.weeklyIsland.createMany({
        data: [{ week, ownerId, visitors }],
        skipDuplicates: true,
      });
      if (r.count > 0 && prize)
        await tx.mail.create({ data: { ...prize, itemId: prize.itemId ?? null } });
      return r.count > 0;
    });
  }

  async setCharacterIsland(characterId: string, island: string) {
    await this.db.character.update({ where: { id: characterId }, data: { island } });
  }

  async saveInvitation(fromId: string, toId: string, expiresAt: Date) {
    await this.db.invitation.upsert({
      where: { fromId_toId: { fromId, toId } },
      create: { fromId, toId, expiresAt },
      update: { createdAt: new Date(), expiresAt },
    });
  }

  async deleteInvitation(fromId: string, toId: string) {
    await this.db.invitation.deleteMany({ where: { fromId, toId } });
  }

  async findInvitation(fromId: string, toId: string, now: Date) {
    const row = await this.db.invitation.findUnique({
      where: { fromId_toId: { fromId, toId } },
      select: { expiresAt: true },
    });
    return row && row.expiresAt > now ? row.expiresAt : null;
  }

  async listInvitations(characterId: string, now: Date) {
    await this.db.invitation.deleteMany({ where: { expiresAt: { lte: now } } });
    const pick = { select: { id: true, accountId: true, name: true, island: true } } as const;
    const [got, sent] = await Promise.all([
      this.db.invitation.findMany({
        where: { toId: characterId },
        include: { from: pick },
        orderBy: { createdAt: 'desc' },
      }),
      this.db.invitation.findMany({
        where: { fromId: characterId },
        include: { to: pick },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const rec = (
      c: { id: string; accountId: string; name: string; island: string },
      r: { createdAt: Date; expiresAt: Date },
    ): InviteRecord => ({
      characterId: c.id,
      accountId: c.accountId,
      name: c.name,
      island: c.island,
      sentAt: r.createdAt,
      expiresAt: r.expiresAt,
    });
    return {
      received: got.map((r) => rec(r.from, r)),
      sent: sent.map((r) => rec(r.to, r)),
    };
  }

  async listBlocks(ownerId: string) {
    const rows = await this.db.block.findMany({
      where: { ownerId },
      include: { blocked: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({ characterId: r.blockedId, name: r.blocked.name }));
  }

  async setBlock(ownerId: string, blockedId: string, on: boolean) {
    if (on)
      await this.db.$transaction([
        this.db.block.upsert({
          where: { ownerId_blockedId: { ownerId, blockedId } },
          create: { ownerId, blockedId },
          update: {},
        }),
        // 차단하면 맡긴 밭일도 끝
        this.db.friendship.updateMany({
          where: { characterId: ownerId, friendId: blockedId },
          data: { helper: false },
        }),
      ]);
    else await this.db.block.deleteMany({ where: { ownerId, blockedId } });
  }

  async isBlocked(ownerId: string, otherId: string) {
    return (await this.db.block.count({ where: { ownerId, blockedId: otherId } })) > 0;
  }

  async saveReport(r: { reporterId: string; targetId: string; reason: string }) {
    await this.db.report.create({ data: r });
  }

  async listReports(limit: number, status?: ReportStatus): Promise<ReportRecord[]> {
    const rows = await this.db.report.findMany({
      where: status ? { status } : {},
      orderBy: { id: 'desc' },
      take: limit,
      include: { reporter: { select: { name: true } }, target: { select: { name: true } } },
    });
    return rows.map(toReport);
  }

  async getReport(id: number) {
    const r = await this.db.report.findUnique({
      where: { id },
      include: { reporter: { select: { name: true } }, target: { select: { name: true } } },
    });
    return r ? toReport(r) : null;
  }

  async setReportStatus(id: number, status: ReportStatus, handledBy: string, note: string) {
    const open = status === 'open';
    await this.db.report.update({
      where: { id },
      data: {
        status,
        handledBy: open ? null : handledBy,
        handledAt: open ? null : new Date(),
        note: note || null,
      },
    });
  }

  async listGuestVisits(guestId: string): Promise<GuestVisit[]> {
    const rows = await this.db.houseGuest.findMany({
      where: { guestId },
      include: { owner: { select: { name: true } } },
    });
    return rows.map((r) => ({
      ownerName: r.owner.name,
      liked: r.liked,
      note: r.note,
      reply: r.reply,
      at: r.updatedAt.getTime(),
    }));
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
    await this.saveEconomies([{ ...e, contributions: [c] }]);
  }

  /** 기여 합계 더하기 + 달성 표시 + 감사 편지 */
  private contributionOps(c: ContributionSave) {
    const { projectId, characterId, goalIndex, add } = c;
    return [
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
      ...this.systemMailOps(c.mails),
    ];
  }

  /** 시스템 편지 여러 통 (다른 저장과 같은 트랜잭션에 넣으려고) */
  private systemMailOps(mails: MailNew[] = []) {
    return mails.length
      ? [this.db.mail.createMany({ data: mails.map((m) => ({ ...m, itemId: m.itemId ?? null })) })]
      : [];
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

  // ── 운영자 도구 ──

  async setRole(accountId: string, role: string, logout = false) {
    await this.db.account.update({
      where: { id: accountId },
      data: { role, ...(logout ? { tokenVersion: { increment: 1 } } : {}) },
    });
  }

  async listAccountsByRole(role: string) {
    const rows = await this.db.account.findMany({
      where: { role },
      orderBy: { username: 'asc' },
      select: { id: true, username: true, character: { select: { name: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      username: r.username,
      characterName: r.character?.name ?? null,
    }));
  }

  async bumpTokenVersion(accountId: string) {
    await this.db.account.update({
      where: { id: accountId },
      data: { tokenVersion: { increment: 1 } },
    });
  }

  async changePassword(accountId: string, passwordHash: string, from: number) {
    const r = await this.db.account.updateMany({
      where: { id: accountId, tokenVersion: from },
      data: { passwordHash, tokenVersion: from + 1 },
    });
    return r.count === 1 ? from + 1 : null;
  }

  async setMute(accountId: string, until: Date | null) {
    await this.db.account.update({ where: { id: accountId }, data: { mutedUntil: until } });
  }

  async setBan(accountId: string, until: Date | null, reason: string | null) {
    await this.db.account.update({
      where: { id: accountId },
      data: { bannedUntil: until, banReason: reason },
    });
  }

  async searchCharacters(query: string, limit: number): Promise<CharacterSummary[]> {
    const q = query.trim();
    const rows = await this.db.character.findMany({
      where: q ? { name: { contains: q, mode: 'insensitive' } } : {},
      include: { account: true },
      orderBy: q ? { name: 'asc' } : { account: { lastLoginAt: { sort: 'desc', nulls: 'last' } } },
      take: limit,
    });
    return rows.map(toSummary);
  }

  async characterSummary(name: string) {
    const r = await this.db.character.findFirst({
      where: { name: { equals: name.trim(), mode: 'insensitive' } },
      include: { account: true },
    });
    return r ? toSummary(r) : null;
  }

  async setPosition(characterId: string, map: string, x: number, y: number) {
    await this.db.character.update({ where: { id: characterId }, data: { currentMap: map, x, y } });
  }

  async sendSystemMail(mail: MailNew) {
    const r = await this.db.mail.create({ data: { ...mail, itemId: mail.itemId ?? null } });
    return r.id;
  }

  async sendSystemMails(mails: MailNew[]) {
    const rows = await this.db.$transaction(
      mails.map((m) => this.db.mail.create({ data: { ...m, itemId: m.itemId ?? null } })),
    );
    return rows.map((r) => r.id);
  }

  async getMailById(id: number) {
    const r = await this.db.mail.findUnique({ where: { id } });
    return r ? toMail(r) : null;
  }

  async deleteUnclaimedMails(ids: readonly number[]) {
    const r = await this.db.mail.deleteMany({ where: { id: { in: [...ids] }, claimedAt: null } });
    return r.count;
  }

  async addAdminAction(a: AdminActionRecord) {
    try {
      const r = await this.db.adminAction.create({
        data: {
          ...a,
          targetAccountId: a.targetAccountId ?? null,
          targetName: a.targetName ?? null,
          params: a.params as Prisma.InputJsonValue,
          before: a.before === undefined ? Prisma.DbNull : (a.before as Prisma.InputJsonValue),
          after: a.after === undefined ? Prisma.DbNull : (a.after as Prisma.InputJsonValue),
          error: a.error ?? null,
        },
      });
      return r.id;
    } catch (err) {
      rethrowDuplicate(err, 'character');
    }
  }

  async finishAdminAction(id: number, o: AdminActionOutcome) {
    await this.db.adminAction.update({
      where: { id },
      data: {
        result: o.result,
        error: o.error ?? null,
        ...(o.params === undefined ? {} : { params: o.params as Prisma.InputJsonValue }),
        ...(o.before === undefined ? {} : { before: o.before as Prisma.InputJsonValue }),
        ...(o.after === undefined ? {} : { after: o.after as Prisma.InputJsonValue }),
      },
    });
  }

  async findAdminActionByRequest(requestId: string) {
    const r = await this.db.adminAction.findUnique({ where: { requestId } });
    return r ? toAdminAction(r) : null;
  }

  async getAdminAction(id: number) {
    const r = await this.db.adminAction.findUnique({ where: { id } });
    return r ? toAdminAction(r) : null;
  }

  async listAdminActions(limit: number, targetAccountId?: string) {
    const rows = await this.db.adminAction.findMany({
      where: targetAccountId ? { targetAccountId } : {},
      orderBy: { id: 'desc' },
      take: limit,
    });
    return rows.map(toAdminAction);
  }

  async claimRevert(id: number, by: number) {
    const r = await this.db.adminAction.updateMany({
      where: { id, revertedBy: null },
      data: { revertedBy: by },
    });
    return r.count === 1;
  }

  async releaseRevert(id: number, by: number) {
    await this.db.adminAction.updateMany({
      where: { id, revertedBy: by },
      data: { revertedBy: null },
    });
  }

  async getServerState(key: string) {
    const r = await this.db.serverState.findUnique({ where: { key } });
    return r?.value ?? null;
  }

  async setServerState(key: string, value: unknown, mails?: MailNew[]) {
    const v = value as Prisma.InputJsonValue;
    await this.db.$transaction([
      this.db.serverState.upsert({
        where: { key },
        create: { key, value: v },
        update: { value: v },
      }),
      ...this.systemMailOps(mails),
    ]);
  }

  async countServerState(prefix: string) {
    return this.db.serverState.count({ where: { key: { startsWith: prefix } } });
  }

  async museumRows() {
    const rows = await this.db.$queryRaw<{ id: string; name: string; m: unknown }[]>`
      SELECT id, name, collection->'museum' AS m FROM "Character"
      WHERE collection->'museum' IS NOT NULL`;
    const out: MuseumRow[] = [];
    for (const r of rows) {
      const museum = cleanMuseum(r.m);
      if (museum) out.push({ characterId: r.id, name: r.name, museum });
    }
    return out;
  }

  async derbyEntries(day: number) {
    // 도감 JSON의 derby.day가 이 날인 캐릭터만 (기록은 물고기와 같은 경제 저장에 들어감)
    const rows = await this.db.$queryRaw<{ id: string; name: string; d: unknown }[]>`
      SELECT id, name, collection->'derby' AS d FROM "Character"
      WHERE collection->'derby'->>'day' = ${String(day)}`;
    const out: DerbyRow[] = [];
    for (const r of rows) {
      const d = cleanDerbyRecord(r.d);
      if (d && d.day === day) out.push({ characterId: r.id, name: r.name, ...d });
    }
    return out;
  }

  async cookoffEntries(day: number) {
    // derbyEntries와 같은 방식 (도감 JSON의 cookoff.day)
    const rows = await this.db.$queryRaw<{ id: string; name: string; d: unknown }[]>`
      SELECT id, name, collection->'cookoff' AS d FROM "Character"
      WHERE collection->'cookoff'->>'day' = ${String(day)}`;
    const out: CookoffRow[] = [];
    for (const r of rows) {
      const d = cleanCookoff(r.d);
      if (d && d.day === day) out.push({ characterId: r.id, name: r.name, ...d });
    }
    return out;
  }

  async claimServerState(key: string | readonly string[], value: unknown, mails?: MailNew[]) {
    const keys = typeof key === 'string' ? [key] : key;
    try {
      await this.db.$transaction([
        ...keys.map((k) =>
          this.db.serverState.create({ data: { key: k, value: value as Prisma.InputJsonValue } }),
        ),
        ...this.systemMailOps(mails),
      ]);
      return true;
    } catch (err) {
      // 다른 접속이 먼저 넣음 (고유 키) → 트랜잭션 전체가 되돌려져 편지도 없음
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return false;
      throw err;
    }
  }

  async completeTownProject(id: string, mails?: MailNew[]) {
    await this.db.$transaction([
      this.db.townProject.upsert({
        where: { id },
        create: { id, completedAt: new Date() },
        update: { completedAt: new Date() },
      }),
      ...this.systemMailOps(mails),
    ]);
  }

  async economyRaw(since: Date): Promise<EconomyRaw> {
    const [days, items, chars, active7d, trees] = await Promise.all([
      this.db.$queryRaw<{ day: string; reason: string; pos: bigint; neg: bigint; count: bigint }[]>`
        select to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') as day, reason,
          coalesce(sum(case when delta > 0 then delta else 0 end), 0) as pos,
          coalesce(sum(case when delta < 0 then delta else 0 end), 0) as neg,
          count(*) as count
        from "GoldLog" where "createdAt" >= ${since}
        group by 1, 2 order by 1`,
      this.db.goldLog.findMany({
        where: {
          createdAt: { gte: since },
          detail: { not: null },
          OR: [
            { reason: { in: ['sell', 'ship', 'buy', 'island'] } },
            { reason: 'mail', detail: { startsWith: PRETTY_MAIL_PREFIX } },
          ],
        },
        select: { reason: true, detail: true, delta: true },
        take: 20_000,
        orderBy: { id: 'desc' },
      }),
      this.db.character.findMany({ select: { gold: true } }),
      this.db.account.count({
        where: { lastLoginAt: { gte: new Date(Date.now() - 7 * 86_400_000) } },
      }),
      this.db.farmDecor.groupBy({
        by: ['kind', 'characterId'],
        where: { kind: { in: [...SAPLING_IDS] } },
        _count: { _all: true },
      }),
    ]);
    const fruitTrees = new Map<string, { kind: string; count: number; islands: number }>();
    for (const t of trees) {
      const x =
        fruitTrees.get(t.kind) ??
        fruitTrees.set(t.kind, { kind: t.kind, count: 0, islands: 0 }).get(t.kind)!;
      x.count += t._count._all;
      x.islands++;
    }
    return {
      days: days.map((r) => ({
        day: r.day,
        reason: r.reason,
        pos: Number(r.pos),
        neg: Number(r.neg),
        count: Number(r.count),
      })),
      items: items.map((r) => ({ reason: r.reason, detail: r.detail ?? '', delta: r.delta })),
      golds: chars.map((c) => c.gold),
      active7d,
      fruitTrees: [...fruitTrees.values()],
    };
  }

  async addSnapshot(s: SnapshotNew) {
    const row = await this.db.characterSnapshot.create({
      data: {
        characterId: s.characterId,
        characterName: s.characterName,
        kind: s.kind,
        takenBy: s.takenBy,
        note: s.note,
        gold: s.economy.gold,
        items: itemCount(s.economy),
        data: economyToJson(s.economy) as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    // 오래된 것 지우기
    const old = await this.db.characterSnapshot.findMany({
      where: { characterId: s.characterId },
      orderBy: { id: 'desc' },
      skip: SNAPSHOT_KEEP,
      select: { id: true },
    });
    if (old.length)
      await this.db.characterSnapshot.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
    return row.id;
  }

  async autoSnapshot(s: Omit<SnapshotNew, 'kind' | 'takenBy' | 'note'>, minAgeMs: number) {
    const last = await this.db.characterSnapshot.findFirst({
      where: { characterId: s.characterId, kind: 'auto' },
      orderBy: { id: 'desc' },
      select: { createdAt: true },
    });
    if (last && Date.now() - last.createdAt.getTime() < minAgeMs) return null;
    return this.addSnapshot({ ...s, kind: 'auto', takenBy: null, note: '' });
  }

  async listSnapshots(characterId: string, limit: number): Promise<SnapshotRow[]> {
    const rows = await this.db.characterSnapshot.findMany({
      where: { characterId },
      orderBy: { id: 'desc' },
      take: limit,
      omit: { data: true },
    });
    return rows.map((r) => ({ ...r, kind: r.kind as SnapshotKind }));
  }

  async getSnapshot(id: number) {
    const r = await this.db.characterSnapshot.findUnique({ where: { id } });
    return r ? { ...r, kind: r.kind as SnapshotKind } : null;
  }

  async health() {
    const t = performance.now();
    const rows = await this.db.$queryRaw<{ size: bigint }[]>`
      select pg_database_size(current_database()) as size`;
    const pingMs = Math.round((performance.now() - t) * 10) / 10;
    return { pingMs, sizeMb: Math.round(Number(rows[0]?.size ?? 0) / 1024 / 1024) };
  }

  async dayRecords(
    who: { characterId: string; accountId: string },
    from: Date,
    to: Date,
  ): Promise<DayRecords> {
    const at = { gte: from, lt: to };
    const [gold, mails, reports, actions, snapshots, feedback] = await Promise.all([
      this.db.goldLog.findMany({
        where: { characterId: who.characterId, createdAt: at },
        orderBy: { id: 'asc' },
        take: DAY_GOLD_MAX + 1,
      }),
      this.db.mail.findMany({
        where: { toCharacterId: who.characterId, OR: [{ createdAt: at }, { claimedAt: at }] },
        orderBy: { id: 'asc' },
      }),
      this.db.report.findMany({
        where: {
          createdAt: at,
          OR: [{ reporterId: who.characterId }, { targetId: who.characterId }],
        },
        orderBy: { id: 'asc' },
        include: { reporter: { select: { name: true } }, target: { select: { name: true } } },
      }),
      this.db.adminAction.findMany({
        where: { targetAccountId: who.accountId, createdAt: at },
        orderBy: { id: 'asc' },
      }),
      this.db.characterSnapshot.findMany({
        where: { characterId: who.characterId, createdAt: at },
        orderBy: { id: 'asc' },
        omit: { data: true },
      }),
      this.db.feedback.findMany({
        where: { accountId: who.accountId, createdAt: at },
        orderBy: { id: 'asc' },
      }),
    ]);
    return {
      gold: gold.slice(0, DAY_GOLD_MAX).map((r) => ({
        id: r.id,
        at: r.createdAt,
        reason: r.reason as GoldLogEntry['reason'],
        delta: r.delta,
        balance: r.balance,
        detail: r.detail ?? undefined,
      })),
      goldCut: gold.length > DAY_GOLD_MAX,
      mails: mails.map(toMail),
      reports: reports.map(toReport),
      actions: actions.map(toAdminAction),
      snapshots: snapshots.map((r) => ({ ...r, kind: r.kind as SnapshotKind })),
      feedback: feedback.map((r) => ({ ...r, client: r.client ?? undefined })),
    };
  }

  async goldGains(since: Date, split: Date): Promise<GoldGain[]> {
    const rows = await this.db.$queryRaw<
      { id: string; name: string; reason: string; recent: bigint; before: bigint }[]
    >`
      select g."characterId" as id, c.name, g.reason,
        coalesce(sum(case when g."createdAt" >= ${split} then g.delta else 0 end), 0) as recent,
        coalesce(sum(case when g."createdAt" < ${split} then g.delta else 0 end), 0) as before
      from "GoldLog" g join "Character" c on c.id = g."characterId"
      where g."createdAt" >= ${since} and g.delta > 0
        and g.reason not in (${Prisma.join([...NOT_EARNED])})
      group by 1, 2, 3`;
    const by = new Map<string, GoldGain & { top: number }>();
    for (const r of rows) {
      const x =
        by.get(r.id) ??
        by.set(r.id, { name: r.name, recent: 0, before: 0, topReason: '', top: 0 }).get(r.id)!;
      const recent = Number(r.recent);
      x.recent += recent;
      x.before += Number(r.before);
      if (recent > x.top) {
        x.top = recent;
        x.topReason = r.reason;
      }
    }
    return [...by.values()].map(({ top: _top, ...x }) => x);
  }

  async economySummary(since: Date): Promise<EconomySummary> {
    const [agg, richest, byReason] = await Promise.all([
      this.db.character.aggregate({ _count: true, _sum: { gold: true } }),
      this.db.character.findMany({
        orderBy: { gold: 'desc' },
        take: 5,
        select: { name: true, gold: true },
      }),
      this.db.goldLog.groupBy({
        by: ['reason'],
        where: { createdAt: { gte: since } },
        _sum: { delta: true },
        _count: true,
      }),
    ]);
    return {
      characters: agg._count,
      totalGold: agg._sum.gold ?? 0,
      richest,
      byReason: byReason.map((r) => ({
        reason: r.reason,
        total: r._sum.delta ?? 0,
        count: r._count,
      })),
    };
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

  async goldLogsPage(characterId: string, beforeId: number | undefined, limit: number) {
    const rows = await this.db.goldLog.findMany({
      where: { characterId, ...(beforeId !== undefined ? { id: { lt: beforeId } } : {}) },
      orderBy: { id: 'desc' },
      take: limit,
    });
    return rows.map((r) => ({
      id: r.id,
      at: r.createdAt,
      reason: r.reason as GoldLogEntry['reason'],
      delta: r.delta,
      balance: r.balance,
      detail: r.detail ?? undefined,
    }));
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
