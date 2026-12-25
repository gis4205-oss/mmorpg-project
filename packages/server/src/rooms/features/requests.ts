// MapRoom 기능: 주민 부탁 (shared/src/requests.ts) ────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  MESSAGE,
  countAny,
  removeAny,
  itemById,
  type RequestsMessage,
  REQUEST_POINTS,
  residentOfKind,
  type RequestTurnInMessage,
  REQUEST_BONUS_GOLD,
  REQUEST_XP,
  animalGoods,
  dailyRequests,
  nextRequestReset,
  requestDay,
  josa,
} from '@mmo/shared';
import type { GoldLogEntry } from '../../store.ts';
import { type Sim, isReq } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { changedSlots } from './mail.ts';
import { addResidentPoints, gainXp } from './residents.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 주민 부탁 (shared/src/requests.ts) ──────────────
/** 부탁이 바뀌기 이만큼 전까지 나오는 것만 부탁함 (거둬서 게시판까지 가져올 틈) */
const HAND_IN_MS = 20 * 60_000;

/**
 * 오늘의 부탁과 진행. 실제 하루(매일 오전 6시, 한국 시간)마다 새로 정해서 저장
 * (그날 처음 볼 때의 게임 계절로 고르고, 하루 동안은 그대로)
 */
export function todayRequests(room: RoomCore, sim: Sim) {
  const now = Date.now();
  const day = requestDay(now);
  if (sim.eco.requests?.day !== day) {
    sim.eco.requests = {
      day,
      list: dailyRequests(
        sim.characterId,
        day,
        room.worldClock.time().season,
        // 닭·소·양을 기르면 달걀·우유·양털 부탁도
        animalGoods(
          sim.eco,
          sim.eco.inventory,
          room.worldClock.today(),
          room.worldClock.dayIn(Math.max(0, nextRequestReset(now) - now - HAND_IN_MS)),
          sim.characterId,
        ),
      ),
      done: [],
    };
    sim.ecoDirty = true;
  }
  return { day, list: sim.eco.requests.list, progress: sim.eco.requests };
}

export function sendRequests(room: RoomCore, sim: Sim) {
  const { day, list, progress } = todayRequests(room, sim);
  sim.client.send(MESSAGE.requests, {
    day,
    resetsAt: nextRequestReset(Date.now()),
    list: list.map((r, i) => ({
      itemId: r.itemId,
      quantity: r.quantity,
      reward: r.reward,
      from: r.from,
      skill: r.skill,
      done: progress.done.includes(i),
    })),
    bonus: REQUEST_BONUS_GOLD,
  } satisfies RequestsMessage);
}

/** 게시판에서 부탁 들어주기: 가방에서 개수만큼 내고 골드·XP, 3개 다 하면 보너스 */
export function handleRequestTurnIn(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<RequestTurnInMessage>;
  if (!sim || !isReq(m.req) || !Number.isInteger(m.index)) return;
  if (room.seen(sim, m.req)) return;
  if (!room.near(client, 'npc_board'))
    return notice(room, client, '마을 게시판 앞에서 들어줄 수 있어요.', 'error');
  const { day, list, progress } = todayRequests(room, sim);
  // 오전 6시가 지나 목록이 바뀌었으면 거절하고 새 목록을 보여 줌 (엉뚱한 부탁을 들어주지 않게)
  if (m.day !== day) {
    notice(room, client, '새 부탁이 왔어요. 목록을 다시 확인해 주세요.', 'info');
    return sendRequests(room, sim);
  }
  const r = list[m.index!];
  if (!r) return;
  if (progress.done.includes(m.index!))
    return notice(room, client, '오늘은 이미 들어준 부탁이에요.', 'info');
  const name = itemById(r.itemId)?.name ?? r.itemId;
  const have = countAny(sim.eco.inventory, r.itemId);
  if (have < r.quantity)
    return notice(
      room,
      client,
      `${name}${josa(name, '이')} ${r.quantity}개 필요해요. (가방에 ${have}개)`,
      'error',
    );
  const before = sim.eco.inventory;
  sim.eco.inventory = removeAny(sim.eco.inventory, r.itemId, r.quantity).inventory;
  progress.done.push(m.index!);
  sim.eco.gold += r.reward;
  const logs: GoldLogEntry[] = [
    {
      reason: 'request',
      delta: r.reward,
      balance: sim.eco.gold,
      detail: `${r.from}: ${name} ×${r.quantity}`,
    },
  ];
  gainXp(room, sim, r.skill, REQUEST_XP, false);
  notice(room, client, `${r.from}: 고마워요! +${r.reward}G`, 'harvest');
  const friend = residentOfKind(r.kind);
  if (friend) addResidentPoints(room, sim, friend.id, REQUEST_POINTS);
  if (progress.done.length >= list.length) {
    sim.eco.gold += REQUEST_BONUS_GOLD;
    logs.push({
      reason: 'request',
      delta: REQUEST_BONUS_GOLD,
      balance: sim.eco.gold,
      detail: '오늘의 부탁 모두',
    });
    notice(room, client, `오늘의 부탁을 모두 들어줬어요! 보너스 +${REQUEST_BONUS_GOLD}G`, 'town');
  }
  void queueEconomySave(room, sim, logs);
  sendUpdate(room, sim, {
    slots: changedSlots(room, before, sim.eco.inventory),
    gold: true,
    collect: false,
  });
  sendRequests(room, sim);
}
