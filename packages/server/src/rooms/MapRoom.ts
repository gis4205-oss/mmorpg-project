import { Room, ServerError, type AuthContext, type Client } from 'colyseus';
import { schema, t } from '@colyseus/schema';
import type { AdminHub, LiveOp, LiveResult } from '../admin/hub.ts';
import type { AdminService } from '../admin/service.ts';
import { runGmCommand } from '../admin/commands.ts';
import { banMessage } from '../admin/ban.ts';
import { tokenCurrent } from '../auth/token.ts';
import {
  CLOSE_CODE,
  CAST_ENERGY,
  BAG_TICKET_ID,
  FEEDBACK_CLIENT_MAX,
  cleanFeedback,
  formatGameTime,
  isFeedbackKind,
  type FeedbackMessage,
  type FeedbackLimiter,
  MAIL_GOLD_MAX,
  MAIL_INBOX_MAX,
  attachProblem,
  cleanLetter,
  describeAttachment,
  hasAttachment,
  mailCost,
  type MailClaimMessage,
  type MailDeleteMessage,
  type MailInfo,
  type MailLimiter,
  type GuestNoteLimiter,
  type GuestbookMessage,
  type GuestEraseMessage,
  type GuestReplyMessage,
  type ChestLabelMessage,
  cleanChestLabel,
  type GuestVisitsMessage,
  visitsView,
  replyAfter,
  replyProblem,
  type DecorTurnMessage,
  type DecorPushMessage,
  canPush,
  isPushDir,
  pushedDecor,
  canTurn,
  nextRot,
  type GuestLikeMessage,
  type GuestNoteMessage,
  GUEST_NOTICE_GAP_MS,
  cleanGuestNote,
  countLikes,
  guestProblem,
  guestbookView,
  type MailMessage,
  type MailSendMessage,
  type MailboxMessage,
  type GmReplyMessage,
  type AdminMoveMessage,
  type Inventory,
  giveToQuest,
  inBag,
  ticketProblem,
  ticketsEarned,
  totalLevel,
  widen,
  type BagQuestMessage,
  type BagTicketMessage,
  CHEST_SIZE,
  DECOR_BLOCKS,
  PLAYER_BOX,
  chestEmpty,
  decorGrid,
  emptyChest,
  decorAllowed,
  decorDistance,
  decorFoot,
  decorKey,
  decorTiles,
  isUnderlay,
  isWallDecor,
  decorLayerAt,
  TOOL_RANGE,
  decorMapOf,
  isDecorKind,
  isOwnedMap,
  placeProblem,
  putInChest,
  reservedTiles,
  takeFromChest,
  tileBlocked,
  type ChestMessage,
  type ChestMoveMessage,
  type ChestOpenMessage,
  type CollisionGrid,
  type DecorKind,
  type DecorRecord,
  CATCH_MAX_TICKS,
  CATCH_TICK_MS,
  ChatLimiter,
  FARM_EXPANSIONS,
  FISH_SPEED,
  FISH_XP,
  STATION_RECIPES,
  UPGRADES,
  GATHER_ENERGY,
  SKILL_NAMES,
  EMOTE_COOLDOWN_MS,
  ENERGY_MAX,
  MAP_NAMES,
  NAME_MAX_LENGTH,
  TRADE_INVITE_MS,
  TRADE_RANGE,
  INTERACT_RANGE,
  SLEEP_BONUS,
  BREAKFAST_BONUS,
  OVERFULL_MAX,
  breakfastEnergy,
  isBreakfast,
  morningNotice,
  BLOCK_MAX,
  REPORT_GAP_MS,
  cleanReportReason,
  type BlockMessage,
  type BlocksMessage,
  type ReportMessage,
  sortBag,
  type UnshipMessage,
  type DiscardMessage,
  titleOf,
  isSeasonStart,
  seasonNotice,
  isFrozenWater,
  suitsWeather,
  WEATHER_BONUS,
  wantsMorningNotice,
  type BreakfastMessage,
  sleepProblem,
  type SleepMessage,
  type SleptMessage,
  START_GOLD,
  startItemsFor,
  ITEMS,
  STACK_MAX,
  MESSAGE,
  PROTOCOL_VERSION,
  TICK_MS,
  TILE_GID,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  addItem,
  addXp,
  barSize,
  canPay,
  countItem,
  craftOnce,
  foodEnergy,
  inExpansion,
  levelOf,
  payItems,
  recipeById,
  removeItem,
  rollFish,
  simulateCatch,
  skillGauge,
  sprinkledKeys,
  validToggles,
  gatherAvailableIn,
  gatherKey,
  gatherKind,
  harvestDoubleChance,
  harvestDoubleFor,
  fertilize,
  rollGather,
  sellPriceFor,
  advanceTile,
  arrivalTile,
  boxBlocked,
  canAfford,
  cleanChat,
  decodeInput,
  describeOffer,
  emoteIndex,
  emptyOffer,
  exchange,
  filterBadWords,
  isChatChannel,
  isWeekend,
  isNear,
  validOffer,
  groundAt,
  inToolRange,
  isRipe,
  isSlotIndex,
  isMapId,
  isWatered,
  itemById,
  mapInfo,
  moveSlot,
  removeAt,
  shopStock,
  furnitureStock,
  merchantStock,
  stepMove,
  tileCenter,
  tileKey,
  useToolOn,
  walkSpeedFor,
  type BuyMessage,
  type SpawnHitMessage,
  type LuckSource,
  GRADE_LABEL,
  luckLevel,
  rollLuck,
  type SpawnPickedMessage,
  GIANTS,
  GIANT_ENERGY,
  RARE_LINGER_MS,
  RARE_RESPAWN_MS,
  RARE_SPAWNS,
  DIG_SPOTS,
  type CrittersMessage,
  type RequestsMessage,
  type ResidentsMessage,
  type FestivalMessage,
  type FestivalEnterMessage,
  festivalScore,
  type Weather,
  type ResidentTalkMessage,
  RESIDENTS,
  REQUEST_POINTS,
  TALK_POINTS,
  addPoints,
  giftDue,
  residentById,
  emptyBond,
  RESIDENT_MAX_POINTS,
  residentHearts,
  residentOfKind,
  type RequestTurnInMessage,
  REQUEST_BONUS_GOLD,
  REQUEST_XP,
  dailyRequests,
  nextRequestReset,
  requestDay,
  type EventMessage,
  FEED_XP,
  critterById,
  crittersOn,
  feed,
  wanderStep,
  pendingChat,
  residentLineFor,
  SKILL_OF,
  SKILL_TITLES,
  startSmelt,
  smeltWaiting,
  collectSmelts,
  smeltText,
  WANDER_RADIUS,
  residentAnchor,
  nearestSpot,
  walkableTiles,
  distanceField,
  stepToward,
  DIG_ENERGY,
  DIG_XP,
  rollDig,
  RARE_XP,
  giantDamage,
  giantRegen,
  pickSpot,
  spawnSpots,
  rollGiantLoot,
  type OutfitBuyMessage,
  type OutfitWearMessage,
  type WardrobeMessage,
  cleanWardrobe,
  applyHouseStyle,
  emptyHouseStyle,
  houseStyleById,
  type HouseStyle,
  type HouseStyleBuyMessage,
  type HouseStyleMessage,
  type MaintenanceMessage,
  type CollectionMessage,
  COLLECTIBLES,
  claimMilestones,
  discover,
  emptyCollection,
  foundCount,
  decodeOutfit,
  encodeOutfit,
  outfitFromLook,
  outfitStock,
  wearProblem,
  type CatchParams,
  type CraftMessage,
  type SmeltMessage,
  type ResidentChoiceMessage,
  type TalkContext,
  type RequestKind,
  type SmeltingMessage,
  type EatMessage,
  type ExpandMessage,
  type FishCastMessage,
  type FishEndMessage,
  type FishResultMessage,
  type FishSpot,
  type FishStartMessage,
  type Station,
  type UpgradeMessage,
  type ChatMessage,
  type ChatSendMessage,
  type ContributeMessage,
  type DevCommandMessage,
  type ActMessage,
  type EmoteMessage,
  type FriendAddMessage,
  type GatherMessage,
  type GatheredMessage,
  type Skill,
  type SkillsMessage,
  type FriendRemoveMessage,
  type GiftMessage,
  type TradeAnswerMessage,
  type TradeClosedMessage,
  type TradeOffer,
  type TradeRequestMessage,
  type TradeStateMessage,
  type Facing,
  type FarmTileRecord,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type JoinOptions,
  type MapId,
  type MapInfo,
  type MoveItemMessage,
  type MoveMessage,
  type NoticeMessage,
  type SellMessage,
  type Tool,
  type UseToolMessage,
  type Vec,
  type WelcomeMessage,
} from '@mmo/shared';
import type { TokenClaims, TokenService } from '../auth/token.ts';
import type { SessionRegistry } from '../sessions.ts';
import type { SocialHub } from '../social.ts';
import type { EventBoard } from '../events.ts';
import type { FestivalBoard } from '../festival.ts';
import type { TownBoard } from '../townBoard.ts';
import type { FarmEvents } from '../farms.ts';
import type { ScheduleBoard } from '../schedule.ts';
import { AUTO_SNAPSHOT_MS } from '../snapshot.ts';
import type {
  CharacterRecord,
  Economy,
  ContributionSave,
  EconomySave,
  FarmSave,
  GoldLogEntry,
  PositionUpdate,
  Store,
} from '../store.ts';
import type { WorldClock } from '../worldClock.ts';

export const Player = schema(
  {
    name: t.string(),
    /** 외형 프리셋 번호 */
    look: t.uint8(),
    /** 입은 옷 (encodeOutfit 문자열, shared/src/outfit.ts) */
    outfit: t.string(),
    /** 발 위치 (px). float32로 보냄 (float64 9바이트 → 5바이트, 오차 0.001px 아래라 예측 보정에 걸리지 않음) */
    x: t.float32(),
    y: t.float32(),
    facing: t.string(),
    moving: t.boolean(),
    /** 서버가 마지막으로 처리한 이동 입력 번호 (클라이언트 예측 보정용) */
    seq: t.number(),
    energy: t.uint8(),
    /** 기력 최대치 (150, 마을 의뢰 "광장 꽃밭 가꾸기" 달성 후 160) */
    energyMax: t.uint8(),
    /** 물뿌리개에 남은 물 */
    water: t.uint8(),
    /** 숙련도 Lv10 칭호 (shared skills.ts titleOf, 없으면 빈 글) */
    title: t.string(),
  },
  'Player',
);
export type Player = InstanceType<typeof Player>;

/** 화면에 보여 줄 농장 칸 (계산용 기록 FarmTileRecord에서 필요한 것만) */
export const FarmTile = schema(
  {
    x: t.uint8(),
    y: t.uint8(),
    /** 작물 id, 없으면 빈 문자열 */
    crop: t.string(),
    growth: t.uint8(),
    /** 오늘 물을 먹었는지 (직접 줬거나 비) */
    watered: t.boolean(),
    withered: t.boolean(),
    /** 스프링클러가 놓인 칸 */
    sprinkler: t.boolean(),
    /** 비료를 뿌린 칸 (흙이 짙어 보임) */
    fertilized: t.boolean(),
  },
  'FarmTile',
);
export type FarmTile = InstanceType<typeof FarmTile>;

/** 농장에 놓인 꾸미기 (상자 내용은 주인에게만 메시지로) */
export const Decor = schema(
  {
    x: t.uint8(),
    y: t.uint8(),
    /** fence | stone_path | flower_pot | chest */
    kind: t.string(),
    /** 돌린 방향 (shared DECOR_TURNS) */
    rot: t.uint8(),
    /** 상자 이름표 (손님에게도 보임) */
    label: t.string(),
  },
  'Decor',
);
export type Decor = InstanceType<typeof Decor>;

/** 함께 채집물 (shared/src/spawns.ts): 반짝이는 희귀 채집물 또는 큰 나무·바위·수정 */
export const Spawn = schema(
  {
    /** rare | giant */
    kind: t.string(),
    /** rare: 아이템 id, giant: GiantDef id */
    item: t.string(),
    x: t.uint8(),
    y: t.uint8(),
    /** giant만: 남은 체력·최대 체력 */
    hp: t.uint16(),
    maxHp: t.uint16(),
  },
  'Spawn',
);
export type Spawn = InstanceType<typeof Spawn>;

export const MapState = schema(
  {
    players: t.map(Player),
    /** 오늘 게임 날짜 (absoluteDay) */
    day: t.uint32(),
    weather: t.string(),
    /** 농장 칸 (town은 비어 있음). 키 "x,y" */
    tiles: t.map(FarmTile),
    /** 농장 주인 캐릭터 이름 (town은 빈 문자열). 손님 화면에 "OO의 농장" */
    ownerName: t.string(),
    /** 농장 확장 단계 (새로 갈 수 있는 땅) */
    farmLevel: t.uint8(),
    /** 집 안 벽지·바닥 (house만, houseStyle.ts의 id. 빈 문자열이면 처음 것) */
    wall: t.string(),
    floor: t.string(),
    /** 꾸미기·보관 상자 (town은 비어 있음). 키 "x,y" */
    decor: t.map(Decor),
    /** 함께 채집물 (채집 맵만). 키 = id */
    spawns: t.map(Spawn),
  },
  'MapState',
);
export type MapState = InstanceType<typeof MapState>;

export interface ServerContext {
  dbStatus: () => WelcomeMessage['db'];
  store: Store;
  tokens: TokenService;
  sessions: SessionRegistry;
  clock: WorldClock;
  social: SocialHub;
  board: TownBoard;
  /** 운영자 이벤트 (행운·XP 배수) */
  events: EventBoard;
  /** 마을 축제 */
  festival: FestivalBoard;
  /** 예약 공지·점검 */
  schedule: ScheduleBoard;
  farms: FarmEvents;
  /** 0~1 난수 (채집 확률). 테스트에서 고정 */
  rand: () => number;
  /** /time 같은 개발 명령 허용 (운영에서는 false) */
  devCommands: boolean;
  /** 자동 저장 간격 (기본 30초) */
  saveIntervalMs?: number;
  /** 플레이테스트 의견 보내기 제한 (계정별, 모든 룸 공통) */
  feedback: FeedbackLimiter;
  /** 서버 버전 (의견에 같이 기록) */
  version: string;
  /** 편지 보내기 제한 (계정별) */
  mail: MailLimiter;
  /** 집 방명록 한마디 간격 */
  guestNote: GuestNoteLimiter;
  /** 운영자 도구: 접속 중인 사람에게 할 일을 받는 곳 */
  admin: AdminHub;
  adminService: AdminService;
  /** 지금 받는 중인 편지 id (같은 편지를 동시에 두 번 받지 않게) */
  mailClaims: Set<number>;
}

/** 한 번에 쌓아 둘 수 있는 입력 수 (넘치면 버림) */
const MAX_QUEUE = 20;
/**
 * 접속 후 흐른 시간만큼만 입력을 처리 → 입력을 빨리 보내도 더 빨리 못 움직임 (스피드핵 방지).
 * 네트워크 때문에 입력이 몰려 오는 경우를 위해 여유 몇 틱 + 시계 오차 2%를 허용.
 */
const BUDGET_SLACK_TICKS = 5;
const BUDGET_RATE = 1.02;
/** 이 틱 수 동안 입력이 없으면 멈춘 것으로 표시 */
const IDLE_TICKS = 3;
export const SAVE_INTERVAL_MS = 30_000;
/** 골드·가방이 바뀐 플레이어는 이 안에 저장 (서버가 갑자기 꺼져도 잃는 진행이 짧게) */
export const ECO_FLUSH_MS = 5_000;

interface Sim {
  accountId: string;
  characterId: string;
  queue: MoveMessage[];
  joinedAt: number;
  processed: number;
  lastSeq: number;
  idleTicks: number;
  lastToolAt: number;
  /** 기력을 마지막으로 채운 게임 날짜 */
  energyDay: number;
  /** 든든한 아침을 마지막으로 먹은 게임 날짜 */
  breakfastDay: number;
  client: Client;
  /** 골드·인벤토리·출하함 (메모리가 원본, DB에는 저장 큐로 순서대로) */
  eco: Economy;
  ecoDirty: boolean;
  /** 농장 주인이 꾸미기·상자를 바꿈 → 다음 경제 저장에 같이 */
  decorDirty: boolean;
  /** 이 플레이어의 저장을 차례대로 (늦게 끝난 저장이 새 값을 덮어쓰지 않게) */
  saveChain: Promise<void>;
  /** 저장에 실패한 골드 기록 → 다음 경제 저장에 다시 실음 (GoldLog 합계 = 골드가 깨지지 않게) */
  pendingLogs: GoldLogEntry[];
  /** 저장에 실패한 마을 의뢰 기여 → 다음 경제 저장에 다시 실음 (기여량·달성이 사라지지 않게) */
  pendingContributions: ContributionSave[];
  /** 처리한 돈 요청 번호 (중복 처리 방지) */
  seenReqs: Set<string>;
  /** 새로 접속함 (다른 맵에서 넘어온 게 아님) → 첫 hello에 아침 알림 */
  freshLogin: boolean;
  name: string;
  chat: ChatLimiter;
  lastEmoteAt: number;
  /** 채팅 금지 끝나는 시각 (ms, 0이면 없음) */
  mutedUntil: number;
  /** 도끼·곡괭이로 친 횟수 (지점 키 → 횟수, 저장 안 함) */
  hits: Map<string, number>;
  /** 지금 던져 둔 낚싯대 (하나만) */
  cast: Cast | null;
  /** 외형 프리셋 (피부색·처음 옷) */
  look: number;
  /** 마지막으로 본 가방 속 아이템 개수 (늘어난 것만 도감에: 거래·선물로 받은 것은 빼고) */
  counts: Map<string, number>;
}

/** 낚싯대 한 번 던지기: 서버가 정한 물고기·미니게임 시드 */
interface Cast {
  id: string;
  fish: string;
  params: CatchParams;
  biteMs: number;
  startedAt: number;
}

/** 클라이언트가 결과를 실제 시간보다 이만큼 일찍 보내도 봐줌 (시계 오차) */
const FISH_CLOCK_SLACK_MS = 400;
/** 미니게임 최대 시간 뒤 이만큼 지나면 무효 */
const FISH_TIMEOUT_MS = 10_000;

/** 1:1 거래 한 건. 내놓은 것은 "아이템 id + 개수" (칸이 아님 → 거래 중에 칸을 옮겨도 복사 안 됨) */
interface Trade {
  a: string;
  b: string;
  offers: Record<string, TradeOffer>;
  confirmed: Record<string, boolean>;
}

const MAX_SEEN_REQS = 200;

function isMoveMessage(m: unknown): m is MoveMessage {
  if (typeof m !== 'object' || m === null) return false;
  const { seq, input } = m as Partial<MoveMessage>;
  return Number.isSafeInteger(seq) && Number.isInteger(input) && input! >= 0 && input! <= 15;
}

function isUseToolMessage(m: unknown): m is UseToolMessage {
  if (typeof m !== 'object' || m === null) return false;
  const { slot, x, y } = m as Partial<UseToolMessage>;
  return isSlotIndex(slot) && Number.isInteger(x) && Number.isInteger(y);
}

const isReq = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64;
const isQty = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 1 && (v as number) <= STACK_MAX;

const FACINGS: readonly string[] = ['down', 'left', 'right', 'up'];
const asFacing = (v: string): Facing => (FACINGS.includes(v) ? (v as Facing) : 'down');

/** 로그인해서 들어올 때 설 위치: 저장된 위치가 이 맵이고 막혀 있지 않으면 그대로, 아니면 spawn */
export function startPosition(
  info: MapInfo,
  c: Pick<CharacterRecord, 'currentMap' | 'x' | 'y'>,
  from?: MapId,
  /** 농장: 꾸미기까지 포함한 충돌 */
  grid: CollisionGrid = info.grid,
): Vec {
  if (from) return tileCenter(arrivalTile(info.id, from));
  if (c.currentMap === info.id && Number.isFinite(c.x) && Number.isFinite(c.y)) {
    const inside = c.x > 0 && c.y > 0 && c.x < info.widthPx && c.y < info.heightPx;
    if (inside && !boxBlocked(grid, c.x, c.y)) return { x: c.x, y: c.y };
  }
  return tileCenter(info.spawn);
}

/**
 * 맵 하나 = 룸 하나. 클라이언트는 이동·도구 입력만 보내고 결과는 서버가 계산 (docs/SPEC.md 5.1).
 * 입장 시 JWT 확인 → DB의 캐릭터로 이름·외형·위치·기력을 정함. 30초마다 + 나갈 때 저장.
 * farm 룸은 주인(owner)의 농장 칸을 불러와 날짜가 바뀔 때마다 성장 계산.
 * 맵 id와 서버 설정은 클라이언트 입장 옵션으로 바꿀 수 없도록 클래스 안에 고정.
 */
