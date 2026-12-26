// 계정·캐릭터 저장소. 운영은 PostgreSQL(PrismaStore), 테스트·DB 없는 개발은 MemoryStore
import { randomUUID } from 'node:crypto';
import {
  emptyBag,
  type BagState,
  type DecorRecord,
  type GuestbookEntry,
  type GuestVisit,
  emptyInventory,
  emptySkills,
  type FarmTileRecord,
  type Inventory,
  type Collection,
  type CritterBonds,
  type RequestProgress,
  type ResidentBonds,
  type MapId,
  type SkillXp,
  type Perks,
  type Barn,
  type Coop,
  type Greenhouse,
  type Pet,
  CLASSIC_ISLAND,
  type CookoffRecord,
  type DerbyRecord,
  type MuseumRecord,
} from '@mmo/shared';
import type { HouseStyle, MarketBonus, ReportStatus, SmeltJob } from '@mmo/shared';
import {
  SAPLING_IDS,
  type DayReasonRow,
  type EconomyRaw,
  type ItemLogRow,
} from './economyReport.ts';
import { NOT_EARNED, type GoldGain } from './admin/inbox.ts';
import { DAY_GOLD_MAX, type DayRecords } from './admin/timeline.ts';
import {
  SNAPSHOT_KEEP,
  economyToJson,
  itemCount,
  type SnapshotNew,
  type SnapshotRow,
} from './snapshot.ts';

/** 이번 주 사랑받은 사진 한 장 (store.weeklyPhotos) */
export interface WeeklyPhotoRow {
  ownerId: string;
  /** 집 주인 캐릭터 이름 */
  name: string;
  /** 사진 글 (photoFrame.ts) */
  label: string;
  /** 이번 주 ♥ */
  likes: number;
}

export interface AccountRecord {
  id: string;
  username: string;
  passwordHash: string;
  /** player | gm (없으면 player) */
  role?: string;
  mutedUntil?: Date | null;
  bannedUntil?: Date | null;
  banReason?: string | null;
  /** 로그인 토큰 버전 (토큰의 tv와 같아야 유효) */
  tokenVersion?: number;
}

/** 운영자 화면의 캐릭터 한 줄 */
export interface CharacterSummary {
  characterId: string;
  accountId: string;
  name: string;
  username: string;
  role: string;
  currentMap: string;
  x: number;
  y: number;
  gold: number;
  mutedUntil: Date | null;
  bannedUntil: Date | null;
  banReason: string | null;
  createdAt?: Date;
  lastLoginAt?: Date | null;
}

/** 운영자 기록 한 줄 (prisma AdminAction) */
export interface AdminActionRecord {
  actorAccountId: string;
  actorName: string;
  source: 'chat' | 'web' | 'cli';
  action: string;
  targetAccountId?: string | null;
  targetName?: string | null;
  params: Record<string, unknown>;
  before?: unknown;
  after?: unknown;
  reason: string;
  requestId: string;
  result: 'ok' | 'failed';
  error?: string | null;
}

/** 먼저 적어 둔 기록을 마무리할 때 바꾸는 것 */
export type AdminActionOutcome = Pick<AdminActionRecord, 'result' | 'error'> &
  Partial<Pick<AdminActionRecord, 'params' | 'before' | 'after'>>;

export interface AdminActionEntry extends AdminActionRecord {
  id: number;
  createdAt: Date;
  revertedBy: number | null;
}

/** 경제 현황 (운영자 화면) */
export interface EconomySummary {
  characters: number;
  totalGold: number;
  richest: { name: string; gold: number }[];
  /** 기간 안 골드 기록: 이유별 합계 */
  byReason: { reason: string; total: number; count: number }[];
}

export interface CharacterRecord {
  id: string;
  accountId: string;
  name: string;
  look: number;
  currentMap: string;
  x: number;
  y: number;
  facing: string;
  energy: number;
  /** 기력을 마지막으로 채운 게임 날짜 */
  energyDay: number;
  /** 든든한 아침을 마지막으로 먹은 게임 날짜 (없으면 안 먹음) */
  breakfastDay?: number;
  /** 모닥불 온기를 받은 게임 날짜·그날 받은 양 (하루 한도) */
  fireDay?: number;
  fireWarmth?: number;
  /** 처마 찻집에서 차를 마신 게임 날짜 */
  teaDay?: number;
  water: number;
  /** 내 농장 섬 시드 (없으면 classic) */
  island?: string;
}

/** 접속 중인 캐릭터의 저장 내용 (위치 + 기력·물) */
export interface PositionUpdate {
  characterId: string;
  currentMap: MapId;
  x: number;
  y: number;
  facing: string;
  energy: number;
  energyDay: number;
  breakfastDay?: number;
  /** 모닥불 온기를 받은 게임 날짜·그날 받은 양 (하루 한도) */
  fireDay?: number;
  fireWarmth?: number;
  /** 처마 찻집에서 차를 마신 게임 날짜 */
  teaDay?: number;
  water: number;
}

export interface ShippingRecord {
  itemId: string;
  quantity: number;
  /** 넣은 게임 날짜 */
  day: number;
  /** 넣은 때 값으로 정해진 골드 합 (market.ts). 없으면 정산 때 기준가 */
  value?: number;
}

/** 번호·시각이 붙은 골드 기록 (운영자 페이지) */
export interface GoldLogRow extends GoldLogEntry {
  id: number;
  at: Date | null;
}

export interface GoldLogEntry {
  reason:
    | 'start'
    | 'buy'
    | 'sell'
    | 'ship'
    | 'trade'
    | 'gift'
    | 'project'
    | 'upgrade'
    | 'expand'
    | 'mail'
    | 'outfit'
    | 'house'
    | 'houseFund'
    | 'coop'
    | 'greenhouse'
    | 'barn'
    | 'island'
    | 'collection'
    | 'request'
    | 'admin';
  delta: number;
  balance: number;
  detail?: string;
}

/** 캐릭터의 골드·인벤토리·출하함·숙련도·오늘 채집한 지점 (한 번에 읽고 한 번에 저장) */
export interface Economy {
  gold: number;
  inventoryReady: boolean;
  inventory: Inventory;
  shipping: ShippingRecord[];
  /** 숙련도 누적 XP */
  skills: SkillXp;
  /** 숙련도 특기 (perks.ts). 없으면 저장하지 않음 */
  perks?: Perks;
  /** "맵:지점" → 채집한 게임 날짜 */
  gathered: Record<string, number>;
  /** 농장 확장 단계 (0, 1, 2) */
  farmLevel: number;
  /** 내 농장·내 집에 놓은 꾸미기·가구·보관 상자 (decorDirty일 때만 저장) */
  decor: DecorRecord[];
  /** 가방 확장 진행 (칸 수 = inventory 길이) */
  bag: BagState;
  /** 옷장: 산 옷 id (처음 옷은 외형에서 정해짐, cleanWardrobe로 합침). 없으면 저장하지 않음 */
  wardrobe?: string[];
  /** 입은 옷 (encodeOutfit). null이면 외형 프리셋 */
  outfit?: string | null;
  /** 도감 (collection.ts). 없으면 저장하지 않음 */
  collection?: Collection;
  /** 동물 친구 (critters.ts). 없으면 저장하지 않음 */
  critters?: CritterBonds;
  /** 반려동물 (pet.ts). null = 아직 없음, undefined(읽을 수 없는 새 모양)면 저장하지 않음 */
  pet?: Pet | null;
  /** 닭장 (coop.ts). null = 아직 없음, undefined(읽을 수 없는 새 모양)면 저장하지 않음 */
  coop?: Coop | null;
  /** 유리 온실 (greenhouse.ts). null = 아직 없음, undefined(읽을 수 없는 새 모양)면 저장하지 않음 */
  greenhouse?: Greenhouse | null;
  /** 외양간 (barn.ts). null = 아직 없음, undefined(읽을 수 없는 새 모양)면 저장하지 않음 */
  barn?: Barn | null;
  /** 주민 부탁 진행 (requests.ts). 없으면 저장하지 않음 */
  requests?: RequestProgress;
  /** 주민 친밀도 (residents.ts). 없으면 저장하지 않음 */
  residents?: ResidentBonds;
  /** 섬 별점 최고 (islandRating.ts). 없으면 저장하지 않음 */
  islandStars?: number;
  /** 오늘의 귀한 것으로 받은 웃돈 (market.ts). 없으면 저장하지 않음 */
  market?: MarketBonus;
  /** 화로에 넣은 것 (smelting.ts). 없으면 저장하지 않음 */
  smelting?: SmeltJob[];
  /** 집 고치기 (houseStyle.ts). 없으면 저장하지 않음 */
  house?: HouseStyle;
}

