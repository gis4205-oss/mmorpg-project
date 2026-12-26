import { ClientState, Room, ServerError, type AuthContext, type Client } from 'colyseus';
import { banMessage } from '../admin/ban.ts';
import { tokenCurrent } from '../auth/token.ts';
import {
  CLOSE_CODE,
  DAYS_PER_YEAR,
  type GuestVisitsMessage,
  visitsView,
  inBag,
  decorDistance,
  decorKey,
  TOOL_RANGE,
  decorMapOf,
  isDecorKind,
  isFruitTree,
  isIslandWork,
  isOwnedMap,
  isPrivateMap,
  type CollisionGrid,
  type DecorKind,
  type DecorRecord,
  GATHER_ENERGY,
  EMOTE_COOLDOWN_MS,
  ENERGY_MAX,
  MAP_NAMES,
  NAME_MAX_LENGTH,
  PET_STEP_MS,
  petWaiting,
  type Barn,
  type Coop,
  type Greenhouse,
  type Pet,
  INTERACT_RANGE,
  OVERFULL_MAX,
  morningNotice,
  morningWalkNotice,
  shownTitle,
  isSeasonStart,
  seasonNotice,
  isFrozenWater,
  wantsMorningNotice,
  START_GOLD,
  startItemsFor,
  MESSAGE,
  PROTOCOL_VERSION,
  TICK_MS,
  TILE_GID,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  addItem,
  inExpansion,
  advanceFarm,
  DAYS_PER_SEASON,
  NEIGHBOR_TEND_LEVEL,
  strawNotice,
  strawed,
  tendedNotice,
  kingRow,
  kingYield,
  KING_CROPS,
  sprinkledKeys,
  SPRINKLER_WET_MAX,
  sprinklerKind,
  sprinklerOf,
  gatherAvailableIn,
  gatherKey,
  gatherKind,
  harvestDoubleChance,
  harvestPerkBonus,
  seedItemId,
  seedPerkChance,
  harvestDoubleFor,
  FERT,
  addItems,
  cropById,
  levelOf,
  fertOf,
  fertilize,
  kingItems,
  starChanceFor,
  starItemId,
  rollGather,
  boxBlocked,
  cleanChat,
  decodeInput,
  emoteIndex,
  filterBadWords,
  isChatChannel,
  isWeekend,
  isNear,
  groundOf,
  MAP_DATA,
  islandLayout,
  islandInfo,
  airportSpot,
  CLASSIC_EXPANSIONS,
  type Rect,
  type TiledMap,
  inToolRange,
  isRipe,
  isSlotIndex,
  isMapId,
  canGoDown,
  isWatered,
  itemById,
  josa,
  mapInfo,
  moveSlot,
  removeAt,
  shopStock,
  furnitureStock,
  outdoorDecorStock,
  weeklyDecorStock,
  dailyFurnitureStock,
  setHelperStock,
  rebuyStock,
  merchantStock,
  stepSlide,
  iceMask,
  thawRescue,
  houseStairWarp,
  withIce,
  tileCenter,
  tileKey,
  useToolOn,
  walkSpeedFor,
  type BuyMessage,
  GIANTS,
  RARE_SPAWNS,
  DIG_SPOTS,
  type FestivalMessage,
  type Weather,
  skyEvent,
  RESIDENT_MAPS,
  birthdayNotice,
  seasonFestNotice,
  type EventMessage,
  crittersOn,
  type WardrobeMessage,
  emptyHouseStyle,
  type HouseStyle,
  type MaintenanceMessage,
  type ChatMessage,
  type ChatSendMessage,
  type DevCommandMessage,
  type ActMessage,
  type EmoteMessage,
  type FriendAddMessage,
  type GatherMessage,
  type GatheredMessage,
  type FriendRemoveMessage,
  type FarmTileRecord,
  type JoinOptions,
  type MapId,
  type MapInfo,
  type MoveItemMessage,
  type Tool,
  type WelcomeMessage,
  marketGrid,
  BUG_MAPS,
  BIRD_MAPS,
  kiteCap,
  fishById,
  isTank,
  isFavVase,
  PAL_WALK_STEP_MS,
  isBouquet,
  actPose,
  sellerOf,
  isFlowerBed,
} from '@mmo/shared';
import type { TokenClaims } from '../auth/token.ts';
import { AUTO_SNAPSHOT_MS } from '../snapshot.ts';
import type { PositionUpdate } from '../store.ts';
import { LEFTOVER_GIVE_UP, LEFTOVER_WAIT, LEFTOVER_WAIT_TEXT } from '../leftoverSaves.ts';
import {
  OWNED_FARM_RETRY,
  OWNED_FULL_TEXT,
  OWNED_GUEST_MAX,
  OWNED_OPEN_TEXT,
  OWNED_SAVING_TEXT,
  type OwnedRoomSlot,
} from '../ownedRooms.ts';
import { JOIN_WAIT_TEXT, beginJoin, joinRefused, withinJoinWait } from './joinWait.ts';
import { tellRefusal } from './refusal.ts';
import { FarmTile, MapState, Player } from './schema.ts';
import {
  BUDGET_RATE,
  BUDGET_SLACK_TICKS,
  MAX_STEPS_PER_TICK,
  LEAVE_SAVE_TRIES,
  LEAVE_SAVE_GAP_MS,
  ECO_FLUSH_MS,
  IDLE_TICKS,
  MAX_QUEUE,
  MAX_SEEN_REQS,
  SAVE_INTERVAL_MS,
  type ServerContext,
  type Sim,
  type Trade,
  asFacing,
  isLive,
  isMoveMessage,
  isQty,
  isReq,
  isUseToolMessage,
  startPosition,
  exitTargets,
  friendAddOk,
  chatLimiterFor,
} from './roomTypes.ts';
import { adminApply, handleFeedback, handleGm, handleSleep } from './features/admin.ts';
import { grantTickets, handleBagQuest, handleBagTicket } from './features/bag.ts';
import {
  holdFor,
  noteFound,
  noteFurniture,
  grantBookStyles,
  ownedItemIds,
  placedKinds,
  dropEmptyTies,
  hasLeftovers,
  ownsDirtyFarm,
  takeLeftovers,
  queueEconomySave,
  noteShiny,
  sendCollection,
  sendDayLog,
  handleLetterKeep,
  handleLetterCover,
  handleTitles,
  titlesOfSim,
  noteDid,
} from './features/collection.ts';
import { findTownBox, sendTown3Mark, sendTownLetter } from './features/stories.ts';
import { handleCraft, handleFishCast, handleFishResult } from './features/crafting.ts';
import {
  decorAt,
  handleChestLabel,
  handleChestMove,
  handleChestOpen,
  handleDecorPush,
  handleDecorTurn,
  pickUpDecor,
  putFishInTank,
  putBouquetInVase,
  paintDecor,
  handlePhotoFrame,
  handlePhotoLike,
  pickBouquet,
  waterFlowerBed,
  gatherSnow,
  shakeTree,
  placeDecor,
  syncAllTiles,
  syncDecor,
  syncTreeShaken,
  showRestored,
  withRoomDecor,
} from './features/decor.ts';
import { handleFestivalEnter } from './features/festival.ts';
import {
  handleGuest,
  handleGuestErase,
  handleGuestReply,
  notice,
  sendGuestbook,
} from './features/guestbook.ts';
import { handleIslandMove, onOwnerMoved } from './features/islandMove.ts';
import { syncIslandStars } from './features/islandStars.ts';
import {
  handlePrettyIslands,
  handlePhotoPublic,
  recordIslandVisit,
  settlePrettyWeek,
} from './features/prettyIsland.ts';
import {
  goldenOnOwnerJoin,
  handleGolden,
  syncGoldenWarp,
  tickGoldenIsland,
} from './features/golden.ts';
import {
  blockedForLookOnly,
  handleInviteCancel,
  handleInviteSend,
  handleInviteUse,
  handleInvites,
  handleIslandOpen,
  handleIslandVisit,
  handleOpenIslands,
  handleVisitorKick,
  syncOwnerAway,
} from './features/invites.ts';
import { handleHouseStyle, handleOutfitWear, setHouseStyle } from './features/houseStyle.ts';
import { applyOwnerHouse, handleHouseFund, settleHouseBuild } from './features/houseGrow.ts';
import { handleNote } from './features/instruments.ts';
import { handleBugCatch, sendBugs, tickBugs, type RoomBugs } from './features/bugs.ts';
import {
  giveBirdGift,
  handleBirdWatch,
  sendBirds,
  tickBirds,
  type RoomBirds,
} from './features/birds.ts';
import { checkMarketDay, handleMarket, handleMarketFav, sendMarket } from './features/market.ts';
import { boostFor, sendBoosts, syncPace, tellLuck } from './features/boosts.ts';
import {
  handleMailClaim,
  handleMailDelete,
  handleMailOpen,
  handleMailSend,
  sendMailbox,
} from './features/mail.ts';
import { handleKnitWear, handleOutfitBuy, wardrobeOf } from './features/outfit.ts';
import {
  handleBlossom,
  handleHarvest,
  handleSeaside,
  handleStarlight,
} from './features/harvest.ts';
import {
  checkPicnicNotice,
  handlePicnic,
  picnicNoticeFor,
  sendPicnicBasket,
} from './features/picnic.ts';
import { cancelMorningHi, greetMorningWalker } from './features/morningWalk.ts';
import { handleSnowball } from './features/snowball.ts';
import { handleCookoffEnter } from './features/cookoff.ts';
import {
  handleHide,
  handleHideFind,
  sendHide,
  tickHide,
  type HideGame,
} from './features/hideSeek.ts';
import { handleKite, handleKitePull, tickKites } from './features/kite.ts';
import { handleStargaze } from './features/stargaze.ts';
import {
  checkLeafNotice,
  handleLeafLantern,
  leafNoticeFor,
  sendLeafGarland,
  syncLeafNight,
} from './features/leafLantern.ts';
import { handleRequestTurnIn, sendRequests } from './features/requests.ts';
import {
  gainXp,
  grantLuck,
  handleResidentChoice,
  handleResidentGift,
  needTool,
  sendBirthdayThanks,
  sendFlowerThanks,
  sendNewYear,
  sendResidentLetter,
  handleResidentReply,
  sendCritters,
  sendGathered,
  sendResidents,
  sendSkills,
  handleSkillPerk,
  spend,
} from './features/residents.ts';
import {
  handleBlock,
  handleDiscard,
  handleReport,
  handleSell,
  handleSortBag,
  handleUnship,
  sendBlocks,
  sendInventory,
  sendUpdate,
  sendShipReport,
  settleShipping,
} from './features/safety.ts';
import {
  collectSmelting,
  handleEat,
  handleExpand,
  handleSmelt,
  handleUpgrade,
  sendSmelting,
} from './features/smelting.ts';
import {
  handleSpawnHit,
  spawnCritter,
  syncResidents,
  spawnGiant,
  spawnRare,
  updateSpawns,
} from './features/spawns.ts';
import { handleContribute } from './features/townProjects.ts';
import { handleExhibit, museumMessage } from './features/museum.ts';
import { handleSecret } from './features/secrets.ts';
import { festLanternNoticeFor, handleFestLantern } from './features/festLantern.ts';
import { harvestKingRow } from './features/kingCrop.ts';
import { handleTrapPull, handleTrapSet, sendTraps } from './features/traps.ts';
import { useIslandWork } from './features/islandWorks.ts';
import { handleRope } from './features/caveFloors.ts';
import { handleSitFire, warmSitters } from './features/campfireSit.ts';
import { handleDrinkTea, handleSitEaves, restUnderEaves } from './features/teaStall.ts';
import { handleErrand } from './features/keeperStories.ts';
import {
  farmHelpFor,
  handleFriendHelper,
  harvestTogether,
  helpedHarvest,
  saveHelped,
} from './features/farmHelp.ts';
import {
  handlePetAdopt,
  handlePetClothesBuy,
  handlePetCollar,
  handlePetWear,
  handlePetTrick,
  sendPet,
  tickPet,
} from './features/pet.ts';
import { handleBarn, handleBarnAct, tickBarn, tickBarnWalk } from './features/barn.ts';
import { handleCoop, handleCoopAct, tickHens } from './features/coop.ts';
import { handleGreenhouse, handleGreenhouseAct, tickGreenhouse } from './features/greenhouse.ts';
import { handlePlateText } from './features/houseStyle.ts';
import { atKeeper } from './features/shopKeepers.ts';
import { cancelWalk, tickWalkTogether } from './features/walkTogether.ts';
import { cancelPalWalk, tickPalLight, tickPalWalks } from './features/bestie.ts';
import { cancelPalVisit, sendPalLetters, tickPalVisit } from './features/palVisit.ts';
import {
  closeTrade,
  handleGift,
  handleTradeAnswer,
  handleTradeConfirm,
  handleTradeOffer,
  handleTradeRequest,
} from './features/trade.ts';

/** 룸 입장 자격: 로그인 토큰 내용 + 접속한 기기 표시 (운영 모드가 다른 기기로 이어지지 않게, admin/gmMode.ts) */
type RoomAuth = TokenClaims & { device?: string };
// 바깥(테스트·app.ts)에서 MapRoom.ts로 가져오던 것
export { Decor, FarmTile, MapState, Player, Spawn } from './schema.ts';
export { ECO_FLUSH_MS, SAVE_INTERVAL_MS, startPosition, type ServerContext } from './roomTypes.ts';

/**
 * 맵 하나 = 룸 하나. 클라이언트는 이동·도구 입력만 보내고 결과는 서버가 계산 (docs/SPEC.md 5.1).
 * 입장 시 JWT 확인 → DB의 캐릭터로 이름·외형·위치·기력을 정함. 30초마다 + 나갈 때 저장.
 * farm 룸은 주인(owner)의 농장 칸을 불러와 날짜가 바뀔 때마다 성장 계산.
 * 맵 id와 서버 설정은 클라이언트 입장 옵션으로 바꿀 수 없도록 클래스 안에 고정.
 */
/** 기능 파일(features/*.ts)이 받는 룸 */
export type RoomCore = InstanceType<ReturnType<typeof createMapRoom>>;

/**
 * 가방에 자리가 없어 못 거둔 칸의 굴림 ("주인:x,y" → 0~1, 이미 반짝이 나왔으면 STAR_SURE).
 * 다시 거둘 때 새로 굴리지 않게: 가방을 채워 두고 반짝이 나올 때까지 되풀이하거나, 나온 반짝이 사라지지 않음.
 * 농장 방이 닫혔다 열려도 남게 방 바깥에 둠 (서버가 꺼지면 다시 굴림)
 */
const heldRolls = new Map<string, { roll: number; day: number }>();
const STAR_SURE = -1;
/** 거두지 않고 떠난 칸의 굴림이 쌓이지 않게: 게임 1년이 지난 것은 버림 (그 안에 계절이 바뀌어 작물은 시듦) */
const HELD_DAYS = DAYS_PER_YEAR;

function holdRoll(key: string, roll: number, day: number) {
  for (const [k, v] of heldRolls) {
    // 넣은 순서대로라 오래된 것부터
    if (day - v.day <= HELD_DAYS) break;
    heldRolls.delete(k);
  }
  heldRolls.delete(key);
  heldRolls.set(key, { roll, day });
}

