// 맵 룸 공통: 서버 문맥(ServerContext), 접속한 사람의 서버 쪽 상태(Sim), 상수, 메시지 검사. MapRoom.ts에서 나눔
import { type Client } from 'colyseus';
import type { AdminHub } from '../admin/hub.ts';
import type { AdminService } from '../admin/service.ts';
import type { GmModeBoard } from '../admin/gmMode.ts';
import {
  type FeedbackLimiter,
  type MailLimiter,
  type GuestNoteLimiter,
  type CollisionGrid,
  ChatLimiter,
  STACK_MAX,
  TILE_SIZE,
  arrivalTile,
  boxBlocked,
  isSlotIndex,
  tileCenter,
  type CatchParams,
  type TradeOffer,
  type Facing,
  type MapId,
  type MapInfo,
  type MoveMessage,
  type TilePoint,
  type UseToolMessage,
  type Vec,
  type Water,
  type WelcomeMessage,
} from '@mmo/shared';
import type { TokenService } from '../auth/token.ts';
import type { SessionRegistry } from '../sessions.ts';
import type { SocialHub } from '../social.ts';
import type { EventBoard } from '../events.ts';
import type { FestivalBoard } from '../festival.ts';
import type { BlossomBoard, HarvestBoard, SeasideBoard, StarlightBoard } from '../harvest.ts';
import type { CookoffBoard } from '../cookoff.ts';
import type { DerbyBoard } from '../derby.ts';
import type { TownBoard } from '../townBoard.ts';
import type { FarmEvents } from '../farms.ts';
import type { MarketBoard } from '../marketBoard.ts';
import type { MealBoard } from '../mealBoard.ts';
import type { FishRestBoard } from '../fishRestBoard.ts';
import type { BugBoard } from '../bugBoard.ts';
import type { EnsembleDay } from './features/instruments.ts';
import type { LeftoverSaves } from '../leftoverSaves.ts';
import type { OwnedRooms } from '../ownedRooms.ts';
import type { MuseumBoard } from '../museumBoard.ts';
import type { LanternTree } from '../lanternTree.ts';
import type { ScheduleBoard } from '../schedule.ts';
import type { CharacterRecord, Economy, ContributionSave, GoldLogEntry, Store } from '../store.ts';
import type { WorldClock } from '../worldClock.ts';
import type { IslandVisits, OpenIslands } from '../visits.ts';
import type { GoldenBoard } from '../golden.ts';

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
  /** 계절 축제: 가을 수확제·겨울 별빛 축제·봄 꽃 축제·여름 바닷가 축제 (seasonFest.ts) */
  harvest: HarvestBoard;
  starlight: StarlightBoard;
  blossom: BlossomBoard;
  seaside: SeasideBoard;
  /** 마을 낚시 대회 (derby.ts) */
  derby: DerbyBoard;
  /** 마을 요리 대회 (cookoff.ts) */
  cookoff: CookoffBoard;
  /** 예약 공지·점검 */
  schedule: ScheduleBoard;
  farms: FarmEvents;
  /** 오늘의 귀한 것 (market.ts) */
  market: MarketBoard;
  /** 먹은 요리의 덤 (boosts.ts) */
  meals: MealBoard;
  /** 낚시 쉬엄쉬엄 (fishRest.ts) */
  fishRest: FishRestBoard;
  /** 곤충 채집: 이 시간대에 잡은 것 (bugs.ts) */
  bugs: BugBoard;
  /** 새 관찰: 이 시간대에 날아간 것 (birds.ts) */
  birds: BugBoard;
  /** 오늘 합주 기력을 받은 사람 (features/instruments.ts) */
  ensemble: EnsembleDay;
  /** 떠날 때 저장하지 못해 맡아 둔 것 */
  leftovers: LeftoverSaves;
  /** 열려 있는 섬·집 룸 (주인마다 하나) */
  ownedRooms: OwnedRooms;
  /** 마을 전시실 (museum.ts) */
  museum: MuseumBoard;
  /** 광장 첫 등불 나무: 마을 이야기를 마친 사람 수 (lanternTree.ts) */
  lanterns: LanternTree;
  /** 광장 나무 계절 등불: 마을 이야기 3부를 마친 사람 수 */
  seasonLanterns: LanternTree;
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
  /** 섬 초대장 출입증·내보낸 손님 */
  visits: IslandVisits;
  /** 오늘 공개한 섬 (섬 구경) */
  openIslands: OpenIslands;
  /** 황금섬 워프·머무는 시간 */
  golden: GoldenBoard;
  /** 운영자 도구: 접속 중인 사람에게 할 일을 받는 곳 */
  admin: AdminHub;
  adminService: AdminService;
  /** 운영자 페이지 계정(gm)이 게임도 할 수 있음 (개발 서버) */
  adminPlays: boolean;
  /** 게임 안 운영 모드 (admin/gmMode.ts) */
  gmMode: GmModeBoard;
  /** 지금 받는 중인 편지 id (같은 편지를 동시에 두 번 받지 않게) */
  mailClaims: Set<number>;
}