/** 새 캐릭터의 경제 */
export const emptyEconomy = (): Economy => ({
  gold: 0,
  inventoryReady: false,
  inventory: emptyInventory(),
  shipping: [],
  skills: emptySkills(),
  gathered: {},
  farmLevel: 0,
  decor: [],
  bag: emptyBag(),
  pet: null,
  coop: null,
  greenhouse: null,
  barn: null,
});

/** 한 캐릭터의 경제 저장 한 건 (거래·선물은 두 명을 한 트랜잭션으로) */
export interface EconomySave {
  characterId: string;
  economy: Economy;
  logs: GoldLogEntry[];
  /** 꾸미기·상자도 같이 저장 (농장 룸에서 바꿨을 때만) */
  withDecor?: boolean;
  /** 주인의 농장 칸도 같은 트랜잭션으로 (수확: 칸에서 없어진 작물과 가방에 든 작물이 함께 저장) */
  farm?: FarmSave;
  /** 저장에 실패해서 다시 싣는 마을 의뢰 기여 (기여량·달성·감사 편지) */
  contributions?: ContributionSave[];
  /** 섬 이사: 새 섬 (골드·밭 비우기와 한 트랜잭션) */
  island?: string;
  /** 기력·아침 기록도 같이 (든든한 아침: 먹은 음식과 찬 기력이 함께) */
  vitals?: {
    energy: number;
    energyDay: number;
    breakfastDay: number;
    fireDay: number;
    fireWarmth: number;
    teaDay: number;
  };
}

/** 경제 저장에 같이 실을 것 */
export type EconomyExtra = Pick<EconomySave, 'farm' | 'contributions' | 'island' | 'vitals'>;

export interface FarmSave {
  ownerId: string;
  tiles: FarmTileRecord[];
}

/** 친구 목록 한 줄 */
export interface FriendRecord {
  characterId: string;
  accountId: string;
  name: string;
  /** 내가 추가함 */
  added: boolean;
  /** 상대가 나를 추가함 (상대 농장 방문 가능) */
  addedMe: boolean;
  /** 내가 이 친구에게 밭일을 맡김 */
  helper: boolean;
  /** 이 친구가 나에게 밭일을 맡김 */
  helps: boolean;
  /** 상대 농장 섬 시드 */
  island: string;
}

/** 초대장 한 장 (상대 쪽 정보: 받은 것은 섬 주인, 보낸 것은 받은 사람) */
export interface InviteRecord {
  characterId: string;
  accountId: string;
  name: string;
  island: string;
  sentAt: Date;
  expiresAt: Date;
}

/** 마을 의뢰 기여 합계 한 줄 */
export interface ContributionRecord {
  projectId: string;
  characterId: string;
  /** 기여한 캐릭터 이름 (순위 표시) */
  name: string;
  goalIndex: number;
  amount: number;
}

export interface TownProjectsRecord {
  /** 달성한 의뢰 id */
  completed: string[];
  contributions: ContributionRecord[];
}

/** 기여 한 번: 이만큼 더함 (+ 이 기여로 달성했으면 completeProject) */
export interface ContributionSave {
  projectId: string;
  characterId: string;
  goalIndex: number;
  add: number;
  completeProject?: boolean;
  /** 달성했을 때 기여한 모두에게 보낼 감사 편지 (기여와 같은 트랜잭션으로) */
  mails?: MailNew[];
}

/** 새 편지 */
export interface ReportRecord {
  id: number;
  reporterName: string;
  targetName: string;
  reason: string;
  createdAt: Date;
  status: ReportStatus;
  handledBy: string | null;
  handledAt: Date | null;
  note: string | null;
}

/** 운영자 지급 편지의 보낸 이 (fromCharacterId는 'system' — 플레이어는 가질 수 없음) */
export const ADMIN_MAIL_FROM = '운영자';

export interface MailNew {
  toCharacterId: string;
  fromCharacterId: string;
  fromName: string;
  text: string;
  itemId?: string;
  quantity: number;
  gold: number;
}

export interface MailRecord extends MailNew {
  id: number;
  createdAt: Date;
  readAt: Date | null;
  claimedAt: Date | null;
}

/** 플레이테스트 의견 한 개 */
export interface FeedbackRecord {
  accountId: string;
  characterName: string;
  kind: string;
  text: string;
  map: string;
  tileX: number;
  tileY: number;
  gameTime: string;
  appVersion: string;
  client?: string;
}

export interface FeedbackEntry extends FeedbackRecord {
  id: number;
  createdAt: Date;
}

/** 이미 있는 아이디·이름으로 만들려고 할 때 */
export class DuplicateError extends Error {
  constructor(readonly field: 'username' | 'name' | 'character') {
    super(`duplicate ${field}`);
  }
}

/** 낚시 대회 정산용 한 줄 (shared derby.ts DerbyRecord + 캐릭터) */
export type DerbyRow = DerbyRecord & { characterId: string; name: string };
/** 요리 대회 정산용 한 줄 (shared cookoff.ts CookoffRecord + 캐릭터) */
export type CookoffRow = CookoffRecord & { characterId: string; name: string };

/** 마을 전시실에 맡긴 한 캐릭터의 기록 (museumRows) */
export interface MuseumRow {
  characterId: string;
  name: string;
  museum: MuseumRecord;
}

