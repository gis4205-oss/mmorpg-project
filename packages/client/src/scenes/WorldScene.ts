import Phaser from 'phaser';
import { Callbacks, type Room } from '@colyseus/sdk';
import {
  CLOSE_CODE,
  type ResidentChoiceMessage,
  type SmeltMessage,
  type SmeltingMessage,
  GRADE_COLOR,
  gradeOf,
  isMapId,
  isOwnedMap,
  isPrivateMap,
  FREEZING_MAPS,
  isDecorKind,
  isUnderlay,
  isWallDecor,
  type SleepMessage,
  type DecorTurnMessage,
  type UnshipMessage,
  type DiscardMessage,
  type BreakfastMessage,
  type GuestReplyMessage,
  type ChestLabelMessage,
  type DecorPushMessage,
  canTurn,
  decorOf,
  decorDistance,
  decorFoot,
  decorTiles,
  placeAnchor,
  tileBlocked,
  TOOL_RANGE,
  INTERACT_RANGE,
  MAP_DATA,
  MAP_LAYERS,
  MAP_NAMES,
  critterById,
  MESSAGE,
  GOLDEN_WARP_REACH,
  type GoldenMessage,
  PROTOCOL_VERSION,
  TICK_MS,
  TILE_GID,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  arrivalTile,
  decodeInput,
  emoteIndex,
  FARM_EXPANSIONS,
  createCatch,
  gatherAvailableIn,
  gatherFrame,
  gatherKind,
  isWeekend,
  encodeInput,
  groundOf,
  islandLayout,
  airportSpot,
  islandInfo,
  CLASSIC_ISLAND,
  type TiledMap,
  inToolRange,
  itemById,
  mapInfo,
  portalAt,
  stepMove,
  tileCenter,
  toGameTime,
  walkSpeedFor,
  type BuyMessage,
  type ChestMessage,
  type ChestMoveMessage,
  type CollisionGrid,
  type ContributeMessage,
  type FeedbackMessage,
  type MailMessage,
  type GmReplyMessage,
  type AdminMoveMessage,
  type MailboxMessage,
  type MailSendMessage,
  type GuestbookMessage,
  type CraftMessage,
  type FishEndMessage,
  type FishResultMessage,
  type FishStartMessage,
  type Station,
  type GatherHitMessage,
  type ActMessage,
  type SpawnHitMessage,
  type SpawnPickedMessage,
  GIANTS,
  type OutfitBuyMessage,
  type HouseStyleBuyMessage,
  type HouseStyleMessage,
  DEFAULT_HOUSE_STYLE,
  houseTileSwap,
  HOUSE_BASE_TILES,
  mapLayer,
  type OutfitWearMessage,
  type WardrobeMessage,
  type CollectionMessage,
  type CrittersMessage,
  type RequestsMessage,
  type ResidentsMessage,
  type FestivalMessage,
  type FestivalEnterMessage,
  type ResidentTalkMessage,
  type RequestTurnInMessage,
  type EventMessage,
  type MaintenanceMessage,
  type GatheredMessage,
  type GatherPoint,
  type SkillsMessage,
  type ProjectsMessage,
  type ClockMessage,
  type EmoteId,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type Facing,
  type MapId,
  type MapInfo,
  type MoveInput,
  type MoveMessage,
  type NoticeMessage,
  type SellMessage,
  type SessionInfo,
  type UseToolMessage,
  type Vec,
} from '@mmo/shared';
import { idleFrame } from './PreloadScene.ts';
import { ACT_MS, actKey, ensureOutfit, idle, lookCode, walkKey } from '../art/outfitSprites.ts';
import { joinMap, type MapConnection, type NetStatus } from '../network.ts';
import { flyPlane } from '../ui/plane.ts';
import { motion } from '../ui/motion.ts';
import { logout, showMessage } from '../ui/auth.ts';
import { FarmView, type FarmTileState } from '../world/farmView.ts';
import { InventoryUI } from '../ui/inventory.ts';
import { TradePanel, type TradeMode } from '../ui/trade.ts';
import type { SocialUI } from '../ui/social.ts';
import { FeedbackUI } from '../ui/feedback.ts';
import { MailPanel } from '../ui/mail.ts';
import { GuestbookPanel } from '../ui/guestbook.ts';
import { TouchControls, isTouchDevice } from '../ui/touch.ts';
import { BoardPanel } from '../ui/board.ts';
import { SkillsPanel } from '../ui/skills.ts';
import { newReqId } from '../reqId.ts';
import { FishingUI } from '../ui/fishing.ts';
import { CraftPanel } from '../ui/craft.ts';
import { ChestPanel } from '../ui/chest.ts';
import { DecorView, type DecorState } from '../world/decorView.ts';
import { drawDressing, mapLights } from '../world/mapDressing.ts';
import { WardrobePanel } from '../ui/wardrobe.ts';
import { CollectionPanel } from '../ui/collection.ts';
import { helpPanel } from '../ui/help.ts';
import { gameZoom } from '../world/zoom.ts';
import { FestivalDecor } from '../world/festivalDecor.ts';
import { WinterView } from '../world/winterView.ts';
import { SpawnView, type SpawnState } from '../world/spawnView.ts';
import { audio, type SfxName } from '../audio/engine.ts';
import { floatText } from '../world/effects.ts';
import type { LightSource } from '../world/ambience.ts';
import { setEscFallback } from '../ui/panelStack.ts';
import { ResidentChatPanel } from '../ui/residentChat.ts';
import {
  WORLD_FONT,
  WORLD_STROKE,
  resizeWorldTexts,
  worldTextSize,
  textResolution,
} from '../world/worldText.ts';
import { textSize } from '../ui/textSize.ts';
import {
  ACT_BUFFER_MS,
  BUBBLE_MS,
  CAMERA_DEADZONE,
  EMOTE_MS,
  FEET_DY,
  FURNITURE_LIGHTS,
  INTERP_DELAY_MS,
  type KeyName,
  type MeStatus,
  type PlayerState,
  type Remote,
  SNAP_DISTANCE,
  type StateCallbacks,
  type WorldData,
  type WorldStatus,
  asFacing,
  nameText,
} from './worldTypes.ts';
export type { MeStatus, WorldData, WorldStatus } from './worldTypes.ts';

export class WorldScene extends Phaser.Scene {
  private mapId!: MapId;
  private info!: MapInfo;
  private keys!: Record<KeyName, Phaser.Input.Keyboard.Key>;

  // 내 캐릭터 (예측)
  private sprite!: Phaser.GameObjects.Sprite;
  private label!: Phaser.GameObjects.Text;
  private prev: Vec = { x: 0, y: 0 };
  private curr: Vec = { x: 0, y: 0 };
  private facing: Facing = 'down';
  private moving = false;
  private look = 0;
  /** 내가 입은 옷 코드 */
  private skin = '';
  private energy = 150;
  private session!: SessionInfo;
  // 농장
  private farmView!: FarmView;
  private inv!: InventoryUI;
  private trade!: TradePanel;
  /** 상호작용 지점 (잡화점 주인·출하함)과 머리 위 "E" 안내 */
  private board!: BoardPanel;
  private skills!: SkillsPanel;
  private fishingUi!: FishingUI;
  private craft!: CraftPanel;
  /** 보관 상자 창, 꾸미기 그림, 맵 충돌 + 꾸미기 (농장) */
  private chest!: ChestPanel;
  private mail!: MailPanel;
  /** 집 방명록 (집 안에서만) */
  private guestbook: GuestbookPanel | null = null;
  private guestbookLabel: Phaser.GameObjects.Text | null = null;
  /** 휴대폰·태블릿이면 조이스틱과 버튼 */
  private touch: TouchControls | null = null;
  /** 우편함 그림 (편지가 오면 깃발) */
  private mailbox: Phaser.GameObjects.Sprite | null = null;
  private decorView!: DecorView;
  private grid!: CollisionGrid;
  private chestHint!: Phaser.GameObjects.Text;
  private bedHint!: Phaser.GameObjects.Text;
  private turnHint!: Phaser.GameObjects.Text;
  private spawnHint!: Phaser.GameObjects.Text;
  /** 지금 낚시 중 (입질 기다림 → 미니게임 → 서버 판정) */
  private fishing: {
    start: FishStartMessage;
    phase: 'wait' | 'play' | 'sent';
    biteAt: number;
    game: ReturnType<typeof createCatch> | null;
    toggles: number[];
    holding: boolean;
  } | null = null;
  /** 농장 확장 땅 (흙 그림), 등대 불빛 */
  private expansion: Phaser.GameObjects.Image[][] = [];
  private lighthouse: Phaser.GameObjects.Arc | null = null;
  /** 함께 채집물 (희귀·큰 나무) */
  private spawnView!: SpawnView;
  /** 옷장 (서버가 보낸 것) */
  private wardrobe: WardrobeMessage | null = null;
  /** 집 고치기 (잡화점 탭) */
  private houseStyle: HouseStyleMessage | null = null;
  /** 집 안: 벽지·바닥을 바꿔 그릴 바닥·장식 레이어 */
  private houseLayers: Phaser.Tilemaps.TilemapLayer[] = [];
  private wardrobePanel!: WardrobePanel;
  private collection!: CollectionPanel;
  /** 밤에 켜지는 맵 장식 (가로등·창문) */
  private staticLights: LightSource[] = [];
  /** 채집 지점 그림 (이름 → 그림), 오늘 이미 채집한 지점 */
  private nodes = new Map<string, { point: GatherPoint; sprite: Phaser.GameObjects.Sprite }>();
  private gathered = new Set<string>();
  /** 깊은숲 문 안내를 너무 자주 띄우지 않게 */
  private gateNoticeAt = 0;
  /** 마을 의뢰 해금 (market 등) — 장터 노점·떠돌이 상인 표시 */
  private unlocks: string[] = [];
  private market: Phaser.GameObjects.GameObject[] = [];
  private merchant: Phaser.GameObjects.GameObject[] = [];
  /** 마을 의뢰 3 "광장 꽃밭 가꾸기" 달성 후 광장 화분 */
  private flowers: Phaser.GameObjects.Image[] = [];
  private festivalDecor: FestivalDecor | null = null;
  private winterView: WinterView | null = null;
  /** 내 섬의 황금 워프 (golden.ts): 칸·그림, 밟았다고 보낸 시각 */
  private goldenWarp: {
    x: number;
    y: number;
    sprite: Phaser.GameObjects.Sprite;
    label: Phaser.GameObjects.Text;
  } | null = null;
  private goldenSentAt = 0;
  private spots: {
    mode: TradeMode | 'board' | Station | 'mailbox' | 'guestbook' | 'dock' | 'airport';
    tileX: number;
    tileY: number;
    hint: Phaser.GameObjects.Text;
  }[] = [];
  private target!: Phaser.GameObjects.Rectangle;
  private residentChat!: ResidentChatPanel;
  private lastToolAt = 0;
  /** 쿨다운이 끝나기 직전에 누른 사용 버튼 (끝나면 한 번 실행) */
  private queuedAct: Phaser.Time.TimerEvent | null = null;
  private retryAct: () => void = () => {};
  private lastBits = 0;
  private seq = 0;
  private pending: MoveMessage[] = [];
  private acc = 0;
  /** 서버가 내 위치를 알려 주기 전(또는 연결 실패 전)에는 움직이지 않음 → 시작 위치가 어긋나지 않게 */
  private ready = false;
  private leaving = false;
  /** create가 불릴 때마다 증가. 이전 맵의 늦게 도착한 연결을 버리는 데 씀 */
  private generation = 0;

