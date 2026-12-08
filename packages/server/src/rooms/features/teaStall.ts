// 처마 찻집 (shared teaStall.ts): 비·눈 오는 저녁 마을 잡화점 처마 밑에서 계절 차 한 잔 — 골드를 쓰고 기력, 게임 하루 한 번.
// 골드·기력·마신 날은 한 저장(경제 + vitals)으로. 처마 밑 빈 의자에 앉으면 모닥불처럼 쉬며 기력 (하루 한도는 모닥불과 함께)
import { type Client } from 'colyseus';
import {
  EAVES_CLOSED,
  FIRE_WARM_EVERY_MS,
  SEASON_TEAS,
  TEA_ENERGY,
  TEA_PRICE,
  TILE_SIZE,
  eavesEvening,
  fireWarmth,
  canSitFrom,
  freeEavesBench,
  nearTeaStall,
  onEavesBench,
  teaProblem,
  tileCenter,
  type DrinkTeaMessage,
} from '@mmo/shared';
import { isLive, isReq, type Sim } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import { vitalsOf } from './smelting.ts';
import type { RoomCore } from '../MapRoom.ts';

const tileOf = (p: { x: number; y: number }) => ({
  x: Math.floor(p.x / TILE_SIZE),
  y: Math.floor(p.y / TILE_SIZE),
});

/** 처마 모임 시간인지 (시각과 날씨는 같은 날로 — 06시 직후 룸 상태의 날씨가 잠깐 어제 것일 수 있음) */
function eavesOpen(room: RoomCore): boolean {
  const t = room.worldClock.time();
  return room.mapId === 'town' && eavesEvening(t.hour, room.worldClock.weather(t.absoluteDay));
}

/** C→S drinkTea */
export function handleDrinkTea(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<DrinkTeaMessage>;
  if (!sim || !player || !isReq(m.req)) return;
  if (room.seen(sim, m.req)) return;
  const t = room.worldClock.time();
  const problem = teaProblem({
    open: eavesOpen(room),
    near: nearTeaStall(tileOf(player)),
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
  const tea = SEASON_TEAS[t.season];
  notice(
    room,
    client,
    `보리가 끓인 ${tea.name} 한 잔. ${tea.taste}. 기력 +${player.energy - before} (-${TEA_PRICE}G)`,
    'harvest',
  );
}

/** 앉은 사람마다 마지막으로 쉼을 센 때 */
const restFrom = new WeakMap<Sim, number>();

/** C→S sitEaves: 찻집 가까이면 가장 가까운 빈 의자로 옮겨 길 쪽을 보고 앉음 */
export function handleSitEaves(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player || player.seated) return;
  if (!eavesOpen(room)) return notice(room, client, EAVES_CLOSED, 'error');
  const at = tileOf(player);
  if (!canSitFrom(at)) return notice(room, client, '찻집 앞에서 앉을 수 있어요.', 'error');
  const taken: { x: number; y: number }[] = [];
  room.state.players.forEach((p, id) => {
    if (id !== client.sessionId && p.seated) taken.push(tileOf(p));
  });
  const bench = freeEavesBench(at, taken);
  if (!bench)
    return notice(room, client, '처마 밑 빈 의자가 없어요. 조금 뒤에 다시 와요.', 'error');
  // 앉기 전에 밀려 있던 이동 입력은 여기서 끝난 것으로 (옮긴 의자 자리에서 다시 걸어 바로 일어나지 않게 —
  // 처리한 차례 seq를 함께 올려 화면도 그 입력을 되감지 않음)
  const last = sim.queue.at(-1);
  if (last) {
    player.seq = last.seq;
    sim.queue.length = 0;
  }
  const c = tileCenter({ tileX: bench.x, tileY: bench.y });
  player.x = c.x;
  player.y = c.y;
  player.moving = false;
  player.facing = 'down';
  player.seated = true;
  restFrom.set(sim, Date.now());
  notice(room, client, '처마 밑 의자에 앉았어요. 빗소리가 들려요. (움직이면 일어나요)', 'info');
}

/** 1초마다 (마을): 처마 밑에 앉은 사람에게 쉼 — 모임이 끝나거나 의자에서 벗어나면 일어남 */
export function restUnderEaves(room: RoomCore, now = Date.now()) {
  // 06:00 날짜 전환·아침 기력 회복을 먼저 (모닥불과 같음)
  room.checkDay();
  const open = eavesOpen(room);
  const day = room.worldClock.time().absoluteDay;
  for (const [id, sim] of room.sims) {
    const player = room.state.players.get(id);
    if (!player?.seated || !isLive(room.ctx, sim, id)) {
      restFrom.delete(sim);
      continue;
    }
    if (!open || !onEavesBench(tileOf(player))) {
      player.seated = false;
      restFrom.delete(sim);
      if (!open) notice(room, sim.client, '처마 모임이 끝났어요. 의자를 접었어요.', 'info');
      continue;
    }
    const from = restFrom.get(sim);
    if (from === undefined) {
      restFrom.set(sim, now);
      continue;
    }
    if (now - from < FIRE_WARM_EVERY_MS) continue;
    restFrom.set(sim, now);
    // 하루 한도는 모닥불 온기와 함께 (fireDay·fireWarmth — 캐릭터에 저장)
    if (sim.fireDay !== day) {
      sim.fireDay = day;
      sim.fireWarmth = 0;
    }
    const gain = fireWarmth(sim.fireWarmth, player.energy, player.energyMax);
    if (gain <= 0) continue;
    sim.fireWarmth += gain;
    player.energy += gain;
    void queueEconomySave(room, sim, [], { vitals: vitalsOf(sim, player) });
    notice(room, sim.client, `처마 밑에서 쉬며 기력 +${gain}`, 'harvest');
  }
}