export interface Store {
  readonly kind: 'postgres' | 'memory';
  createAccount(username: string, passwordHash: string): Promise<AccountRecord>;
  findAccountByUsername(username: string): Promise<AccountRecord | null>;
  findAccount(id: string): Promise<AccountRecord | null>;
  touchLogin(accountId: string): Promise<void>;
  /** 캐릭터와 첫 밭(starter.ts)을 한 번에. 밭에 이미 무엇이 있으면 밭은 그대로 둠 */
  createCharacter(
    data: Omit<CharacterRecord, 'id'>,
    farm?: FarmTileRecord[],
  ): Promise<CharacterRecord>;
  findCharacterByAccount(accountId: string): Promise<CharacterRecord | null>;
  savePositions(updates: PositionUpdate[]): Promise<void>;
  /** 농장 주인(계정)의 경작한 칸 전부 */
  loadFarm(ownerId: string): Promise<FarmTileRecord[]>;
  /** 농장 칸 전부를 이 내용으로 바꿈 */
  saveFarm(ownerId: string, tiles: FarmTileRecord[]): Promise<void>;
  loadEconomy(characterId: string): Promise<Economy>;
  /**
   * 골드·인벤토리·출하함과 골드 기록을 한 트랜잭션으로 저장.
   * 돈이 오간 직후 바로 부르므로, 서버가 꺼져도 골드와 기록이 어긋나거나 아이템이 되살아나지 않음.
   */
  saveEconomy(
    characterId: string,
    economy: Economy,
    logs: GoldLogEntry[],
    /** 꾸미기·보관 상자까지 같은 트랜잭션으로 (아니면 DB의 꾸미기는 그대로) */
    withDecor?: boolean,
    /** 농장 칸(농장 주인이 자기 농장에서)·다시 싣는 기여까지 같은 트랜잭션으로 */
    extra?: EconomyExtra,
  ): Promise<void>;
  goldLogs(characterId: string): Promise<GoldLogEntry[]>;
  /** 골드 기록 한 쪽 (최근 것부터, beforeId보다 오래된 것). 운영자 캐릭터 상세 */
  goldLogsPage(
    characterId: string,
    beforeId: number | undefined,
    limit: number,
  ): Promise<GoldLogRow[]>;
  /** 여러 캐릭터의 경제를 한 트랜잭션으로 (거래·선물: 한쪽만 저장되는 일이 없게) */
  saveEconomies(saves: EconomySave[]): Promise<void>;
  /** 이름으로 캐릭터 찾기 (대소문자 구분 없음) */
  findCharacterByName(name: string): Promise<CharacterRecord | null>;
  /**
   * 손님이 섬에 들어옴: 처음이면 도장(first), 이번 주 방문 기록. stamps = 손님의 도장 수.
   * mails: 처음 찍힌 도장이면 그 도장 수로 만든 편지(도장 보상·방문 기념품)를 도장과 같은 트랜잭션으로
   */
  recordIslandVisit(
    visitorId: string,
    ownerId: string,
    week: string,
    mails?: (stamps: number) => MailNew[],
  ): Promise<{ first: boolean; stamps: number }>;
  /** 손님의 도장 수 */
  countStamps(visitorId: string): Promise<number>;
  /** 그 주 구경 온 사람이 많은 섬 (많은 순, 같으면 별점 순) */
  prettyIslands(
    week: string,
    limit: number,
  ): Promise<{ characterId: string; name: string; stars: number; visitors: number }[]>;
  /** 지난주 정산 기록 (없으면 undefined, 1등이 없었으면 ownerId null) */
  findWeeklyIsland(week: string): Promise<{ ownerId: string | null; visitors: number } | undefined>;
  /** 정산 기록 남기기 (이미 있으면 false → 두 번 주지 않음). 처음 남길 때만 상금 편지를 같은 트랜잭션으로 */
  saveWeeklyIsland(
    week: string,
    ownerId: string | null,
    visitors: number,
    prize?: MailNew,
  ): Promise<boolean>;
  /** 섬 이사: 내 농장 섬 시드를 바꿈 */
  setCharacterIsland(characterId: string, island: string): Promise<void>;
  /** characterId가 friendId를 친구로 추가 (이미 있으면 그대로) */
  addFriend(characterId: string, friendId: string): Promise<void>;
  removeFriend(characterId: string, friendId: string): Promise<void>;
  /** 내가 추가한 친구에게 밭일 맡기기·거두기 (친구가 아니면 false) */
  setHelper(characterId: string, friendId: string, on: boolean): Promise<boolean>;
  /** 내가 밭일을 맡긴 친구 캐릭터 id들 */
  listHelpers(characterId: string): Promise<string[]>;
  /** 내가 추가했거나 나를 추가한 사람들 (이름순) */
  listFriends(characterId: string): Promise<FriendRecord[]>;
  /** 나를 친구로 추가한 캐릭터 id들 */
  friendedBy(characterId: string): Promise<string[]>;
  /** 농장 방문 허락: 주인(계정)이 손님(계정)을 친구로 추가했는지 */
  canVisitFarm(ownerAccountId: string, visitorAccountId: string): Promise<boolean>;
  /** 집 방명록 전부 (주인 캐릭터 id) */
  listHouseGuests(ownerId: string): Promise<GuestbookEntry[]>;
  /** 손님 한 줄 바꾸기 (없으면 만듦). 바꾼 뒤의 줄 */
  saveHouseGuest(
    ownerId: string,
    guestId: string,
    change: { liked?: boolean; note?: string; reply?: string },
  ): Promise<GuestbookEntry>;
  /** 주인이 한 줄 지우기 */
  deleteHouseGuest(ownerId: string, guestId: string): Promise<void>;
  /** 손님이 사진 액자에 ♥ 하나 (방명록 줄이 없으면 만듦). 그 게임 날짜에 이미 남겼으면 false (수도 그대로) */
  addPhotoLike(
    ownerId: string,
    guestId: string,
    day: number,
    photo?: string,
    /** 이번 주 ♥도 셈 (게시판 "이번 주 사랑받은 사진") — week = weekKey, label = 걸린 사진 글 */
    weekly?: { week: string; label: string },
  ): Promise<boolean>;
  /** 집 주인이 사진마다 받은 ♥ (photoKey → 수) */
  photoHearts(ownerId: string): Promise<Record<string, number>>;
  /** 이 주에 ♥를 가장 많이 받은 사진 (많은 차례) */
  /**
   * 이번 주 ♥가 많은 사진 — owners(보는 사람이 갈 수 있는 집)이거나 주인이 공개(photoPublic)한 것,
   * 보는 사람과 주인 사이에 차단이 있으면(어느 쪽이든) 뺌, 지금도 액자에 걸린 사진만
   * (거둬 내거나 바꾼 사진은 게시판에서 바로 빠짐). hide(오늘 나를 내보낸 집 등)는 공개해도 뺌
   */
  weeklyPhotos(
    week: string,
    limit: number,
    viewer: string,
    owners: readonly string[],
    hide?: readonly string[],
  ): Promise<WeeklyPhotoRow[]>;
  /** 내 사진을 게시판에 모두에게 보이는지 */
  photoPublic(characterId: string): Promise<boolean>;
  setPhotoPublic(characterId: string, on: boolean): Promise<void>;
  /** 내가(손님) 여러 집 방명록에 남긴 것 전부 */
  listGuestVisits(guestId: string): Promise<GuestVisit[]>;
  /** 섬 초대장 보내기 (같은 사람에게 이미 있으면 보낸 시각·끝나는 시각을 새로) */
  saveInvitation(fromId: string, toId: string, expiresAt: Date): Promise<void>;
  /** 초대장 지우기 (취소·사용·내보내기) */
  deleteInvitation(fromId: string, toId: string): Promise<void>;
  /** 아직 유효한 초대장의 끝나는 시각 (없거나 지났으면 null) */
  findInvitation(fromId: string, toId: string, now: Date): Promise<Date | null>;
  /** 내가 받은·보낸 유효한 초대장 (지난 것은 지움) */
  listInvitations(
    characterId: string,
    now: Date,
  ): Promise<{ received: InviteRecord[]; sent: InviteRecord[] }>;
  /** 내가 차단한 사람들 */
  listBlocks(ownerId: string): Promise<{ characterId: string; name: string }[]>;
  /** 차단하기(on)·풀기 */
  setBlock(ownerId: string, blockedId: string, on: boolean): Promise<void>;
  /** owner가 other를 차단했는지 */
  isBlocked(ownerId: string, otherId: string): Promise<boolean>;
  /** 신고 남기기 */
  saveReport(r: { reporterId: string; targetId: string; reason: string }): Promise<void>;
  /** 최근 신고 (최근 것부터) */
  /** 최근 신고 (status를 주면 그 상태만) */
  listReports(limit: number, status?: ReportStatus): Promise<ReportRecord[]>;
  getReport(id: number): Promise<ReportRecord | null>;
  /** 신고 처리·무시 (다시 열기 = open) */
  setReportStatus(id: number, status: ReportStatus, handledBy: string, note: string): Promise<void>;
  /** 마을 의뢰: 달성 기록과 기여 합계 전부 (서버가 켜질 때) */
  loadTownProjects(): Promise<TownProjectsRecord>;
  /** 기여 한 번 = 기여 합계 + 기여한 사람의 골드·가방 + (달성이면) 달성 기록을 한 트랜잭션으로 */
  saveContribution(c: ContributionSave, economy: EconomySave): Promise<void>;
  /** 편지 보내기 = 편지 + 보낸 사람의 골드·가방을 한 트랜잭션으로 */
  sendMail(mail: MailNew, sender: EconomySave): Promise<void>;
  /** 받은 편지 (최근 것부터). markRead면 안 읽은 편지를 읽음으로 */
  listMail(characterId: string, markRead?: boolean): Promise<MailRecord[]>;
  countMail(characterId: string): Promise<{ total: number; unread: number }>;
  getMail(id: number, characterId: string): Promise<MailRecord | null>;
  /**
   * 받기 = 받음 표시 + 받는 사람의 골드·가방을 한 트랜잭션으로.
   * 이미 받았으면(또는 내 편지가 아니면) 아무것도 저장하지 않고 false
   */
  claimMail(id: number, characterId: string, receiver: EconomySave): Promise<boolean>;
  /** 받을 것이 남지 않은 내 편지만 지움 */
  deleteMail(id: number, characterId: string): Promise<boolean>;
  /** 플레이테스트 의견 저장 */
  addFeedback(f: FeedbackRecord): Promise<void>;

