// MapRoom 기능: 오늘의 작은 운·음식 덤 (shared boosts.ts, 음식 덤을 기억하는 곳은 mealBoard.ts)
// - 접속(hello)·06시·먹을 때 지금 덤을 보냄. 끝나는 것은 화면이 남은 시간으로 셈
import {
  BOOST_EFFECT,
  WALK_BOOST_PCT,
  MESSAGE,
  boostBonus,
  dayLuck,
  luckNotice,
  type BoostKind,
  type BoostsMessage,
} from '@mmo/shared';
import type { Sim } from '../roomTypes.ts';
import type { RoomCore } from '../MapRoom.ts';
import { notice } from './guestbook.ts';

/** 이 사람이 지금 받는 덤 (운 + 음식) */
export const boostFor = (room: RoomCore, sim: Sim, kind: BoostKind) =>
  boostBonus(kind, room.state.day, room.ctx.meals.of(sim.characterId)?.kind);

/** 걸음 덤을 상태에 맞춤 (들어올 때·먹을 때·끝났을 때) */
export function syncPace(room: RoomCore, sim: Sim, player: { pace: number }) {
  const pace = room.ctx.meals.of(sim.characterId)?.kind === 'walking' ? WALK_BOOST_PCT : 0;
  if (player.pace !== pace) player.pace = pace;
}

export function sendBoosts(room: RoomCore, sim: Sim) {
  const player = room.state.players.get(sim.client.sessionId);
  if (player) syncPace(room, sim, player);
  const luck = dayLuck(room.state.day);
  const meal = room.ctx.meals.of(sim.characterId);
  sim.client.send(MESSAGE.boosts, {
    luck:
      luck.id === 'calm' ? null : { kind: luck.id, name: luck.name, effect: BOOST_EFFECT[luck.id] },
    meal: meal && {
      kind: meal.kind,
      itemId: meal.itemId,
      effect: BOOST_EFFECT[meal.kind],
      leftMs: room.ctx.meals.left(meal),
    },
  } satisfies BoostsMessage);
}

/** 오늘의 작은 운 알림 (새로 접속할 때·06시, 느긋한 날은 없음) */
export function tellLuck(room: RoomCore, sim: Sim) {
  const text = luckNotice(room.state.day);
  if (text) notice(room, sim.client, text, 'info');
}
