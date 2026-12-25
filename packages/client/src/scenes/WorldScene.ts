import { updateLabelFade } from '../world/labelFade.ts';
import Phaser from 'phaser';
import { type Room } from '@colyseus/sdk';
import {
  isOwnedMap,
  isPrivateMap,
  FREEZING_MAPS,
  type Weather,
  isDecorKind,
  isFruitTree,
  isIslandWork,
  isFlowerBed,
  isUnderlay,
  isWallDecor,
  decorOf,
  decorFoot,
  decorTiles,
  placeAnchor,
  collisionGrid,
  tileBlocked,
  MAP_DATA,
  MAP_LAYERS,
  MAP_NAMES,
  critterById,
  MESSAGE,
  TICK_MS,
  TILE_GID,
  TILE_SIZE,
  arrivalTile,
  createCatch,
  isWeekend,
  encodeInput,
  groundOf,
  islandLayout,
  islandInfo,
  houseInfo,
  houseMapFor,
  houseAreaAt,
  ATTIC_LEVEL,
  houseStairWarp,
  type HouseFloor,
  CLASSIC_ISLAND,
  type Season,
  type ShopKeeperId,
  type TiledMap,
  itemById,
  mapInfo,
  portalAt,
  caveFloor,
  stepSlide,
  sliding,
  onIce,
  type Velocity,
  tileCenter,
  toGameTime,
  walkSpeedFor,
  type CollisionGrid,
  type FishStartMessage,
  type Station,
  type GatherHitMessage,
  type HouseStyleMessage,
  type WardrobeMessage,
  type GatheredMessage,
  type GatherPoint,
  type ProjectsMessage,
  type EmoteId,
  type Facing,
  type MapId,
  type MapInfo,
  type MoveInput,
  type MoveMessage,
  type NoticeMessage,
  type SessionInfo,
  type Vec,
  type HarvestOfferMessage,
  type SnowThrowMessage,
  SNOWBALL_COOLDOWN_MS,
  SNOWBALL_INDOOR_MAPS,
  foodEnergy,
  isBreakfastTime,
  isDish,
  josa,
  type ItemDef,
  toolPose,
  type ToolPose,
  houseWarmth,
  warmthDetail,
  lanternTreeLit,
} from '@mmo/shared';
import { ensureOutfit, idle, lookCode, playIdle, sitFrame, walkKey } from '../art/outfitSprites.ts';
import { placeResidentProps } from '../world/residentProps.ts';
import { setShopSeason } from '../world/shopView.ts';
import { audio } from '../audio/engine.ts';
import { joinMap, muteRoom, type MapConnection, type NetStatus } from '../network.ts';
import { showIslandTipOnce } from '../ui/islandTip.ts';
import { logout } from '../ui/auth.ts';
import { FarmView } from '../world/farmView.ts';
import { InventoryUI } from '../ui/inventory.ts';
import { TradePanel, type TradeMode } from '../ui/trade.ts';
import type { SocialUI } from '../ui/social.ts';
import { FeedbackUI } from '../ui/feedback.ts';
import { MailPanel } from '../ui/mail.ts';
import { GuestbookPanel } from '../ui/guestbook.ts';
import { TouchControls, isTouchDevice } from '../ui/touch.ts';
import { BoardPanel } from '../ui/board.ts';
import { SkillsPanel } from '../ui/skills.ts';
import { FishingUI } from '../ui/fishing.ts';
import { CraftPanel } from '../ui/craft.ts';
import { ChestPanel } from '../ui/chest.ts';
import { DecorView } from '../world/decorView.ts';
import { drawDressing, mapLights } from '../world/mapDressing.ts';
import { UNPAINTED_MAPS, drawGroundPaint } from '../world/groundPaint.ts';
import { WardrobePanel } from '../ui/wardrobe.ts';
import { CollectionPanel } from '../ui/collection.ts';
import { BakedLayer } from '../world/bakedLayer.ts';
import { HousePaint } from '../world/housePaint.ts';
import { HouseExterior } from '../world/houseExterior.ts';
import { HouseBeam } from '../world/houseBeam.ts';
import { AtticVeil, addAttic } from '../world/atticView.ts';
import { SetGlow } from '../world/setGlow.ts';
import { NightWindows, windowSpots } from '../world/nightWindows.ts';
import { NightGlow, glowLayout, lanternLights } from '../world/nightGlow.ts';
import { CaveView } from '../world/caveView.ts';
import { ShoreLife } from '../world/shoreLife.ts';
import { firstStepsFor, type FirstSteps } from '../ui/firstSteps.ts';
import type { StargazeUI } from '../ui/stargaze.ts';
import type { StargazeView } from '../world/stargazeView.ts';
import { helpPanel } from '../ui/help.ts';
import { worldZoom } from '../world/zoom.ts';
import { SceneFx } from '../world/sceneFx.ts';
import { drawBuildingShade } from '../world/buildingShade.ts';
import { FestivalDecor } from '../world/festivalDecor.ts';
import type { PartyView } from '../world/partyView.ts';
import type { LanternTreeView } from '../world/lanternTreeView.ts';
import type { PicnicView } from '../world/picnicView.ts';
import type { FestView, StarlightView } from '../world/festView.ts';
import { WinterView } from '../world/winterView.ts';
import { TreeView, treeLook } from '../world/treeView.ts';
import { MapLife } from '../world/mapLife.ts';
import { Puddles, mustPuddles } from '../world/puddles.ts';
import { SnowSteps, sweepingAt } from '../world/snowSteps.ts';
import { PropView, UNPROPPED_MAPS } from '../world/propView.ts';
import { SunShadows, shadowCasters, sunCast } from '../world/sunShadow.ts';
import { ScatterView } from '../world/scatter.ts';
import { SpawnView } from '../world/spawnView.ts';
import { DARK_MAPS, INDOOR_MAPS, lightLevel, type LightSource } from '../world/ambience.ts';
import { setEscFallback, topPanel, typingInField, worldInputBlocked } from '../ui/panelStack.ts';
import { ResidentChatPanel } from '../ui/residentChat.ts';
import type { TeaPanel } from '../ui/teaPanel.ts';
import {
  WORLD_FONT,
  WORLD_STROKE,
  worldTextSize,
  textResolution,
  setWorldTextZoom,
  resizeWorldTexts,
} from '../world/worldText.ts';
import {
  CAMERA_DEADZONE,
  FEET_DY,
  HEAD_DY,
  NAME_DY,
  FURNITURE_LIGHTS,
  INTERP_DELAY_MS,
  type KeyName,
  type MeStatus,
  type PlayerState,
  type Remote,
  type WorldData,
  asFacing,
} from './worldTypes.ts';
import { attach as attachImpl } from './worldConnection.ts';
import { createUi as createUiImpl } from './worldUi.ts';
import { eatWaste, useOnResident } from './worldUse.ts';
import { boxOf, liftOverlaps } from '../world/declutter.ts';
import { keyBinds } from '../ui/keyBinds.ts';
import { onGamepadFirstSeen, pollGamepad, promptLabel, type PadMove } from '../ui/gamepad.ts';
import {
  nearSpot as nearSpotImpl,
  furnitureTarget as furnitureTargetImpl,
  turnTarget as turnTargetImpl,
  pushFurniture as pushFurnitureImpl,
  turnFurniture as turnFurnitureImpl,
  tankTarget as tankTargetImpl,
  nearBed as nearBedImpl,
  sleepFade as sleepFadeImpl,
  nearChest as nearChestImpl,
  interact as interactImpl,
  updateSpots as updateSpotsImpl,
  onMailbox as onMailboxImpl,
  onProjects as onProjectsImpl,
} from './worldInteract.ts';
import {
  cast as castImpl,
  onFishStart as onFishStartImpl,
  fishTick as fishTickImpl,
  createNodes as createNodesImpl,
  refreshNodes as refreshNodesImpl,
  gatherTarget as gatherTargetImpl,
  toolReady as toolReadyImpl,
  hitSpawn as hitSpawnImpl,
  gather as gatherImpl,
  onGathered as onGatheredImpl,
  onGatherHit as onGatherHitImpl,
  useTool as useToolImpl,
} from './worldGather.ts';
import {
  showSelf as showSelfImpl,
  reconcile as reconcileImpl,
  addRemote as addRemoteImpl,
  pushSnapshot as pushSnapshotImpl,
  removeRemote as removeRemoteImpl,
  renderRemotes as renderRemotesImpl,
  playAct as playActImpl,
} from './worldRemotes.ts';
import {
  showGoldenWarp as showGoldenWarpImpl,
  checkGoldenWarp as checkGoldenWarpImpl,
  showBubble as showBubbleImpl,
  showEmote as showEmoteImpl,
  updateBubbles as updateBubblesImpl,
  paintHouse as paintHouseImpl,
  houseTarget as houseTargetImpl,
  houseAction as houseActionImpl,
} from './worldOverlays.ts';
import { FishingFx } from '../world/fishingFx.ts';
import { addShadow, attachSteps, dustKindAt, placeShadow } from '../world/footFx.ts';
import {
  UMBRELLA_NAME_LIFT,
  attachWear,
  hasUmbrella,
  setWeatherWear,
  wearFor,
} from '../world/weatherWear.ts';
import { attachToolFx } from '../world/toolFx.ts';
import type { LighthouseView } from '../world/lighthouseView.ts';
import type { CampfireView } from '../world/campfire.ts';
import type { TeaStallView } from '../world/teaStall.ts';
import type { NearSounds } from '../world/nearSounds.ts';
export type { MeStatus, WorldData, WorldStatus } from './worldTypes.ts';

/** 휴대폰 세로에서 캐릭터를 화면 가운데보다 이만큼(화면 px) 위에 둠 (아래 조작 버튼 높이의 절반쯤) */
const PORTRAIT_LIFT_PX = 150;
/** 동굴에서 내 둘레 등불 크기 (ambience.ts HOLE_WORLD_PX 배수) */
const CAVE_LANTERN_SIZE = 1.5;

export class WorldScene extends Phaser.Scene {
  mapId!: MapId;
  info!: MapInfo;
  keys!: Record<KeyName, Phaser.Input.Keyboard.Key>;