  // 네트워크
  private room: Room | null = null;
  private remotes = new Map<string, Remote>();
  private social!: SocialUI;
  private feedback!: FeedbackUI;
  /** 지금 들어와 있는 농장의 주인 (없으면 내 농장 또는 마을) */
  private owner: string | undefined;
  /** 이 장면을 연 값 (섬이 다르면 같은 값 + 섬으로 다시 염) */
  private lastData: WorldData = { map: 'town' };
  /** farm: 그리고 있는 섬 시드 */
  private island: string | undefined;
  /** 이 장면의 지도 (농장은 주인의 섬) */
  private mapData!: TiledMap;
  /** 머리 위 말풍선·이모트 (sessionId → 그림, 사라질 시각) */
  private bubbles = new Map<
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
    this.mapData = layout?.map ?? MAP_DATA[data.map];
    this.info = layout ? islandInfo(layout.seed) : mapInfo(data.map);
    this.grid = this.info.grid;
    this.ready = false;
    this.leaving = false;
    this.acc = 0;
    this.seq = 0;
    this.lastBits = 0;
    this.pending = [];
    this.room = null;
    this.remotes = new Map();
    this.bubbles = new Map();
    this.social = this.registry.get('social') as SocialUI;
    this.owner =
      isOwnedMap(data.map) && data.owner !== this.registry.get('session')?.accountId
        ? data.owner
        : undefined;

    // 섬 지도는 미리 받지 않으니 처음 들어갈 때 캐시에 넣음 (classic은 PreloadScene의 'farm')
    const mapKey = layout && layout.seed !== CLASSIC_ISLAND ? `farm:${layout.seed}` : data.map;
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
    // 풀 가장자리·물가·그림자·물 반짝임 (바닥 위, 장식 아래)
    const sparkles = drawDressing(this, this.mapData, TILE_SIZE);
    // 눈 오는 날: 지붕·나무·땅의 눈과 얼어붙은 연못 (집 안·동굴은 없음)
    this.winterView =
      data.map === 'house' || data.map === 'cave'
        ? null
        : new WinterView(this, this.mapData, TILE_SIZE, FREEZING_MAPS.includes(data.map), sparkles);
    this.staticLights = mapLights(this.mapData, TILE_SIZE);
    // 반짝이는 희귀 채집물·큰 나무 (서버 상태로 그림)
    this.spawnView = new SpawnView(this, data.map);
    const decorLayer = map.createLayer('decor', tiles);
    this.houseLayers =
      data.map === 'house' && groundLayer && decorLayer ? [groundLayer, decorLayer] : [];
    // collision 레이어는 그리지 않음. 충돌 계산은 @mmo/shared의 stepMove가 함

    this.session = this.registry.get('session') as SessionInfo;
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
    this.label = this.nameLabel(this.session.character?.name ?? '', '#fff6c8')
      .setAlign('center')
      .setVisible(false);

    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = this.input.keyboard!.addKeys({
      up: K.UP,
      down: K.DOWN,
      left: K.LEFT,
      right: K.RIGHT,
      w: K.W,
      a: K.A,
      s: K.S,
      d: K.D,
      space: K.SPACE,
    }) as Record<KeyName, Phaser.Input.Keyboard.Key>;

