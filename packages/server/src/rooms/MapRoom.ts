import { Room, ServerError, type AuthContext, type Client } from 'colyseus';
import { schema, t } from '@colyseus/schema';
import {
  CLOSE_CODE,
  ENERGY_MAX,
  INTERACT_RANGE,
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
  advanceTile,
  arrivalTile,
  boxBlocked,
  decodeInput,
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
  type DevCommandMessage,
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
import type { CharacterRecord, Economy, GoldLogEntry, PositionUpdate, Store } from '../store.ts';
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
      // 친구 농장 방문은 M6. 지금은 자기 농장만
      if (mapId === 'farm' && options.owner !== claims.sub) {
        throw new ServerError(403, '내 농장에만 들어갈 수 있습니다.');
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
      player.energy = restored ? ENERGY_MAX : Math.max(0, Math.min(ENERGY_MAX, fresh.energy));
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
      };
      this.sims.set(client.sessionId, sim);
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
      // 맵을 옮겼으면 바로 저장 (서버가 곧 꺼져도 새 맵에서 시작하도록)
      if (fresh.currentMap !== mapId || restored) await this.savePlayers([client.sessionId]);
    }

    override async onLeave(client: Client) {
      const sim = this.sims.get(client.sessionId);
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
            p.energy = ENERGY_MAX;
            sim.energyDay = today;
          }
          void this.settleShipping(sim, today);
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
        const r = addItem(sim.eco.inventory, result.harvested.id, 1);
        sim.eco.inventory = r.inventory;
        changed.push(...r.changed);
        this.notice(client, `+1 ${result.harvested.name}`, 'harvest');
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
      if (!this.near(client, 'npc_shop'))
        return this.notice(client, '잡화점 주인 가까이에서 살 수 있어요.', 'error');
      const item = shopStock(clock.time().season).find((i) => i.id === m.itemId);
      if (!item?.buyPrice) return this.notice(client, '지금은 팔지 않는 물건이에요.', 'error');
      const cost = item.buyPrice * m.quantity;
      if (sim.eco.gold < cost)
        return this.notice(client, `골드가 모자라요. (${cost}G 필요)`, 'error');
      const added = addItem(sim.eco.inventory, item.id, m.quantity);
      if (!added.ok) return this.notice(client, '가방에 자리가 없어요.', 'error');

      sim.eco.inventory = added.inventory;
      sim.eco.gold -= cost;
      void this.queueEconomySave(sim, [
        { reason: 'buy', delta: -cost, balance: sim.eco.gold, detail: `${item.id} x${m.quantity}` },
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
      const total = item.sellPrice * m.quantity;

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
        (sum, e) => sum + (itemById(e.itemId)?.sellPrice ?? 0) * e.quantity,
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

    private notice(client: Client, text: string, kind: NoticeMessage['kind']) {
      client.send(MESSAGE.notice, { text, kind } satisfies NoticeMessage);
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