  // ── 운영자 도구 ──
  /** logout: 이미 받은 로그인 토큰도 한 번에 모두 무효로 */
  setRole(accountId: string, role: string, logout?: boolean): Promise<void>;
  /** 이 역할의 계정들 (아이디 순) */
  listAccountsByRole(
    role: string,
  ): Promise<{ id: string; username: string; characterName: string | null }[]>;
  /** 이 계정의 로그인 토큰을 모두 무효로 (다음 요청부터 다시 로그인) */
  bumpTokenVersion(accountId: string): Promise<void>;
  /**
   * 비밀번호 바꾸기 + 토큰 버전 올리기 (다른 기기 로그아웃). 새 토큰 버전을 돌려줌.
   * 확인하는 사이 토큰 버전이 from에서 바뀌었으면 (역할·비밀번호가 먼저 바뀜) 바꾸지 않고 null
   */
  changePassword(accountId: string, passwordHash: string, from: number): Promise<number | null>;
  /** null이면 풀기 */
  setMute(accountId: string, until: Date | null): Promise<void>;
  setBan(accountId: string, until: Date | null, reason: string | null): Promise<void>;
  /** 이름 일부로 찾기 (빈 글이면 최근 가입 순). 운영자 화면 */
  searchCharacters(query: string, limit: number): Promise<CharacterSummary[]>;
  characterSummary(name: string): Promise<CharacterSummary | null>;
  /** 오프라인 캐릭터 위치 (구출) */
  setPosition(characterId: string, map: string, x: number, y: number): Promise<void>;
  /** 운영자 편지 (보낸 사람 가방 없음) → 편지 번호 */
  sendSystemMail(mail: MailNew): Promise<number>;
  /** 여러 통을 한 번에 (모두 보내거나 하나도 안 보냄) → 편지 번호들 */
  sendSystemMails(mails: MailNew[]): Promise<number[]>;
  getMailById(id: number): Promise<MailRecord | null>;
  /** 아직 받지 않은 편지만 한 번에 지움 (되돌리기) → 지운 수 */
  deleteUnclaimedMails(ids: readonly number[]): Promise<number>;
  addAdminAction(a: AdminActionRecord): Promise<number>;
  /** 하기 전에 적어 둔 기록에 결과를 적음 */
  finishAdminAction(id: number, outcome: AdminActionOutcome): Promise<void>;
  findAdminActionByRequest(requestId: string): Promise<AdminActionEntry | null>;
  getAdminAction(id: number): Promise<AdminActionEntry | null>;
  listAdminActions(limit: number, targetAccountId?: string): Promise<AdminActionEntry[]>;
  /** 이 기록을 되돌릴 권리를 하나만 가짐 (되돌리기 전에). 이미 되돌렸거나 되돌리는 중이면 false */
  claimRevert(id: number, by: number): Promise<boolean>;
  /** 되돌리지 못한 것이 확실하면 권리를 돌려줌 */
  releaseRevert(id: number, by: number): Promise<void>;
  getServerState(key: string): Promise<unknown>;
  /** mails가 있으면 같은 트랜잭션으로 편지도 (축제 정산처럼 "보냈음" 표시와 편지가 함께) */
  setServerState(key: string, value: unknown, mails?: MailNew[]): Promise<void>;
  /**
   * 키가 아직 없을 때만 저장하고 편지도 (한 트랜잭션). 처음 넣었으면 true, 이미 있으면 false (편지 없음).
   * 접속이 겹쳐도 한 번만 주는 보상 (주민 생일 감사 편지)
   */
  /** 키(여럿이면 모두)를 처음 넣는 트랜잭션에서만 편지까지 넣고 true. 하나라도 이미 있으면 아무것도 넣지 않고 false */
  claimServerState(
    key: string | readonly string[],
    value: unknown,
    mails?: MailNew[],
  ): Promise<boolean>;
  /** 이 글로 시작하는 서버 상태 키 수 (광장 첫 등불 나무 — 마을 이야기를 마친 사람) */
  countServerState(prefix: string): Promise<number>;
  /** 이 날 낚시 대회 기록이 저장된 캐릭터 (도감 JSON derby.day = day — derby.ts 정산) */
  derbyEntries(day: number): Promise<DerbyRow[]>;
  /** 이 날 요리 대회 기록이 저장된 캐릭터 (도감 JSON cookoff.day = day — cookoff.ts 정산) */
  cookoffEntries(day: number): Promise<CookoffRow[]>;
  /** 마을 전시실에 맡긴 기록이 있는 캐릭터 모두 (도감 JSON museum — museumBoard.ts, 서버가 켜질 때 한 번) */
  museumRows(): Promise<MuseumRow[]>;
  /** 마을 의뢰 달성 기록 (운영자 /의뢰완료) */
  completeTownProject(id: string, mails?: MailNew[]): Promise<void>;
  economySummary(since: Date): Promise<EconomySummary>;
  /** 운영자 경제 모니터링 원자료 (economyReport.ts buildEconomyReport) */
  economyRaw(since: Date): Promise<EconomyRaw>;
  /** 운영자 "한 사람의 하루": from~to 사이 이 사람의 기록 (골드는 DAY_GOLD_MAX개까지) */
  dayRecords(
    who: { characterId: string; accountId: string },
    from: Date,
    to: Date,
  ): Promise<DayRecords>;
  /** 사람마다 번 골드: split 뒤(최근)와 since~split(앞) — 운영자 "먼저 볼 것" */
  goldGains(since: Date, split: Date): Promise<GoldGain[]>;
  /** DB 응답 시간·크기 (운영자 대시보드). 메모리 저장소는 0·null */
  health(): Promise<{ pingMs: number; sizeMb: number | null }>;
  /** 이 시각 이후 의견 (오래된 것부터) */
  listFeedback(since?: Date): Promise<FeedbackEntry[]>;
  /** 캐릭터 스냅샷 저장 (snapshot.ts). 캐릭터마다 SNAPSHOT_KEEP개만 남김 */
  addSnapshot(s: SnapshotNew): Promise<number>;
  /** 마지막 자동 스냅샷이 minAgeMs보다 오래됐을 때만 저장. 저장했으면 번호 */
  autoSnapshot(
    s: Omit<SnapshotNew, 'kind' | 'takenBy' | 'note'>,
    minAgeMs: number,
  ): Promise<number | null>;
  /** 최근 것부터 */
  listSnapshots(characterId: string, limit: number): Promise<SnapshotRow[]>;
  getSnapshot(id: number): Promise<(SnapshotRow & { data: unknown }) | null>;
}

export class MemoryStore implements Store {
  readonly kind = 'memory';
  accounts = new Map<string, AccountRecord>();
  characters = new Map<string, CharacterRecord>();
  farms = new Map<string, FarmTileRecord[]>();
  economies = new Map<string, Economy>();
  logs = new Map<string, GoldLogEntry[]>();
  /** "내 id→친구 id" */
  friendships = new Set<string>();
  helpers = new Set<string>();
  /** "의뢰|캐릭터|목표" → 합계 */
  contributions = new Map<string, number>();
  completedProjects = new Set<string>();
  /** 테스트에서 저장 횟수를 확인하려고 */
  saves = 0;

  async createAccount(username: string, passwordHash: string) {
    if ([...this.accounts.values()].some((a) => a.username === username)) {
      throw new DuplicateError('username');
    }
    const account = { id: randomUUID(), username, passwordHash };
    this.accounts.set(account.id, account);
    return { ...account };
  }

  async findAccountByUsername(username: string) {
    const a = [...this.accounts.values()].find((x) => x.username === username);
    return a ? { ...a } : null;
  }

  async findAccount(id: string) {
    const a = this.accounts.get(id);
    return a ? { ...a } : null;
  }

  async touchLogin() {}

  async createCharacter(data: Omit<CharacterRecord, 'id'>, farm: FarmTileRecord[] = []) {
    const all = [...this.characters.values()];
    if (all.some((c) => c.accountId === data.accountId)) throw new DuplicateError('character');
    if (all.some((c) => c.name.toLowerCase() === data.name.toLowerCase())) {
      throw new DuplicateError('name');
    }
    const c = { id: randomUUID(), ...data };
    this.characters.set(c.id, c);
    if (farm.length && !this.farms.get(data.accountId)?.length)
      await this.saveFarm(data.accountId, farm);
    return { ...c };
  }