export function createMapRoom(mapId: MapId, ctx: ServerContext) {
  const { clock } = ctx;

  return class MapRoom extends Room<{ state: MapState }> {
    /** 섬·집은 잠그지 않음: 잠기면 Colyseus가 같은 주인의 두 번째 룸을 엶. 손님 수는 onJoin에서 셈 (ownedRooms.ts) */
    override maxClients = isOwnedMap(mapId) ? Infinity : 100;
    /** 섬·집: 주인마다 하나뿐인 이 룸의 자리 */
    slot: OwnedRoomSlot | null = null;
    override state = new MapState();
    readonly mapId = mapId;
    readonly ctx = ctx;
    /** 게임 시계 (this.clock은 Colyseus 타이머) */
    readonly worldClock = clock;
    info: MapInfo = mapInfo(mapId);
    /** 이 룸의 지도 (농장은 주인의 섬, island.ts) */
    mapData: TiledMap = MAP_DATA[mapId];
    /** 농장 1·2차 확장 구역 (섬마다 다름) */
    expansionAreas: readonly Rect[] = CLASSIC_EXPANSIONS;
    sims = new Map<string, Sim>();
    // 농장
    owner: string | null = null;
    /** 주인 캐릭터 id (농장·집을 불러온 뒤) */
    ownerCharacterId: string | null = null;
    /** 섬·집 주인의 반려동물과 집 앞 바구니 (주인이 와 있으면 그 경제가 원본, features/pet.ts) */
    pet: Pet | null | undefined = undefined;
    petWaits = false;
    /** 섬 주인의 닭장 (주인이 와 있으면 그 경제가 원본, features/coop.ts) */
    coop: Coop | null | undefined = undefined;
    /** 섬 주인의 유리 온실 (주인이 와 있으면 그 경제가 원본, features/greenhouse.ts) */
    greenhouse: Greenhouse | null | undefined = undefined;
    /** 섬 주인의 외양간 (주인이 와 있으면 그 경제가 원본, features/barn.ts) */
    barn: Barn | null | undefined = undefined;
    /** 황금섬 룸: 그 섬에 간 사람 (계정 id), 시간이 끝나 돌려보냈는지 */
    goldenOwner: string | null = null;
    goldenEnded = false;
    /** 집 방명록: 손님 캐릭터 id → 주인에게 마지막으로 알린 때 */
    guestNoticeAt = new Map<string, number>();
    farm = new Map<string, FarmTileRecord>();
    /** 주인의 농사 레벨 (밭을 읽을 때 — 이웃의 물주기), 이웃이 물을 준 칸 (주인이 들어오면 알리고 비움) */
    ownerFarming = NEIGHBOR_TEND_LEVEL;
    tended = new Set<string>();
    /** 주인 없이 지나간 날을 반영함 — 주인이 들어오면 저장 */
    farmCaughtUp = false;
    /** 주인이 이 섬에 마지막으로 있던 날 */
    ownerDay = 0;
    /** 계절이 지났는데 짚을 덮고 기다리는 칸 수 (아침마다 셈, 주인에게 알리고 0) */
    strawed = 0;
    /** 꾸미기·상자 (농장 룸이 원본. 주인이 바꾸면 주인 경제와 같이 저장) */
    decor = new Map<string, DecorRecord>();
    /** 맵 충돌 + 지나갈 수 없는 꾸미기 */
    grid: CollisionGrid = this.info.grid;
    farmReady: Promise<void> = Promise.resolve();
    /** farmReady가 실패함 (다음에 들어오는 사람이 다시 읽음) */
    farmFailed = false;
    /** 밭만 저장하기는 한 번에 하나 (닫힐 때 진행 중인 저장까지 기다리게) */
    farmChain: Promise<void> = Promise.resolve();
    /** 집 안: 사진마다 받은 ♥ (photoKey → 수, PhotoHeart 표) */
    photoHearts = new Map<string, number>();
    farmDirty = false;
    /** 친구가 밭일을 하는 동안(한 번에 끝나는 처리) — queueEconomySave가 따로 저장하지 않음 */
    jointSave = false;
    stopClock: (() => void) | null = null;
    stopUnlock: (() => void) | null = null;
    stopLanterns: (() => void) | null = null;
    stopMuseum: (() => void) | null = null;
    stopSeasonLanterns: (() => void) | null = null;
    stopFarm: (() => void) | null = null;
    stopStyle: (() => void) | null = null;
    stopRestore: (() => void) | null = null;
    /** 함께 거두기 (features/farmHelp.ts): 계정 → 마지막으로 거둔 때, 함께라고 알린 때 */
    harvests = new Map<string, number>();
    togetherTold = 0;
    /** 섬·집 룸: 주인의 집 고치기·넓히기 (houseLevel.ts — 06:00에 공사가 끝났는지 다시 봄) */
    ownerHouse: HouseStyle | null = null;
    /** 이 룸이 마지막으로 본 시세 날 (market.ts — 바뀌면 아침 알림, -1이면 막 열림) */
    marketDay = -1;
    /** 이 룸이 마지막으로 본 시세 씨앗 읽기 횟수 (늦게 읽히면 접속한 사람들에게 시세를 다시 보냄) */
    marketReady = 0;
    /** 주인 집 소식(farms.onStyle)을 받은 횟수 — 처음 읽기(loadFarm)가 그보다 늦게 끝나면 옛 값으로 덮지 않게 */
    styleEvents = 0;
    stopIsland: (() => void) | null = null;
    stopCoop: (() => void) | null = null;
    stopGreenhouse: (() => void) | null = null;
    stopBarn: (() => void) | null = null;
    // 거래: sessionId → 거래 (양쪽 모두 같은 객체), 신청 "보낸>받는" → 만료 시각
    trades = new Map<string, Trade>();
    invites = new Map<string, number>();
    // 함께 채집 (spawns.ts): 희귀 채집물 id → 처음 주운 시각·주운 캐릭터, 다시 나타날 시각들
    // 반짝이는 자리·땅 파기 자리: 한 사람이 한 번씩, 처음 주운(판) 뒤 잠시 남았다가 사라짐
    rares = new Map<
      string,
      { kind: 'rare' | 'dig'; firstPickAt: number | null; pickedBy: Set<string> }
    >();
    rareRespawns: { at: number; kind: 'rare' | 'dig' }[] = [];
    spawnSeq = 0;
    /** 친해지기 동물: spawn id → 처음 자리 (그 근처만 돌아다님) */
    critterHomes = new Map<string, { x: number; y: number }>();
    /** 지금 시간대의 곤충 (features/bugs.ts) */
    bugs: RoomBugs | null = null;
    /** 방 모두에게 마지막으로 알린 곤충 목록 (tickBugs — 누가 먼저 새 시간대를 읽어도 나머지에게 알리게) */
    bugsTold: RoomBugs | null = null;
    /** 지금 시간대의 새·마지막으로 알린 것 (features/birds.ts) */
    birds: RoomBirds | null = null;
    birdsTold: RoomBirds | null = null;
    /** 지금 벌어진 숨바꼭질 (마을, features/hideSeek.ts) */
    hide: HideGame | null = null;
    /** 동물이 설 수 있는 칸 (spawnSpots, 처음 쓸 때 만듦) */
    walkable: Set<string> | null = null;
    /** 주민 일과 자리 → 실제 칸, 그 칸까지 걸음 수 (자리마다 한 번만 계산) */
    anchorSpots = new Map<string, { x: number; y: number }>();
    /** 잎등 그날 밤 수를 센 게임 날짜 (features/leafLantern.ts) */
    leafDay = -1;
    /** 잎등 밤 21시 알림: 지난번에 본 게임 시(時) (features/leafLantern.ts checkLeafNotice) */
    leafHourSeen = -1;
    /** 계절 소풍 11시 알림: 지난번에 본 게임 시(時) (features/picnic.ts checkPicnicNotice) */
    picnicHourSeen = -1;
    fields = new Map<string, Map<string, number>>();
    /** 큰 나무 등: 남은 체력(소수), 친 캐릭터, 오늘 쓰러졌는지 */
    giant: { id: string; hp: number; hitBy: Set<string>; down: boolean } | null = null;

    override onCreate(options: Partial<JoinOptions> = {}) {
      if (isOwnedMap(mapId) && typeof options.owner === 'string') {
        // 인원 제한이 없는 룸이 자리가 없다고 하면 닫히는 중이라는 뜻 (Room.hasReachedMaxClients)
        this.slot = ctx.ownedRooms.open(`${mapId}:${options.owner}`, () =>
          this.hasReachedMaxClients(),
        );
        if (!this.slot) throw new ServerError(409, OWNED_OPEN_TEXT);
      }
      // 함께 쓰는 맵(마을·숲·해변…)은 아무도 없어도 닫지 않음: 닫혔다가 다시 열리면 반짝이는 자리·땅 파기 자리·
      // 큰 나무가 새로 생겨서, 맵을 나갔다 들어오기만 해도 또 주울 수 있었음 (서버를 다시 켤 때만 새로)
      if (!isOwnedMap(mapId) && !isPrivateMap(mapId)) this.autoDispose = false;
      this.setPatchRate(TICK_MS);
      this.setSimulationInterval(() => this.tick(), TICK_MS);
      this.clock.setInterval(() => void this.saveAll(), ctx.saveIntervalMs ?? SAVE_INTERVAL_MS);
      this.clock.setInterval(() => this.flushEconomies(), ECO_FLUSH_MS);
      // 잎등 밤 21시 알림 (features/leafLantern.ts) — 어느 맵에 있든
      this.clock.setInterval(() => {
        checkLeafNotice(this);
        checkPicnicNotice(this);
      }, 1000);
      this.state.day = clock.today();
      this.state.weather = clock.weather(this.state.day);
      this.state.sky = skyEvent(
        this.state.day,
        this.state.weather as Weather,
        clock.weather(this.state.day - 1),
      );
      // 곤충: 시간대가 바뀌면 새로 (features/bugs.ts)
      if (BUG_MAPS.has(mapId)) this.clock.setInterval(() => tickBugs(this), 1000);
      if (BIRD_MAPS.has(mapId)) this.clock.setInterval(() => tickBirds(this), 500);
      if (kiteCap(mapId, 'sunny')) this.clock.setInterval(() => tickKites(this), 200);
      if (mapId === 'town') this.clock.setInterval(() => tickHide(this), 500);
      // 함께 채집물: 1초마다 사라짐·다시 나타남·큰 나무 체력 회복
      if (
        RARE_SPAWNS[mapId] ||
        GIANTS[mapId] ||
        DIG_SPOTS[mapId] ||
        crittersOn(mapId).length ||
        RESIDENT_MAPS.includes(mapId)
      ) {
        for (const c of crittersOn(mapId))
          for (let i = 0; i < c.count; i++) spawnCritter(this, c.id);
        if (RESIDENT_MAPS.includes(mapId)) syncResidents(this);
        for (let i = 0; i < (RARE_SPAWNS[mapId]?.count ?? 0); i++) spawnRare(this, 'rare');
        for (let i = 0; i < (DIG_SPOTS[mapId]?.count ?? 0); i++) spawnRare(this, 'dig');
        spawnGiant(this);
        // 우산 산책 함께 걷기는 주민이 한 걸음 옮긴 바로 뒤에 판정 (도착한 순간의 내 자리로)
        this.clock.setInterval(() => {
          updateSpawns(this);
          if (this.mapId === 'town') tickWalkTogether(this);
          if (this.mapId === 'beach') tickPalLight(this);
        }, 1000);
        if (this.mapId === 'town')
          this.clock.setInterval(() => tickPalWalks(this), PAL_WALK_STEP_MS);
        // 모닥불 옆에 앉은 사람에게 온기 (features/campfireSit.ts)
        if (this.info.points.campfire) this.clock.setInterval(() => warmSitters(this), 1000);
        if (this.mapId === 'town') {
          this.clock.setInterval(() => restUnderEaves(this), 1000);
          syncLeafNight(this);
          this.clock.setInterval(() => syncLeafNight(this), 1000);
        }
      }

      if (isOwnedMap(mapId) && typeof options.owner === 'string') {
        this.owner = options.owner;
        this.startFarm(options.owner);
        // 잡화점에서 농장을 넓히면 바로 새 땅
        this.stopFarm = ctx.farms.onLevel(options.owner, (level) => (this.state.farmLevel = level));
        // 잡화점에서 벽지·바닥을 바꾸면 열려 있는 집 안도 바로
        // 집 단계·공사도 (섬은 집 겉모습, 집 안은 넓어진 지도)
        this.stopStyle = ctx.farms.onStyle(options.owner, (style) => {
          this.styleEvents++;
          if (mapId === 'house') setHouseStyle(this, style);
          applyOwnerHouse(this, style, clock.today());
        });
        // 운영자가 주인을 되돌리면 열려 있는 섬·집도 그때 꾸미기로 (처음 읽기가 끝난 뒤에)
        this.stopRestore = ctx.farms.onRestore(options.owner, (eco, tiles) => {
          void this.farmReady.then(
            () => {
              showRestored(this, eco, tiles);
              this.bugs = null;
              this.birds = null;
            },
            () => {},
          );
        });
        // 주인이 목공방에서 닭장을 넓히면 손님만 남은 섬에도 (처음 읽기가 끝난 뒤에)
        if (mapId === 'farm')
          this.stopCoop = ctx.farms.onCoop(options.owner, (coop) => {
            void this.farmReady.then(
              () => (this.coop = coop),
              () => {},
            );
          });
        if (mapId === 'farm')
          this.stopGreenhouse = ctx.farms.onGreenhouse(options.owner, (g) => {
            void this.farmReady.then(
              () => (this.greenhouse = g),
              () => {},
            );
          });
        if (mapId === 'farm')
          this.stopBarn = ctx.farms.onBarn(options.owner, (b) => {
            void this.farmReady.then(
              () => (this.barn = b),
              () => {},
            );
          });
        // 주인이 섬 이사를 하면 손님을 마을로 (비면 닫히고 다음에 새 섬으로 열림)
        if (mapId === 'farm')
          this.stopIsland = ctx.farms.onIsland(options.owner, () => onOwnerMoved(this));
        // 주인이 접속했는지 (없으면 방문객은 구경만)·황금 워프: 화면 표시용으로 1초마다
        void this.farmReady.then(
          () => syncOwnerAway(this),
          () => {},
        );
        this.clock.setInterval(() => {
          syncOwnerAway(this);
          syncGoldenWarp(this);
          syncIslandStars(this);
        }, 1000);
        // 반려동물 (features/pet.ts)
        this.clock.setInterval(() => tickPet(this), PET_STEP_MS);
        if (mapId === 'farm')
          this.clock.setInterval(() => {
            tickHens(this);
            tickGreenhouse(this);
            tickBarn(this);
          }, 1000);
        if (mapId === 'farm') this.clock.setInterval(() => tickBarnWalk(this), PET_STEP_MS);
        if (mapId === 'farm') this.clock.setInterval(() => tickPalVisit(this), PAL_WALK_STEP_MS);
      }
      // 황금섬: 나만의 룸, 시간이 끝나면 내 섬으로
      if (isPrivateMap(mapId) && typeof options.owner === 'string') {
        this.goldenOwner = options.owner;
        this.clock.setInterval(() => tickGoldenIsland(this), 1000);
      }

      // 개발 명령으로 시계가 바뀌면 모두에게 알리고 날짜·날씨를 바로 다시 계산
      // 마을 의뢰 해금: 꽃밭 → 모두 기력 최대치 +10 (바로 적용)
      // 장터: 노점 카운터는 지나갈 수 없음 (클라이언트도 같은 marketGrid)
      if (mapId === 'town') this.grid = marketGrid(this.info, ctx.board.isUnlocked('market'));
      // 광장 첫 등불 나무: 마친 사람 수 (늘면 바로)
      if (mapId === 'town') {
        this.state.lanterns = Math.min(65535, ctx.lanterns.count);
        // 마을 전시실: 전시가 바뀌면 마을에 있는 모두에게
        this.stopMuseum = ctx.museum.onChange(() =>
          this.broadcast(MESSAGE.museum, museumMessage(this)),
        );
        this.stopLanterns = ctx.lanterns.onChange(
          (n) => (this.state.lanterns = Math.min(65535, n)),
        );
        this.state.seasonLanterns = Math.min(65535, ctx.seasonLanterns.count);
        this.stopSeasonLanterns = ctx.seasonLanterns.onChange(
          (n) => (this.state.seasonLanterns = Math.min(65535, n)),
        );
      }
      this.stopUnlock = ctx.board.onUnlock((unlock) => {
        if (unlock === 'market' && mapId === 'town') {
          this.grid = marketGrid(this.info, true);
          // 카운터가 들어선 자리에 서 있던 사람은 가장 가까운 빈 칸으로 (갇히지 않게)
          this.state.players.forEach((p) => {
            const to = thawRescue(this.moveGrid(), p, tileCenter(this.info.spawn));
            if (!to) return;
            p.x = to.x;
            p.y = to.y;
          });
        }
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
        // 지난 생일에 선물을 줬으면 주민 감사 편지 (맵을 옮길 때도 — 06시가 이동 중에 지나갔을 수 있음)
        if (sim) void sendBirthdayThanks(this, sim, client.sessionId);
        // 좋아하는 꽃을 세 번 준 주민의 답례 꽃병 (다음 날부터)
        if (sim) void sendFlowerThanks(this, sim, client.sessionId);
        // 새해 첫날 인사 (봄 1~3일, 한 해에 한 번)
        if (sim) void sendNewYear(this, sim, client.sessionId);
        // 단짝이 된 지 한 해마다 기념일 편지, 친한 주민의 안부 편지 (사흘에 한 번)
        if (sim) void this.sendLetters(sim, client.sessionId);
        // 오늘의 귀한 것 (market.ts) — 팔기 창·게시판이 쓸 값
        if (sim) sendMarket(this, sim);
        // 이 맵의 곤충 (bugs.ts)
        if (sim) sendBugs(this, sim);
        // 이 맵의 새, 가방이 차서 못 받은 새 도감 선물 (birds.ts)
        if (sim) sendBirds(this, sim);
        if (sim) giveBirdGift(this, sim);
        if (this.hide) sendHide(this, client);
        // 오늘의 작은 운·먹은 요리의 덤 (boosts.ts)
        if (sim) sendBoosts(this, sim);
        if (sim) sim.helloed = true;
        // 가구 도감 모은 수 보상 (한정 벽지·바닥 — 접속할 때 채운 기록으로 닿았으면 여기서 알림과 함께)
        if (sim) grantBookStyles(this, sim);
        // 마을 이야기 (stories.ts): 6장 동굴 속 상자, 다 마쳤으면 옛 편지 (한 번)
        if (sim) findTownBox(this, sim);
        if (sim) void sendTownLetter(this, sim, client.sessionId);
        if (sim) void sendTown3Mark(this, sim, client.sessionId);
        // 잎등 줄 편지를 보내지 못했으면 다시 (한 번은 서버 키가 지킴)
        if (sim) void sendLeafGarland(this, sim, client.sessionId);
        // 소풍 바구니 편지도 같은 식 (picnic.ts)
        if (sim) void sendPicnicBasket(this, sim, client.sessionId);
        // 접속하지 않은 동안·hello 전에 끝난 집 공사 (정산은 onJoin·checkDay, 알림만 여기서)
        if (sim?.houseNotice) {
          notice(this, client, sim.houseNotice, 'town');
          sim.houseNotice = undefined;
        }
        // 접속하기 전·맵을 옮기는 사이 정산된 출하: 무엇이 팔렸는지 (골드는 이미 받음)
        if (sim) sendShipReport(this, sim, true);
        // 섬을 비운 사이 이웃이 물을 줌 (farm.ts tendedKeys)
        if (this.tended.size && sim?.accountId === this.owner) {
          notice(this, client, tendedNotice(this.tended.size), 'town');
          this.tended.clear();
        }
        if (sim?.accountId === this.owner) this.tellStraw();
        if (!sim?.freshLogin) return;
        sim.freshLogin = false;
        // 오늘 생일인 주민 (residents.ts)
        const bday = birthdayNotice(this.state.day, sim.eco.residents);
        if (bday) notice(this, client, bday, 'town');
        // 계절 축제 중 (봄 꽃·여름 바닷가 springSummerFest.ts · 가을 수확제 · 겨울 별빛 축제)
        const fest = seasonFestNotice(this.state.day, true);
        if (fest) notice(this, client, fest, 'town');
        const lantern = festLanternNoticeFor(this, sim);
        if (lantern) notice(this, client, lantern, 'town');
        // 잎등 밤 (leafLantern.ts): 오늘 밤 예고·지금 잎등 밤
        const leaf = sim ? leafNoticeFor(this, sim, true) : null;
        if (leaf) notice(this, client, leaf, 'town');
        // 계절 소풍 (picnic.ts): 오늘 소풍 예고·지금 소풍 중
        const picnic = sim ? picnicNoticeFor(this, sim, true) : null;
        if (picnic) notice(this, client, picnic, 'town');
        // 아침 인사 산책 (morningWalk.ts): 오늘 누가 마을을 도는지
        const walk = morningWalkNotice(
          clock.time().hour,
          this.state.weather as Weather,
          clock.today(),
        );
        if (walk) notice(this, client, walk, 'town');
        tellLuck(this, sim);
        if (wantsMorningNotice(clock.time().hour, sim.breakfastDay >= clock.today()))
          notice(
            this,
            client,
            morningNotice(
              this.state.weather as Weather,
              clock.time().season,
              clock.weather(this.state.day + 1),
              this.state.sky,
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
        if (sim) sendInventory(this, sim);
      });
      this.onLive(MESSAGE.buy, (client, msg: unknown) => this.handleBuy(client, msg));
      this.onLive(MESSAGE.wardrobe, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) client.send(MESSAGE.wardrobe, wardrobeOf(this, sim) satisfies WardrobeMessage);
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
        (client, msg: unknown) => void handleFestivalEnter(this, client, msg),
      );
      this.onLive(MESSAGE.sleep, (client, msg: unknown) => handleSleep(this, client, msg));
      if (mapId === 'house') {
        this.onLive(MESSAGE.guestbook, (client) => void sendGuestbook(this, client));
        this.onLive(
          MESSAGE.guestLike,
          (client, msg: unknown) => void handleGuest(this, client, msg, 'like'),
        );
        this.onLive(
          MESSAGE.guestNote,
          (client, msg: unknown) => void handleGuest(this, client, msg, 'note'),
        );
        this.onLive(
          MESSAGE.guestErase,
          (client, msg: unknown) => void handleGuestErase(this, client, msg),
        );
        this.onLive(
          MESSAGE.guestReply,
          (client, msg: unknown) => void handleGuestReply(this, client, msg),
        );
      }
      // 꾸미기 밀기·돌리기: 내 집 가구와 내 농장 꾸미기 (농장에서 돌릴 수 있는 것은 눈사람 꾸밈)
      if (isOwnedMap(mapId)) {
        this.onLive(MESSAGE.decorPush, (client, msg: unknown) =>
          handleDecorPush(this, client, msg),
        );
        this.onLive(MESSAGE.decorTurn, (client, msg: unknown) =>
          handleDecorTurn(this, client, msg),
        );
        this.onLive(MESSAGE.photoFrame, (client, msg: unknown) =>
          handlePhotoFrame(this, client, msg),
        );
        this.onLive(
          MESSAGE.photoLike,
          (client, msg: unknown) => void handlePhotoLike(this, client, msg),
        );
      }
      // 가을 수확제: 상태 요청·바구니에 내기 (내기는 마을에서만)
      this.onLive(MESSAGE.harvest, (client, msg: unknown) => void handleHarvest(this, client, msg));
      this.onLive(
        MESSAGE.starlight,
        (client, msg: unknown) => void handleStarlight(this, client, msg),
      );
      this.onLive(MESSAGE.blossom, (client, msg: unknown) => void handleBlossom(this, client, msg));
      this.onLive(MESSAGE.stargaze, (client) => handleStargaze(this, client));
      this.onLive(MESSAGE.leafLantern, (client) => handleLeafLantern(this, client));
      this.onLive(MESSAGE.festLantern, (client) => handleFestLantern(this, client));
      this.onLive(MESSAGE.picnic, (client, msg: unknown) => handlePicnic(this, client, msg));
      // 낚시 대회 상황 (화면이 맵에 들어갈 때 요청)
      this.onLive(MESSAGE.derby, (client) => client.send(MESSAGE.derby, this.ctx.derby.message()));
      this.onLive(MESSAGE.seaside, (client, msg: unknown) => void handleSeaside(this, client, msg));
      this.onLive(MESSAGE.snowball, (client, msg: unknown) => handleSnowball(this, client, msg));
      // 연날리기·요리 대회·숨바꼭질
      this.onLive(MESSAGE.kite, (client, msg: unknown) => handleKite(this, client, msg));
      this.onLive(MESSAGE.kitePull, (client, msg: unknown) => handleKitePull(this, client, msg));
      this.onLive(MESSAGE.cookoff, (client) =>
        client.send(MESSAGE.cookoff, this.ctx.cookoff.message()),
      );
      this.onLive(MESSAGE.cookoffEnter, (client, msg: unknown) =>
        handleCookoffEnter(this, client, msg),
      );
      this.onLive(MESSAGE.hide, (client) => handleHide(this, client));
      this.onLive(MESSAGE.hideFind, (client, msg: unknown) => handleHideFind(this, client, msg));
      this.onLive(MESSAGE.residents, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) sendResidents(this, sim);
      });
      this.onLive(MESSAGE.requests, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) sendRequests(this, sim);
      });
      this.onLive(MESSAGE.requestTurnIn, (client, msg: unknown) =>
        handleRequestTurnIn(this, client, msg),
      );
      this.onLive(MESSAGE.critters, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) sendCritters(this, sim);
      });
      this.onLive(MESSAGE.pet, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) sendPet(sim);
      });
      this.onLive(MESSAGE.petAdopt, (client, msg: unknown) => handlePetAdopt(this, client, msg));
      this.onLive(MESSAGE.petTrick, (client, msg: unknown) => handlePetTrick(this, client, msg));
      this.onLive(MESSAGE.petCollar, (client, msg: unknown) => handlePetCollar(this, client, msg));
      this.onLive(MESSAGE.petWear, (client, msg: unknown) => handlePetWear(this, client, msg));
      this.onLive(MESSAGE.petClothesBuy, (client, msg: unknown) =>
        handlePetClothesBuy(this, client, msg),
      );
      this.onLive(MESSAGE.coop, (client) => handleCoop(this, client));
      this.onLive(MESSAGE.coopAct, (client, msg: unknown) => handleCoopAct(this, client, msg));
      this.onLive(MESSAGE.barn, (client) => handleBarn(this, client));
      this.onLive(MESSAGE.barnAct, (client, msg: unknown) => handleBarnAct(this, client, msg));
      this.onLive(MESSAGE.greenhouse, (client) => handleGreenhouse(this, client));
      this.onLive(MESSAGE.greenhouseAct, (client, msg: unknown) =>
        handleGreenhouseAct(this, client, msg),
      );
      this.onLive(MESSAGE.collection, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (!sim) return;
        sendCollection(this, sim);
        sendDayLog(this, sim);
      });
      this.onLive(MESSAGE.letterKeep, (client, msg: unknown) =>
        handleLetterKeep(this, client, msg),
      );
      this.onLive(MESSAGE.letterCover, (client, msg: unknown) =>
        handleLetterCover(this, client, msg),
      );
      this.onLive(MESSAGE.titles, (client, msg: unknown) => handleTitles(this, client, msg));
      this.onLive(MESSAGE.knitWear, (client, msg: unknown) => handleKnitWear(this, client, msg));
      this.onLive(MESSAGE.outfitBuy, (client, msg: unknown) => handleOutfitBuy(this, client, msg));
      this.onLive(MESSAGE.houseFund, (client, msg: unknown) => handleHouseFund(this, client, msg));
      this.onLive(MESSAGE.market, (client) => handleMarket(this, client));
      this.onLive(MESSAGE.marketFav, (client, msg: unknown) => handleMarketFav(this, client, msg));
      this.onLive(MESSAGE.houseStyle, (client, msg: unknown) =>
        handleHouseStyle(this, client, msg),
      );
      this.onLive(MESSAGE.outfitWear, (client, msg: unknown) =>
        handleOutfitWear(this, client, msg),
      );
      this.onLive(MESSAGE.sell, (client, msg: unknown) => handleSell(this, client, msg, 'sell'));
      this.onLive(MESSAGE.ship, (client, msg: unknown) => handleSell(this, client, msg, 'ship'));
      // 차단·신고
      this.onLive(
        MESSAGE.block,
        (client, msg: unknown) => void handleBlock(this, client, msg, true),
      );
      this.onLive(
        MESSAGE.unblock,
        (client, msg: unknown) => void handleBlock(this, client, msg, false),
      );
      this.onLive(MESSAGE.blocks, (client) => void sendBlocks(this, client));
      this.onLive(MESSAGE.report, (client, msg: unknown) => void handleReport(this, client, msg));
      this.onLive(MESSAGE.unship, (client, msg: unknown) => handleUnship(this, client, msg));
      this.onLive(MESSAGE.discard, (client, msg: unknown) => handleDiscard(this, client, msg));
      this.onLive(MESSAGE.sortBag, (client) => handleSortBag(this, client));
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
      // 함께 농사: 친구에게 밭일 맡기기·거두기 (features/farmHelp.ts)
      this.onLive(MESSAGE.friendHelper, (client, msg: unknown) => {
        void handleFriendHelper(this, client, msg);
      });
      // 이번 주 예쁜 섬 (features/prettyIsland.ts)
      this.onLive(MESSAGE.prettyIslands, (client) => void handlePrettyIslands(this, client));
      this.onLive(
        MESSAGE.photoPublic,
        (client, msg: unknown) => void handlePhotoPublic(this, client, msg),
      );
      // 섬 이사 (features/islandMove.ts)
      this.onLive(
        MESSAGE.islandMove,
        (client, msg: unknown) => void handleIslandMove(this, client, msg),
      );
      // 황금섬 (features/golden.ts)
      this.onLive(MESSAGE.golden, (client, msg: unknown) => handleGolden(this, client, msg));
      // 섬 초대장·내보내기 (features/invites.ts)
      this.onLive(MESSAGE.invites, (client) => void handleInvites(this, client));
      this.onLive(
        MESSAGE.inviteSend,
        (client, msg: unknown) => void handleInviteSend(this, client, msg),
      );
      this.onLive(
        MESSAGE.inviteCancel,
        (client, msg: unknown) => void handleInviteCancel(this, client, msg),
      );
      this.onLive(
        MESSAGE.inviteUse,
        (client, msg: unknown) => void handleInviteUse(this, client, msg),
      );
      this.onLive(MESSAGE.openIslands, (client) => handleOpenIslands(this, client));
      this.onLive(
        MESSAGE.islandOpen,
        (client, msg: unknown) => void handleIslandOpen(this, client, msg),
      );
      this.onLive(
        MESSAGE.islandVisit,
        (client, msg: unknown) => void handleIslandVisit(this, client, msg),
      );
      this.onLive(
        MESSAGE.visitorKick,
        (client, msg: unknown) => void handleVisitorKick(this, client, msg),
      );
      this.onLive(MESSAGE.tradeRequest, (client, msg: unknown) =>
        handleTradeRequest(this, client, msg),
      );
      this.onLive(MESSAGE.tradeAnswer, (client, msg: unknown) =>
        handleTradeAnswer(this, client, msg),
      );
      this.onLive(MESSAGE.tradeOffer, (client, msg: unknown) =>
        handleTradeOffer(this, client, msg),
      );
      this.onLive(MESSAGE.tradeConfirm, (client) => handleTradeConfirm(this, client));
      this.onLive(MESSAGE.tradeCancel, (client) =>
        closeTrade(this, client.sessionId, '상대가 거래를 취소했어요.'),
      );
      this.onLive(MESSAGE.gift, (client, msg: unknown) => handleGift(this, client, msg));
      // 마을 의뢰
      this.onLive(MESSAGE.projects, (client) => {
        void ctx.board.ready.then(() => {
          const sim = this.sims.get(client.sessionId);
          if (sim) client.send(MESSAGE.projects, ctx.board.view(sim.characterId));
        });
      });
      this.onLive(MESSAGE.contribute, (client, msg: unknown) =>
        handleContribute(this, client, msg),
      );
      // 마을 전시실
      this.onLive(MESSAGE.museum, (client) => client.send(MESSAGE.museum, museumMessage(this)));
      this.onLive(MESSAGE.secret, (client, msg: unknown) => handleSecret(this, client, msg));
      this.onLive(MESSAGE.exhibit, (client, msg: unknown) => handleExhibit(this, client, msg));
      // 물가 통발
      this.onLive(MESSAGE.traps, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) sendTraps(this, sim);
      });
      this.onLive(MESSAGE.trapSet, (client, msg: unknown) => handleTrapSet(this, client, msg));
      this.onLive(MESSAGE.trapPull, (client, msg: unknown) => handleTrapPull(this, client, msg));
      // 동굴 구덩이
      this.onLive(MESSAGE.rope, (client, msg: unknown) => handleRope(this, client, msg));
      // 채집·숙련도
      this.onLive(MESSAGE.gather, (client, msg: unknown) => this.handleGather(client, msg));
      this.onLive(MESSAGE.spawnHit, (client, msg: unknown) => handleSpawnHit(this, client, msg));
      // 안 읽은 편지 수: 입장 직후 서버가 먼저 보낸 것을 클라이언트가 놓쳤을 때 다시
      this.onLive(MESSAGE.mailbox, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) void sendMailbox(this, sim);
      });
      this.onLive(MESSAGE.gathered, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) sendGathered(this, sim);
      });
      this.onLive(MESSAGE.note, (client, msg: unknown) => handleNote(this, client, msg));
      this.onLive(MESSAGE.bugCatch, (client, msg: unknown) => handleBugCatch(this, client, msg));
      this.onLive(MESSAGE.birdWatch, (client, msg: unknown) => handleBirdWatch(this, client, msg));
      this.onLive(MESSAGE.fishCast, (client, msg: unknown) => handleFishCast(this, client, msg));
      this.onLive(MESSAGE.fishResult, (client, msg: unknown) =>
        handleFishResult(this, client, msg),
      );
      this.onLive(MESSAGE.craft, (client, msg: unknown) => handleCraft(this, client, msg));
      this.onLive(MESSAGE.smelt, (client, msg: unknown) => handleSmelt(this, client, msg));
      this.onLive(MESSAGE.residentChoice, (client, msg: unknown) =>
        handleResidentChoice(this, client, msg),
      );
      this.onLive(MESSAGE.residentGift, (client, msg: unknown) =>
        handleResidentGift(this, client, msg),
      );
      this.onLive(MESSAGE.errand, (client, msg: unknown) => handleErrand(this, client, msg));
      this.onLive(MESSAGE.plateText, (client, msg: unknown) => handlePlateText(this, client, msg));
      this.onLive(MESSAGE.smelting, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) sendSmelting(this, sim);
      });
      this.onLive(MESSAGE.eat, (client, msg: unknown) => handleEat(this, client, msg));
      this.onLive(MESSAGE.sitFire, (client) => handleSitFire(this, client));
      this.onLive(MESSAGE.drinkTea, (client, msg: unknown) => handleDrinkTea(this, client, msg));
      this.onLive(MESSAGE.sitEaves, (client) => handleSitEaves(this, client));
      this.onLive(MESSAGE.upgrade, (client, msg: unknown) => handleUpgrade(this, client, msg));
      this.onLive(MESSAGE.expand, (client, msg: unknown) => handleExpand(this, client, msg));
      this.onLive(MESSAGE.chestOpen, (client, msg: unknown) => handleChestOpen(this, client, msg));
      this.onLive(MESSAGE.bagTicket, (client, msg: unknown) => handleBagTicket(this, client, msg));
      this.onLive(MESSAGE.bagQuest, (client, msg: unknown) => handleBagQuest(this, client, msg));
      this.onLive(MESSAGE.mailOpen, (client) => void handleMailOpen(this, client));
      // 우편 보내기·받기는 끝날 때(저장 확정)까지를 돌려줌: 그 뒤에 미룬 요청이 차례로 (onLive·sim.hold)
      this.onLive(MESSAGE.mailSend, (client, msg: unknown) => handleMailSend(this, client, msg));
      this.onLive(MESSAGE.mailClaim, (client, msg: unknown) => handleMailClaim(this, client, msg));
      // 주민 답장도 우편과 같은 차례 (끝날 때까지 다른 요청은 미룸)
      this.onLive(MESSAGE.residentReply, (client, msg: unknown) =>
        handleResidentReply(this, client, msg),
      );
      this.onLive(
        MESSAGE.mailDelete,
        (client, msg: unknown) => void handleMailDelete(this, client, msg),
      );
      this.onLive(
        MESSAGE.feedback,
        (client, msg: unknown) => void handleFeedback(this, client, msg),
      );
      this.onLive(MESSAGE.chestMove, (client, msg: unknown) => handleChestMove(this, client, msg));
      this.onLive(MESSAGE.chestLabel, (client, msg: unknown) =>
        handleChestLabel(this, client, msg),
      );
      this.onLive(MESSAGE.skills, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) sendSkills(this, sim);
      });
      this.onLive(MESSAGE.skillPerk, (client, msg: unknown) => handleSkillPerk(this, client, msg));
      // 채팅창의 "/" 명령 = 운영자 명령 (shared/src/gm.ts). 권한은 서버가 매번 확인
      this.onLive(MESSAGE.dev, (client, msg: unknown) => {
        const command = (msg as Partial<DevCommandMessage> | null)?.command;
        if (typeof command === 'string') void handleGm(this, client, command);
      });
    }

    /**
     * 메시지 받기. 같은 계정이 다른 곳에서 새로 접속하면(sessions.claim) 이전 접속은 저장 뒤 끊기는데,
     * 그 사이에 이전 접속이 보낸 요청은 처리하지 않음 (새 접속이 덮어써서 거래·선물이 복제되는 것을 막음)
     */
    onLive(type: string, fn: (client: Client, msg: unknown) => unknown) {
      this.onMessage(type, (client: Client, msg: unknown) => {
        const sim = this.sims.get(client.sessionId);
        if (sim && !ctx.sessions.isActive(sim.accountId, client.sessionId)) return;
        // 섬 주인이 내보낸 손님: 마을로 옮겨 가거나 끊길 때까지 걷기만 (KICK_GRACE 동안 물 주기·채팅 등 막음)
        if (sim?.evicted && type !== MESSAGE.move && type !== MESSAGE.hello) return;
        // 주인이 없는 섬: 방문객은 구경만
        if (this.owner && blockedForLookOnly(this, client, type)) return;
        // 저장이 끝나야 확정되는 일(편지 받기)이 진행 중이면 그 뒤에 차례로
        if (sim?.hold) {
          holdFor(sim, () => {
            if (this.sims.get(client.sessionId) !== sim) return;
            if (!ctx.sessions.isActive(sim.accountId, client.sessionId)) return;
            if (sim.evicted && type !== MESSAGE.move && type !== MESSAGE.hello) return;
            return fn(client, msg);
          });
          return;
        }
        fn(client, msg);
      });
    }

    override async onAuth(
      client: Client,
      options: Partial<JoinOptions> = {},
      context: AuthContext,
    ) {
      beginJoin(client);
      try {
        const claims = await withinJoinWait(client, this.authorize(options, context));
        // 확인하는 사이 끊겼으면 여기서 거절: 통과시키면 Colyseus가 자리만 지우고 빈 룸을 닫지 않음
        if (client.state === ClientState.LEAVING) throw new ServerError(499, '연결이 끊겼어요.');
        return claims;
      } catch (err) {
        tellRefusal(client, err);
        throw err;
      }
    }

    async authorize(options: Partial<JoinOptions>, context: AuthContext) {
      const claims = await ctx.tokens.verify(context.token);
      if (!claims) throw new ServerError(401, '다시 로그인해 주세요.');
      const account = await ctx.store.findAccount(claims.sub);
      if (!account) throw new ServerError(401, '다시 로그인해 주세요.');
      // 차단 안내가 먼저 (차단하면 토큰도 무효가 되지만, 이유를 알 수 있게)
      const ban = banMessage(account);
      if (ban) throw new ServerError(403, ban);
      if (!tokenCurrent(claims, account)) throw new ServerError(401, '다시 로그인해 주세요.');
      // 운영자 페이지 전용 계정은 게임을 하지 않음 (옛 게임 토큰이 남아 있어도)
      if (account.role === 'gm' && !ctx.adminPlays)
        throw new ServerError(
          403,
          '운영자 페이지 전용 계정이에요. 게임은 다른 계정으로 해 주세요.',
        );
      // 점검 중: 운영자만
      if (ctx.schedule.closed && account.role !== 'gm' && account.role !== 'gmplay')
        throw new ServerError(503, '점검 중이에요. 잠시 뒤에 다시 접속해 주세요.');
      if (mapId === 'deep_forest') {
        await ctx.board.ready;
        if (!ctx.board.isUnlocked('bridge'))
          throw new ServerError(
            403,
            '숲 다리가 아직 끊겨 있어요. 마을 의뢰 "숲 다리 수리"를 함께 채워 주세요.',
          );
      }
      // 룸 번호로 바로 들어오면(joinById) 주인을 걸러 주지 않음 — 다른 주인의 출입 자격으로 이 룸에 들어오지 못하게
      if (
        (isOwnedMap(mapId) || isPrivateMap(mapId)) &&
        typeof options.owner === 'string' &&
        options.owner !== (this.owner ?? this.goldenOwner)
      )
        throw new ServerError(403, '그곳으로 갈 수 없어요.');
      if (isPrivateMap(mapId)) {
        const until =
          options.owner === claims.sub ? ctx.golden.visitUntil(claims.sub, Date.now()) : null;
        if (until === null)
          throw new ServerError(403, '황금섬은 황금 워프를 밟았을 때만 갈 수 있어요.');
      }
      if (isOwnedMap(mapId)) {
        if (typeof options.owner !== 'string') throw new ServerError(400, '농장 주인이 없어요.');
        // 내 농장·집, 주인이 나를 친구로 추가해 준 농장·집, 또는 초대장을 써서 받은 출입증
        const pending = ctx.admin.hasPendingFarm(claims.sub, options.owner, mapId);
        if (
          options.owner !== claims.sub &&
          !pending &&
          ctx.visits.kicked(claims.sub, options.owner)
        )
          throw new ServerError(403, '오늘은 이 섬에 다시 갈 수 없어요.');
        const ok =
          options.owner === claims.sub ||
          pending ||
          ctx.visits.has(claims.sub, options.owner) ||
          (await ctx.store.canVisitFarm(options.owner, claims.sub));
        if (!ok)
          throw new ServerError(
            403,
            '나를 친구로 추가했거나 초대장을 보낸 사람의 섬에만 갈 수 있어요.',
          );
      }
      return { ...claims, device: ctx.gmMode.deviceOf(context) } satisfies RoomAuth;
    }

    override async onJoin(client: Client, options: Partial<JoinOptions> = {}, auth?: RoomAuth) {
      const claims = auth ?? (client.auth as RoomAuth);
      try {
        // 있던 곳의 접속을 넘겨받기 전에 (거절되면 이전 접속은 그대로)
        if (isOwnedMap(mapId) && this.guestsFull(client, claims.sub))
          throw new ServerError(403, OWNED_FULL_TEXT[mapId === 'house' ? 'house' : 'farm']);
        // 너무 오래 걸리면 거절. 늦게 이어진 enter는 접속 기록을 잡거나 등록하기 전에 멈춤 (joinRefused·isActive)
        const entering = this.enter(client, options, claims);
        const over = entering
          .then(
            () => {},
            () => {},
          )
          .finally(() => this.entering.delete(client.sessionId));
        this.entering.set(client.sessionId, over);
        await withinJoinWait(client, entering);
      } catch (err) {
        tellRefusal(client, err);
        // 경제를 읽기 전에 멈췄으면 접속한 것으로 남지 않게 (남으면 운영자가 고치지 못함)
        if (!this.sims.has(client.sessionId)) ctx.sessions.release(claims.sub, client.sessionId);
        throw err;
      }
    }

    /** 손님 자리가 다 찼는지: 나보다 먼저 온 다른 손님(계정마다 하나)을 셈. 주인과 운영자가 옮긴 사람은 늘 들어옴 */
    guestsFull(client: Client, me: string): boolean {
      if (!this.owner || me === this.owner) return false;
      if (ctx.admin.hasPendingFarm(me, this.owner, mapId)) return false;
      const guests = new Set<string>();
      for (const c of this.clients) {
        if (c === client) break;
        const id = (c.auth as TokenClaims | undefined)?.sub;
        if (id && id !== me && id !== this.owner) guests.add(id);
      }
      return guests.size >= OWNED_GUEST_MAX;
    }

    /** 아직 끝나지 않은 입장. 등록한 뒤 첫 저장이 멈춰 거절했으면 onLeave가 이것을 기다림 */
    entering = new Map<string, Promise<void>>();

    async enter(client: Client, options: Partial<JoinOptions>, claims: RoomAuth) {
      const character = await ctx.store.findCharacterByAccount(claims.sub);
      if (!character) throw new ServerError(400, '캐릭터를 먼저 만들어 주세요.');
      // 이미 거절한 입장이 늦게 이어졌으면 여기서 멈춤 (그사이 다시 들어온 접속을 밀어내지 않게)
      if (joinRefused(client)) throw new ServerError(503, JOIN_WAIT_TEXT);

      // 같은 계정의 이전 접속(다른 창, 또는 맵 이동 전 룸)이 있으면 그 위치를 먼저 저장하고 끊음
      await ctx.sessions.claim(claims.sub, {
        sessionId: client.sessionId,
        save: async () => {
          // 기다리기 전에 잡아 둠: 그사이 옛 창이 닫혀 onLeave가 목록에서 지워도 남은 것을 저장하게
          const old = this.sims.get(client.sessionId);
          // 떠나는 자리 (새 접속이 포털을 타고 왔다고 하면 여기서 확인)
          this.noteExit(client.sessionId);
          await this.savePlayers([client.sessionId], { force: true });
          // 앞선 저장이 실패해 다시 실을 것(가방·상자·기여)이 남았으면 끊기 전에 다시 저장
          // (안 그러면 새 접속이 DB의 옛 가방과 방에 남은 새 상자를 함께 읽어 물건이 복제·소실됨)
          if (old) await this.flushLeftovers(old);
        },
        kick: () => {
          // 마지막 저장이 끝났으니 이 뒤로는 이 접속의 경제를 저장하지 않음 (isLive)
          const old = this.sims.get(client.sessionId);
          if (old) old.dead = true;
          client.leave(CLOSE_CODE.duplicateLogin);
        },
      });
      // 기다리는 동안 더 새 접속이 들어와 이 접속이 밀려났으면 여기서 멈춤 (낡은 경제를 읽지 않게)
      if (!ctx.sessions.isActive(claims.sub, client.sessionId))
        throw new ServerError(409, '다른 곳에서 다시 접속했어요.');
      // 지난번에 떠날 때 저장하지 못해 맡아 둔 것이 있으면 먼저 저장 (옛 가방을 읽고 이어 하지 않게)
      if (!(await ctx.leftovers.flush(claims.sub))) throw new ServerError(503, LEFTOVER_WAIT_TEXT);
      // 운영자가 이 사람을 고치는 중이면 끝난 뒤에 읽음
      await ctx.sessions.edited(claims.sub);
      // 이전 접속이 방금 저장한 최신 값을 쓰도록 다시 읽음
      const fresh = (await ctx.store.findCharacterByAccount(claims.sub)) ?? character;
      // 앞서 섬을 읽지 못했으면 (옛 룸 저장·DB를 기다리다 넘김) 다시 읽음 — 룸이 남아 있는 동안 계속 막히지 않게
      if (this.farmFailed && this.owner) this.startFarm(this.owner);
      await this.farmReady;
      // 기다리는 일은 날짜를 정하기 전에 (06:00을 넘겨 로딩이 끝나면 어제 기준으로 기력·출하를 계산하지 않게)
      const account = await ctx.store.findAccount(claims.sub);
      const eco = await ctx.store.loadEconomy(fresh.id);
      // 주인: 손님만 있을 때 시작한 밭 저장이 끝난 뒤에 (주인이 밭을 바꿔 가방과 저장한 것을 늦은 옛 밭이 덮지 않게)
      if (this.owner === claims.sub) {
        let chain: Promise<void>;
        do await (chain = this.farmChain).catch(() => {});
        while (chain !== this.farmChain);
      }
      // DB를 기다리는 동안 또 다른 접속이 이 접속을 밀어냈으면 여기서 멈춤 (아직 sim이 없어 dead를 못 붙임 → 낡은 경제를 등록·저장하지 않게)
      if (joinRefused(client) || !ctx.sessions.isActive(claims.sub, client.sessionId))
        throw new ServerError(409, '다른 곳에서 다시 접속했어요.');
      // 기다리는 동안 섬 주인이 나를 내보냈으면 (onAuth 뒤에 내보내기가 겹침) 들어오지 않음
      if (
        this.owner &&
        this.owner !== claims.sub &&
        ctx.visits.kicked(claims.sub, this.owner) &&
        !ctx.admin.hasPendingFarm(claims.sub, this.owner, mapId)
      ) {
        ctx.sessions.release(claims.sub, client.sessionId);
        throw new ServerError(403, '오늘은 이 섬에 다시 갈 수 없어요.');
      }

      const today = clock.today();
      // 운영자가 소환·구출한 사람은 정해 둔 위치에 (막힌 칸이면 평소대로)
      const moved = ctx.admin.takePendingMove(claims.sub, mapId, this.owner);
      // 어디서 왔는지: 마을·숲 같은 함께 쓰는 맵은 방금 떠난 맵의 이 맵 포털(·섬 비행장) 옆이었을 때만 믿음
      // (아무 맵이나 골라 순간 이동하지 못하게). 섬·집은 onAuth가 갈 수 있는지 이미 봤고 도착은 섬 문
      // (친구 창·초대장 비행은 어디서 떠나든 from 'town' → 비행장 도착). 섬·집도 'town'이 아닌 from(집 문 등)은
      // 방금 그 맵의 이 맵 포털 옆에서 떠났을 때만 믿고, 아니면 비행장 도착 (울타리 안 집 문 앞에 바로 내리지 않게)
      const asked = isMapId(options.from) ? options.from : undefined;
      const shared = !isOwnedMap(mapId) && !isPrivateMap(mapId);
      const portalOk =
        !!asked &&
        ctx.sessions.cameFrom(claims.sub, asked, mapId, Date.now(), this.owner ?? undefined);
      const from: MapId | undefined = shared
        ? portalOk
          ? asked
          : undefined
        : asked && (asked === 'town' || portalOk)
          ? asked
          : // 남의 섬·집: from이 없거나 못 믿으면 비행장 (저장된 위치는 다른 섬에서 적은 것일 수 있음)
            asked || (this.owner != null && this.owner !== claims.sub)
            ? 'town'
            : undefined;
      // 포털로 오지 않았으면: 마지막에 있던 맵(다시 접속)·마을(어디서든 돌아갈 곳)·운영자 이동만
      if (shared && !from && !moved && fresh.currentMap !== mapId && mapId !== 'town') {
        ctx.sessions.release(claims.sub, client.sessionId);
        throw new ServerError(403, '그곳으로 바로 갈 수 없어요. 마을로 갈게요.');
      }
      // 동굴 아래층: 그 층까지 밧줄을 건 사람만 (운영자가 옮긴 사람은 그대로)
      if (!moved && !canGoDown(mapId, eco.collection?.caveDepth)) {
        ctx.sessions.release(claims.sub, client.sessionId);
        throw new ServerError(403, '아직 밧줄을 걸지 않은 곳이에요. 구덩이에 밧줄부터 걸어요.');
      }
      const pos =
        moved && !boxBlocked(this.moveGrid(), moved.x, moved.y)
          ? { x: moved.x, y: moved.y }
          : startPosition(this.info, fresh, moved ? undefined : from, this.grid);
      const player = new Player();
      player.name = fresh.name;
      player.look = fresh.look;
      player.x = pos.x;
      player.y = pos.y;
      player.facing = from ? 'down' : asFacing(fresh.facing);
      player.moving = false;
      player.seated = false;
      player.pace = 0;
      player.act = '';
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
        fireDay: fresh.fireDay ?? -1,
        fireWarmth: fresh.fireWarmth ?? 0,
        teaDay: fresh.teaDay ?? -1,
        client,
        eco,
        ecoDirty: false,
        decorDirty: false,
        saveChain: Promise.resolve(),
        pendingLogs: [],
        pendingContributions: [],
        seenReqs: new Set(),
        freshLogin: !from,
        name: fresh.name,
        chat: chatLimiterFor(claims.sub),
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
      player.outfit = wardrobeOf(this, sim).outfit;
      // 내 농장·집: 이 맵의 꾸미기는 이 룸이 원본 (주인 경제의 decor 중 이 맵 것을 같은 내용으로)
      if (this.owner && claims.sub === this.owner)
        sim.eco.decor = withRoomDecor(this, sim.eco.decor);
      this.sims.set(client.sessionId, sim);
      syncPace(this, sim, player);
      if (claims.sub === this.owner) this.saveCaughtUp();
      sim.titles = titlesOfSim(sim);
      player.title = shownTitle(sim.titles, sim.eco.collection?.title);
      // 남의 섬: 이번 주 방문·여행 수첩 도장 / 주가 바뀌었으면 지난주 예쁜 섬 정산
      if (isOwnedMap(mapId)) void recordIslandVisit(this, sim);
      void settlePrettyWeek(this);
      // 내 섬에 들어옴: 오늘 처음이면 황금 워프를 굴림 / 황금섬: 남은 시간 표시
      if (claims.sub === this.owner) goldenOnOwnerJoin(this, client);
      if (this.goldenOwner) tickGoldenIsland(this);
      ctx.social.register({
        accountId: claims.sub,
        characterId: fresh.id,
        name: fresh.name,
        sessionId: client.sessionId,
        where: this.where(),
        send: (type, message) => client.send(type, message),
      });
      if (ctx.gmMode.enter(claims.sub, client.sessionId, claims.device ?? '', claims.tv))
        void ctx.adminService.gmModeLost(claims.sub, fresh.name);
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
        apply: (op) => adminApply(this, client, op),
      });
      // 처음 접속: 시작 골드·아이템 (GAME_DATA.md 1장)
      if (!sim.eco.inventoryReady) {
        for (const item of startItemsFor(clock.time().season)) {
          sim.eco.inventory = addItem(sim.eco.inventory, item.itemId, item.quantity).inventory;
        }
        sim.eco.gold += START_GOLD;
        sim.eco.inventoryReady = true;
        await queueEconomySave(this, sim, [
          { reason: 'start', delta: START_GOLD, balance: sim.eco.gold },
        ]);
      }
      // 출하함에 어제 넣어 둔 것 정산 (접속하지 않은 동안 지난 날 포함)
      await settleShipping(this, sim, today);
      // 화로에서 다 된 주괴 꺼내기
      collectSmelting(this, sim, today, false);
      // 접속하지 않은 동안 끝난 집 공사 (알림은 화면이 받을 준비가 된 뒤 hello에서)
      // (onJoin이 저장을 기다리는 사이 06시가 지나 checkDay가 먼저 끝냈으면 그 알림을 그대로 둠)
      sim.houseNotice = settleHouseBuild(this, sim, today, false) ?? sim.houseNotice;
      // 내 섬·집: 내가 방금 읽은 집 상태가 기준 (룸이 옛 소식·저장 안 된 공사·운영자 복원 전 값을 들고 있어도
      // 가구를 놓는 주인은 저장된 단계의 지도로)
      if (this.owner === claims.sub && (mapId === 'house' || mapId === 'farm')) {
        if (mapId === 'house') setHouseStyle(this, sim.eco.house ?? emptyHouseStyle());
        applyOwnerHouse(this, sim.eco.house, today);
      }
      if (!sim.eco.collection?.filled) {
        noteFound(this, sim, ownedItemIds(this, sim), true);
        sim.eco.collection!.filled = true;
        sim.ecoDirty = true;
      }
      // 가구 도감: 가구 도감이 생기기 전에 가진·놓은 가구 (처음 보는 것만 기록, 알림 없이)
      noteFurniture(this, sim, [...ownedItemIds(this, sim), ...placedKinds(this, sim)], true);
      sendInventory(this, sim);
      // 이미 숙련도 합계가 넘었는데 못 받은 확장권 (기능이 생기기 전 레벨, 가방이 찼던 경우)
      grantTickets(this, sim);
      sendSkills(this, sim);
      sendGathered(this, sim);
      void sendMailbox(this, sim);
      // 맵을 옮겼으면 바로 저장 (서버가 곧 꺼져도 새 맵에서 시작하도록)
      if (fresh.currentMap !== mapId || restored) await this.savePlayers([client.sessionId]);
    }

    override async onLeave(client: Client) {
      // 거래 도중 나가면 아무것도 교환하지 않고 끝냄
      closeTrade(this, client.sessionId, '상대가 자리를 떠나서 거래가 취소됐어요.');
      const sim = this.sims.get(client.sessionId);
      // 떠나는 자리 (다음 룸이 포털을 타고 왔는지 확인할 때). 밀려난 접속은 인계 때 이미 적음
      this.noteExit(client.sessionId);
      if (sim) ctx.social.unregister(sim.accountId, client.sessionId);
      if (sim) ctx.admin.unregister(sim.accountId, client.sessionId);
      if (sim) ctx.gmMode.leave(sim.accountId, client.sessionId);
      // 떠나면 함께 걷기 약속은 끝 (저장을 기다리는 동안 마지막 자리로 보상받지 않게)
      if (sim) cancelWalk(this, sim);
      if (sim) cancelPalWalk(this, sim);
      if (sim) cancelPalVisit(this, sim);
      if (sim) cancelMorningHi(sim);
      // 저장을 기다리는 사이 06시가 지나면 정산 소식은 다음 접속에 (이 화면은 이미 떠남)
      if (sim) sim.helloed = false;
      // 등록한 뒤 입장이 덜 끝난 채 거절했으면 그것부터: 접속 기록을 먼저 놓으면, 늦게 이어진 입장이 새 접속 뒤에
      // 옛 값을 저장함 (등록하기 전이면 스스로 멈추니 기다리지 않음 — 섬 읽기가 멈춘 룸도 닫히게)
      const entering = this.entering.get(client.sessionId);
      if (entering && this.sims.has(client.sessionId)) await entering;
      if (sim) {
        await this.savePlayers([client.sessionId]);
        await sim.saveChain;
        // 기다리는 동안 앞선 저장(축제·마을 의뢰 기여 등)이 실패해 다시 실을 것이 남았으면 한 번 더
        // (안 그러면 가방에서 빠진 물건의 기여가 접속과 함께 사라짐)
        // 접속 인계 중이어도(새 접속이 아직 읽기 전) 남은 것은 저장. 인계가 끝나 밀려난 접속(dead)은 저장하지 않음
        await this.flushLeftovers(sim);
        ctx.sessions.release(sim.accountId, client.sessionId);
      }
      // 손님만 남은 농장은 떠날 때의 농사 레벨로 (있는 동안 오른 것까지)
      if (sim && sim.accountId === this.owner) this.ownerFarming = levelOf(sim.eco.skills.farming);
      this.state.players.delete(client.sessionId);
      this.sims.delete(client.sessionId);
      dropEmptyTies(this);
    }

    /** 맵을 떠나는 자리를 적어 둠 (다음 룸이 from을 믿어도 되는지, sessions.cameFrom) */
    noteExit(sessionId: string) {
      const sim = this.sims.get(sessionId);
      const p = this.state.players.get(sessionId);
      if (!sim || !p || sim.dead) return;
      const airport = mapId === 'farm' ? airportSpot(this.mapData) : undefined;
      // 아직 처리하지 않은 이동 입력까지 걸어 본 자리 (클라이언트는 예측 위치가 포털에 닿자마자 떠남)
      const pos = { x: p.x, y: p.y };
      const vel = { vx: p.vx, vy: p.vy };
      const ice = this.ice();
      for (const msg of sim.queue) {
        const r = stepSlide(
          this.grid,
          ice,
          pos,
          vel,
          decodeInput(msg.input),
          TICK_MS / 1000,
          walkSpeedFor(p.energy, p.pace),
        );
        pos.x = r.x;
        pos.y = r.y;
        vel.vx = r.vx;
        vel.vy = r.vy;
      }
      ctx.sessions.noteExit(sim.accountId, {
        map: mapId,
        ...(this.owner != null ? { owner: this.owner } : {}),
        near: [
          ...new Set([
            ...exitTargets(this.info, p, airport),
            ...exitTargets(this.info, pos, airport),
          ]),
        ],
        at: Date.now(),
      });
    }

    /**
     * 나가거나 다른 곳으로 넘어가기 전: 실패해서 다시 실을 경제·꾸미기·밭·기여가 남았으면 몇 번 더 저장
     * (잠깐 DB가 안 될 때 마지막 저장이 빠지지 않게). 밀려난 접속은 저장하지 않음
     */
    flushLeftovers(sim: Sim): Promise<void> {
      // 나가기와 접속 인계가 겹쳐도 하나만: 한쪽이 맡긴 뒤 다른 쪽이 꾸미기를 뺀 가방만 저장하지 않게
      return (sim.flushing ??= this.flushOnce(sim).finally(() => (sim.flushing = null)));
    }

    async flushOnce(sim: Sim) {
      for (let i = 0; i < LEAVE_SAVE_TRIES; i++) {
        // 다른 쪽(나가기·접속 인계)이 이미 줄 세운 저장이 끝난 뒤에 남은 것을 봄
        // (그 저장이 실패하면 다시 실을 것이 생기는데, 진행 중일 때 보면 "남은 것 없음"으로 끝나서 새 접속이 옛 가방을 읽음)
        // 기다리는 사이 새로 줄 선 저장이 있으면 그것까지
        let chain: Promise<void>;
        do await (chain = sim.saveChain);
        while (chain !== sim.saveChain);
        if (!hasLeftovers(this, sim) || sim.dead) return;
        if (i > 0) await new Promise((r) => setTimeout(r, LEAVE_SAVE_GAP_MS));
        void queueEconomySave(this, sim, []);
        await sim.saveChain;
      }
      // 그래도 안 되면 버리지 않고 맡김 (leftoverSaves.ts — 될 때까지 다시 저장, 그 전에는 다시 접속하지 못함)
      if (hasLeftovers(this, sim) && !sim.dead)
        ctx.leftovers.park(sim.accountId, takeLeftovers(this, sim));
    }

    /** 닫힌 룸: 늦게 읽힌 밭을 받지 않음 */
    gone = false;

    override async onDispose() {
      this.gone = true;
      this.stopClock?.();
      this.stopUnlock?.();
      this.stopLanterns?.();
      this.stopMuseum?.();
      this.stopSeasonLanterns?.();
      this.stopFarm?.();
      this.stopStyle?.();
      const done = () => {
        // 마지막 저장 중에 맡아 둔 것을 포기하거나 주인이 이사하면 이 룸의 밭도 바뀌어야 해서 끝난 뒤에 끊음
        this.stopRestore?.();
        this.stopCoop?.();
        this.stopGreenhouse?.();
        this.stopBarn?.();
        this.stopIsland?.();
        // 이제 같은 주인의 새 룸이 읽어도 됨
        this.slot?.closed();
      };
      try {
        await this.saveAll();
      } finally {
        // 밭을 저장하지 못했으면 될 때까지 자리를 쥐고 다시 (서버 끄기가 기다리지 않게 따로)
        if (this.farmDirty) void this.keepSavingFarm().finally(done);
        else done();
      }
    }

    /** 닫힌 룸의 밭을 다시 저장. 오래 안 되면 포기 — 손님이 거둔 것은 그때그때 같이 저장되므로 잃는 것은 물 준 것 정도 */
    async keepSavingFarm() {
      const until = Date.now() + LEFTOVER_GIVE_UP.ms;
      while (this.farmDirty && Date.now() < until) {
        await new Promise<void>((r) => void setTimeout(r, OWNED_FARM_RETRY.ms).unref());
        await this.saveFarm();
      }
      if (this.farmDirty) console.error(`[save] farm ${this.owner} 닫힌 뒤에도 저장하지 못해 포기`);
    }

    /** 테스트에서 직접 부를 수 있게 공개 */
    tick(now = Date.now()) {
      this.checkDay();
      checkMarketDay(this);
      const dt = TICK_MS / 1000;
      const ice = this.ice();
      for (const [id, sim] of this.sims) {
        const player = this.state.players.get(id);
        if (!player) continue;
        if (player.pace) syncPace(this, sim, player);
        const budget =
          Math.floor(((now - sim.joinedAt) / TICK_MS) * BUDGET_RATE) + BUDGET_SLACK_TICKS;
        let stepped = 0;
        while (sim.queue.length > 0 && sim.processed < budget && stepped < MAX_STEPS_PER_TICK) {
          const msg = sim.queue.shift()!;
          const r = stepSlide(
            this.grid,
            ice,
            player,
            player,
            decodeInput(msg.input),
            dt,
            walkSpeedFor(player.energy, player.pace),
          );
          player.x = r.x;
          player.y = r.y;
          player.vx = r.vx;
          player.vy = r.vy;
          // 집 안 다락 계단·바닥 문을 밟으면 같은 맵 안 다른 구역으로 (houseLevel.ts — 클라이언트 예측도 같은 함수)
          const warp =
            mapId === 'house' ? houseStairWarp(this.state.houseLevel, player, this.grid) : null;
          if (warp) {
            player.x = warp.x;
            player.y = warp.y;
          }
          if (r.facing) player.facing = r.facing;
          player.moving = r.moving;
          // 움직이면 모닥불 자리에서 일어남
          if (r.moving) player.seated = false;
          player.seq = msg.seq;
          sim.processed++;
          stepped++;
        }
        if (stepped) sim.idleTicks = 0;
        else if (++sim.idleTicks >= IDLE_TICKS) player.moving = false;
      }
    }

    /** 오늘 언 물 칸 (눈 오는 날 연못·습지, shared ice.ts). 얼지 않았으면 null */
    ice(): Uint8Array | null {
      return isFrozenWater(mapId, this.state.weather as Weather) ? iceMask(this.mapData) : null;
    }

    /** 걸을 때 쓰는 충돌: 언 날은 얼음 칸도 지나감 (운영자가 옮겨 줄 자리 확인용) */
    moveGrid(): CollisionGrid {
      const ice = this.ice();
      return ice ? withIce(this.grid, ice) : this.grid;
    }

    /** 얼음이 녹았으면(날씨가 바뀜) 물 위에 서 있던 사람을 가장 가까운 땅으로 */
    thaw() {
      if (this.ice()) return;
      this.state.players.forEach((p) => {
        p.vx = 0;
        p.vy = 0;
        const to = thawRescue(this.grid, p, tileCenter(this.info.spawn));
        if (!to) return;
        p.x = to.x;
        p.y = to.y;
      });
    }

    /** 주민 편지: 하나씩 차례로 (둘이 같이 우편함 빈칸을 세어 남겨 둘 칸까지 채우지 않게) */
    async sendLetters(sim: Sim, sessionId: string) {
      await sendPalLetters(this, sim, sessionId);
      if (isLive(this.ctx, sim, sessionId)) await sendResidentLetter(this, sim, sessionId);
    }

    /** 06:00에 날짜가 바뀌면: 기력 회복, 농장 성장 계산. force면 날씨·물 표시도 다시 */
    checkDay(force = false) {
      const today = clock.today();
      if (today === this.state.day && !force) return;
      const newDay = today > this.state.day;
      this.state.day = Math.max(this.state.day, today);
      this.state.weather = clock.weather(this.state.day);
      this.state.sky = skyEvent(
        this.state.day,
        this.state.weather as Weather,
        clock.weather(this.state.day - 1),
      );
      this.thaw();
      if (newDay) {
        for (const [id, sim] of this.sims) {
          // 다른 곳에서 새로 접속하는 중인 접속은 건너뜀 (새 접속이 정산함 — 출하 골드를 두 번 받지 않게)
          if (!isLive(ctx, sim, id)) continue;
          const p = this.state.players.get(id);
          if (p && sim.energyDay < today) {
            p.energy = p.energyMax;
            sim.energyDay = today;
          }
          // 06:00: 오늘 생일인 주민 (residents.ts)
          const bday = birthdayNotice(today, sim.eco.residents);
          if (bday) notice(this, sim.client, bday, 'town');
          const fest = seasonFestNotice(today, false);
          if (fest) notice(this, sim.client, fest, 'town');
          void sendBirthdayThanks(this, sim, id);
          void sendFlowerThanks(this, sim, id);
          void sendNewYear(this, sim, id);
          void this.sendLetters(sim, id);
          // 계절 첫날: 이번 계절 작물·시든 작물 안내 (seasonChange.ts)
          if (isSeasonStart(today))
            notice(this, sim.client, seasonNotice(clock.time().season), 'town');
          // 아침 6시: 아침 인사 산책 (morningWalk.ts) — 오늘 누가 도는지
          const walk = morningWalkNotice(clock.time().hour, this.state.weather as Weather, today);
          if (walk) notice(this, sim.client, walk, 'town');
          // 아침 6시: 오늘의 작은 운 (boosts.ts)
          sendBoosts(this, sim);
          tellLuck(this, sim);
          // 아침 6시: 든든한 아침 알림 (breakfast.ts)
          if (sim.breakfastDay < today)
            notice(
              this,
              sim.client,
              morningNotice(
                this.state.weather as Weather,
                clock.time().season,
                clock.weather(this.state.day + 1),
                this.state.sky,
              ),
              'info',
            );
          // 출하 골드·주괴·집 공사: 가방·골드를 바꾸고 저장함 → 우편 받기처럼 저장이 끝나야 확정되는 일(sim.hold)이
          // 진행 중이면 그 뒤에 (먼저 찍은 저장에 아직 확정 안 된 편지 첨부가 실리지 않게)
          const settle = () => {
            if (this.sims.get(id) !== sim || !isLive(ctx, sim, id)) return;
            collectSmelting(this, sim, today, true);
            // 집 공사는 06:00에 완성 (houseLevel.ts)
            settleHouseBuild(this, sim, today);
            return settleShipping(this, sim, today);
          };
          if (sim.hold) holdFor(sim, settle);
          else void settle();
          // 채집 지점은 06:00에 다시 생김
          sim.hits.clear();
          sendGathered(this, sim);
        }
        // 섬·집: 주인이 없어도 끝난 공사는 오늘부터 보임 (저장은 주인이 들어올 때)
        if (this.ownerHouse) applyOwnerHouse(this, this.ownerHouse, today);
        // 큰 나무 등은 새 날에 새 자리에서 다시
        spawnGiant(this);
        // 손님만 있으면 비어 있던 것과 같음: 이웃이 물을 주고, 저장은 주인이 들어올 때
        const home = this.ownerHere();
        this.advanceTiles(this.farm, today, !home);
        // 농장에 있는 채로 아침을 맞으면 계절이 바뀐 날에만 (날마다 되풀이하지 않게)
        if (home && today % DAYS_PER_SEASON !== 0) this.strawed = 0;
        this.tellStraw();
        if (home) this.ownerDay = today;
        if (this.farm.size > 0) {
          if (home) this.farmDirty = true;
          else this.farmCaughtUp = true;
        }
      }
      for (const rec of this.farm.values()) this.syncTile(rec);
    }

    // ── 농장 ─────────────────────────────────────────────

    startFarm(owner: string) {
      this.farmFailed = false;
      // 다 읽기 전에(기본 지도로) 정한 곤충은 버리고 이 섬의 땅·꾸미기로 다시
      this.farmReady = this.loadFarm(owner).then(() => {
        this.bugs = null;
        this.birds = null;
      });
      // 들어오려던 사람에게는 onJoin이 까닭을 알림 (기다리는 사람이 없어도 서버가 멈추지 않게)
      this.farmReady.catch((err) => {
        this.farmFailed = true;
        console.error(`[farm] ${owner} 섬을 읽지 못함`, err);
      });
    }

    async loadFarm(owner: string) {
      // 방금 닫힌 같은 섬·집 룸이 마지막 저장을 마친 뒤에 읽음 (손님이 물 준 밭을 옛 밭으로 덮지 않게)
      if (this.slot && !(await this.slot.ready(LEFTOVER_WAIT.ms)))
        throw new ServerError(503, OWNED_SAVING_TEXT);
      // 주인이 떠날 때 저장하지 못해 맡아 둔 가방·꾸미기·밭이 있으면 그것부터 (옛 섬을 열지 않게)
      if (!(await ctx.leftovers.flush(owner))) throw new ServerError(503, OWNED_SAVING_TEXT);
      // 읽기 시작 전 기준 (읽는 사이 주인이 벽지·공사를 바꾸면(onStyle) 그 값이 더 새것)
      const events = this.styleEvents;
      const ownerChar = await ctx.store.findCharacterByAccount(owner);
      this.state.ownerName = ownerChar?.name ?? '';
      this.ownerCharacterId = ownerChar?.id ?? null;
      // 농장 = 주인의 섬 (충돌·물·땅·확장 구역 모두 이 지도로)
      if (mapId === 'farm') {
        const layout = islandLayout(ownerChar?.island);
        this.mapData = layout.map;
        this.info = islandInfo(layout.seed);
        this.expansionAreas = layout.expansions;
        this.state.island = layout.seed;
      }
      if (ownerChar) {
        const eco = await ctx.store.loadEconomy(ownerChar.id);
        this.state.farmLevel = eco.farmLevel;
        this.ownerFarming = levelOf(eco.skills.farming);
        this.pet = eco.pet;
        this.petWaits = petWaiting(eco.pet, eco.skills);
        this.coop = eco.coop;
        this.greenhouse = eco.greenhouse;
        this.barn = eco.barn;
        // 읽는 사이 주인이 벽지·공사를 바꿨으면(onStyle) 그 값이 더 새것 → 덮지 않음
        if (this.styleEvents === events) {
          if (mapId === 'house') setHouseStyle(this, eco.house ?? emptyHouseStyle());
          // 집 단계: 집 안은 그 너비의 지도로 (꾸미기 충돌은 아래 syncDecor가 이 지도로 다시 만듦)
          applyOwnerHouse(this, eco.house, clock.today());
        }
        const here = mapId === 'house' ? 'house' : 'farm';
        if (mapId === 'house')
          this.photoHearts = new Map(Object.entries(await ctx.store.photoHearts(ownerChar.id)));
        // 앞서 읽다 만 것(밭 읽기만 실패)이 남아 있으면 비우고: 그사이 되돌린 꾸미기가 둘이 되지 않게
        this.decor.clear();
        for (const d of eco.decor) if (decorMapOf(d) === here) this.decor.set(decorKey(d), d);
        syncDecor(this);
        syncTreeShaken(this, eco.gathered);
      }
      if (mapId !== 'farm') return;
      const tiles = await ctx.store.loadFarm(owner);
      // 기다리던 사람이 모두 거절돼 룸이 닫혔으면 버림 (같은 주인의 새 룸이 그 뒤로 바꾼 밭을 옛 밭으로 덮지 않게)
      if (this.gone) return;
      this.putFarm(tiles);
    }

    /** DB에서 읽은 밭을 룸에 (지나간 날을 반영해서) */
    putFarm(records: FarmTileRecord[]) {
      // 날짜는 다 읽은 뒤에 (읽는 동안 06:00이 지나면, 빈 밭으로 먼저 날이 바뀐 방이 이 밭의 하루를 건너뜀)
      const today = clock.today();
      const loaded = new Map(records.map((rec) => [tileKey(rec.x, rec.y), rec]));
      this.ownerDay = Math.max(0, ...records.map((rec) => rec.day));
      const changed = this.advanceTiles(loaded, today, true);
      syncAllTiles(this);
      // 접속하지 않은 동안 지나간 날을 반영했으면 저장 — 주인이 들어왔을 때만.
      // 손님·거절된 입장이 연 룸이 날짜만 넘겨 저장하면 이웃이 물 줄 날이 하루씩 사라짐 (저장 안 해도 다음에 똑같이 셈)
      if (changed) this.farmCaughtUp = true;
      if (this.ownerHere()) this.saveCaughtUp();
    }

    ownerHere() {
      return !!this.owner && [...this.sims.values()].some((s) => s.accountId === this.owner);
    }

    /** 밭을 오늘까지 (away = 주인이 없었음 → 이웃이 물을 줌). 바뀐 칸이 있으면 true */
    advanceTiles(tiles: Map<string, FarmTileRecord>, today: number, away: boolean): boolean {
      const keys = new Set<string>();
      const farmer = [...this.sims.values()].find((s) => s.accountId === this.owner);
      if (farmer) this.ownerFarming = levelOf(farmer.eco.skills.farming);
      const tend = away
        ? { farmingLevel: this.ownerFarming, keys, away: this.ownerDay + 1 }
        : undefined;
      let changed = false;
      for (const [key, rec] of advanceFarm(
        tiles,
        today,
        clock.weather,
        this.owner ?? '',
        tend,
        this.ownerFarming < NEIGHBOR_TEND_LEVEL,
      )) {
        if (rec !== tiles.get(key)) changed = true;
        if (keys.has(key) && !rec.withered) this.tended.add(key);
        this.farm.set(key, rec);
      }
      if (changed) this.strawed = [...this.farm.values()].filter((t) => strawed(t, today)).length;
      return changed;
    }

    /** 주인이 있으면 짚을 덮고 기다리는 작물을 한 번 알림 */
    tellStraw() {
      if (!this.strawed) return;
      for (const s of this.sims.values())
        if (s.accountId === this.owner) {
          notice(this, s.client, strawNotice(this.strawed), 'town');
          this.strawed = 0;
        }
    }

    /** 주인이 들어옴: 주인 없이 지나간 날을 이제 저장 */
    saveCaughtUp() {
      this.ownerDay = this.state.day;
      if (this.farmCaughtUp) this.farmDirty = true;
      this.farmCaughtUp = false;
    }

    syncTile(rec: FarmTileRecord) {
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
      tile.fert = rec.fert ?? 0;
      if (!this.state.tiles.has(key)) this.state.tiles.set(key, tile);
    }

    handleTool(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      if (!sim || !player || !isUseToolMessage(msg)) return;
      if (!isOwnedMap(mapId)) return notice(this, client, '도구는 농장에서 쓸 수 있어요.', 'error');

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
        return notice(this, client, '너무 멀어요. 2칸 안으로 다가가세요.', 'error');
      }
      this.broadcastAct(client, player, item?.id);

      this.checkDay();
      const guest = !!this.owner && sim.accountId !== this.owner;

      // 꾸미기 놓기 / 낫으로 거두기 (주인만)
      if (item?.kind === 'decor')
        return placeDecor(this, client, sim, msg.slot, msg.x, msg.y, guest);
      const decorHere = decorAt(this, msg.x, msg.y);
      if (decorHere && item?.tool === 'sickle')
        return pickUpDecor(this, client, sim, decorHere, guest);
      // 칠 붓: 내 집 가구 색 바꾸기 (주인만)
      if (decorHere && item?.brush) return paintDecor(this, client, sim, decorHere, guest);
      // 물뿌리개로 꽃 화단: 물 주기 (꽃 교배, 주인만)
      if (decorHere && isFlowerBed(decorHere.kind) && item?.tool === 'water')
        return waterFlowerBed(this, client, sim, decorHere, guest);
      // 맨손·도구가 아닌 것을 들고 꽃 화단: 꽃다발 꺾기 (주인만)
      if (decorHere && isFlowerBed(decorHere.kind) && !item?.tool && !item?.brush && !item?.rod)
        return pickBouquet(this, client, sim, decorHere, guest);
      // 어린 나무: 다 자랐으면 흔들어 열매 (낫이 아닌 무엇을 들고 있어도)
      if (decorHere && isFruitTree(decorHere.kind))
        return shakeTree(this, client, sim, decorHere, guest);
      // 건조대·벌통: 널기·거두기 (주인만)
      if (decorHere && isIslandWork(decorHere.kind))
        return useIslandWork(this, client, sim, decorHere, msg.slot, guest);
      // 어항: 물고기를 들고 Space로 넣기 (주인만)
      if (decorHere && isTank(decorHere.kind) && item && fishById(item.id))
        return putFishInTank(this, client, sim, decorHere, msg.slot, guest);
      // 답례 꽃병: 꽃다발을 들고 Space로 꽂기 (주인만)
      if (decorHere && isFavVase(decorHere.kind) && item && isBouquet(item.id))
        return putBouquetInVase(this, client, sim, decorHere, msg.slot, guest);
      // 눈 오는 날 맨손으로 빈 땅: 눈덩이 (친구 섬에서도)
      if (!item && gatherSnow(this, client, sim, player, msg.x, msg.y)) return;
      // 집 안에서는 가구 놓기·거두기만
      if (mapId === 'house')
        return notice(
          this,
          client,
          decorHere
            ? '낫을 들고 바라보면 거둘 수 있어요.'
            : '가방에서 가구를 고르고 놓을 자리를 바라보세요.',
          'error',
        );

      // 스프링클러 놓기: 갈아 둔 빈 칸에 (주인만)
      const sprinkler = sprinklerKind(item?.id);
      if (sprinkler >= 0) {
        if (guest) return notice(this, client, '스프링클러는 농장 주인만 놓을 수 있어요.', 'error');
        const key = tileKey(msg.x, msg.y);
        const t = this.farm.get(key);
        if (!t || t.crop || t.withered || t.sprinkler || decorAt(this, msg.x, msg.y))
          return notice(this, client, '갈아 둔 빈 땅에 놓을 수 있어요.', 'error');
        const placed = { ...t, sprinkler: true, growth: sprinkler, wateredDay: -1 };
        const { name, around } = sprinklerOf(placed)!;
        // 겹치는 칸은 한 번만 셈. 빈 풀밭·울타리도 셈 (나중에 갈아도 한도를 넘지 않게)
        const wet = sprinkledKeys(new Map(this.farm).set(key, placed).values()).size;
        if (wet > SPRINKLER_WET_MAX)
          return notice(
            this,
            client,
            `스프링클러는 섬에서 ${SPRINKLER_WET_MAX}칸까지만 적실 수 있어요. (지금 ${sprinkledKeys(this.farm.values()).size}칸) 나머지는 물뿌리개로 돌봐 주세요.`,
            'error',
          );
        this.farm.set(key, placed);
        this.farmDirty = true;
        sim.eco.inventory = removeAt(sim.eco.inventory, msg.slot, 1).inventory;
        sim.ecoDirty = true;
        sendUpdate(this, sim, { slots: [msg.slot] });
        syncAllTiles(this);
        return notice(
          this,
          client,
          `${name}를 놓았어요. ${around.length > 4 ? '둘레' : '옆'} ${around.length}칸에 매일 물을 줘요. (섬에서 적시는 칸 ${wet}/${SPRINKLER_WET_MAX})`,
          'info',
        );
      }

      // 비료 뿌리기: 갈아 둔 칸에 (주인만). 갈래마다 다른 덤 (shared farm.ts FERT)
      const fert = fertOf(item?.id);
      if (fert) {
        if (guest) return notice(this, client, '비료는 농장 주인만 뿌릴 수 있어요.', 'error');
        const key = tileKey(msg.x, msg.y);
        const r = fertilize(this.farm.get(key), fert);
        if (!r.ok) return notice(this, client, r.reason, 'error');
        this.farm.set(key, r.tile);
        this.farmDirty = true;
        sim.eco.inventory = removeAt(sim.eco.inventory, msg.slot, 1).inventory;
        sim.ecoDirty = true;
        sendUpdate(this, sim, { slots: [msg.slot] });
        this.syncTile(r.tile);
        return notice(
          this,
          client,
          fert === FERT.fine
            ? '고운 비료를 뿌렸어요. 이 칸에서 반짝 작물이 더 잘 나와요.'
            : fert === FERT.quick
              ? '빠른 비료를 뿌렸어요. 싹이 쑥 올라왔어요!'
              : '비료를 뿌렸어요. 이 칸은 수확 때 2개 나올 확률이 높아요.',
          'info',
        );
      }

      // 구리 괭이·물뿌리개: 앞으로 3칸 한 번에 (첫 칸 실패만 알림)
      const area = item?.area ?? 1;
      const d = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[
        asFacing(player.facing)
      ];
      const changed: number[] = [];
      /** 친구가 심거나 거둔 밭의 주인 */
      const helped = new Set<Sim>();
      this.jointSave = guest;
      try {
        for (let i = 0; i < area; i++) {
          const x = msg.x + d[0]! * i;
          const y = msg.y + d[1]! * i;
          const ok = this.applyTool(
            client,
            sim,
            player,
            msg.slot,
            x,
            y,
            guest,
            i === 0,
            changed,
            helped,
          );
          if (!ok) break;
        }
      } finally {
        this.jointSave = false;
      }
      if (changed.length > 0) {
        sim.ecoDirty = true;
        sendUpdate(this, sim, { slots: changed });
      }
      for (const owner of helped) saveHelped(this, sim, owner);
    }

    /** 칸 하나에 도구 한 번. 실패하면 false (report면 이유를 알림) */
    applyTool(
      client: Client,
      sim: Sim,
      player: Player,
      slotIndex: number,
      x: number,
      y: number,
      guest: boolean,
      report: boolean,
      changed: number[],
      helped: Set<Sim>,
    ): boolean {
      const fail = (text: string) => {
        if (report) notice(this, client, text, 'error');
        return false;
      };
      const key = tileKey(x, y);
      const current = this.farm.get(key);
      const item = itemById(sim.eco.inventory[slotIndex]?.itemId);
      if (decorAt(this, x, y)) return fail('꾸미기가 놓여 있어요. 낫으로 거둘 수 있어요.');
      // 고른 칸의 아이템이 정하는 행동. 다 자란 작물은 무엇을 들고 있든 수확
      let tool: Tool | null = item?.tool ?? (item?.kind === 'seed' ? 'seed' : null);
      const ripe = !!current && isRipe(current);
      if (!tool && ripe) tool = 'sickle';
      if (!tool) return fail('툴바에서 도구나 씨앗을 골라 주세요.');
      // 친구 농장의 손님은 물주기만. 밭일을 맡은 친구는 주인이 같은 섬에 있을 때 갈기·심기·수확도 (features/farmHelp.ts)
      // 거둔 것·수확 숙련도는 밭 주인(keeper) 것
      let keeper = sim;
      if (guest && (ripe || tool !== 'water')) {
        const help = farmHelpFor(this, sim, tool, current, ripe);
        if (typeof help === 'string') return fail(help);
        keeper = help;
      }
      const king = ripe ? kingRow(this.farm, x, y) : null;
      const need = king ? kingYield(king) : 1;
      // 거두기 전에 반짝인지부터 정함 (가방 자리를 그 물건으로 봐야 하니)
      let harvestId = current?.crop ?? '';
      const rollKey = `${this.owner}:${key}`;
      const promised = (t: FarmTileRecord) =>
        heldRolls.get(`${this.owner}:${tileKey(t.x, t.y)}`)?.roll === STAR_SURE;
      let roll = 1;
      if (ripe && !king) {
        const level = levelOf(keeper.eco.skills.farming);
        roll = heldRolls.get(rollKey)?.roll ?? ctx.rand();
        if (roll < starChanceFor(level, current, cropById(harvestId)!))
          harvestId = starItemId(harvestId) ?? harvestId;
      }
      const wanted = king ? kingItems(king, promised) : [{ itemId: harvestId, quantity: 1 }];
      if (ripe && !addItems(keeper.eco.inventory, wanted).ok) {
        const found = itemById(harvestId);
        if (!king) holdRoll(rollKey, found?.star ? STAR_SURE : roll, this.state.day);
        if (found?.star && addItem(keeper.eco.inventory, current.crop!, 1).ok) {
          return fail(
            `${found.name}${josa(found.name, '이')} 나왔어요! ${keeper === sim ? '' : `${keeper.name}님 `}가방에 빈칸을 하나 만들고 거두세요.`,
          );
        }
        if (king)
          return fail(
            `${KING_CROPS[current.crop!]}${josa(KING_CROPS[current.crop!]!, '은')} ${need}개가 나와요. ${keeper === sim ? '' : `${keeper.name}님 `}가방에 자리가 더 있어야 거둘 수 있어요.`,
          );
        return fail(
          keeper === sim
            ? '가방이 가득 찼어요. 자리를 비우고 수확하세요.'
            : `${keeper.name}님의 가방이 가득 차서 거둘 수 없어요.`,
        );
      }
      // 왕 작물: 세 칸을 한꺼번에. 여러 칸 도구도 여기서 멈춤 (막 빈 칸에 물을 주거나 하지 않게)
      if (king) {
        harvestKingRow(this, sim, keeper, king, promised, changed);
        for (const t of king) heldRolls.delete(`${this.owner}:${tileKey(t.x, t.y)}`);
        if (keeper !== sim) helped.add(keeper);
        return false;
      }
      const laid = sprinklerOf(current);
      if (laid && tool === 'sickle' && !addItem(sim.eco.inventory, laid.itemId, 1).ok) {
        return fail('가방이 가득 찼어요. 자리를 비우고 거두세요.');
      }

      const ground = groundOf(this.mapData, x, y);
      const result = useToolOn({
        tool,
        x,
        y,
        cropId: item?.kind === 'seed' ? item.crop : undefined,
        tile: current,
        tillable:
          ground === TILE_GID.SOIL || inExpansion(x, y, this.state.farmLevel, this.expansionAreas),
        waterSource: ground === TILE_GID.WATER,
        frozen: isFrozenWater(mapId, this.state.weather as Weather),
        today: this.state.day,
        season: clock.time().season,
        energy: player.energy,
        water: player.water,
        capacity: item?.capacity,
      });
      if (!result.ok) return fail(result.reason);
      if (result.harvested || result.tile?.crop !== current?.crop) heldRolls.delete(rollKey);

      spend(this, sim, player, 'farming', result.energyCost);
      player.water = result.waterAfter;
      if (result.tile === null) {
        this.farm.delete(key);
        this.state.tiles.delete(key);
        this.farmDirty = true;
        if (laid) {
          const r = addItem(sim.eco.inventory, laid.itemId, 1);
          sim.eco.inventory = r.inventory;
          changed.push(...r.changed);
          syncAllTiles(this);
        }
      } else if (result.tile) {
        this.farm.set(key, result.tile);
        this.syncTile(result.tile);
        this.farmDirty = true;
      }

      if (keeper !== sim && (result.harvested || tool === 'seed')) helped.add(keeper);
      // 인벤토리: 심었으면 씨앗 1개 빼고, 수확했으면 작물 1개 넣기
      if (result.harvested) {
        // 숙련도(농사 Lv4부터)·비료 뿌린 칸이면 2개 (가방에 자리가 있을 때)
        // 함께 거두기: 주인과 친구가 잇따라 같이 거두는 중이면 조금 더
        const alone = harvestDoubleFor(
          harvestDoubleChance(keeper.eco.skills.farming) +
            harvestPerkBonus(keeper.eco.perks) +
            boostFor(this, keeper, 'farming'),
          current?.fert,
          result.harvested,
        );
        const roll = ctx.rand();
        const chance = Math.min(1, alone + harvestTogether(this, sim));
        const extra = roll < chance ? 1 : 0;
        let got = 1 + extra;
        let r = addItem(keeper.eco.inventory, harvestId, got);
        if (!r.ok) {
          got = 1;
          r = addItem(keeper.eco.inventory, harvestId, 1);
        }
        keeper.eco.inventory = r.inventory;
        const slots = [...r.changed];
        noteDid(this, keeper, [[harvestId, got]]);
        const found = itemById(harvestId)!;
        // 알림·친구에게 보내는 글은 거둔 물건 이름으로 (숙련도는 원래 작물 것)
        const picked = { ...result.harvested, id: found.id, name: found.name };
        const both = got > 1 && roll >= alone ? ' (함께 거두기 덤!)' : '';
        // 특기 「씨앗 갈무리」: 가끔 씨앗 하나도 (가방에 자리가 있을 때)
        let seed = '';
        const keep = seedPerkChance(keeper.eco.perks);
        const seedItem =
          keep > 0 && ctx.rand() < keep ? itemById(seedItemId(result.harvested.id)) : undefined;
        if (seedItem) {
          const k = addItem(keeper.eco.inventory, seedItem.id, 1);
          if (k.ok) {
            keeper.eco.inventory = k.inventory;
            noteDid(this, keeper, [[seedItem.id, 1]]);
            slots.push(...k.changed);
            seed = ` · ${seedItem.name} 1개도 챙겼어요`;
          }
        }
        if (keeper === sim) {
          changed.push(...slots);
          notice(this, client, `+${got} ${picked.name}${both}${seed}`, 'harvest');
        } else helpedHarvest(this, sim, keeper, picked, got, slots, undefined, both);
        if (found.star) noteShiny(this, sim, keeper, result.harvested.id);
        gainXp(this, keeper, 'farming', result.harvested.xp);
      } else if (tool === 'seed') {
        sim.eco.inventory = removeAt(sim.eco.inventory, slotIndex, 1).inventory;
        changed.push(slotIndex);
        // 씨앗이 떨어지면 더 심지 않음
        if (!sim.eco.inventory[slotIndex]) return false;
      } else if (result.message && report) {
        notice(this, client, result.message, 'info');
      }
      return true;
    }

    // ── 인벤토리·상점·출하함 ─────────────────────────────

    handleMoveItem(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const { from, to } = (msg ?? {}) as Partial<MoveItemMessage>;
      if (!sim || !inBag(sim.eco.inventory, from) || !inBag(sim.eco.inventory, to)) return;
      sim.eco.inventory = moveSlot(sim.eco.inventory, from, to);
      sim.ecoDirty = true;
      sendUpdate(this, sim, { slots: [from, to] });
    }

    /** 같은 요청 번호면 true (이미 처리함) */
    seen(sim: Sim, req: string): boolean {
      if (sim.seenReqs.has(req)) return true;
      sim.seenReqs.add(req);
      if (sim.seenReqs.size > MAX_SEEN_REQS) {
        sim.seenReqs.delete(sim.seenReqs.values().next().value as string);
      }
      return false;
    }

    /** 이 맵의 이름 붙은 지점(npc_<가게>, shipping_bin) 근처인지 */
    near(client: Client, point: string): boolean {
      const p = this.state.players.get(client.sessionId);
      const target = this.info.points[point];
      if (!p || !target) return false;
      const px = Math.floor(p.x / TILE_SIZE);
      const py = Math.floor(p.y / TILE_SIZE);
      return Math.max(Math.abs(px - target.tileX), Math.abs(py - target.tileY)) <= INTERACT_RANGE;
    }

    handleBuy(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const m = (msg ?? {}) as Partial<BuyMessage>;
      if (!sim || !isReq(m.req) || !isQty(m.quantity) || typeof m.itemId !== 'string') return;
      if (this.seen(sim, m.req)) return;
      const merchant = m.shop === 'merchant';
      if (merchant) {
        // 떠돌이 상인: 장터를 연 뒤 주말에만, 이번 계절 씨앗을 할인
        if (!ctx.board.isUnlocked('market') || !isWeekend(clock.time().day))
          return notice(this, client, '떠돌이 상인은 장터가 열린 뒤 주말에만 와요.', 'error');
        if (!this.near(client, 'npc_merchant'))
          return notice(this, client, '떠돌이 상인 가까이에서 살 수 있어요.', 'error');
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
            ...outdoorDecorStock(),
            ...weeklyDecorStock(clock.now()),
            ...dailyFurnitureStock(clock.now(), clock.epochMs),
            ...setHelperStock(sim.eco.collection?.furniture, clock.now(), clock.epochMs),
            ...rebuyStock(sim.eco.collection?.furniture, clock.now(), clock.epochMs),
          ].find((i) => i.id === m.itemId);
      const item = offer?.item ?? shopItem;
      const unit = offer?.price ?? shopItem?.buyPrice;
      if (!item || !unit) return notice(this, client, '지금은 팔지 않는 물건이에요.', 'error');
      // 마을 상점: 그 물건을 파는 가게 주인 곁에서만 (shared shops.ts sellerOf)
      if (!merchant && !atKeeper(this, client, sellerOf(item) ?? 'produce', '살 수 있어요')) return;
      if (m.price !== undefined && m.price !== unit) {
        // 열린 잡화점이 다시 그리게 시세(날짜)를 보냄 — 화면은 받으면 서버 날짜·지금 계절로 목록을 새로 만듦
        sendMarket(this, sim);
        return notice(this, client, '값이 바뀌었어요. 가게 창을 다시 확인해 주세요.', 'error');
      }
      // 기본 농기구는 잃었을 때 다시 사는 것: 같은 종류(구리·철 포함)가 가방에 있으면 안 삼
      if (item.tool) {
        const have = sim.eco.inventory.find((s) => itemById(s?.itemId)?.tool === item.tool);
        if (have || m.quantity > 1) {
          const name = itemById(have?.itemId)?.name ?? item.name;
          return notice(
            this,
            client,
            `${name}${josa(name, '이')} 이미 가방에 있어요. 농기구는 잃었을 때 하나만 다시 살 수 있어요.`,
            'error',
          );
        }
      }
      const cost = unit * m.quantity;
      if (sim.eco.gold < cost)
        return notice(this, client, `골드가 모자라요. (${cost}G 필요)`, 'error');
      const added = addItem(sim.eco.inventory, item.id, m.quantity);
      if (!added.ok) return notice(this, client, '가방에 자리가 없어요.', 'error');

      sim.eco.inventory = added.inventory;
      sim.eco.gold -= cost;
      void queueEconomySave(this, sim, [
        {
          reason: 'buy',
          delta: -cost,
          balance: sim.eco.gold,
          detail: `${item.id} x${m.quantity}${merchant ? ' (상인)' : ''}`,
        },
      ]);
      sendUpdate(this, sim, { slots: added.changed, gold: true });
      notice(this, client, `${item.name} ${m.quantity}개를 샀어요. (-${cost}G)`, 'info');
    }

    // ── 소셜: 채팅·이모트·친구 ───────────────────────────

    /** 친구 목록에 보일 "있는 곳" */
    where(): string {
      if (mapId === 'farm') return `${this.state.ownerName || '누군가'}의 농장`;
      if (mapId === 'house') return `${this.state.ownerName || '누군가'}의 집`;
      return MAP_NAMES[mapId];
    }

    handleChat(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const me = this.state.players.get(client.sessionId);
      const m = (msg ?? {}) as Partial<ChatSendMessage>;
      if (!sim || !me || !isChatChannel(m.channel) || typeof m.text !== 'string') return;
      const text = filterBadWords(cleanChat(m.text.slice(0, 500)));
      if (!text) return;
      if (sim.mutedUntil > Date.now())
        return notice(
          this,
          client,
          `운영자가 채팅을 금지했어요. (${new Date(sim.mutedUntil).getFullYear() >= 9999 ? '영구' : `${new Date(sim.mutedUntil).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', timeStyle: 'short', dateStyle: 'short' })}까지`})`,
          'error',
        );
      const why = sim.chat.check(text, Date.now());
      if (why) return notice(this, client, why, 'error');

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
        if (!to) return notice(this, client, '그 사람은 지금 접속해 있지 않아요.', 'error');
        if (to.accountId === sim.accountId)
          return notice(this, client, '나에게는 귓속말할 수 없어요.', 'error');
        if (ctx.social.blocks(to.characterId, sim.characterId))
          return notice(this, client, '그 사람에게는 귓속말을 보낼 수 없어요.', 'error');
        to.send(MESSAGE.chat, { channel: 'whisper', from: sim.name, text } satisfies ChatMessage);
        client.send(MESSAGE.chat, {
          channel: 'whisper',
          from: sim.name,
          text,
          to: to.name,
        } satisfies ChatMessage);
      }
    }

    /**
     * 도구를 휘두르는 동작을 근처 사람에게 (본인은 보낼 때 바로 그림).
     * itemId = 든 아이템 → 동작 모양(actPose)만 보냄 (가방 내용은 알리지 않음)
     */
    broadcastAct(client: Client, me: { x: number; y: number }, itemId?: string) {
      const pose = actPose(itemId);
      const out: ActMessage =
        pose === 'hand' ? { session: client.sessionId } : { session: client.sessionId, pose };
      for (const [sid, other] of this.sims) {
        if (sid === client.sessionId) continue;
        const p = this.state.players.get(sid);
        if (p && isNear(me, p)) other.client.send(MESSAGE.act, out);
      }
    }

    handleEmote(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const me = this.state.players.get(client.sessionId);
      const id = (msg as { id?: unknown } | null)?.id;
      if (!sim || !me || emoteIndex(id) < 0) return;
      const now = Date.now();
      if (now - sim.lastEmoteAt < EMOTE_COOLDOWN_MS) return;
      sim.lastEmoteAt = now;
      const out = { session: client.sessionId, id } as EmoteMessage;
      // 나를 차단한 사람에게는 보내지 않음 (채팅과 같음)
      for (const [sid, other] of this.sims) {
        const p = this.state.players.get(sid);
        if (p && isNear(me, p) && !ctx.social.blocks(other.characterId, sim.characterId))
          other.client.send(MESSAGE.emote, out);
      }
      // 맑은 아침 산책 중인 주민 곁에서 손 흔들기: 아침 인사 (morningWalk.ts)
      if (id === 'wave') greetMorningWalker(this, sim, me);
    }

    async handleFriendAdd(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const name = (msg as Partial<FriendAddMessage> | null)?.name;
      if (!sim || typeof name !== 'string') return;
      const trimmed = name.trim().slice(0, NAME_MAX_LENGTH);
      if (!trimmed) return;
      // 2초에 한 번 (이름 찾기·저장이 매번 DB라서)
      const now = Date.now();
      if (!friendAddOk(sim.accountId, now))
        return notice(this, client, '잠시 뒤에 다시 해 주세요.', 'error');
      try {
        const target = await ctx.store.findCharacterByName(trimmed);
        if (!target) return notice(this, client, `'${trimmed}' 이름의 캐릭터가 없어요.`, 'error');
        if (target.id === sim.characterId)
          return notice(this, client, '나 자신은 추가할 수 없어요.', 'error');
        if (
          (await ctx.social.blocksAsync(target.id, sim.characterId)) ||
          (await ctx.social.blocksAsync(sim.characterId, target.id))
        )
          return notice(this, client, '차단한 사이에는 친구로 추가할 수 없어요.', 'error');
        // 이미 친구면 다시 알리지 않음 (같은 사람에게 알림 도배 막기)
        const already = (await ctx.store.friendedBy(target.id)).includes(sim.characterId);
        await ctx.store.addFriend(sim.characterId, target.id);
        notice(this, client, `${target.name}님을 친구로 추가했어요.`, 'social');
        if (!already)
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
        notice(this, client, '친구를 추가하지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
      }
    }

    async handleFriendRemove(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const id = (msg as Partial<FriendRemoveMessage> | null)?.characterId;
      if (!sim || typeof id !== 'string' || id.length > 64) return;
      try {
        await ctx.social.removeFriend(sim.characterId, id);
        await Promise.all([ctx.social.pushFriends(sim.characterId), ctx.social.pushFriends(id)]);
      } catch (err) {
        console.error('[social] 친구 삭제 실패', err);
      }
    }

    // ── 채집·숙련도 ──────────────────────────────────────

    /** 기력 최대치: 150, 꽃밭 의뢰 달성 후 +10 */
    energyMax() {
      return ENERGY_MAX + (ctx.board.isUnlocked('flowers') ? 10 : 0);
    }

    /**
     * 채집 지점에서 채집. 플레이어마다 따로 기억하므로 서로 뺏지 않음.
     * 나무·바위는 도끼·곡괭이로 여러 번 (한 번에 기력 2), 다 치면 아이템과 채집 XP.
     */
    handleGather(client: Client, msg: unknown) {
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
        return notice(this, client, '너무 멀어요. 가까이 가서 채집하세요.', 'error');
      this.broadcastAct(client, player, sim.eco.inventory[m.slot]?.itemId);

      this.checkDay();
      const today = this.state.day;
      const key = gatherKey(mapId, point.id);
      if ((sim.eco.gathered[key] ?? -1) >= today)
        return notice(
          this,
          client,
          '오늘은 이미 채집했어요. 내일 아침 6시에 다시 생겨요.',
          'error',
        );
      const season = clock.time().season;
      if (!gatherAvailableIn(kind, season))
        return notice(this, client, `지금 계절에는 ${kind.name}에서 얻을 게 없어요.`, 'error');

      let need = 1;
      if (kind.tool) {
        const item = itemById(sim.eco.inventory[m.slot]?.itemId);
        if (item?.gatherTool !== kind.tool) return needTool(this, sim, kind.tool);
        if (player.energy < GATHER_ENERGY)
          return notice(this, client, '기력이 없어요. 내일 아침이면 회복돼요.', 'error');
        spend(this, sim, player, 'foraging', GATHER_ENERGY);
        const hits = (sim.hits.get(key) ?? 0) + 1;
        // 구리 도끼·곡괭이는 덜 쳐도 됨
        need = Math.max(1, kind.hits - (item.power ?? 0));
        if (hits < need) {
          sim.hits.set(key, hits);
          client.send(MESSAGE.gatherHit, { pointId: point.id, hits, need });
          return;
        }
      }

      const r = rollGather(
        kind,
        season,
        sim.eco.skills,
        ctx.rand,
        sim.eco.perks,
        boostFor(this, sim, 'foraging'),
      );
      if (!r) return;
      const added = addItem(sim.eco.inventory, r.itemId, r.quantity);
      if (!added.ok) {
        // 마지막 한 번은 남겨 둠 (자리를 비우고 다시 치면 바로 얻음)
        if (kind.tool) sim.hits.set(key, need - 1);
        return notice(this, client, '가방이 가득 찼어요. 자리를 비우고 다시 채집하세요.', 'error');
      }
      sim.hits.delete(key);
      sim.eco.inventory = added.inventory;
      noteDid(this, sim, [[r.itemId, r.quantity]]);
      // 오늘 것만 남김 (지난 날 기록은 이미 다시 생겼으니 필요 없음)
      sim.eco.gathered = Object.fromEntries(
        Object.entries(sim.eco.gathered).filter(([, day]) => day >= today),
      );
      // 황금섬: 한 번 방문(10분) 동안 게임 날짜(06:00)가 바뀌어도 다시 줍지 못하게 다음 날까지 막음
      sim.eco.gathered[key] = mapId === 'golden' ? today + 1 : today;
      gainXp(this, sim, 'foraging', r.xp, false);
      // 행운 굴림: 낮은 확률로 이 맵의 희귀·진귀템, 극악의 확률로 전설템 (rarity.ts)
      const lucky = grantLuck(this, sim, 'normal', 'foraging');
      void queueEconomySave(this, sim, []);
      sendUpdate(this, sim, { slots: [...added.changed, ...lucky] });
      client.send(MESSAGE.gathered, {
        reset: false,
        pointIds: [point.id],
      } satisfies GatheredMessage);
      const name = itemById(r.itemId)?.name ?? r.itemId;
      const bonus = r.doubled ? ' (덤으로 2배!)' : r.rare ? ' (희귀!)' : '';
      notice(this, client, `+${r.quantity} ${name}${bonus}`, 'harvest');
    }

    // ── 저장 ─────────────────────────────────────────────

    /** 바뀐 골드·가방만 바로 저장 큐에 (위치는 saveAll 주기대로) */
    flushEconomies() {
      for (const [id, sim] of this.sims)
        if (
          (sim.ecoDirty || ownsDirtyFarm(this, sim)) &&
          // 우편 받기·보내기가 확정되기 전의 가방·골드는 싣지 않음 (실패해 되돌려도 사본이 저장되지 않게)
          !sim.mailPending &&
          ctx.sessions.isActive(sim.accountId, id)
        )
          void queueEconomySave(this, sim, []);
    }

    async saveAll() {
      // 아직 다 들어오지 않은 접속은 빼고 (첫 저장이 멈춰 거절된 사람 때문에 방 전체의 저장이 기다리지 않게.
      // 그 사람의 저장은 입장·onLeave가 함)
      await this.savePlayers([...this.sims.keys()].filter((id) => !this.entering.has(id)));
      await this.saveFarm();
    }

    /** 주인이 없을 때(손님만 물을 줌, 룸이 닫힘) 농장 칸만. 주인이 있으면 경제 저장에 같이 실림 */
    saveFarm(): Promise<void> {
      return (this.farmChain = this.farmChain.catch(() => {}).then(() => this.saveFarmOnce()));
    }

    async saveFarmOnce() {
      if (!this.owner || !this.farmDirty) return;
      const [ownerId, owner] =
        [...this.sims].find(
          ([id, s]) => s.accountId === this.owner && ctx.sessions.isActive(s.accountId, id),
        ) ?? [];
      if (owner && ownerId) {
        // 주인이 아직 다 들어오지 않음: 그 저장이 멈췄을 수 있으니 기다리지 않음 (밭은 다음 저장에 주인 가방과 함께)
        if (this.entering.has(ownerId)) return;
        void queueEconomySave(this, owner, []);
        return owner.saveChain;
      }
      // 주인이 나가거나 다른 곳으로 옮기며 저장하는 중: 그 저장에 밭도 같이 실림 (300ms 뒤 다시 하는 사이에 밭만 저장하지 않게)
      if ([...this.sims.values()].some((s) => s.accountId === this.owner && !s.dead)) return;
      // 떠난 주인의 가방을 아직 저장하지 못했으면 밭만 먼저 저장하지 않음 (거둔 작물·심은 씨앗이 어긋나지 않게)
      if (!(await ctx.leftovers.flush(this.owner)) || !this.farmDirty) return;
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
    async savePlayers(sessionIds: string[], { force = false } = {}) {
      const ids: string[] = [];
      for (const id of sessionIds) {
        const sim = this.sims.get(id);
        if (!sim || !this.state.players.get(id)) continue;
        if (!force && !ctx.sessions.isActive(sim.accountId, id)) continue;
        if ((sim.ecoDirty || ownsDirtyFarm(this, sim)) && !sim.mailPending)
          void queueEconomySave(this, sim, []);
        ids.push(id);
      }
      if (ids.length === 0) return;
      // 앞선 경제 저장이 모두 끝난 뒤 값을 읽음. 기다리는 동안 새로 줄 선 저장(먹기 등)이 있으면 그것까지
      // (늦게 끝난 먹기 저장이 위치 저장의 더 새 기력을 덮지 않게). 읽고 보내는 것은 같은 차례에
      for (let i = 0; i < 5; i++) {
        const chains = ids.map((id) => this.sims.get(id)?.saveChain);
        await Promise.all(chains);
        if (ids.every((id, k) => this.sims.get(id)?.saveChain === chains[k])) break;
      }
      // 값은 기다린 뒤에 읽음: 기다리는 동안 먹기·맵 이동이 저장한 새 기력·위치를 옛 값으로 덮지 않게.
      // 그 사이 다른 곳에서 새로 접속했으면(맵 이동 포함) 이 접속의 위치는 저장하지 않음
      const updates: PositionUpdate[] = [];
      for (const id of ids) {
        const sim = this.sims.get(id);
        const p = this.state.players.get(id);
        if (!sim || !p) continue;
        if (!force && !ctx.sessions.isActive(sim.accountId, id)) continue;
        // 섬 주인이 내보낸 손님: 다시 접속하면 마을 시작 자리에서
        const town = sim.evicted ? tileCenter(mapInfo('town').spawn) : null;
        updates.push({
          characterId: sim.characterId,
          currentMap: town ? 'town' : mapId,
          x: town?.x ?? p.x,
          y: town?.y ?? p.y,
          facing: p.facing,
          energy: p.energy,
          energyDay: sim.energyDay,
          breakfastDay: sim.breakfastDay,
          fireDay: sim.fireDay,
          fireWarmth: sim.fireWarmth,
          teaDay: sim.teaDay,
          water: p.water,
        });
      }
      if (updates.length === 0) return;
      // 이 저장이 끝나기 전에 들어온 경제 저장(먹기 등)은 뒤에 줄 세움: DB에서 위치 저장이 잠깐 기다리는 사이
      // 먹기 저장이 먼저 확정되면, 늦게 끝난 위치 저장이 새 기력·아침 기록을 옛 값으로 덮음
      const saved = ctx.store.savePositions(updates);
      const settled = saved.then(
        () => {},
        () => {},
      );
      for (const u of updates)
        for (const sim of this.sims.values())
          if (sim.characterId === u.characterId) sim.saveChain = sim.saveChain.then(() => settled);
      try {
        await saved;
      } catch (err) {
        console.error(`[save] ${mapId}: ${updates.length}명 저장 실패`, err);
      }
    }

    welcomeFor(client: Client): WelcomeMessage {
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
