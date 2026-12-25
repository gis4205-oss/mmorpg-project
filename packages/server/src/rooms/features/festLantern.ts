// MapRoom 기능: 축제 등불 달기 (shared/src/festLantern.ts) — 마을 룸만.
// 계절 축제 중 · 3부를 마침 · 나무 2칸 안(서버가 아는 내 칸) · 이 축제에 아직 → 기력과 다섯 주민 친밀도, 도감 기록을 한 저장(경제 + vitals)으로
import { type Client } from 'colyseus';
import {
  FEST_LANTERN_ENERGY,
  FEST_LANTERN_POINTS,
  MESSAGE,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  TOWN_RESIDENTS,
  emptyCollection,
  festLanternProblem,
  festLanternTitleDone,
  festOfDay,
  festYear,
  nearLeafTree,
  type FestLanternMessage,
} from '@mmo/shared';
import type { Sim } from '../roomTypes.ts';
import type { RoomCore } from '../MapRoom.ts';
import { notice } from './guestbook.ts';
import { queueEconomySave, refreshTitle, sendCollection } from './collection.ts';
import { addResidentPoints, sendResidents } from './residents.ts';
import { vitalsOf } from './smelting.ts';

/** 접속할 때: 이 축제 등불을 아직 달지 않았으면 알림 */
export function festLanternNoticeFor(room: RoomCore, sim: Sim): string | null {
  const c = sim.eco.collection;
  const day = room.worldClock.today();
  if (festLanternProblem(c?.town3, c?.festLantern, day)) return null;
  return `🏮 ${festOfDay(day)!.name} 동안 광장 등불나무에 축제 등불을 달 수 있어요.`;
}

/** 축제 등불 달기 (MESSAGE.festLantern, 내용 없음) */
export function handleFestLantern(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player || room.mapId !== 'town') return;
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  const tile = { x: Math.floor(player.x / TILE_SIZE), y: Math.floor(player.y / TILE_SIZE) };
  if (!nearLeafTree(tile))
    return notice(room, client, '축제 등불은 광장 등불나무 가까이에서 달아요.', 'error');
  const day = room.worldClock.today();
  const c = (sim.eco.collection ??= emptyCollection());
  const why = festLanternProblem(c.town3, c.festLantern, day);
  if (why) return notice(room, client, why, 'error');
  const fest = festOfDay(day)!;
  const had = festLanternTitleDone(c.festLantern);
  c.festLantern = { ...c.festLantern, [fest.id]: festYear(day) };
  const before = player.energy;
  if (player.energy < player.energyMax)
    player.energy = Math.min(player.energyMax, player.energy + FEST_LANTERN_ENERGY);
  for (const id of TOWN_RESIDENTS) addResidentPoints(room, sim, id, FEST_LANTERN_POINTS);
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, [], { vitals: vitalsOf(sim, player) });
  room.broadcast(MESSAGE.festLantern, {
    sessionId: client.sessionId,
    season: fest.season,
  } satisfies FestLanternMessage);
  notice(
    room,
    client,
    `${fest.name} 등불을 달았어요! 기력 +${player.energy - before} · 다섯 주민 친밀도 +${FEST_LANTERN_POINTS}`,
    'harvest',
  );
  sendResidents(room, sim);
  sendCollection(room, sim);
  if (!had && festLanternTitleDone(c.festLantern)) refreshTitle(room, sim);
}
