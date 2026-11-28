import { Room, ServerError, type AuthContext, type Client } from 'colyseus';
import { schema, t } from '@colyseus/schema';
import {
  CLOSE_CODE,
  ENERGY_MAX,
  MESSAGE,
  PROTOCOL_VERSION,
  TICK_MS,
  TILE_GID,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  advanceTile,
  arrivalTile,
  boxBlocked,
  decodeInput,
  groundAt,
  inToolRange,
  isMapId,
  isTool,
  isWatered,
  mapInfo,
  stepMove,
  tileCenter,
  tileKey,
  useToolOn,
  walkSpeedFor,
  type DevCommandMessage,
  type Facing,
  type FarmTileRecord,
  type JoinOptions,
  type MapId,
  type MapInfo,
  type MoveMessage,
  type NoticeMessage,
  type UseToolMessage,
  type Vec,
  type WelcomeMessage,
} from '@mmo/shared';
import type { TokenClaims, TokenService } from '../auth/token.ts';
import type { SessionRegistry } from '../sessions.ts';
import type { CharacterRecord, PositionUpdate, Store } from '../store.ts';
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
}

function isMoveMessage(m: unknown): m is MoveMessage {
  if (typeof m !== 'object' || m === null) return false;
  const { seq, input } = m as Partial<MoveMessage>;
  return Number.isSafeInteger(seq) && Number.isInteger(input) && input! >= 0 && input! <= 15;
}

function isUseToolMessage(m: unknown): m is UseToolMessage {
  if (typeof m !== 'object' || m === null) return false;
  const { tool, x, y, crop } = m as Partial<UseToolMessage>;
  return (
    isTool(tool) &&
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    (crop === undefined || typeof crop === 'string')
  );
}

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
      this.sims.set(client.sessionId, {
        accountId: claims.sub,
        characterId: fresh.id,
        queue: [],
        joinedAt: Date.now(),
        processed: 0,
        lastSeq: 0,
        idleTicks: 0,
        lastToolAt: 0,
        energyDay: restored ? today : fresh.energyDay,
      });
      // 맵을 옮겼으면 바로 저장 (서버가 곧 꺼져도 새 맵에서 시작하도록)
      if (fresh.currentMap !== mapId || restored) await this.savePlayers([client.sessionId]);
    }

    override async onLeave(client: Client) {
      const sim = this.sims.get(client.sessionId);
      if (sim) {
        await this.savePlayers([client.sessionId]);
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
      if (!inToolRange(px, py, msg.x, msg.y))
        return this.notice(client, '너무 멀어요. 2칸 안으로 다가가세요.', 'error');

      this.checkDay();
      const key = tileKey(msg.x, msg.y);
      const ground = groundAt(mapId, msg.x, msg.y);
      const result = useToolOn({
        tool: msg.tool,
        x: msg.x,
        y: msg.y,
        cropId: msg.crop,
        tile: this.farm.get(key),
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
      if (result.harvested) this.notice(client, `+1 ${result.harvested.name}`, 'harvest');
      else if (result.message) this.notice(client, result.message, 'info');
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
