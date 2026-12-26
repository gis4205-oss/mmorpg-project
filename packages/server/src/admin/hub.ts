// 운영자 도구가 접속 중인 플레이어를 바꿀 때 거치는 곳.
// 접속 중이면 골드·가방의 원본은 그 사람이 있는 맵 룸의 메모리라서, DB를 직접 고치면 다음 저장에 덮어써짐.
// 그래서 룸이 입장할 때 "이 사람에게 할 일을 받는 함수(apply)"를 등록하고, 운영자 서비스는 그 함수로만 바꿈
import { isOwnedMap, type MapId } from '@mmo/shared';

/** 운영자가 다른 맵으로 옮긴 자리는 이만큼만 기다림 (맵 이동은 보통 1초 안) */
export const PENDING_MOVE_MS = 60_000;

export interface Location {
  map: MapId;
  /** farm이면 주인 계정 id */
  owner?: string;
  x: number;
  y: number;
}

/** 룸 안에서 실행할 일 (같은 프로세스, 바로 실행) */
export type LiveOp =
  | { kind: 'gold'; delta: number; detail: string }
  | { kind: 'give'; itemId: string; quantity: number; detail: string }
  | { kind: 'take'; itemId: string; quantity: number; detail: string }
  /** 같은 룸 안에서 위치만 옮김 */
  | { kind: 'place'; x: number; y: number }
  /** 다른 맵으로 옮겨 가라고 화면에 알림 (도착 위치는 AdminHub.pendingMoves) */
  | { kind: 'travel'; map: MapId; owner?: string }
  | { kind: 'mute'; until: number | null }
  | { kind: 'kick'; code: number; text: string }
  | { kind: 'info' }
  /** 지금 경제 전체 (스냅샷용, 결과의 after에 복사본) */
  | { kind: 'economy' }
  /** 주민 친밀도 더하기·빼기 (0~최대) */
  | { kind: 'residentPoints'; residentId: string; delta: number }
  /** 화로·절임 항아리에 넣은 것을 지금 다 된 것으로 (둘 다) */
  | { kind: 'smeltFinish' };

export interface LiveInfo {
  gold: number;
  where: string;
  map: MapId;
  x: number;
  y: number;
  energy: number;
  bagSize: number;
  /** 아이템별 합계 */
  items: { itemId: string; quantity: number }[];
}

export type LiveResult =
  { ok: true; before?: unknown; after?: unknown; info?: LiveInfo } | { ok: false; reason: string };

export interface LivePlayer {
  accountId: string;
  characterId: string;
  name: string;
  sessionId: string;
  mapId: MapId;
  /** farm 룸이면 그 농장 주인 계정 id */
  owner: string | null;
  where: string;
  position(): { x: number; y: number };
  apply(op: LiveOp): LiveResult;
}

export class AdminHub {
  private live = new Map<string, LivePlayer>();
  /** 운영자가 다른 맵으로 옮기는 중: 그 맵에 들어오면 이 위치에 세움 (계정 id → 위치) */
  /** 다른 맵으로 옮겨 갈 자리 (at: 명령 시각 — PENDING_MOVE_MS가 지나면 버림) */
  readonly pendingMoves = new Map<string, Location & { at?: number }>();

  /** 마지막으로 움직인 때 (계정 id → 그때 자리). 맵을 옮기면 새로 셈 */
  private rest = new Map<string, { x: number; y: number; since: number }>();

  /** 들어오고 나가는 것을 적는 곳 (visitLog.ts — 운영자 "한 사람의 하루") */
  constructor(
    private visits?: {
      enter(accountId: string, where: string): void;
      leave(accountId: string): void;
    },
  ) {}

  register(p: LivePlayer) {
    this.live.set(p.accountId, p);
    this.rest.delete(p.accountId);
    this.visits?.enter(p.accountId, p.where);
  }

  /** 이 접속이 아직 등록된 것일 때만 지움 (맵 이동 중 새 룸이 먼저 등록했을 수 있음) */
  unregister(accountId: string, sessionId: string) {
    if (this.live.get(accountId)?.sessionId !== sessionId) return;
    this.live.delete(accountId);
    this.rest.delete(accountId);
    this.visits?.leave(accountId);
  }

  /** 자리가 바뀐 사람의 때를 다시 적음 (app.ts가 몇 초마다, 접속자 화면을 볼 때도) */
  watch(now = Date.now()) {
    for (const p of this.live.values()) {
      const { x, y } = p.position();
      const r = this.rest.get(p.accountId);
      if (!r || r.x !== x || r.y !== y) this.rest.set(p.accountId, { x, y, since: now });
    }
  }

  /** 이만큼 그 자리에 가만히 있음 (ms) */
  stillMs(accountId: string, now = Date.now()): number {
    const r = this.rest.get(accountId);
    return r ? Math.max(0, now - r.since) : 0;
  }

  get(accountId: string): LivePlayer | undefined {
    return this.live.get(accountId);
  }

  list(): LivePlayer[] {
    return [...this.live.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  }

  /** 이 룸에 들어오는 사람에게 운영자가 정해 둔 위치가 있으면 꺼냄 (한 번만) */
  takePendingMove(accountId: string, map: MapId, owner: string | null): Location | undefined {
    const p = this.fresh(accountId);
    if (!p || p.map !== map || (isOwnedMap(map) && p.owner !== owner)) return undefined;
    this.pendingMoves.delete(accountId);
    return p;
  }

  /** 운영자가 이 농장·집으로 옮기는 중인지 (친구가 아니어도 들어갈 수 있게) */
  hasPendingFarm(accountId: string, owner: string, map: MapId = 'farm'): boolean {
    const p = this.fresh(accountId);
    return !!p && p.map === map && p.owner === owner;
  }

  /** 아직 유효한 운영자 이동 (클라이언트가 이동 중이라 무시했으면 나중 접속에 남지 않게 버림) */
  private fresh(accountId: string) {
    const p = this.pendingMoves.get(accountId);
    if (p?.at !== undefined && Date.now() - p.at > PENDING_MOVE_MS) {
      this.pendingMoves.delete(accountId);
      return undefined;
    }
    return p;
  }
}