  async findCharacterByAccount(accountId: string) {
    const c = [...this.characters.values()].find((x) => x.accountId === accountId);
    return c ? { ...c } : null;
  }

  async savePositions(updates: PositionUpdate[]) {
    this.saves++;
    for (const u of updates) {
      const c = this.characters.get(u.characterId);
      if (c) {
        Object.assign(c, {
          currentMap: u.currentMap,
          x: u.x,
          y: u.y,
          facing: u.facing,
          energy: u.energy,
          energyDay: u.energyDay,
          ...(u.breakfastDay !== undefined ? { breakfastDay: u.breakfastDay } : {}),
          ...(u.fireDay !== undefined ? { fireDay: u.fireDay, fireWarmth: u.fireWarmth ?? 0 } : {}),
          ...(u.teaDay !== undefined ? { teaDay: u.teaDay } : {}),
          water: u.water,
        });
      }
    }
  }

  async loadFarm(ownerId: string) {
    return (this.farms.get(ownerId) ?? []).map((t) => ({ ...t }));
  }

  async saveFarm(ownerId: string, tiles: FarmTileRecord[]) {
    this.farms.set(
      ownerId,
      tiles.map((t) => ({ ...t })),
    );
  }

  async loadEconomy(characterId: string): Promise<Economy> {
    const e = this.economies.get(characterId);
    if (!e) return emptyEconomy();
    return { ...emptyEconomy(), ...structuredClone(e) };
  }

  async saveEconomy(
    characterId: string,
    economy: Economy,
    logs: GoldLogEntry[],
    withDecor = false,
    extra: EconomyExtra = {},
  ) {
    if (extra.farm) await this.saveFarm(extra.farm.ownerId, extra.farm.tiles);
    for (const c of extra.contributions ?? []) await this.applyContribution(c);
    const ch = this.characters.get(characterId);
    if (ch && extra.island) ch.island = extra.island;
    if (ch && extra.vitals) Object.assign(ch, extra.vitals);
    const next = structuredClone(economy);
    if (!withDecor) next.decor = structuredClone(this.economies.get(characterId)?.decor ?? []);
    this.economies.set(characterId, next);
    this.logs.set(characterId, [...(this.logs.get(characterId) ?? []), ...logs]);
  }

  mail: MailRecord[] = [];

  async sendMail(mail: MailNew, sender: EconomySave) {
    await this.saveEconomy(sender.characterId, sender.economy, sender.logs, sender.withDecor);
    this.mail.push({
      ...mail,
      id: this.mail.length + 1,
      createdAt: new Date(),
      readAt: null,
      claimedAt: null,
    });
  }

  async listMail(characterId: string, markRead = false) {
    const mine = this.mail.filter((m) => m.toCharacterId === characterId).reverse();
    if (markRead) for (const m of mine) m.readAt ??= new Date();
    return mine.map((m) => ({ ...m }));
  }

  async countMail(characterId: string) {
    const mine = this.mail.filter((m) => m.toCharacterId === characterId);
    return { total: mine.length, unread: mine.filter((m) => !m.readAt).length };
  }

  async getMail(id: number, characterId: string) {
    const m = this.mail.find((x) => x.id === id && x.toCharacterId === characterId);
    return m ? { ...m } : null;
  }

  async claimMail(id: number, characterId: string, receiver: EconomySave) {
    const m = this.mail.find((x) => x.id === id && x.toCharacterId === characterId);
    if (!m || m.claimedAt) return false;
    m.claimedAt = new Date();
    await this.saveEconomy(
      receiver.characterId,
      receiver.economy,
      receiver.logs,
      receiver.withDecor,
    );
    return true;
  }

  async deleteMail(id: number, characterId: string) {
    const i = this.mail.findIndex(
      (x) =>
        x.id === id &&
        x.toCharacterId === characterId &&
        (x.claimedAt || (!x.itemId && x.gold === 0)),
    );
    if (i < 0) return false;
    this.mail.splice(i, 1);
    return true;
  }

  feedback: FeedbackEntry[] = [];
  adminActions: AdminActionEntry[] = [];
  serverState = new Map<string, unknown>();

  async setRole(accountId: string, role: string, logout = false) {
    const a = this.accounts.get(accountId);
    if (a) a.role = role;
    if (a && logout) a.tokenVersion = (a.tokenVersion ?? 0) + 1;
  }

  async listAccountsByRole(role: string) {
    return [...this.accounts.values()]
      .filter((a) => a.role === role)
      .map((a) => ({
        id: a.id,
        username: a.username,
        characterName:
          [...this.characters.values()].find((c) => c.accountId === a.id)?.name ?? null,
      }))
      .sort((a, b) => (a.username < b.username ? -1 : 1));
  }

  async bumpTokenVersion(accountId: string) {
    const a = this.accounts.get(accountId);
    if (a) a.tokenVersion = (a.tokenVersion ?? 0) + 1;
  }

  async changePassword(accountId: string, passwordHash: string, from: number) {
    const a = this.accounts.get(accountId);
    if (!a || (a.tokenVersion ?? 0) !== from) return null;
    a.passwordHash = passwordHash;
    a.tokenVersion = from + 1;
    return a.tokenVersion;
  }

  async setMute(accountId: string, until: Date | null) {
    const a = this.accounts.get(accountId);
    if (a) a.mutedUntil = until;
  }

  async setBan(accountId: string, until: Date | null, reason: string | null) {
    const a = this.accounts.get(accountId);
    if (a) {
      a.bannedUntil = until;
      a.banReason = reason;
    }
  }

  private summary(c: CharacterRecord): CharacterSummary {
    const a = this.accounts.get(c.accountId);
    return {
      characterId: c.id,
      accountId: c.accountId,
      name: c.name,
      username: a?.username ?? '',
      role: a?.role ?? 'player',
      currentMap: c.currentMap,
      x: c.x,
      y: c.y,
      gold: this.economies.get(c.id)?.gold ?? 0,
      mutedUntil: a?.mutedUntil ?? null,
      bannedUntil: a?.bannedUntil ?? null,
      banReason: a?.banReason ?? null,
    };
  }

  async searchCharacters(query: string, limit: number) {
    const q = query.trim().toLowerCase();
    return [...this.characters.values()]
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .slice(0, limit)
      .map((c) => this.summary(c));
  }

  async characterSummary(name: string) {
    const c = [...this.characters.values()].find(
      (x) => x.name.toLowerCase() === name.trim().toLowerCase(),
    );
    return c ? this.summary(c) : null;
  }

  async setPosition(characterId: string, map: string, x: number, y: number) {
    const c = this.characters.get(characterId);
    if (c) Object.assign(c, { currentMap: map, x, y });
  }

  async sendSystemMail(mail: MailNew) {
    const id = this.mail.length + 1;
    this.mail.push({ ...mail, id, createdAt: new Date(), readAt: null, claimedAt: null });
    return id;
  }

  async sendSystemMails(mails: MailNew[]) {
    const ids: number[] = [];
    try {
      for (const m of mails) ids.push(await this.sendSystemMail(m));
    } catch (err) {
      this.mail = this.mail.filter((x) => !ids.includes(x.id));
      throw err;
    }
    return ids;
  }

  async getMailById(id: number) {
    const m = this.mail.find((x) => x.id === id);
    return m ? { ...m } : null;
  }

  async deleteUnclaimedMails(ids: readonly number[]) {
    const before = this.mail.length;
    this.mail = this.mail.filter((x) => x.claimedAt || !ids.includes(x.id));
    return before - this.mail.length;
  }

  async addAdminAction(a: AdminActionRecord) {
    if (this.adminActions.some((x) => x.requestId === a.requestId))
      throw new DuplicateError('character');
    const id = this.adminActions.length + 1;
    this.adminActions.push({ ...a, id, createdAt: new Date(), revertedBy: null });
    return id;
  }

  async finishAdminAction(id: number, outcome: AdminActionOutcome) {
    const a = this.adminActions.find((x) => x.id === id);
    if (a) Object.assign(a, outcome);
  }

  async findAdminActionByRequest(requestId: string) {
    return this.adminActions.find((x) => x.requestId === requestId) ?? null;
  }

  async getAdminAction(id: number) {
    return this.adminActions.find((x) => x.id === id) ?? null;
  }