/** 한 번에 쌓아 둘 수 있는 입력 수 (넘치면 버림) */
export const MAX_QUEUE = 20;
/**
 * 접속 후 흐른 시간만큼만 입력을 처리 → 입력을 빨리 보내도 더 빨리 못 움직임 (스피드핵 방지).
 * 네트워크 때문에 입력이 몰려 오는 경우를 위해 여유 몇 틱 + 시계 오차 2%를 허용.
 */
export const BUDGET_SLACK_TICKS = 5;
export const BUDGET_RATE = 1.02;
/** 한 틱에 처리하는 이동 입력 최대 수: 네트워크에 밀렸던 입력이 한꺼번에 오면 몇 틱에 나눠 (다른 사람 화면에서 순간이동처럼 튀지 않게) */
export const MAX_STEPS_PER_TICK = 8;
/** 나가기·접속 인계 전에 남은 저장을 다시 해 보는 횟수와 간격 */
export const LEAVE_SAVE_TRIES = 3;
export const LEAVE_SAVE_GAP_MS = 300;
/** 이 틱 수 동안 입력이 없으면 멈춘 것으로 표시 */
export const IDLE_TICKS = 3;
export const SAVE_INTERVAL_MS = 30_000;
/** 골드·가방이 바뀐 플레이어는 이 안에 저장 (서버가 갑자기 꺼져도 잃는 진행이 짧게) */
export const ECO_FLUSH_MS = 5_000;

/** 열어 둔 단짝 이웃 고르기 (features/bestie.ts). n = 열 때의 걸음 (그사이 나아갔으면 대답을 버림) */
export type PalOpen =
  | { kind: 'pick'; n: number; picks: readonly string[]; replies: readonly string[] }
  | { kind: 'bring'; n: number; slot: number; itemId: string; replies: readonly [string, string] }
  | { kind: 'scene'; n: number }
  | { kind: 'walk'; n: number };