  // 내 캐릭터 (예측)
  sprite!: Phaser.GameObjects.Sprite;
  /** 장면 효과 (위아래 흐림·번짐·색감 — HUD 장면이 매 프레임 apply) */
  sceneFx?: SceneFx;
  label!: Phaser.GameObjects.Text;
  prev: Vec = { x: 0, y: 0 };
  curr: Vec = { x: 0, y: 0 };
  facing: Facing = 'down';
  moving = false;
  /** 모닥불 옆에 앉아 있음 — 서버가 앉혔을 때 켜지고, 내가 움직이면 바로 꺼짐 (서버도 움직이면 일으킴) */
  seated = false;
  /** 서버 상태의 seated (꺼짐→켜짐으로 바뀔 때만 앉음 — 늦게 온 옛 값으로 다시 앉지 않게) */
  private serverSeated = false;
  look = 0;
  /** 내가 입은 옷 코드 */
  skin = '';
  energy = 150;
  energyMax = 150;
  session!: SessionInfo;
  // 농장
  farmView!: FarmView;
  inv!: InventoryUI;
  trade!: TradePanel;
  /** 상호작용 지점 (잡화점 주인·출하함)과 머리 위 "E" 안내 */
  board!: BoardPanel;
  skills!: SkillsPanel;
  fishingUi!: FishingUI;
  /** 물에 뜬 찌·입질·잡기 효과 (world/fishingFx.ts) */
  fishingFx!: FishingFx;
  /** 마지막으로 낚싯대를 던진 물 칸 (찌 자리) */
  castTile: { x: number; y: number } | null = null;
  craft!: CraftPanel;
  /** 보관 상자 창, 꾸미기 그림, 맵 충돌 + 꾸미기 (농장) */
  chest!: ChestPanel;
  mail!: MailPanel;
  /** 집 방명록 (집 안에서만) */
  guestbook: GuestbookPanel | null = null;
  guestbookLabel: Phaser.GameObjects.Text | null = null;
  /** 휴대폰·태블릿이면 조이스틱과 버튼 */
  touch: TouchControls | null = null;
  /** 우편함 그림 (편지가 오면 깃발) */
  mailbox: Phaser.GameObjects.Sprite | null = null;
  decorView!: DecorView;
  /** 집 안 세트 가구 효과 (world/setGlow.ts) */
  setGlow: SetGlow | null = null;
  grid!: CollisionGrid;
  chestHint!: Phaser.GameObjects.Text;
  bedHint!: Phaser.GameObjects.Text;
  turnHint!: Phaser.GameObjects.Text;
  spawnHint!: Phaser.GameObjects.Text;
  /** 말 걸기 안내가 대신 이름을 보여 주는 주민 이름판 (world/labelFade.ts에서 숨김) */
  hintLabel: Phaser.GameObjects.Text | null = null;
  /** 지금 낚시 중 (입질 기다림 → 미니게임 → 서버 판정) */
  fishing: {
    start: FishStartMessage;
    phase: 'wait' | 'play' | 'sent';
    biteAt: number;
    game: ReturnType<typeof createCatch> | null;
    toggles: number[];
    holding: boolean;
    /** 결과를 보낸 시각 (판정이 오지 않으면 FISH_RESULT_TIMEOUT_MS 뒤 그만) */
    sentAt?: number;
  } | null = null;
  /** 농장 확장 땅 (흙 그림), 등대 불빛 */
  expansion: Phaser.GameObjects.Image[][] = [];
  lighthouse: LighthouseView | null = null;
  /** 바닷가 모닥불 (맵 점 'campfire') */
  campfire: CampfireView | null = null;
  /** 마을 처마 찻집 (비 오는 저녁, shared teaStall.ts) */
  teaStall: TeaStallView | null = null;
  /** 가까이 가면 커지는 소리 (모닥불·물가), 바깥 맵만 */
  nearSounds: NearSounds | null = null;
  /** 가까운 소리를 마지막으로 맞춘 시각 (ms) */
  nearSoundsAt = 0;
  /** 등대언덕 별 보기 안내 (겨울 맑은 밤) */
  stargazeView: StargazeView | null = null;
  stargazeUi!: StargazeUI;
  /** 함께 채집물 (희귀·큰 나무) */
  spawnView!: SpawnView;
  /** 옷장 (서버가 보낸 것) */
  wardrobe: WardrobeMessage | null = null;
  /** 집 고치기 (잡화점 탭) */
  houseStyle: HouseStyleMessage | null = null;
  /** 집 안: 그린 집 단계 (houseLevel.ts). 룸이 다른 단계를 알려 주면 다시 그림 */
  houseLevel = 0;
  /** 집 안: 지금 카메라가 다락 구역을 보는지 (houseLevel.ts houseAreaAt) */
  /** 집 안 지금 층 (거실·작은 방 / 다락 / 지하 — houseLevel.ts houseAreaAt) */
  houseFloor: HouseFloor = 'main';
  /** 다락 집: 지금 층 밖 가리개 (world/atticView.ts) */
  atticVeil: AtticVeil | null = null;
  /** 섬: 집 겉모습 (공사 비계·넓힌 집 장식, world/houseExterior.ts) */
  houseExterior: HouseExterior | null = null;
  /** 집 안: 작은 방 대들보 (상량, world/houseBeam.ts) */
  houseBeam: HouseBeam | null = null;
  /** 집 안: 벽지·바닥을 바꿔 그릴 바닥·장식 레이어 */
  houseLayers: Phaser.Tilemaps.TilemapLayer[] = [];
  /** 그림 한 장으로 구운 바닥·장식 레이어 (타일을 바꾸면 redraw) */
  bakedLayers: BakedLayer[] = [];
  /** 집 안 빽빽한 도트 벽·바닥 (world/housePaint.ts, 집 안에서만) */
  housePaint: HousePaint | null = null;
  /** 밤 창문 (바깥은 불 켜진 창, 집 안은 밤하늘 창) */
  nightWindows: NightWindows | null = null;
  /** 바깥 맵 집의 벽 등불·창 아래 불빛 번짐 */
  nightGlow: NightGlow | null = null;
  /** 동굴 빽빽한 도트: 바닥·바위 벽 그림, 수정·버섯·물방울 */
  caveView: CaveView | null = null;
  /** 물가 빽빽한 도트: 물거품·잔물결, 조개·게, 연잎·부들, 잠자리 (바깥 맵만) */
  shoreLife: ShoreLife | null = null;
  /** 처음 온 사람 안내 (ui/firstSteps.ts, 게임에 하나) */
  firstSteps: FirstSteps | null = null;
  wardrobePanel!: WardrobePanel;
  collection!: CollectionPanel;
  /** 밤에 켜지는 맵 장식 (가로등·창문) */
  staticLights: LightSource[] = [];
  /** 채집 지점 그림 (이름 → 그림), 오늘 이미 채집한 지점 */
  nodes = new Map<string, { point: GatherPoint; sprite: Phaser.GameObjects.Sprite }>();
  gathered = new Set<string>();
  /** 깊은숲 문 안내를 너무 자주 띄우지 않게 */
  gateNoticeAt = 0;
  /** 마을 의뢰 해금 (market 등) — 장터 노점·떠돌이 상인 표시 */
  unlocks: string[] = [];
  market: Phaser.GameObjects.GameObject[] = [];
  merchant: Phaser.GameObjects.GameObject[] = [];
  /** 마을 의뢰 3 "광장 꽃밭 가꾸기" 달성 후 광장 화분 */
  flowers: Phaser.GameObjects.Image[] = [];
  festivalDecor: FestivalDecor | null = null;
  /** 주민 생일 잔치 장식 (마을) */
  party: PartyView | null = null;
  /** 광장 첫 등불 나무 (town만) */
  lanternTree: LanternTreeView | null = null;
  /** 계절 소풍 돗자리 (town만) */
  picnicView: PicnicView | null = null;
  /** 가을 수확제 바구니 (마을) */
  /** 계절 축제 (마을): 가을 수확제 바구니·겨울 별빛 트리 */
  harvestView: FestView | null = null;
  starlightView: StarlightView | null = null;
  /** 봄 꽃 축제 꽃수레·여름 바닷가 축제 모래성 (수확 바구니 자리, 계절이 달라 하나만 보임) */
  blossomView: FestView | null = null;
  seasideView: FestView | null = null;
  winterView: WinterView | null = null;
  /** 큰 나무 그림 (world/treeView.ts — 캐릭터와 앞뒤를 맞춤, 잎 뒤면 반투명) */
  treeView: TreeView | null = null;
  /** 굴뚝 연기·나비·키 큰 풀·물결·분수 물방울 (world/mapLife.ts — 바깥 맵만) */
  mapLife: MapLife | null = null;
  /** 비 웅덩이 (world/puddles.ts — 바깥 맵만) */
  puddles: Puddles | null = null;
  /** 눈 발자국·눈 쓸기 눈가루 (world/snowSteps.ts — 눈이 쌓이는 맵만) */
  snowSteps: SnowSteps | null = null;
  /** 가로등·안내판·덤불·우물 같은 큰 소품 그림 (world/propView.ts — 집 안 빼고) */
  propView: PropView | null = null;
  /** 해를 따라 움직이는 큰 나무·소품 그림자 (world/sunShadow.ts — 바깥 맵만) */
  sunShadows: SunShadows | null = null;
  /** 칠한 땅 (계절이 바뀌면 다시 칠함 — world/groundPaint.ts) */
  groundPaint: { setSeason(season: Season): void } | null = null;
  /** 풀밭의 들꽃·고사리·버섯·낙엽 (world/scatter.ts) */
  scatterView: ScatterView | null = null;
  /** 내 섬의 황금 워프 (golden.ts): 칸·그림, 밟았다고 보낸 시각 */
  goldenWarp: {
    x: number;
    y: number;
    sprite: Phaser.GameObjects.Sprite;
    label: Phaser.GameObjects.Text;
  } | null = null;
  goldenSentAt = 0;
  spots: {
    mode: TradeMode | 'board' | Station | 'mailbox' | 'guestbook' | 'dock' | 'airport' | 'tea';
    /** 마을 상점의 가게 주인 (mode 'shop') */
    keeper?: ShopKeeperId;
    tileX: number;
    tileY: number;
    hint: Phaser.GameObjects.Text;
  }[] = [];
  target!: Phaser.GameObjects.Rectangle;
  residentChat!: ResidentChatPanel;
  /** 처마 찻집 창 (ui/teaPanel.ts) */
  teaPanel!: TeaPanel;
  lastToolAt = 0;
  /** 마지막으로 눈덩이를 던진 때 (서버 SNOWBALL_COOLDOWN_MS와 같게 — 빨리 눌러 버려지는 것 막기) */
  lastSnowAt = 0;
  /** 쿨다운이 끝나기 직전에 누른 사용 버튼 (끝나면 한 번 실행) */
  queuedAct: Phaser.Time.TimerEvent | null = null;
  retryAct: () => void = () => {};
  lastBits = 0;
  /** 얼음 위 미끄러지는 속도 (shared ice.ts). 땅 위에서는 0 */
  vel: Velocity = { vx: 0, vy: 0 };
  /** 오늘 언 물 칸 (눈 오는 날, worldConnection이 날씨를 받을 때 정함). 없으면 null */
  ice: Uint8Array | null = null;
  seq = 0;
  pending: MoveMessage[] = [];
  acc = 0;
  /** 서버가 내 위치를 알려 주기 전(또는 연결 실패 전)에는 움직이지 않음 → 시작 위치가 어긋나지 않게 */
  ready = false;
  leaving = false;
  /** create가 불릴 때마다 증가. 이전 맵의 늦게 도착한 연결을 버리는 데 씀 */
  generation = 0;