  async listAdminActions(limit: number, targetAccountId?: string) {
    return this.adminActions
      .filter((x) => !targetAccountId || x.targetAccountId === targetAccountId)
      .slice(-limit)
      .reverse();
  }

  async claimRevert(id: number, by: number) {
    const a = this.adminActions.find((x) => x.id === id);
    if (!a || a.revertedBy) return false;
    a.revertedBy = by;
    return true;
  }

  async releaseRevert(id: number, by: number) {
    const a = this.adminActions.find((x) => x.id === id);
    if (a?.revertedBy === by) a.revertedBy = null;
  }

  async getServerState(key: string) {
    return this.serverState.get(key) ?? null;
  }

  async setServerState(key: string, value: unknown, mails: MailNew[] = []) {
    this.serverState.set(key, structuredClone(value));
    for (const m of mails) await this.sendSystemMail(m);
  }

  async claimServerState(key: string | readonly string[], value: unknown, mails: MailNew[] = []) {
    const keys = typeof key === 'string' ? [key] : key;
    if (keys.some((k) => this.serverState.has(k))) return false;
    for (const k of keys) this.serverState.set(k, structuredClone(value));
    for (const m of mails) await this.sendSystemMail(m);
    return true;
  }

  async countServerState(prefix: string) {
    return [...this.serverState.keys()].filter((k) => k.startsWith(prefix)).length;
  }

  async museumRows() {
    const out: MuseumRow[] = [];
    for (const [id, e] of this.economies) {
      const museum = e.collection?.museum;
      const c = this.characters.get(id);
      if (museum && c) out.push({ characterId: id, name: c.name, museum: { ...museum } });
    }
    return out;
  }

  async derbyEntries(day: number) {
    const out: DerbyRow[] = [];
    for (const [id, e] of this.economies) {
      const d = e.collection?.derby;
      const c = this.characters.get(id);
      if (d && c && d.day === day) out.push({ characterId: id, name: c.name, ...d });
    }
    return out;
  }

  async cookoffEntries(day: number) {
    const out: CookoffRow[] = [];
    for (const [id, e] of this.economies) {
      const d = e.collection?.cookoff;
      const c = this.characters.get(id);
      if (d && c && d.day === day) out.push({ characterId: id, name: c.name, ...d });
    }
    return out;
  }

  async completeTownProject(id: string, mails: MailNew[] = []) {
    this.completedProjects.add(id);
    for (const m of mails) await this.sendSystemMail(m);
  }

  async health() {
    return { pingMs: 0, sizeMb: null };
  }

  snapshots: (SnapshotRow & { data: unknown })[] = [];

  async addSnapshot(s: SnapshotNew) {
    const id = (this.snapshots.at(-1)?.id ?? 0) + 1;
    this.snapshots.push({
      id,
      characterId: s.characterId,
      characterName: s.characterName,
      createdAt: new Date(),
      kind: s.kind,
      takenBy: s.takenBy,
      note: s.note,
      gold: s.economy.gold,
      items: itemCount(s.economy),
      data: economyToJson(s.economy),
    });
    const mine = this.snapshots.filter((x) => x.characterId === s.characterId);
    const drop = new Set(mine.slice(0, Math.max(0, mine.length - SNAPSHOT_KEEP)).map((x) => x.id));
    this.snapshots = this.snapshots.filter((x) => !drop.has(x.id));
    return id;
  }

  async autoSnapshot(s: Omit<SnapshotNew, 'kind' | 'takenBy' | 'note'>, minAgeMs: number) {
    const last = [...this.snapshots]
      .reverse()
      .find((x) => x.characterId === s.characterId && x.kind === 'auto');
    if (last && Date.now() - last.createdAt.getTime() < minAgeMs) return null;
    return this.addSnapshot({ ...s, kind: 'auto', takenBy: null, note: '' });
  }

  async listSnapshots(characterId: string, limit: number) {
    return this.snapshots
      .filter((x) => x.characterId === characterId)
      .reverse()
      .slice(0, limit)
      .map(({ data: _data, ...row }) => row);
  }

  async getSnapshot(id: number) {
    const s = this.snapshots.find((x) => x.id === id);
    return s ? structuredClone(s) : null;
  }

  /** 메모리 저장소는 시각이 없어서 모든 기록을 오늘 것으로 */
  async economyRaw(_since: Date): Promise<EconomyRaw> {
    const day = new Date().toISOString().slice(0, 10);
    const sums = new Map<string, DayReasonRow>();
    const items: ItemLogRow[] = [];
    for (const logs of this.logs.values())
      for (const l of logs) {
        const x =
          sums.get(l.reason) ??
          sums.set(l.reason, { day, reason: l.reason, pos: 0, neg: 0, count: 0 }).get(l.reason)!;
        if (l.delta > 0) x.pos += l.delta;
        else x.neg += l.delta;
        x.count++;
        if (
          l.detail &&
          (['sell', 'ship', 'buy', 'island'].includes(l.reason) ||
            (l.reason === 'mail' && l.detail.startsWith('마을 게시판의 편지')))
        )
          items.push({ reason: l.reason, detail: l.detail, delta: l.delta });
      }
    return {
      days: [...sums.values()],
      items,
      golds: [...this.characters.values()].map((c) => this.economies.get(c.id)?.gold ?? 0),
      active7d: this.accounts.size,
      fruitTrees: (() => {
        const m = new Map<string, { kind: string; count: number; islands: number }>();
        for (const eco of this.economies.values()) {
          const seen = new Set<string>();
          for (const d of eco.decor) {
            if (!SAPLING_IDS.has(d.kind) || d.map === 'house') continue;
            const x =
              m.get(d.kind) ?? m.set(d.kind, { kind: d.kind, count: 0, islands: 0 }).get(d.kind)!;
            x.count++;
            if (!seen.has(d.kind)) x.islands++;
            seen.add(d.kind);
          }
        }
        return [...m.values()];
      })(),
    };
  }

  /** 메모리 저장소의 골드 기록은 시각이 없어서 모두 지금 것으로 */
  async dayRecords(who: { characterId: string; accountId: string }, from: Date, to: Date) {
    const inDay = (d: Date | null) => !!d && d >= from && d < to;
    const now = new Date();
    const gold = inDay(now)
      ? (this.logs.get(who.characterId) ?? []).map((l, i) => ({ ...l, id: i + 1, at: now }))
      : [];
    return {
      gold: gold.slice(0, DAY_GOLD_MAX),
      goldCut: gold.length > DAY_GOLD_MAX,
      mails: this.mail.filter(
        (m) =>
          m.toCharacterId === who.characterId && (inDay(m.createdAt) || inDay(m.claimedAt ?? null)),
      ),
      reports: this.reports
        .filter(
          (r) =>
            (r.reporterId === who.characterId || r.targetId === who.characterId) &&
            inDay(r.createdAt),
        )
        .map((r) => this.reportRecord(r)),
      actions: this.adminActions.filter(
        (a) => a.targetAccountId === who.accountId && inDay(a.createdAt),
      ),
      snapshots: this.snapshots
        .filter((s) => s.characterId === who.characterId && inDay(s.createdAt))
        .map(({ data: _data, ...row }) => row),
      feedback: this.feedback.filter((f) => f.accountId === who.accountId && inDay(f.createdAt)),
    };
  }

  /** 메모리 저장소는 모두 최근 것으로 */
  async goldGains(_since: Date, _split: Date): Promise<GoldGain[]> {
    return [...this.logs].flatMap(([id, logs]) => {
      const by = new Map<string, number>();
      for (const l of logs)
        if (l.delta > 0 && !(NOT_EARNED as readonly string[]).includes(l.reason))
          by.set(l.reason, (by.get(l.reason) ?? 0) + l.delta);
      const top = [...by].sort((a, b) => b[1] - a[1])[0];
      const name = this.characters.get(id)?.name;
      return top && name
        ? [
            {
              name,
              recent: [...by.values()].reduce((a, b) => a + b, 0),
              before: 0,
              topReason: top[0],
            },
          ]
        : [];
    });
  }

