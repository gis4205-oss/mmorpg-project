import { Room, ServerError, type AuthContext, type Client } from 'colyseus';
import { schema, t } from '@colyseus/schema';
import {
  CLOSE_CODE,
  MESSAGE,
  PROTOCOL_VERSION,
  TICK_MS,
  arrivalTile,
  boxBlocked,
  decodeInput,
  isMapId,
  mapInfo,
  stepMove,
  tileCenter,
  toGameTime,
  type Facing,
  type JoinOptions,
  type MapId,
  type MapInfo,
  type MoveMessage,
  type Vec,
  type WelcomeMessage,
} from '@mmo/shared';
import type { TokenClaims, TokenService } from '../auth/token.ts';
import type { SessionRegistry } from '../sessions.ts';
import type { CharacterRecord, PositionUpdate, Store } from '../store.ts';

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
  },
  'Player',
);
export type Player = InstanceType<typeof Player>;

export const MapState = schema(
  {
    players: t.map(Player),
  },
  'MapState',
);
export type MapState = InstanceType<typeof MapState>;

export interface ServerContext {
  worldEpochMs: number;
  dbStatus: () => WelcomeMessage['db'];
  store: Store;
  tokens: TokenService;
  sessions: SessionRegistry;
  /** 위치 자동 저장 간격 (기본 30초) */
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
}

function isMoveMessage(m: unknown): m is MoveMessage {
  if (typeof m !== 'object' || m === null) return false;
  const { seq, input } = m as Partial<MoveMessage>;
  return Number.isSafeInteger(seq) && Number.isInteger(input) && input! >= 0 && input! <= 15;
}

const FACINGS: readonly string[] = ['down', 'left', 'right', 'up'];
const asFacing = (v: string): Facing => (FACINGS.includes(v) ? (v as Facing) : 'down');

/** 로그인해서 들어올 때 설 위치: 저장된 위치가 이 맵이고 막혀 있지 않으면 그대로, 아니면 spawn */
export function startPosition(info: MapInfo, c: CharacterRecord, from?: MapId): Vec {
  if (from) return tileCenter(arrivalTile(info.id, from));
  if (c.currentMap === info.id && Number.isFinite(c.x) && Number.isFinite(c.y)) {
    const inside = c.x > 0 && c.y > 0 && c.x < info.widthPx && c.y < info.heightPx;
    if (inside && !boxBlocked(info.grid, c.x, c.y)) return { x: c.x, y: c.y };
  }
  return tileCenter(info.spawn);
}

/**
 * 맵 하나 = 룸 하나. 클라이언트는 이동 입력만 보내고 위치·충돌은 서버가 계산 (docs/SPEC.md 5.1).
 * 입장 시 JWT 확인 → DB의 캐릭터로 이름·외형·위치를 정함. 위치는 30초마다 + 나갈 때 저장.
 * 맵 id와 서버 설정은 클라이언트 입장 옵션으로 바꿀 수 없도록 클래스 안에 고정.
 */
export function createMapRoom(mapId: MapId, ctx: ServerContext) {
  return class MapRoom extends Room<{ state: MapState }> {
    override maxClients = mapId === 'farm' ? 8 : 100;
    override state = new MapState();
    readonly mapId = mapId;
    private info: MapInfo = mapInfo(mapId);
    private sims = new Map<string, Sim>();

    override onCreate() {
      this.setPatchRate(TICK_MS);
      this.setSimulationInterval(() => this.tick(), TICK_MS);
      this.clock.setInterval(() => void this.saveAll(), ctx.saveIntervalMs ?? SAVE_INTERVAL_MS);

      this.onMessage(MESSAGE.hello, (client) =>
        client.send(MESSAGE.welcome, this.welcomeFor(client)),
      );
      this.onMessage(MESSAGE.move, (client, msg: unknown) => {
        const sim = this.sims.get(client.sessionId);
        if (!sim || !isMoveMessage(msg) || msg.seq <= sim.lastSeq) return;
        sim.lastSeq = msg.seq;
        if (sim.queue.length < MAX_QUEUE) sim.queue.push(msg);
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
      // 이전 접속이 방금 저장한 최신 위치를 쓰도록 다시 읽음
      const fresh = (await ctx.store.findCharacterByAccount(claims.sub)) ?? character;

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
      this.state.players.set(client.sessionId, player);
      this.sims.set(client.sessionId, {
        accountId: claims.sub,
        characterId: fresh.id,
        queue: [],
        joinedAt: Date.now(),
        processed: 0,
        lastSeq: 0,
        idleTicks: 0,
      });
      // 맵을 옮겼으면 바로 저장 (서버가 곧 꺼져도 새 맵에서 시작하도록)
      if (fresh.currentMap !== mapId) await this.savePlayers([client.sessionId]);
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
      await this.saveAll();
    }

    /** 테스트에서 직접 부를 수 있게 공개 */
    tick(now = Date.now()) {
      const dt = TICK_MS / 1000;
      for (const [id, sim] of this.sims) {
        const player = this.state.players.get(id);
        if (!player) continue;
        const budget =
          Math.floor(((now - sim.joinedAt) / TICK_MS) * BUDGET_RATE) + BUDGET_SLACK_TICKS;
        let stepped = false;
        while (sim.queue.length > 0 && sim.processed < budget) {
          const msg = sim.queue.shift()!;
          const r = stepMove(this.info.grid, player, decodeInput(msg.input), dt);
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

    saveAll() {
      return this.savePlayers([...this.sims.keys()]);
    }

    /**
     * 위치 저장. 같은 계정의 더 새로운 접속이 있으면 건너뜀 (force: 중복 접속 정리 때만).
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
        });
      }
      if (updates.length === 0) return;
      try {
        await ctx.store.savePositions(updates);
      } catch (err) {
        console.error(`[save] ${mapId}: ${updates.length}명 위치 저장 실패`, err);
      }
    }

    private welcomeFor(client: Client): WelcomeMessage {
      const now = Date.now();
      return {
        protocolVersion: PROTOCOL_VERSION,
        sessionId: client.sessionId,
        serverTimeMs: now,
        worldEpochMs: ctx.worldEpochMs,
        gameTime: toGameTime(now, ctx.worldEpochMs),
        db: ctx.dbStatus(),
      };
    }
  };
}