    // 농장: 칸 그리기, 도구가 닿을 칸 테두리 (서 있는 칸)
    this.farmView = new FarmView(this);
    this.decorView = new DecorView(this, () => (this.grid = this.decorView.grid(this.info.grid)));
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
      if (this.fishing?.phase === 'wait') {
        this.fishing = null;
        this.fishingUi.close();
      }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => setEscFallback(null));
    kb.on('keydown-E', () => this.interact());
    kb.on('keydown-R', () => this.turnFurniture());
    kb.on('keydown-Q', () => this.pushFurniture());
    // 스페이스·클릭 모두 같은 칸: 내가 서 있는 칸 (테두리로 표시)
    const act = () => {
      // 입질을 기다리는 중에 한 번 더 누르면 그만 (휴대폰에는 ESC가 없음)
      if (this.fishing) {
        if (this.fishing.phase === 'wait') {
          this.fishing = null;
          this.fishingUi.close();
        }
        return;
      }
      const held = itemById(this.inv.selectedItem()?.itemId);
      if (held?.rod) return this.cast();
      const me = this.myTile();
      const spawn = this.spawnView.target(me.x, me.y);
      // 주민 옆이면 말 걸기 (무엇을 들고 있든)
      if (spawn?.kind === 'resident') return this.hitSpawn(spawn.id, spawn.kind);
      // 동물 옆이면 들고 있는 것을 먹이로. 좋아하지 않는 음식이면 그냥 먹음
      const likes = spawn?.kind === 'critter' ? critterById(spawn.item)?.likes : undefined;
      if (spawn && likes && !(held?.kind === 'food' && !likes.includes(held.id)))
        return this.hitSpawn(spawn.id, spawn.kind);
      if (held?.kind === 'food') return this.room?.send(MESSAGE.eat, { slot: this.inv.selected });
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
    kb.on('keydown-SPACE', act);
    this.touch = isTouchDevice()
      ? new TouchControls({
          use: act,
          interact: () => this.interact(),
          push: () => this.pushFurniture(),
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
        if (pointer.leftButtonDown() && !this.touch) act();
      },
    );

    const cam = this.cameras.main;
    cam.startFollow(this.sprite, true);
    // 가운데 작은 데드존: 조금 움직이거나 서버가 위치를 살짝 고쳐도 화면이 따라 흔들리지 않게 (월드 px)
    cam.setDeadzone(CAMERA_DEADZONE.w, CAMERA_DEADZONE.h);
    cam.setRoundPixels(true);
    this.applyZoom();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
      if (this.room) this.social.detach(this.room);
      void this.room?.leave();
      this.room = null;
    });
    cam.fadeIn(150);

    this.registry.set('map', data.map);
    this.registry.set('mapLabel', MAP_NAMES[data.map]);
    this.registry.set('goldenUntil', 0);
    this.registry.set('goldenWarpUntil', 0);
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
        console.warn('서버 연결 실패 → 오프라인으로 걷기 (저장 안 됨)', err);
        this.setNet({ state: 'offline', players: 0 });
        this.showSelf();
      },
    );
  }

  override update(_time: number, delta: number) {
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
    this.place(this.sprite, this.label, x, y);
    this.animate(this.sprite, this.skin, this.facing, this.moving);

    this.renderRemotes(performance.now() - INTERP_DELAY_MS);
    this.updateBubbles();
    this.updateTarget();
    this.updateSpots();
  }

  private fixedTick() {
    this.fishTick();
    const input = this.readInput();
    const bits = encodeInput(input);
    this.prev = { ...this.curr };
    // 키를 누르고 있을 때와, 손을 뗀 첫 틱(멈춤을 알리려고)만 계산·전송
    if (bits !== 0 || this.lastBits !== 0) {
      const r = stepMove(this.grid, this.curr, input, TICK_MS / 1000, walkSpeedFor(this.energy));
      this.curr = { x: r.x, y: r.y };
      if (r.facing) this.facing = r.facing;
      this.moving = r.moving;
      if (this.room) {
        const msg: MoveMessage = { seq: ++this.seq, input: bits };
        this.pending.push(msg);
        this.room.send(MESSAGE.move, msg);
      }
    }
    this.lastBits = bits;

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
    } else if (portal) {
      // 친구 농장 ↔ 친구 집은 같은 주인
      const owner = this.owner && isOwnedMap(portal.targetMap) ? { owner: this.owner } : {};
      this.travel({ map: portal.targetMap, from: this.mapId, facing: this.facing, ...owner });
    }
  }

  private readInput(): MoveInput {
    const k = this.keys;
    if (this.fishing) return { up: false, down: false, left: false, right: false };
    const t = this.touch?.input();
    return {
      up: k.up.isDown || k.w.isDown || !!t?.up,
      down: k.down.isDown || k.s.isDown || !!t?.down,
      left: k.left.isDown || k.a.isDown || !!t?.left,
      right: k.right.isDown || k.d.isDown || !!t?.right,
    };
  }

  // ── 서버 연결 ─────────────────────────────────────────

  private attach({ room, welcome }: MapConnection, generation: number) {
    // 연결되는 사이에 다른 맵으로 이동했으면 이 룸은 버림
    if (generation !== this.generation || this.leaving) {
      void room.leave();
      return;
    }
    if (welcome.protocolVersion !== PROTOCOL_VERSION) {
      void room.leave();
      this.setNet({ state: 'version', players: 0 });
      return;
    }
    this.room = room;
    this.registry.set('clock', {
      worldEpochMs: welcome.worldEpochMs,
      clockOffsetMs: welcome.serverTimeMs - Date.now(),
    });
    this.setNet({ state: 'online', db: welcome.db });

    const me = room.sessionId;
    const $ = Callbacks.get(room) as unknown as StateCallbacks;
    const state = room.state as { day: number; weather: string };
    $.onAdd('players', (p: PlayerState, id: string) => {
      if (id === me) {
        // 처음 받은 위치로 바로 옮김 (로그인하면 저장된 위치에서 시작)
        this.prev = { x: p.x, y: p.y };
        this.curr = { x: p.x, y: p.y };
        this.facing = asFacing(p.facing);
        this.look = p.look;
        this.skin = ensureOutfit(this, p.outfit || lookCode(p.look));
        this.updateMe(p);
        this.label.setText(nameText(p));
        $.onChange(p, () => {
          this.reconcile(p);
          if (this.label.text !== nameText(p)) this.label.setText(nameText(p));
          // 옷장에서 옷을 갈아입으면
          if (p.outfit && p.outfit !== this.skin) this.skin = ensureOutfit(this, p.outfit);
        });
        this.showSelf();
      } else {
        this.addRemote(id, p);
        $.onChange(p, () => this.pushSnapshot(id, p));
      }
      this.setNet({ players: this.remotes.size + 1 });
    });
    $.onRemove('players', (_p: PlayerState, id: string) => {
      this.removeRemote(id);
      this.setNet({ players: this.remotes.size + 1 });
    });
    $.onAdd('tiles', (t: FarmTileState) => {
      this.farmView.set(t);
      $.onChange(t, () => this.farmView.set(t));
    });
    $.onRemove('tiles', (t: FarmTileState) => this.farmView.remove(t.x, t.y));
    $.onAdd('decor', (d: DecorState) => {
      this.decorView.set(d);
      $.onChange(d, () => this.decorView.update(d));
    });
    $.onRemove('decor', (d: DecorState) => this.decorView.remove(d));
    $.onAdd('spawns', (s: SpawnState, id: string) => {
      this.spawnView.add(id, s);
      $.onChange(s, () => this.spawnView.change(id, s));
    });
    $.onRemove('spawns', (_s: SpawnState, id: string) => this.spawnView.remove(id));
    room.onMessage(MESSAGE.spawnPicked, (m: SpawnPickedMessage) => this.spawnView.markPicked(m.id));
    room.onMessage(MESSAGE.chest, (m: ChestMessage) => this.chest.set(m));
    room.onMessage(MESSAGE.smelting, (m: SmeltingMessage) => this.craft.setSmelting(m.jobs));
    room.onMessage(MESSAGE.sleep, () => this.sleepFade());
    // 든든한 아침: 머리 위로 글자가 떠오름
    room.onMessage(MESSAGE.breakfast, (m: BreakfastMessage) => {
      floatText(
        this,
        this.sprite.x,
        this.sprite.y,
        m.weatherMatch ? '날씨 딱 맞는 아침!' : '든든한 아침!',
        '#ffe38a',
      );
      audio.play('harvest');
    });
    room.onMessage(MESSAGE.mail, (m: MailMessage) => {
      if (m.letters) this.mail.set(m.letters);
      if (m.sent) this.mail.sent();
    });
    room.onMessage(MESSAGE.mailbox, (m: MailboxMessage) => this.onMailbox(m.unread));
    const onWorld = () => {
      this.registry.set('world', { day: state.day, weather: state.weather } satisfies WorldStatus);
      this.refreshNodes();
      this.winterView?.show(state.weather === 'snow');
    };
    $.listen('day', onWorld, true);
    $.listen('weather', onWorld, true);
    // 농장: 룸이 알려 준 섬이 그린 섬과 다르면 그 섬으로 다시 (시드를 모르고 들어온 친구 농장 등)
    if (this.mapId === 'farm')
      $.listen(
        'island',
        () => {
          const seed = (room.state as { island?: string }).island;
          if (!seed || seed === this.island || this.leaving) return;
          this.travel({ ...this.lastData, island: seed });
        },
        true,
      );
    // 집 안: 주인이 고른 벽지·바닥 (잡화점에서 바꾸면 바로)
    if (this.houseLayers.length) {
      $.listen('wall', () => this.paintHouse(), true);
      $.listen('floor', () => this.paintHouse(), true);
    }
    // 운영자 명령 결과: 채팅창에 여러 줄
    room.onMessage(MESSAGE.gmReply, (m: GmReplyMessage) => {
      for (const line of m.lines)
        this.social.chat.system(line, m.kind === 'error' ? 'error' : 'gm');
    });
    // 운영자가 다른 맵으로 옮김 (소환·구출·가기)
    room.onMessage(MESSAGE.adminMove, (m: AdminMoveMessage) => {
      if (this.leaving || !isMapId(m.map)) return;
      this.travel({ map: m.map, ...(m.owner ? { owner: m.owner } : {}) });
    });
    room.onMessage(MESSAGE.notice, (n: NoticeMessage) => {
      this.game.events.emit('notice', n);
      const sound: Partial<Record<NoticeMessage['kind'], SfxName>> = {
        error: 'error',
        harvest: 'harvest',
        social: 'bell',
        town: 'fanfare',
      };
      // 숙련도 레벨업·주민과 더 친해짐은 전용 소리 (마을 소식 팡파르 대신)
      const s = n.text.includes('숙련도 Lv')
        ? 'levelup'
        : n.text.includes('더 친해졌어요')
          ? 'heart'
          : sound[n.kind];
      if (s) audio.play(s);
      if (n.kind === 'social' || n.kind === 'town') this.social.chat.system(n.text);
    });
    // 친구 농장이면 "OO의 농장", 주인이 접속하지 않았으면 "· 구경만"
    const ownerLabel = () => {
      const st = room.state as { ownerName?: string; ownerAway?: boolean };
      if (isOwnedMap(this.mapId) && this.owner && st.ownerName) {
        const place = `${st.ownerName}의 ${this.mapId === 'house' ? '집' : '농장'}`;
        this.registry.set('mapLabel', st.ownerAway ? `${place} · 주인 없음(구경만)` : place);
      }
    };
    $.listen('ownerName', ownerLabel, true);
    $.listen('ownerAway', ownerLabel, true);
    // 황금섬: 내 섬의 워프 / 황금섬에서 남은 시간 (HUD)
    $.listen(
      'goldenWarp',
      () => this.showGoldenWarp((room.state as { goldenWarp?: string }).goldenWarp ?? ''),
      true,
    );
    $.listen(
      'goldenUntil',
      () =>
        this.registry.set('goldenUntil', (room.state as { goldenUntil?: number }).goldenUntil ?? 0),
      true,
    );
    this.social.attach({
      room,
      bubble: (session, text) => this.showBubble(session, text),
      emote: (session, id) => this.showEmote(session, id),
      visitFarm: (friend, map) => {
        if (this.leaving) return;
        this.travel({
          map,
          from: 'town',
          owner: friend.accountId,
          ...(friend.island ? { island: friend.island } : {}),
        });
      },
      mine: () => ({ slots: this.inv.slots, gold: this.inv.gold, selected: this.inv.selected }),
      dev: (command) => room.send(MESSAGE.dev, { command }),
      flyTo: (go) => {
        if (this.leaving) return;
        // 비행기 연출 뒤 그 섬의 마을 문(비행장) 옆에 내림
        void flyPlane(`${go.ownerName}님의 섬으로 날아가는 중…`).then(() => {
          if (!this.leaving)
            this.travel({ map: 'farm', from: 'town', owner: go.owner, island: go.island });
        });
      },
      canKick: () => isOwnedMap(this.mapId) && !this.owner,
    });
    room.onMessage(MESSAGE.inventory, (m: InventoryMessage) => this.inv.setFull(m));
    room.onMessage(MESSAGE.guestbook, (m: GuestbookMessage) => {
      this.guestbook?.set(m);
      this.guestbookLabel?.setText(`방명록 ♥${m.likes}`);
    });
    room.onMessage(MESSAGE.projects, (m: ProjectsMessage) => this.onProjects(m));
    room.onMessage(MESSAGE.requests, (m: RequestsMessage) => this.board.setRequests(m));
    room.onMessage(MESSAGE.residentTalk, (m: ResidentTalkMessage) => {
      this.spawnView.say(m.id, m.text);
      if (m.chat) this.residentChat.open(m.text, m.chat);
    });
    room.onMessage(MESSAGE.residents, (m: ResidentsMessage) => this.collection.setResidents(m));
    // 마을 축제: HUD 남은 시간, 광장 장식(마을에서만), 게시판 축제 탭
    room.onMessage(MESSAGE.festival, (m: FestivalMessage) => {
      // 모두에게 보내는 순위에는 내 출품이 없으니 이전 것을 지킴
      const prev = this.registry.get('festival') as FestivalMessage | undefined;
      const msg = m.mine || !prev?.mine || !m.festival ? m : { ...m, mine: prev.mine };
      this.registry.set('festival', msg);
      this.board.setFestival(msg);
      this.festivalDecor?.show(this.mapId === 'town' && !!msg.festival?.active);
    });
    room.send(MESSAGE.festival);
    room.send(MESSAGE.residents);
    room.onMessage(MESSAGE.gathered, (m: GatheredMessage) => this.onGathered(m));
    room.onMessage(MESSAGE.act, (m: ActMessage) => {
      const r = this.remotes.get(m.session);
      if (r && !r.moving) this.playAct(r.sprite, r.skin, r.facing);
    });
    room.onMessage(MESSAGE.fishStart, (m: FishStartMessage) => this.onFishStart(m));
    room.onMessage(MESSAGE.fishEnd, (m: FishEndMessage) => {
      this.fishing = null;
      audio.play(m.caught ? 'catch' : 'miss');
      this.fishingUi.result(m.caught, m.itemId);
    });
    room.onMessage(MESSAGE.gatherHit, (m: GatherHitMessage) => this.onGatherHit(m));
    room.onMessage(MESSAGE.skills, (m: SkillsMessage) => {
      this.skills.set(m.xp);
      this.trade.refresh();
    });
    room.onMessage(MESSAGE.houseStyle, (m: HouseStyleMessage) => {
      this.houseStyle = m;
      this.trade.refresh();
    });
    room.send(MESSAGE.houseStyle);
    room.onMessage(MESSAGE.wardrobe, (m: WardrobeMessage) => {
      this.wardrobe = m;
      this.wardrobePanel.set(m);
      this.trade.refresh();
    });
    room.send(MESSAGE.gathered);
    room.onMessage(MESSAGE.collection, (m: CollectionMessage) => this.collection.set(m));
    // 운영자 이벤트: HUD에 남은 시간 (맵을 옮겨도 registry에 남음)
    room.onMessage(MESSAGE.event, (m: EventMessage) => this.registry.set('event', m));
    room.send(MESSAGE.event);
    // 점검 예정: HUD에 카운트다운 (맵을 옮겨도 registry에 남음)
    room.onMessage(MESSAGE.maintenance, (m: MaintenanceMessage) =>
      this.registry.set('maintenance', m),
    );
    room.send(MESSAGE.maintenance);
    room.onMessage(MESSAGE.critters, (m: CrittersMessage) => {
      this.collection.setBonds(m.bonds);
      if (m.fed) this.spawnView.heart(m.fed);
    });
    room.send(MESSAGE.critters);
    room.send(MESSAGE.wardrobe);
    room.send(MESSAGE.collection);
    room.send(MESSAGE.skills);
    room.send(MESSAGE.projects);
    room.onMessage(MESSAGE.inventoryUpdate, (m: InventoryUpdateMessage) => this.inv.applyUpdate(m));
    // 핸들러를 등록한 뒤 인벤토리를 요청 (입장 직후 서버가 보낸 것은 놓쳤을 수 있음)
    room.send(MESSAGE.inventory);
    room.onMessage(MESSAGE.clock, (c: ClockMessage) => {
      this.registry.set('clock', {
        worldEpochMs: welcome.worldEpochMs,
        clockOffsetMs: c.serverTimeMs - Date.now(),
      });
    });
    room.onLeave((code: number) => {
      if (this.room !== room) return;
      this.social.detach(room);
      this.room = null;
      this.pending = [];
      for (const id of [...this.remotes.keys()]) this.removeRemote(id);
      this.setNet({ state: 'lost', players: 0 });
      const message =
        code === CLOSE_CODE.duplicateLogin
          ? '다른 곳에서 같은 계정으로 접속해서 이 화면의 연결을 끊었습니다.'
          : code === CLOSE_CODE.kicked
            ? '운영자가 접속을 끊었습니다. 진행은 저장되어 있어요.'
            : code === CLOSE_CODE.banned
              ? '운영자가 접속을 차단했습니다.'
              : code === CLOSE_CODE.maintenance
                ? '점검을 시작했어요. 진행은 저장되어 있어요. 잠시 뒤에 다시 접속해 주세요.'
                : '서버와 연결이 끊겼습니다. 마지막 위치는 저장되어 있어요.';
      void showMessage(message, '다시 접속').then(() => location.reload());
    });
  }

  /** 인벤토리·상점 창(HTML)과 잡화점 주인·출하함 */
  private createUi() {
    this.inv = new InventoryUI((from, to) => this.room?.send(MESSAGE.moveItem, { from, to }));
    this.inv.select((this.registry.get('selectedSlot') as number | undefined) ?? 0);
    this.inv.onSelect = (i) => this.registry.set('selectedSlot', i);
    const req = newReqId;
    this.inv.bagActions = {
      sort: () => this.room?.send(MESSAGE.sortBag),
      discard: (slot, quantity) =>
        this.room?.send(MESSAGE.discard, { req: req(), slot, quantity } satisfies DiscardMessage),
    };
    this.trade = new TradePanel(
      this.inv,
      {
        buy: (itemId, quantity, merchant) =>
          this.room?.send(MESSAGE.buy, {
            req: req(),
            itemId,
            quantity,
            ...(merchant ? { shop: 'merchant' as const } : {}),
          } satisfies BuyMessage),
        sell: (slot, quantity) =>
          this.room?.send(MESSAGE.sell, { req: req(), slot, quantity } satisfies SellMessage),
        ship: (slot, quantity) =>
          this.room?.send(MESSAGE.ship, { req: req(), slot, quantity } satisfies SellMessage),
        unship: (index) =>
          this.room?.send(MESSAGE.unship, { req: req(), index } satisfies UnshipMessage),
        upgrade: (from) => this.room?.send(MESSAGE.upgrade, { req: req(), from }),
        expand: () => this.room?.send(MESSAGE.expand, { req: req() }),
        bagQuest: (itemId) => this.room?.send(MESSAGE.bagQuest, { req: req(), itemId }),
        buyOutfit: (itemId) =>
          this.room?.send(MESSAGE.outfitBuy, { req: req(), itemId } satisfies OutfitBuyMessage),
        houseStyle: (id) =>
          this.room?.send(MESSAGE.houseStyle, { req: req(), id } satisfies HouseStyleBuyMessage),
      },
      () => this.skills?.xp ?? null,
      () => this.wardrobe?.owned ?? [],
      () => this.houseStyle,
    );
    this.wardrobePanel = new WardrobePanel((outfit) =>
      this.room?.send(MESSAGE.outfitWear, { outfit } satisfies OutfitWearMessage),
    );
    this.collection = new CollectionPanel(() => this.gameTime().day);
    this.fishingUi = new FishingUI();
    this.craft = new CraftPanel(
      this.inv,
      () => this.skills.xp,
      (recipeId, quantity) =>
        this.room?.send(MESSAGE.craft, { req: req(), recipeId, quantity } satisfies CraftMessage),
      (recipeId, quantity) =>
        this.room?.send(MESSAGE.smelt, { req: req(), recipeId, quantity } satisfies SmeltMessage),
      () => this.room?.state.day ?? 0,
    );
    this.skills = new SkillsPanel();
    this.residentChat = new ResidentChatPanel((residentId, heart, choice) =>
      this.room?.send(MESSAGE.residentChoice, {
        residentId,
        heart,
        choice,
      } satisfies ResidentChoiceMessage),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.residentChat.destroy());
    // 글자 크게를 바꾸면 이미 있는 이름·말풍선도 바로
    const offSize = textSize.onChange(() => resizeWorldTexts(this.children.list));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offSize);
    this.feedback = new FeedbackUI(
      (kind, text, client) =>
        this.room?.send(MESSAGE.feedback, {
          req: req(),
          kind,
          text,
          client,
        } satisfies FeedbackMessage),
      () => this.game.loop.actualFps,
    );
    this.mail = new MailPanel(this.inv, {
      send: (to, text, attach, gold) =>
        this.room?.send(MESSAGE.mailSend, {
          req: req(),
          to,
          text,
          ...(attach ? { slot: attach.slot, quantity: attach.quantity } : {}),
          ...(gold ? { gold } : {}),
        } satisfies MailSendMessage),
      claim: (id) => this.room?.send(MESSAGE.mailClaim, { req: req(), id }),
      remove: (id) => this.room?.send(MESSAGE.mailDelete, { id }),
    });
    this.guestbook =
      this.mapId === 'house'
        ? new GuestbookPanel(this.session.character?.name ?? '', !this.owner, {
            like: (liked) => this.room?.send(MESSAGE.guestLike, { liked }),
            note: (text) => this.room?.send(MESSAGE.guestNote, { text }),
            erase: (characterId) => this.room?.send(MESSAGE.guestErase, { characterId }),
            reply: (characterId, text) =>
              this.room?.send(MESSAGE.guestReply, {
                characterId,
                text,
              } satisfies GuestReplyMessage),
          })
        : null;
    this.chest = new ChestPanel(
      this.inv,
      (x, y, dir, slot) =>
        this.room?.send(MESSAGE.chestMove, { x, y, dir, slot } satisfies ChestMoveMessage),
      (x, y, text) =>
        this.room?.send(MESSAGE.chestLabel, { x, y, text } satisfies ChestLabelMessage),
    );
    this.createNodes();
    this.board = new BoardPanel(
      this.inv,
      (slot, quantity) =>
        this.room?.send(MESSAGE.contribute, {
          req: req(),
          slot,
          quantity,
        } satisfies ContributeMessage),
      (index, day) =>
        this.room?.send(MESSAGE.requestTurnIn, {
          req: req(),
          index,
          day,
        } satisfies RequestTurnInMessage),
      () => this.room?.send(MESSAGE.requests),
      (slot) =>
        this.room?.send(MESSAGE.festivalEnter, { req: req(), slot } satisfies FestivalEnterMessage),
    );
    // 물건이 들어오면 머리 위로 "+N 이름" (등급 색). 여러 개면 조금씩 늦게 겹치지 않게
    this.inv.onGain = (gains) => {
      gains.slice(0, 3).forEach((g, k) => {
        const def = itemById(g.itemId);
        if (!def) return;
        this.time.delayedCall(k * 180, () => {
          if (!this.sprite.active) return;
          floatText(
            this,
            this.sprite.x,
            this.sprite.y - 4,
            `+${g.n} ${def.name}`,
            GRADE_COLOR[gradeOf(g.itemId)],
          );
        });
      });
    };
    this.inv.onChange = () => {
      this.trade.refresh();
      this.board.refresh();
      this.craft?.refresh();
      this.chest?.refresh();
      this.mail?.refresh();
      this.social.inventoryChanged();
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.inv.destroy();
      this.trade.destroy();
      this.board.destroy();
      this.skills.destroy();
      this.wardrobePanel.destroy();
      this.collection.destroy();
      this.festivalDecor?.destroy();
      this.winterView?.destroy();
      this.fishingUi.destroy();
      this.craft.destroy();
      this.chest.destroy();
      this.feedback.destroy();
      this.mail.destroy();
      this.guestbook?.destroy();
    });

    this.spots = [];
    const shop = this.info.points.npc_shop;
    if (shop) {
      const c = tileCenter(shop);
      this.add.sprite(c.x, c.y - FEET_DY, 'player', idleFrame(3, 'down')).setDepth(c.y);
      this.nameLabel('잡화점 주인', '#ffe38a')
        .setPosition(c.x, c.y - FEET_DY - 9)
        .setDepth(100000);
      this.spots.push({ mode: 'shop', ...shop, hint: this.hint(c.x, c.y - FEET_DY - 17) });
    }
    // 마을 의뢰 게시판지기
    const keeper = this.info.points.npc_board;
    if (keeper) {
      const c = tileCenter(keeper);
      this.add.sprite(c.x, c.y - FEET_DY, 'player', idleFrame(2, 'down')).setDepth(c.y);
      this.nameLabel('게시판지기', '#ffe38a')
        .setPosition(c.x, c.y - FEET_DY - 9)
        .setDepth(100000);
      this.spots.push({ mode: 'board', ...keeper, hint: this.hint(c.x, c.y - FEET_DY - 17) });
    }
    // 장터 노점 (의뢰 1 해금 후)과 떠돌이 상인 (+ 주말)
    this.unlocks = [];
    this.market = [];
    this.merchant = [];
    const stall = this.info.points.market;
    if (stall) {
      const c = tileCenter(stall);
      this.market.push(
        this.add
          .image(c.x, c.y + 8, 'props')
          .setOrigin(0.5, 1)
          .setDepth(c.y + 8)
          .setVisible(false),
        this.nameLabel('장터', '#ffe38a')
          .setPosition(c.x, c.y - 26)
          .setDepth(100000)
          .setVisible(false),
      );
    }
    this.flowers = [];
    this.festivalDecor = this.mapId === 'town' ? new FestivalDecor(this) : null;
    if (this.mapId === 'town') {
      for (const [x, y] of [
        [23, 14],
        [36, 14],
        [23, 25],
        [36, 25],
        [27, 16],
        [32, 16],
        [26, 21],
        [33, 21],
      ]) {
        const c = tileCenter({ tileX: x!, tileY: y! });
        // tiles.png 29번(화분) = 프레임 28
        this.flowers.push(
          this.add.image(c.x, c.y, 'tilesheet', 28).setDepth(c.y).setVisible(false),
        );
      }
    }
    const trader = this.info.points.npc_merchant;
    if (trader) {
      const c = tileCenter(trader);
      this.merchant.push(
        this.add
          .sprite(c.x, c.y - FEET_DY, 'player', idleFrame(1, 'down'))
          .setDepth(c.y)
          .setVisible(false),
        this.nameLabel('떠돌이 상인', '#ffd0a0')
          .setPosition(c.x, c.y - FEET_DY - 9)
          .setDepth(100000)
          .setVisible(false),
      );
      this.spots.push({ mode: 'merchant', ...trader, hint: this.hint(c.x, c.y - FEET_DY - 17) });
    }
    // 화덕(농장)·작업대(광장): 요리·제작
    for (const station of ['stove', 'workbench'] as const) {
      const p = this.info.points[station];
      if (!p) continue;
      const c = tileCenter(p);
      this.add
        .sprite(c.x, c.y + TILE_SIZE / 2, 'nodes', station === 'stove' ? 14 : 15)
        .setOrigin(0.5, 1)
        .setDepth(c.y + 7);
      this.spots.push({ mode: station, ...p, hint: this.hint(c.x, c.y - 18) });
    }
    // 우편함 (광장): 편지가 오면 깃발이 섬
    this.mailbox = null;
    const post = this.info.points.mailbox;
    if (post) {
      const c = tileCenter(post);
      const unread = (this.registry.get('mailUnread') as number | undefined) ?? 0;
      this.mailbox = this.add
        .sprite(c.x, c.y + TILE_SIZE / 2, 'nodes', unread > 0 ? 17 : 16)
        .setOrigin(0.5, 1)
        .setDepth(c.y + 7);
      this.nameLabel('우편함', '#ffe38a')
        .setPosition(c.x, c.y - 26)
        .setDepth(100000);
      this.spots.push({ mode: 'mailbox', ...post, hint: this.hint(c.x, c.y - 34) });
    }
    // 집 방명록 받침대 (문 옆): 손님은 ♥·한마디, 주인은 받은 것 보기
    this.guestbookLabel = null;
    const book = this.info.points.guestbook;
    if (book) {
      const c = tileCenter(book);
      this.guestbookLabel = this.nameLabel('방명록', '#ffe38a')
        .setPosition(c.x, c.y - 14)
        .setDepth(100000);
      this.spots.push({ mode: 'guestbook', ...book, hint: this.hint(c.x, c.y - 22) });
    }
    // 섬 비행장 (마을 문 옆): E로 비행기를 타고 마을로 (초대장 손님이 돌아갈 때)
    if (this.mapId === 'farm') {
      const a = airportSpot(this.mapData);
      const c = tileCenter(a);
      this.add
        .sprite(c.x, c.y + TILE_SIZE / 2, 'nodes', 26)
        .setOrigin(0.5, 1)
        .setDepth(c.y + 7);
      this.nameLabel('비행장', '#ffffff')
        .setPosition(c.x, c.y - 24)
        .setDepth(100000);
      this.spots.push({
        mode: 'airport',
        ...a,
        hint: this.hint(c.x, c.y - 34).setText('E 비행기'),
      });
    }
    // 황금섬 선착장: E로 내 섬에 돌아감
    const dock = this.info.points.golden_dock;
    if (dock) {
      const c = tileCenter(dock);
      this.nameLabel('선착장', '#ffe38a')
        .setPosition(c.x, c.y + 10)
        .setDepth(100000);
      this.spots.push({
        mode: 'dock',
        ...dock,
        hint: this.hint(c.x, c.y - 10).setText('E 내 섬으로'),
      });
    }
    // 황금섬: 섬 전체에 금빛을 덧칠, 지도 밖도 바다색 (섬이 화면보다 작음)
    if (this.mapId === 'golden') this.cameras.main.setBackgroundColor('#5f9fc4');
    if (this.mapId === 'golden')
      this.add
        .rectangle(
          0,
          0,
          this.mapData.width * TILE_SIZE,
          this.mapData.height * TILE_SIZE,
          0xffc23a,
          0.16,
        )
        .setOrigin(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(99990);
    // 등대 불빛 (의뢰 4 달성 후 밤에)
    this.lighthouse = null;
    const lh = this.info.points.lighthouse;
    if (lh) {
      const c = tileCenter(lh);
      this.lighthouse = this.add
        .circle(c.x, c.y, 10, 0xfff3a0, 0.85)
        .setDepth(100000)
        .setVisible(false);
    }
    // 농장 확장 땅: 흙 그림 (단계가 오르면 보임)
    this.expansion = [];
    if (this.mapId === 'farm') {
      const areas = islandLayout(this.island).expansions;
      for (const area of areas) {
        const imgs: Phaser.GameObjects.Image[] = [];
        const [ax, ay, aw, ah] = area;
        for (let y = ay; y < ay + ah; y++)
          for (let x = ax; x < ax + aw; x++) {
            const c = tileCenter({ tileX: x, tileY: y });
            // tiles.png 8번(흙) = 프레임 7
            imgs.push(this.add.image(c.x, c.y, 'tilesheet', 7).setDepth(0.1).setVisible(false));
          }
        this.expansion.push(imgs);
      }
    }
    const bin = this.info.points.shipping_bin;
    if (bin) {
      const c = tileCenter(bin);
      this.spots.push({ mode: 'bin', ...bin, hint: this.hint(c.x, c.y - 10) });
    }
    this.chestHint = this.hint(0, 0);
    this.bedHint = this.hint(0, 0).setText('E 자기');
    this.turnHint = this.hint(0, 0).setText('E 돌리기');
    this.spawnHint = this.nameLabel('', '#ffe38a').setDepth(100001).setVisible(false);
    // 맵 가장자리 나가는 곳: "← 농장" (어디로 가는지)
    const W = this.info.grid.width * TILE_SIZE;
    const H = this.info.grid.height * TILE_SIZE;
    for (const p of this.info.portals) {
      const cx = p.x + p.width / 2;
      const cy = p.y + p.height / 2;
      const left = cx < TILE_SIZE * 2;
      const right = cx > W - TILE_SIZE * 2;
      const top = cy < TILE_SIZE * 2;
      const bottom = cy > H - TILE_SIZE * 2;
      const arrow = left ? '← ' : right ? '' : top ? '↑ ' : bottom ? '↓ ' : '';
      const tail = right ? ' →' : '';
      // 친구 농장·집에서는 "내 농장"이 아니라 그 친구의 농장·집으로 감
      const place =
        this.owner && isOwnedMap(p.targetMap)
          ? p.targetMap === 'house'
            ? '집'
            : '농장'
          : MAP_NAMES[p.targetMap];
      this.nameLabel(`${arrow}${place}${tail}`, '#fff4c0')
        .setPosition(
          Phaser.Math.Clamp(cx, TILE_SIZE * 2.5, W - TILE_SIZE * 2.5),
          Phaser.Math.Clamp(cy - 6, TILE_SIZE * 2, H - TILE_SIZE),
        )
        .setDepth(100000);
    }
  }

  private hint(x: number, y: number) {
    return this.nameLabel('E', '#ffffff').setPosition(x, y).setDepth(100001).setVisible(false);
  }

  /** 떠돌이 상인이 지금 와 있는지 (장터 해금 + 주말) */
  private merchantHere() {
    return this.unlocks.includes('market') && isWeekend(this.gameTime().day);
  }

  /** 지금 서 있는 곳에서 닿는 상호작용 지점 */
  private nearSpot() {
    const me = this.myTile();
    return this.spots.find(
      (p) =>
        (p.mode !== 'merchant' || this.merchantHere()) &&
        Math.max(Math.abs(p.tileX - me.x), Math.abs(p.tileY - me.y)) <= INTERACT_RANGE,
    );
  }

  /** 내 집·내 농장에서 바로 앞 칸의 가구·꾸미기 (꾸미기를 들고 있으면 놓기가 먼저라 없음) */
  private furnitureTarget() {
    if (!isOwnedMap(this.mapId) || this.owner) return undefined;
    if (itemById(this.inv.selectedItem()?.itemId)?.kind === 'decor') return undefined;
    const front = this.facingTile();
    const d = this.decorView.furnitureAt(front.x, front.y);
    return d ? { ...d, front } : undefined;
  }

  /** 바로 앞의 돌릴 수 있는 가구 */
  private turnTarget() {
    const d = this.furnitureTarget();
    return d && canTurn(d.kind) ? d : undefined;
  }

  /** 바라보는 가구를 그쪽으로 한 칸 밀기 (서버가 자리를 보고 옮겨 줌) */
  private pushFurniture() {
    const t = this.furnitureTarget();
    if (!t || !this.room) return;
    this.room.send(MESSAGE.decorPush, {
      x: t.front.x,
      y: t.front.y,
      dir: this.facing,
    } satisfies DecorPushMessage);
  }

  /** 바라보는 가구 돌리기 (서버가 자리를 보고 돌려 줌). 돌릴 가구가 없으면 false */
  private turnFurniture(): boolean {
    const t = this.turnTarget();
    if (!t || !this.room) return false;
    this.room.send(MESSAGE.decorTurn, { x: t.front.x, y: t.front.y } satisfies DecorTurnMessage);
    return true;
  }

  /** 내 집에서 바로 옆(1칸)의 침대: 바라보는 침대가 먼저 */
  private nearBed() {
    if (this.mapId !== 'house' || this.owner) return undefined;
    const beds = this.decorView.ofKind('bed');
    const front = this.facingTile();
    const me = this.myTile();
    return (
      beds.find((b) => decorDistance(front.x, front.y, b) === 0) ??
      beds.find((b) => decorDistance(me.x, me.y, b) <= 1)
    );
  }

  /** 잠: 화면 전체(밤 불빛·UI 포함)가 어두워졌다가 밝아짐 */
  private sleepFade() {
    const veil = document.createElement('div');
    veil.className = 'sleep-veil';
    veil.textContent = 'Z z z';
    document.body.append(veil);
    requestAnimationFrame(() => veil.classList.add('on'));
    window.setTimeout(() => veil.classList.remove('on'), 1500);
    window.setTimeout(() => veil.remove(), 2400);
  }

  /** 내 농장에서 바라보는(없으면 바로 옆) 보관 상자 */
  private nearChest() {
    if (!isOwnedMap(this.mapId) || this.owner) return undefined;
    const chests = this.decorView.chests();
    if (chests.length === 0) return undefined;
    const front = this.facingTile();
    const me = this.myTile();
    return (
      chests.find((c) => c.x === front.x && c.y === front.y) ??
      chests.find((c) => Math.max(Math.abs(c.x - me.x), Math.abs(c.y - me.y)) <= 1)
    );
  }

  private interact() {
    if (this.trade.mode) return this.trade.close();
    if (this.board.open) return this.board.close();
    if (this.craft.station) return this.craft.close();
    if (this.chest.at) return this.chest.close();
    if (this.mail.open) return this.mail.close();
    if (this.guestbook?.open) return this.guestbook.close();
    // 내 집에서 바라보는 가구가 돌릴 수 있는 것이면 돌리기 (바로 앞이라 가장 분명한 뜻)
    if (this.turnFurniture()) return;
    const chest = this.nearChest();
    if (chest && this.room) {
      this.room.send(MESSAGE.chestOpen, { x: chest.x, y: chest.y });
      return;
    }
    // 내 집 침대: 자기 (밤인지·오늘 잤는지는 서버가 알려 줌)
    const bed = this.nearBed();
    if (bed && this.room) {
      this.room.send(MESSAGE.sleep, { x: bed.x, y: bed.y } satisfies SleepMessage);
      return;
    }
    const spot = this.nearSpot();
    if (!spot || !this.room) return;
    if (spot.mode === 'board') {
      this.board.show();
      this.room.send(MESSAGE.projects);
      this.room.send(MESSAGE.requests);
    } else if (spot.mode === 'stove' || spot.mode === 'workbench') {
      this.craft.open(spot.mode);
      if (spot.mode === 'workbench') this.room?.send(MESSAGE.smelting);
    } else if (spot.mode === 'mailbox') {
      this.mail.show();
      this.room.send(MESSAGE.mailOpen);
    } else if (spot.mode === 'guestbook') {
      this.guestbook?.show();
      this.room.send(MESSAGE.guestbook);
    } else if (spot.mode === 'airport') {
      if (this.leaving) return;
      void flyPlane('마을로 날아가는 중…').then(() => {
        if (!this.leaving) this.travel({ map: 'town', from: 'farm' });
      });
    } else if (spot.mode === 'dock') {
      this.room.send(MESSAGE.golden, { action: 'leave' } satisfies GoldenMessage);
    } else {
      this.trade.open(spot.mode, this.gameTime());
    }
  }

  /** "E" 안내 표시, 멀어지면 창 닫기, 해금·주말에 따라 장터·상인 보이기 */
  private updateSpots() {
    const near = this.ready ? this.nearSpot() : undefined;
    const busy =
      !!this.trade.mode ||
      this.board.open ||
      !!this.craft.station ||
      !!this.chest.at ||
      this.mail.open ||
      !!this.guestbook?.open;
    // 바라보는 내 가구·꾸미기: "E 돌리기 · Q 밀기" (침대 "E 자기", 상자 "E 열기", 휴대폰은 밀기 버튼)
    const furn = this.ready && !busy ? this.furnitureTarget() : undefined;
    const turn = furn && canTurn(furn.kind) ? furn : undefined;
    const chest = this.ready && !turn ? this.nearChest() : undefined;
    const bed = this.ready && !chest && !turn ? this.nearBed() : undefined;
    const bedInFront = !!bed && furn?.kind === 'bed';
    const chestInFront =
      !!chest && furn?.kind === 'chest' && furn.x === chest.x && furn.y === chest.y;
    for (const p of this.spots) p.hint.setVisible(p === near && !busy && !chest && !bed && !furn);
    this.chestHint.setVisible(!!chest && !busy && !chestInFront);
    this.bedHint.setVisible(!!bed && !busy && !bedInFront);
    const label = [
      turn ? 'E 돌리기' : bedInFront ? 'E 자기' : chestInFront ? 'E 열기' : '',
      this.touch ? '' : 'Q 밀기',
    ]
      .filter(Boolean)
      .join(' · ');
    this.turnHint.setVisible(!!furn && label !== '');
    this.touch?.setPush(!!furn);
    if (furn) {
      const [w] = decorFoot(furn.kind, furn.rot);
      if (this.turnHint.text !== label) this.turnHint.setText(label);
      this.turnHint.setPosition((furn.x + w / 2) * TILE_SIZE, furn.y * TILE_SIZE - 10);
    }
    if (bed) this.bedHint.setPosition((bed.x + 1) * TILE_SIZE, bed.y * TILE_SIZE - 10);
    // 손이 닿는 땅 파기 자리·반짝이는 자리·동물·큰 나무: "Space 다람쥐"
    const me = this.myTile();
    const sp = this.ready && !busy && !near && !chest ? this.spawnView.target(me.x, me.y) : null;
    this.spawnHint.setVisible(!!sp);
    if (sp)
      this.spawnHint.setText(`${this.touch ? '사용' : 'Space'} ${sp.name}`).setPosition(sp.x, sp.y);
    if (chest) {
      const c = tileCenter({ tileX: chest.x, tileY: chest.y });
      this.chestHint.setPosition(c.x, c.y - 4);
    }
    // 상자에서 멀어지면 닫기 (서버는 2칸까지 허락)
    const openChest = this.chest.at;
    if (openChest) {
      const me = this.myTile();
      const far =
        Math.max(Math.abs(openChest.x - me.x), Math.abs(openChest.y - me.y)) > INTERACT_RANGE;
      if (far || this.decorView.at(openChest.x, openChest.y) !== 'chest') this.chest.close();
    }
    if (this.trade.mode && near?.mode !== this.trade.mode) this.trade.close();
    if (this.board.open && near?.mode !== 'board') this.board.close();
    if (this.mail.open && near?.mode !== 'mailbox') this.mail.close();
    if (this.guestbook?.open && near?.mode !== 'guestbook') this.guestbook.close();
    if (this.craft.station && near?.mode !== this.craft.station) this.craft.close();
    const t = this.gameTime();
    this.lighthouse?.setVisible(
      this.unlocks.includes('lighthouse') && (t.hour >= 20 || t.hour < 6),
    );
    const level = (this.room?.state as { farmLevel?: number } | undefined)?.farmLevel ?? 0;
    this.expansion.forEach((imgs, i) => {
      const on = level >= FARM_EXPANSIONS[i]!.level;
      if (imgs[0]?.visible !== on) for (const img of imgs) img.setVisible(on);
    });
    const open = this.unlocks.includes('market');
    const here = this.merchantHere();
    for (const o of this.market) (o as Phaser.GameObjects.Image).setVisible(open);
    for (const o of this.merchant) (o as Phaser.GameObjects.Image).setVisible(here);
    const bloom = this.unlocks.includes('flowers');
    for (const o of this.flowers) o.setVisible(bloom);
  }

  /** 안 읽은 편지 수: 우편함 깃발, 새로 늘었으면 알림 (맵을 옮겨도 registry에 남음) */
  private onMailbox(unread: number) {
    const before = (this.registry.get('mailUnread') as number | undefined) ?? 0;
    this.registry.set('mailUnread', unread);
    this.mailbox?.setFrame(unread > 0 ? 17 : 16);
    if (unread > before) audio.play('bell');
    if (unread > before)
      this.game.events.emit('notice', {
        text: `편지가 ${unread}통 와 있어요. 광장 우편함에서 받아 보세요.`,
        kind: 'social',
      } satisfies NoticeMessage);
  }

  /** 게시판 내용 (기여가 생기면 서버가 모두에게 보냄) */
  private onProjects(m: ProjectsMessage) {
    this.unlocks = m.unlocks;
    this.board.set(m);
  }

  private updateMe(p: PlayerState) {
    this.energy = p.energy;
    this.inv.setMe(p.energy, p.water, p.energyMax || 150);
    const prev = this.registry.get('me') as MeStatus | undefined;
    if (prev?.energy !== p.energy || prev?.water !== p.water) {
      this.registry.set('me', { energy: p.energy, water: p.water } satisfies MeStatus);
    }
  }

  /** 밤 불빛 자리 (HUD의 화면 효과가 매 프레임 읽음): 가로등·창문 + 등불 꾸미기 + 등대 */
  lightSources(hour: number): LightSource[] {
    const lights = [...this.staticLights];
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
    if (this.lighthouse && this.unlocks.includes('lighthouse') && (hour >= 20 || hour < 6))
      lights.push({ x: this.lighthouse.x, y: this.lighthouse.y, size: 3 });
    return lights;
  }

  private gameTime() {
    const clock = this.registry.get('clock') as
      { worldEpochMs: number; clockOffsetMs: number } | undefined;
    return toGameTime(Date.now() + (clock?.clockOffsetMs ?? 0), clock?.worldEpochMs ?? Date.now());
  }

  /** 내 발이 있는 칸 */
  private myTile() {
    return { x: Math.floor(this.curr.x / TILE_SIZE), y: Math.floor(this.curr.y / TILE_SIZE) };
  }

  /** 바라보는 방향 바로 앞 칸 */
  private facingTile() {
    const t = this.myTile();
    const d = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[this.facing];
    return { x: t.x + d[0]!, y: t.y + d[1]! };
  }

  /**
   * 도구가 닿을 칸 = 내가 서 있는 칸.
   * 예외: 물뿌리개를 들고 연못을 바라보면 그 물 칸(물 채우기). 연못 안에는 설 수 없으니까.
   * 꾸미기는 바라보는 앞 칸에 놓고(여러 칸 가구는 바라보는 쪽으로 뻗음: 왼쪽 위 칸을 돌려줌),
   * 낫을 들고 꾸미기를 바라보면 그 꾸미기를 거둠
   */
  private targetTile() {
    const front = this.facingTile();
    const held = itemById(this.inv.selectedItem()?.itemId);
    if (isOwnedMap(this.mapId)) {
      if (held?.kind === 'decor' && isDecorKind(held.id))
        return placeAnchor(held.id, front, this.facing);
      if (held?.tool === 'sickle' && this.decorView.at(front.x, front.y)) return front;
    }
    const water =
      (held?.tool === 'water' || !!held?.rod) &&
      groundOf(this.mapData, front.x, front.y) === TILE_GID.WATER;
    return water ? front : this.myTile();
  }

  /** 도구가 닿을 칸을 테두리로 표시 (농장, 또는 채집할 수 있는 지점 앞) */
  private updateTarget() {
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
  private cast() {
    if (!this.room || this.leaving) return;
    const front = this.facingTile();
    if (groundOf(this.mapData, front.x, front.y) !== TILE_GID.WATER) {
      this.game.events.emit('notice', {
        text: '물을 바라보고 던지세요.',
        kind: 'error',
      } satisfies NoticeMessage);
      return;
    }
    const now = performance.now();
    if (!this.toolReady()) return;
    this.lastToolAt = now;
    this.room.send(MESSAGE.fishCast, { slot: this.inv.selected, x: front.x, y: front.y });
  }

  private onFishStart(m: FishStartMessage) {
    this.fishing = {
      start: m,
      phase: 'wait',
      biteAt: performance.now() + m.biteMs,
      game: null,
      toggles: [],
      holding: false,
    };
    this.fishingUi.waiting(m.bait);
    audio.play('cast');
  }

  /** 서버와 같은 50ms 틱으로 미니게임 진행. 누르고 뗀 틱만 기록해서 끝나면 보냄 */
  private fishTick() {
    const f = this.fishing;
    if (!f || f.phase === 'sent') return;
    if (f.phase === 'wait') {
      if (performance.now() < f.biteAt) return;
      f.phase = 'play';
      f.game = createCatch(f.start);
      audio.play('bite');
    }
    const g = f.game!;
    const holding =
      this.keys.space.isDown ||
      // 휴대폰은 사용 버튼만 (Phaser는 조이스틱·버튼을 누른 손가락도 화면 누름으로 셈)
      (!this.touch && this.input.activePointer.isDown) ||
      !!this.touch?.holding;
    if (holding !== f.holding) {
      f.holding = holding;
      f.toggles.push(g.state.tick);
    }
    g.step(holding);
    this.fishingUi.draw(g.state, f.start.bar);
    if (g.state.done) {
      f.phase = 'sent';
      this.fishingUi.judging();
      this.room?.send(MESSAGE.fishResult, {
        castId: f.start.castId,
        toggles: f.toggles,
      } satisfies FishResultMessage);
    }
  }

  // ── 채집 ───────────────────────────────────────────────

  /** 채집 지점 그림 (플레이어마다 따로: 내가 오늘 채집했으면 그루터기·숨김) */
  private createNodes() {
    this.nodes = new Map();
    this.gathered = new Set();
    for (const point of this.info.gather) {
      const kind = gatherKind(point.kind);
      if (!kind) continue;
      const c = tileCenter(point);
      const sprite = this.add
        .sprite(c.x, c.y + TILE_SIZE / 2, 'nodes', kind.frame)
        .setOrigin(0.5, 1)
        .setDepth(c.y + 7);
      this.nodes.set(point.id, { point, sprite });
    }
    this.refreshNodes();
  }

  private refreshNodes() {
    const season = this.gameTime().season;
    for (const [id, { point, sprite }] of this.nodes) {
      const kind = gatherKind(point.kind)!;
      const done = this.gathered.has(id);
      const empty = done || !gatherAvailableIn(kind, season);
      if (empty && kind.emptyFrame === undefined) sprite.setVisible(false);
      else sprite.setVisible(true).setFrame(empty ? kind.emptyFrame! : gatherFrame(kind, season));
    }
  }

  /** 지금 채집할 수 있는 지점: 바라보는 칸 먼저, 그다음 서 있는 칸 */
  private gatherTarget(): GatherPoint | undefined {
    if (this.nodes.size === 0) return undefined;
    const season = this.gameTime().season;
    const ok = (t: { x: number; y: number }) =>
      [...this.nodes.values()].find(
        ({ point }) =>
          point.tileX === t.x &&
          point.tileY === t.y &&
          !this.gathered.has(point.id) &&
          gatherAvailableIn(gatherKind(point.kind)!, season),
      )?.point;
    return ok(this.facingTile()) ?? ok(this.myTile());
  }

  /**
   * 도구 쿨다운이 끝났는지. 끝나기 직전(ACT_BUFFER_MS 안)에 누른 것은 버리지 않고 끝나는 순간 한 번 다시 실행
   * (줄지어 밭을 갈거나 물 줄 때 빠르게 눌러도 빠지지 않게)
   */
  private toolReady(): boolean {
    const wait = TOOL_COOLDOWN_MS - (performance.now() - this.lastToolAt);
    if (wait <= 0) return true;
    if (wait <= ACT_BUFFER_MS) {
      this.queuedAct?.remove();
      this.queuedAct = this.time.delayedCall(wait + 5, () => {
        this.queuedAct = null;
        if (!this.leaving && !this.fishing) this.retryAct();
      });
    }
    return false;
  }

  /** 희귀 채집물 줍기 / 큰 나무 치기 (판정은 서버) */
  private hitSpawn(id: string, kind: string) {
    if (!this.room || this.leaving) return;
    const now = performance.now();
    if (!this.toolReady()) return;
    this.lastToolAt = now;
    if (kind !== 'resident') this.playAct(this.sprite, this.skin, this.facing);
    if (kind === 'giant') audio.play(GIANTS[this.mapId]?.tool === 'axe' ? 'chop' : 'mine');
    else if (kind === 'dig') audio.play('till');
    this.room.send(MESSAGE.spawnHit, { id, slot: this.inv.selected } satisfies SpawnHitMessage);
  }

  private gather(point: GatherPoint) {
    if (!this.room || this.leaving) return;
    const now = performance.now();
    if (!this.toolReady()) return;
    this.lastToolAt = now;
    this.playAct(this.sprite, this.skin, this.facing);
    this.room.send(MESSAGE.gather, { pointId: point.id, slot: this.inv.selected });
  }

  private onGathered(m: GatheredMessage) {
    if (m.reset) this.gathered = new Set(m.pointIds);
    else for (const id of m.pointIds) this.gathered.add(id);
    this.refreshNodes();
  }

  /** 도끼·곡괭이로 한 번 침: 살짝 흔들기 */
  private onGatherHit(m: GatherHitMessage) {
    const node = this.nodes.get(m.pointId);
    if (!node) return;
    const tool = gatherKind(this.info.gather.find((p) => p.id === m.pointId)?.kind)?.tool;
    audio.play(tool === 'axe' ? 'chop' : tool === 'pickaxe' ? 'mine' : 'rustle');
    this.tweens.add({
      targets: node.sprite,
      x: node.sprite.x + 1,
      duration: 40,
      yoyo: true,
      repeat: 2,
    });
  }

  /** 도구 사용 요청. 결과(칸·기력)는 서버 상태로 돌아옴 */
  private useTool(x: number, y: number) {
    if (!this.room || this.leaving || !isOwnedMap(this.mapId)) return;
    // 집 안: 가구를 들었거나 낫으로 가구를 바라볼 때만 (그 밖의 클릭은 아무 일 없음)
    if (this.mapId === 'house' && !this.houseAction()) return;
    const now = performance.now();
    if (!this.toolReady()) return;
    const me = this.myTile();
    const held = itemById(this.inv.selectedItem()?.itemId);
    const near =
      held?.kind === 'decor' && isDecorKind(held.id)
        ? decorDistance(me.x, me.y, { x, y, kind: held.id }) <= TOOL_RANGE
        : inToolRange(me.x, me.y, x, y);
    if (!near) {
      const notice: NoticeMessage = { text: '너무 멀어요. 2칸 안으로 다가가세요.', kind: 'error' };
      this.game.events.emit('notice', notice);
      return;
    }
    this.lastToolAt = now;
    this.playAct(this.sprite, this.skin, this.facing);
    const msg: UseToolMessage = { slot: this.inv.selected, x, y };
    this.room.send(MESSAGE.useTool, msg);
  }

  private showSelf() {
    this.sprite.setVisible(true);
    this.label.setVisible(true);
    this.ready = true;
    // 처음 받은 농장 칸·꾸미기는 다 그렸으니, 이제부터 바뀌는 것만 튀어 보이게
    this.farmView.live = true;
    this.decorView.live = true;
    // 집: 방명록 ♥ 수 (받침대 위 이름표)
    if (this.guestbook) this.room?.send(MESSAGE.guestbook);
  }

  /**
   * 서버 위치를 받으면: 서버가 아직 처리하지 않은 내 입력을 그 위에 다시 적용 → 예측 위치.
   * 예측이 맞았다면 차이 0. 틀렸으면(서버가 막았거나 입력을 버림) 서버 쪽으로 맞춤.
   */
  private reconcile(p: PlayerState) {
    this.updateMe(p);
    this.pending = this.pending.filter((m) => m.seq > p.seq);
    let pos: Vec = { x: p.x, y: p.y };
    for (const m of this.pending)
      pos = stepMove(
        this.grid,
        pos,
        decodeInput(m.input),
        TICK_MS / 1000,
        walkSpeedFor(this.energy),
      );
    const err = Math.hypot(pos.x - this.curr.x, pos.y - this.curr.y);
    if (err < 0.01) return;
    if (err > SNAP_DISTANCE) this.prev = { ...pos };
    this.curr = pos;
  }

  private addRemote(id: string, p: PlayerState) {
    const skin = ensureOutfit(this, p.outfit || lookCode(p.look));
    const stand = idle(skin, asFacing(p.facing));
    const sprite = this.add.sprite(p.x, p.y - FEET_DY, stand.key, stand.frame);
    sprite.setInteractive({ cursor: 'pointer' }).setData({ session: id, name: p.name });
    const label = this.nameLabel(nameText(p), '#ffffff').setAlign('center');
    this.remotes.set(id, {
      sprite,
      label,
      snaps: [{ t: performance.now(), x: p.x, y: p.y }],
      facing: asFacing(p.facing),
      moving: p.moving,
      skin,
    });
  }

  private pushSnapshot(id: string, p: PlayerState) {
    const r = this.remotes.get(id);
    if (!r) return;
    // 옷을 갈아입었으면
    if (p.outfit && p.outfit !== r.skin) r.skin = ensureOutfit(this, p.outfit);
    r.snaps.push({ t: performance.now(), x: p.x, y: p.y });
    if (r.snaps.length > 30) r.snaps.splice(0, r.snaps.length - 30);
    r.facing = asFacing(p.facing);
    r.moving = p.moving;
    if (r.label.text !== nameText(p)) r.label.setText(nameText(p));
  }

  private removeRemote(id: string) {
    const r = this.remotes.get(id);
    if (!r) return;
    r.sprite.destroy();
    r.label.destroy();
    this.remotes.delete(id);
    for (const b of this.bubbles.get(id) ?? []) b.obj.destroy();
    this.bubbles.delete(id);
  }

  /** renderTime 시점의 위치를 앞뒤 스냅샷 사이 보간으로 구함 (순간이동 방지) */
  private renderRemotes(renderTime: number) {
    for (const r of this.remotes.values()) {
      const s = r.snaps;
      let x = s[s.length - 1]!.x;
      let y = s[s.length - 1]!.y;
      for (let i = s.length - 1; i > 0; i--) {
        const a = s[i - 1]!;
        const b = s[i]!;
        if (a.t <= renderTime && renderTime <= b.t) {
          const k = b.t === a.t ? 1 : (renderTime - a.t) / (b.t - a.t);
          x = a.x + (b.x - a.x) * k;
          y = a.y + (b.y - a.y) * k;
          break;
        }
        if (i === 1 && renderTime < a.t) {
          x = a.x;
          y = a.y;
        }
      }
      // 오래된 스냅샷 정리 (보간에 필요한 2개는 남김)
      while (s.length > 2 && s[1]!.t < renderTime) s.shift();
      this.place(r.sprite, r.label, x, y);
      this.animate(r.sprite, r.skin, r.facing, r.moving);
    }
  }

  // ── 그리기 도우미 ─────────────────────────────────────

  private place(
    sprite: Phaser.GameObjects.Sprite,
    label: Phaser.GameObjects.Text,
    x: number,
    y: number,
  ) {
    // setDepth는 값이 같아도 화면 전체를 다시 정렬하게 함 → 바뀔 때만 (매 프레임 부름)
    sprite.setPosition(x, y - FEET_DY);
    if (sprite.depth !== y) sprite.setDepth(y);
    label.setPosition(Math.round(x), Math.round(y - FEET_DY - 9));
    if (label.depth !== 100000 + y) label.setDepth(100000 + y);
  }

  /** skin = 입은 옷 코드 (art/outfitSprites.ts) */
  private animate(
    sprite: Phaser.GameObjects.Sprite,
    skin: string,
    facing: Facing,
    moving: boolean,
  ) {
    if (moving) {
      sprite.setData('actUntil', 0);
      sprite.anims.play(walkKey(skin, facing), true);
      return;
    }
    // 도구 쓰는 동작이 끝날 때까지는 서 있는 그림으로 덮지 않음
    if (performance.now() < ((sprite.getData('actUntil') as number | undefined) ?? 0)) return;
    sprite.anims.stop();
    const stand = idle(skin, facing);
    if (sprite.texture.key !== stand.key || sprite.frame.name !== String(stand.frame))
      sprite.setTexture(stand.key, stand.frame);
  }

  /** 도구를 휘두르는 동작 (나: 보낼 때, 다른 사람: 서버의 act 알림) */
  private playAct(sprite: Phaser.GameObjects.Sprite, skin: string, facing: Facing) {
    sprite.setData('actUntil', performance.now() + ACT_MS);
    sprite.anims.play(actKey(skin, facing));
  }

  /** 내 섬의 황금 워프 그림 ("x,y,끝시각", 빈 문자열이면 없음) */
  private showGoldenWarp(value: string) {
    this.goldenWarp?.sprite.destroy();
    this.goldenWarp?.label.destroy();
    this.goldenWarp = null;
    const [x, y, until] = value.split(',').map(Number);
    const open = value !== '' && Number.isFinite(x) && Number.isFinite(y) && until! > Date.now();
    this.registry.set('goldenWarpUntil', open && !this.owner ? until : 0);
    if (!open) return;
    const c = tileCenter({ tileX: x!, tileY: y! });
    const sprite = this.add
      .sprite(c.x, c.y + TILE_SIZE / 2, 'nodes', 25)
      .setOrigin(0.5, 1)
      .setDepth(c.y + 7);
    if (!motion.reduced)
      this.tweens.add({
        targets: sprite,
        alpha: 0.65,
        duration: 700,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    const label = this.nameLabel(this.owner ? '황금 워프' : '황금 워프 (밟으면 출발)', '#ffd84a')
      .setPosition(c.x, c.y - 22)
      .setDepth(100000);
    this.goldenWarp = { x: x!, y: y!, sprite, label };
  }

  /** 내 섬에서 황금 워프를 밟으면 서버에 알림 (서버가 자리·시간을 다시 확인) */
  private checkGoldenWarp() {
    const w = this.goldenWarp;
    if (!w || this.owner || this.leaving || !this.room || this.mapId !== 'farm') return;
    const me = this.myTile();
    if (Math.max(Math.abs(me.x - w.x), Math.abs(me.y - w.y)) > GOLDEN_WARP_REACH - 1) return;
    const now = Date.now();
    if (now - this.goldenSentAt < 2000) return;
    this.goldenSentAt = now;
    this.room.send(MESSAGE.golden, { action: 'enter' } satisfies GoldenMessage);
  }

  private nameLabel(text: string, color: string) {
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
  private headOf(session: string): { x: number; y: number } | null {
    if (session === this.room?.sessionId) return { x: this.sprite.x, y: this.sprite.y - 17 };
    const r = this.remotes.get(session);
    return r ? { x: r.sprite.x, y: r.sprite.y - 17 } : null;
  }

  /** 근처 채팅 말풍선 (5초) */
  private showBubble(session: string, text: string) {
    const zoom = this.cameras.main.zoom;
    const t = this.add
      .text(0, 0, text.length > 40 ? text.slice(0, 39) + '…' : text, {
        fontFamily: WORLD_FONT,
        fontSize: worldTextSize('small'),
        color: '#2b2233',
        backgroundColor: '#fffaf0',
        padding: { x: 3, y: 2 },
        wordWrap: { width: 104, useAdvancedWrap: true },
        resolution: textResolution(zoom),
      })
      .setOrigin(0.5, 1);
    this.addBubble(session, t, BUBBLE_MS, 2);
  }

  /** 이모트 아이콘 (잠깐 위로 튀어 오름) */
  private showEmote(session: string, id: EmoteId) {
    const frame = emoteIndex(id);
    if (frame < 0) return;
    const icon = this.add.image(0, 0, 'emotes', frame).setOrigin(0.5, 1);
    this.addBubble(session, icon, EMOTE_MS, 0);
    this.tweens.add({
      targets: icon,
      scale: { from: 0.4, to: 1 },
      duration: 160,
      ease: 'Back.Out',
    });
  }

  private addBubble(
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

  private updateBubbles() {
    const now = performance.now();
    for (const [session, list] of this.bubbles) {
      const head = this.headOf(session);
      const alive = list.filter((b) => {
        if (!head || now > b.until) {
          b.obj.destroy();
          return false;
        }
        return true;
      });
      // 이모트 위에 말풍선이 있으면 그 위로
      let y = head ? head.y - 4 : 0;
      for (const b of alive) {
        b.obj.setPosition(Math.round(head!.x), Math.round(y - b.dy));
        if (b.obj.depth !== 200000) b.obj.setDepth(200000);
        y -= (b.obj as unknown as { height: number }).height + 2;
      }
      if (alive.length > 0) this.bubbles.set(session, alive);
      else this.bubbles.delete(session);
    }
  }

  private travel(next: WorldData) {
    if (this.leaving) return;
    this.leaving = true;
    this.moving = false;
    this.prev = { ...this.curr };
    const cam = this.cameras.main;
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart(next));
    cam.fadeOut(150);
  }

  private setNet(patch: Partial<NetStatus>) {
    const prev = (this.registry.get('net') as NetStatus | undefined) ?? {
      state: 'connecting',
      players: 0,
      db: null,
    };
    this.registry.set('net', { ...prev, ...patch });
  }

  private applyZoom() {
    const { width, height } = this.scale;
    const cam = this.cameras.main;
    // 집 안은 최대 1.5배 (가구·캐릭터를 크게). 단 집 가로 전체가 화면에 들어오는 만큼까지만
    // (세로로 든 휴대폰은 그대로)
    const base = gameZoom(width, height, VIEW_WIDTH, VIEW_HEIGHT);
    cam.setZoom(
      this.mapId === 'house'
        ? Math.max(base, Math.min(base * 1.5, cam.width / this.info.widthPx))
        : base,
    );
    // 이미 만든 월드 글자(이름·말풍선 등)도 새 배율에 맞춰 다시 그림 (처음 만들 때는 배율이 1일 수 있음)
    const res = textResolution(cam.zoom);
    for (const o of this.children.list)
      if (o instanceof Phaser.GameObjects.Text && o.style.resolution !== res) o.setResolution(res);
    // 화면보다 작은 맵(집 안)은 가운데에: 경계를 화면 크기만큼 넓힘
    const W = this.info.widthPx;
    const H = this.info.heightPx;
    const bw = Math.max(W, cam.width / cam.zoom);
    const bh = Math.max(H, cam.height / cam.zoom);
    cam.setBounds((W - bw) / 2, (H - bh) / 2, bw, bh);
  }

  /** 집 안에서 가구를 들었거나, 낫으로 가구를 바라볼 때 (놓을·거둘 칸 표시) */
  /** 집 안 벽지·바닥 칸을 주인이 고른 그림으로 (맵 데이터는 그대로, 화면만) */
  private paintHouse() {
    const st = this.room?.state as { wall?: string; floor?: string } | undefined;
    const swap = houseTileSwap(
      st?.wall || DEFAULT_HOUSE_STYLE.wall,
      st?.floor || DEFAULT_HOUSE_STYLE.floor,
    );
    const map = MAP_DATA.house;
    (['ground', 'decor'] as const).forEach((name, i) => {
      const layer = this.houseLayers[i];
      mapLayer(map, name).data?.forEach((gid, k) => {
        if (HOUSE_BASE_TILES.has(gid))
          layer?.putTileAt(swap.get(gid) ?? gid, k % map.width, Math.floor(k / map.width));
      });
    });
  }

  private houseTarget(): boolean {
    return this.mapId === 'house' && !this.owner && this.houseAction();
  }

  /** 가구를 들었거나 낫으로 가구를 바라봄 (손님이면 서버가 안 된다고 알려 줌) */
  private houseAction(): boolean {
    const held = itemById(this.inv.selectedItem()?.itemId);
    const front = this.facingTile();
    return (
      held?.kind === 'decor' || (held?.tool === 'sickle' && !!this.decorView.at(front.x, front.y))
    );
  }
}