  async economySummary(since: Date) {
    const rows = [...this.characters.values()].map((c) => ({
      name: c.name,
      gold: this.economies.get(c.id)?.gold ?? 0,
    }));
    const byReason = new Map<string, { total: number; count: number }>();
    void since;
    for (const logs of this.logs.values())
      for (const l of logs) {
        const r = byReason.get(l.reason) ?? { total: 0, count: 0 };
        r.total += l.delta;
        r.count += 1;
        byReason.set(l.reason, r);
      }
    return {
      characters: rows.length,
      totalGold: rows.reduce((s, r) => s + r.gold, 0),
      richest: rows.sort((a, b) => b.gold - a.gold).slice(0, 5),
      byReason: [...byReason].map(([reason, v]) => ({ reason, ...v })),
    };
  }

  async addFeedback(f: FeedbackRecord) {
    this.feedback.push({ ...f, id: this.feedback.length + 1, createdAt: new Date() });
  }

  async listFeedback(since?: Date) {
    return this.feedback.filter((f) => !since || f.createdAt >= since).map((f) => ({ ...f }));
  }

  async goldLogs(characterId: string) {
    return [...(this.logs.get(characterId) ?? [])];
  }

  async goldLogsPage(characterId: string, beforeId: number | undefined, limit: number) {
    const all = (this.logs.get(characterId) ?? []).map((l, i) => ({ ...l, id: i + 1, at: null }));
    return all
      .filter((l) => beforeId === undefined || l.id < beforeId)
      .reverse()
      .slice(0, limit);
  }

  async saveEconomies(saves: EconomySave[]) {
    for (const s of saves) await this.saveEconomy(s.characterId, s.economy, s.logs, s.withDecor, s);
  }

  async findCharacterByName(name: string) {
    const c = [...this.characters.values()].find(
      (x) => x.name.toLowerCase() === name.toLowerCase(),
    );
    return c ? { ...c } : null;
  }

  private stamps = new Set<string>();
  private weekVisits = new Set<string>();
  private weekly = new Map<string, { ownerId: string | null; visitors: number }>();

  async recordIslandVisit(
    visitorId: string,
    ownerId: string,
    week: string,
    mails?: (stamps: number) => MailNew[],
  ) {
    // PrismaStore처럼 하나의 트랜잭션: 편지가 실패하면 도장·방문도 지움
    const key = `${visitorId}>${ownerId}`;
    const visit = `${week}|${ownerId}|${visitorId}`;
    const first = !this.stamps.has(key);
    const newVisit = !this.weekVisits.has(visit);
    this.stamps.add(key);
    this.weekVisits.add(visit);
    const stamps = await this.countStamps(visitorId);
    const sent: number[] = [];
    try {
      if (first) for (const m of mails?.(stamps) ?? []) sent.push(await this.sendSystemMail(m));
    } catch (err) {
      // 앞서 넣은 편지까지 모두 되돌림 (다시 하면 보상이 두 번 가지 않게)
      this.mail = this.mail.filter((x) => !sent.includes(x.id));
      if (first) this.stamps.delete(key);
      if (newVisit) this.weekVisits.delete(visit);
      throw err;
    }
    return { first, stamps };
  }

  async countStamps(visitorId: string) {
    let n = 0;
    for (const k of this.stamps) if (k.startsWith(`${visitorId}>`)) n++;
    return n;
  }

  async prettyIslands(week: string, limit: number) {
    const counts = new Map<string, number>();
    for (const k of this.weekVisits) {
      const [w, owner] = k.split('|') as [string, string];
      if (w === week) counts.set(owner, (counts.get(owner) ?? 0) + 1);
    }
    const rows = [];
    for (const [id, visitors] of counts) {
      const c = this.characters.get(id);
      if (!c) continue;
      const stars = this.economies.get(id)?.islandStars ?? 0;
      rows.push({ characterId: id, name: c.name, stars, visitors });
    }
    return rows
      .sort((a, b) => b.visitors - a.visitors || b.stars - a.stars || a.name.localeCompare(b.name))
      .slice(0, limit);
  }

  async findWeeklyIsland(week: string) {
    return this.weekly.get(week);
  }

  async saveWeeklyIsland(week: string, ownerId: string | null, visitors: number, prize?: MailNew) {
    if (this.weekly.has(week)) return false;
    this.weekly.set(week, { ownerId, visitors });
    // 상금 편지가 실패하면 정산 기록도 지움 (PrismaStore 트랜잭션과 같게)
    try {
      if (prize) await this.sendSystemMail(prize);
    } catch (err) {
      this.weekly.delete(week);
      throw err;
    }
    return true;
  }

  async setCharacterIsland(characterId: string, island: string) {
    const c = this.characters.get(characterId);
    if (c) c.island = island;
  }

  async addFriend(characterId: string, friendId: string) {
    this.friendships.add(`${characterId}→${friendId}`);
  }

  async removeFriend(characterId: string, friendId: string) {
    this.friendships.delete(`${characterId}→${friendId}`);
    this.helpers.delete(`${characterId}→${friendId}`);
  }

  async setHelper(characterId: string, friendId: string, on: boolean) {
    const key = `${characterId}→${friendId}`;
    if (!this.friendships.has(key)) return false;
    if (on) this.helpers.add(key);
    else this.helpers.delete(key);
    return true;
  }

  async listHelpers(characterId: string) {
    return [...this.helpers]
      .map((k) => k.split('→') as [string, string])
      .filter(([from]) => from === characterId)
      .map(([, to]) => to);
  }

