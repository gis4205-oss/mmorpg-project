// MapRoom 기능: 운영자 도구 ────────────────────────────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import type { LiveOp, LiveResult } from '../../admin/hub.ts';
import { runGmCommand, type CommandScope } from '../../admin/commands.ts';
import {
  cleanFeedback,
  cleanFeedbackClient,
  formatGameTime,
  isFeedbackKind,
  type FeedbackMessage,
  type GmReplyMessage,
  type AdminMoveMessage,
  decorDistance,
  INTERACT_RANGE,
  SLEEP_BONUS,
  houseWarmth,
  warmthSleepBonus,
  sleepProblem,
  type SleepMessage,
  type SleptMessage,
  MESSAGE,
  TILE_SIZE,
  addItem,
  countItem,
  removeItem,
  boxBlocked,
  itemById,
  tileKey,
  emptyBond,
  RESIDENT_MAX_POINTS,
  josa,
} from '@mmo/shared';
import { dayLog, queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendResidents } from './residents.ts';
import { sendUpdate } from './safety.ts';
import { collectSmelting, sendSmelting } from './smelting.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 운영자 도구 ──────────────────────────────────────
/** 이 접속이 지금 쓸 수 있는 운영자 명령 (역할은 명령마다 DB에서 다시 읽음 → 빼면 바로 적용) */
async function commandScope(
  room: RoomCore,
  client: Client,
  accountId: string,
): Promise<CommandScope> {
  if (room.ctx.devCommands) return 'all';
  const gm = await room.ctx.adminService.gamePlayGm(accountId);
  if (!gm) return 'none';
  return room.ctx.gmMode.allows(accountId, client.sessionId, gm.tokenVersion ?? 0)
    ? 'field'
    : 'off';
}

/** 채팅창 운영자 명령 → 결과를 채팅창에 여러 줄로 */
export async function handleGm(room: RoomCore, client: Client, command: string) {
  const sim = room.sims.get(client.sessionId);
  const me = room.state.players.get(client.sessionId);
  if (!sim || !me) return;
  // 역할을 읽다가 난 오류도 여기서 막음 (부른 쪽이 기다리지 않아, 새면 서버가 꺼질 수 있음)
  const run = async () =>
    runGmCommand(room.ctx.adminService, command, {
      scope: await commandScope(room, client, sim.accountId),
      actor: { accountId: sim.accountId, name: sim.name, source: 'chat' },
      here: { map: room.mapId, ...(room.owner ? { owner: room.owner } : {}), x: me.x, y: me.y },
    });
  const result = await run().catch((err: unknown) => {
    console.error('[admin] 명령 실패', err);
    return { ok: false, lines: ['명령을 처리하지 못했어요.'] };
  });
  client.send(MESSAGE.gmReply, {
    lines: result.lines,
    kind: result.ok ? 'info' : 'error',
  } satisfies GmReplyMessage);
}