export function createMapRoom(mapId: MapId, ctx: ServerContext) {
  const { clock } = ctx;

  return class MapRoom extends Room<{ state: MapState }> {
    override maxClients = isOwnedMap(mapId) ? 8 : 100;
    override state = new MapState();
    readonly mapId = mapId;
    private info: MapInfo = mapInfo(mapId);
    private sims = new Map<string, Sim>();
    // 농장
    private owner: string | null = null;
    /** 주인 캐릭터 id (농장·집을 불러온 뒤) */
    private ownerCharacterId: string | null = null;
    /** 집 방명록: 손님 캐릭터 id → 주인에게 마지막으로 알린 때 */
    private guestNoticeAt = new Map<string, number>();
    private farm = new Map<string, FarmTileRecord>();
    /** 꾸미기·상자 (농장 룸이 원본. 주인이 바꾸면 주인 경제와 같이 저장) */
    private decor = new Map<string, DecorRecord>();
    /** 맵 충돌 + 지나갈 수 없는 꾸미기 */
    private grid: CollisionGrid = this.info.grid;
    private farmReady: Promise<void> = Promise.resolve();
    private farmDirty = false;
    private stopClock: (() => void) | null = null;
    private stopUnlock: (() => void) | null = null;
    private stopFarm: (() => void) | null = null;
    private stopStyle: (() => void) | null = null;
    // 거래: sessionId → 거래 (양쪽 모두 같은 객체), 신청 "보낸>받는" → 만료 시각
    private trades = new Map<string, Trade>();
    private invites = new Map<string, number>();
    // 함께 채집 (spawns.ts): 희귀 채집물 id → 처음 주운 시각·주운 캐릭터, 다시 나타날 시각들
    // 반짝이는 자리·땅 파기 자리: 한 사람이 한 번씩, 처음 주운(판) 뒤 잠시 남았다가 사라짐
    private rares = new Map<
      string,
      { kind: 'rare' | 'dig'; firstPickAt: number | null; pickedBy: Set<string> }
    >();
    private rareRespawns: { at: number; kind: 'rare' | 'dig' }[] = [];
    private spawnSeq = 0;
    /** 친해지기 동물: spawn id → 처음 자리 (그 근처만 돌아다님) */
    private critterHomes = new Map<string, { x: number; y: number }>();
    /** 동물이 설 수 있는 칸 (spawnSpots, 처음 쓸 때 만듦) */
    private walkable: Set<string> | null = null;
    /** 주민 일과 자리 → 실제 칸, 그 칸까지 걸음 수 (자리마다 한 번만 계산) */
    private anchorSpots = new Map<string, { x: number; y: number }>();
    private fields = new Map<string, Map<string, number>>();
    /** 큰 나무 등: 남은 체력(소수), 친 캐릭터, 오늘 쓰러졌는지 */
    private giant: { id: string; hp: number; hitBy: Set<string>; down: boolean } | null = null;

    override onCreate(options: Partial<JoinOptions> = {}) {
      this.setPatchRate(TICK_MS);
      this.setSimulationInterval(() => this.tick(), TICK_MS);
      this.clock.setInterval(() => void this.saveAll(), ctx.saveIntervalMs ?? SAVE_INTERVAL_MS);
      this.clock.setInterval(() => this.flushEconomies(), ECO_FLUSH_MS);
      this.state.day = clock.today();
      this.state.weather = clock.weather(this.state.day);
      // 함께 채집물: 1초마다 사라짐·다시 나타남·큰 나무 체력 회복
      if (
        RARE_SPAWNS[mapId] ||
        GIANTS[mapId] ||
        DIG_SPOTS[mapId] ||
        crittersOn(mapId).length ||
        mapId === 'town'
      ) {
        for (const c of crittersOn(mapId))
          for (let i = 0; i < c.count; i++) this.spawnCritter(c.id);
        if (mapId === 'town') for (const r of RESIDENTS) this.spawnCritter(r.id, 'resident');
        for (let i = 0; i < (RARE_SPAWNS[mapId]?.count ?? 0); i++) this.spawnRare('rare');
        for (let i = 0; i < (DIG_SPOTS[mapId]?.count ?? 0); i++) this.spawnRare('dig');
        this.spawnGiant();
        this.clock.setInterval(() => this.updateSpawns(), 1000);
      }

      if (isOwnedMap(mapId) && typeof options.owner === 'string') {
        this.owner = options.owner;
        this.farmReady = this.loadFarm(options.owner);
        // 잡화점에서 농장을 넓히면 바로 새 땅
        this.stopFarm = ctx.farms.onLevel(options.owner, (level) => (this.state.farmLevel = level));
        // 잡화점에서 벽지·바닥을 바꾸면 열려 있는 집 안도 바로
        if (mapId === 'house')
          this.stopStyle = ctx.farms.onStyle(options.owner, (style) => this.setHouseStyle(style));
      }

      // 개발 명령으로 시계가 바뀌면 모두에게 알리고 날짜·날씨를 바로 다시 계산
      // 마을 의뢰 해금: 꽃밭 → 모두 기력 최대치 +10 (바로 적용)
      this.stopUnlock = ctx.board.onUnlock((unlock) => {
        if (unlock !== 'flowers') return;
        const max = this.energyMax();
        this.state.players.forEach((p) => {
          p.energy = Math.min(max, p.energy + (max - p.energyMax));
          p.energyMax = max;
        });
      });
      this.stopClock = clock.onChange(() => {
        this.broadcast(MESSAGE.clock, { serverTimeMs: clock.now() });
        this.checkDay(true);
      });

      this.onLive(MESSAGE.hello, (client) => {
        client.send(MESSAGE.welcome, this.welcomeFor(client));
        // 아침 시간에 새로 접속했고 아직 아침을 안 먹었으면 알림 (맵을 옮길 때는 안 함)
        const sim = this.sims.get(client.sessionId);
        if (!sim?.freshLogin) return;
        sim.freshLogin = false;
        if (wantsMorningNotice(clock.time().hour, sim.breakfastDay >= clock.today()))
          this.notice(
            client,
            morningNotice(
              this.state.weather as Weather,
              clock.time().season,
              clock.weather(this.state.day + 1),
            ),
            'info',
          );
      });
      this.onLive(MESSAGE.move, (client, msg: unknown) => {
        const sim = this.sims.get(client.sessionId);
        if (!sim || !isMoveMessage(msg) || msg.seq <= sim.lastSeq) return;
        sim.lastSeq = msg.seq;
        if (sim.queue.length < MAX_QUEUE) sim.queue.push(msg);
      });
      this.onLive(MESSAGE.useTool, (client, msg: unknown) => this.handleTool(client, msg));
      this.onLive(MESSAGE.moveItem, (client, msg: unknown) => this.handleMoveItem(client, msg));
      // 클라이언트가 화면 준비를 마치고 요청하면 인벤토리 전체를 다시 보냄 (입장 직후 보낸 것은 놓칠 수 있음)
      this.onLive(MESSAGE.inventory, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) this.sendInventory(sim);
      });
      this.onLive(MESSAGE.buy, (client, msg: unknown) => this.handleBuy(client, msg));
      this.onLive(MESSAGE.wardrobe, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) client.send(MESSAGE.wardrobe, this.wardrobeOf(sim) satisfies WardrobeMessage);
      });
      // 운영자 이벤트: 화면 준비가 끝나면 요청 (시작·끝은 EventBoard가 모두에게 보냄)
      this.onLive(MESSAGE.maintenance, (client) => {
        client.send(MESSAGE.maintenance, ctx.schedule.message() satisfies MaintenanceMessage);
      });
      this.onLive(MESSAGE.event, (client) => {
        client.send(MESSAGE.event, ctx.events.message() satisfies EventMessage);
      });
      this.onLive(MESSAGE.festival, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim)
          client.send(
            MESSAGE.festival,
            ctx.festival.message(sim.characterId) satisfies FestivalMessage,
          );
      });
      this.onLive(
        MESSAGE.festivalEnter,
        (client, msg: unknown) => void this.handleFestivalEnter(client, msg),
      );
      this.onLive(MESSAGE.sleep, (client, msg: unknown) => this.handleSleep(client, msg));
      if (mapId === 'house') {
        this.onLive(MESSAGE.guestbook, (client) => void this.sendGuestbook(client));
        this.onLive(
          MESSAGE.guestLike,
          (client, msg: unknown) => void this.handleGuest(client, msg, 'like'),
        );
        this.onLive(
          MESSAGE.guestNote,
          (client, msg: unknown) => void this.handleGuest(client, msg, 'note'),
        );
        this.onLive(
          MESSAGE.guestErase,
          (client, msg: unknown) => void this.handleGuestErase(client, msg),
        );
        this.onLive(
          MESSAGE.guestReply,
          (client, msg: unknown) => void this.handleGuestReply(client, msg),
        );
        this.onLive(MESSAGE.decorTurn, (client, msg: unknown) => this.handleDecorTurn(client, msg));
      }
      // 꾸미기 밀기: 내 집 가구와 내 농장 꾸미기
      if (isOwnedMap(mapId))
        this.onLive(MESSAGE.decorPush, (client, msg: unknown) => this.handleDecorPush(client, msg));
      this.onLive(MESSAGE.residents, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) this.sendResidents(sim);
      });
      this.onLive(MESSAGE.requests, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) this.sendRequests(sim);
      });
      this.onLive(MESSAGE.requestTurnIn, (client, msg: unknown) =>
        this.handleRequestTurnIn(client, msg),
      );
      this.onLive(MESSAGE.critters, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) this.sendCritters(sim);
      });
      this.onLive(MESSAGE.collection, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) this.sendCollection(sim);
      });
      this.onLive(MESSAGE.outfitBuy, (client, msg: unknown) => this.handleOutfitBuy(client, msg));
      this.onLive(MESSAGE.houseStyle, (client, msg: unknown) => this.handleHouseStyle(client, msg));
      this.onLive(MESSAGE.outfitWear, (client, msg: unknown) => this.handleOutfitWear(client, msg));
      this.onLive(MESSAGE.sell, (client, msg: unknown) => this.handleSell(client, msg, 'sell'));
      this.onLive(MESSAGE.ship, (client, msg: unknown) => this.handleSell(client, msg, 'ship'));
      // 차단·신고
      this.onLive(
        MESSAGE.block,
        (client, msg: unknown) => void this.handleBlock(client, msg, true),
      );
      this.onLive(
        MESSAGE.unblock,
        (client, msg: unknown) => void this.handleBlock(client, msg, false),
      );
      this.onLive(MESSAGE.blocks, (client) => void this.sendBlocks(client));
      this.onLive(MESSAGE.report, (client, msg: unknown) => void this.handleReport(client, msg));
      this.onLive(MESSAGE.unship, (client, msg: unknown) => this.handleUnship(client, msg));
      this.onLive(MESSAGE.discard, (client, msg: unknown) => this.handleDiscard(client, msg));
      this.onLive(MESSAGE.sortBag, (client) => this.handleSortBag(client));
      // 소셜
      this.onLive(MESSAGE.chat, (client, msg: unknown) => this.handleChat(client, msg));
      this.onLive(MESSAGE.emote, (client, msg: unknown) => this.handleEmote(client, msg));
      this.onLive(MESSAGE.friends, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) void ctx.social.pushFriends(sim.characterId);
      });
      // 친구 창 "내 방명록 글": 내가 남긴 ♥·한마디와 받은 답글
      this.onLive(MESSAGE.guestVisits, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (!sim) return;
        void ctx.store
          .listGuestVisits(sim.characterId)
          .then((all) =>
            client.send(MESSAGE.guestVisits, {
              visits: visitsView(all),
            } satisfies GuestVisitsMessage),
          )
          .catch((err) => console.error('[house] 내 방명록 글 읽기 실패', err));
      });
      this.onLive(MESSAGE.friendAdd, (client, msg: unknown) => {
        void this.handleFriendAdd(client, msg);
      });
      this.onLive(MESSAGE.friendRemove, (client, msg: unknown) => {
        void this.handleFriendRemove(client, msg);
      });
      this.onLive(MESSAGE.tradeRequest, (client, msg: unknown) =>
        this.handleTradeRequest(client, msg),
      );
      this.onLive(MESSAGE.tradeAnswer, (client, msg: unknown) =>
        this.handleTradeAnswer(client, msg),
      );
      this.onLive(MESSAGE.tradeOffer, (client, msg: unknown) => this.handleTradeOffer(client, msg));
      this.onLive(MESSAGE.tradeConfirm, (client) => this.handleTradeConfirm(client));
      this.onLive(MESSAGE.tradeCancel, (client) =>
        this.closeTrade(client.sessionId, '상대가 거래를 취소했어요.'),
      );
      this.onLive(MESSAGE.gift, (client, msg: unknown) => this.handleGift(client, msg));
      // 마을 의뢰
      this.onLive(MESSAGE.projects, (client) => {
        void ctx.board.ready.then(() => {
          const sim = this.sims.get(client.sessionId);
          if (sim) client.send(MESSAGE.projects, ctx.board.view(sim.characterId));
        });
      });
      this.onLive(MESSAGE.contribute, (client, msg: unknown) => this.handleContribute(client, msg));
      // 채집·숙련도
      this.onLive(MESSAGE.gather, (client, msg: unknown) => this.handleGather(client, msg));
      this.onLive(MESSAGE.spawnHit, (client, msg: unknown) => this.handleSpawnHit(client, msg));
      this.onLive(MESSAGE.gathered, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) this.sendGathered(sim);
      });
      this.onLive(MESSAGE.fishCast, (client, msg: unknown) => this.handleFishCast(client, msg));
      this.onLive(MESSAGE.fishResult, (client, msg: unknown) => this.handleFishResult(client, msg));
      this.onLive(MESSAGE.craft, (client, msg: unknown) => this.handleCraft(client, msg));
      this.onLive(MESSAGE.smelt, (client, msg: unknown) => this.handleSmelt(client, msg));
      this.onLive(MESSAGE.residentChoice, (client, msg: unknown) =>
        this.handleResidentChoice(client, msg),
      );
      this.onLive(MESSAGE.smelting, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) this.sendSmelting(sim);
      });
      this.onLive(MESSAGE.eat, (client, msg: unknown) => this.handleEat(client, msg));
      this.onLive(MESSAGE.upgrade, (client, msg: unknown) => this.handleUpgrade(client, msg));
      this.onLive(MESSAGE.expand, (client, msg: unknown) => this.handleExpand(client, msg));
      this.onLive(MESSAGE.chestOpen, (client, msg: unknown) => this.handleChestOpen(client, msg));
      this.onLive(MESSAGE.bagTicket, (client, msg: unknown) => this.handleBagTicket(client, msg));
      this.onLive(MESSAGE.bagQuest, (client, msg: unknown) => this.handleBagQuest(client, msg));
      this.onLive(MESSAGE.mailOpen, (client) => void this.handleMailOpen(client));
      this.onLive(
        MESSAGE.mailSend,
        (client, msg: unknown) => void this.handleMailSend(client, msg),
      );
      this.onLive(
        MESSAGE.mailClaim,
        (client, msg: unknown) => void this.handleMailClaim(client, msg),
      );
      this.onLive(
        MESSAGE.mailDelete,
        (client, msg: unknown) => void this.handleMailDelete(client, msg),
      );
      this.onLive(
        MESSAGE.feedback,
        (client, msg: unknown) => void this.handleFeedback(client, msg),
      );
      this.onLive(MESSAGE.chestMove, (client, msg: unknown) => this.handleChestMove(client, msg));
      this.onLive(MESSAGE.chestLabel, (client, msg: unknown) => this.handleChestLabel(client, msg));
      this.onLive(MESSAGE.skills, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) this.sendSkills(sim);
      });
      // 채팅창의 "/" 명령 = 운영자 명령 (shared/src/gm.ts). 권한은 서버가 매번 확인
      this.onLive(MESSAGE.dev, (client, msg: unknown) => {
        const command = (msg as Partial<DevCommandMessage> | null)?.command;
        if (typeof command === 'string') void this.handleGm(client, command);
      });
    }

    /**
     * 메시지 받기. 같은 계정이 다른 곳에서 새로 접속하면(sessions.claim) 이전 접속은 저장 뒤 끊기는데,
     * 그 사이에 이전 접속이 보낸 요청은 처리하지 않음 (새 접속이 덮어써서 거래·선물이 복제되는 것을 막음)
     */
    private onLive(type: string, fn: (client: Client, msg: unknown) => void) {
      this.onMessage(type, (client: Client, msg: unknown) => {
        const sim = this.sims.get(client.sessionId);
        if (sim && !ctx.sessions.isActive(sim.accountId, client.sessionId)) return;
        fn(client, msg);
      });
    }

    override async onAuth(
      _client: Client,
      options: Partial<JoinOptions> = {},
      context: AuthContext,
    ) {
      const claims = await ctx.tokens.verify(context.token);
      if (!claims) throw new ServerError(401, '다시 로그인해 주세요.');
      const account = await ctx.store.findAccount(claims.sub);
      if (!account) throw new ServerError(401, '다시 로그인해 주세요.');
      // 차단 안내가 먼저 (차단하면 토큰도 무효가 되지만, 이유를 알 수 있게)
      const ban = banMessage(account);
      if (ban) throw new ServerError(403, ban);
      if (!tokenCurrent(claims, account)) throw new ServerError(401, '다시 로그인해 주세요.');
      // 점검 중: 운영자만
      if (ctx.schedule.closed && account.role !== 'gm')
        throw new ServerError(503, '점검 중이에요. 잠시 뒤에 다시 접속해 주세요.');
      if (mapId === 'deep_forest') {
        await ctx.board.ready;
        if (!ctx.board.isUnlocked('bridge'))
          throw new ServerError(
            403,
            '숲 다리가 아직 끊겨 있어요. 마을 의뢰 "숲 다리 수리"를 함께 채워 주세요.',
          );
      }
      if (isOwnedMap(mapId)) {
        if (typeof options.owner !== 'string') throw new ServerError(400, '농장 주인이 없어요.');
        // 내 농장·집, 또는 주인이 나를 친구로 추가해 준 농장·집
        const ok =
          options.owner === claims.sub ||
          ctx.admin.hasPendingFarm(claims.sub, options.owner, mapId) ||
          (await ctx.store.canVisitFarm(options.owner, claims.sub));
        if (!ok) throw new ServerError(403, '나를 친구로 추가한 사람의 농장에만 갈 수 있어요.');
      }
      return claims;
    }

    override async onJoin(client: Client, options: Partial<JoinOptions> = {}, auth?: TokenClaims) {
      const claims = auth ?? (client.auth as TokenClaims);
      const character = await ctx.store.findCharacterByAccount(claims.sub);
      if (!character) throw new ServerError(400, '캐릭터를 먼저 만들어 주세요.');

      // 같은 계정의 이전 접속(다른 창, 또는 맵 이동 전 룸)이 있으면 그 위치를 먼저 저장하고 끊음
      await ctx.sessions.claim(claims.sub, {
        sessionId: client.sessionId,
        save: () => this.savePlayers([client.sessionId], { force: true }),
        kick: () => client.leave(CLOSE_CODE.duplicateLogin),
      });
      // 이전 접속이 방금 저장한 최신 값을 쓰도록 다시 읽음
      const fresh = (await ctx.store.findCharacterByAccount(claims.sub)) ?? character;
      await this.farmReady;

      const today = clock.today();
      const from = isMapId(options.from) ? options.from : undefined;
      // 운영자가 소환·구출한 사람은 정해 둔 위치에 (막힌 칸이면 평소대로)
      const moved = ctx.admin.takePendingMove(claims.sub, mapId, this.owner);
      const pos =
        moved && !boxBlocked(this.grid, moved.x, moved.y)
          ? { x: moved.x, y: moved.y }
          : startPosition(this.info, fresh, moved ? undefined : from, this.grid);
      const account = await ctx.store.findAccount(claims.sub);
      const player = new Player();
      player.name = fresh.name;
      player.look = fresh.look;
      player.x = pos.x;
      player.y = pos.y;
      player.facing = from ? 'down' : asFacing(fresh.facing);
      player.moving = false;
      player.seq = 0;
      // 날이 바뀌었으면 기력 전부 회복
      const restored = fresh.energyDay < today;
      const energyMax = this.energyMax();
      player.energyMax = energyMax;
      // 침대에서 자고 받은 덤·든든한 아침 덤은 최대치를 넘어 남음 (OVERFULL_MAX까지)
      player.energy = restored
        ? energyMax
        : Math.max(0, Math.min(energyMax + OVERFULL_MAX, fresh.energy));
      player.water = Math.max(0, fresh.water);
      this.state.players.set(client.sessionId, player);
      const sim: Sim = {
        accountId: claims.sub,
        characterId: fresh.id,
        queue: [],
        joinedAt: Date.now(),
        processed: 0,
        lastSeq: 0,
        idleTicks: 0,
        lastToolAt: 0,
        energyDay: restored ? today : fresh.energyDay,
        breakfastDay: fresh.breakfastDay ?? -1,
        client,
        eco: await ctx.store.loadEconomy(fresh.id),
        ecoDirty: false,
        decorDirty: false,
        saveChain: Promise.resolve(),
        pendingLogs: [],
        pendingContributions: [],
        seenReqs: new Set(),
        freshLogin: !from,
        name: fresh.name,
        chat: new ChatLimiter(),
        lastEmoteAt: 0,
        mutedUntil: account?.mutedUntil?.getTime() ?? 0,
        hits: new Map(),
        cast: null,
        look: fresh.look,
        counts: new Map(),
      };
      // 로그인하고 처음 들어온 룸: 운영자 되돌리기용 자동 스냅샷 (하루 한 번쯤, 실패해도 접속은 그대로)
      if (!from)
        void ctx.store
          .autoSnapshot(
            { characterId: fresh.id, characterName: fresh.name, economy: structuredClone(sim.eco) },
            AUTO_SNAPSHOT_MS,
          )
          .catch((err) => console.error('[snapshot] 자동 저장 실패', err));
      player.outfit = this.wardrobeOf(sim).outfit;
      // 내 농장·집: 이 맵의 꾸미기는 이 룸이 원본 (주인 경제의 decor 중 이 맵 것을 같은 내용으로)
      if (this.owner && claims.sub === this.owner)
        sim.eco.decor = this.withRoomDecor(sim.eco.decor);
      this.sims.set(client.sessionId, sim);
      player.title = titleOf(sim.eco.skills);
      ctx.social.register({
        accountId: claims.sub,
        characterId: fresh.id,
        name: fresh.name,
        sessionId: client.sessionId,
        where: this.where(),
        send: (type, message) => client.send(type, message),
      });
      ctx.admin.register({
        accountId: claims.sub,
        characterId: fresh.id,
        name: fresh.name,
        sessionId: client.sessionId,
        mapId,
        owner: this.owner,
        where: this.where(),
        position: () => {
          const p = this.state.players.get(client.sessionId);
          return { x: p?.x ?? 0, y: p?.y ?? 0 };
        },
        apply: (op) => this.adminApply(client, op),
      });
      // 처음 접속: 시작 골드·아이템 (GAME_DATA.md 1장)
      if (!sim.eco.inventoryReady) {
        for (const item of startItemsFor(clock.time().season)) {
          sim.eco.inventory = addItem(sim.eco.inventory, item.itemId, item.quantity).inventory;
        }
        sim.eco.gold += START_GOLD;
        sim.eco.inventoryReady = true;
        await this.queueEconomySave(sim, [
          { reason: 'start', delta: START_GOLD, balance: sim.eco.gold },
        ]);
      }
      // 출하함에 어제 넣어 둔 것 정산 (접속하지 않은 동안 지난 날 포함)
      await this.settleShipping(sim, today);
      // 화로에서 다 된 주괴 꺼내기
      this.collectSmelting(sim, today, false);
      if (!sim.eco.collection?.filled) {
        this.noteFound(sim, this.ownedItemIds(sim), true);
        sim.eco.collection!.filled = true;
        sim.ecoDirty = true;
      }
      this.sendInventory(sim);
      // 이미 숙련도 합계가 넘었는데 못 받은 확장권 (기능이 생기기 전 레벨, 가방이 찼던 경우)
      this.grantTickets(sim);
      this.sendSkills(sim);
      this.sendGathered(sim);
      void this.sendMailbox(sim);
      // 맵을 옮겼으면 바로 저장 (서버가 곧 꺼져도 새 맵에서 시작하도록)
      if (fresh.currentMap !== mapId || restored) await this.savePlayers([client.sessionId]);
    }

    override async onLeave(client: Client) {
      // 거래 도중 나가면 아무것도 교환하지 않고 끝냄
      this.closeTrade(client.sessionId, '상대가 자리를 떠나서 거래가 취소됐어요.');
      const sim = this.sims.get(client.sessionId);
      if (sim) ctx.social.unregister(sim.accountId, client.sessionId);
      if (sim) ctx.admin.unregister(sim.accountId, client.sessionId);
      if (sim) {
        await this.savePlayers([client.sessionId]);
        await sim.saveChain;
        ctx.sessions.release(sim.accountId, client.sessionId);
      }
      this.state.players.delete(client.sessionId);
      this.sims.delete(client.sessionId);
    }

    override async onDispose() {
      this.stopClock?.();
      this.stopUnlock?.();
      this.stopFarm?.();
      this.stopStyle?.();
      await this.saveAll();
    }

    /** 테스트에서 직접 부를 수 있게 공개 */
    tick(now = Date.now()) {
      this.checkDay();
      const dt = TICK_MS / 1000;
      for (const [id, sim] of this.sims) {
        const player = this.state.players.get(id);
        if (!player) continue;
        const budget =
          Math.floor(((now - sim.joinedAt) / TICK_MS) * BUDGET_RATE) + BUDGET_SLACK_TICKS;
        let stepped = false;
        while (sim.queue.length > 0 && sim.processed < budget) {
          const msg = sim.queue.shift()!;
          const r = stepMove(
            this.grid,
            player,
            decodeInput(msg.input),
            dt,
            walkSpeedFor(player.energy),
          );
          player.x = r.x;
          player.y = r.y;
          if (r.facing) player.facing = r.facing;
          player.moving = r.moving;
          player.seq = msg.seq;
          sim.processed++;
          stepped = true;
        }
        if (stepped) sim.idleTicks = 0;
        else if (++sim.idleTicks >= IDLE_TICKS) player.moving = false;
      }
    }

    /** 06:00에 날짜가 바뀌면: 기력 회복, 농장 성장 계산. force면 날씨·물 표시도 다시 */
    private checkDay(force = false) {
      const today = clock.today();
      if (today === this.state.day && !force) return;
      const newDay = today > this.state.day;
      this.state.day = Math.max(this.state.day, today);
      this.state.weather = clock.weather(this.state.day);
      if (newDay) {
        for (const [id, sim] of this.sims) {
          const p = this.state.players.get(id);
          if (p && sim.energyDay < today) {
            p.energy = p.energyMax;
            sim.energyDay = today;
          }
          // 계절 첫날: 이번 계절 작물·시든 작물 안내 (seasonChange.ts)
          if (isSeasonStart(today))
            this.notice(sim.client, seasonNotice(clock.time().season), 'town');
          // 아침 6시: 든든한 아침 알림 (breakfast.ts)
          if (sim.breakfastDay < today)
            this.notice(
              sim.client,
              morningNotice(
                this.state.weather as Weather,
                clock.time().season,
                clock.weather(this.state.day + 1),
              ),
              'info',
            );
          void this.settleShipping(sim, today);
          this.collectSmelting(sim, today, true);
          // 채집 지점은 06:00에 다시 생김
          sim.hits.clear();
          this.sendGathered(sim);
        }
        // 큰 나무 등은 새 날에 새 자리에서 다시
        this.spawnGiant();
        const wet = sprinkledKeys(this.farm.values());
        for (const [key, rec] of this.farm)
          this.farm.set(key, advanceTile(rec, today, clock.weather, wet.has(key)));
        if (this.farm.size > 0) this.farmDirty = true;
      }
      for (const rec of this.farm.values()) this.syncTile(rec);
    }

    // ── 농장 ─────────────────────────────────────────────

    private async loadFarm(owner: string) {
      const today = clock.today();
      const ownerChar = await ctx.store.findCharacterByAccount(owner);
      this.state.ownerName = ownerChar?.name ?? '';
      this.ownerCharacterId = ownerChar?.id ?? null;
      if (ownerChar) {
        const eco = await ctx.store.loadEconomy(ownerChar.id);
        this.state.farmLevel = eco.farmLevel;
        if (mapId === 'house') this.setHouseStyle(eco.house ?? emptyHouseStyle());
        const here = mapId === 'house' ? 'house' : 'farm';
        for (const d of eco.decor) if (decorMapOf(d) === here) this.decor.set(decorKey(d), d);
        this.syncDecor();
      }
      if (mapId !== 'farm') return;
      let changed = false;
      const records = await ctx.store.loadFarm(owner);
      const wet = sprinkledKeys(records);
      for (const rec of records) {
        const advanced = advanceTile(rec, today, clock.weather, wet.has(tileKey(rec.x, rec.y)));
        if (advanced !== rec) changed = true;
        this.farm.set(tileKey(rec.x, rec.y), advanced);
      }
      this.syncAllTiles();
      // 접속하지 않은 동안 지나간 날을 반영했으면 저장
      if (changed) this.farmDirty = true;
    }

    private syncTile(rec: FarmTileRecord) {
      const key = tileKey(rec.x, rec.y);
      const tile = this.state.tiles.get(key) ?? new FarmTile();
      tile.x = rec.x;
      tile.y = rec.y;
      tile.crop = rec.crop ?? '';
      tile.growth = rec.growth;
      tile.watered = isWatered(
        rec,
        this.state.day,
        clock.weather,
        sprinkledKeys(this.farm.values()).has(key),
      );
      tile.withered = rec.withered;
      tile.sprinkler = !!rec.sprinkler;
      tile.fertilized = !!rec.fertilized;
      if (!this.state.tiles.has(key)) this.state.tiles.set(key, tile);
    }

    private handleTool(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      if (!sim || !player || !isUseToolMessage(msg)) return;
      if (!isOwnedMap(mapId)) return this.notice(client, '도구는 농장에서 쓸 수 있어요.', 'error');

      const now = Date.now();
      if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
      sim.lastToolAt = now;

      const px = Math.floor(player.x / TILE_SIZE);
      const py = Math.floor(player.y / TILE_SIZE);
      const item = itemById(sim.eco.inventory[msg.slot]?.itemId);
      // 여러 칸 가구는 (x, y) = 왼쪽 위 칸. 가장 가까운 칸이 2칸 안이면 됨
      const placing = item?.kind === 'decor' && isDecorKind(item.id);
      const near = placing
        ? decorDistance(px, py, { x: msg.x, y: msg.y, kind: item.id as DecorKind }) <= TOOL_RANGE
        : inToolRange(px, py, msg.x, msg.y);
      if (!near) {
        return this.notice(client, '너무 멀어요. 2칸 안으로 다가가세요.', 'error');
      }
      this.broadcastAct(client, player);

      this.checkDay();
      const guest = !!this.owner && sim.accountId !== this.owner;

      // 꾸미기 놓기 / 낫으로 거두기 (주인만)
      if (item?.kind === 'decor')
        return this.placeDecor(client, sim, msg.slot, msg.x, msg.y, guest);
      const decorHere = this.decorAt(msg.x, msg.y);
      if (decorHere && item?.tool === 'sickle')
        return this.pickUpDecor(client, sim, decorHere, guest);
      // 집 안에서는 가구 놓기·거두기만
      if (mapId === 'house')
        return this.notice(
          client,
          decorHere
            ? '낫을 들고 바라보면 거둘 수 있어요.'
            : '가방에서 가구를 고르고 놓을 자리를 바라보세요.',
          'error',
        );

      // 스프링클러 놓기: 갈아 둔 빈 칸에 (주인만)
      if (item?.id === 'sprinkler') {
        if (guest) return this.notice(client, '친구 농장에서는 물주기만 할 수 있어요.', 'error');
        const key = tileKey(msg.x, msg.y);
        const t = this.farm.get(key);
        if (!t || t.crop || t.withered || t.sprinkler || this.decorAt(msg.x, msg.y))
          return this.notice(client, '갈아 둔 빈 땅에 놓을 수 있어요.', 'error');
        const placed = { ...t, sprinkler: true, wateredDay: -1 };
        this.farm.set(key, placed);
        this.farmDirty = true;
        sim.eco.inventory = removeAt(sim.eco.inventory, msg.slot, 1).inventory;
        sim.ecoDirty = true;
        this.sendUpdate(sim, { slots: [msg.slot] });
        this.syncAllTiles();
        return this.notice(client, '스프링클러를 놓았어요. 옆 4칸에 매일 물을 줘요.', 'info');
      }

      // 비료 뿌리기: 갈아 둔 칸에 (주인만), 그 칸 수확 때 2개 나올 확률 +20%
      if (item?.id === 'fertilizer') {
        if (guest) return this.notice(client, '친구 농장에서는 물주기만 할 수 있어요.', 'error');
        const key = tileKey(msg.x, msg.y);
        const r = fertilize(this.farm.get(key));
        if (!r.ok) return this.notice(client, r.reason, 'error');
        this.farm.set(key, r.tile);
        this.farmDirty = true;
        sim.eco.inventory = removeAt(sim.eco.inventory, msg.slot, 1).inventory;
        sim.ecoDirty = true;
        this.sendUpdate(sim, { slots: [msg.slot] });
        this.syncTile(r.tile);
        return this.notice(
          client,
          '비료를 뿌렸어요. 이 칸은 수확 때 2개 나올 확률이 높아요.',
          'info',
        );
      }

      // 구리 괭이·물뿌리개: 앞으로 3칸 한 번에 (첫 칸 실패만 알림)
      const area = item?.area ?? 1;
      const d = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[
        asFacing(player.facing)
      ];
      const changed: number[] = [];
      for (let i = 0; i < area; i++) {
        const x = msg.x + d[0]! * i;
        const y = msg.y + d[1]! * i;
        const ok = this.applyTool(client, sim, player, msg.slot, x, y, guest, i === 0, changed);
        if (!ok) break;
      }
      if (changed.length > 0) {
        sim.ecoDirty = true;
        this.sendUpdate(sim, { slots: changed });
      }
    }

    /** 칸 하나에 도구 한 번. 실패하면 false (report면 이유를 알림) */
    private applyTool(
      client: Client,
      sim: Sim,
      player: Player,
      slotIndex: number,
      x: number,
      y: number,
      guest: boolean,
      report: boolean,
      changed: number[],
    ): boolean {
      const fail = (text: string) => {
        if (report) this.notice(client, text, 'error');
        return false;
      };
      const key = tileKey(x, y);
      const current = this.farm.get(key);
      const item = itemById(sim.eco.inventory[slotIndex]?.itemId);
      if (this.decorAt(x, y)) return fail('꾸미기가 놓여 있어요. 낫으로 거둘 수 있어요.');
      // 고른 칸의 아이템이 정하는 행동. 다 자란 작물은 무엇을 들고 있든 수확
      let tool: Tool | null = item?.tool ?? (item?.kind === 'seed' ? 'seed' : null);
      const ripe = !!current && isRipe(current);
      if (!tool && ripe) tool = 'sickle';
      if (!tool) return fail('툴바에서 도구나 씨앗을 골라 주세요.');
      // 친구 농장의 손님은 물주기만 (수확·갈기·심기는 주인만)
      if (guest) {
        if (ripe) return fail('수확은 농장 주인만 할 수 있어요.');
        if (tool !== 'water') return fail('친구 농장에서는 물주기만 할 수 있어요.');
      }
      if (ripe && !addItem(sim.eco.inventory, current.crop!, 1).ok) {
        return fail('가방이 가득 찼어요. 자리를 비우고 수확하세요.');
      }
      if (
        current?.sprinkler &&
        tool === 'sickle' &&
        !addItem(sim.eco.inventory, 'sprinkler', 1).ok
      ) {
        return fail('가방이 가득 찼어요. 자리를 비우고 거두세요.');
      }

      const ground = groundAt(mapId, x, y);
      const result = useToolOn({
        tool,
        x,
        y,
        cropId: item?.kind === 'seed' ? item.crop : undefined,
        tile: current,
        tillable: ground === TILE_GID.SOIL || inExpansion(x, y, this.state.farmLevel),
        waterSource: ground === TILE_GID.WATER,
        frozen: isFrozenWater(mapId, this.state.weather as Weather),
        today: this.state.day,
        season: clock.time().season,
        energy: player.energy,
        water: player.water,
        capacity: item?.capacity,
      });
      if (!result.ok) return fail(result.reason);

      player.energy = Math.max(0, player.energy - result.energyCost);
      player.water = result.waterAfter;
      if (result.tile === null) {
        this.farm.delete(key);
        this.state.tiles.delete(key);
        this.farmDirty = true;
        if (current?.sprinkler) {
          const r = addItem(sim.eco.inventory, 'sprinkler', 1);
          sim.eco.inventory = r.inventory;
          changed.push(...r.changed);
          this.syncAllTiles();
        }
      } else if (result.tile) {
        this.farm.set(key, result.tile);
        this.syncTile(result.tile);
        this.farmDirty = true;
      }

      // 인벤토리: 심었으면 씨앗 1개 빼고, 수확했으면 작물 1개 넣기
      if (result.harvested) {
        // 숙련도(농사 Lv4부터)·비료 뿌린 칸이면 2개 (가방에 자리가 있을 때)
        const chance = harvestDoubleFor(
          harvestDoubleChance(sim.eco.skills.farming),
          current?.fertilized,
        );
        const extra = ctx.rand() < chance ? 1 : 0;
        let got = 1 + extra;
        let r = addItem(sim.eco.inventory, result.harvested.id, got);
        if (!r.ok) {
          got = 1;
          r = addItem(sim.eco.inventory, result.harvested.id, 1);
        }
        sim.eco.inventory = r.inventory;
        changed.push(...r.changed);
        this.notice(client, `+${got} ${result.harvested.name}`, 'harvest');
        this.gainXp(sim, 'farming', result.harvested.xp);
      } else if (tool === 'seed') {
        sim.eco.inventory = removeAt(sim.eco.inventory, slotIndex, 1).inventory;
        changed.push(slotIndex);
        // 씨앗이 떨어지면 더 심지 않음
        if (!sim.eco.inventory[slotIndex]) return false;
      } else if (result.message && report) {
        this.notice(client, result.message, 'info');
      }
      return true;
    }

    // ── 꾸미기·보관 상자 ─────────────────────────────────

    /** 꾸미기 상태·충돌을 this.decor에 맞춤 */
    private syncDecor() {
      this.grid = decorGrid(this.info.grid, this.decor.values());
      for (const key of [...this.state.decor.keys()])
        if (!this.decor.has(key)) this.state.decor.delete(key);
      for (const [key, d] of this.decor) {
        const cur = this.state.decor.get(key);
        if (cur?.kind === d.kind) {
          // 돌리기·이름표: 같은 꾸미기의 값만 바꿈 (클라이언트는 onChange로 다시 그림)
          if (cur.rot !== (d.rot ?? 0)) cur.rot = d.rot ?? 0;
          if (cur.label !== (d.label ?? '')) cur.label = d.label ?? '';
          continue;
        }
        const v = new Decor();
        v.x = d.x;
        v.y = d.y;
        v.kind = d.kind;
        v.rot = d.rot ?? 0;
        v.label = d.label ?? '';
        this.state.decor.set(key, v);
      }
    }

    /** 주인 경제의 꾸미기 중 이 맵 것만 이 룸의 것으로 바꿈 (다른 맵 것은 그대로) */
    private withRoomDecor(all: DecorRecord[]): DecorRecord[] {
      const here = mapId === 'house' ? 'house' : 'farm';
      return [...all.filter((d) => decorMapOf(d) !== here), ...this.decor.values()];
    }

    /** 꾸미기가 바뀜: 주인 경제에 넣고 가방과 한 트랜잭션으로 바로 저장 */
    private decorChanged(sim: Sim) {
      this.syncDecor();
      sim.eco.decor = this.withRoomDecor(sim.eco.decor);
      sim.decorDirty = true;
      void this.queueEconomySave(sim, []);
    }

    /** (x, y) 칸을 차지한 가구·꾸미기 (러그는 빼고) */
    private objectAt(x: number, y: number): DecorRecord | undefined {
      const one = this.decor.get(tileKey(x, y));
      if (one && decorFoot(one.kind)[0] * decorFoot(one.kind)[1] === 1) return one;
      for (const d of this.decor.values())
        if (!isUnderlay(d.kind) && decorTiles(d).some(([tx, ty]) => tx === x && ty === y)) return d;
      return undefined;
    }

    /** (x, y) 칸에 깔린 러그 */
    private underAt(x: number, y: number): DecorRecord | undefined {
      for (const d of this.decor.values())
        if (isUnderlay(d.kind) && decorTiles(d).some(([tx, ty]) => tx === x && ty === y)) return d;
      return undefined;
    }

    /** (x, y) 칸의 꾸미기: 위에 놓인 가구가 먼저, 없으면 러그 */
    private decorAt(x: number, y: number): DecorRecord | undefined {
      return this.objectAt(x, y) ?? this.underAt(x, y);
    }

    /** 누가 (x, y) 칸에 발을 걸치고 서 있는지 */
    private someoneOn(x: number, y: number): boolean {
      const { halfW, halfH } = PLAYER_BOX;
      let found = false;
      this.state.players.forEach((p) => {
        const x0 = Math.floor((p.x - halfW) / TILE_SIZE);
        const x1 = Math.ceil((p.x + halfW) / TILE_SIZE) - 1;
        const y0 = Math.floor((p.y - halfH) / TILE_SIZE);
        const y1 = Math.ceil((p.y + halfH) / TILE_SIZE) - 1;
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) found = true;
      });
      return found;
    }

    private placeDecor(
      client: Client,
      sim: Sim,
      slot: number,
      x: number,
      y: number,
      guest: boolean,
    ) {
      if (guest || !this.owner)
        return this.notice(
          client,
          mapId === 'house'
            ? '가구는 내 집에만 놓을 수 있어요.'
            : '꾸미기는 내 농장에만 놓을 수 있어요.',
          'error',
        );
      const kind = sim.eco.inventory[slot]?.itemId;
      if (!isDecorKind(kind)) return;
      const here = mapId === 'house' ? 'house' : 'farm';
      // 여러 칸 가구: 차지하는 칸 모두 검사. 러그 위에는 가구를 놓을 수 있고, 러그끼리는 안 겹침
      const tiles = decorTiles({ x, y, kind });
      const under = isUnderlay(kind);
      const wrong = decorAllowed(kind, here)
        ? {}
        : { wrongMap: here === 'house' ? ('farm' as const) : ('house' as const) };
      const occupied = tiles.some(([tx, ty]) =>
        under ? this.underAt(tx, ty) : this.objectAt(tx, ty),
      );
      const problem = isWallDecor(kind)
        ? // 벽에 거는 것: 벽지 칸에만 (벽은 원래 막힌 칸이라 다른 검사는 없음)
          placeProblem({
            ...wrong,
            notWall: tiles.some(([tx, ty]) => decorLayerAt(mapId, tx, ty) !== TILE_GID.IN_WALL),
            mapBlocked: false,
            water: false,
            reserved: false,
            tilled: false,
            occupied,
            someoneThere: false,
            count: this.decor.size,
          })
        : placeProblem({
            ...wrong,
            mapBlocked: tiles.some(([tx, ty]) => tileBlocked(this.info.grid, tx, ty)),
            water: tiles.some(([tx, ty]) => groundAt(mapId, tx, ty) === TILE_GID.WATER),
            reserved: tiles.some(([tx, ty]) => reservedTiles(mapId).has(tileKey(tx, ty))),
            tilled: tiles.some(([tx, ty]) => this.farm.has(tileKey(tx, ty))),
            occupied,
            someoneThere: DECOR_BLOCKS[kind] && tiles.some(([tx, ty]) => this.someoneOn(tx, ty)),
            count: this.decor.size,
          });
      if (problem) return this.notice(client, problem, 'error');
      this.decor.set(decorKey({ x, y, kind }), {
        x,
        y,
        kind,
        ...(here === 'house' ? { map: 'house' as const } : {}),
        ...(kind === 'chest' ? { items: emptyChest() } : {}),
      });
      sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
      this.sendUpdate(sim, { slots: [slot] });
      this.decorChanged(sim);
    }

    private pickUpDecor(client: Client, sim: Sim, d: DecorRecord, guest: boolean) {
      if (guest) return this.notice(client, '친구 농장의 꾸미기는 거둘 수 없어요.', 'error');
      if (d.kind === 'chest' && !chestEmpty(d.items))
        return this.notice(client, '상자를 비운 뒤에 거둘 수 있어요.', 'error');
      const r = addItem(sim.eco.inventory, d.kind, 1);
      if (!r.ok) return this.notice(client, '가방이 가득 찼어요.', 'error');
      this.decor.delete(decorKey(d));
      sim.eco.inventory = r.inventory;
      this.sendUpdate(sim, { slots: r.changed });
      this.decorChanged(sim);
      this.notice(client, `+1 ${itemById(d.kind)?.name ?? d.kind}`, 'harvest');
    }

    /** 내 집 가구 돌리기: 앞모습 → 옆으로 → (좌우가 다르면) 반대쪽 옆 → 앞모습 */
    private handleDecorTurn(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      if (!sim || !player) return;
      const m = msg as Partial<DecorTurnMessage> | null;
      if (!Number.isInteger(m?.x) || !Number.isInteger(m?.y)) return;
      if (!this.owner || sim.accountId !== this.owner)
        return this.notice(client, '가구는 내 집에서만 돌릴 수 있어요.', 'error');
      const now = Date.now();
      if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
      sim.lastToolAt = now;
      const d = this.objectAt(m!.x!, m!.y!) ?? this.underAt(m!.x!, m!.y!);
      if (!d) return;
      if (!canTurn(d.kind)) return this.notice(client, '이 가구는 돌릴 수 없어요.', 'error');
      const px = Math.floor(player.x / TILE_SIZE);
      const py = Math.floor(player.y / TILE_SIZE);
      if (decorDistance(px, py, d) > TOOL_RANGE)
        return this.notice(client, '너무 멀어요. 2칸 안으로 다가가세요.', 'error');
      const rot = nextRot(d.kind, d.rot);
      const problem = this.moveProblem(d, { ...d, rot });
      if (problem) return this.notice(client, `돌릴 자리가 없어요. ${problem}`, 'error');
      if (rot) d.rot = rot;
      else delete d.rot;
      this.broadcastAct(client, player);
      this.decorChanged(sim);
    }

    /** 꾸미기가 자리를 바꿀 때(돌리기·밀기): 새로 차지하는 칸을 놓을 때처럼 검사 (자기 자신은 빼고) */
    private moveProblem(d: DecorRecord, next: DecorRecord): string | null {
      const before = new Set(decorTiles(d).map(([tx, ty]) => tileKey(tx, ty)));
      const added = decorTiles(next).filter(([tx, ty]) => !before.has(tileKey(tx, ty)));
      const under = isUnderlay(d.kind);
      return placeProblem({
        mapBlocked: added.some(([tx, ty]) => tileBlocked(this.info.grid, tx, ty)),
        water: added.some(([tx, ty]) => groundAt(mapId, tx, ty) === TILE_GID.WATER),
        reserved: added.some(([tx, ty]) => reservedTiles(mapId).has(tileKey(tx, ty))),
        // 농장: 갈아 둔 땅·작물·스프링클러 칸으로는 못 밂
        tilled: added.some(([tx, ty]) => this.farm.has(tileKey(tx, ty))),
        occupied: added.some(([tx, ty]) => (under ? this.underAt(tx, ty) : this.objectAt(tx, ty))),
        someoneThere: DECOR_BLOCKS[d.kind] && added.some(([tx, ty]) => this.someoneOn(tx, ty)),
        count: 0,
      });
    }

    /** 내 집 가구·내 농장 꾸미기를 바라보는 쪽으로 한 칸 밀기 (상자 내용·방향은 그대로) */
    private handleDecorPush(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      if (!sim || !player) return;
      const m = msg as Partial<DecorPushMessage> | null;
      if (!Number.isInteger(m?.x) || !Number.isInteger(m?.y)) return;
      if (!isPushDir(m!.dir)) return;
      if (!this.owner || sim.accountId !== this.owner)
        return this.notice(
          client,
          mapId === 'house'
            ? '가구는 내 집에서만 옮길 수 있어요.'
            : '꾸미기는 내 농장에서만 옮길 수 있어요.',
          'error',
        );
      const now = Date.now();
      if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
      sim.lastToolAt = now;
      const d = this.objectAt(m!.x!, m!.y!) ?? this.underAt(m!.x!, m!.y!);
      if (!d) return;
      if (!canPush(d.kind))
        return this.notice(client, '벽에 건 것은 낫으로 거둔 뒤 다시 걸어 주세요.', 'error');
      const px = Math.floor(player.x / TILE_SIZE);
      const py = Math.floor(player.y / TILE_SIZE);
      if (decorDistance(px, py, d) > TOOL_RANGE)
        return this.notice(client, '너무 멀어요. 2칸 안으로 다가가세요.', 'error');
      const next = pushedDecor(d, m!.dir);
      const problem = this.moveProblem(d, next);
      if (problem) return this.notice(client, `더 밀 수 없어요. ${problem}`, 'error');
      this.decor.delete(decorKey(d));
      this.decor.set(decorKey(next), next);
      this.broadcastAct(client, player);
      this.decorChanged(sim);
    }

    /** 내 농장의 상자 가까이(2칸)에 있으면 그 상자 */
    private chestFor(client: Client, x: unknown, y: unknown): DecorRecord | null {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      if (!sim || !player || !Number.isInteger(x) || !Number.isInteger(y)) return null;
      const d = this.objectAt(x as number, y as number);
      if (d?.kind !== 'chest') return null;
      if (sim.accountId !== this.owner) {
        this.notice(client, '보관 상자는 농장 주인만 열 수 있어요.', 'error');
        return null;
      }
      const px = Math.floor(player.x / TILE_SIZE);
      const py = Math.floor(player.y / TILE_SIZE);
      if (Math.max(Math.abs(px - d.x), Math.abs(py - d.y)) > INTERACT_RANGE) {
        this.notice(client, '상자 가까이에서 열 수 있어요.', 'error');
        return null;
      }
      d.items ??= emptyChest();
      return d;
    }

    private sendChest(client: Client, d: DecorRecord) {
      client.send(MESSAGE.chest, {
        x: d.x,
        y: d.y,
        items: d.items ?? emptyChest(),
        label: d.label ?? '',
      } satisfies ChestMessage);
    }

    /** 상자 이름표 붙이기·떼기 (주인만, 상자 가까이에서) */
    private handleChestLabel(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<ChestLabelMessage>;
      if (!sim || typeof m.text !== 'string') return;
      const d = this.chestFor(client, m.x, m.y);
      if (!d) return;
      const label = cleanChestLabel(m.text);
      if (label) d.label = label;
      else delete d.label;
      this.decorChanged(sim);
      this.sendChest(client, d);
    }

    private handleChestOpen(client: Client, msg: unknown) {
      const m = (msg ?? {}) as Partial<ChestOpenMessage>;
      const d = this.chestFor(client, m.x, m.y);
      if (d) this.sendChest(client, d);
    }

    /** 가방 칸 ↔ 상자 칸 (통째로). 가방과 상자를 한 트랜잭션으로 저장 → 복사·분실 없음 */
    private handleChestMove(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<ChestMoveMessage>;
      if (!sim || (m.dir !== 'put' && m.dir !== 'take')) return;
      const slot = m.slot;
      const okSlot =
        m.dir === 'put'
          ? isSlotIndex(slot)
          : Number.isInteger(slot) && slot! >= 0 && slot! < CHEST_SIZE;
      if (!okSlot) return;
      const d = this.chestFor(client, m.x, m.y);
      if (!d) return;
      const r =
        m.dir === 'put'
          ? putInChest(sim.eco.inventory, d.items!, slot!)
          : takeFromChest(sim.eco.inventory, d.items!, slot!);
      if (!r.ok) return this.notice(client, r.reason, 'error');
      sim.eco.inventory = r.inventory;
      d.items = r.chest;
      this.sendUpdate(sim, { slots: r.bagSlots, collect: false });
      this.sendChest(client, d);
      this.decorChanged(sim);
    }

    /** 스프링클러가 생기거나 없어지면 물 표시가 바뀌므로 전부 다시 */
    private syncAllTiles() {
      for (const rec of this.farm.values()) this.syncTile(rec);
    }

    // ── 인벤토리·상점·출하함 ─────────────────────────────

    private handleMoveItem(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const { from, to } = (msg ?? {}) as Partial<MoveItemMessage>;
      if (!sim || !inBag(sim.eco.inventory, from) || !inBag(sim.eco.inventory, to)) return;
      sim.eco.inventory = moveSlot(sim.eco.inventory, from, to);
      sim.ecoDirty = true;
      this.sendUpdate(sim, { slots: [from, to] });
    }

    /** 같은 요청 번호면 true (이미 처리함) */
    private seen(sim: Sim, req: string): boolean {
      if (sim.seenReqs.has(req)) return true;
      sim.seenReqs.add(req);
      if (sim.seenReqs.size > MAX_SEEN_REQS) {
        sim.seenReqs.delete(sim.seenReqs.values().next().value as string);
      }
      return false;
    }

    /** 이 맵의 이름 붙은 지점(npc_shop, shipping_bin) 근처인지 */
    private near(client: Client, point: string): boolean {
      const p = this.state.players.get(client.sessionId);
      const target = this.info.points[point];
      if (!p || !target) return false;
      const px = Math.floor(p.x / TILE_SIZE);
      const py = Math.floor(p.y / TILE_SIZE);
      return Math.max(Math.abs(px - target.tileX), Math.abs(py - target.tileY)) <= INTERACT_RANGE;
    }

    private handleBuy(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<BuyMessage>;
      if (!sim || !isReq(m.req) || !isQty(m.quantity) || typeof m.itemId !== 'string') return;
      if (this.seen(sim, m.req)) return;
      const merchant = m.shop === 'merchant';
      if (merchant) {
        // 떠돌이 상인: 장터를 연 뒤 주말에만, 이번 계절 씨앗을 할인
        if (!ctx.board.isUnlocked('market') || !isWeekend(clock.time().day))
          return this.notice(client, '떠돌이 상인은 장터가 열린 뒤 주말에만 와요.', 'error');
        if (!this.near(client, 'npc_merchant'))
          return this.notice(client, '떠돌이 상인 가까이에서 살 수 있어요.', 'error');
      } else if (!this.near(client, 'npc_shop')) {
        return this.notice(client, '잡화점 주인 가까이에서 살 수 있어요.', 'error');
      }
      // 떠돌이 상인: 이번 계절 희귀 씨앗 + 이번 주 한정 꾸미기 + 이번 계절 씨앗 할인 (merchant.ts)
      const offer = merchant
        ? merchantStock(clock.time(), sim.eco.skills.farming).find((o) => o.item.id === m.itemId)
        : undefined;
      const shopItem = merchant
        ? undefined
        : [
            ...shopStock(clock.time().season, sim.eco.skills.farming),
            ...furnitureStock(clock.time().season),
          ].find((i) => i.id === m.itemId);
      const item = offer?.item ?? shopItem;
      const unit = offer?.price ?? shopItem?.buyPrice;
      if (!item || !unit) return this.notice(client, '지금은 팔지 않는 물건이에요.', 'error');
      const cost = unit * m.quantity;
      if (sim.eco.gold < cost)
        return this.notice(client, `골드가 모자라요. (${cost}G 필요)`, 'error');
      const added = addItem(sim.eco.inventory, item.id, m.quantity);
      if (!added.ok) return this.notice(client, '가방에 자리가 없어요.', 'error');

      sim.eco.inventory = added.inventory;
      sim.eco.gold -= cost;
      void this.queueEconomySave(sim, [
        {
          reason: 'buy',
          delta: -cost,
          balance: sim.eco.gold,
          detail: `${item.id} x${m.quantity}${merchant ? ' (상인)' : ''}`,
        },
      ]);
      this.sendUpdate(sim, { slots: added.changed, gold: true });
      this.notice(client, `${item.name} ${m.quantity}개를 샀어요. (-${cost}G)`, 'info');
    }

    // ── 캐릭터 옷 (docs/GAME_DATA.md 10장) ──

    /** 옷장 (처음 옷 포함) + 입은 옷. 저장된 옷이 깨졌거나 옷장에 없으면 외형 프리셋 */
    private wardrobeOf(sim: Sim): WardrobeMessage {
      const owned = cleanWardrobe(sim.eco.wardrobe, sim.look);
      const stored = decodeOutfit(sim.eco.outfit);
      const ok = stored && !wearProblem(stored, owned, sim.look);
      return { owned, outfit: encodeOutfit(ok ? stored : outfitFromLook(sim.look)) };
    }

    private handleOutfitBuy(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<OutfitBuyMessage>;
      if (!sim || !isReq(m.req) || typeof m.itemId !== 'string') return;
      if (this.seen(sim, m.req)) return;
      if (!this.near(client, 'npc_shop'))
        return this.notice(client, '잡화점 주인 가까이에서 살 수 있어요.', 'error');
      const item = outfitStock(clock.time().season).find((i) => i.id === m.itemId);
      if (!item) return this.notice(client, '이번 계절에는 팔지 않는 옷이에요.', 'error');
      const owned = cleanWardrobe(sim.eco.wardrobe, sim.look);
      if (owned.includes(item.id))
        return this.notice(client, '이미 옷장에 있는 옷이에요.', 'error');
      if (sim.eco.gold < item.price)
        return this.notice(client, `골드가 모자라요. (${item.price}G 필요)`, 'error');
      sim.eco.gold -= item.price;
      sim.eco.wardrobe = [...owned, item.id];
      void this.queueEconomySave(sim, [
        { reason: 'outfit', delta: -item.price, balance: sim.eco.gold, detail: item.id },
      ]);
      this.sendUpdate(sim, { gold: true });
      client.send(MESSAGE.wardrobe, this.wardrobeOf(sim) satisfies WardrobeMessage);
      this.notice(
        client,
        `${item.name}을(를) 샀어요. 옷장(O)에서 입어 보세요. (-${item.price}G)`,
        'info',
      );
    }

    // ── 집 고치기 (houseStyle.ts, docs/GAME_DATA.md 10장) ──

    private setHouseStyle(style: HouseStyle) {
      this.state.wall = style.wall;
      this.state.floor = style.floor;
    }

    private houseStyleOf(sim: Sim): HouseStyleMessage {
      const h = sim.eco.house ?? emptyHouseStyle();
      return { owned: [...h.owned], wall: h.wall, floor: h.floor };
    }

    /** 내용 없이 오면 상태만, id가 오면 잡화점에서 사기·바꾸기 */
    private handleHouseStyle(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      if (!sim) return;
      const m = (msg ?? {}) as Partial<HouseStyleBuyMessage>;
      if (m.id === undefined) {
        client.send(MESSAGE.houseStyle, this.houseStyleOf(sim) satisfies HouseStyleMessage);
        return;
      }
      if (!isReq(m.req) || typeof m.id !== 'string') return;
      if (this.seen(sim, m.req)) return;
      if (!this.near(client, 'npc_shop'))
        return this.notice(client, '잡화점 주인 가까이에서 할 수 있어요.', 'error');
      const res = applyHouseStyle(sim.eco.house ?? emptyHouseStyle(), m.id, sim.eco.gold);
      if (!res.ok) return this.notice(client, res.error, 'error');
      sim.eco.house = res.style;
      sim.eco.gold -= res.cost;
      void this.queueEconomySave(
        sim,
        res.cost > 0
          ? [{ reason: 'house', delta: -res.cost, balance: sim.eco.gold, detail: m.id }]
          : [],
      );
      if (res.cost > 0) this.sendUpdate(sim, { gold: true });
      client.send(MESSAGE.houseStyle, this.houseStyleOf(sim) satisfies HouseStyleMessage);
      ctx.farms.setStyle(sim.accountId, res.style);
      const name = houseStyleById(m.id)!.name;
      this.notice(
        client,
        res.cost > 0
          ? `${name}을(를) 샀어요. 집에 가 보세요! (-${res.cost.toLocaleString('ko-KR')}G)`
          : `집을 ${name}(으)로 바꿨어요.`,
        'info',
      );
    }

    private handleOutfitWear(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      const outfit = decodeOutfit((msg as Partial<OutfitWearMessage> | null)?.outfit);
      if (!sim || !player) return;
      if (!outfit) return this.notice(client, '입을 수 없는 옷 조합이에요.', 'error');
      const problem = wearProblem(outfit, cleanWardrobe(sim.eco.wardrobe, sim.look), sim.look);
      if (problem) return this.notice(client, problem, 'error');
      const code = encodeOutfit(outfit);
      if (code === player.outfit) return;
      player.outfit = code;
      sim.eco.outfit = code;
      void this.queueEconomySave(sim, []);
      client.send(MESSAGE.wardrobe, this.wardrobeOf(sim) satisfies WardrobeMessage);
    }

    /** 팔기(잡화점, 바로 골드) 또는 출하(출하함, 다음 날 06:00 정산) */
    // ── 차단·신고 ─────────────────────────────────────────

    private async sendBlocks(client: Client) {
      const sim = this.sims.get(client.sessionId);
      if (!sim) return;
      const blocked = await ctx.store.listBlocks(sim.characterId);
      client.send(MESSAGE.blocks, { blocked } satisfies BlocksMessage);
    }

    /** 이름으로 차단·풀기. 차단하면 그 사람의 귓속말·채팅·편지·방명록·거래·선물을 받지 않음 */
    private async handleBlock(client: Client, msg: unknown, on: boolean) {
      const sim = this.sims.get(client.sessionId);
      const name = (msg as Partial<BlockMessage> | null)?.name;
      if (!sim || typeof name !== 'string' || !name.trim()) return;
      const target = await ctx.store.findCharacterByName(name.trim().slice(0, NAME_MAX_LENGTH));
      if (!target) return this.notice(client, `'${name}' 이름의 캐릭터가 없어요.`, 'error');
      if (target.id === sim.characterId)
        return this.notice(client, '나를 차단할 수는 없어요.', 'error');
      if (on && (await ctx.store.listBlocks(sim.characterId)).length >= BLOCK_MAX)
        return this.notice(client, `차단은 ${BLOCK_MAX}명까지예요.`, 'error');
      await ctx.social.setBlock(sim.characterId, target.id, on);
      this.notice(
        client,
        on
          ? `${target.name}님을 차단했어요. 귓속말·채팅·편지·방명록·거래·선물을 받지 않아요. (친구 창에서 풀 수 있어요)`
          : `${target.name}님 차단을 풀었어요.`,
        'social',
      );
      await this.sendBlocks(client);
    }

    /** 운영자에게 신고 (사유와 함께 DB에, 같은 사람은 10분에 한 번) */
    private async handleReport(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<ReportMessage>;
      if (!sim || typeof m.name !== 'string') return;
      const reason = cleanReportReason(m.reason);
      if (!reason) return this.notice(client, '신고 사유를 적어 주세요.', 'error');
      const target = await ctx.store.findCharacterByName(m.name.trim().slice(0, NAME_MAX_LENGTH));
      if (!target || target.id === sim.characterId) return;
      if (!ctx.social.reportGate(sim.characterId, target.id, Date.now(), REPORT_GAP_MS))
        return this.notice(client, '이미 신고했어요. 운영자가 확인할게요.', 'info');
      try {
        await ctx.store.saveReport({ reporterId: sim.characterId, targetId: target.id, reason });
      } catch (err) {
        console.error('[report] 저장 실패', err);
        return this.notice(client, '신고를 보내지 못했어요. 잠시 뒤 다시 해 주세요.', 'error');
      }
      console.log(`[report] ${sim.name} → ${target.name}: ${reason}`);
      this.notice(
        client,
        `${target.name}님을 신고했어요. 운영자가 확인할게요. 고마워요.`,
        'social',
      );
    }

    /** 출하함에 넣은 것을 아침 6시 전에 되찾기 (통째로, 가방에 자리가 있어야) */
    private handleUnship(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<UnshipMessage>;
      if (!sim || !isReq(m.req) || !Number.isInteger(m.index)) return;
      if (this.seen(sim, m.req)) return;
      if (!this.near(client, 'shipping_bin'))
        return this.notice(client, '출하함 가까이에서 꺼낼 수 있어요.', 'error');
      const entry = sim.eco.shipping[m.index!];
      if (!entry) return;
      const r = addItem(sim.eco.inventory, entry.itemId, entry.quantity);
      if (!r.ok) return this.notice(client, '가방에 자리가 없어요.', 'error');
      sim.eco.inventory = r.inventory;
      sim.eco.shipping = sim.eco.shipping.filter((_, i) => i !== m.index);
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: r.changed, shipping: true });
      this.notice(
        client,
        `${itemById(entry.itemId)?.name ?? entry.itemId} ${entry.quantity}개를 출하함에서 꺼냈어요.`,
        'info',
      );
    }

    /** 가방 칸 버리기 (귀속 물건은 안 됨). 되돌릴 수 없어서 화면에서 한 번 더 물어봄 */
    private handleDiscard(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<DiscardMessage>;
      if (!sim || !isReq(m.req) || !isSlotIndex(m.slot) || !isQty(m.quantity)) return;
      if (this.seen(sim, m.req)) return;
      const item = itemById(sim.eco.inventory[m.slot]?.itemId);
      if (!item) return;
      if (item.bound) return this.notice(client, `${item.name}은(는) 버릴 수 없어요.`, 'error');
      const removed = removeAt(sim.eco.inventory, m.slot, m.quantity);
      if (!removed.ok) return this.notice(client, '개수가 모자라요.', 'error');
      sim.eco.inventory = removed.inventory;
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: [m.slot] });
      this.notice(client, `${item.name} ${m.quantity}개를 버렸어요.`, 'info');
    }

    /** 가방 정리: 툴바는 그대로, 같은 물건 모으고 종류 순으로 */
    private handleSortBag(client: Client) {
      const sim = this.sims.get(client.sessionId);
      if (!sim) return;
      const before = sim.eco.inventory;
      const after = sortBag(before);
      const changed = after.flatMap((s, i) =>
        s?.itemId === before[i]?.itemId && s?.quantity === before[i]?.quantity ? [] : [i],
      );
      if (changed.length === 0) return;
      sim.eco.inventory = after;
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: changed });
    }

    private handleSell(client: Client, msg: unknown, mode: 'sell' | 'ship') {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<SellMessage>;
      if (!sim || !isReq(m.req) || !isSlotIndex(m.slot) || !isQty(m.quantity)) return;
      if (this.seen(sim, m.req)) return;
      const point = mode === 'sell' ? 'npc_shop' : 'shipping_bin';
      if (!this.near(client, point)) {
        return this.notice(
          client,
          mode === 'sell'
            ? '잡화점 주인 가까이에서 팔 수 있어요.'
            : '출하함 가까이에서 넣을 수 있어요.',
          'error',
        );
      }
      const slot = sim.eco.inventory[m.slot];
      const item = itemById(slot?.itemId);
      if (!slot || !item?.sellPrice) return this.notice(client, '팔 수 없는 물건이에요.', 'error');
      const removed = removeAt(sim.eco.inventory, m.slot, m.quantity);
      if (!removed.ok) return this.notice(client, '개수가 모자라요.', 'error');
      sim.eco.inventory = removed.inventory;
      const total = sellPriceFor(item.id, item.sellPrice, sim.eco.skills) * m.quantity;

      if (mode === 'sell') {
        sim.eco.gold += total;
        void this.queueEconomySave(sim, [
          {
            reason: 'sell',
            delta: total,
            balance: sim.eco.gold,
            detail: `${item.id} x${m.quantity}`,
          },
        ]);
        this.sendUpdate(sim, { slots: [m.slot], gold: true });
        this.notice(client, `${item.name} ${m.quantity}개를 팔았어요. (+${total}G)`, 'harvest');
      } else {
        const today = clock.today();
        const same = sim.eco.shipping.find((e) => e.itemId === item.id && e.day === today);
        if (same) same.quantity += m.quantity;
        else sim.eco.shipping.push({ itemId: item.id, quantity: m.quantity, day: today });
        void this.queueEconomySave(sim, []);
        this.sendUpdate(sim, { slots: [m.slot], shipping: true });
        this.notice(
          client,
          `${item.name} ${m.quantity}개를 출하함에 넣었어요. 내일 아침 ${total}G`,
          'info',
        );
      }
    }

    /** 넣은 날보다 날짜가 지난 출하함 아이템을 골드로 */
    private async settleShipping(sim: Sim, today: number) {
      const due = sim.eco.shipping.filter((e) => e.day < today);
      if (due.length === 0) return;
      const total = due.reduce(
        (sum, e) =>
          sum +
          sellPriceFor(e.itemId, itemById(e.itemId)?.sellPrice ?? 0, sim.eco.skills) * e.quantity,
        0,
      );
      sim.eco.shipping = sim.eco.shipping.filter((e) => e.day >= today);
      sim.eco.gold += total;
      const detail = due.map((e) => `${e.itemId} x${e.quantity}`).join(', ');
      const save = this.queueEconomySave(sim, [
        { reason: 'ship', delta: total, balance: sim.eco.gold, detail },
      ]);
      this.sendUpdate(sim, { gold: true, shipping: true });
      this.notice(sim.client, `출하 정산: +${total}G`, 'harvest');
      await save;
    }

    private sendInventory(sim: Sim) {
      this.takeGains(sim);
      sim.client.send(MESSAGE.inventory, {
        gold: sim.eco.gold,
        slots: sim.eco.inventory,
        shipping: sim.eco.shipping.map(({ itemId, quantity }) => ({ itemId, quantity })),
        farmLevel: sim.eco.farmLevel,
        bag: sim.eco.bag,
      } satisfies InventoryMessage);
    }

    /** 바뀐 칸·골드·출하함만 보냄 (inventoryUpdate) */
    private sendUpdate(
      sim: Sim,
      what: {
        slots?: number[];
        gold?: boolean;
        shipping?: boolean;
        farm?: boolean;
        bag?: boolean;
        /** false: 늘어난 아이템을 도감에 기록하지 않음 (거래·선물·편지·상자에서 꺼냄) */
        collect?: boolean;
      },
    ) {
      const msg: InventoryUpdateMessage = {};
      if (what.slots?.length) {
        msg.slots = [...new Set(what.slots)].map((i) => [i, sim.eco.inventory[i] ?? null]);
      }
      if (what.gold) msg.gold = sim.eco.gold;
      if (what.farm) msg.farmLevel = sim.eco.farmLevel;
      if (what.bag) msg.bag = sim.eco.bag;
      if (what.shipping)
        msg.shipping = sim.eco.shipping.map(({ itemId, quantity }) => ({ itemId, quantity }));
      sim.client.send(MESSAGE.inventoryUpdate, msg);
      // 거래 중에 가방·골드가 바뀌면 양쪽 확인을 풀고 다시 보여 줌
      const trade = this.trades.get(sim.client.sessionId);
      if (trade && (what.slots?.length || what.gold)) this.resetConfirms(trade);
      // 늘어난 아이템 → 도감 (내가 채집·낚시·수확·요리·땅 파기로 얻은 것만, 거래·선물·편지·상자는 빼고).
      // 얻은 알림("+1 산딸기")이 먼저 보이도록 지금 처리가 끝난 뒤에
      const gained = this.takeGains(sim);
      if (what.collect !== false && gained.length)
        queueMicrotask(() => {
          if (this.sims.get(sim.client.sessionId) === sim) this.noteFound(sim, gained);
        });
    }

    // ── 도감 (shared/src/collection.ts) ──────────────────

    private sendCollection(sim: Sim, added?: string[]) {
      const c = (sim.eco.collection ??= emptyCollection());
      sim.client.send(MESSAGE.collection, {
        found: { ...c.found },
        rewarded: c.rewarded,
        ...(added?.length ? { added } : {}),
      } satisfies CollectionMessage);
    }

    /** 지난번보다 가방에서 개수가 늘어난 아이템 (기록을 지금 개수로 바꿈) */
    private takeGains(sim: Sim): string[] {
      const now = new Map<string, number>();
      for (const s of sim.eco.inventory)
        if (s) now.set(s.itemId, (now.get(s.itemId) ?? 0) + s.quantity);
      const gained = [...now].filter(([id, n]) => n > (sim.counts.get(id) ?? 0)).map(([id]) => id);
      sim.counts = now;
      return gained;
    }

    /** 가방과 내 상자에 있는 아이템 id */
    private ownedItemIds(sim: Sim): string[] {
      const ids: string[] = [];
      for (const s of sim.eco.inventory) if (s) ids.push(s.itemId);
      for (const d of sim.eco.decor)
        if (d.kind === 'chest') for (const s of d.items ?? []) if (s) ids.push(s.itemId);
      return ids;
    }

    /**
     * 처음 얻은 도감 아이템을 기록하고, 모은 수가 닿은 보상(골드)을 줌.
     * quiet: 접속할 때 이미 가진 것을 채울 때 (새로 기록 알림 없이)
     */
    private noteFound(sim: Sim, itemIds: Iterable<string>, quiet = false) {
      const c = (sim.eco.collection ??= emptyCollection());
      const added = discover(c, itemIds, Date.now());
      const rewards = claimMilestones(c);
      if (added.length === 0 && rewards.length === 0) return;
      const total = COLLECTIBLES.length;
      if (!quiet && added.length > 3)
        this.notice(
          sim.client,
          `도감에 새로 기록: ${added.length}종 (${foundCount(c)}/${total})`,
          'harvest',
        );
      else if (!quiet)
        for (const id of added)
          this.notice(
            sim.client,
            `도감에 새로 기록: ${itemById(id)?.name ?? id} (${foundCount(c)}/${total})`,
            'harvest',
          );
      if (!quiet || rewards.length) this.sendCollection(sim, quiet ? [] : added);
      if (rewards.length === 0) {
        sim.ecoDirty = true;
        return;
      }
      const logs: GoldLogEntry[] = rewards.map((m) => {
        sim.eco.gold += m.gold;
        this.notice(
          sim.client,
          m.count >= total
            ? `도감을 모두 채웠어요! 보상 ${m.gold.toLocaleString('ko-KR')}G`
            : `도감 ${m.count}종 달성! 보상 ${m.gold.toLocaleString('ko-KR')}G`,
          'town',
        );
        return {
          reason: 'collection',
          delta: m.gold,
          balance: sim.eco.gold,
          detail: `도감 ${m.count}종`,
        };
      });
      void this.queueEconomySave(sim, logs);
      this.sendUpdate(sim, { gold: true });
    }

    /** 지금 상태를 찍어서 저장 큐에 넣음. 같은 플레이어의 저장은 들어온 순서대로 실행 */
    private queueEconomySave(sim: Sim, newLogs: GoldLogEntry[]): Promise<void> {
      const snapshot = structuredClone(sim.eco);
      const withDecor = sim.decorDirty;
      const logs = this.takeLogs(sim, newLogs);
      const farm = this.takeFarm(sim);
      const contributions = sim.pendingContributions;
      sim.pendingContributions = [];
      sim.ecoDirty = false;
      sim.decorDirty = false;
      sim.saveChain = sim.saveChain
        .then(() =>
          ctx.store.saveEconomy(sim.characterId, snapshot, logs, withDecor, {
            farm,
            contributions: contributions.length ? contributions : undefined,
          }),
        )
        .catch((err: unknown) => {
          sim.ecoDirty = true;
          if (withDecor) sim.decorDirty = true;
          if (farm) this.farmDirty = true;
          sim.pendingContributions = [...contributions, ...sim.pendingContributions];
          this.returnLogs(sim, logs);
          console.error(`[save] economy ${sim.characterId} 저장 실패`, err);
        });
      return sim.saveChain;
    }

    /** 이 농장의 주인이고 칸이 바뀌었으면 칸 전부를 주인의 경제 저장에 같이 (실패하면 farmDirty로 되돌림) */
    private takeFarm(sim: Sim): FarmSave | undefined {
      if (!this.ownsDirtyFarm(sim)) return undefined;
      this.farmDirty = false;
      return { ownerId: this.owner!, tiles: structuredClone([...this.farm.values()]) };
    }

    private ownsDirtyFarm(sim: Sim) {
      return !!this.owner && this.farmDirty && sim.accountId === this.owner;
    }

    /** 못 실은 골드 기록 + 새 기록을 이번 저장에 (실패하면 returnLogs로 되돌림) */
    private takeLogs(sim: Sim, logs: GoldLogEntry[]): GoldLogEntry[] {
      const all = [...sim.pendingLogs, ...logs];
      sim.pendingLogs = [];
      return all;
    }

    /** 저장 실패: 그 저장에 실었던 기록을 다음 저장 앞에 */
    private returnLogs(sim: Sim, logs: GoldLogEntry[]) {
      if (logs.length) sim.pendingLogs = [...logs, ...sim.pendingLogs];
    }

    /** 두 사람(거래·선물)을 한 트랜잭션으로. 두 사람의 이전 저장이 끝난 뒤에 실행 */
    private queueEconomies(entries: [Sim, GoldLogEntry[]][]): Promise<void> {
      const saves: EconomySave[] = entries.map(([sim, newLogs]) => {
        const logs = this.takeLogs(sim, newLogs);
        const withDecor = sim.decorDirty;
        sim.ecoDirty = false;
        sim.decorDirty = false;
        return { characterId: sim.characterId, economy: structuredClone(sim.eco), logs, withDecor };
      });
      const chain = Promise.all(entries.map(([sim]) => sim.saveChain))
        .then(() => ctx.store.saveEconomies(saves))
        .catch((err: unknown) => {
          entries.forEach(([sim], i) => {
            sim.ecoDirty = true;
            if (saves[i]!.withDecor) sim.decorDirty = true;
            this.returnLogs(sim, saves[i]!.logs);
          });
          console.error('[save] 거래·선물 저장 실패', err);
        });
      for (const [sim] of entries) sim.saveChain = chain;
      return chain;
    }

    // ── 우편함 ───────────────────────────────────────────

    /** 안 읽은 편지 수 (우편함 깃발·접속 알림) */
    private async sendMailbox(sim: Sim) {
      try {
        const { unread } = await ctx.store.countMail(sim.characterId);
        sim.client.send(MESSAGE.mailbox, { unread } satisfies MailboxMessage);
      } catch (err) {
        console.error('[mail] count failed', err);
      }
    }

    private async sendMail(sim: Sim, markRead = false) {
      const rows = await ctx.store.listMail(sim.characterId, markRead);
      const letters: MailInfo[] = rows.map((m) => ({
        id: m.id,
        from: m.fromName,
        text: m.text,
        ...(m.itemId ? { itemId: m.itemId } : {}),
        quantity: m.quantity,
        gold: m.gold,
        sentAt: m.createdAt.getTime(),
        claimed: !!m.claimedAt,
      }));
      sim.client.send(MESSAGE.mail, { letters } satisfies MailMessage);
      if (markRead) sim.client.send(MESSAGE.mailbox, { unread: 0 } satisfies MailboxMessage);
    }

    /** 우편함 앞에서만 (이유를 알려 주고 false) */
    private atMailbox(client: Client): boolean {
      if (this.near(client, 'mailbox')) return true;
      this.notice(client, '광장 우편함 가까이에서 할 수 있어요.', 'error');
      return false;
    }

    /** 앞뒤 가방을 비교해 바뀐 칸 번호 */
    private changedSlots(before: Inventory, after: Inventory): number[] {
      return after.map((s, i) => (s === before[i] ? -1 : i)).filter((i) => i >= 0);
    }

    private async handleMailOpen(client: Client) {
      const sim = this.sims.get(client.sessionId);
      if (!sim || !this.atMailbox(client)) return;
      await this.sendMail(sim, true).catch((err: unknown) => {
        console.error('[mail] list failed', err);
        this.notice(client, '우편함을 열지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
      });
    }

    /** 이름으로 편지 보내기: 우표 10G + 넣은 골드, 물건 한 묶음까지 */
    private async handleMailSend(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<MailSendMessage>;
      if (!sim || !isReq(m.req) || typeof m.to !== 'string') return;
      const gold = m.gold ?? 0;
      const withItem = m.slot !== undefined;
      if (!Number.isInteger(gold) || gold < 0 || gold > MAIL_GOLD_MAX) return;
      if (withItem && (!inBag(sim.eco.inventory, m.slot) || !isQty(m.quantity))) return;
      if (this.seen(sim, m.req) || !this.atMailbox(client)) return;
      const text = cleanLetter(m.text);
      if (!text) return this.notice(client, '편지 내용을 적어 주세요.', 'error');
      const name = m.to.trim().slice(0, NAME_MAX_LENGTH);
      if (!name) return this.notice(client, '받는 사람 이름을 적어 주세요.', 'error');
      const why = ctx.mail.check(sim.accountId, Date.now());
      if (why) return this.notice(client, why, 'error');

      let to: { id: string; name: string } | null;
      let inbox: { total: number; unread: number };
      try {
        to = await ctx.store.findCharacterByName(name);
        if (!to) return this.notice(client, `'${name}' 이름의 캐릭터가 없어요.`, 'error');
        if (to.id === sim.characterId)
          return this.notice(client, '나에게는 보낼 수 없어요.', 'error');
        if (await ctx.social.blocksAsync(to.id, sim.characterId))
          return this.notice(client, '그 사람에게는 편지를 보낼 수 없어요.', 'error');
        inbox = await ctx.store.countMail(to.id);
      } catch (err) {
        console.error('[mail] lookup failed', err);
        return this.notice(client, '편지를 보내지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
      }
      if (inbox.total >= MAIL_INBOX_MAX)
        return this.notice(client, `${to.name}님의 우편함이 가득 찼어요.`, 'error');
      // 기다리는 동안 나갔거나 가방·골드가 바뀌었을 수 있으니 지금 값으로 다시 확인
      if (!this.sims.has(client.sessionId)) return;
      const cost = mailCost(gold);
      if (sim.eco.gold < cost)
        return this.notice(client, `골드가 모자라요. (우표 포함 ${cost}G 필요)`, 'error');
      let itemId: string | undefined;
      let quantity = 0;
      if (withItem) {
        const slot = sim.eco.inventory[m.slot!];
        const problem = attachProblem(itemById(slot?.itemId));
        if (problem) return this.notice(client, problem, 'error');
        if (slot!.quantity < m.quantity!) return this.notice(client, '개수가 모자라요.', 'error');
        itemId = slot!.itemId;
        quantity = m.quantity!;
      }

      const before = sim.eco.inventory;
      if (itemId) sim.eco.inventory = removeAt(sim.eco.inventory, m.slot!, quantity).inventory;
      sim.eco.gold -= cost;
      const what = describeAttachment({ itemId, quantity, gold });
      const logs: GoldLogEntry[] = [
        {
          reason: 'mail',
          delta: -cost,
          balance: sim.eco.gold,
          detail: `${to.name}에게 편지${what ? `: ${what}` : ''}`,
        },
      ];
      const withDecor = sim.decorDirty;
      const sender: EconomySave = {
        characterId: sim.characterId,
        economy: structuredClone(sim.eco),
        logs,
        withDecor,
      };
      sim.ecoDirty = false;
      sim.decorDirty = false;
      const recipient = to;
      sim.saveChain = sim.saveChain
        .then(async () => {
          await ctx.store.sendMail(
            {
              toCharacterId: recipient.id,
              fromCharacterId: sim.characterId,
              fromName: sim.name,
              text,
              itemId,
              quantity,
              gold,
            },
            sender,
          );
          this.notice(client, `${recipient.name}님에게 편지를 보냈어요. (-${cost}G)`, 'social');
          client.send(MESSAGE.mail, { sent: true } satisfies MailMessage);
          const on = ctx.social.online(recipient.id);
          if (on) {
            const { unread } = await ctx.store.countMail(recipient.id);
            on.send(MESSAGE.mailbox, { unread } satisfies MailboxMessage);
          }
        })
        .catch((err: unknown) => {
          // 저장이 안 됐으면 보낸 것도 없던 일로 (물건·골드를 돌려줌)
          console.error(`[mail] send ${sim.characterId} 실패`, err);
          const prev = sim.eco.inventory;
          if (itemId) sim.eco.inventory = addItem(sim.eco.inventory, itemId, quantity).inventory;
          sim.eco.gold += cost;
          sim.ecoDirty = true;
          if (withDecor) sim.decorDirty = true;
          this.sendUpdate(sim, {
            slots: this.changedSlots(prev, sim.eco.inventory),
            gold: true,
            collect: false,
          });
          this.notice(client, '편지를 보내지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
        });
      this.sendUpdate(sim, {
        slots: this.changedSlots(before, sim.eco.inventory),
        gold: true,
        collect: false,
      });
    }

    /** 편지에 든 물건·골드를 가방으로 */
    private async handleMailClaim(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<MailClaimMessage>;
      if (!sim || !isReq(m.req) || !Number.isInteger(m.id)) return;
      const id = m.id!;
      if (this.seen(sim, m.req) || !this.atMailbox(client) || ctx.mailClaims.has(id)) return;
      ctx.mailClaims.add(id);
      try {
        const mail = await ctx.store.getMail(id, sim.characterId);
        if (!mail || mail.claimedAt || !hasAttachment(mail))
          return this.notice(client, '받을 것이 없는 편지예요.', 'error');
        if (!this.sims.has(client.sessionId)) return;
        const before = sim.eco.inventory;
        if (mail.itemId && mail.quantity > 0) {
          const r = addItem(before, mail.itemId, mail.quantity);
          if (!r.ok) return this.notice(client, '가방에 자리가 없어요.', 'error');
          sim.eco.inventory = r.inventory;
        }
        sim.eco.gold += mail.gold;
        const what = describeAttachment(mail);
        const logs: GoldLogEntry[] = [
          {
            reason: 'mail',
            delta: mail.gold,
            balance: sim.eco.gold,
            detail: `${mail.fromName}의 편지: ${what}`,
          },
        ];
        const withDecor = sim.decorDirty;
        const receiver: EconomySave = {
          characterId: sim.characterId,
          economy: structuredClone(sim.eco),
          logs,
          withDecor,
        };
        sim.ecoDirty = false;
        sim.decorDirty = false;
        // 저장이 안 됐거나 이미 받은 편지면 가방에 넣은 것을 되돌림
        const undo = () => {
          const prev = sim.eco.inventory;
          if (mail.itemId && mail.quantity > 0)
            sim.eco.inventory = removeItem(sim.eco.inventory, mail.itemId, mail.quantity).inventory;
          sim.eco.gold -= mail.gold;
          sim.ecoDirty = true;
          if (withDecor) sim.decorDirty = true;
          this.sendUpdate(sim, {
            slots: this.changedSlots(prev, sim.eco.inventory),
            gold: true,
            collect: false,
          });
        };
        this.sendUpdate(sim, {
          slots: this.changedSlots(before, sim.eco.inventory),
          gold: true,
          collect: false,
        });
        sim.saveChain = sim.saveChain
          .then(async () => {
            if (!(await ctx.store.claimMail(id, sim.characterId, receiver))) {
              undo();
              return this.notice(client, '이미 받은 편지예요.', 'error');
            }
            this.notice(client, `${what}을(를) 받았어요.`, 'harvest');
            await this.sendMail(sim);
          })
          .catch((err: unknown) => {
            console.error(`[mail] claim ${sim.characterId} 실패`, err);
            undo();
            this.notice(client, '받지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
          });
        await sim.saveChain;
      } catch (err) {
        console.error('[mail] claim failed', err);
        this.notice(client, '받지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
      } finally {
        ctx.mailClaims.delete(id);
      }
    }

    private async handleMailDelete(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<MailDeleteMessage>;
      if (!sim || !Number.isInteger(m.id) || !this.atMailbox(client)) return;
      try {
        if (!(await ctx.store.deleteMail(m.id!, sim.characterId)))
          return this.notice(client, '받을 것이 남은 편지는 받은 뒤에 지울 수 있어요.', 'error');
        await this.sendMail(sim);
      } catch (err) {
        console.error('[mail] delete failed', err);
      }
    }

    // ── 운영자 도구 ──────────────────────────────────────

    /** 채팅창 운영자 명령 → 결과를 채팅창에 여러 줄로 */
    private async handleGm(client: Client, command: string) {
      const sim = this.sims.get(client.sessionId);
      const me = this.state.players.get(client.sessionId);
      if (!sim || !me) return;
      const result = await runGmCommand(ctx.adminService, command, {
        actor: { accountId: sim.accountId, name: sim.name, source: 'chat' },
        here: { map: mapId, ...(this.owner ? { owner: this.owner } : {}), x: me.x, y: me.y },
        devMode: ctx.devCommands,
      }).catch((err: unknown) => {
        console.error('[admin] 명령 실패', err);
        return { ok: false, lines: ['명령을 처리하지 못했어요.'] };
      });
      client.send(MESSAGE.gmReply, {
        lines: result.lines,
        kind: result.ok ? 'info' : 'error',
      } satisfies GmReplyMessage);
    }

    /** 운영자 서비스가 이 룸의 접속자에게 하는 일 (메모리 원본을 바꾸고 평소처럼 저장) */
    private adminApply(client: Client, op: LiveOp): LiveResult {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      if (!sim || !player) return { ok: false, reason: '방금 나갔어요. 다시 해 주세요.' };
      switch (op.kind) {
        case 'economy':
          return { ok: true, after: structuredClone(sim.eco) };
        case 'residentPoints': {
          const bonds = (sim.eco.residents ??= {});
          const bond = bonds[op.residentId] ?? emptyBond();
          const points = Math.max(0, Math.min(RESIDENT_MAX_POINTS, bond.points + op.delta));
          bonds[op.residentId] = { ...bond, points };
          void this.queueEconomySave(sim, []);
          this.sendResidents(sim);
          return { ok: true, before: { points: bond.points }, after: { points } };
        }
        case 'smeltFinish': {
          const jobs = sim.eco.smelting ?? [];
          if (jobs.length === 0) return { ok: false, reason: '화로가 비어 있어요.' };
          const today = clock.today();
          const before = jobs.map((j) => ({ ...j }));
          sim.eco.smelting = jobs.map((j) => ({ ...j, readyDay: Math.min(j.readyDay, today) }));
          this.collectSmelting(sim, today, true);
          void this.queueEconomySave(sim, []);
          this.sendSmelting(sim);
          return { ok: true, before, after: sim.eco.smelting };
        }
        case 'info': {
          const items = new Map<string, number>();
          for (const s of sim.eco.inventory)
            if (s) items.set(s.itemId, (items.get(s.itemId) ?? 0) + s.quantity);
          return {
            ok: true,
            info: {
              gold: sim.eco.gold,
              where: this.where(),
              map: mapId,
              x: player.x,
              y: player.y,
              energy: Math.round(player.energy),
              bagSize: sim.eco.bag.size,
              items: [...items].map(([itemId, quantity]) => ({ itemId, quantity })),
            },
          };
        }
        case 'gold': {
          const before = sim.eco.gold;
          if (before + op.delta < 0) return { ok: false, reason: `골드가 ${before}G뿐이에요.` };
          sim.eco.gold += op.delta;
          void this.queueEconomySave(sim, [
            { reason: 'admin', delta: op.delta, balance: sim.eco.gold, detail: op.detail },
          ]);
          this.sendUpdate(sim, { gold: true });
          this.notice(
            client,
            op.delta > 0
              ? `운영자가 ${op.delta}G를 줬어요.`
              : `운영자가 ${-op.delta}G를 가져갔어요.`,
            'harvest',
          );
          return { ok: true, before: { gold: before }, after: { gold: sim.eco.gold } };
        }
        case 'give': {
          const before = countItem(sim.eco.inventory, op.itemId);
          const r = addItem(sim.eco.inventory, op.itemId, op.quantity);
          if (!r.ok) return { ok: false, reason: '가방에 자리가 없어요.' };
          sim.eco.inventory = r.inventory;
          void this.queueEconomySave(sim, [
            { reason: 'admin', delta: 0, balance: sim.eco.gold, detail: op.detail },
          ]);
          this.sendUpdate(sim, { slots: r.changed });
          this.notice(
            client,
            `운영자가 ${itemById(op.itemId)?.name ?? op.itemId} ${op.quantity}개를 줬어요.`,
            'harvest',
          );
          return { ok: true, before: { count: before }, after: { count: before + op.quantity } };
        }
        case 'take': {
          const before = countItem(sim.eco.inventory, op.itemId);
          if (before < op.quantity)
            return {
              ok: false,
              reason: `${itemById(op.itemId)?.name ?? op.itemId}이(가) ${before}개뿐이에요.`,
            };
          const prev = sim.eco.inventory;
          sim.eco.inventory = removeItem(sim.eco.inventory, op.itemId, op.quantity).inventory;
          void this.queueEconomySave(sim, [
            { reason: 'admin', delta: 0, balance: sim.eco.gold, detail: op.detail },
          ]);
          this.sendUpdate(sim, {
            slots: sim.eco.inventory.map((s, i) => (s === prev[i] ? -1 : i)).filter((i) => i >= 0),
          });
          this.notice(
            client,
            `운영자가 ${itemById(op.itemId)?.name ?? op.itemId} ${op.quantity}개를 가져갔어요.`,
            'info',
          );
          return { ok: true, before: { count: before }, after: { count: before - op.quantity } };
        }
        case 'place': {
          if (boxBlocked(this.grid, op.x, op.y))
            return { ok: false, reason: '그 자리는 막혀 있어요.' };
          player.x = op.x;
          player.y = op.y;
          sim.queue.length = 0;
          this.notice(client, '운영자가 위치를 옮겼어요.', 'info');
          return { ok: true };
        }
        case 'travel':
          client.send(MESSAGE.adminMove, {
            map: op.map,
            ...(op.owner ? { owner: op.owner } : {}),
          } satisfies AdminMoveMessage);
          return { ok: true };
        case 'mute':
          sim.mutedUntil = op.until ?? 0;
          return { ok: true };
        case 'kick':
          this.notice(
            client,
            op.text ? `운영자가 접속을 끊었어요: ${op.text}` : '운영자가 접속을 끊었어요.',
            'error',
          );
          // 알림이 먼저 가도록 잠깐 뒤에 끊음 (끊길 때 진행은 저장됨)
          setTimeout(() => client.leave(op.code), 100);
          return { ok: true };
      }
    }

    /** 플레이테스트 의견: 보낸 곳·게임 시각·버전을 붙여 DB에 */
    private async handleFeedback(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const me = this.state.players.get(client.sessionId);
      const m = (msg ?? {}) as Partial<FeedbackMessage>;
      if (!sim || !me || typeof m.req !== 'string' || !isFeedbackKind(m.kind)) return;
      const text = cleanFeedback(m.text);
      if (!text) return this.notice(client, '내용을 적어 주세요.', 'error');
      if (this.seen(sim, m.req)) return;
      const why = ctx.feedback.check(sim.accountId, Date.now());
      if (why) return this.notice(client, why, 'error');
      try {
        await ctx.store.addFeedback({
          accountId: sim.accountId,
          characterName: sim.name,
          kind: m.kind,
          text,
          map: this.where(),
          tileX: Math.floor(me.x / TILE_SIZE),
          tileY: Math.floor(me.y / TILE_SIZE),
          gameTime: formatGameTime(clock.time()),
          appVersion: ctx.version,
          client: typeof m.client === 'string' ? m.client.slice(0, FEEDBACK_CLIENT_MAX) : undefined,
        });
        this.notice(client, '의견 고마워요! 잘 전달했어요.', 'social');
      } catch (err) {
        console.error('[feedback] save failed', err);
        this.notice(client, '의견을 저장하지 못했어요. 잠시 뒤에 다시 보내 주세요.', 'error');
      }
    }

    /**
     * 침대에서 자기 (sleep.ts): 밤에 내 집 침대 가까이에서. 기력 가득 + SLEEP_BONUS,
     * 내일 아침 회복을 미리 받은 것으로 (energyDay = 내일) → 하룻밤에 한 번
     */
    private handleSleep(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      const m = (msg ?? {}) as Partial<SleepMessage>;
      if (!sim || !player || !Number.isInteger(m.x) || !Number.isInteger(m.y)) return;
      const bed = this.decor.get(tileKey(m.x!, m.y!));
      const px = Math.floor(player.x / TILE_SIZE);
      const py = Math.floor(player.y / TILE_SIZE);
      const today = clock.today();
      const problem = sleepProblem({
        ownHouse: mapId === 'house' && sim.accountId === this.owner,
        nearBed: bed?.kind === 'bed' && decorDistance(px, py, bed) <= INTERACT_RANGE,
        hour: clock.time().hour,
        slept: sim.energyDay > today,
      });
      if (problem) return this.notice(client, problem, 'error');
      player.energy = player.energyMax + SLEEP_BONUS;
      sim.energyDay = today + 1;
      client.send(MESSAGE.sleep, { energy: player.energy } satisfies SleptMessage);
      this.notice(
        client,
        `푹 잤어요! 기력이 가득 차고 +${SLEEP_BONUS} 더 (내일 아침 회복을 미리 받았어요)`,
        'info',
      );
      // 위치·기력 바로 저장 (나갔다 들어와도 그대로)
      void this.saveAll();
    }

    // ── 집 구경 방명록 (houseVisit.ts) ─────────────────────

    private async guestbookMessage(): Promise<GuestbookMessage | null> {
      await this.farmReady;
      if (!this.ownerCharacterId) return null;
      const all = await ctx.store.listHouseGuests(this.ownerCharacterId);
      return {
        ownerName: this.state.ownerName,
        likes: countLikes(all),
        entries: guestbookView(all),
      };
    }

    private async sendGuestbook(client: Client) {
      const m = await this.guestbookMessage();
      if (m) client.send(MESSAGE.guestbook, m);
    }

    /** 바뀐 방명록을 집 안 모두에게 */
    private async broadcastGuestbook() {
      const m = await this.guestbookMessage();
      if (m) this.broadcast(MESSAGE.guestbook, m);
    }

    /** 손님이 ♥를 누르거나 한마디를 남김 (한 손님에 한 줄) */
    private async handleGuest(client: Client, msg: unknown, what: 'like' | 'note') {
      const sim = this.sims.get(client.sessionId);
      if (!sim) return;
      await this.farmReady;
      const problem = guestProblem({
        inHouse: mapId === 'house' && !!this.ownerCharacterId,
        isOwner: sim.accountId === this.owner,
      });
      if (problem) return this.notice(client, problem, 'error');
      if (await ctx.social.blocksAsync(this.ownerCharacterId!, sim.characterId))
        return this.notice(client, '이 집 방명록에는 남길 수 없어요.', 'error');
      const m = (msg ?? {}) as Partial<GuestLikeMessage & GuestNoteMessage>;
      let change: { liked?: boolean; note?: string; reply?: string };
      if (what === 'like') {
        if (typeof m.liked !== 'boolean') return;
        change = { liked: m.liked };
      } else {
        if (typeof m.text !== 'string') return;
        if (sim.mutedUntil > Date.now())
          return this.notice(client, '채팅 금지 중에는 방명록을 쓸 수 없어요.', 'error');
        const wait = ctx.guestNote.check(sim.accountId, Date.now());
        if (wait) return this.notice(client, wait, 'error');
        const note = cleanGuestNote(m.text);
        // 한마디를 고치면 예전 글에 단 답글은 지움
        const all = await ctx.store.listHouseGuests(this.ownerCharacterId!);
        const prev = all.find((e) => e.characterId === sim.characterId);
        change = prev?.reply ? { note, reply: replyAfter(prev, { note }) } : { note };
      }
      try {
        await ctx.store.saveHouseGuest(this.ownerCharacterId!, sim.characterId, change);
      } catch (err) {
        console.error('[house] 방명록 저장 실패', err);
        return this.notice(client, '방명록을 남기지 못했어요. 잠시 뒤 다시 해 주세요.', 'error');
      }
      await this.broadcastGuestbook();
      if (change.liked === false || change.note === '') return;
      this.notice(
        client,
        what === 'like' ? '♥를 남겼어요!' : '방명록에 한마디를 남겼어요!',
        'info',
      );
      // 주인에게 알림 (같은 손님은 1분에 한 번)
      const now = Date.now();
      if (now - (this.guestNoticeAt.get(sim.characterId) ?? 0) < GUEST_NOTICE_GAP_MS) return;
      this.guestNoticeAt.set(sim.characterId, now);
      ctx.social.notice(
        this.ownerCharacterId!,
        what === 'like'
          ? `${sim.name}님이 내 집에 ♥를 남겼어요.`
          : `${sim.name}님이 내 집 방명록에 한마디를 남겼어요.`,
      );
    }

    /** 집 주인이 손님 한마디에 답글 (빈 글 = 답글 지우기). 손님에게 알림 */
    private async handleGuestReply(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<GuestReplyMessage>;
      if (!sim || typeof m.characterId !== 'string' || typeof m.text !== 'string') return;
      await this.farmReady;
      if (!this.ownerCharacterId) return;
      const all = await ctx.store.listHouseGuests(this.ownerCharacterId);
      const entry = all.find((e) => e.characterId === m.characterId);
      const problem = replyProblem({
        isOwner: sim.accountId === this.owner,
        hasNote: !!entry?.note,
      });
      if (problem) return this.notice(client, problem, 'error');
      if (sim.mutedUntil > Date.now())
        return this.notice(client, '채팅 금지 중에는 방명록을 쓸 수 없어요.', 'error');
      const wait = ctx.guestNote.check(sim.accountId, Date.now());
      if (wait) return this.notice(client, wait, 'error');
      const reply = cleanGuestNote(m.text);
      try {
        await ctx.store.saveHouseGuest(this.ownerCharacterId, m.characterId, { reply });
      } catch (err) {
        console.error('[house] 방명록 답글 저장 실패', err);
        return this.notice(client, '답글을 달지 못했어요. 잠시 뒤 다시 해 주세요.', 'error');
      }
      await this.broadcastGuestbook();
      if (!reply) return;
      this.notice(client, `${entry!.name}님의 글에 답글을 달았어요!`, 'info');
      ctx.social.notice(m.characterId, `${sim.name}님이 내 방명록 글에 답글을 달았어요.`);
    }

    /** 집 주인이 방명록 한 줄 지우기 */
    private async handleGuestErase(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<GuestEraseMessage>;
      if (!sim || typeof m.characterId !== 'string') return;
      await this.farmReady;
      if (sim.accountId !== this.owner || !this.ownerCharacterId)
        return this.notice(client, '내 집 방명록만 지울 수 있어요.', 'error');
      await ctx.store.deleteHouseGuest(this.ownerCharacterId, m.characterId);
      await this.broadcastGuestbook();
    }

    private notice(client: Client, text: string, kind: NoticeMessage['kind']) {
      client.send(MESSAGE.notice, { text, kind } satisfies NoticeMessage);
    }

    // ── 소셜: 채팅·이모트·친구 ───────────────────────────

    /** 친구 목록에 보일 "있는 곳" */
    private where(): string {
      if (mapId === 'farm') return `${this.state.ownerName || '누군가'}의 농장`;
      if (mapId === 'house') return `${this.state.ownerName || '누군가'}의 집`;
      return MAP_NAMES[mapId];
    }

    private handleChat(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const me = this.state.players.get(client.sessionId);
      const m = (msg ?? {}) as Partial<ChatSendMessage>;
      if (!sim || !me || !isChatChannel(m.channel) || typeof m.text !== 'string') return;
      const text = filterBadWords(cleanChat(m.text.slice(0, 500)));
      if (!text) return;
      if (sim.mutedUntil > Date.now())
        return this.notice(
          client,
          `운영자가 채팅을 금지했어요. (${new Date(sim.mutedUntil).getFullYear() >= 9999 ? '영구' : `${new Date(sim.mutedUntil).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', timeStyle: 'short', dateStyle: 'short' })}까지`})`,
          'error',
        );
      const why = sim.chat.check(text, Date.now());
      if (why) return this.notice(client, why, 'error');

      if (m.channel === 'near') {
        // 화면 안에 있는 사람(나 포함)에게만. 말풍선은 session으로 찾아서 띄움
        const out: ChatMessage = {
          channel: 'near',
          from: sim.name,
          text,
          session: client.sessionId,
        };
        for (const [id, other] of this.sims) {
          const p = this.state.players.get(id);
          if (p && isNear(me, p) && !ctx.social.blocks(other.characterId, sim.characterId))
            other.client.send(MESSAGE.chat, out);
        }
      } else if (m.channel === 'all') {
        ctx.social.broadcastFrom(sim.characterId, MESSAGE.chat, {
          channel: 'all',
          from: sim.name,
          text,
        } satisfies ChatMessage);
      } else {
        const to =
          typeof m.to === 'string' ? ctx.social.byName(m.to.slice(0, NAME_MAX_LENGTH)) : undefined;
        if (!to) return this.notice(client, '그 사람은 지금 접속해 있지 않아요.', 'error');
        if (to.accountId === sim.accountId)
          return this.notice(client, '나에게는 귓속말할 수 없어요.', 'error');
        if (ctx.social.blocks(to.characterId, sim.characterId))
          return this.notice(client, '그 사람에게는 귓속말을 보낼 수 없어요.', 'error');
        to.send(MESSAGE.chat, { channel: 'whisper', from: sim.name, text } satisfies ChatMessage);
        client.send(MESSAGE.chat, {
          channel: 'whisper',
          from: sim.name,
          text,
          to: to.name,
        } satisfies ChatMessage);
      }
    }

    /** 도구를 휘두르는 동작을 근처 사람에게 (본인은 보낼 때 바로 그림) */
    private broadcastAct(client: Client, me: { x: number; y: number }) {
      const out: ActMessage = { session: client.sessionId };
      for (const [sid, other] of this.sims) {
        if (sid === client.sessionId) continue;
        const p = this.state.players.get(sid);
        if (p && isNear(me, p)) other.client.send(MESSAGE.act, out);
      }
    }

    private handleEmote(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const me = this.state.players.get(client.sessionId);
      const id = (msg as { id?: unknown } | null)?.id;
      if (!sim || !me || emoteIndex(id) < 0) return;
      const now = Date.now();
      if (now - sim.lastEmoteAt < EMOTE_COOLDOWN_MS) return;
      sim.lastEmoteAt = now;
      const out = { session: client.sessionId, id } as EmoteMessage;
      for (const [sid, other] of this.sims) {
        const p = this.state.players.get(sid);
        if (p && isNear(me, p)) other.client.send(MESSAGE.emote, out);
      }
    }

    private async handleFriendAdd(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const name = (msg as Partial<FriendAddMessage> | null)?.name;
      if (!sim || typeof name !== 'string') return;
      const trimmed = name.trim().slice(0, NAME_MAX_LENGTH);
      if (!trimmed) return;
      try {
        const target = await ctx.store.findCharacterByName(trimmed);
        if (!target) return this.notice(client, `'${trimmed}' 이름의 캐릭터가 없어요.`, 'error');
        if (target.id === sim.characterId)
          return this.notice(client, '나 자신은 추가할 수 없어요.', 'error');
        await ctx.store.addFriend(sim.characterId, target.id);
        this.notice(client, `${target.name}님을 친구로 추가했어요.`, 'social');
        ctx.social.notice(
          target.id,
          `${sim.name}님이 나를 친구로 추가했어요. 이제 ${sim.name}님의 농장에 놀러 갈 수 있어요.`,
        );
        await Promise.all([
          ctx.social.pushFriends(sim.characterId),
          ctx.social.pushFriends(target.id),
        ]);
      } catch (err) {
        console.error('[social] 친구 추가 실패', err);
        this.notice(client, '친구를 추가하지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
      }
    }

    private async handleFriendRemove(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const id = (msg as Partial<FriendRemoveMessage> | null)?.characterId;
      if (!sim || typeof id !== 'string' || id.length > 64) return;
      try {
        await ctx.store.removeFriend(sim.characterId, id);
        await Promise.all([ctx.social.pushFriends(sim.characterId), ctx.social.pushFriends(id)]);
      } catch (err) {
        console.error('[social] 친구 삭제 실패', err);
      }
    }

    // ── 소셜: 거래·선물 ──────────────────────────────────

    /** 같은 맵에서 TRADE_RANGE칸 안 */
    private closeEnough(a: string, b: string): boolean {
      const pa = this.state.players.get(a);
      const pb = this.state.players.get(b);
      if (!pa || !pb) return false;
      const dx = Math.abs(Math.floor(pa.x / TILE_SIZE) - Math.floor(pb.x / TILE_SIZE));
      const dy = Math.abs(Math.floor(pa.y / TILE_SIZE) - Math.floor(pb.y / TILE_SIZE));
      return Math.max(dx, dy) <= TRADE_RANGE;
    }

    private handleTradeRequest(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const target = (msg as Partial<TradeRequestMessage> | null)?.target;
      if (!sim || typeof target !== 'string') return;
      const other = this.sims.get(target);
      if (!other || target === client.sessionId)
        return this.notice(client, '거래할 사람이 없어요.', 'error');
      if (ctx.social.blocks(other.characterId, sim.characterId))
        return this.notice(client, '그 사람과는 거래할 수 없어요.', 'error');
      if (this.trades.has(client.sessionId))
        return this.notice(client, '이미 거래 중이에요.', 'error');
      if (this.trades.has(target))
        return this.notice(client, `${other.name}님은 다른 사람과 거래 중이에요.`, 'error');
      if (!this.closeEnough(client.sessionId, target))
        return this.notice(client, `${TRADE_RANGE}칸 안으로 다가가서 신청하세요.`, 'error');
      this.invites.set(`${client.sessionId}>${target}`, Date.now() + TRADE_INVITE_MS);
      other.client.send(MESSAGE.tradeInvite, { from: client.sessionId, name: sim.name });
      this.notice(client, `${other.name}님에게 거래를 신청했어요.`, 'social');
    }

    private handleTradeAnswer(client: Client, msg: unknown) {
      const m = (msg ?? {}) as Partial<TradeAnswerMessage>;
      if (typeof m.from !== 'string') return;
      const key = `${m.from}>${client.sessionId}`;
      const expires = this.invites.get(key);
      this.invites.delete(key);
      const me = this.sims.get(client.sessionId);
      const from = this.sims.get(m.from);
      if (!me || !from || !expires || expires < Date.now())
        return this.notice(client, '거래 신청이 사라졌어요.', 'error');
      if (!m.accept) return this.notice(from.client, `${me.name}님이 거래를 거절했어요.`, 'social');
      if (this.trades.has(m.from) || this.trades.has(client.sessionId))
        return this.notice(client, '이미 거래 중이에요.', 'error');
      if (!this.closeEnough(m.from, client.sessionId))
        return this.notice(client, '너무 멀어서 거래를 시작할 수 없어요.', 'error');
      const trade: Trade = {
        a: m.from,
        b: client.sessionId,
        offers: { [m.from]: emptyOffer(), [client.sessionId]: emptyOffer() },
        confirmed: { [m.from]: false, [client.sessionId]: false },
      };
      this.trades.set(trade.a, trade);
      this.trades.set(trade.b, trade);
      this.sendTrade(trade);
    }

    private handleTradeOffer(client: Client, msg: unknown) {
      const trade = this.trades.get(client.sessionId);
      const sim = this.sims.get(client.sessionId);
      if (!trade || !sim) return;
      if (!validOffer(msg)) return this.notice(client, '올릴 수 없는 내용이에요.', 'error');
      const offer: TradeOffer = {
        items: msg.items.map(({ itemId, quantity }) => ({ itemId, quantity })),
        gold: msg.gold,
      };
      const short = canAfford(sim.eco.inventory, sim.eco.gold, offer);
      if (short) {
        this.notice(client, short, 'error');
        return this.sendTrade(trade);
      }
      trade.offers[client.sessionId] = offer;
      this.resetConfirms(trade);
    }

    private handleTradeConfirm(client: Client) {
      const trade = this.trades.get(client.sessionId);
      if (!trade) return;
      trade.confirmed[client.sessionId] = true;
      if (!trade.confirmed[trade.a] || !trade.confirmed[trade.b]) return this.sendTrade(trade);

      // 양쪽 다 확인 → 서버가 지금 가진 것으로 다시 확인하고 한 번에 교환
      const a = this.sims.get(trade.a);
      const b = this.sims.get(trade.b);
      if (!a || !b)
        return this.closeTrade(client.sessionId, '상대가 자리를 떠나서 거래가 취소됐어요.');
      const offerA = trade.offers[trade.a]!;
      const offerB = trade.offers[trade.b]!;
      const r = exchange(
        { inventory: a.eco.inventory, gold: a.eco.gold },
        offerA,
        { inventory: b.eco.inventory, gold: b.eco.gold },
        offerB,
      );
      if (!r.ok) {
        for (const s of [a, b]) this.notice(s.client, `거래 실패: ${r.reason}`, 'error');
        trade.confirmed[trade.a] = false;
        trade.confirmed[trade.b] = false;
        return this.sendTrade(trade);
      }
      // 먼저 거래를 닫고(확인 풀기 훅이 다시 안 돌게) 적용
      this.trades.delete(trade.a);
      this.trades.delete(trade.b);
      const goldA = a.eco.gold;
      const goldB = b.eco.gold;
      a.eco.inventory = r.a.inventory;
      a.eco.gold = r.a.gold;
      b.eco.inventory = r.b.inventory;
      b.eco.gold = r.b.gold;
      const detail = (gave: TradeOffer, got: TradeOffer, partner: Sim) =>
        `${partner.name}와 거래: 줌 ${describeOffer(gave)} / 받음 ${describeOffer(got)}`.slice(
          0,
          190,
        );
      void this.queueEconomies([
        [
          a,
          [
            {
              reason: 'trade',
              delta: a.eco.gold - goldA,
              balance: a.eco.gold,
              detail: detail(offerA, offerB, b),
            },
          ],
        ],
        [
          b,
          [
            {
              reason: 'trade',
              delta: b.eco.gold - goldB,
              balance: b.eco.gold,
              detail: detail(offerB, offerA, a),
            },
          ],
        ],
      ]);
      this.sendUpdate(a, { slots: r.changedA, gold: true, collect: false });
      this.sendUpdate(b, { slots: r.changedB, gold: true, collect: false });
      const closed = { done: true, reason: '거래 완료!' } satisfies TradeClosedMessage;
      a.client.send(MESSAGE.tradeClosed, closed);
      b.client.send(MESSAGE.tradeClosed, closed);
      this.notice(a.client, `${b.name}님과 거래했어요. 받음: ${describeOffer(offerB)}`, 'social');
      this.notice(b.client, `${a.name}님과 거래했어요. 받음: ${describeOffer(offerA)}`, 'social');
    }

    /** 거래 내용이 바뀜 → 양쪽 확인 풀기 */
    private resetConfirms(trade: Trade) {
      trade.confirmed[trade.a] = false;
      trade.confirmed[trade.b] = false;
      this.sendTrade(trade);
    }

    private sendTrade(trade: Trade) {
      for (const [me, them] of [
        [trade.a, trade.b],
        [trade.b, trade.a],
      ] as const) {
        const sim = this.sims.get(me);
        if (!sim) continue;
        sim.client.send(MESSAGE.tradeState, {
          partner: this.sims.get(them)?.name ?? '',
          mine: trade.offers[me]!,
          theirs: trade.offers[them]!,
          myConfirm: trade.confirmed[me]!,
          theirConfirm: trade.confirmed[them]!,
        } satisfies TradeStateMessage);
      }
    }

    /** 거래 끝내기 (아무것도 교환하지 않음). reason은 상대에게 보여 줄 말 */
    private closeTrade(sessionId: string, reason: string) {
      const trade = this.trades.get(sessionId);
      if (!trade) return;
      this.trades.delete(trade.a);
      this.trades.delete(trade.b);
      for (const id of [trade.a, trade.b]) {
        const msg: TradeClosedMessage = {
          done: false,
          reason: id === sessionId ? '거래를 그만뒀어요.' : reason,
        };
        this.sims.get(id)?.client.send(MESSAGE.tradeClosed, msg);
      }
    }

    private handleGift(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<GiftMessage>;
      if (
        !sim ||
        !isReq(m.req) ||
        typeof m.target !== 'string' ||
        !isSlotIndex(m.slot) ||
        !isQty(m.quantity)
      )
        return;
      if (this.seen(sim, m.req)) return;
      const to = this.sims.get(m.target);
      if (!to || m.target === client.sessionId)
        return this.notice(client, '선물할 사람이 없어요.', 'error');
      if (ctx.social.blocks(to.characterId, sim.characterId))
        return this.notice(client, '그 사람에게는 선물할 수 없어요.', 'error');
      if (!this.closeEnough(client.sessionId, m.target))
        return this.notice(client, `${TRADE_RANGE}칸 안으로 다가가서 주세요.`, 'error');
      const slot = sim.eco.inventory[m.slot];
      const item = itemById(slot?.itemId);
      if (!slot || !item) return this.notice(client, '선물할 물건을 골라 주세요.', 'error');
      if (item.kind === 'tool') return this.notice(client, '도구는 선물할 수 없어요.', 'error');
      if (item.bound) return this.notice(client, '남에게 줄 수 없는 물건이에요.', 'error');
      if (slot.quantity < m.quantity) return this.notice(client, '개수가 모자라요.', 'error');
      const gift: TradeOffer = { items: [{ itemId: item.id, quantity: m.quantity }], gold: 0 };
      const r = exchange(
        { inventory: sim.eco.inventory, gold: sim.eco.gold },
        gift,
        { inventory: to.eco.inventory, gold: to.eco.gold },
        emptyOffer(),
      );
      if (!r.ok) {
        return this.notice(
          client,
          r.who === 'b' ? `${to.name}님의 가방에 자리가 없어요.` : r.reason,
          'error',
        );
      }
      sim.eco.inventory = r.a.inventory;
      to.eco.inventory = r.b.inventory;
      const what = describeOffer(gift);
      void this.queueEconomies([
        [
          sim,
          [
            {
              reason: 'gift',
              delta: 0,
              balance: sim.eco.gold,
              detail: `${to.name}에게 선물: ${what}`,
            },
          ],
        ],
        [
          to,
          [
            {
              reason: 'gift',
              delta: 0,
              balance: to.eco.gold,
              detail: `${sim.name}의 선물: ${what}`,
            },
          ],
        ],
      ]);
      this.sendUpdate(sim, { slots: r.changedA, collect: false });
      this.sendUpdate(to, { slots: r.changedB, collect: false });
      this.notice(client, `${to.name}님에게 ${what}을(를) 선물했어요.`, 'social');
      this.notice(to.client, `${sim.name}님이 ${what}을(를) 선물했어요!`, 'social');
    }

    // ── 채집·숙련도 ──────────────────────────────────────

    /** 기력 최대치: 150, 꽃밭 의뢰 달성 후 +10 */
    private energyMax() {
      return ENERGY_MAX + (ctx.board.isUnlocked('flowers') ? 10 : 0);
    }

    /**
     * 채집 지점에서 채집. 플레이어마다 따로 기억하므로 서로 뺏지 않음.
     * 나무·바위는 도끼·곡괭이로 여러 번 (한 번에 기력 2), 다 치면 아이템과 채집 XP.
     */
    private handleGather(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      const m = (msg ?? {}) as Partial<GatherMessage>;
      if (!sim || !player || typeof m.pointId !== 'string' || !isSlotIndex(m.slot)) return;
      const point = this.info.gather.find((p) => p.id === m.pointId);
      const kind = gatherKind(point?.kind);
      if (!point || !kind) return;

      const now = Date.now();
      if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
      sim.lastToolAt = now;
      const px = Math.floor(player.x / TILE_SIZE);
      const py = Math.floor(player.y / TILE_SIZE);
      if (Math.max(Math.abs(px - point.tileX), Math.abs(py - point.tileY)) > INTERACT_RANGE)
        return this.notice(client, '너무 멀어요. 가까이 가서 채집하세요.', 'error');
      this.broadcastAct(client, player);

      this.checkDay();
      const today = this.state.day;
      const key = gatherKey(mapId, point.id);
      if ((sim.eco.gathered[key] ?? -1) >= today)
        return this.notice(client, '오늘은 이미 채집했어요. 내일 아침 6시에 다시 생겨요.', 'error');
      const season = clock.time().season;
      if (!gatherAvailableIn(kind, season))
        return this.notice(client, `지금 계절에는 ${kind.name}에서 얻을 게 없어요.`, 'error');

      let need = 1;
      if (kind.tool) {
        const item = itemById(sim.eco.inventory[m.slot]?.itemId);
        if (item?.gatherTool !== kind.tool) return this.needTool(sim, kind.tool);
        if (player.energy < GATHER_ENERGY)
          return this.notice(client, '기력이 없어요. 내일 아침이면 회복돼요.', 'error');
        player.energy -= GATHER_ENERGY;
        const hits = (sim.hits.get(key) ?? 0) + 1;
        // 구리 도끼·곡괭이는 덜 쳐도 됨
        need = Math.max(1, kind.hits - (item.power ?? 0));
        if (hits < need) {
          sim.hits.set(key, hits);
          client.send(MESSAGE.gatherHit, { pointId: point.id, hits, need });
          return;
        }
      }

      const r = rollGather(kind, season, sim.eco.skills, ctx.rand);
      if (!r) return;
      const added = addItem(sim.eco.inventory, r.itemId, r.quantity);
      if (!added.ok) {
        // 마지막 한 번은 남겨 둠 (자리를 비우고 다시 치면 바로 얻음)
        if (kind.tool) sim.hits.set(key, need - 1);
        return this.notice(client, '가방이 가득 찼어요. 자리를 비우고 다시 채집하세요.', 'error');
      }
      sim.hits.delete(key);
      sim.eco.inventory = added.inventory;
      // 오늘 것만 남김 (지난 날 기록은 이미 다시 생겼으니 필요 없음)
      sim.eco.gathered = Object.fromEntries(
        Object.entries(sim.eco.gathered).filter(([, day]) => day >= today),
      );
      sim.eco.gathered[key] = today;
      this.gainXp(sim, 'foraging', r.xp, false);
      // 행운 굴림: 낮은 확률로 이 맵의 희귀·진귀템, 극악의 확률로 전설템 (rarity.ts)
      const lucky = this.grantLuck(sim, 'normal', 'foraging');
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: [...added.changed, ...lucky] });
      client.send(MESSAGE.gathered, {
        reset: false,
        pointIds: [point.id],
      } satisfies GatheredMessage);
      const name = itemById(r.itemId)?.name ?? r.itemId;
      const bonus = r.doubled ? ' (숙련도 덕분에 2배!)' : r.rare ? ' (희귀!)' : '';
      this.notice(client, `+${r.quantity} ${name}${bonus}`, 'harvest');
    }

    // ── 함께 채집 (shared/src/spawns.ts) ────────────────────

    private spawnTaken() {
      const out: { x: number; y: number }[] = [];
      this.state.spawns.forEach((s) => out.push({ x: s.x, y: s.y }));
      return out;
    }

    /** 반짝이는 자리(item = 기본 보상 아이템)·땅 파기 자리(item 없음) 하나를 빈 곳에 */
    private spawnRare(kind: 'rare' | 'dig') {
      const ok = kind === 'rare' ? RARE_SPAWNS[mapId] : DIG_SPOTS[mapId];
      const spot = ok && pickSpot(mapId, this.spawnTaken(), ctx.rand);
      if (!spot) return false;
      const s = new Spawn();
      s.kind = kind;
      s.item = kind === 'rare' ? RARE_SPAWNS[mapId]!.base.itemId : '';
      s.x = spot.x;
      s.y = spot.y;
      s.hp = 0;
      s.maxHp = 0;
      const id = `${kind === 'rare' ? 'r' : 'd'}${++this.spawnSeq}`;
      this.state.spawns.set(id, s);
      this.rares.set(id, { kind, firstPickAt: null, pickedBy: new Set() });
      return true;
    }

    /** 친해지기 동물 하나 (item = 동물 id). 주민은 지금 시간대의 일과 자리에서 시작 */
    private spawnCritter(critterId: string, kind: 'critter' | 'resident' = 'critter') {
      const spot =
        (kind === 'resident' && this.residentTarget(critterId)) ||
        pickSpot(mapId, this.spawnTaken(), ctx.rand);
      if (!spot) return;
      const s = new Spawn();
      s.kind = kind;
      s.item = critterId;
      s.x = spot.x;
      s.y = spot.y;
      s.hp = 0;
      s.maxHp = 0;
      const id = `c${++this.spawnSeq}`;
      this.state.spawns.set(id, s);
      this.critterHomes.set(id, spot);
    }

    /** 주민이 지금 가야 할 칸 (일과 자리에 가장 가까운 지나갈 수 있는 칸) */
    private residentTarget(residentId: string): { x: number; y: number } | undefined {
      const anchor = residentAnchor(residentId, clock.time().hour, this.state.weather as Weather);
      if (!anchor) return undefined;
      const k = `${anchor.x},${anchor.y}`;
      let spot = this.anchorSpots.get(k);
      if (!spot) {
        // 등장 칸은 모두 걸어서 닿음 (shared 테스트로 고정)
        spot = nearestSpot(spawnSpots(mapId), anchor);
        if (!spot) return undefined;
        this.anchorSpots.set(k, spot);
      }
      return spot;
    }

    /** 이 칸까지 걸음 수 (플레이어가 걸을 수 있는 칸 위로, 자리마다 한 번만 계산) */
    private fieldTo(target: { x: number; y: number }) {
      const k = `${target.x},${target.y}`;
      let f = this.fields.get(k);
      if (!f) this.fields.set(k, (f = distanceField(walkableTiles(mapId), target)));
      return f;
    }

    /**
     * 동물이 한 칸씩 돌아다님 (처음 자리 근처, 지나갈 수 있는 칸만).
     * 주민은 일과 자리가 멀면 그쪽으로 한 칸씩 걸어가고(1초에 한 칸), 가까우면 그 자리 근처를 돌아다님
     */
    private wanderCritters() {
      const ok = (this.walkable ??= new Set(spawnSpots(mapId).map((p) => `${p.x},${p.y}`)));
      for (const [id, start] of this.critterHomes) {
        const s = this.state.spawns.get(id);
        if (!s) continue;
        const taken = new Set<string>();
        this.state.spawns.forEach((o, oid) => {
          if (oid !== id) taken.add(`${o.x},${o.y}`);
        });
        const blocked = (x: number, y: number) => !ok.has(`${x},${y}`) || taken.has(`${x},${y}`);
        let home = start;
        const target = s.kind === 'resident' ? this.residentTarget(s.item) : undefined;
        if (target) {
          home = target;
          if (Math.abs(s.x - target.x) + Math.abs(s.y - target.y) > WANDER_RADIUS) {
            // 걸어갈 때는 벽만 피함 (다른 주민·반짝이는 자리가 길목에 있어도 지나감, 멈춰 버리지 않게)
            const next = stepToward({ x: s.x, y: s.y }, this.fieldTo(target), () => false);
            s.x = next.x;
            s.y = next.y;
            continue;
          }
        }
        const next = wanderStep({ x: s.x, y: s.y }, home, ctx.rand, blocked);
        if (next.x !== s.x || next.y !== s.y) {
          s.x = next.x;
          s.y = next.y;
        }
      }
    }

    /** 큰 나무 등 (오늘 것): 새 자리, 체력 가득 */
    private spawnGiant() {
      const def = GIANTS[mapId];
      if (!def) return;
      if (this.giant) this.state.spawns.delete(this.giant.id);
      const spot = pickSpot(mapId, this.spawnTaken(), ctx.rand);
      if (!spot) return;
      const s = new Spawn();
      s.kind = 'giant';
      s.item = def.id;
      s.x = spot.x;
      s.y = spot.y;
      s.hp = def.hp;
      s.maxHp = def.hp;
      const id = `g${++this.spawnSeq}`;
      this.state.spawns.set(id, s);
      this.giant = { id, hp: def.hp, hitBy: new Set(), down: false };
    }

    /** 1초마다: 날짜 확인, 남은 시간이 지난 희귀 채집물 치우기·다시 놓기, 큰 나무 회복 */
    private updateSpawns() {
      this.checkDay();
      this.wanderCritters();
      const now = Date.now();
      for (const [id, r] of this.rares) {
        if (r.firstPickAt === null || now - r.firstPickAt < RARE_LINGER_MS) continue;
        this.rares.delete(id);
        this.state.spawns.delete(id);
        const [lo, hi] = RARE_RESPAWN_MS;
        this.rareRespawns.push({ at: now + lo + Math.floor(ctx.rand() * (hi - lo)), kind: r.kind });
      }
      const due = this.rareRespawns.filter((r) => r.at <= now);
      this.rareRespawns = this.rareRespawns.filter((r) => r.at > now);
      for (const r of due)
        if (!this.spawnRare(r.kind)) this.rareRespawns.push({ at: now + 30_000, kind: r.kind });
      const g = this.giant;
      const def = GIANTS[mapId];
      if (g && def && !g.down && g.hp < def.hp) {
        g.hp = giantRegen(g.hp, def, 1);
        const s = this.state.spawns.get(g.id);
        if (s) s.hp = Math.ceil(g.hp);
      }
    }

    private handleSpawnHit(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      const m = (msg ?? {}) as Partial<SpawnHitMessage>;
      if (!sim || !player || typeof m.id !== 'string' || !isSlotIndex(m.slot)) return;
      const spawn = this.state.spawns.get(m.id);
      if (!spawn) return this.notice(client, '벌써 사라졌어요.', 'error');
      const now = Date.now();
      if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
      const px = Math.floor(player.x / TILE_SIZE);
      const py = Math.floor(player.y / TILE_SIZE);
      // 동물은 움직이므로 한 칸 더 (화면에 보이는 자리와 조금 어긋날 수 있음)
      const reach =
        INTERACT_RANGE + (spawn.kind === 'critter' || spawn.kind === 'resident' ? 1 : 0);
      if (Math.max(Math.abs(px - spawn.x), Math.abs(py - spawn.y)) > reach)
        return this.notice(client, '너무 멀어요. 가까이 가세요.', 'error');
      sim.lastToolAt = now;
      this.broadcastAct(client, player);
      if (spawn.kind === 'rare') this.pickRare(sim, m.id, spawn);
      else if (spawn.kind === 'dig') this.dig(sim, player, m.slot, m.id);
      else if (spawn.kind === 'critter') this.feedCritter(sim, m.slot, m.id, spawn);
      else if (spawn.kind === 'resident') this.talkResident(sim, m.id, spawn);
      else this.hitGiant(sim, player, m.slot, m.id);
    }

    /** 반짝이는 자리: 한 사람이 한 번씩 (기본 보상 + 사람마다 행운 굴림), 처음 주우면 2분 뒤 사라짐 */
    private pickRare(sim: Sim, id: string, spawn: Spawn) {
      const rec = this.rares.get(id);
      const def = RARE_SPAWNS[mapId];
      if (!rec || !def) return;
      if (rec.pickedBy.has(sim.characterId))
        return this.notice(
          sim.client,
          '이미 주웠어요. 다른 사람도 주울 수 있게 남겨 둘게요.',
          'error',
        );
      const added = addItem(sim.eco.inventory, def.base.itemId, def.base.quantity);
      if (!added.ok)
        return this.notice(sim.client, '가방이 가득 찼어요. 자리를 비우고 다시 주우세요.', 'error');
      sim.eco.inventory = added.inventory;
      rec.pickedBy.add(sim.characterId);
      if (rec.firstPickAt === null) {
        rec.firstPickAt = Date.now();
        for (const [sid, other] of this.sims)
          if (sid !== sim.client.sessionId)
            this.notice(
              other.client,
              `${sim.name}님이 반짝이는 자리를 찾았어요! 2분 동안 근처에서 함께 주울 수 있어요. (희귀템은 운!)`,
              'social',
            );
      }
      this.gainXp(sim, 'foraging', RARE_XP, false);
      const name = itemById(def.base.itemId)?.name ?? def.base.itemId;
      this.notice(sim.client, `반짝이는 자리: +${def.base.quantity} ${name}`, 'harvest');
      const lucky = this.grantLuck(sim, 'sparkle', 'foraging');
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: [...added.changed, ...lucky] });
      sim.client.send(MESSAGE.spawnPicked, { id } satisfies SpawnPickedMessage);
      void spawn;
    }

    // ── 주민 부탁 (shared/src/requests.ts) ──────────────

    /**
     * 오늘의 부탁과 진행. 실제 하루(매일 오전 6시, 한국 시간)마다 새로 정해서 저장
     * (그날 처음 볼 때의 게임 계절로 고르고, 하루 동안은 그대로)
     */
    private todayRequests(sim: Sim) {
      const day = requestDay(Date.now());
      if (sim.eco.requests?.day !== day) {
        sim.eco.requests = {
          day,
          list: dailyRequests(sim.characterId, day, clock.time().season),
          done: [],
        };
        sim.ecoDirty = true;
      }
      return { day, list: sim.eco.requests.list, progress: sim.eco.requests };
    }

    private sendRequests(sim: Sim) {
      const { day, list, progress } = this.todayRequests(sim);
      sim.client.send(MESSAGE.requests, {
        day,
        resetsAt: nextRequestReset(Date.now()),
        list: list.map((r, i) => ({
          itemId: r.itemId,
          quantity: r.quantity,
          reward: r.reward,
          from: r.from,
          skill: r.skill,
          done: progress.done.includes(i),
        })),
        bonus: REQUEST_BONUS_GOLD,
      } satisfies RequestsMessage);
    }

    /** 게시판에서 부탁 들어주기: 가방에서 개수만큼 내고 골드·XP, 3개 다 하면 보너스 */
    private handleRequestTurnIn(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<RequestTurnInMessage>;
      if (!sim || !isReq(m.req) || !Number.isInteger(m.index)) return;
      if (this.seen(sim, m.req)) return;
      if (!this.near(client, 'npc_board'))
        return this.notice(client, '마을 게시판 앞에서 들어줄 수 있어요.', 'error');
      const { day, list, progress } = this.todayRequests(sim);
      // 오전 6시가 지나 목록이 바뀌었으면 거절하고 새 목록을 보여 줌 (엉뚱한 부탁을 들어주지 않게)
      if (m.day !== day) {
        this.notice(client, '새 부탁이 왔어요. 목록을 다시 확인해 주세요.', 'info');
        return this.sendRequests(sim);
      }
      const r = list[m.index!];
      if (!r) return;
      if (progress.done.includes(m.index!))
        return this.notice(client, '오늘은 이미 들어준 부탁이에요.', 'info');
      const name = itemById(r.itemId)?.name ?? r.itemId;
      const have = countItem(sim.eco.inventory, r.itemId);
      if (have < r.quantity)
        return this.notice(
          client,
          `${name}이(가) ${r.quantity}개 필요해요. (가방에 ${have}개)`,
          'error',
        );
      const before = sim.eco.inventory;
      sim.eco.inventory = removeItem(sim.eco.inventory, r.itemId, r.quantity).inventory;
      progress.done.push(m.index!);
      sim.eco.gold += r.reward;
      const logs: GoldLogEntry[] = [
        {
          reason: 'request',
          delta: r.reward,
          balance: sim.eco.gold,
          detail: `${r.from}: ${name} ×${r.quantity}`,
        },
      ];
      this.gainXp(sim, r.skill, REQUEST_XP, false);
      this.notice(client, `${r.from}: 고마워요! +${r.reward}G`, 'harvest');
      const friend = residentOfKind(r.kind);
      if (friend) this.addResidentPoints(sim, friend.id, REQUEST_POINTS);
      if (progress.done.length >= list.length) {
        sim.eco.gold += REQUEST_BONUS_GOLD;
        logs.push({
          reason: 'request',
          delta: REQUEST_BONUS_GOLD,
          balance: sim.eco.gold,
          detail: '오늘의 부탁 모두',
        });
        this.notice(
          client,
          `오늘의 부탁을 모두 들어줬어요! 보너스 +${REQUEST_BONUS_GOLD}G`,
          'town',
        );
      }
      void this.queueEconomySave(sim, logs);
      this.sendUpdate(sim, {
        slots: this.changedSlots(before, sim.eco.inventory),
        gold: true,
        collect: false,
      });
      this.sendRequests(sim);
    }

    // ── 마을 축제 (shared/src/festival.ts) ──────────────

    /** 게시판에서 출품: 주제에 맞는 물건 하나 (점수 = 판매가). 더 좋은 것으로만 바꿀 수 있음 */
    private async handleFestivalEnter(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<FestivalEnterMessage>;
      if (!sim || !isReq(m.req) || !isSlotIndex(m.slot)) return;
      if (this.seen(sim, m.req)) return;
      if (!this.near(client, 'npc_board'))
        return this.notice(client, '마을 게시판 앞에서 출품할 수 있어요.', 'error');
      await ctx.festival.ready;
      const f = ctx.festival.active();
      if (!f) return this.notice(client, '지금은 축제 기간이 아니에요.', 'error');
      const s = sim.eco.inventory[m.slot!];
      if (!s) return;
      const score = festivalScore(s.itemId, f.theme);
      if (score <= 0) return this.notice(client, '이번 축제 주제에 맞지 않는 물건이에요.', 'error');
      const itemId = s.itemId;
      const r = await ctx.festival.enter({
        characterId: sim.characterId,
        name: sim.name,
        itemId,
        score,
      });
      if (!r.ok) return this.notice(client, r.reason, 'error');
      // 출품이 저장된 뒤 가방에서 하나 뺌 (그 사이 칸이 바뀌었으면 같은 아이템을 아무 칸에서)
      const slotNow = sim.eco.inventory[m.slot!]?.itemId === itemId ? m.slot! : -1;
      const before = sim.eco.inventory;
      sim.eco.inventory =
        slotNow >= 0
          ? removeAt(sim.eco.inventory, slotNow, 1).inventory
          : removeItem(sim.eco.inventory, itemId, 1).inventory;
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: this.changedSlots(before, sim.eco.inventory), collect: false });
      this.notice(
        client,
        `${itemById(itemId)?.name ?? itemId}을(를) 출품했어요! ${score}점, 지금 ${r.rank}등`,
        'town',
      );
      client.send(
        MESSAGE.festival,
        ctx.festival.message(sim.characterId) satisfies FestivalMessage,
      );
    }

    // ── 주민과 친해지기 (shared/src/residents.ts) ──────────

    private sendResidents(sim: Sim) {
      sim.client.send(MESSAGE.residents, {
        bonds: { ...(sim.eco.residents ?? {}) },
        day: requestDay(Date.now()),
      } satisfies ResidentsMessage);
    }

    /** 친밀도를 더하고, 하트가 오르면 알림 (선물은 다음에 말을 걸 때) */
    private addResidentPoints(sim: Sim, residentId: string, n: number) {
      const def = residentById(residentId);
      if (!def) return;
      const bonds = (sim.eco.residents ??= {});
      const before = residentHearts(bonds[residentId]?.points ?? 0);
      bonds[residentId] = addPoints(bonds[residentId], n);
      const after = residentHearts(bonds[residentId].points);
      sim.ecoDirty = true;
      if (after > before)
        this.notice(
          sim.client,
          `${def.name}와 더 친해졌어요! ${'♥'.repeat(after)} — 말을 걸면 선물이 있대요`,
          'town',
        );
      this.sendResidents(sim);
    }

    /** 주민이 오늘 이야기할 거리 (residentTalk.ts) */
    private talkContext(sim: Sim, kind: RequestKind, day: number): TalkContext {
      const p = sim.eco.requests;
      const helpedToday = !!p && p.day === day && p.done.some((i) => p.list[i]?.kind === kind);
      return {
        helpedToday,
        festivalActive: !!ctx.festival.active(),
        projectName: ctx.board.active()?.name,
        sameField: titleOf(sim.eco.skills) === SKILL_TITLES[SKILL_OF[kind]],
      };
    }

    /** 고르기 대화 대답: 친밀도 +15(마음에 드는 대답) 또는 +5, 주민이 대답에 맞는 말 */
    private handleResidentChoice(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<ResidentChoiceMessage>;
      if (!sim || typeof m.residentId !== 'string' || typeof m.heart !== 'number') return;
      if (typeof m.choice !== 'number' || !Number.isInteger(m.choice)) return;
      const def = residentById(m.residentId);
      if (!def) return;
      const bonds = (sim.eco.residents ??= {});
      const pending = pendingChat(def.id, bonds[def.id]);
      // 지금 열린 대화(가장 낮은 하트)만, 한 번만
      if (!pending || pending.heart !== m.heart) return;
      const option = pending.chat.options[m.choice];
      if (!option) return;
      const bond = bonds[def.id]!;
      bonds[def.id] = { ...bond, chats: [...(bond.chats ?? []), pending.heart] };
      this.addResidentPoints(sim, def.id, option.points);
      sim.ecoDirty = true;
      void this.queueEconomySave(sim, []);
      let spawnId = '';
      this.state.spawns.forEach((s, sid) => {
        if (s.kind === 'resident' && s.item === def.id) spawnId = sid;
      });
      if (spawnId)
        client.send(MESSAGE.residentTalk, {
          id: spawnId,
          text: `${def.name}: ${option.reply}`,
        } satisfies ResidentTalkMessage);
      this.sendResidents(sim);
    }

    /** 주민에게 말 걸기: 그날의 말 + 하루 한 번 친밀도, 하트가 올랐으면 선물 */
    private talkResident(sim: Sim, id: string, spawn: Spawn) {
      const def = residentById(spawn.item);
      if (!def) return;
      const day = requestDay(Date.now());
      const bonds = (sim.eco.residents ??= {});
      // 하트 2·4 고르기 대화가 남았으면 그것부터 (한 번씩), 아니면 그날의 말
      const pending = pendingChat(def.id, bonds[def.id]);
      if (pending) {
        sim.client.send(MESSAGE.residentTalk, {
          id,
          text: `${def.name}: ${pending.chat.question}`,
          chat: {
            residentId: def.id,
            heart: pending.heart,
            options: pending.chat.options.map((o) => o.text),
          },
        } satisfies ResidentTalkMessage);
      } else {
        const line = residentLineFor(
          def,
          bonds[def.id],
          day,
          clock.time().season,
          this.state.weather as Weather,
          this.talkContext(sim, def.requestKind, day),
        );
        sim.client.send(MESSAGE.residentTalk, {
          id,
          text: `${def.name}: ${line}`,
        } satisfies ResidentTalkMessage);
      }
      if ((bonds[def.id]?.talkDay ?? -1) !== day) {
        this.addResidentPoints(sim, def.id, TALK_POINTS);
        bonds[def.id] = { ...bonds[def.id]!, talkDay: day };
        sim.ecoDirty = true;
      }
      const gift = giftDue(def, bonds[def.id]!);
      if (gift) {
        const added = addItem(sim.eco.inventory, gift.itemId, gift.quantity);
        const name = itemById(gift.itemId)?.name ?? gift.itemId;
        if (!added.ok)
          return this.notice(
            sim.client,
            `${def.name}가 ${name}을(를) 주려고 해요. 가방을 비우고 다시 말을 걸어 주세요.`,
            'error',
          );
        sim.eco.inventory = added.inventory;
        bonds[def.id] = { ...bonds[def.id]!, gifted: bonds[def.id]!.gifted + 1 };
        this.notice(sim.client, `${def.name}가 선물을 줬어요: ${name} ×${gift.quantity}`, 'town');
        void this.queueEconomySave(sim, []);
        this.sendUpdate(sim, { slots: added.changed });
      }
      this.sendResidents(sim);
    }

    private sendCritters(sim: Sim, fed?: string) {
      sim.client.send(MESSAGE.critters, {
        bonds: { ...(sim.eco.critters ?? {}) },
        ...(fed ? { fed } : {}),
      } satisfies CrittersMessage);
    }

    /** 친해지기: 들고 있는 먹이를 동물에게 (좋아하는 것만, 동물마다 하루 한 번) */
    private feedCritter(sim: Sim, slot: number, id: string, spawn: Spawn) {
      const def = critterById(spawn.item);
      if (!def) return;
      const bonds = (sim.eco.critters ??= {});
      const met = !!bonds[def.id];
      // 만나기만 해도 동물 친구에 오름 (도감에서 좋아하는 먹이를 볼 수 있게)
      if (!met) {
        bonds[def.id] = { hearts: 0, fedDay: -1 };
        sim.ecoDirty = true;
        this.sendCritters(sim);
      }
      const held = sim.eco.inventory[slot];
      const r = feed(def, bonds[def.id], held?.itemId ?? '', clock.today(), ctx.rand);
      if (!r.ok) {
        if (r.reason === 'fed_today')
          return this.notice(sim.client, `${def.name}는 오늘 배불러요. 내일 또 와요.`, 'info');
        const what = held ? itemById(held.itemId)?.name : null;
        return this.notice(
          sim.client,
          what
            ? `${def.name}가 ${what}에 고개를 돌렸어요. 도감(B)의 동물 친구에서 좋아하는 먹이를 볼 수 있어요.`
            : `${def.name}가 궁금한 듯 쳐다봐요. 좋아하는 먹이를 들고 다가가 보세요. (도감 B → 동물 친구)`,
          'info',
        );
      }
      const name = itemById(held!.itemId)?.name ?? held!.itemId;
      // 먼저 가방에서 맞춰 봄: 선물이 들어갈 자리가 없으면 먹이를 주지 않음 (한 번뿐인 선물을 잃지 않게)
      let inv = removeAt(sim.eco.inventory, slot, 1).inventory;
      const changed = [slot];
      if (r.gift) {
        const added = addItem(inv, r.gift.itemId, r.gift.quantity);
        if (!added.ok)
          return this.notice(
            sim.client,
            `${def.name}가 선물을 주고 싶어해요! 가방을 한 칸 비우고 다시 먹이를 주세요.`,
            'error',
          );
        inv = added.inventory;
        changed.push(...added.changed);
      }
      sim.eco.inventory = inv;
      bonds[def.id] = r.bond;
      this.gainXp(sim, 'foraging', FEED_XP, false);
      this.notice(
        sim.client,
        r.gained
          ? `${def.name}가 ${name}을(를) 냠냠! ♥ ${r.bond.hearts}/10`
          : `단짝 ${def.name}가 ${name}을(를) 냠냠!`,
        'harvest',
      );
      if (r.gift) {
        const gift = itemById(r.gift.itemId)?.name ?? r.gift.itemId;
        this.notice(sim.client, `${def.name}가 선물을 줬어요: ${gift} ×${r.gift.quantity}`, 'town');
      }
      if (r.gained && r.bond.hearts >= 10)
        this.notice(sim.client, `${def.name}와 단짝이 됐어요! 이제 가끔 선물을 줘요.`, 'town');
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: changed });
      this.sendCritters(sim, id);
    }

    /** 땅 파기 자리: 괭이로 한 사람이 한 번씩 (흙 속 물건 하나 + 땅 파기 행운 굴림), 처음 파면 2분 뒤 사라짐 */
    private dig(sim: Sim, player: Player, slot: number, id: string) {
      const rec = this.rares.get(id);
      const def = DIG_SPOTS[mapId];
      if (!rec || !def) return;
      if (rec.pickedBy.has(sim.characterId))
        return this.notice(sim.client, '여기는 이미 팠어요. 다른 자리를 찾아보세요.', 'error');
      if (itemById(sim.eco.inventory[slot]?.itemId)?.tool !== 'hoe')
        return this.notice(sim.client, '괭이가 필요해요. 툴바에서 괭이를 고르세요.', 'error');
      if (player.energy < DIG_ENERGY)
        return this.notice(sim.client, '기력이 없어요. 내일 아침이면 회복돼요.', 'error');
      const got = rollDig(def, ctx.rand);
      const added = addItem(sim.eco.inventory, got.itemId, got.quantity);
      if (!added.ok)
        return this.notice(sim.client, '가방이 가득 찼어요. 자리를 비우고 다시 파세요.', 'error');
      player.energy -= DIG_ENERGY;
      sim.eco.inventory = added.inventory;
      rec.pickedBy.add(sim.characterId);
      if (rec.firstPickAt === null) {
        rec.firstPickAt = Date.now();
        for (const [sid, other] of this.sims)
          if (sid !== sim.client.sessionId)
            this.notice(
              other.client,
              `${sim.name}님이 땅 파기 자리를 찾았어요! 2분 동안 근처에서 함께 팔 수 있어요.`,
              'social',
            );
      }
      this.gainXp(sim, 'foraging', DIG_XP, false);
      const name = itemById(got.itemId)?.name ?? got.itemId;
      this.notice(sim.client, `땅을 팠어요: +${got.quantity} ${name}`, 'harvest');
      const lucky = this.grantLuck(sim, 'dig', 'foraging');
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: [...added.changed, ...lucky] });
      sim.client.send(MESSAGE.spawnPicked, { id } satisfies SpawnPickedMessage);
    }

    /**
     * 행운 굴림 (rarity.ts): 낮은 확률로 희귀·진귀, 극악의 확률로 전설. 얻으면 가방에 넣고 바뀐 칸을 돌려줌.
     * 진귀는 이 맵에, 전설은 서버 전체에 알림 (자랑)
     */
    private grantLuck(sim: Sim, source: LuckSource, skill: 'foraging' | 'fishing'): number[] {
      const r = rollLuck(
        mapId,
        source,
        ctx.rand,
        luckLevel(sim.eco.skills, skill),
        ctx.events.boost().luck,
      );
      if (!r) return [];
      const name = itemById(r.itemId)?.name ?? r.itemId;
      const label = GRADE_LABEL[r.grade];
      const added = addItem(sim.eco.inventory, r.itemId, 1);
      if (!added.ok) {
        this.notice(
          sim.client,
          `${label}템 ${name}을(를) 찾았지만 가방이 가득 차서 놓쳤어요…`,
          'error',
        );
        return [];
      }
      sim.eco.inventory = added.inventory;
      if (r.grade === 'legendary') {
        const text = `✦ 전설 ✦ ${sim.name}님이 ${name}을(를) 얻었어요! (${MAP_NAMES[mapId]})`;
        ctx.social.broadcast(MESSAGE.notice, { text, kind: 'town' } satisfies NoticeMessage);
      } else {
        this.notice(
          sim.client,
          `★ ${label}! ${name}을(를) 얻었어요!`,
          r.grade === 'epic' ? 'town' : 'harvest',
        );
        if (r.grade === 'epic')
          for (const [sid, other] of this.sims)
            if (sid !== sim.client.sessionId)
              this.notice(other.client, `${sim.name}님이 진귀한 ${name}을(를) 얻었어요!`, 'social');
      }
      return added.changed;
    }

    /** 도끼·곡괭이가 필요할 때: 가방에 있으면 고르라고, 없으면 어디서 사는지 */
    private needTool(sim: Sim, tool: 'axe' | 'pickaxe') {
      const need = tool === 'axe' ? '도끼' : '곡괭이';
      const has = sim.eco.inventory.some((s) => itemById(s?.itemId)?.gatherTool === tool);
      const shop = ITEMS.find((i) => i.gatherTool === tool && i.buyPrice);
      this.notice(
        sim.client,
        has
          ? `${need}가 필요해요. 툴바에서 ${need}를 고르세요.`
          : `${need}가 필요해요. 마을 잡화점에서 살 수 있어요${shop?.buyPrice ? ` (${shop.buyPrice}G)` : ''}.`,
        'error',
      );
    }

    /** 큰 나무 등: 친 사람 모두가 쓰러질 때 같은 전리품 */
    private hitGiant(sim: Sim, player: Player, slot: number, id: string) {
      const def = GIANTS[mapId];
      const g = this.giant;
      if (!def || !g || g.id !== id || g.down) return;
      const item = itemById(sim.eco.inventory[slot]?.itemId);
      if (item?.gatherTool !== def.tool) return this.needTool(sim, def.tool);
      if (player.energy < GIANT_ENERGY)
        return this.notice(sim.client, '기력이 없어요. 내일 아침이면 회복돼요.', 'error');
      player.energy -= GIANT_ENERGY;
      if (g.hitBy.size === 0)
        for (const [sid, other] of this.sims)
          if (sid !== sim.client.sessionId)
            this.notice(
              other.client,
              `${sim.name}님이 ${def.name}를 치기 시작했어요. 함께 치면 금방 쓰러져요!`,
              'social',
            );
      g.hitBy.add(sim.characterId);
      g.hp -= giantDamage(item.power ?? 0);
      const s = this.state.spawns.get(id);
      if (g.hp > 0) {
        if (s) s.hp = Math.ceil(g.hp);
        return;
      }
      // 쓰러짐: 이 맵에 있는, 한 번이라도 친 사람 모두에게 따로따로
      g.down = true;
      this.state.spawns.delete(id);
      const helpers = [...this.sims.values()].filter((x) => g.hitBy.has(x.characterId));
      for (const h of helpers) {
        const loot = rollGiantLoot(def, ctx.rand);
        const changed = new Set<number>();
        const got: string[] = [];
        const missed: string[] = [];
        for (const l of loot) {
          const name = itemById(l.itemId)?.name ?? l.itemId;
          const r = addItem(h.eco.inventory, l.itemId, l.quantity);
          if (!r.ok) {
            missed.push(name);
            continue;
          }
          h.eco.inventory = r.inventory;
          for (const i of r.changed) changed.add(i);
          got.push(`${name} ${l.quantity}`);
        }
        this.gainXp(h, 'foraging', def.xp, false);
        for (const i of this.grantLuck(h, 'giant', 'foraging')) changed.add(i);
        void this.queueEconomySave(h, []);
        this.sendUpdate(h, { slots: [...changed] });
        this.notice(
          h.client,
          `${def.name}가 쓰러졌어요! 함께 친 ${helpers.length}명 모두 받았어요: ${got.join(', ')}` +
            (missed.length ? ` (가방이 가득 차서 못 받음: ${missed.join(', ')})` : ''),
          'harvest',
        );
      }
      for (const other of this.sims.values())
        if (!g.hitBy.has(other.characterId))
          this.notice(
            other.client,
            `${def.name}가 쓰러졌어요. 내일 아침에 다른 자리에 다시 나타나요.`,
            'info',
          );
    }

    /** 이 맵에서 오늘 이미 채집한 지점 (전체) */
    private sendGathered(sim: Sim) {
      const today = clock.today();
      const prefix = `${mapId}:`;
      const pointIds = Object.entries(sim.eco.gathered)
        .filter(([k, day]) => k.startsWith(prefix) && day >= today)
        .map(([k]) => k.slice(prefix.length));
      sim.client.send(MESSAGE.gathered, { reset: true, pointIds } satisfies GatheredMessage);
    }

    private sendSkills(sim: Sim) {
      sim.client.send(MESSAGE.skills, { xp: sim.eco.skills } satisfies SkillsMessage);
    }

    /** 숙련도 XP. 레벨이 오르면 알림 (보상은 바로 적용: 상점 목록·확률 등은 XP로 계산) */
    private gainXp(sim: Sim, skill: Skill, amount: number, markDirty = true) {
      if (!(amount > 0)) return;
      // 운영자 이벤트: 숙련도 XP 배수
      amount = Math.round(amount * ctx.events.boost().xp);
      const r = addXp(sim.eco.skills, skill, amount);
      sim.eco.skills = r.xp;
      if (markDirty) sim.ecoDirty = true;
      this.sendSkills(sim);
      if (r.levelUp) {
        this.notice(sim.client, `${SKILL_NAMES[skill]} 숙련도 Lv${r.levelUp}!`, 'town');
        this.grantTickets(sim);
        const title = titleOf(sim.eco.skills);
        const p = this.state.players.get(sim.client.sessionId);
        if (p && p.title !== title) {
          p.title = title;
          if (title) this.notice(sim.client, `새 칭호: "${title}"! 이름 아래에 보여요.`, 'town');
        }
      }
    }

    // ── 가방 확장 ─────────────────────────────────────────

    /** 숙련도 합계가 8·12·16을 넘으면 가방 확장권 (가방이 차 있으면 자리가 생긴 뒤 다음 기회에) */
    private grantTickets(sim: Sim) {
      const earned = ticketsEarned(totalLevel(sim.eco.skills));
      const changed: number[] = [];
      while (sim.eco.bag.tickets < earned) {
        const r = addItem(sim.eco.inventory, BAG_TICKET_ID, 1);
        if (!r.ok) {
          this.notice(
            sim.client,
            '가방 확장권을 받을 자리가 없어요. 한 칸을 비우면 다음에 레벨이 오르거나 다시 들어올 때 받아요.',
            'error',
          );
          break;
        }
        sim.eco.inventory = r.inventory;
        sim.eco.bag = { ...sim.eco.bag, tickets: sim.eco.bag.tickets + 1 };
        changed.push(...r.changed);
        this.notice(
          sim.client,
          `숙련도 합계 보상: 가방 확장권을 받았어요! 툴바에서 고르고 스페이스로 쓰면 가방 +2칸`,
          'town',
        );
      }
      if (changed.length > 0) {
        void this.queueEconomySave(sim, []);
        this.sendUpdate(sim, { slots: changed, bag: true });
      }
    }

    /** 가방 확장권 쓰기: +2칸 */
    private handleBagTicket(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const slot = (msg as Partial<BagTicketMessage> | null)?.slot;
      if (!sim || !inBag(sim.eco.inventory, slot)) return;
      if (sim.eco.inventory[slot]?.itemId !== BAG_TICKET_ID) return;
      const problem = ticketProblem(sim.eco.bag);
      if (problem) return this.notice(client, problem, 'error');
      const used = removeAt(sim.eco.inventory, slot, 1).inventory;
      const w = widen(used, sim.eco.bag);
      sim.eco.inventory = w.inventory;
      sim.eco.bag = w.bag;
      void this.queueEconomySave(sim, []);
      this.sendInventory(sim);
      this.notice(client, `가방이 ${w.bag.size}칸이 됐어요!`, 'harvest');
    }

    /** 잡화점 주인 특수 의뢰에 내기 (끝내면 +2칸) */
    private handleBagQuest(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<BagQuestMessage>;
      if (!sim || !isReq(m.req) || typeof m.itemId !== 'string') return;
      if (this.seen(sim, m.req)) return;
      if (!this.near(client, 'npc_shop'))
        return this.notice(client, '잡화점 주인에게 가까이 가세요.', 'error');
      const before = sim.eco.bag.size;
      const r = giveToQuest(sim.eco.bag, sim.eco.skills, sim.eco.inventory, m.itemId);
      if (!r.ok) return this.notice(client, r.reason, 'error');
      sim.eco.inventory = r.inventory;
      sim.eco.bag = r.bag;
      void this.queueEconomySave(sim, []);
      if (r.bag.size > before) {
        this.sendInventory(sim);
        this.notice(client, `특수 의뢰 완료! 가방이 ${r.bag.size}칸이 됐어요.`, 'town');
      } else {
        this.sendUpdate(sim, { slots: r.changed, bag: true });
        this.notice(
          client,
          `${itemById(m.itemId)?.name ?? m.itemId} ${r.given}개를 냈어요.`,
          'info',
        );
      }
    }

    // ── 낚시·요리·제작·업그레이드·확장 ───────────────────

    /** 이 맵에서 낚시하는 곳: 해변은 바다(선착장 끝 근처면 선착장), 나머지는 연못 */
    private fishSpot(px: number, py: number): FishSpot {
      // 습지·동굴 호수는 그 맵만의 물고기
      if (mapId === 'marsh') return 'marsh';
      if (mapId === 'cave') return 'cave';
      if (mapId !== 'beach') return 'pond';
      const end = this.info.points.dock_end;
      if (end && Math.max(Math.abs(px - end.tileX), Math.abs(py - end.tileY)) <= 1) return 'dock';
      return 'sea';
    }

    /** 낚싯대 던지기: 서버가 물고기와 미니게임 시드를 정함 */
    private handleFishCast(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      const m = (msg ?? {}) as Partial<FishCastMessage>;
      if (
        !sim ||
        !player ||
        !isSlotIndex(m.slot) ||
        !Number.isInteger(m.x) ||
        !Number.isInteger(m.y)
      )
        return;
      const rod = itemById(sim.eco.inventory[m.slot]?.itemId);
      if (!rod?.rod) return this.notice(client, '툴바에서 낚싯대를 고르세요.', 'error');
      const now = Date.now();
      if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
      sim.lastToolAt = now;
      const px = Math.floor(player.x / TILE_SIZE);
      const py = Math.floor(player.y / TILE_SIZE);
      if (!inToolRange(px, py, m.x!, m.y!) || groundAt(mapId, m.x!, m.y!) !== TILE_GID.WATER)
        return this.notice(client, '물을 바라보고 던지세요.', 'error');
      if (player.energy < CAST_ENERGY)
        return this.notice(client, '기력이 없어요. 음식을 먹거나 내일 아침이면 회복돼요.', 'error');

      this.checkDay();
      const t = clock.time();
      const fish = rollFish(
        this.fishSpot(px, py),
        {
          weather: clock.weather(this.state.day),
          season: t.season,
          hour: t.hour,
          unlocks: ctx.board.unlocks(),
        },
        sim.eco.skills.fishing,
        ctx.rand,
      );
      if (!fish) return this.notice(client, '여기서는 아무것도 물지 않아요.', 'error');
      player.energy -= CAST_ENERGY;
      // 눈 오는 날 얼어붙은 연못·습지: 얼음낚시
      if (isFrozenWater(mapId, this.state.weather as Weather))
        this.notice(client, '얼음 구멍을 뚫고 낚싯줄을 내렸어요.', 'info');
      // 미끼가 있으면 하나 써서 잡기 칸 +5%
      let bait = false;
      if (countItem(sim.eco.inventory, 'bait') > 0) {
        const r = removeItem(sim.eco.inventory, 'bait', 1);
        sim.eco.inventory = r.inventory;
        sim.ecoDirty = true;
        this.sendUpdate(sim, { slots: r.changed });
        bait = true;
      }
      const params: CatchParams = {
        seed: Math.floor(ctx.rand() * 2 ** 31),
        speed: FISH_SPEED[fish.grade],
        bar: barSize(skillGauge(sim.eco.skills.fishing) + (rod.gauge ?? 0) + (bait ? 0.05 : 0)),
      };
      const cast: Cast = {
        id: Math.floor(ctx.rand() * 2 ** 31).toString(36),
        fish: fish.id,
        params,
        biteMs: Math.round(1000 + ctx.rand() * 2000),
        startedAt: now,
      };
      sim.cast = cast;
      client.send(MESSAGE.fishStart, {
        castId: cast.id,
        biteMs: cast.biteMs,
        ...params,
        bait,
      } satisfies FishStartMessage);
    }

    /** 미니게임 결과: 클라이언트가 보낸 "누르고 뗀 틱"으로 서버가 다시 돌려서 판정 */
    private handleFishResult(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<FishResultMessage>;
      if (!sim || !sim.cast || m.castId !== sim.cast.id || !validToggles(m.toggles)) return;
      const cast = sim.cast;
      sim.cast = null;
      const elapsed = Date.now() - cast.startedAt;
      const r = simulateCatch(cast.params, m.toggles);
      // 실제로 그만큼 시간이 지났는지 (입질 + 미니게임 틱). 늦게 오는 것(지연)은 괜찮음
      const tooFast = elapsed < cast.biteMs + r.ticks * CATCH_TICK_MS - FISH_CLOCK_SLACK_MS;
      const tooLate = elapsed > cast.biteMs + CATCH_MAX_TICKS * CATCH_TICK_MS + FISH_TIMEOUT_MS;
      const fish = itemById(cast.fish)!;
      if (!r.caught || tooFast || tooLate) {
        client.send(MESSAGE.fishEnd, { caught: false } satisfies FishEndMessage);
        return this.notice(client, `${fish.name}을(를) 놓쳤어요…`, 'info');
      }
      const added = addItem(sim.eco.inventory, fish.id, 1);
      if (!added.ok) {
        client.send(MESSAGE.fishEnd, { caught: false } satisfies FishEndMessage);
        return this.notice(client, '가방이 가득 차서 놓아줬어요.', 'error');
      }
      sim.eco.inventory = added.inventory;
      this.gainXp(sim, 'fishing', FISH_XP[fish.grade!], false);
      const lucky = this.grantLuck(sim, 'normal', 'fishing');
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: [...added.changed, ...lucky] });
      client.send(MESSAGE.fishEnd, { caught: true, itemId: fish.id } satisfies FishEndMessage);
      const label = fish.grade === 'rare' ? ' (희귀!)' : fish.grade === 'fine' ? ' (고급)' : '';
      this.notice(client, `+1 ${fish.name}${label}`, 'harvest');
    }

    /** 화덕(농장)·작업대(광장)에서 요리·제작 */
    private handleCraft(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<CraftMessage>;
      if (!sim || !isReq(m.req) || typeof m.recipeId !== 'string' || !isQty(m.quantity)) return;
      if (this.seen(sim, m.req)) return;
      const recipe = recipeById(m.recipeId);
      if (!recipe) return;
      const station: Station | null = this.near(client, 'stove')
        ? 'stove'
        : this.near(client, 'workbench')
          ? 'workbench'
          : null;
      if (!station) return this.notice(client, '화덕이나 작업대 가까이에서 할 수 있어요.', 'error');
      if (!STATION_RECIPES[station].includes(recipe.station))
        return this.notice(client, '제작은 광장 작업대에서 할 수 있어요.', 'error');

      let inv = sim.eco.inventory;
      const changed = new Set<number>();
      let made = 0;
      let reason = '';
      for (let i = 0; i < m.quantity; i++) {
        const r = craftOnce(recipe, inv, sim.eco.skills);
        if (!r.ok) {
          reason = r.reason;
          break;
        }
        inv = r.inventory;
        for (const c of r.changed) changed.add(c);
        made++;
      }
      if (made === 0) return this.notice(client, reason, 'error');
      sim.eco.inventory = inv;
      this.gainXp(sim, recipe.skill, recipe.xp * made, false);
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: [...changed] });
      const out = itemById(recipe.output.itemId)!;
      this.notice(
        client,
        `${out.name} ${recipe.output.quantity * made}개를 만들었어요.`,
        'harvest',
      );
    }

    // ── 화로 제련 (shared/src/smelting.ts) ─────────────────

    private sendSmelting(sim: Sim) {
      sim.client.send(MESSAGE.smelting, {
        jobs: sim.eco.smelting ?? [],
      } satisfies SmeltingMessage);
    }

    /** 광장 작업대 화로에 광석 + 나무 넣기 → 내일 06:00에 주괴 */
    private handleSmelt(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<SmeltMessage>;
      if (!sim || !isReq(m.req) || typeof m.recipeId !== 'string' || !isQty(m.quantity)) return;
      if (this.seen(sim, m.req)) return;
      if (!this.near(client, 'workbench'))
        return this.notice(client, '광장 작업대 옆 화로에서 할 수 있어요.', 'error');
      const before = sim.eco.smelting ?? [];
      const r = startSmelt(sim.eco.inventory, before, m.recipeId, m.quantity, clock.today());
      if (!r.ok) return this.notice(client, r.reason, 'error');
      const added = smeltWaiting(r.jobs) - smeltWaiting(before);
      sim.eco.inventory = r.inventory;
      sim.eco.smelting = r.jobs;
      this.gainXp(sim, 'foraging', r.xp, false);
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: r.changed });
      this.sendSmelting(sim);
      const name = itemById(m.recipeId)?.name ?? m.recipeId;
      this.notice(client, `화로에 넣었어요. 내일 아침이면 ${name} ${added}개가 돼요.`, 'harvest');
    }

    /** 다 된 주괴를 가방으로 (접속할 때·날이 바뀔 때). 가방이 가득하면 화로에 그대로 */
    private collectSmelting(sim: Sim, today: number, live: boolean) {
      const jobs = sim.eco.smelting ?? [];
      if (!jobs.some((j) => j.readyDay <= today)) return;
      const r = collectSmelts(sim.eco.inventory, jobs, today);
      if (r.got.length === 0) {
        this.notice(
          sim.client,
          '화로에 주괴가 다 됐는데 가방이 가득 찼어요. 자리를 비우면 다음에 꺼내 드려요.',
          'error',
        );
        return;
      }
      sim.eco.inventory = r.inventory;
      sim.eco.smelting = r.jobs;
      this.noteFound(
        sim,
        r.got.map((g) => g.itemId),
        false,
      );
      void this.queueEconomySave(sim, []);
      if (live) this.sendUpdate(sim, { slots: r.changed });
      this.sendSmelting(sim);
      this.notice(sim.client, `화로에서 ${smeltText(r.got)}를 꺼냈어요.`, 'harvest');
    }

    /** 음식 먹기: 기력 회복 (요리 Lv5부터 +10%) */
    private handleEat(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      const slot = (msg as Partial<EatMessage> | null)?.slot;
      if (!sim || !player || !isSlotIndex(slot)) return;
      const item = itemById(sim.eco.inventory[slot]?.itemId);
      if (item?.kind !== 'food')
        return this.notice(client, '먹을 수 있는 음식이 아니에요.', 'error');
      // 든든한 아침 (breakfast.ts): 아침에 그날 처음 먹는 요리. 가득해도 먹고, 최대치를 넘어 참
      const today = clock.today();
      if (
        isBreakfast({ hour: clock.time().hour, itemId: item.id, eaten: sim.breakfastDay >= today })
      ) {
        sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
        const before = player.energy;
        // 날씨에 맞는 요리면 날씨 덤 (비·바람·겨울엔 따뜻한 것, 여름 맑은 날엔 시원한 것)
        const weatherMatch = suitsWeather(
          item.id,
          this.state.weather as Weather,
          clock.time().season,
        );
        player.energy = breakfastEnergy(
          player.energy,
          player.energyMax,
          foodEnergy(item, sim.eco.skills.cooking),
          weatherMatch,
        );
        sim.breakfastDay = today;
        sim.ecoDirty = true;
        this.sendUpdate(sim, { slots: [slot] });
        client.send(MESSAGE.breakfast, {
          energy: player.energy,
          weatherMatch,
        } satisfies BreakfastMessage);
        this.notice(
          client,
          weatherMatch
            ? `날씨에 딱 맞는 든든한 아침! ${item.name}을(를) 먹고 기력 +${player.energy - before} (아침 덤 +${BREAKFAST_BONUS}, 날씨 덤 +${WEATHER_BONUS} 포함)`
            : `든든한 아침! ${item.name}을(를) 먹고 기력 +${player.energy - before} (아침 덤 +${BREAKFAST_BONUS} 포함)`,
          'harvest',
        );
        // 하루 한 번이라 바로 저장 (나갔다 들어와도 다시 못 받음)
        void this.saveAll();
        return;
      }
      if (player.energy >= player.energyMax)
        return this.notice(client, '배불러요. 기력이 가득해요.', 'info');
      sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
      const before = player.energy;
      player.energy = Math.min(
        player.energyMax,
        player.energy + foodEnergy(item, sim.eco.skills.cooking),
      );
      sim.ecoDirty = true;
      this.sendUpdate(sim, { slots: [slot] });
      this.notice(
        client,
        `${item.name}을(를) 먹었어요. 기력 +${player.energy - before}`,
        'harvest',
      );
    }

    /** 잡화점에서 도구 업그레이드: 그 칸의 도구가 구리 도구로 바뀜 */
    private handleUpgrade(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<UpgradeMessage>;
      if (!sim || !isReq(m.req) || typeof m.from !== 'string') return;
      if (this.seen(sim, m.req)) return;
      if (!this.near(client, 'npc_shop'))
        return this.notice(client, '잡화점 주인 가까이에서 할 수 있어요.', 'error');
      const up = UPGRADES.find((u) => u.from === m.from);
      if (!up) return;
      const slot = sim.eco.inventory.findIndex((s) => s?.itemId === up.from);
      if (slot < 0) return this.notice(client, '가방에 그 도구가 없어요.', 'error');
      if (up.skill && levelOf(sim.eco.skills[up.skill]) < (up.level ?? 1))
        return this.notice(
          client,
          `${SKILL_NAMES[up.skill]} Lv${up.level}부터 할 수 있어요.`,
          'error',
        );
      const short = canPay(sim.eco.inventory, sim.eco.gold, up);
      if (short) return this.notice(client, short, 'error');
      const paid = payItems(sim.eco.inventory, up.items);
      const inv = [...paid.inventory];
      inv[slot] = { itemId: up.to, quantity: 1 };
      sim.eco.inventory = inv;
      sim.eco.gold -= up.gold;
      void this.queueEconomySave(sim, [
        {
          reason: 'upgrade',
          delta: -up.gold,
          balance: sim.eco.gold,
          detail: `${up.from} → ${up.to}`,
        },
      ]);
      this.sendUpdate(sim, { slots: [slot, ...paid.changed], gold: true });
      this.notice(client, `${itemById(up.to)!.name}(으)로 업그레이드했어요!`, 'town');
    }

    /** 잡화점에서 농장 확장 (내 농장) */
    private handleExpand(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<ExpandMessage>;
      if (!sim || !isReq(m.req)) return;
      if (this.seen(sim, m.req)) return;
      if (!this.near(client, 'npc_shop'))
        return this.notice(client, '잡화점 주인 가까이에서 할 수 있어요.', 'error');
      const next = FARM_EXPANSIONS.find((e) => e.level === sim.eco.farmLevel + 1);
      if (!next) return this.notice(client, '농장을 끝까지 넓혔어요.', 'info');
      const short = canPay(sim.eco.inventory, sim.eco.gold, next);
      if (short) return this.notice(client, short, 'error');
      const paid = payItems(sim.eco.inventory, next.items);
      sim.eco.inventory = paid.inventory;
      sim.eco.gold -= next.gold;
      sim.eco.farmLevel = next.level;
      void this.queueEconomySave(sim, [
        {
          reason: 'expand',
          delta: -next.gold,
          balance: sim.eco.gold,
          detail: `farm ${next.level}`,
        },
      ]);
      this.sendUpdate(sim, { slots: paid.changed, gold: true, farm: true });
      ctx.farms.setLevel(sim.accountId, next.level);
      this.notice(
        client,
        `농장을 넓혔어요! (${next.level}차) 새 땅을 괭이로 갈 수 있어요.`,
        'town',
      );
    }

    // ── 마을 의뢰 ────────────────────────────────────────

    /** 게시판지기 앞에서 기여: 남은 양까지만 받고, 판매가의 120%를 골드로 */
    private handleContribute(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<ContributeMessage>;
      if (!sim || !isReq(m.req) || !isSlotIndex(m.slot) || !isQty(m.quantity)) return;
      if (this.seen(sim, m.req)) return;
      if (!this.near(client, 'npc_board'))
        return this.notice(client, '게시판지기 가까이에서 낼 수 있어요.', 'error');
      const slot = sim.eco.inventory[m.slot];
      const item = itemById(slot?.itemId);
      if (!slot || !item) return this.notice(client, '낼 물건을 골라 주세요.', 'error');
      const asked = Math.min(m.quantity, slot.quantity);
      const r = ctx.board.contribute(sim.characterId, sim.name, item.id, asked);
      if (!r.ok) return this.notice(client, r.reason, 'error');

      const { plan, project } = r;
      sim.eco.inventory = removeAt(sim.eco.inventory, m.slot, plan.accepted).inventory;
      sim.eco.gold += plan.reward;
      const logs: GoldLogEntry[] = [
        {
          reason: 'project',
          delta: plan.reward,
          balance: sim.eco.gold,
          detail: `${project.id}: ${item.id} x${plan.accepted}`,
        },
      ];
      // 기여 합계·골드·가방·달성 기록(+ 감사 편지)을 한 트랜잭션으로 (이 플레이어의 이전 저장 뒤에)
      const economy = {
        characterId: sim.characterId,
        economy: structuredClone(sim.eco),
        logs: this.takeLogs(sim, logs),
      };
      const mails = r.completed ? ctx.board.thanksMails(project) : undefined;
      const contribution: ContributionSave = {
        projectId: project.id,
        characterId: sim.characterId,
        goalIndex: plan.goalIndex,
        add: plan.accepted,
        completeProject: r.completed,
        mails,
      };
      sim.ecoDirty = false;
      sim.saveChain = sim.saveChain
        .then(() => ctx.store.saveContribution(contribution, economy))
        .catch((err: unknown) => {
          // 골드 기록·기여 모두 다음 경제 저장에 다시 (5초 안에)
          sim.ecoDirty = true;
          this.returnLogs(sim, economy.logs);
          sim.pendingContributions.push(contribution);
          console.error(`[save] 마을 의뢰 기여 ${sim.characterId} 저장 실패`, err);
        });
      this.sendUpdate(sim, { slots: [m.slot], gold: true });
      const partial = plan.accepted < asked ? ` (남은 ${plan.accepted}개만 받았어요)` : '';
      this.notice(
        client,
        `${item.name} ${plan.accepted}개를 냈어요. +${plan.reward}G${partial}`,
        'harvest',
      );
      if (r.completed) ctx.board.announce(project);
      ctx.board.broadcast();
    }

    // ── 저장 ─────────────────────────────────────────────

    /** 바뀐 골드·가방만 바로 저장 큐에 (위치는 saveAll 주기대로) */
    private flushEconomies() {
      for (const [id, sim] of this.sims)
        if ((sim.ecoDirty || this.ownsDirtyFarm(sim)) && ctx.sessions.isActive(sim.accountId, id))
          void this.queueEconomySave(sim, []);
    }

    async saveAll() {
      await this.savePlayers([...this.sims.keys()]);
      await this.saveFarm();
    }

    /** 주인이 없을 때(손님만 물을 줌, 룸이 닫힘) 농장 칸만. 주인이 있으면 경제 저장에 같이 실림 */
    private async saveFarm() {
      if (!this.owner || !this.farmDirty) return;
      const owner = [...this.sims].find(
        ([id, s]) => s.accountId === this.owner && ctx.sessions.isActive(s.accountId, id),
      )?.[1];
      if (owner) {
        void this.queueEconomySave(owner, []);
        return owner.saveChain;
      }
      this.farmDirty = false;
      try {
        await ctx.store.saveFarm(this.owner, [...this.farm.values()]);
      } catch (err) {
        this.farmDirty = true;
        console.error(`[save] farm ${this.owner} 저장 실패`, err);
      }
    }

    /**
     * 위치·기력·물 저장. 같은 계정의 더 새로운 접속이 있으면 건너뜀 (force: 중복 접속 정리 때만).
     * DB 오류는 기록만 하고 게임은 계속 (다음 주기에 다시 저장).
     */
    private async savePlayers(sessionIds: string[], { force = false } = {}) {
      const updates: PositionUpdate[] = [];
      for (const id of sessionIds) {
        const sim = this.sims.get(id);
        const p = this.state.players.get(id);
        if (!sim || !p) continue;
        if (!force && !ctx.sessions.isActive(sim.accountId, id)) continue;
        if (sim.ecoDirty || this.ownsDirtyFarm(sim)) void this.queueEconomySave(sim, []);
        updates.push({
          characterId: sim.characterId,
          currentMap: mapId,
          x: p.x,
          y: p.y,
          facing: p.facing,
          energy: p.energy,
          energyDay: sim.energyDay,
          breakfastDay: sim.breakfastDay,
          water: p.water,
        });
      }
      if (updates.length === 0) return;
      await Promise.all(sessionIds.map((id) => this.sims.get(id)?.saveChain));
      try {
        await ctx.store.savePositions(updates);
      } catch (err) {
        console.error(`[save] ${mapId}: ${updates.length}명 저장 실패`, err);
      }
    }

    private welcomeFor(client: Client): WelcomeMessage {
      return {
        protocolVersion: PROTOCOL_VERSION,
        sessionId: client.sessionId,
        serverTimeMs: clock.now(),
        worldEpochMs: clock.epochMs,
        gameTime: clock.time(),
        db: ctx.dbStatus(),
      };
    }
  };
}
