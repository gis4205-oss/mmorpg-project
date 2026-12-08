// 우산 산책 함께 걷기 (shared rainWalk.ts, docs/GAME_DATA.md 19장): 비 오는 낮 산책 자리에 와 있는 솔잎·모락에게
// 말을 걸면 다음 시각에 다음 웅덩이까지 같이 걷기로 함. 주민이 출발하면 곁에서(WALK_LOST칸 안) 따라가고,
// 주민이 닿았을 때 WALK_NEAR칸 안에 있으면 친밀도 (주민마다 게임 하루 한 번 — bond.walkDay로 저장).
// 위치는 서버가 가진 플레이어·주민 칸으로만 판정
import {
  RESIDENT_TOPICS,
  TILE_SIZE,
  WALK_LOST,
  WALK_MIN_MOVE,
  WALK_NEAR,
  WALK_TOGETHER_POINTS,
  emptyBond,
  josa,
  rainWalkStop,
  rainWalkTime,
  residentById,
  walkTogetherProblem,
  type ResidentTalkMessage,
  type Weather,
  MESSAGE,
} from '@mmo/shared';
import { isLive, type Sim } from '../roomTypes.ts';
import { holdFor, queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { addResidentPoints, sendResidents } from './residents.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 함께 걷기 약속: 이 주민과, 이 게임 날 이 시각에 약속함 (다음 시각에 출발) */
interface Walk {
  residentId: string;
  day: number;
  hour: number;
  /** 주민이 출발할 때 내가 있던 칸 (걷는 동안 처음 본 때) */
  from?: { x: number; y: number };
  /** 출발한 칸에서 가장 멀리 간 칸 수 */
  moved?: number;
}
const walks = new WeakMap<Sim, Walk>();
/** 맵을 떠나는 중인 접속 (onLeave가 저장을 기다리는 동안 — 보상 없음) */
const leaving = new WeakSet<Sim>();
/** 룸마다 약속이 있는 접속 (WeakMap은 돌 수 없어서) */
const walkersOf = new WeakMap<RoomCore, Set<Sim>>();
const walkersIn = (room: RoomCore) => {
  let s = walkersOf.get(room);
  if (!s) walkersOf.set(room, (s = new Set()));
  return s;
};

const tileOf = (p: { x: number; y: number }) => ({
  x: Math.floor(p.x / TILE_SIZE),
  y: Math.floor(p.y / TILE_SIZE),
});
/** 가로·세로 중 먼 쪽 칸 수 */
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** 이 룸에 있는 그 주민의 칸 */
function residentTile(room: RoomCore, residentId: string): { x: number; y: number } | undefined {
  let at: { x: number; y: number } | undefined;
  room.state.spawns.forEach((s) => {
    if (s.kind === 'resident' && s.item === residentId) at = { x: s.x, y: s.y };
  });
  return at;
}

function spawnIdOf(room: RoomCore, residentId: string): string {
  let id = '';
  room.state.spawns.forEach((s, sid) => {
    if (s.kind === 'resident' && s.item === residentId) id = sid;
  });
  return id;
}

function end(sim: Sim, room: RoomCore, text?: string) {
  walks.delete(sim);
  walkersIn(room).delete(sim);
  if (text) notice(room, sim.client, text, 'info');
}

/**
 * 산책 자리에 와 있는 주민에게 말을 걸었을 때 (talkResident — 우산 산책 이야기 대신): 함께 걷기를 약속하고
 * 주민이 할 말을 돌려줌. 약속할 수 없으면(오늘 이미·마지막 자리) null → 평소 산책 이야기
 */
export function offerWalkTogether(room: RoomCore, sim: Sim, residentId: string): string | null {
  const def = residentById(residentId);
  const ask = RESIDENT_TOPICS[residentId]?.walkAsk;
  if (!def || !ask || room.mapId !== 'town') return null;
  const t = room.worldClock.time();
  const day = room.worldClock.today();
  const weather = room.state.weather as Weather;
  if (
    walkTogetherProblem(residentId, t.hour, weather, sim.eco.residents?.[residentId]?.walkDay, day)
  )
    return null;
  const had = walks.get(sim);
  // 약속이 아직 살아 있으면(출발 전·걷는 중) 바꾸지 않음 — 걷는 중에 다시 말을 걸어도 그 산책 그대로
  if (had && had.day === day && t.hour <= had.hour + 1)
    return had.residentId === residentId && had.hour === t.hour ? ask : null;
  walks.set(sim, { residentId, day, hour: t.hour });
  walkersIn(room).add(sim);
  // 같은 약속을 다시 들으면 알림은 한 번만
  if (!had || had.residentId !== residentId || had.hour !== t.hour || had.day !== day)
    notice(
      room,
      sim.client,
      `${def.name}${josa(def.name, '와')} ${t.hour + 1}시에 다음 웅덩이까지 함께 걸어요. 곁에 붙어 따라가면 친밀도 +${WALK_TOGETHER_POINTS} (주민마다 하루 한 번)`,
      'town',
    );
  return ask;
}

/** 1초마다 (마을): 약속한 사람마다 — 출발 전엔 기다림, 걷는 동안 곁에 있는지, 닿으면 친밀도 */
export function tickWalkTogether(room: RoomCore) {
  if (room.mapId !== 'town') return;
  const t = room.worldClock.time();
  const today = room.worldClock.today();
  const weather = room.state.weather as Weather;
  const walkers = walkersIn(room);
  for (const sim of walkers) {
    const w = walks.get(sim);
    if (!w) {
      walkers.delete(sim);
      continue;
    }
    // 이 룸의 살아 있는 접속만 (맵을 떠났거나 밀려난 접속은 약속을 버림)
    const sessionId = sim.client.sessionId;
    if (room.sims.get(sessionId) !== sim || !isLive(room.ctx, sim, sessionId)) {
      end(sim, room);
      continue;
    }
    const def = residentById(w.residentId)!;
    const name = def.name;
    if (w.day !== today || !rainWalkTime(t.hour, weather)) {
      end(sim, room, `비가 그쳐서 ${name}${josa(name, '와')} 함께 걷기는 다음으로 미뤘어요.`);
      continue;
    }
    // 아직 출발 전
    if (t.hour === w.hour) continue;
    // 시각을 건너뛰었으면(운영자 시간 바꾸기) 약속은 없던 것으로
    if (t.hour !== w.hour + 1) {
      end(sim, room);
      continue;
    }
    const stop = rainWalkStop(w.residentId, t.hour, weather);
    const r = residentTile(room, w.residentId);
    const player = room.state.players.get(sessionId);
    if (!stop || !r || !player) {
      end(sim, room);
      continue;
    }
    const me = tileOf(player);
    // 출발할 때 곁에 있었는지 (처음 본 때)
    if (!w.from) {
      if (gap(me, r) > WALK_NEAR) {
        end(sim, room, `${name}${josa(name, '이')} 먼저 출발했어요. 다음엔 곁에서 기다려요.`);
        continue;
      }
      w.from = me;
      w.moved = 0;
    }
    w.moved = Math.max(w.moved ?? 0, gap(me, w.from));
    if (gap(me, r) > WALK_LOST) {
      end(sim, room, `${name}${josa(name, '와')} 떨어졌어요. 다음 산책 때 또 함께 걸어요.`);
      continue;
    }
    // 아직 걸어가는 중
    if (gap(r, stop.stand) > 1) continue;
    if (gap(me, r) > WALK_NEAR || (w.moved ?? 0) < WALK_MIN_MOVE) {
      end(sim, room, `${name}${josa(name, '이')} 먼저 도착했어요. 다음엔 곁에 붙어 함께 걸어요.`);
      continue;
    }
    end(sim, room);
    // 우편 받기처럼 저장이 끝나야 확정되는 일(sim.hold)이 진행 중이면 그 뒤에 (먼저 찍은 저장에 확정 안 된 첨부가 실리지 않게)
    const settle = () => rewardWalk(room, sim, w.residentId, today);
    if (sim.hold) holdFor(sim, settle);
    else settle();
  }
}

/** 함께 걷기 보상: 살아 있는 접속이고 오늘 아직이면 친밀도 + walkDay를 같은 경제 저장에 */
function rewardWalk(room: RoomCore, sim: Sim, residentId: string, today: number) {
  const sessionId = sim.client.sessionId;
  if (leaving.has(sim) || room.sims.get(sessionId) !== sim || !isLive(room.ctx, sim, sessionId))
    return;
  const def = residentById(residentId);
  if (!def) return;
  const name = def.name;
  const bonds = (sim.eco.residents ??= {});
  if (bonds[residentId]?.walkDay === today) return;
  bonds[residentId] = { ...(bonds[residentId] ?? emptyBond()), walkDay: today };
  addResidentPoints(room, sim, residentId, WALK_TOGETHER_POINTS);
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  const thanks = RESIDENT_TOPICS[residentId]?.walkThanks;
  const spawnId = spawnIdOf(room, residentId);
  if (thanks && spawnId)
    sim.client.send(MESSAGE.residentTalk, {
      id: spawnId,
      text: `${name}: ${thanks}`,
    } satisfies ResidentTalkMessage);
  notice(
    room,
    sim.client,
    `${name}${josa(name, '와')} 우산 산책을 함께 했어요! 친밀도 +${WALK_TOGETHER_POINTS}`,
    'town',
  );
  sendResidents(room, sim);
}

/** 맵을 떠날 때 (MapRoom.onLeave — 저장을 기다리기 전에): 약속을 버리고, 미뤄 둔 보상도 받지 않게 */
export function cancelWalk(room: RoomCore, sim: Sim) {
  walks.delete(sim);
  walkersIn(room).delete(sim);
  leaving.add(sim);
}

/** 테스트용: 이 접속의 약속 */
export const walkOf = (sim: Sim) => walks.get(sim);