export interface Sim {
  /**
   * 같은 계정이 새로 접속해서 밀려난 접속 (마지막 저장 뒤 끊기는 중). 이 뒤로는 저장하지 않음 —
   * 새 접속이 이미 경제를 읽었으니, 늦게 끝난 요청이 저장하면 물건·골드가 복제됨
   */
  dead?: boolean;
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
  /** 모닥불 온기를 받은 게임 날짜·그날 받은 양 (features/campfireSit.ts, DB에 기력과 같이 저장) */
  fireDay: number;
  fireWarmth: number;
  /** 처마 찻집에서 차를 마신 게임 날짜 (features/teaStall.ts) */
  teaDay: number;
  client: Client;
  /** 골드·인벤토리·출하함 (메모리가 원본, DB에는 저장 큐로 순서대로) */
  eco: Economy;
  ecoDirty: boolean;
  /** 농장 주인이 꾸미기·상자를 바꿈 → 다음 경제 저장에 같이 */
  decorDirty: boolean;
  /** 이 플레이어의 저장을 차례대로 (늦게 끝난 저장이 새 값을 덮어쓰지 않게) */
  saveChain: Promise<void>;
  /** 나가기 전 남은 것 저장이 진행 중 (MapRoom.flushLeftovers) */
  flushing?: Promise<void> | null;
  /**
   * 편지 받기처럼 저장이 끝나야 확정되는 일이 진행 중이면, 그동안 온 이 사람의 요청은 끝난 뒤에 차례로 처리
   * (MapRoom.onLive). 받은 골드·물건을 저장이 확정되기 전에 써 버리지 못하게
   */
  hold?: Promise<void> | null;
  /** 확정을 기다리는 우편 보내기·받기 수 (그동안 남이 이 사람에게 선물·거래를 확정하지 않음) */
  mailPending?: number;
  /** 섬 주인이 내보냄: 마지막 위치를 마을 시작 자리로 저장 (다시 접속하면 마을에서). 그동안 이동만 받음 */
  evicted?: boolean;
  /** 가까이서 말을 걸어 연 고르기 대화 (대답은 이것에만, 한 번) */
  openChat?: { residentId: string; heart: number; pal?: PalOpen; q?: number } | null;
  /** 저장에 실패한 골드 기록 → 다음 경제 저장에 다시 실음 (GoldLog 합계 = 골드가 깨지지 않게) */
  pendingLogs: GoldLogEntry[];
  /** 저장에 실패한 마을 의뢰 기여 → 다음 경제 저장에 다시 실음 (기여량·달성이 사라지지 않게) */
  pendingContributions: ContributionSave[];
  /** 처리한 돈 요청 번호 (중복 처리 방지) */
  seenReqs: Set<string>;
  /** 새로 접속함 (다른 맵에서 넘어온 게 아님) → 첫 hello에 아침 알림 */
  freshLogin: boolean;
  /** 접속하지 않은 동안 끝난 집 공사 알림 (onJoin에서 정산, hello에서 보냄) */
  houseNotice?: string;
  /** 첫 hello를 받음 (그 전에는 화면이 알림을 받을 준비가 안 됨 → houseNotice에 보관) */
  helloed?: boolean;
  /** 얻은 칭호 (들어올 때 셈 — 새로 얻은 것만 알림, collection.ts refreshTitle) */
  titles?: string[];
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
  /** 「오늘 하루」를 모아 보낼 차례 (features/collection.ts queueDayLog) */
  dayLogTimer?: ReturnType<typeof setTimeout>;
}

/** 낚싯대 한 번 던지기: 서버가 정한 물고기·미니게임 시드 */
export interface Cast {
  id: string;
  fish: string;
  params: CatchParams;
  biteMs: number;
  startedAt: number;
  /** 던진 물가 (낚시 쉬엄쉬엄 — fishRest.ts) */
  water: Water;
}

/** 클라이언트가 결과를 실제 시간보다 이만큼 일찍 보내도 봐줌 (시계 오차) */
export const FISH_CLOCK_SLACK_MS = 400;
/** 미니게임 최대 시간 뒤 이만큼 지나면 무효 */
export const FISH_TIMEOUT_MS = 10_000;

/** 1:1 거래 한 건. 내놓은 것은 "아이템 id + 개수" (칸이 아님 → 거래 중에 칸을 옮겨도 복사 안 됨) */
export interface Trade {
  a: string;
  b: string;
  offers: Record<string, TradeOffer>;
  confirmed: Record<string, boolean>;
}

export const MAX_SEEN_REQS = 200;

export function isMoveMessage(m: unknown): m is MoveMessage {
  if (typeof m !== 'object' || m === null) return false;
  const { seq, input } = m as Partial<MoveMessage>;
  return Number.isSafeInteger(seq) && Number.isInteger(input) && input! >= 0 && input! <= 15;
}

