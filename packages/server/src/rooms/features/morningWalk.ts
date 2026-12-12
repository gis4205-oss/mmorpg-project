// 아침 인사 산책 (shared morningWalk.ts): 비·눈이 아닌 아침 6~9시 마을을 한 바퀴 도는 그날의 주민 곁(3칸 안)에서
// 손 흔들기 이모트를 하면 그 주민이 오늘 마을 소식을 말해 주고 친밀도 +5 (하루 한 번 — bond.hiDay를 같은 경제 저장에).
// 위치는 서버가 가진 플레이어·주민 칸으로만 판정
import {
  MESSAGE,
  MORNING_HI_NEAR,
  MORNING_HI_POINTS,
  TILE_SIZE,
  emptyBond,
  josa,
  morningHiProblem,
  morningNews,
  morningWalkStop,
  morningWalker,
  residentById,
  seasonCalendar,
  type ResidentTalkMessage,
  type Weather,
  isLeafNight,
} from '@mmo/shared';
import { isLive, type Sim } from '../roomTypes.ts';
import { holdFor, queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { picnicDayOf } from './picnic.ts';
import { addResidentPoints, sendResidents } from './residents.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 맵을 떠나는 중인 접속 (onLeave가 저장을 기다리는 동안 미뤄 둔 인사 보상을 받지 않게 — walkTogether.ts와 같음) */
const leaving = new WeakSet<Sim>();
export const cancelMorningHi = (sim: Sim) => leaving.add(sim);

/** 손 흔들기를 했을 때 (handleEmote): 아침 산책 중인 주민 곁이면 인사 */
export function greetMorningWalker(room: RoomCore, sim: Sim, me: { x: number; y: number }) {
  if (room.mapId !== 'town') return;
  const t = room.worldClock.time();
  const today = room.worldClock.today();
  const weather = room.state.weather as Weather;
  const residentId = morningWalker(today);
  if (!morningWalkStop(residentId, t.hour, weather, today)) return;
  let spawnId = '';
  let at: { x: number; y: number } | undefined;
  room.state.spawns.forEach((s, sid) => {
    if (s.kind === 'resident' && s.item === residentId) {
      spawnId = sid;
      at = { x: s.x, y: s.y };
    }
  });
  if (!at) return;
  const tile = { x: Math.floor(me.x / TILE_SIZE), y: Math.floor(me.y / TILE_SIZE) };
  if (Math.max(Math.abs(tile.x - at.x), Math.abs(tile.y - at.y)) > MORNING_HI_NEAR) return;
  // 오늘 이미 인사했으면 조용히 (이모트를 여러 번 해도 알림이 쌓이지 않게)
  if (morningHiProblem(t.hour, weather, sim.eco.residents?.[residentId]?.hiDay, today)) return;
  const settle = () => rewardHi(room, sim, residentId, spawnId, today);
  // 우편 받기처럼 저장이 끝나야 확정되는 일이 진행 중이면 그 뒤에 (walkTogether.ts와 같음)
  if (sim.hold) holdFor(sim, settle);
  else settle();
}

function rewardHi(room: RoomCore, sim: Sim, residentId: string, spawnId: string, today: number) {
  const sessionId = sim.client.sessionId;
  if (leaving.has(sim) || room.sims.get(sessionId) !== sim || !isLive(room.ctx, sim, sessionId))
    return;
  const def = residentById(residentId);
  if (!def) return;
  const bonds = (sim.eco.residents ??= {});
  if (bonds[residentId]?.hiDay === today) return;
  bonds[residentId] = { ...(bonds[residentId] ?? emptyBond()), hiDay: today };
  addResidentPoints(room, sim, residentId, MORNING_HI_POINTS);
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  // 오늘 마을 일: 달력의 오늘 칸 (소풍·잎등 밤은 서버 판정 — 비로 미뤄진 날도 맞게)
  const cal = seasonCalendar(today, {
    picnic: picnicDayOf(room),
    leaf: isLeafNight(today, (d) => room.worldClock.weather(d)),
  });
  const marks = cal.find((c) => c.absoluteDay === today)?.marks ?? [];
  const text = morningNews(residentId, {
    weather: room.state.weather as Weather,
    tomorrow: room.worldClock.weather(today + 1),
    marks,
  });
  if (spawnId)
    sim.client.send(MESSAGE.residentTalk, {
      id: spawnId,
      text: `${def.name}: ${text}`,
    } satisfies ResidentTalkMessage);
  notice(
    room,
    sim.client,
    `${def.name}${josa(def.name, '와')} 아침 인사를 나눴어요! 친밀도 +${MORNING_HI_POINTS}`,
    'town',
  );
  sendResidents(room, sim);
}
