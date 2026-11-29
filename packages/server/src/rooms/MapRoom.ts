import { Room, ServerError, type AuthContext, type Client } from 'colyseus';
import { schema, t } from '@colyseus/schema';
import {
  CLOSE_CODE,
  ChatLimiter,
  GATHER_ENERGY,
  SKILL_NAMES,
  EMOTE_COOLDOWN_MS,
  ENERGY_MAX,
  MAP_NAMES,
  NAME_MAX_LENGTH,
  TRADE_INVITE_MS,
  TRADE_RANGE,
  INTERACT_RANGE,
  MERCHANT_PRICE_RATE,
  START_GOLD,
  START_ITEMS,
  STACK_MAX,
  MESSAGE,
  PROTOCOL_VERSION,
  TICK_MS,
  TILE_GID,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  addItem,
  addXp,
  gatherAvailableIn,
  gatherKey,
  gatherKind,
  harvestDoubleChance,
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
  stepMove,
  tileCenter,
  tileKey,
  useToolOn,
  walkSpeedFor,
  type BuyMessage,
  type ChatMessage,
  type ChatSendMessage,
  type ContributeMessage,
  type DevCommandMessage,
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
import type { TownBoard } from '../townBoard.ts';
import type {
  CharacterRecord,
  Economy,
  EconomySave,
  GoldLogEntry,
  PositionUpdate,
  Store,
} from '../store.ts';
import { runDevCommand, type WorldClock } from '../worldClock.ts';

export const Player = schema(
  {
    name: t.string(),
    /** 외형 프리셋 번호 */
    look: t.uint8(),
    /** 발 위치 (px) */
    x: t.number(),
    y: t.number(),
    facing: t.string(),
    moving: t.boolean(),
    /** 서버가 마지막으로 처리한 이동 입력 번호 (클라이언트 예측 보정용) */
    seq: t.number(),
    energy: t.uint8(),
    /** 기력 최대치 (150, 마을 의뢰 "광장 꽃밭 가꾸기" 달성 후 160) */
    energyMax: t.uint8(),
    /** 물뿌리개에 남은 물 */
    water: t.uint8(),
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
  },
  'FarmTile',
);
export type FarmTile = InstanceType<typeof FarmTile>;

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
  /** 0~1 난수 (채집 확률). 테스트에서 고정 */
  rand: () => number;
  /** /time 같은 개발 명령 허용 (운영에서는 false) */
  devCommands: boolean;
  /** 자동 저장 간격 (기본 30초) */
  saveIntervalMs?: number;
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
  client: Client;
  /** 골드·인벤토리·출하함 (메모리가 원본, DB에는 저장 큐로 순서대로) */
  eco: Economy;
  ecoDirty: boolean;
  /** 이 플레이어의 저장을 차례대로 (늦게 끝난 저장이 새 값을 덮어쓰지 않게) */
  saveChain: Promise<void>;
  /** 처리한 돈 요청 번호 (중복 처리 방지) */
  seenReqs: Set<string>;
  name: string;
  chat: ChatLimiter;
  lastEmoteAt: number;
  /** 도끼·곡괭이로 친 횟수 (지점 키 → 횟수, 저장 안 함) */
  hits: Map<string, number>;
}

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
): Vec {
  if (from) return tileCenter(arrivalTile(info.id, from));
  if (c.currentMap === info.id && Number.isFinite(c.x) && Number.isFinite(c.y)) {
    const inside = c.x > 0 && c.y > 0 && c.x < info.widthPx && c.y < info.heightPx;
    if (inside && !boxBlocked(info.grid, c.x, c.y)) return { x: c.x, y: c.y };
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
    override maxClients = mapId === 'farm' ? 8 : 100;
    override state = new MapState();
    readonly mapId = mapId;
    private info: MapInfo = mapInfo(mapId);
    private sims = new Map<string, Sim>();
    // 농장
    private owner: string | null = null;
    private farm = new Map<string, FarmTileRecord>();
    private farmReady: Promise<void> = Promise.resolve();
    private farmDirty = false;
    private stopClock: (() => void) | null = null;
    private stopUnlock: (() => void) | null = null;
    // 거래: sessionId → 거래 (양쪽 모두 같은 객체), 신청 "보낸>받는" → 만료 시각
    private trades = new Map<string, Trade>();
    private invites = new Map<string, number>();

    override onCreate(options: Partial<JoinOptions> = {}) {
      this.setPatchRate(TICK_MS);
      this.setSimulationInterval(() => this.tick(), TICK_MS);
      this.clock.setInterval(() => void this.saveAll(), ctx.saveIntervalMs ?? SAVE_INTERVAL_MS);
      this.state.day = clock.today();
      this.state.weather = clock.weather(this.state.day);

      if (mapId === 'farm' && typeof options.owner === 'string') {
        this.owner = options.owner;
        this.farmReady = this.loadFarm(options.owner);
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

      this.onMessage(MESSAGE.hello, (client) =>
        client.send(MESSAGE.welcome, this.welcomeFor(client)),
      );
      this.onMessage(MESSAGE.move, (client, msg: unknown) => {
        const sim = this.sims.get(client.sessionId);
        if (!sim || !isMoveMessage(msg) || msg.seq <= sim.lastSeq) return;
        sim.lastSeq = msg.seq;
        if (sim.queue.length < MAX_QUEUE) sim.queue.push(msg);
      });
      this.onMessage(MESSAGE.useTool, (client, msg: unknown) => this.handleTool(client, msg));
      this.onMessage(MESSAGE.moveItem, (client, msg: unknown) => this.handleMoveItem(client, msg));
      // 클라이언트가 화면 준비를 마치고 요청하면 인벤토리 전체를 다시 보냄 (입장 직후 보낸 것은 놓칠 수 있음)
      this.onMessage(MESSAGE.inventory, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) this.sendInventory(sim);
      });
      this.onMessage(MESSAGE.buy, (client, msg: unknown) => this.handleBuy(client, msg));
      this.onMessage(MESSAGE.sell, (client, msg: unknown) => this.handleSell(client, msg, 'sell'));
      this.onMessage(MESSAGE.ship, (client, msg: unknown) => this.handleSell(client, msg, 'ship'));
      // 소셜
      this.onMessage(MESSAGE.chat, (client, msg: unknown) => this.handleChat(client, msg));
      this.onMessage(MESSAGE.emote, (client, msg: unknown) => this.handleEmote(client, msg));
      this.onMessage(MESSAGE.friends, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) void ctx.social.pushFriends(sim.characterId);
      });
      this.onMessage(MESSAGE.friendAdd, (client, msg: unknown) => {
        void this.handleFriendAdd(client, msg);
      });
      this.onMessage(MESSAGE.friendRemove, (client, msg: unknown) => {
        void this.handleFriendRemove(client, msg);
      });
      this.onMessage(MESSAGE.tradeRequest, (client, msg: unknown) =>
        this.handleTradeRequest(client, msg),
      );
      this.onMessage(MESSAGE.tradeAnswer, (client, msg: unknown) =>
        this.handleTradeAnswer(client, msg),
      );
      this.onMessage(MESSAGE.tradeOffer, (client, msg: unknown) =>
        this.handleTradeOffer(client, msg),
      );
      this.onMessage(MESSAGE.tradeConfirm, (client) => this.handleTradeConfirm(client));
      this.onMessage(MESSAGE.tradeCancel, (client) =>
        this.closeTrade(client.sessionId, '상대가 거래를 취소했어요.'),
      );
      this.onMessage(MESSAGE.gift, (client, msg: unknown) => this.handleGift(client, msg));
      // 마을 의뢰
      this.onMessage(MESSAGE.projects, (client) => {
        void ctx.board.ready.then(() => {
          const sim = this.sims.get(client.sessionId);
          if (sim) client.send(MESSAGE.projects, ctx.board.view(sim.characterId));
        });
      });
      this.onMessage(MESSAGE.contribute, (client, msg: unknown) =>
        this.handleContribute(client, msg),
      );
      // 채집·숙련도
      this.onMessage(MESSAGE.gather, (client, msg: unknown) => this.handleGather(client, msg));
      this.onMessage(MESSAGE.gathered, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) this.sendGathered(sim);
      });
      this.onMessage(MESSAGE.skills, (client) => {
        const sim = this.sims.get(client.sessionId);
        if (sim) this.sendSkills(sim);
      });
      this.onMessage(MESSAGE.dev, (client, msg: unknown) => {
        if (!ctx.devCommands)
          return this.notice(client, '개발 서버에서만 쓸 수 있는 명령이에요.', 'error');
        const command = (msg as Partial<DevCommandMessage> | null)?.command;
        if (typeof command !== 'string') return;
        this.notice(client, runDevCommand(clock, command.slice(0, 100)), 'info');
      });
    }

    override async onAuth(
      _client: Client,
      options: Partial<JoinOptions> = {},
      context: AuthContext,
    ) {
      const claims = await ctx.tokens.verify(context.token);
      if (!claims) throw new ServerError(401, '다시 로그인해 주세요.');
      if (mapId === 'deep_forest') {
        await ctx.board.ready;
        if (!ctx.board.isUnlocked('bridge'))
          throw new ServerError(
            403,
            '숲 다리가 아직 끊겨 있어요. 마을 의뢰 "숲 다리 수리"를 함께 채워 주세요.',
          );
      }
      if (mapId === 'farm') {
        if (typeof options.owner !== 'string') throw new ServerError(400, '농장 주인이 없어요.');
        // 내 농장, 또는 주인이 나를 친구로 추가해 준 농장
        const ok =
          options.owner === claims.sub || (await ctx.store.canVisitFarm(options.owner, claims.sub));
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
      const pos = startPosition(this.info, fresh, from);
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
      player.energy = restored ? energyMax : Math.max(0, Math.min(energyMax, fresh.energy));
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
        client,
        eco: await ctx.store.loadEconomy(fresh.id),
        ecoDirty: false,
        saveChain: Promise.resolve(),
        seenReqs: new Set(),
        name: fresh.name,
        chat: new ChatLimiter(),
        lastEmoteAt: 0,
        hits: new Map(),
      };
      this.sims.set(client.sessionId, sim);
      ctx.social.register({
        accountId: claims.sub,
        characterId: fresh.id,
        name: fresh.name,
        sessionId: client.sessionId,
        where: this.where(),
        send: (type, message) => client.send(type, message),
      });
      // 처음 접속: 시작 골드·아이템 (GAME_DATA.md 1장)
      if (!sim.eco.inventoryReady) {
        for (const item of START_ITEMS) {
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
      this.sendInventory(sim);
      this.sendSkills(sim);
      this.sendGathered(sim);
      // 맵을 옮겼으면 바로 저장 (서버가 곧 꺼져도 새 맵에서 시작하도록)
      if (fresh.currentMap !== mapId || restored) await this.savePlayers([client.sessionId]);
    }

    override async onLeave(client: Client) {
      // 거래 도중 나가면 아무것도 교환하지 않고 끝냄
      this.closeTrade(client.sessionId, '상대가 자리를 떠나서 거래가 취소됐어요.');
      const sim = this.sims.get(client.sessionId);
      if (sim) ctx.social.unregister(sim.accountId, client.sessionId);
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
            this.info.grid,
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
          void this.settleShipping(sim, today);
          // 채집 지점은 06:00에 다시 생김
          sim.hits.clear();
          this.sendGathered(sim);
        }
        for (const [key, rec] of this.farm)
          this.farm.set(key, advanceTile(rec, today, clock.weather));
        if (this.farm.size > 0) this.farmDirty = true;
      }
      for (const rec of this.farm.values()) this.syncTile(rec);
    }

    // ── 농장 ─────────────────────────────────────────────

    private async loadFarm(owner: string) {
      const today = clock.today();
      this.state.ownerName = (await ctx.store.findCharacterByAccount(owner))?.name ?? '';
      let changed = false;
      for (const rec of await ctx.store.loadFarm(owner)) {
        const advanced = advanceTile(rec, today, clock.weather);
        if (advanced !== rec) changed = true;
        this.farm.set(tileKey(rec.x, rec.y), advanced);
        this.syncTile(advanced);
      }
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
      tile.watered = isWatered(rec, this.state.day, clock.weather);
      tile.withered = rec.withered;
      if (!this.state.tiles.has(key)) this.state.tiles.set(key, tile);
    }

    private handleTool(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      if (!sim || !player || !isUseToolMessage(msg)) return;
      if (mapId !== 'farm') return this.notice(client, '도구는 농장에서 쓸 수 있어요.', 'error');

      const now = Date.now();
      if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
      sim.lastToolAt = now;

      const px = Math.floor(player.x / TILE_SIZE);
      const py = Math.floor(player.y / TILE_SIZE);
      if (!inToolRange(px, py, msg.x, msg.y)) {
        return this.notice(client, '너무 멀어요. 2칸 안으로 다가가세요.', 'error');
      }

      this.checkDay();
      const key = tileKey(msg.x, msg.y);
      const current = this.farm.get(key);
      const slot = sim.eco.inventory[msg.slot];
      const item = itemById(slot?.itemId);
      // 고른 칸의 아이템이 정하는 행동. 다 자란 작물은 무엇을 들고 있든 수확
      let tool: Tool | null = item?.tool ?? (item?.kind === 'seed' ? 'seed' : null);
      const ripe = !!current && isRipe(current);
      if (!tool && ripe) tool = 'sickle';
      if (!tool) return this.notice(client, '툴바에서 도구나 씨앗을 골라 주세요.', 'error');
      // 친구 농장의 손님은 물주기만 (수확·갈기·심기는 주인만)
      if (this.owner && sim.accountId !== this.owner) {
        if (ripe) return this.notice(client, '수확은 농장 주인만 할 수 있어요.', 'error');
        if (tool !== 'water')
          return this.notice(client, '친구 농장에서는 물주기만 할 수 있어요.', 'error');
      }
      if (ripe && !addItem(sim.eco.inventory, current.crop!, 1).ok) {
        return this.notice(client, '가방이 가득 찼어요. 자리를 비우고 수확하세요.', 'error');
      }

      const ground = groundAt(mapId, msg.x, msg.y);
      const result = useToolOn({
        tool,
        x: msg.x,
        y: msg.y,
        cropId: item?.kind === 'seed' ? item.crop : undefined,
        tile: current,
        tillable: ground === TILE_GID.SOIL,
        waterSource: ground === TILE_GID.WATER,
        today: this.state.day,
        season: clock.time().season,
        energy: player.energy,
        water: player.water,
      });
      if (!result.ok) return this.notice(client, result.reason, 'error');

      player.energy = Math.max(0, player.energy - result.energyCost);
      player.water = result.waterAfter;
      if (result.tile === null) {
        this.farm.delete(key);
        this.state.tiles.delete(key);
        this.farmDirty = true;
      } else if (result.tile) {
        this.farm.set(key, result.tile);
        this.syncTile(result.tile);
        this.farmDirty = true;
      }

      // 인벤토리: 심었으면 씨앗 1개 빼고, 수확했으면 작물 1개 넣기
      const changed: number[] = [];
      if (result.harvested) {
        // 농사 Lv5부터 5% 확률로 2개 (가방에 자리가 있을 때)
        const extra = ctx.rand() < harvestDoubleChance(sim.eco.skills.farming) ? 1 : 0;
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
        sim.eco.inventory = removeAt(sim.eco.inventory, msg.slot, 1).inventory;
        changed.push(msg.slot);
      } else if (result.message) {
        this.notice(client, result.message, 'info');
      }
      if (changed.length > 0) {
        sim.ecoDirty = true;
        this.sendUpdate(sim, { slots: changed });
      }
    }

    // ── 인벤토리·상점·출하함 ─────────────────────────────

    private handleMoveItem(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const { from, to } = (msg ?? {}) as Partial<MoveItemMessage>;
      if (!sim || !isSlotIndex(from) || !isSlotIndex(to)) return;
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
      const item = shopStock(clock.time().season, sim.eco.skills.farming).find(
        (i) => i.id === m.itemId,
      );
      if (!item?.buyPrice) return this.notice(client, '지금은 팔지 않는 물건이에요.', 'error');
      const unit = merchant ? Math.ceil(item.buyPrice * MERCHANT_PRICE_RATE) : item.buyPrice;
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

    /** 팔기(잡화점, 바로 골드) 또는 출하(출하함, 다음 날 06:00 정산) */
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
      sim.client.send(MESSAGE.inventory, {
        gold: sim.eco.gold,
        slots: sim.eco.inventory,
        shipping: sim.eco.shipping.map(({ itemId, quantity }) => ({ itemId, quantity })),
      } satisfies InventoryMessage);
    }

    /** 바뀐 칸·골드·출하함만 보냄 (inventoryUpdate) */
    private sendUpdate(sim: Sim, what: { slots?: number[]; gold?: boolean; shipping?: boolean }) {
      const msg: InventoryUpdateMessage = {};
      if (what.slots?.length) {
        msg.slots = [...new Set(what.slots)].map((i) => [i, sim.eco.inventory[i] ?? null]);
      }
      if (what.gold) msg.gold = sim.eco.gold;
      if (what.shipping)
        msg.shipping = sim.eco.shipping.map(({ itemId, quantity }) => ({ itemId, quantity }));
      sim.client.send(MESSAGE.inventoryUpdate, msg);
      // 거래 중에 가방·골드가 바뀌면 양쪽 확인을 풀고 다시 보여 줌
      const trade = this.trades.get(sim.client.sessionId);
      if (trade && (what.slots?.length || what.gold)) this.resetConfirms(trade);
    }

    /** 지금 상태를 찍어서 저장 큐에 넣음. 같은 플레이어의 저장은 들어온 순서대로 실행 */
    private queueEconomySave(sim: Sim, logs: GoldLogEntry[]): Promise<void> {
      const snapshot = structuredClone(sim.eco);
      sim.ecoDirty = false;
      sim.saveChain = sim.saveChain
        .then(() => ctx.store.saveEconomy(sim.characterId, snapshot, logs))
        .catch((err: unknown) => {
          sim.ecoDirty = true;
          console.error(`[save] economy ${sim.characterId} 저장 실패`, err);
        });
      return sim.saveChain;
    }

    /** 두 사람(거래·선물)을 한 트랜잭션으로. 두 사람의 이전 저장이 끝난 뒤에 실행 */
    private queueEconomies(entries: [Sim, GoldLogEntry[]][]): Promise<void> {
      const saves: EconomySave[] = entries.map(([sim, logs]) => {
        sim.ecoDirty = false;
        return { characterId: sim.characterId, economy: structuredClone(sim.eco), logs };
      });
      const chain = Promise.all(entries.map(([sim]) => sim.saveChain))
        .then(() => ctx.store.saveEconomies(saves))
        .catch((err: unknown) => {
          for (const [sim] of entries) sim.ecoDirty = true;
          console.error('[save] 거래·선물 저장 실패', err);
        });
      for (const [sim] of entries) sim.saveChain = chain;
      return chain;
    }

    private notice(client: Client, text: string, kind: NoticeMessage['kind']) {
      client.send(MESSAGE.notice, { text, kind } satisfies NoticeMessage);
    }

    // ── 소셜: 채팅·이모트·친구 ───────────────────────────

    /** 친구 목록에 보일 "있는 곳" */
    private where(): string {
      return mapId === 'farm' ? `${this.state.ownerName || '누군가'}의 농장` : MAP_NAMES[mapId];
    }

    private handleChat(client: Client, msg: unknown) {
      const sim = this.sims.get(client.sessionId);
      const me = this.state.players.get(client.sessionId);
      const m = (msg ?? {}) as Partial<ChatSendMessage>;
      if (!sim || !me || !isChatChannel(m.channel) || typeof m.text !== 'string') return;
      const text = filterBadWords(cleanChat(m.text.slice(0, 500)));
      if (!text) return;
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
          if (p && isNear(me, p)) other.client.send(MESSAGE.chat, out);
        }
      } else if (m.channel === 'all') {
        ctx.social.broadcast(MESSAGE.chat, {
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
        to.send(MESSAGE.chat, { channel: 'whisper', from: sim.name, text } satisfies ChatMessage);
        client.send(MESSAGE.chat, {
          channel: 'whisper',
          from: sim.name,
          text,
          to: to.name,
        } satisfies ChatMessage);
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
      this.sendUpdate(a, { slots: r.changedA, gold: true });
      this.sendUpdate(b, { slots: r.changedB, gold: true });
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
      if (!this.closeEnough(client.sessionId, m.target))
        return this.notice(client, `${TRADE_RANGE}칸 안으로 다가가서 주세요.`, 'error');
      const slot = sim.eco.inventory[m.slot];
      const item = itemById(slot?.itemId);
      if (!slot || !item) return this.notice(client, '선물할 물건을 골라 주세요.', 'error');
      if (item.kind === 'tool') return this.notice(client, '도구는 선물할 수 없어요.', 'error');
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
      this.sendUpdate(sim, { slots: r.changedA });
      this.sendUpdate(to, { slots: r.changedB });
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

      this.checkDay();
      const today = this.state.day;
      const key = gatherKey(mapId, point.id);
      if ((sim.eco.gathered[key] ?? -1) >= today)
        return this.notice(client, '오늘은 이미 채집했어요. 내일 아침 6시에 다시 생겨요.', 'error');
      const season = clock.time().season;
      if (!gatherAvailableIn(kind, season))
        return this.notice(client, `지금 계절에는 ${kind.name}에서 얻을 게 없어요.`, 'error');

      if (kind.tool) {
        const item = itemById(sim.eco.inventory[m.slot]?.itemId);
        if (item?.gatherTool !== kind.tool) {
          const need = kind.tool === 'axe' ? '도끼' : '곡괭이';
          return this.notice(client, `${need}가 필요해요. 툴바에서 ${need}를 고르세요.`, 'error');
        }
        if (player.energy < GATHER_ENERGY)
          return this.notice(client, '기력이 없어요. 내일 아침이면 회복돼요.', 'error');
        player.energy -= GATHER_ENERGY;
        const hits = (sim.hits.get(key) ?? 0) + 1;
        if (hits < kind.hits) {
          sim.hits.set(key, hits);
          client.send(MESSAGE.gatherHit, { pointId: point.id, hits, need: kind.hits });
          return;
        }
      }

      const r = rollGather(kind, season, sim.eco.skills, ctx.rand);
      if (!r) return;
      const added = addItem(sim.eco.inventory, r.itemId, r.quantity);
      if (!added.ok) {
        // 마지막 한 번은 남겨 둠 (자리를 비우고 다시 치면 바로 얻음)
        if (kind.tool) sim.hits.set(key, kind.hits - 1);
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
      void this.queueEconomySave(sim, []);
      this.sendUpdate(sim, { slots: added.changed });
      client.send(MESSAGE.gathered, {
        reset: false,
        pointIds: [point.id],
      } satisfies GatheredMessage);
      const name = itemById(r.itemId)?.name ?? r.itemId;
      const bonus = r.doubled ? ' (숙련도 덕분에 2배!)' : r.rare ? ' (희귀!)' : '';
      this.notice(client, `+${r.quantity} ${name}${bonus}`, 'harvest');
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
      if (amount <= 0) return;
      const r = addXp(sim.eco.skills, skill, amount);
      sim.eco.skills = r.xp;
      if (markDirty) sim.ecoDirty = true;
      this.sendSkills(sim);
      if (r.levelUp) {
        this.notice(sim.client, `${SKILL_NAMES[skill]} 숙련도 Lv${r.levelUp}!`, 'town');
      }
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
      // 기여 합계·골드·가방·달성 기록을 한 트랜잭션으로 (이 플레이어의 이전 저장 뒤에)
      const economy = { characterId: sim.characterId, economy: structuredClone(sim.eco), logs };
      sim.ecoDirty = false;
      sim.saveChain = sim.saveChain
        .then(() =>
          ctx.store.saveContribution(
            {
              projectId: project.id,
              characterId: sim.characterId,
              goalIndex: plan.goalIndex,
              add: plan.accepted,
              completeProject: r.completed,
            },
            economy,
          ),
        )
        .catch((err: unknown) => {
          sim.ecoDirty = true;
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

    async saveAll() {
      await this.savePlayers([...this.sims.keys()]);
      await this.saveFarm();
    }

    private async saveFarm() {
      if (!this.owner || !this.farmDirty) return;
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
        if (sim.ecoDirty) void this.queueEconomySave(sim, []);
        updates.push({
          characterId: sim.characterId,
          currentMap: mapId,
          x: p.x,
          y: p.y,
          facing: p.facing,
          energy: p.energy,
          energyDay: sim.energyDay,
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