/** 운영자 서비스가 이 룸의 접속자에게 하는 일 (메모리 원본을 바꾸고 평소처럼 저장) */
export function adminApply(room: RoomCore, client: Client, op: LiveOp): LiveResult {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player || sim.dead) return { ok: false, reason: '방금 나갔어요. 다시 해 주세요.' };
  switch (op.kind) {
    case 'economy':
      return { ok: true, after: structuredClone(sim.eco) };
    case 'residentPoints': {
      const bonds = (sim.eco.residents ??= {});
      const bond = bonds[op.residentId] ?? emptyBond();
      const points = Math.max(0, Math.min(RESIDENT_MAX_POINTS, bond.points + op.delta));
      bonds[op.residentId] = { ...bond, points };
      void queueEconomySave(room, sim, []);
      sendResidents(room, sim);
      return { ok: true, before: { points: bond.points }, after: { points } };
    }
    case 'smeltFinish': {
      const jobs = sim.eco.smelting ?? [];
      if (jobs.length === 0) return { ok: false, reason: '화로·항아리가 비어 있어요.' };
      const today = room.worldClock.today();
      const before = jobs.map((j) => ({ ...j }));
      sim.eco.smelting = jobs.map((j) => ({ ...j, readyDay: Math.min(j.readyDay, today) }));
      collectSmelting(room, sim, today, true);
      void queueEconomySave(room, sim, []);
      sendSmelting(room, sim);
      return { ok: true, before, after: sim.eco.smelting };
    }
    case 'info': {
      const items = new Map<string, number>();
      for (const s of sim.eco.inventory)
        if (s) items.set(s.itemId, (items.get(s.itemId) ?? 0) + s.quantity);
      return {
        ok: true,
        info: {
          gold: sim.eco.gold,
          where: room.where(),
          map: room.mapId,
          x: player.x,
          y: player.y,
          energy: Math.round(player.energy),
          bagSize: sim.eco.bag.size,
          items: [...items].map(([itemId, quantity]) => ({ itemId, quantity })),
        },
      };
    }
    case 'gold': {
      const before = sim.eco.gold;
      if (before + op.delta < 0) return { ok: false, reason: `골드가 ${before}G뿐이에요.` };
      sim.eco.gold += op.delta;
      void queueEconomySave(room, sim, [
        { reason: 'admin', delta: op.delta, balance: sim.eco.gold, detail: op.detail },
      ]);
      sendUpdate(room, sim, { gold: true });
      notice(
        room,
        client,
        op.delta > 0 ? `운영자가 ${op.delta}G를 줬어요.` : `운영자가 ${-op.delta}G를 가져갔어요.`,
        'harvest',
      );
      return { ok: true, before: { gold: before }, after: { gold: sim.eco.gold } };
    }
    case 'give': {
      const before = countItem(sim.eco.inventory, op.itemId);
      const r = addItem(sim.eco.inventory, op.itemId, op.quantity);
      if (!r.ok) return { ok: false, reason: '가방에 자리가 없어요.' };
      sim.eco.inventory = r.inventory;
      void queueEconomySave(room, sim, [
        { reason: 'admin', delta: 0, balance: sim.eco.gold, detail: op.detail },
      ]);
      sendUpdate(room, sim, { slots: r.changed });
      notice(
        room,
        client,
        `운영자가 ${itemById(op.itemId)?.name ?? op.itemId} ${op.quantity}개를 줬어요.`,
        'harvest',
      );
      return { ok: true, before: { count: before }, after: { count: before + op.quantity } };
    }
    case 'take': {
      const before = countItem(sim.eco.inventory, op.itemId);
      if (before < op.quantity)
        return {
          ok: false,
          reason: `${itemById(op.itemId)?.name ?? op.itemId}${josa(itemById(op.itemId)?.name ?? op.itemId, '이')} ${before}개뿐이에요.`,
        };
      const prev = sim.eco.inventory;
      sim.eco.inventory = removeItem(sim.eco.inventory, op.itemId, op.quantity).inventory;
      void queueEconomySave(room, sim, [
        { reason: 'admin', delta: 0, balance: sim.eco.gold, detail: op.detail },
      ]);
      sendUpdate(room, sim, {
        slots: sim.eco.inventory.map((s, i) => (s === prev[i] ? -1 : i)).filter((i) => i >= 0),
      });
      notice(
        room,
        client,
        `운영자가 ${itemById(op.itemId)?.name ?? op.itemId} ${op.quantity}개를 가져갔어요.`,
        'info',
      );
      return { ok: true, before: { count: before }, after: { count: before - op.quantity } };
    }
    case 'place': {
      // 눈 오는 날 언 연못 위도 설 수 있음 (shared ice.ts)
      if (boxBlocked(room.moveGrid(), op.x, op.y))
        return { ok: false, reason: '그 자리는 막혀 있어요.' };
      player.x = op.x;
      player.y = op.y;
      player.vx = 0;
      player.vy = 0;
      // 버린 이동 입력은 처리한 것으로 (클라이언트가 새 자리 위에 다시 걷지 않게)
      // (큐가 넘쳐 버린 입력까지: 서버가 받은 마지막 번호)
      player.seq = Math.max(player.seq, sim.lastSeq);
      sim.queue.length = 0;
      notice(room, client, '운영자가 위치를 옮겼어요.', 'info');
      return { ok: true };
    }
    case 'travel':
      client.send(MESSAGE.adminMove, {
        map: op.map,
        ...(op.owner ? { owner: op.owner } : {}),
      } satisfies AdminMoveMessage);
      return { ok: true };
    case 'mute':
      sim.mutedUntil = op.until ?? 0;
      return { ok: true };
    case 'kick':
      notice(
        room,
        client,
        op.text ? `운영자가 접속을 끊었어요: ${op.text}` : '운영자가 접속을 끊었어요.',
        'error',
      );
      // 알림이 먼저 가도록 잠깐 뒤에 끊음 (끊길 때 진행은 저장됨)
      setTimeout(() => client.leave(op.code), 100);
      return { ok: true };
  }
}