  async listFriends(characterId: string): Promise<FriendRecord[]> {
    const ids = new Set<string>();
    for (const key of this.friendships) {
      const [from, to] = key.split('→') as [string, string];
      if (from === characterId) ids.add(to);
      if (to === characterId) ids.add(from);
    }
    const out: FriendRecord[] = [];
    for (const id of ids) {
      const c = this.characters.get(id);
      if (!c) continue;
      out.push({
        characterId: c.id,
        accountId: c.accountId,
        name: c.name,
        added: this.friendships.has(`${characterId}→${id}`),
        addedMe: this.friendships.has(`${id}→${characterId}`),
        helper: this.helpers.has(`${characterId}→${id}`),
        helps: this.helpers.has(`${id}→${characterId}`),
        island: c.island ?? CLASSIC_ISLAND,
      });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  async friendedBy(characterId: string) {
    return [...this.friendships]
      .map((k) => k.split('→'))
      .filter(([, to]) => to === characterId)
      .map(([from]) => from!);
  }

  async loadTownProjects(): Promise<TownProjectsRecord> {
    const contributions: ContributionRecord[] = [];
    for (const [key, amount] of this.contributions) {
      const [projectId, characterId, goal] = key.split('|') as [string, string, string];
      const name = this.characters.get(characterId)?.name ?? '?';
      contributions.push({ projectId, characterId, name, goalIndex: Number(goal), amount });
    }
    return { completed: [...this.completedProjects], contributions };
  }

  async saveContribution(c: ContributionSave, economy: EconomySave) {
    await this.saveEconomy(economy.characterId, economy.economy, economy.logs, false, {
      contributions: [c],
    });
  }

  private async applyContribution(c: ContributionSave) {
    const key = `${c.projectId}|${c.characterId}|${c.goalIndex}`;
    this.contributions.set(key, (this.contributions.get(key) ?? 0) + c.add);
    if (c.completeProject) this.completedProjects.add(c.projectId);
    for (const m of c.mails ?? []) await this.sendSystemMail(m);
  }

  houseGuests = new Map<
    string,
    {
      liked: boolean;
      note: string;
      reply: string;
      at: number;
      photoLikes?: number;
      photoLikeDay?: number;
    }
  >();

  async listHouseGuests(ownerId: string): Promise<GuestbookEntry[]> {
    const out: GuestbookEntry[] = [];
    for (const [key, g] of this.houseGuests) {
      const [owner, guestId] = key.split('→') as [string, string];
      if (owner !== ownerId) continue;
      out.push({ characterId: guestId, name: this.characters.get(guestId)?.name ?? '?', ...g });
    }
    return out;
  }

  async saveHouseGuest(
    ownerId: string,
    guestId: string,
    change: { liked?: boolean; note?: string; reply?: string },
  ) {
    const key = `${ownerId}→${guestId}`;
    const prev = this.houseGuests.get(key) ?? { liked: false, note: '', reply: '', at: 0 };
    const next = { ...prev, ...change, at: Math.max(Date.now(), prev.at + 1) };
    this.houseGuests.set(key, next);
    return { characterId: guestId, name: this.characters.get(guestId)?.name ?? '?', ...next };
  }

  async addPhotoLike(
    ownerId: string,
    guestId: string,
    day: number,
    photo?: string,
    weekly?: { week: string; label: string },
  ) {
    const key = `${ownerId}→${guestId}`;
    const prev = this.houseGuests.get(key) ?? { liked: false, note: '', reply: '', at: 0 };
    if ((prev.photoLikeDay ?? -1) >= day) return false;
    this.houseGuests.set(key, {
      ...prev,
      photoLikes: (prev.photoLikes ?? 0) + 1,
      photoLikeDay: day,
      at: Date.now(),
    });
    if (photo) {
      const m = this.photoHeartMap.get(ownerId) ?? new Map<string, number>();
      m.set(photo, (m.get(photo) ?? 0) + 1);
      this.photoHeartMap.set(ownerId, m);
      if (weekly) {
        const wk = `${ownerId}|${photo}`;
        const w = this.photoWeek.get(wk);
        // 더 지난 주의 ♥가 늦게 오면 이번 주 수는 그대로 (주 이름은 날짜라 글자 순서 = 시간 순서)
        if (!w || w.week <= weekly.week)
          this.photoWeek.set(wk, {
            ownerId,
            week: weekly.week,
            likes: w?.week === weekly.week ? w.likes + 1 : 1,
            label: weekly.label,
          });
      }
    }
    return true;
  }

  photoWeek = new Map<string, { ownerId: string; week: string; likes: number; label: string }>();

  async weeklyPhotos(
    week: string,
    limit: number,
    viewer: string,
    owners: readonly string[],
    hide: readonly string[] = [],
  ) {
    const allow = new Set(owners);
    const hidden = new Set(hide);
    const hung = (w: { ownerId: string; label: string }) =>
      (this.economies.get(w.ownerId)?.decor ?? []).some((d) => d.label === w.label);
    const blocked = (o: string) =>
      this.blockPairs.has(`${viewer}→${o}`) || this.blockPairs.has(`${o}→${viewer}`);
    return [...this.photoWeek.values()]
      .filter(
        (w) =>
          w.week === week &&
          w.likes > 0 &&
          (allow.has(w.ownerId) || this.publicPhotos.has(w.ownerId)) &&
          !hidden.has(w.ownerId) &&
          !blocked(w.ownerId) &&
          hung(w),
      )
      .sort((a, b) => b.likes - a.likes || a.ownerId.localeCompare(b.ownerId))
      .slice(0, limit)
      .map((w) => ({
        ownerId: w.ownerId,
        name: this.characters.get(w.ownerId)?.name ?? '?',
        label: w.label,
        likes: w.likes,
      }));
  }

  photoHeartMap = new Map<string, Map<string, number>>();
  publicPhotos = new Set<string>();

  async photoPublic(characterId: string) {
    return this.publicPhotos.has(characterId);
  }

  async setPhotoPublic(characterId: string, on: boolean) {
    if (on) this.publicPhotos.add(characterId);
    else this.publicPhotos.delete(characterId);
  }

  async photoHearts(ownerId: string) {
    return Object.fromEntries(this.photoHeartMap.get(ownerId) ?? []);
  }

  async deleteHouseGuest(ownerId: string, guestId: string) {
    this.houseGuests.delete(`${ownerId}→${guestId}`);
  }

  blockPairs = new Set<string>();
  reports: {
    id: number;
    reporterId: string;
    targetId: string;
    reason: string;
    createdAt: Date;
    status: ReportStatus;
    handledBy: string | null;
    handledAt: Date | null;
    note: string | null;
  }[] = [];

  private invitations = new Map<
    string,
    { fromId: string; toId: string; sentAt: Date; expiresAt: Date }
  >();

  async saveInvitation(fromId: string, toId: string, expiresAt: Date) {
    this.invitations.set(`${fromId}→${toId}`, { fromId, toId, sentAt: new Date(), expiresAt });
  }

  async deleteInvitation(fromId: string, toId: string) {
    this.invitations.delete(`${fromId}→${toId}`);
  }

  async findInvitation(fromId: string, toId: string, now: Date) {
    const inv = this.invitations.get(`${fromId}→${toId}`);
    return inv && inv.expiresAt > now ? inv.expiresAt : null;
  }

  async listInvitations(characterId: string, now: Date) {
    const received: InviteRecord[] = [];
    const sent: InviteRecord[] = [];
    for (const [key, inv] of this.invitations) {
      if (inv.expiresAt <= now) {
        this.invitations.delete(key);
        continue;
      }
      const otherId =
        inv.toId === characterId ? inv.fromId : inv.fromId === characterId ? inv.toId : null;
      const other = otherId ? this.characters.get(otherId) : undefined;
      if (!other) continue;
      const rec: InviteRecord = {
        characterId: other.id,
        accountId: other.accountId,
        name: other.name,
        island: other.island ?? CLASSIC_ISLAND,
        sentAt: inv.sentAt,
        expiresAt: inv.expiresAt,
      };
      (inv.toId === characterId ? received : sent).push(rec);
    }
    const bySent = (a: InviteRecord, b: InviteRecord) => b.sentAt.getTime() - a.sentAt.getTime();
    return { received: received.sort(bySent), sent: sent.sort(bySent) };
  }

  async listBlocks(ownerId: string) {
    const out: { characterId: string; name: string }[] = [];
    for (const key of this.blockPairs) {
      const [owner, blocked] = key.split('→') as [string, string];
      if (owner === ownerId)
        out.push({ characterId: blocked, name: this.characters.get(blocked)?.name ?? '?' });
    }
    return out;
  }

  async setBlock(ownerId: string, blockedId: string, on: boolean) {
    if (on) {
      this.blockPairs.add(`${ownerId}→${blockedId}`);
      this.helpers.delete(`${ownerId}→${blockedId}`);
    } else this.blockPairs.delete(`${ownerId}→${blockedId}`);
  }

  async isBlocked(ownerId: string, otherId: string) {
    return this.blockPairs.has(`${ownerId}→${otherId}`);
  }

  async saveReport(r: { reporterId: string; targetId: string; reason: string }) {
    this.reports.push({
      id: this.reports.length + 1,
      ...r,
      createdAt: new Date(),
      status: 'open',
      handledBy: null,
      handledAt: null,
      note: null,
    });
  }

  private reportRecord(r: (typeof this.reports)[number]): ReportRecord {
    return {
      id: r.id,
      reporterName: this.characters.get(r.reporterId)?.name ?? '?',
      targetName: this.characters.get(r.targetId)?.name ?? '?',
      reason: r.reason,
      createdAt: r.createdAt,
      status: r.status,
      handledBy: r.handledBy,
      handledAt: r.handledAt,
      note: r.note,
    };
  }

  async listReports(limit: number, status?: ReportStatus): Promise<ReportRecord[]> {
    return [...this.reports]
      .reverse()
      .filter((r) => !status || r.status === status)
      .slice(0, limit)
      .map((r) => this.reportRecord(r));
  }

  async getReport(id: number) {
    const r = this.reports.find((x) => x.id === id);
    return r ? this.reportRecord(r) : null;
  }

  async setReportStatus(id: number, status: ReportStatus, handledBy: string, note: string) {
    const r = this.reports.find((x) => x.id === id);
    if (!r) return;
    Object.assign(r, {
      status,
      handledBy: status === 'open' ? null : handledBy,
      handledAt: status === 'open' ? null : new Date(),
      note: note || null,
    });
  }

  async listGuestVisits(guestId: string): Promise<GuestVisit[]> {
    const out: GuestVisit[] = [];
    for (const [key, g] of this.houseGuests) {
      const [ownerId, guest] = key.split('→') as [string, string];
      if (guest !== guestId) continue;
      out.push({ ownerName: this.characters.get(ownerId)?.name ?? '?', ...g });
    }
    return out;
  }

  async canVisitFarm(ownerAccountId: string, visitorAccountId: string) {
    const owner = await this.findCharacterByAccount(ownerAccountId);
    const visitor = await this.findCharacterByAccount(visitorAccountId);
    return !!owner && !!visitor && this.friendships.has(`${owner.id}→${visitor.id}`);
  }
}