  // 네트워크
  room: Room | null = null;
  remotes = new Map<string, Remote>();
  social!: SocialUI;
  feedback!: FeedbackUI;
  /** 지금 들어와 있는 농장의 주인 (없으면 내 농장 또는 마을) */
  owner: string | undefined;
  /** 이 장면을 연 값 (섬이 다르면 같은 값 + 섬으로 다시 염) */
  lastData: WorldData = { map: 'town' };
  /** farm: 그리고 있는 섬 시드 */
  island: string | undefined;
  /** 이 장면의 지도 (농장은 주인의 섬) */
  mapData!: TiledMap;
  /** 머리 위 말풍선·이모트 (sessionId → 그림, 사라질 시각) */
  bubbles = new Map<
    string,
    {
      obj: Phaser.GameObjects.GameObject & {
        setPosition(x: number, y: number): unknown;
        setDepth(d: number): unknown;
        depth: number;
      };
      until: number;
      dy: number;
    }[]
  >();

  constructor() {
    super('world');
  }

  create(data: WorldData) {
    this.mapId = data.map;
    // 맵에 들어올 때마다 하나씩 (HUD가 보고 이름 띠를 띄움 — 같은 맵에 다시 들어와도·섬 이사로 다시 시작해도)
    this.registry.set(
      'mapEnterSeq',
      ((this.registry.get('mapEnterSeq') as number | undefined) ?? 0) + 1,
    );
    this.lastData = data;
    const generation = ++this.generation;
    // 농장 = 주인의 섬: 넘겨받은 시드 → 내 농장이면 로그인 때 받은 내 섬 → 모르면 classic (룸이 알려 주면 다시 그림)
    const session = this.registry.get('session') as SessionInfo | undefined;
    const mine = !data.owner || data.owner === session?.accountId;
    this.island =
      data.map === 'farm'
        ? (data.island ?? (mine ? session?.character?.island : undefined) ?? CLASSIC_ISLAND)
        : undefined;
    const layout = this.island ? islandLayout(this.island) : null;
    // 집 안 = 주인 집 단계의 너비 (houseLevel.ts — 넓힐수록 오른쪽이 열림, 처음 방 좌표는 그대로)
    this.houseLevel = data.map === 'house' ? (data.houseLevel ?? 0) : 0;
    this.mapData =
      layout?.map ?? (data.map === 'house' ? houseMapFor(this.houseLevel) : MAP_DATA[data.map]);
    this.info = layout
      ? islandInfo(layout.seed)
      : data.map === 'house'
        ? houseInfo(this.houseLevel)
        : mapInfo(data.map);
    this.grid = this.info.grid;
    this.ready = false;
    this.leaving = false;
    this.acc = 0;
    this.seq = 0;
    this.lastBits = 0;
    this.vel = { vx: 0, vy: 0 };
    this.ice = null;
    this.pending = [];
    // 이전 맵의 낚시·예약된 도구 입력은 버림 (운영자가 다른 맵으로 옮겼을 때 낚시 상태가 남아
    // 새 맵에서 걷기·사용이 멈추던 것: 새 룸에는 그 낚싯대가 없어 결과가 오지 않음)
    this.fishing = null;
    this.castTile = null;
    this.queuedAct = null;
    this.room = null;
    this.remotes = new Map();
    this.bubbles = new Map();
    this.social = this.registry.get('social') as SocialUI;
    this.owner =
      isOwnedMap(data.map) && data.owner !== this.registry.get('session')?.accountId
        ? data.owner
        : undefined;

    // 섬 지도는 미리 받지 않으니 처음 들어갈 때 캐시에 넣음 (classic은 PreloadScene의 'farm')
    const mapKey =
      layout && layout.seed !== CLASSIC_ISLAND
        ? `farm:${layout.seed}`
        : data.map === 'house'
          ? `house:${this.houseLevel}`
          : data.map;
    if (!this.cache.tilemap.exists(mapKey))
      this.cache.tilemap.add(mapKey, {
        format: Phaser.Tilemaps.Formats.TILED_JSON,
        data: this.mapData,
      });
    const map = this.make.tilemap({ key: mapKey });
    // 타일 그림은 tilesheet 하나만 읽음 (같은 그림을 두 번 올리지 않게)
    const tiles = map.addTilesetImage('tiles', 'tilesheet');
    if (!tiles) throw new Error('tiles 타일셋을 찾을 수 없음');
    const layerNames = [...map.layers.map((l) => l.name), ...map.objects.map((o) => o.name)];
    for (const name of MAP_LAYERS) {
      if (!layerNames.includes(name)) throw new Error(`${data.map} 맵에 ${name} 레이어가 없음`);
    }
    const groundLayer = map.createLayer('ground', tiles)?.setDepth(-3);
    // 바깥 맵은 풀밭·길·물을 픽셀마다 칠한 그림 한 장으로 (바닥 바로 위 — world/groundPaint.ts)
    const painted = !UNPAINTED_MAPS.includes(data.map);
    this.groundPaint = painted
      ? drawGroundPaint(
          this,
          this.mapData,
          TILE_SIZE,
          this.seasonKnown() ? this.gameTime().season : null,
          (paint) => {
            // 땅의 눈도 칠한 경계를 따름
            this.winterView?.usePaintedGround(paint.kinds);
            // 바닥 칸을 빈틈없이 칠했으면 아래 바닥 그림은 보이지 않으니 굽지 않음 (휴대폰 메모리)
            if (!paint.covers) return;
            const i = this.bakedLayers.findIndex((b) => b.layer === groundLayer);
            if (i >= 0) this.bakedLayers.splice(i, 1)[0]!.destroy();
          },
        )
      : null;
    // 큰 나무: 밑동 칸마다 3칸 폭 그림 (장식 레이어의 나무 칸 대신 — 아래에서 지움)
    this.treeView = new TreeView(this, this.mapData, TILE_SIZE);
    // 큰 소품: 장식 칸 대신 키 큰 그림 (아래에서 칸을 지움). 땅 장식은 빈 풀밭에
    this.propView = UNPROPPED_MAPS.includes(data.map)
      ? null
      : new PropView(this, this.mapData, TILE_SIZE);
    this.scatterView = new ScatterView(this, this.mapData, data.map, TILE_SIZE);
    // 해 그림자: 나무·큰 소품 (집 안·동굴은 없음)
    this.sunShadows = INDOOR_MAPS.includes(data.map)
      ? null
      : new SunShadows(
          this,
          shadowCasters(this.treeView.spots, this.propView?.spots ?? [], TILE_SIZE),
        );
    // 풀 가장자리·물가·그림자·물 반짝임 (바닥 위, 장식 아래). 큰 나무 그늘도 같이 굽기
    // 동굴은 물가를 바닥 그림(caveArt)이 칠하므로 물가 조각을 붙이지 않음
    const sparkles = drawDressing(
      this,
      this.mapData,
      TILE_SIZE,
      painted || data.map === 'cave',
      this.treeView.spots,
    );
    // 눈 오는 날: 지붕·나무·땅의 눈과 얼어붙은 연못 (집 안·동굴은 없음)
    this.winterView = INDOOR_MAPS.includes(data.map)
      ? null
      : new WinterView(this, this.mapData, TILE_SIZE, FREEZING_MAPS.includes(data.map), sparkles);
    this.snowSteps = this.winterView ? new SnowSteps(this) : null;
    this.staticLights = mapLights(this.mapData, TILE_SIZE);
    // 반짝이는 희귀 채집물·큰 나무 (서버 상태로 그림)
    this.spawnView = new SpawnView(this, data.map);
    // 주민 일과 소품·앉기는 게임 시각과 날씨로
    this.spawnView.setClock(() => {
      const st = this.room?.state as
        | { weather?: Weather; lanterns?: number; leafNight?: boolean; picnicDay?: boolean }
        | undefined;
      return {
        hour: this.gameTime().hour,
        weather: st?.weather,
        // 광장 등불나무 밤마실 (마을만 — 룸 상태의 등불 수·잎등 밤)
        night:
          this.mapId === 'town'
            ? {
                lit: lanternTreeLit(st?.lanterns ?? 0),
                leaf: !!st?.leafNight,
                picnic: !!st?.picnicDay,
                day: this.gameTime().absoluteDay,
              }
            : undefined,
      };
    });
    const decorLayer = map.createLayer('decor', tiles);
    // 동굴: 바닥·바위 벽을 픽셀마다 칠한 그림으로 (바위 칸은 장식 레이어에서 지움, 충돌은 그대로)
    if (data.map === 'cave') {
      const grid = collisionGrid(this.mapData);
      this.caveView = new CaveView(this, this.mapData, (tx, ty) => !tileBlocked(grid, tx, ty));
    } else this.caveView = null;
    if (decorLayer) {
      this.treeView.clearTiles(decorLayer);
      this.propView?.clearTiles(decorLayer);
      this.caveView?.clearTiles(decorLayer);
    }
    this.mapLife = painted ? new MapLife(this, this.mapData, TILE_SIZE) : null;
    // 집 지붕·벽의 빛과 그늘, 땅 그림자 (world/buildingShade.ts)
    if (painted) drawBuildingShade(this, this.mapData, TILE_SIZE);
    this.shoreLife = painted ? new ShoreLife(this, this.mapData, TILE_SIZE) : null;
    // 비 웅덩이 (world/puddles.ts — 마을은 우산 산책 자리 옆 길에 꼭)
    this.puddles = painted
      ? new Puddles(this, this.mapData, TILE_SIZE, mustPuddles(data.map))
      : null;
    // 장면을 다시 열면(맵 이동) 앞 장면의 집 그림은 이미 치워졌으므로 새로
    this.housePaint = null;
    this.houseExterior =
      data.map === 'farm'
        ? new HouseExterior(this, this.mapData, (t) => this.nameLabel(t, '#ffe38a'))
        : null;
    this.houseBeam = data.map === 'house' ? new HouseBeam(this) : null;
    // 다락 (집 3단계): 계단·다락 벽·바닥 문 그림 (world/atticView.ts)
    this.atticVeil = null;
    if (data.map === 'house') addAttic(this, this.houseLevel);
    this.houseLayers =
      data.map === 'house' && groundLayer && decorLayer ? [groundLayer, decorLayer] : [];
    // 바닥·장식 타일은 그림 한 장으로 (매 프레임 타일마다 다시 그리지 않게 — world/bakedLayer.ts)
    this.bakedLayers = [groundLayer, decorLayer]
      .filter((l): l is Phaser.Tilemaps.TilemapLayer => !!l)
      .map((l) => new BakedLayer(this, l));
    // 동굴은 불투명한 바닥 그림(caveView)이 바닥 레이어를 다 가리므로 굽지 않음 (휴대폰 메모리)
    if (this.caveView && groundLayer) {
      const i = this.bakedLayers.findIndex((b) => b.layer === groundLayer);
      if (i >= 0) this.bakedLayers.splice(i, 1)[0]!.destroy();
      groundLayer.setVisible(false);
    }
    // 밤 창문 (동굴은 창문이 없음)
    this.nightWindows = DARK_MAPS.includes(data.map)
      ? null
      : new NightWindows(this, windowSpots(this.mapData, data.map, TILE_SIZE));
    this.nightGlow = null;
    if (!INDOOR_MAPS.includes(data.map)) {
      const glow = glowLayout(this.mapData, TILE_SIZE);
      this.nightGlow = new NightGlow(this, glow);
      this.staticLights.push(...lanternLights(glow));
    }
    // collision 레이어는 그리지 않음. 충돌 계산은 @mmo/shared의 stepMove·stepSlide가 함

    this.session = this.registry.get('session') as SessionInfo;
    this.firstSteps = firstStepsFor(this.game, this.session?.accountId);
    this.look = this.session.character?.look ?? 0;
    this.skin = ensureOutfit(this, lookCode(this.look));
    // 임시 시작 위치. 로그인 직후에는 서버가 저장된 위치를 알려 주면 그리로 옮김
    const start = tileCenter(arrivalTile(data.map, data.from));
    this.prev = { ...start };
    this.curr = { ...start };
    this.facing = data.facing ?? 'down';
    this.moving = false;
    const stand = idle(this.skin, this.facing);
    this.sprite = this.add.sprite(start.x, start.y - FEET_DY, stand.key, stand.frame);
    this.sprite.setVisible(false);
    // 발밑 그림자·걸음 흙먼지·내 발소리 (world/footFx.ts)
    addShadow(this, start.x, start.y, this.sprite);
    attachSteps(this, this.sprite, {
      sound: true,
      dust: () => this.mapId !== 'house' && this.mapId !== 'shops',
      floor: () => (this.mapId === 'house' || this.mapId === 'shops' ? 'stepWood' : 'step'),
      ground: (x, y) => dustKindAt(this.mapData, x, y, TILE_SIZE),
    });
    // 도구가 닿을 때 부스러기 (world/toolFx.ts)
    attachToolFx(this, this.sprite);
    attachWear(this, this.sprite);
    this.label = this.nameLabel(this.session.character?.name ?? '', '#fff6c8')
      .setAlign('center')
      .setVisible(false);

    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = this.input.keyboard!.addKeys({
      up: K.UP,
      down: K.DOWN,
      left: K.LEFT,
      right: K.RIGHT,
    }) as Record<KeyName, Phaser.Input.Keyboard.Key>;

    // 농장: 칸 그리기, 도구가 닿을 칸 테두리 (서 있는 칸)
    this.farmView = new FarmView(this);
    this.decorView = new DecorView(this, () => {
      this.grid = this.decorView.grid(this.info.grid);
      // 꾸미기를 놓은 칸의 키 큰 풀은 숨김 (world/mapLife.ts)
      this.mapLife?.setCovered((x, y) => this.decorView.at(x, y) !== undefined);
      this.refreshWarmth();
    });
    this.createUi();
    this.target = this.add
      .rectangle(0, 0, TILE_SIZE, TILE_SIZE)
      .setStrokeStyle(1, 0xffffff, 0.8)
      .setDepth(0.4)
      .setVisible(false);
    const kb = this.input.keyboard!;
    // 1~0: 툴바 칸, I: 가방, E: 잡화점 주인·출하함
    const toolKeys = [
      'ONE',
      'TWO',
      'THREE',
      'FOUR',
      'FIVE',
      'SIX',
      'SEVEN',
      'EIGHT',
      'NINE',
      'ZERO',
    ];
    toolKeys.forEach((name, i) => {
      kb.on('keydown-' + name, () => {
        this.inv.select(i);
        this.registry.set('selectedSlot', i);
      });
    });
    kb.on('keydown-I', () => this.inv.toggleBag());
    kb.on('keydown-K', () => this.skills.toggle());
    kb.on('keydown-O', () => this.wardrobePanel.toggle());
    kb.on('keydown-B', () => this.collection.toggle());
    // Esc: 열린 창이 있으면 맨 위 창 하나만 닫고(ui/panelStack.ts), 없으면 입질 기다리는 낚시를 그만둠
    setEscFallback(() => {
      if (this.fishing?.phase === 'wait') this.stopFishing();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => setEscFallback(null));
    // 말 걸기·돌리기·밀기·사용은 바꿀 수 있는 키 (ui/keyBinds.ts)
    // 창이 열려 있거나 글을 쓰는 중에는 월드 행동을 하지 않음 (ui/panelStack.ts worldInputBlocked)
    const offKeys = [
      keyBinds.onPress('talk', () => this.talk()),
      keyBinds.onPress('turn', () => {
        if (worldInputBlocked()) return;
        // 바라보는 가구가 돌릴 수 없는 것이면 말없이 지나가던 것 → 알려 줌
        if (!this.turnFurniture() && this.furnitureTarget())
          this.game.events.emit('notice', {
            text: '이 가구는 돌릴 수 없어요.',
            kind: 'info',
          } satisfies NoticeMessage);
      }),
      keyBinds.onPress('push', () => {
        if (!worldInputBlocked()) this.pushFurniture();
      }),
    ];
    this.events.once('shutdown', () => offKeys.forEach((off) => off()));
    onGamepadFirstSeen(() =>
      this.game.events.emit('notice', {
        text: '게임패드를 찾았어요: 스틱 걷기 · A 사용 · X 말 걸기 · B 창 닫기 · Y 가방 · LB/RB 툴바 (버튼표는 설정 → 키 안내)',
        kind: 'info',
      } satisfies NoticeMessage),
    );
    // 스페이스·클릭 모두 같은 칸: 내가 서 있는 칸 (테두리로 표시)
    const act = () => {
      // 입질을 기다리는 중에 한 번 더 누르면 그만 (휴대폰에는 ESC가 없음)
      if (this.fishing) {
        if (this.fishing.phase === 'wait') this.stopFishing();
        return;
      }
      const held = itemById(this.inv.selectedItem()?.itemId);
      if (held?.rod) return this.cast();
      const me = this.myTile();
      const spawn = this.spawnView.target(me.x, me.y);
      // 계절 축제가 주민보다 먼저: 축제 자리 옆에 주민이 서 있어도 "Space 내기" 안내대로 (주민은 E로 말 걸기)
      // 가을 수확제: 가을 작물을 들고 광장 바구니 가까이 → 바구니에 내기 (서버가 판정)
      // 겨울 별빛 축제: 겨울 장식을 들고 광장 별빛 트리 가까이 → 트리에 걸기
      if (this.starlightView?.offerReady)
        return this.room?.send(MESSAGE.starlight, {
          slot: this.inv.selected,
        } satisfies HarvestOfferMessage);
      if (this.harvestView?.offerReady)
        return this.room?.send(MESSAGE.harvest, {
          slot: this.inv.selected,
        } satisfies HarvestOfferMessage);
      // 잎등 띄우기: 잎등 밤 광장 등불나무 옆 (밤마실 주민이 둘레에 있어도 — 주민은 E로 말 걸기)
      if (this.lanternTree?.leafReady) return this.room?.send(MESSAGE.leafLantern, {});
      // 별 보기: 겨울 맑은 밤 등대 옆 (등대지기 너울이 서 있어도 — 너울은 E로 말 걸기)
      if (this.stargazeView?.ready) return this.room?.send(MESSAGE.stargaze, {});
      // 봄 꽃 축제·여름 바닷가 축제: 같은 자리 꽃수레·모래성
      if (this.blossomView?.offerReady)
        return this.room?.send(MESSAGE.blossom, {
          slot: this.inv.selected,
        } satisfies HarvestOfferMessage);
      if (this.seasideView?.offerReady)
        return this.room?.send(MESSAGE.seaside, {
          slot: this.inv.selected,
        } satisfies HarvestOfferMessage);
      // 계절 소풍: 요리를 들고 돗자리 옆이면 먹기 대신 도시락 나누기 (돗자리 둘레 주민은 E로 말 걸기)
      if (this.picnicView?.ready)
        return this.room?.send(MESSAGE.picnic, {
          slot: this.inv.selected,
        } satisfies HarvestOfferMessage);
      // 주민 옆이면 말 걸기. 음식을 들었으면 먹기 (말은 E로) — 단 생일인 주민이 좋아하는 음식이면 선물
      if (
        spawn?.kind === 'resident' &&
        useOnResident(held, spawn.item, this.gameTime().absoluteDay) === 'talk'
      )
        return this.hitSpawn(spawn.id, spawn.kind);
      // 눈싸움: 눈덩이를 들고 → 바라보는 쪽으로 던짐 (집 안은 서버가 안내)
      if (held?.id === 'snowball') return this.throwSnowball();
      // 동물 옆이면 들고 있는 것을 먹이로. 좋아하지 않는 음식이면 그냥 먹음
      const likes = spawn?.kind === 'critter' ? critterById(spawn.item)?.likes : undefined;
      if (spawn && likes && !(held?.kind === 'food' && !likes.includes(held.id)))
        return this.hitSpawn(spawn.id, spawn.kind);
      if (held?.kind === 'food') return this.eat(held);
      if (held?.kind === 'ticket')
        return this.room?.send(MESSAGE.bagTicket, { slot: this.inv.selected });
      // 반짝이는 희귀 채집물·큰 나무가 먼저
      if (spawn) return this.hitSpawn(spawn.id, spawn.kind);
      const node = this.gatherTarget();
      if (node) return this.gather(node);
      const t = this.targetTile();
      this.useTool(t.x, t.y);
    };
    this.retryAct = act;
    // 키보드·패드·터치·클릭으로 누른 사용 (창이 열려 있으면 창만 — 뒤에서 밭을 갈지 않게)
    const use = () => {
      if (!worldInputBlocked()) act();
    };
    offKeys.push(keyBinds.onPress('use', use));
    this.touch = isTouchDevice()
      ? new TouchControls({
          use,
          interact: () => this.talk(),
          push: () => {
            if (!worldInputBlocked()) this.pushFurniture();
          },
          bag: () => this.inv.toggleBag(),
          skills: () => this.skills.toggle(),
          friends: () => this.social.toggleFriends(),
          wardrobe: () => this.wardrobePanel.toggle(),
          collection: () => this.collection.toggle(),
          help: () => helpPanel().toggle(),
        })
      : null;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.touch?.destroy();
      this.touch = null;
    });
    // 도움말 창 맨 위 이번 계절 달력: 지금 게임 날짜 (맵을 떠나면 달력 없이)
    helpPanel().setClock(() => {
      // 서버 시각을 받기 전이면 달력 없이 (기기 시계로 그린 1년차 봄 1일이 보이지 않게)
      if (!this.registry.get('clock')) return null;
      const t = this.gameTime();
      // 오늘의 소풍·잎등 밤은 마을 룸 상태가 있을 때 그 판정대로 (비·눈으로 미뤄진 날)
      const st =
        this.mapId === 'town'
          ? (this.room?.state as { picnicDay?: boolean; leafNight?: boolean } | undefined)
          : undefined;
      return {
        absoluteDay: t.absoluteDay,
        season: t.season,
        day: t.day,
        today: st ? { picnic: !!st.picnicDay, leaf: !!st.leafNight } : undefined,
      };
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => helpPanel().setClock(null));
    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      (pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        // 다른 플레이어를 누르면 메뉴 (귓속말·친구·거래·선물), 아니면 도구
        const target = over.find((o) => typeof o.getData('session') === 'string');
        if (target) {
          const rect = this.game.canvas.getBoundingClientRect();
          this.social.openPlayerMenu(
            target.getData('session') as string,
            target.getData('name') as string,
            rect.left + pointer.x + 8,
            rect.top + pointer.y + 8,
          );
          return;
        }
        // 휴대폰: 화면을 잘못 눌러 밭을 갈거나 물을 주지 않게 (도구는 사용 버튼으로)
        if (pointer.leftButtonDown() && !this.touch) use();
      },
    );

