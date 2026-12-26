// MapRoom 기능: 마을 의뢰 ──────────────────────────────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import { isSlotIndex, itemById, removeAt, type ContributeMessage, logGold } from '@mmo/shared';
import type { ContributionSave, GoldLogEntry } from '../../store.ts';
import { isQty, isReq } from '../roomTypes.ts';
import { queueDayLog, returnLogs, takeLogs, dayLog } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 마을 의뢰 ────────────────────────────────────────
/** 게시판지기 앞에서 기여: 남은 양까지만 받고, 판매가의 120%를 골드로 */
export function handleContribute(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<ContributeMessage>;
  if (!sim || !isReq(m.req) || !isSlotIndex(m.slot) || !isQty(m.quantity)) return;
  if (room.seen(sim, m.req)) return;
  if (!room.near(client, 'npc_board'))
    return notice(room, client, '게시판지기 가까이에서 낼 수 있어요.', 'error');
  const slot = sim.eco.inventory[m.slot];
  const item = itemById(slot?.itemId);
  if (!slot || !item) return notice(room, client, '낼 물건을 골라 주세요.', 'error');
  const asked = Math.min(m.quantity, slot.quantity);
  const r = room.ctx.board.contribute(sim.characterId, sim.name, item.id, asked);
  if (!r.ok) return notice(room, client, r.reason, 'error');

  const { plan, project } = r;
  sim.eco.inventory = removeAt(sim.eco.inventory, m.slot, plan.accepted).inventory;
  sim.eco.gold += plan.reward;
  const logs: GoldLogEntry[] = [
    {
      reason: 'project',
      delta: plan.reward,
      balance: sim.eco.gold,
      detail: `${project.id}: ${item.id} x${plan.accepted}`,
    },
  ];
  logGold(dayLog(room, sim), 'project', plan.reward);
  queueDayLog(room, sim);
  // 기여 합계·골드·가방·달성 기록(+ 감사 편지)을 한 트랜잭션으로 (이 플레이어의 이전 저장 뒤에)
  const economy = {
    characterId: sim.characterId,
    economy: structuredClone(sim.eco),
    logs: takeLogs(room, sim, logs),
  };
  const mails = r.completed ? room.ctx.board.thanksMails(project) : undefined;
  const contribution: ContributionSave = {
    projectId: project.id,
    characterId: sim.characterId,
    goalIndex: plan.goalIndex,
    add: plan.accepted,
    completeProject: r.completed,
    mails,
  };
  sim.ecoDirty = false;
  sim.saveChain = sim.saveChain
    .then(() => room.ctx.store.saveContribution(contribution, economy))
    .catch((err: unknown) => {
      // 골드 기록·기여 모두 다음 경제 저장에 다시 (5초 안에)
      sim.ecoDirty = true;
      returnLogs(room, sim, economy.logs);
      sim.pendingContributions.push(contribution);
      console.error(`[save] 마을 의뢰 기여 ${sim.characterId} 저장 실패`, err);
    });
  sendUpdate(room, sim, { slots: [m.slot], gold: true });
  const partial = plan.accepted < asked ? ` (남은 ${plan.accepted}개만 받았어요)` : '';
  notice(
    room,
    client,
    `${item.name} ${plan.accepted}개를 냈어요. +${plan.reward}G${partial}`,
    'harvest',
  );
  if (r.completed) room.ctx.board.announce(project);
  room.ctx.board.broadcast();
}
