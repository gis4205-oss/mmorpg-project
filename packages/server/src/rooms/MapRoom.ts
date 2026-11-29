import { Room, type Client } from 'colyseus';
import { schema, t } from '@colyseus/schema';
import {
  MESSAGE,
  NAME_MAX_LENGTH,
  PROTOCOL_VERSION,
  TICK_MS,
  arrivalTile,
  decodeInput,
  isMapId,
  mapInfo,
  stepMove,
  tileCenter,
  toGameTime,
  type JoinOptions,
  type MapId,
  type MapInfo,
  type MoveMessage,
  type WelcomeMessage,
} from '@mmo/shared';

export const Player = schema(
  {
    name: t.string(),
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

interface Sim {
  queue: MoveMessage[];
  joinedAt: number;
  processed: number;
  lastSeq: number;
  idleTicks: number;
}

export function cleanName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  return name.slice(0, NAME_MAX_LENGTH) || '여행자';
}

function isMoveMessage(m: unknown): m is MoveMessage {
  if (typeof m !== 'object' || m === null) return false;
  const { seq, input } = m as Partial<MoveMessage>;
  return Number.isSafeInteger(seq) && Number.isInteger(input) && input! >= 0 && input! <= 15;
}

/**
 * 맵 하나 = 룸 하나. 클라이언트는 이동 입력만 보내고 위치·충돌은 서버가 계산 (docs/SPEC.md 5.1).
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

    override onJoin(client: Client, options: Partial<JoinOptions> = {}) {
      const from = isMapId(options.from) ? options.from : undefined;
      const pos = tileCenter(arrivalTile(mapId, from));
      const player = new Player();
      player.name = cleanName(options.name);
      player.x = pos.x;
      player.y = pos.y;
      player.facing = 'down';
      player.moving = false;
      player.seq = 0;
      this.state.players.set(client.sessionId, player);
      this.sims.set(client.sessionId, {
        queue: [],
        joinedAt: Date.now(),
        processed: 0,
        lastSeq: 0,
        idleTicks: 0,
      });
    }

    override onLeave(client: Client) {
      this.state.players.delete(client.sessionId);
      this.sims.delete(client.sessionId);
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