    const cam = this.cameras.main;
    cam.startFollow(this.sprite, true);
    // 가운데 작은 데드존: 조금 움직이거나 서버가 위치를 살짝 고쳐도 화면이 따라 흔들리지 않게 (월드 px)
    cam.setDeadzone(CAMERA_DEADZONE.w, CAMERA_DEADZONE.h);
    cam.setRoundPixels(true);
    this.sceneFx = new SceneFx(this, () => this.sprite?.y);
    this.applyZoom();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
      if (this.room) {
        this.social.detach(this.room);
        // 떠나는 룸의 메시지·상태 받기를 모두 끊음 (leave가 끝나기 전에 온 것이 새 맵에 적용되지 않게)
        muteRoom(this.room);
        void this.room.leave();
      }
      this.room = null;
    });
    cam.fadeIn(150);

    this.registry.set('map', data.map);
    this.registry.set('mapLabel', MAP_NAMES[data.map]);
    this.registry.set('goldenUntil', 0);
    this.registry.set('goldenWarpUntil', 0);
    this.registry.set('islandStars', null);
    this.registry.set('houseWarmth', null);
    // 가구가 하나도 없는 집도 "갓 지은 집" (가구가 오면 onChange에서 다시)
    this.refreshWarmth();
    // 처음 내 섬에 들어오면 (이 기기에서 한 번) 섬에서 할 수 있는 것 짧게
    if (data.map === 'farm' && !this.owner) showIslandTipOnce(this.game);
    this.setNet({ state: 'connecting', players: 0 });
    joinMap(this.session, data.map, data.from, this.owner).then(
      (conn) => this.attach(conn, generation),
      (err: unknown) => {
        if (generation !== this.generation) return;
        const code = (err as { code?: number }).code;
        // 토큰이 만료되었거나 계정이 없으면 다시 로그인
        if (code === 401) return logout();
        // 친구 농장에 못 들어가면 (친구 삭제 등) 마을로
        if (this.owner && code === 403) {
          this.game.events.emit('notice', {
            text: (err as Error).message || '그 농장에는 들어갈 수 없어요.',
            kind: 'error',
          } satisfies NoticeMessage);
          this.leaving = false;
          return this.travel({ map: 'town' });
        }
        // 황금섬 시간이 끝났으면 (서버가 다시 켜졌을 때 등) 내 섬으로
        if (isPrivateMap(data.map) && code === 403) {
          this.game.events.emit('notice', {
            text: (err as Error).message || '황금섬에 갈 수 없어요.',
            kind: 'error',
          } satisfies NoticeMessage);
          this.leaving = false;
          return this.travel({ map: 'farm' });
        }
        // 함께 쓰는 맵에 바로 갈 수 없음 (포털 옆이 아니었음·숲 다리 등) → 마을로
        if (code === 403 && data.map !== 'town') {
          this.game.events.emit('notice', {
            text: (err as Error).message || '그곳으로 갈 수 없어요.',
            kind: 'error',
          } satisfies NoticeMessage);
          this.leaving = false;
          return this.travel({ map: 'town' });
        }
        console.warn('서버 연결 실패 → 오프라인으로 걷기 (저장 안 됨)', err);
        this.setNet({ state: 'offline', players: 0 });
        this.showSelf();
      },
    );
  }

  override update(_time: number, delta: number) {
    this.padMove = pollGamepad({
      bag: () => this.inv.toggleBag(),
      slot: (step) => {
        const i = (this.inv.selected + step + 10) % 10;
        this.inv.select(i);
        this.registry.set('selectedSlot', i);
      },
    });
    if (this.ready && !this.leaving) {
      // 고정 간격(50ms)으로 계산 → 서버와 같은 결과. 화면은 두 틱 사이를 보간해서 60fps로 부드럽게
      this.acc += Math.min(delta, 250);
      while (this.acc >= TICK_MS && !this.leaving) {
        this.fixedTick();
        this.acc -= TICK_MS;
      }
    }
    this.checkGoldenWarp();
    const alpha = this.leaving ? 1 : this.acc / TICK_MS;
    const x = this.prev.x + (this.curr.x - this.prev.x) * alpha;
    const y = this.prev.y + (this.curr.y - this.prev.y) * alpha;
    // 날씨 옷차림 (비 = 우산, 눈 = 목도리, 집·동굴 안은 없음) — 바뀔 때만 일함
    setWeatherWear(
      this,
      wearFor((this.room?.state as { weather?: Weather } | undefined)?.weather, this.mapId),
    );
    this.place(this.sprite, this.label, x, y);
    this.animate(this.sprite, this.skin, this.facing, this.moving, this.seated);
    // 모닥불에 앉으면 주민과 같은 접이 의자
    placeResidentProps(this, this.sprite, this.seated && !this.moving ? 'sit' : null, this.moving);
    this.caveView?.update(this.time.now);
    if (this.nightWindows) {
      const t = this.gameTime();
      this.nightWindows.update(lightLevel(t.hour, t.minute));
    }
    if (this.nightGlow) {
      const t = this.gameTime();
      this.nightGlow.update(lightLevel(t.hour, t.minute));
    }
    // 마을 상점 선반 계절 장식 (첫 서버 시계를 받기 전에 만든 선반도 맞춤)
    if (this.mapId === 'shops' && this.seasonKnown()) setShopSeason(this, this.gameTime().season);
    if (
      this.treeView ||
      this.mapLife ||
      this.propView ||
      this.scatterView ||
      this.shoreLife ||
      this.sunShadows
    ) {
      const weather = (this.room?.state as { weather?: Weather } | undefined)?.weather;
      const t = this.gameTime();
      const view = this.cameras.main.worldView;
      this.treeView?.setLook(treeLook(t.season, weather === 'snow'));
      this.treeView?.setWind(weather === 'wind');
      this.treeView?.tickWind(this.time.now);
      this.treeView?.update(x, y, delta, view);
      this.propView?.setSeason(t.season);
      this.propView?.update(view);
      this.sunShadows?.update(sunCast(t.hour + t.minute / 60, weather), view);
      this.scatterView?.setSeason(t.season);
      this.scatterView?.update(view);
      if (this.seasonKnown()) this.groundPaint?.setSeason(t.season);
      if (this.seasonKnown()) this.lanternTree?.setSeason(t.season);
      const life = {
        season: t.season,
        hour: t.hour,
        weather,
        frozen: weather === 'snow' && FREEZING_MAPS.includes(this.mapId),
      };
      this.mapLife?.update(this.time.now, view, life);
      this.shoreLife?.update(this.time.now, view, life);
    }
    if (this.puddles) {
      // 걷는 사람(나·다른 사람)의 발 자리 — 웅덩이를 새로 밟으면 첨벙
      const walkers: { x: number; y: number }[] = [];
      if (this.puddles.wantsWalkers && this.moving)
        walkers.push({ x: this.sprite.x, y: this.sprite.y + FEET_DY });
      if (this.puddles.wantsWalkers)
        for (const r of this.remotes.values())
          if (r.moving) walkers.push({ x: r.sprite.x, y: r.sprite.y + FEET_DY });
      this.puddles.update(this.time.now, this.cameras.main.worldView, {
        weather: (this.room?.state as { weather?: Weather } | undefined)?.weather,
        walkers,
      });
    }

    if (this.snowSteps && this.winterView) {
      // 눈 오는 날 발자국: 걷고 있는 나·다른 사람·주민의 발 자리 (눈이 올 때만 모음)
      const winter = this.winterView;
      const snowing = winter.snowing;
      const walkers: { id: string; x: number; y: number }[] = [];
      const sweepers: { x: number; y: number }[] = [];
      if (snowing) {
        if (this.moving) walkers.push({ id: 'me', x: this.sprite.x, y: this.sprite.y + FEET_DY });
        for (const [id, r] of this.remotes)
          if (r.moving) walkers.push({ id, x: r.sprite.x, y: r.sprite.y + FEET_DY });
        for (const r of this.spawnView?.residentFeet() ?? []) {
          walkers.push({ id: `r:${r.id}`, x: r.x, y: r.y });
          // 눈가루는 광장에 와서 쓸 때만 (서버 쓸기 이야기와 같은 5칸 — 걸어가는 길엔 들고만)
          if (r.act === 'broom' && sweepingAt(r)) sweepers.push({ x: r.x, y: r.y });
        }
      }
      this.snowSteps.update(this.time.now, {
        snowing,
        snowyAt: (x, y) => winter.snowyAt(x, y),
        walkers,
        sweepers,
      });
    }

    this.renderRemotes(performance.now() - INTERP_DELAY_MS);
    // 가까이 선 사람끼리 머리 위 이름이 겹치면 뒤(위쪽)에 선 사람 이름을 조금 올림
    this.declutterLabels();
    // 가게·주민 이름판: 가까이 있을 때만 (안내가 뜬 주민은 숨김), 사람 이름표와 겹치면 숨김 — 올린 뒤의 자리로 판정
    updateLabelFade(this, { x, y }, this.hintLabel, [
      this.label,
      ...[...this.remotes.values()].map((r) => r.label),
    ]);
    // 상자 이름표가 머리 위 이름을 가리지 않게
    this.decorView.fadeTags([this.label, ...[...this.remotes.values()].map((r) => r.label)]);
    this.updateBubbles();
    this.updateTarget();
    this.updateSpots();
    // 찌·낚싯줄: 낚싯대 끝은 보는 쪽 손 위
    const hand: Record<Facing, readonly [number, number]> = {
      up: [3, -16],
      down: [-4, -8],
      left: [-8, -12],
      right: [8, -12],
    };
    const [hx, hy] = hand[this.facing];
    this.fishingFx.update(delta, { x: x + hx, y: y + hy });
  }

  fixedTick() {
    this.fishTick();
    const input = this.readInput();
    const bits = encodeInput(input);
    this.prev = { ...this.curr };
    // 키를 누르고 있을 때와, 손을 뗀 첫 틱(멈춤을 알리려고), 얼음에서 미끄러지는 동안만 계산·전송
    if (bits !== 0 || this.lastBits !== 0 || sliding(this.vel)) {
      const r = stepSlide(
        this.grid,
        this.ice,
        this.curr,
        this.vel,
        input,
        TICK_MS / 1000,
        walkSpeedFor(this.energy),
      );
      this.curr = { x: r.x, y: r.y };
      this.vel = { vx: r.vx, vy: r.vy };
      // 집 안 다락 계단·바닥 문: 서버와 같은 함수로 같은 맵 안 다른 구역으로 (보간 없이 바로)
      const warp =
        this.mapId === 'house' ? houseStairWarp(this.houseLevel, this.curr, this.grid) : null;
      if (warp) {
        this.curr = { x: warp.x, y: warp.y };
        this.prev = { ...this.curr };
        audio.play('stepWood');
      }
      // 처음 얼음에 올라서면 하루 한 번 안내
      if (this.ice && onIce(this.grid, this.ice, this.curr)) {
        const day = this.gameTime().absoluteDay;
        if (this.registry.get('iceTipDay') !== day) {
          this.registry.set('iceTipDay', day);
          this.game.events.emit('notice', {
            text: '꽁꽁 언 얼음 위예요! 손을 떼도 주르륵 미끄러지고, 방향을 틀면 크게 돌아요. 땅에 닿으면 멈춰요.',
            kind: 'info',
          } satisfies NoticeMessage);
        }
      }
      if (r.facing) this.facing = r.facing;
      this.moving = r.moving;
      if (r.moving) this.seated = false;
      if (this.room) {
        const msg: MoveMessage = { seq: ++this.seq, input: bits };
        this.pending.push(msg);
        this.room.send(MESSAGE.move, msg);
      }
    }
    this.lastBits = bits;
    // 다락·지하 ↔ 거실 구역이 바뀌었으면 카메라 경계·배율을 그 구역으로 (계단·서버가 고친 위치 모두)
    if (this.mapId === 'house' && houseAreaAt(this.houseLevel, this.curr).floor !== this.houseFloor)
      this.applyZoom();

    const portal = portalAt(this.info.portals, this.curr);
    if (portal?.targetMap === 'deep_forest' && !this.unlocks.includes('bridge')) {
      // 다리가 끊겨 있음 (마을 의뢰 2 "숲 다리 수리")
      const now = performance.now();
      if (now - this.gateNoticeAt > 4000) {
        this.gateNoticeAt = now;
        this.game.events.emit('notice', {
          text: '다리가 끊겨 있어요. 마을 의뢰 "숲 다리 수리"를 함께 채우면 건널 수 있어요.',
          kind: 'error',
        } satisfies NoticeMessage);
      }
    } else if (portal && caveFloor(portal.targetMap)?.from === this.mapId) {
      // 동굴 구덩이 (caveFloors.ts): 이 화면에는 밧줄 걸기가 없어 널빤지로 덮인 채 지나감 (아래층은 새 앱에서)
      const now = performance.now();
      if (now - this.gateNoticeAt > 4000) {
        this.gateNoticeAt = now;
        this.game.events.emit('notice', {
          text: '널빤지로 덮인 구덩이예요. 아래층은 새 앱에서 밧줄을 걸고 내려갈 수 있어요.',
          kind: 'info',
        } satisfies NoticeMessage);
      }
    } else if (portal) {
      // 친구 농장 ↔ 친구 집은 같은 주인
      const owner = this.owner && isOwnedMap(portal.targetMap) ? { owner: this.owner } : {};
      // 섬 → 집: 섬 룸이 아는 주인 집 단계로 바로 그림 (houseLevel.ts)
      const lv = (this.room?.state as { houseLevel?: number } | undefined)?.houseLevel;
      const house = portal.targetMap === 'house' && lv ? { houseLevel: lv } : {};
      this.travel({
        map: portal.targetMap,
        from: this.mapId,
        facing: this.facing,
        ...owner,
        ...house,
      });
    }
  }

  /** 게임패드로 걷는 방향 (update마다 ui/gamepad.ts) */
  private padMove: PadMove = { up: false, down: false, left: false, right: false };

  readInput(): MoveInput {
    const k = this.keys;
    if (this.fishing) return { up: false, down: false, left: false, right: false };
    const t = this.touch?.input();
    return {
      up: k.up.isDown || keyBinds.isDown('up') || this.padMove.up || !!t?.up,
      down: k.down.isDown || keyBinds.isDown('down') || this.padMove.down || !!t?.down,
      left: k.left.isDown || keyBinds.isDown('left') || this.padMove.left || !!t?.left,
      right: k.right.isDown || keyBinds.isDown('right') || this.padMove.right || !!t?.right,
    };
  }

  // ── 서버 연결 ─────────────────────────────────────────

  attach({ room, welcome }: MapConnection, generation: number) {
    return attachImpl(this, { room, welcome }, generation);
  }

  /** 인벤토리·상점 창(HTML)과 잡화점 주인·출하함 */
  createUi() {
    return createUiImpl(this);
  }

  /** 머리 위 "E" 안내 (뒤에 붙는 말: "비행기" 등). 패드를 쓰면 "X"로 바뀜 (worldInteract.updateSpots) */
  hint(x: number, y: number, suffix = '') {
    return this.nameLabel(promptLabel('talk') + (suffix ? ` ${suffix}` : ''), '#ffffff')
      .setData('suffix', suffix)
      .setPosition(x, y)
      .setDepth(100001)
      .setVisible(false);
  }

  /** 떠돌이 상인이 지금 와 있는지 (장터 해금 + 주말) */
  merchantHere() {
    return this.unlocks.includes('market') && isWeekend(this.gameTime().day);
  }

  /** 지금 서 있는 곳에서 닿는 상호작용 지점 */
  nearSpot() {
    return nearSpotImpl(this);
  }

  /** 내 집·내 농장에서 바로 앞 칸의 가구·꾸미기 (꾸미기를 들고 있으면 놓기가 먼저라 없음) */
  furnitureTarget() {
    return furnitureTargetImpl(this);
  }

  /** 바로 앞의 돌릴 수 있는 가구 */
  turnTarget() {
    return turnTargetImpl(this);
  }

  /** 바라보는 가구를 그쪽으로 한 칸 밀기 (서버가 자리를 보고 옮겨 줌) */
  pushFurniture() {
    return pushFurnitureImpl(this);
  }

  /** 바라보는 가구 돌리기 (서버가 자리를 보고 돌려 줌). 돌릴 가구가 없으면 false */
  turnFurniture(): boolean {
    return turnFurnitureImpl(this);
  }

  /** 내 집에서 바로 옆(1칸)의 침대: 바라보는 침대가 먼저 */
  nearBed() {
    return nearBedImpl(this);
  }

  /** 잠: 화면 전체(밤 불빛·UI 포함)가 어두워졌다가 밝아짐 */
  sleepFade() {
    return sleepFadeImpl();
  }

  /** 내 농장에서 바라보는(없으면 바로 옆) 보관 상자 */
  nearChest() {
    return nearChestImpl(this);
  }

  interact() {
    return interactImpl(this);
  }

  /** 상점·게시판·작업대·상자·우편함·방명록 (E로 열고 E로 닫는 창) */
  spotPanelOpen() {
    return (
      !!this.trade.mode ||
      this.board.open ||
      !!this.craft.station ||
      !!this.chest.at ||
      this.mail.open ||
      !!this.guestbook?.open
    );
  }

  /** 말 걸기 키(E·패드 X·터치 E): E로 연 창은 닫고, 다른 창(가방·설정 …)이 열려 있으면 아무것도 안 함 */
  talk() {
    if (typingInField()) return;
    const top = topPanel();
    // 맨 위 창이 E로 연 창(상점·게시판·작업대·상자·우편함·방명록)일 때만 E로 닫음 — 설정·가방이 위에 있으면 그대로
    if (top && !this.spotPanelOpen()) return;
    if (
      top &&
      ![this.trade, this.board, this.craft, this.chest, this.mail, this.guestbook].some(
        (p) => p?.root === top,
      )
    )
      return;
    this.interact();
  }

  /** "E" 안내 표시, 멀어지면 창 닫기, 해금·주말에 따라 장터·상인 보이기 */
  updateSpots() {
    return updateSpotsImpl(this);
  }

  /** 안 읽은 편지 수: 우편함 깃발, 새로 늘었으면 알림 (맵을 옮겨도 registry에 남음) */
  onMailbox(unread: number) {
    return onMailboxImpl(this, unread);
  }

  /** 게시판 내용 (기여가 생기면 서버가 모두에게 보냄) */
  onProjects(m: ProjectsMessage) {
    return onProjectsImpl(this, m);
  }

  updateMe(p: PlayerState) {
    const seated = !!p.seated;
    if (seated && !this.serverSeated) {
      this.seated = true;
      this.facing = asFacing(p.facing);
    } else if (!seated) this.seated = false;
    this.serverSeated = seated;
    this.energy = p.energy;
    this.energyMax = p.energyMax || 150;
    this.inv.setMe(p.energy, p.water, p.energyMax || 150);
    const prev = this.registry.get('me') as MeStatus | undefined;
    if (prev?.energy !== p.energy || prev?.water !== p.water) {
      this.registry.set('me', { energy: p.energy, water: p.water } satisfies MeStatus);
    }
  }

  /** 밤 불빛 자리 (HUD의 화면 효과가 매 프레임 읽음): 가로등·창문 + 등불 꾸미기 + 등대 */
  lightSources(): LightSource[] {
    const lights = [...this.staticLights];
    // 동굴: 내 둘레에 작은 등불 (어둠 속에서 발밑이 보이게)
    if (DARK_MAPS.includes(this.mapId) && this.sprite?.visible) {
      const c = this.sprite.getCenter();
      lights.push({ x: c.x, y: c.y + 4, size: CAVE_LANTERN_SIZE });
    }
    for (const d of this.decorView?.ofKind('lantern') ?? [])
      lights.push({ x: (d.x + 0.5) * TILE_SIZE, y: (d.y + 0.5) * TILE_SIZE - 4, size: 1 });
    // 집 안 불빛 가구: 그림에서 불이 있는 자리 (아래쪽 끝에서 위로 몇 px, 가로는 차지한 칸 가운데)
    for (const [kind, up, size] of FURNITURE_LIGHTS)
      for (const d of this.decorView?.ofKind(kind) ?? [])
        lights.push({
          x: (d.x + decorFoot(kind, d.rot)[0] / 2) * TILE_SIZE,
          y: (d.y + decorFoot(kind, d.rot)[1]) * TILE_SIZE - up,
          size,
        });
    if (this.lighthouse)
      lights.push(...this.lighthouse.lights(this.unlocks.includes('lighthouse')));
    if (this.campfire) lights.push(...this.campfire.lights(this.time.now));
    if (this.teaStall) lights.push(...this.teaStall.lights());
    if (this.starlightView) lights.push(...this.starlightView.lights());
    if (this.lanternTree) lights.push(...this.lanternTree.lights());
    if (this.caveView) lights.push(...this.caveView.lights());
    return lights;
  }

  /** 게임 계절을 믿을 수 있는지: 서버 시계를 받았거나 오프라인으로 걷기 (그 전엔 gameTime()이 봄을 돌려줌) */
  seasonKnown(): boolean {
    return (
      !!this.registry.get('clock') ||
      (this.registry.get('net') as NetStatus | undefined)?.state === 'offline'
    );
  }

  gameTime() {
    const clock = this.registry.get('clock') as
      { worldEpochMs: number; clockOffsetMs: number } | undefined;
    return toGameTime(Date.now() + (clock?.clockOffsetMs ?? 0), clock?.worldEpochMs ?? Date.now());
  }

  /** 내 발이 있는 칸 */
  myTile() {
    return { x: Math.floor(this.curr.x / TILE_SIZE), y: Math.floor(this.curr.y / TILE_SIZE) };
  }

  /** 바라보는 방향 바로 앞 칸 */
  facingTile() {
    const t = this.myTile();
    const d = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[this.facing];
    return { x: t.x + d[0]!, y: t.y + d[1]! };
  }

  /**
   * 도구가 닿을 칸 = 내가 서 있는 칸.
   * 예외: 물뿌리개를 들고 연못을 바라보면 그 물 칸(물 채우기). 연못 안에는 설 수 없으니까.
   * 꾸미기는 바라보는 앞 칸에 놓고(여러 칸 가구는 바라보는 쪽으로 뻗음: 왼쪽 위 칸을 돌려줌),
   * 낫을 들고 꾸미기를 바라보면 그 꾸미기를 거둠, 다른 것을 들고 열매나무를 바라보면 그 나무를 흔듦
   */
  targetTile() {
    const front = this.facingTile();
    const held = itemById(this.inv.selectedItem()?.itemId);
    if (isOwnedMap(this.mapId)) {
      if (held?.kind === 'decor' && isDecorKind(held.id))
        return placeAnchor(held.id, front, this.facing);
      // 낫(거두기)·칠 붓(칠하기)을 들고 꾸미기를 바라보면 그 꾸미기
      if ((held?.tool === 'sickle' || held?.brush) && this.decorView.at(front.x, front.y))
        return front;
      // 열매나무는 지나갈 수 없는 칸이라 그 위에 설 수 없음 → 바라보는 나무를 흔듦 (낫·꾸미기가 아니면)
      const tree = this.decorView.at(front.x, front.y);
      if (tree && (isFruitTree(tree) || isIslandWork(tree)) && held?.kind !== 'decor') return front;
      // 물뿌리개로 꽃 화단: 그 화단에 물 주기 (꽃 교배)
      if (tree && isFlowerBed(tree) && held?.tool === 'water') return front;
      // 맨손(도구가 아닌 것)으로 꽃 화단: 꽃다발 꺾기
      if (tree && isFlowerBed(tree) && !held?.tool && !held?.brush && !held?.rod) return front;
      // 물고기를 들고 바라보는 어항·꽃다발을 들고 바라보는 꽃병: 그 칸으로 (지나갈 수 없어 앞 칸에 있음)
      if (this.tankTarget()) return front;
    }
    const water =
      (held?.tool === 'water' || !!held?.rod) &&
      groundOf(this.mapData, front.x, front.y) === TILE_GID.WATER;
    return water ? front : this.myTile();
  }

  /** 도구가 닿을 칸을 테두리로 표시 (농장, 또는 채집할 수 있는 지점 앞) */
  updateTarget() {
    const node = this.ready && !this.leaving ? this.gatherTarget() : undefined;
    const front = this.facingTile();
    const fishingSpot =
      !!itemById(this.inv.selectedItem()?.itemId)?.rod &&
      groundOf(this.mapData, front.x, front.y) === TILE_GID.WATER;
    const show =
      (this.mapId === 'farm' || this.houseTarget() || !!node || fishingSpot) &&
      this.ready &&
      !this.leaving;
    this.target.setVisible(show);
    if (!show) return;
    const t = node ? { x: node.tileX, y: node.tileY } : this.targetTile();
    // 꾸미기를 들었으면 차지할 칸 전체를 테두리로 (다른 가구와 겹치면 빨갛게)
    const held = itemById(this.inv.selectedItem()?.itemId);
    const kind = !node && held?.kind === 'decor' && isDecorKind(held.id) ? held.id : null;
    const [w, h] = kind ? decorFoot(kind) : [1, 1];
    const tiles = kind ? decorTiles({ x: t.x, y: t.y, kind }) : [];
    const blocked =
      !!kind &&
      (this.decorView.occupied(tiles, isUnderlay(kind)) ||
        (isWallDecor(kind)
          ? tiles.some(([x, y]) => decorOf(this.mapData, x, y) !== TILE_GID.IN_WALL)
          : tiles.some(([x, y]) => tileBlocked(this.info.grid, x, y))));
    this.target
      .setSize(w * TILE_SIZE, h * TILE_SIZE)
      .setStrokeStyle(1, blocked ? 0xff6b5c : 0xffffff, 0.8)
      .setPosition(t.x * TILE_SIZE + (w * TILE_SIZE) / 2, t.y * TILE_SIZE + (h * TILE_SIZE) / 2);
    // setSize는 그리는 크기만 바꿔서 기준점을 다시 맞춤
    this.target.setDisplayOrigin(this.target.width / 2, this.target.height / 2);
  }

  // ── 낚시 ───────────────────────────────────────────────

  /** 낚싯대를 바라보는 물 칸에 던짐. 물고기·시드는 서버가 정함 */
  cast() {
    return castImpl(this);
  }

  onFishStart(m: FishStartMessage) {
    return onFishStartImpl(this, m);
  }

  /** 서버와 같은 50ms 틱으로 미니게임 진행. 누르고 뗀 틱만 기록해서 끝나면 보냄 */
  fishTick() {
    return fishTickImpl(this);
  }

  /** 낚시 그만두기: 상태·게이지·찌 모두 (lost = 판정을 받지 못해서) */
  stopFishing(lost = false) {
    this.fishing = null;
    if (lost) this.fishingUi.lost();
    else this.fishingUi.close();
    this.fishingFx.end();
  }

  // ── 채집 ───────────────────────────────────────────────

  /** 채집 지점 그림 (플레이어마다 따로: 내가 오늘 채집했으면 그루터기·숨김) */
  createNodes() {
    return createNodesImpl(this);
  }

  refreshNodes() {
    return refreshNodesImpl(this);
  }

  /** 지금 채집할 수 있는 지점: 바라보는 칸 먼저, 그다음 서 있는 칸 */
  gatherTarget(): GatherPoint | undefined {
    return gatherTargetImpl(this);
  }

  /**
   * 도구 쿨다운이 끝났는지. 끝나기 직전(ACT_BUFFER_MS 안)에 누른 것은 버리지 않고 끝나는 순간 한 번 다시 실행
   * (줄지어 밭을 갈거나 물 줄 때 빠르게 눌러도 빠지지 않게)
   */
  toolReady(): boolean {
    return toolReadyImpl(this);
  }

  /** 희귀 채집물 줍기 / 큰 나무 치기 (판정은 서버) */
  hitSpawn(id: string, kind: string) {
    return hitSpawnImpl(this, id, kind);
  }

  gather(point: GatherPoint) {
    return gatherImpl(this, point);
  }

  onGathered(m: GatheredMessage) {
    return onGatheredImpl(this, m);
  }

  /** 도끼·곡괭이로 한 번 침: 살짝 흔들기 */
  onGatherHit(m: GatherHitMessage) {
    return onGatherHitImpl(this, m);
  }

  /**
   * 들고 있는 음식 먹기. 다시 구하기 어려운 음식(귀속: 새해 떡국 등)인데 기력이 거의 차 있어
   * 반도 못 채우면 한 번 묻고 먹음 (145/150에 떡국을 먹고 +5만 남던 것)
   */
  eat(held: ItemDef) {
    if (!this.room) return;
    const slot = this.inv.selected;
    const t = this.gameTime();
    const waste = eatWaste({
      bound: !!held.bound,
      energy: this.energy,
      energyMax: this.energyMax,
      food: foodEnergy(held, this.skills?.xp?.cooking ?? 0),
    });
    if (waste) {
      const morning = isBreakfastTime(t.hour) && isDish(held.id);
      const ok = window.confirm(
        `${held.name}${josa(held.name, '은')} 다시 구하기 어려운 음식이에요. 지금은 기력이 거의 차 있어서 +${waste.gain}만 차요 (원래 +${waste.food}).` +
          (morning ? ' (오늘 첫 아침이면 아침 덤으로 더 차요.)' : '') +
          ' 그래도 먹을까요?',
      );
      // 묻는 사이 툴바를 바꿨으면 먹지 않음
      if (!ok || this.inv.selected !== slot || this.inv.selectedItem()?.itemId !== held.id) return;
    }
    this.room.send(MESSAGE.eat, { slot });
  }

  /** 눈싸움: 들고 있는 눈덩이를 바라보는 쪽으로 (맞았는지는 서버가 snowball로 알려 줌) */
  throwSnowball() {
    if (!this.room || this.leaving) return;
    if (SNOWBALL_INDOOR_MAPS.includes(this.mapId)) {
      this.game.events.emit('notice', {
        text: '눈싸움은 밖에서 해요.',
        kind: 'info',
      } satisfies NoticeMessage);
      return;
    }
    const now = performance.now();
    if (now - this.lastSnowAt < SNOWBALL_COOLDOWN_MS) return;
    this.lastSnowAt = now;
    this.playAct(this.sprite, this.skin, this.facing);
    this.room.send(MESSAGE.snowball, {
      slot: this.inv.selected,
      facing: this.facing,
    } satisfies SnowThrowMessage);
  }

  /** 도구 사용 요청. 결과(칸·기력)는 서버 상태로 돌아옴 */
  useTool(x: number, y: number) {
    return useToolImpl(this, x, y);
  }

  showSelf() {
    return showSelfImpl(this);
  }

  /**
   * 서버 위치를 받으면: 서버가 아직 처리하지 않은 내 입력을 그 위에 다시 적용 → 예측 위치.
   * 예측이 맞았다면 차이 0. 틀렸으면(서버가 막았거나 입력을 버림) 서버 쪽으로 맞춤.
   */
  reconcile(p: PlayerState) {
    return reconcileImpl(this, p);
  }

  addRemote(id: string, p: PlayerState) {
    return addRemoteImpl(this, id, p);
  }

  pushSnapshot(id: string, p: PlayerState) {
    return pushSnapshotImpl(this, id, p);
  }

  removeRemote(id: string) {
    return removeRemoteImpl(this, id);
  }

  /** renderTime 시점의 위치를 앞뒤 스냅샷 사이 보간으로 구함 (순간이동 방지) */
  renderRemotes(renderTime: number) {
    return renderRemotesImpl(this, renderTime);
  }

  // ── 그리기 도우미 ─────────────────────────────────────

  place(sprite: Phaser.GameObjects.Sprite, label: Phaser.GameObjects.Text, x: number, y: number) {
    // setDepth는 값이 같아도 화면 전체를 다시 정렬하게 함 → 바뀔 때만 (매 프레임 부름)
    sprite.setPosition(x, y - FEET_DY);
    if (sprite.depth !== y) sprite.setDepth(y);
    placeShadow(sprite, x, y);
    // 우산을 쓰면 이름을 덮개 위로
    const lift = hasUmbrella(sprite) ? UMBRELLA_NAME_LIFT : 0;
    label.setPosition(Math.round(x), Math.round(y - FEET_DY - NAME_DY - lift));
    if (label.depth !== 100000 + y) label.setDepth(100000 + y);
  }

  /** skin = 입은 옷 코드 (art/outfitSprites.ts) */
  animate(
    sprite: Phaser.GameObjects.Sprite,
    skin: string,
    facing: Facing,
    moving: boolean,
    seated = false,
  ) {
    if (moving) {
      sprite.setData('actUntil', 0);
      sprite.anims.play(walkKey(skin, facing), true);
      return;
    }
    // 도구 쓰는 동작이 끝날 때까지는 서 있는 그림으로 덮지 않음
    // (프레임이 느리면 애니메이션 시간이 실제 시계보다 늦게 가므로 재생 중인지도 봄)
    if (performance.now() < ((sprite.getData('actUntil') as number | undefined) ?? 0)) return;
    if (sprite.anims.isPlaying && sprite.anims.currentAnim?.key.startsWith('act:')) return;
    // 모닥불 옆에 앉음 (주민 일과와 같은 앉은 그림)
    if (seated) {
      if (sprite.anims.isPlaying) sprite.anims.stop();
      const sit = sitFrame(skin, facing);
      if (sprite.texture.key !== sit.key || String(sprite.frame.name) !== String(sit.frame))
        sprite.setTexture(sit.key, sit.frame);
      return;
    }
    // 가만히 서 있기: 숨쉬기·눈 깜빡임 (art/outfitSprites.ts)
    playIdle(sprite, skin, facing);
  }

  /** 도구를 휘두르는 동작 (나: 보낼 때, 다른 사람: 서버의 act 알림) */
  playAct(
    sprite: Phaser.GameObjects.Sprite,
    skin: string,
    facing: Facing,
    pose: ToolPose = 'hand',
  ) {
    return playActImpl(this, sprite, skin, facing, pose);
  }

  /** 내가 지금 든 아이템의 도구 동작 모양 */
  heldPose(): ToolPose {
    return toolPose(this.inv.selectedItem()?.itemId);
  }

  /** 내 섬의 황금 워프 그림 ("x,y,끝시각", 빈 문자열이면 없음) */
  showGoldenWarp(value: string) {
    return showGoldenWarpImpl(this, value);
  }

  /** 내 섬에서 황금 워프를 밟으면 서버에 알림 (서버가 자리·시간을 다시 확인) */
  checkGoldenWarp() {
    return checkGoldenWarpImpl(this);
  }

  nameLabel(text: string, color: string) {
    const zoom = this.cameras.main.zoom;
    return this.add
      .text(0, 0, text, {
        fontFamily: WORLD_FONT,
        fontSize: worldTextSize('name'),
        fontStyle: 'bold',
        color,
        stroke: '#1b2430',
        strokeThickness: WORLD_STROKE,
        resolution: textResolution(zoom),
      })
      .setOrigin(0.5, 1);
  }

  /** sessionId의 머리 위치 (나 또는 다른 플레이어) */
  headOf(session: string): { x: number; y: number } | null {
    // 우산을 쓰면 말풍선도 덮개 위로
    const head = (s: Phaser.GameObjects.Sprite) => ({
      x: s.x,
      y: s.y - HEAD_DY - (hasUmbrella(s) ? UMBRELLA_NAME_LIFT : 0),
    });
    if (session === this.room?.sessionId) return head(this.sprite);
    const r = this.remotes.get(session);
    return r ? head(r.sprite) : null;
  }

  /** 근처 채팅 말풍선 (5초) */
  showBubble(session: string, text: string) {
    return showBubbleImpl(this, session, text);
  }

  /** 이모트 아이콘 (잠깐 위로 튀어 오름) */
  showEmote(session: string, id: EmoteId) {
    return showEmoteImpl(this, session, id);
  }

  addBubble(
    session: string,
    obj: Phaser.GameObjects.Text | Phaser.GameObjects.Image,
    ms: number,
    dy: number,
  ) {
    // 같은 사람의 같은 종류(말풍선/이모트)는 새것으로 바꿈
    const list = (this.bubbles.get(session) ?? []).filter((b) => {
      const same = b.obj.type === obj.type;
      if (same) b.obj.destroy();
      return !same;
    });
    list.push({ obj, until: performance.now() + ms, dy });
    this.bubbles.set(session, list);
    this.updateBubbles();
  }

  updateBubbles() {
    return updateBubblesImpl(this);
  }

  /** 머리 위 이름 겹침 풀기: 나 → 앞(아래)에 선 사람 순으로 자리를 차지하고, 겹치면 위로 (주민 이름표·말풍선은 그대로) */
  declutterLabels() {
    const labels = [
      this.label,
      ...[...this.remotes.values()]
        .map((r) => r.label)
        .filter((l) => l.visible)
        .sort((a, b) => b.y - a.y),
    ].filter((l) => l.visible);
    if (!labels.length) return;
    const lift = liftOverlaps(this.spawnView.textBoxes(), labels.map(boxOf));
    labels.forEach((l, i) => {
      if (lift[i]) l.setY(l.y + lift[i]);
    });
  }

  travel(next: WorldData) {
    if (this.leaving) return;
    this.leaving = true;
    this.moving = false;
    this.prev = { ...this.curr };
    const cam = this.cameras.main;
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart(next));
    cam.fadeOut(150);
  }

  setNet(patch: Partial<NetStatus>) {
    const prev = (this.registry.get('net') as NetStatus | undefined) ?? {
      state: 'connecting',
      players: 0,
      db: null,
    };
    this.registry.set('net', { ...prev, ...patch });
  }

  applyZoom() {
    const { width, height } = this.scale;
    const cam = this.cameras.main;
    // 집 안은 최대 1.5배 (가구·캐릭터를 크게). 단 집 가로 전체가 화면에 들어오는 만큼까지만
    // (세로로 든 휴대폰은 그대로)
    // 맵 그림은 HUD보다 크게 (world/zoom.ts WORLD_VIEW — 한 칸 64px 정도)
    const base = worldZoom(width, height);
    // 집 안은 지금 선 구역만 (다락이면 다락 구역 — houseLevel.ts houseAreaAt), 그 밖은 맵 전체
    const area =
      this.mapId === 'house'
        ? houseAreaAt(this.houseLevel, this.curr)
        : { floor: 'main' as const, x: 0, y: 0, w: this.info.widthPx, h: this.info.heightPx };
    this.houseFloor = area.floor;
    // 다락 집: 지금 층 밖을 가림 (화면이 층보다 크면 다른 층이 보이지 않게 — world/atticView.ts)
    if (this.mapId === 'house' && this.houseLevel >= ATTIC_LEVEL) {
      this.atticVeil ??= new AtticVeil(this);
      this.atticVeil.set(area, this.info.widthPx, this.info.heightPx);
    }
    cam.setZoom(
      this.mapId === 'house' ? Math.max(base, Math.min(base * 1.5, cam.width / area.w)) : base,
    );
    // 이미 만든 월드 글자(이름·말풍선 등)도 새 배율에 맞춰 다시 그림 (처음 만들 때는 배율이 1일 수 있음)
    const res = textResolution(cam.zoom);
    for (const o of this.children.list)
      if (o instanceof Phaser.GameObjects.Text && o.style.resolution !== res) o.setResolution(res);
    // 1배 화면(작은 PC 창)에서는 월드 글자를 키워 화면에 11px 아래로 보이지 않게 (worldText.ts)
    setWorldTextZoom(base);
    resizeWorldTexts(this.children.list);
    // 화면보다 작은 맵(집 안)은 가운데에: 경계를 화면 크기만큼 넓힘
    const W = area.w;
    const H = area.h;
    const bw = Math.max(W, cam.width / cam.zoom);
    const bh = Math.max(H, cam.height / cam.zoom);
    // 휴대폰 세로: 아래 약 400px는 조이스틱·버튼·채팅·툴바라서 캐릭터가 그 뒤에 숨음
    // → 캐릭터를 보이는 위쪽 가운데로 (카메라를 그만큼 아래로, 맵 아래 끝에서도 그럴 수 있게 경계를 늘림)
    const lift = this.touch && height > width ? Math.round(PORTRAIT_LIFT_PX / cam.zoom) : 0;
    cam.setFollowOffset(0, -lift);
    cam.setBounds(area.x + (W - bw) / 2, area.y + (H - bh) / 2, bw, bh + lift);
  }

  /** 집 안에서 가구를 들었거나, 낫으로 가구를 바라볼 때 (놓을·거둘 칸 표시) */
  /** 집 안 벽지·바닥 칸을 주인이 고른 그림으로 (맵 데이터는 그대로, 화면만) */
  paintHouse() {
    this.refreshWarmth();
    return paintHouseImpl(this);
  }

  /** 집 안: 집 온기 (houseWarmth.ts) — HUD 한 줄(등불·이름)과 누르면 자세히. 손님도 그 집의 온기를 봄 */
  refreshWarmth() {
    if (this.mapId !== 'house' || !this.decorView) return;
    const st = this.room?.state as { wall?: string; floor?: string } | undefined;
    const records = this.decorView.records();
    const w = houseWarmth(
      records,
      this.houseLevel,
      { wall: st?.wall, floor: st?.floor },
      (this.room?.state as { day?: number } | undefined)?.day,
    );
    this.registry.set('houseWarmth', { level: w.level, name: w.name, detail: warmthDetail(w) });
    if (!this.setGlow) {
      this.setGlow = new SetGlow(this);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        this.setGlow?.destroy();
        this.setGlow = null;
      });
    }
    for (const set of this.setGlow.set(w.rooms, records, this.houseLevel))
      this.game.events.emit('notice', {
        text: `${set.name} 세트를 한 방에 다 모았어요 — ${set.effectName} ✨`,
        kind: 'info',
      } satisfies NoticeMessage);
  }

  houseTarget(): boolean {
    return houseTargetImpl(this);
  }

  /** 가구를 들었거나 낫으로 가구를 바라봄 (손님이면 서버가 안 된다고 알려 줌) */
  houseAction(): boolean {
    return houseActionImpl(this);
  }

  tankTarget() {
    return tankTargetImpl(this);
  }
}