export function isUseToolMessage(m: unknown): m is UseToolMessage {
  if (typeof m !== 'object' || m === null) return false;
  const { slot, x, y } = m as Partial<UseToolMessage>;
  return isSlotIndex(slot) && Number.isInteger(x) && Number.isInteger(y);
}

export const isReq = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 64;
export const isQty = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 1 && (v as number) <= STACK_MAX;

export const FACINGS: readonly string[] = ['down', 'left', 'right', 'up'];
export const asFacing = (v: string): Facing => (FACINGS.includes(v) ? (v as Facing) : 'down');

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

/** 떠날 때 이만큼 안의 포털은 "탔다"고 봄 (서버 위치는 클라이언트 예측보다 몇 걸음 늦을 수 있음) */
export const EXIT_REACH_PX = 5 * TILE_SIZE;

/** 친구 추가 간격 (이름 찾기·저장이 매번 DB라서) — 계정마다 (맵을 옮겨 새 접속이 되어도 이어짐) */
export const FRIEND_ADD_GAP_MS = 2000;
const lastFriendAdd = new Map<string, number>();
export function friendAddOk(accountId: string, now = Date.now()): boolean {
  if (now - (lastFriendAdd.get(accountId) ?? 0) < FRIEND_ADD_GAP_MS) return false;
  lastFriendAdd.set(accountId, now);
  if (lastFriendAdd.size > 2000)
    for (const [id, at] of lastFriendAdd)
      if (now - at >= FRIEND_ADD_GAP_MS) lastFriendAdd.delete(id);
  return true;
}

/**
 * 채팅 도배 방지는 계정마다 하나 (맵을 옮겨 새 룸에 들어가도 이어짐 — 옮길 때마다 새로 만들면
 * 포털을 오가며 제한을 풀 수 있음). 오래 안 쓴 것은 정리
 */
const chatLimiters = new Map<string, { lim: ChatLimiter; at: number }>();
const CHAT_LIMITER_IDLE_MS = 60_000;
export function chatLimiterFor(accountId: string, now = Date.now()): ChatLimiter {
  let e = chatLimiters.get(accountId);
  if (!e) {
    e = { lim: new ChatLimiter(), at: now };
    chatLimiters.set(accountId, e);
  }
  e.at = now;
  if (chatLimiters.size > 2000)
    for (const [id, v] of chatLimiters)
      if (now - Math.max(v.at, v.lim.lastSent) > CHAT_LIMITER_IDLE_MS) chatLimiters.delete(id);
  return e.lim;
}

/**
 * 맵을 떠나는 자리에서 갈 수 있는 곳: 가까운 포털의 목적지 (+ 섬 비행장 옆이면 마을).
 * 다음 룸은 이 목록에 있을 때만 "포털을 타고 왔다(from)"는 말을 믿고 포털 도착 칸에 세움
 */
export function exitTargets(info: MapInfo, pos: Vec, airport?: TilePoint): MapId[] {
  const near = (x: number, y: number, w: number, h: number) => {
    const dx = Math.max(x - pos.x, 0, pos.x - (x + w));
    const dy = Math.max(y - pos.y, 0, pos.y - (y + h));
    return Math.hypot(dx, dy) <= EXIT_REACH_PX;
  };
  const out = new Set<MapId>();
  for (const p of info.portals) if (near(p.x, p.y, p.width, p.height)) out.add(p.targetMap);
  if (airport && near(airport.tileX * TILE_SIZE, airport.tileY * TILE_SIZE, TILE_SIZE, TILE_SIZE))
    out.add('town');
  return [...out];
}

/** 이 접속이 아직 살아 있는지 (기다리는 요청은 await 뒤에 꼭 다시 확인: 그 사이 다른 곳에서 새로 접속했을 수 있음) */
export function isLive(
  ctx: { sessions: { isActive(accountId: string, sessionId: string): boolean } },
  sim: Pick<Sim, 'accountId' | 'dead'> | undefined,
  sessionId: string,
): boolean {
  return !!sim && !sim.dead && ctx.sessions.isActive(sim.accountId, sessionId);
}