/** 플레이테스트 의견: 보낸 곳·게임 시각·버전을 붙여 DB에 */
export async function handleFeedback(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const me = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<FeedbackMessage>;
  if (!sim || !me || typeof m.req !== 'string' || !isFeedbackKind(m.kind)) return;
  const text = cleanFeedback(m.text);
  if (!text) return notice(room, client, '내용을 적어 주세요.', 'error');
  if (room.seen(sim, m.req)) return;
  const why = room.ctx.feedback.check(sim.accountId, Date.now());
  if (why) return notice(room, client, why, 'error');
  try {
    await room.ctx.store.addFeedback({
      accountId: sim.accountId,
      characterName: sim.name,
      kind: m.kind,
      text,
      map: room.where(),
      tileX: Math.floor(me.x / TILE_SIZE),
      tileY: Math.floor(me.y / TILE_SIZE),
      gameTime: formatGameTime(room.worldClock.time()),
      appVersion: room.ctx.version,
      client: cleanFeedbackClient(m.client),
    });
    notice(room, client, '의견 고마워요! 잘 전달했어요.', 'social');
  } catch (err) {
    console.error('[feedback] save failed', err);
    notice(room, client, '의견을 저장하지 못했어요. 잠시 뒤에 다시 보내 주세요.', 'error');
  }
}

/**
 * 침대에서 자기 (sleep.ts): 밤에 내 집 침대 가까이에서. 기력 가득 + SLEEP_BONUS,
 * 내일 아침 회복을 미리 받은 것으로 (energyDay = 내일) → 하룻밤에 한 번
 */
export function handleSleep(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<SleepMessage>;
  if (!sim || !player || !Number.isInteger(m.x) || !Number.isInteger(m.y)) return;
  const bed = room.decor.get(tileKey(m.x!, m.y!));
  const px = Math.floor(player.x / TILE_SIZE);
  const py = Math.floor(player.y / TILE_SIZE);
  const today = room.worldClock.today();
  const problem = sleepProblem({
    ownHouse: room.mapId === 'house' && sim.accountId === room.owner,
    nearBed: bed?.kind === 'bed' && decorDistance(px, py, bed) <= INTERACT_RANGE,
    hour: room.worldClock.time().hour,
    slept: sim.energyDay > today,
  });
  if (problem) return notice(room, client, problem, 'error');
  // 집 온기 (houseWarmth.ts): 등불 3단계부터 잠 덤이 더
  const warmth = houseWarmth(
    [...room.decor.values()],
    room.state.houseLevel,
    {
      wall: room.state.wall,
      floor: room.state.floor,
    },
    room.state.day,
  );
  const extra = warmthSleepBonus(warmth.level);
  player.energy = player.energyMax + SLEEP_BONUS + extra;
  sim.energyDay = today + 1;
  client.send(MESSAGE.sleep, {
    energy: player.energy,
    day: structuredClone(dayLog(room, sim)),
  } satisfies SleptMessage);
  notice(
    room,
    client,
    `푹 잤어요! 기력이 가득 차고 +${SLEEP_BONUS + extra} 더${extra ? ` (${warmth.name} 덤 +${extra})` : ''} (내일 아침 회복을 미리 받았어요)`,
    'info',
  );
  // 위치·기력 바로 저장 (나갔다 들어와도 그대로)
  void room.saveAll();
}
