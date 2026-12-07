// 처마 찻집 (shared teaStall.ts): 비·눈 오는 저녁 마을 잡화점 처마 밑에서 차 한 잔 — 골드를 쓰고 기력, 게임 하루 한 번.
// 골드·기력·마신 날은 한 저장(경제 + vitals)으로
import { type Client } from 'colyseus';
import {
  TEA_ENERGY,
  TEA_PRICE,
  TILE_SIZE,
  eavesEvening,
  nearTeaStall,
  teaProblem,
  type DrinkTeaMessage,
  type Weather,
} from '@mmo/shared';
import { isReq } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import { vitalsOf } from './smelting.ts';
import type { RoomCore } from '../MapRoom.ts';

/** C→S drinkTea */
export function handleDrinkTea(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<DrinkTeaMessage>;
  if (!sim || !player || !isReq(m.req)) return;
  if (room.seen(sim, m.req)) return;
  // 시각과 날씨는 같은 날로 (06시 직후 룸 상태의 날씨가 잠깐 어제 것일 수 있음 — 모닥불과 같음)
  const t = room.worldClock.time();
  const weather: Weather = room.worldClock.weather(t.absoluteDay);
  const problem = teaProblem({
    open: room.mapId === 'town' && eavesEvening(t.hour, weather),
    near: nearTeaStall({
      x: Math.floor(player.x / TILE_SIZE),
      y: Math.floor(player.y / TILE_SIZE),
    }),
    drankToday: sim.teaDay === t.absoluteDay,
    gold: sim.eco.gold,
    energy: player.energy,
    energyMax: player.energyMax,
  });
  if (problem) return notice(room, client, problem, 'error');
  sim.eco.gold -= TEA_PRICE;
  sim.teaDay = t.absoluteDay;
  const before = player.energy;
  player.energy = Math.min(player.energyMax, player.energy + TEA_ENERGY);
  void queueEconomySave(
    room,
    sim,
    [{ reason: 'buy', delta: -TEA_PRICE, balance: sim.eco.gold, detail: 'tea (처마 찻집)' }],
    { vitals: vitalsOf(sim, player) },
  );
  sendUpdate(room, sim, { gold: true });
  notice(
    room,
    client,
    `보리가 끓인 따뜻한 보리차 한 잔. 몸이 녹아요. 기력 +${player.energy - before} (-${TEA_PRICE}G)`,
    'harvest',
  );
}
