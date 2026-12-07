// 모닥불에 함께 앉기 (shared campfireSit.ts): 불 바로 옆에서 앉고, 움직이면 일어남(MapRoom tick).
// 불이 붙어 있으면 앉은 채로 FIRE_WARM_EVERY_MS마다 기력 +FIRE_WARM_ENERGY, 게임 하루 FIRE_WARM_DAILY까지
import { type Client } from 'colyseus';
import {
  FIRE_WARM_EVERY_MS,
  campfireBurning,
  faceFire,
  fireWarmth,
  nearFireToSit,
} from '@mmo/shared';
import { isLive, type Sim } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { vitalsOf } from './smelting.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 앉은 사람마다 마지막으로 온기를 센 때 (불이 꺼져 있으면 계속 지금으로 — 불이 붙고 나서부터 셈) */
const warmFrom = new WeakMap<Sim, number>();

function fireLit(room: RoomCore): boolean {
  const t = room.worldClock.time();
  return campfireBurning(t.hour, t.minute, room.worldClock.weather(t.absoluteDay));
}

/** C→S sitFire: 모닥불 바로 옆이면 불 쪽을 보고 앉음 */
export function handleSitFire(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const fire = room.info.points.campfire;
  if (!sim || !player || !fire) return;
  if (player.seated) return;
  if (!nearFireToSit(player, fire))
    return notice(room, client, '모닥불 바로 옆에 서서 앉을 수 있어요.', 'error');
  player.seated = true;
  player.moving = false;
  player.facing = faceFire(player, fire);
  warmFrom.set(sim, Date.now());
  notice(
    room,
    client,
    fireLit(room)
      ? '모닥불 옆에 앉았어요. 불이 따뜻해요. (움직이면 일어나요)'
      : '모닥불 옆에 앉았어요. 불은 저녁에 붙어요. (움직이면 일어나요)',
    'info',
  );
}

/** 1초마다: 앉은 사람에게 불의 온기 (모닥불이 있는 맵만) */
export function warmSitters(room: RoomCore, now = Date.now()) {
  // 06:00 날짜 전환·아침 기력 회복을 먼저 (어제 기력에 온기를 더하고 새날 한도만 깎이지 않게)
  room.checkDay();
  const fire = room.info.points.campfire;
  if (!fire) return;
  const lit = fireLit(room);
  const day = room.worldClock.time().absoluteDay;
  for (const [id, sim] of room.sims) {
    const player = room.state.players.get(id);
    if (!player?.seated || !isLive(room.ctx, sim, id)) {
      warmFrom.delete(sim);
      continue;
    }
    // 운영자 이동 등으로 불에서 멀어졌으면 일어남
    if (!nearFireToSit(player, fire)) {
      player.seated = false;
      warmFrom.delete(sim);
      continue;
    }
    const from = warmFrom.get(sim);
    if (from === undefined || !lit) {
      warmFrom.set(sim, now);
      continue;
    }
    if (now - from < FIRE_WARM_EVERY_MS) continue;
    warmFrom.set(sim, now);
    // 하루 한도는 캐릭터에 저장 (기력과 같은 저장 — 서버를 다시 켜거나 다시 들어와도 이어짐)
    if (sim.fireDay !== day) {
      sim.fireDay = day;
      sim.fireWarmth = 0;
    }
    const gain = fireWarmth(sim.fireWarmth, player.energy, player.energyMax);
    if (gain <= 0) continue;
    sim.fireWarmth += gain;
    player.energy += gain;
    void queueEconomySave(room, sim, [], { vitals: vitalsOf(sim, player) });
    notice(room, sim.client, `모닥불 온기에 기력 +${gain}`, 'harvest');
  }
}
