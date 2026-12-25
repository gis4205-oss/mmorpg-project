// 함께 농사 (shared farmHelp.ts): 친구에게 밭일 맡기기, 맡은 친구의 갈기·심기·수확. 거둔 것은 주인 가방으로
import type { Client } from 'colyseus';
import {
  GIVE_MIN_XP,
  HELP_XP_DAILY,
  MESSAGE,
  TOGETHER_BONUS,
  TOGETHER_MS,
  TOGETHER_TEXT,
  helpToolProblem,
  helpXp,
  giveProblem,
  itemById,
  type Crop,
  type FarmHelpMessage,
  type FarmTileRecord,
  type FriendHelperMessage,
  type Tool,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import { isLive, type Sim } from '../roomTypes.ts';
import { queueEconomies } from './collection.ts';
import { notice } from './guestbook.ts';
import { gainXp } from './residents.ts';
import { sendUpdate } from './safety.ts';

/** 맡기기 간격 (켤 때마다 친구에게 알림이 감). 거두기는 제한 없음 */
const HELPER_ON_GAP_MS = 1000;
/** 친구가 이만큼 더 거두지 않으면 그동안 거둔 것을 모아 주인에게 알림 (테스트에서 줄임) */
export const HELP_NOTICE = { ms: 4000 };

const lastOn = new WeakMap<Sim, number>();

export async function handleFriendHelper(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const { characterId: id, on } = (msg ?? {}) as Partial<FriendHelperMessage>;
  if (!sim || typeof id !== 'string' || id.length > 64 || typeof on !== 'boolean') return;
  const { social } = room.ctx;
  if (on) {
    const now = Date.now();
    if (now - (lastOn.get(sim) ?? -Infinity) < HELPER_ON_GAP_MS)
      return notice(room, client, '잠시 뒤에 다시 해 주세요.', 'error');
    lastOn.set(sim, now);
    if (social.blocks(sim.characterId, id))
      return notice(room, client, '차단한 사람에게는 밭일을 맡길 수 없어요.', 'error');
  }
  try {
    const ok = await social.setHelper(sim.characterId, id, on);
    if (!ok) {
      if (on) notice(room, client, '내가 추가한 친구에게만 맡길 수 있어요.', 'error');
      return;
    }
    notice(
      room,
      client,
      on
        ? '밭일을 맡겼어요. 내가 농장에 있을 때 친구가 도와줘요.'
        : '이제 밭일을 맡기지 않아요. 물주기만 할 수 있어요.',
      'social',
    );
    if (on && !social.blocks(id, sim.characterId))
      social.notice(
        id,
        `${sim.name}님이 밭일을 맡겼어요. 주인이 농장에 있을 때 땅을 갈고, 씨앗을 심고, 거둬서 주인 가방에 넣어 줄 수 있어요.`,
      );
    await Promise.all([social.pushFriends(sim.characterId), social.pushFriends(id)]);
  } catch (err) {
    console.error('[social] 밭일 맡기기 실패', err);
    notice(room, client, '바꾸지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error');
    void social.pushFriends(sim.characterId);
  }
}

/** 손님 sim이 이 칸에서 밭일을 해도 되면 지금 섬에 있는 주인, 아니면 까닭 */
export function farmHelpFor(
  room: RoomCore,
  sim: Sim,
  tool: Tool,
  tile: FarmTileRecord | undefined,
  ripe: boolean,
): Sim | string {
  const owner = [...room.sims].find(
    // 아직 다 들어오지 않은 주인(첫 저장을 기다리는 중)과 묶이면 친구의 저장·맵 이동까지 기다리게 됨
    ([id, s]) => s.accountId === room.owner && isLive(room.ctx, s, id) && !room.entering.has(id),
  )?.[1];
  if (!owner || !room.ctx.social.helps(owner.characterId, sim.characterId))
    return ripe
      ? '수확은 농장 주인만 할 수 있어요. 밭일을 맡은 친구는 주인이 농장에 있을 때 거둘 수 있어요.'
      : '친구 농장에서는 물주기만 할 수 있어요. 밭일을 맡은 친구는 주인이 농장에 있을 때 도울 수 있어요.';
  const problem = helpToolProblem(tool, tile);
  if (problem) return problem;
  // 부캐의 시작 씨앗·골드를 본캐 밭으로 옮기지 못하게 (선물·거래와 같은 조건)
  if (!ripe && tool === 'seed' && giveProblem(sim.eco.skills))
    return `숙련도 합이 ${GIVE_MIN_XP}이 되면 친구 밭에 심을 수 있어요.`;
  // 주인이 우편처럼 저장이 끝나야 확정되는 일을 하는 중이면 같이 저장할 수 없음
  if ((ripe || tool === 'seed') && (owner.hold || owner.mailPending))
    return `${owner.name}님이 가방을 정리하는 중이에요. 잠시 뒤에 다시 해 주세요.`;
  return owner;
}

/** 이 섬에서 한 칸 거둠: 다른 사람(주인·밭일 맡은 친구)도 방금 거뒀으면 2개 확률 덤. 함께가 시작되면 둘에게 알림 */
export function harvestTogether(room: RoomCore, sim: Sim): number {
  const now = Date.now();
  room.harvests.set(sim.accountId, now);
  const partners = [...room.sims.values()].filter(
    (s) =>
      s !== sim &&
      s.accountId !== sim.accountId &&
      now - (room.harvests.get(s.accountId) ?? -Infinity) <= TOGETHER_MS,
  );
  if (!partners.length) return 0;
  if (now - room.togetherTold > TOGETHER_MS)
    for (const s of [sim, ...partners]) notice(room, s.client, TOGETHER_TEXT, 'social');
  room.togetherTold = now;
  return TOGETHER_BONUS;
}

/** 도운 친구가 거둔 것을 주인 가방에 넣은 뒤: 주인 화면·저장, 알림, 친구 몫 숙련도 */
export function helpedHarvest(
  room: RoomCore,
  sim: Sim,
  owner: Sim,
  crop: Crop,
  quantity: number,
  slots: number[],
  /** 주인이 받는 농사 XP (왕 작물은 몇 배) */
  xp = crop.xp,
  /** 알림 뒤에 붙일 말 (함께 거두기 덤) */
  tail = '',
) {
  // 밭과 주인 가방은 주인의 저장 하나에 같이 실림 (collection.ts takeFarm)
  owner.ecoDirty = true;
  // inventoryUpdate보다 먼저: 화면이 스스로 한 가방 요청의 답과 헷갈리지 않게
  owner.client.send(MESSAGE.farmHelp, {
    name: sim.name,
    itemId: crop.id,
    quantity,
  } satisfies FarmHelpMessage);
  sendUpdate(room, owner, { slots, did: true });
  notice(
    room,
    sim.client,
    `${crop.name} ${quantity}개를 ${owner.name}님 가방에 넣었어요.${tail}`,
    'harvest',
  );
  tellOwner(room, sim, owner, crop.id, quantity);

  const today = room.state.day;
  const mark = (i: number) => `farmhelp#${i}`;
  let used = 0;
  while (used < HELP_XP_DAILY && sim.eco.gathered[mark(used + 1)] === today) used++;
  if (used >= HELP_XP_DAILY) return;
  sim.eco.gathered = { ...sim.eco.gathered, [mark(used + 1)]: today };
  sim.ecoDirty = true;
  gainXp(room, sim, 'farming', helpXp(xp));
}

/**
 * 친구가 심거나 거둠: 밭·주인 가방과 친구 가방(씨앗)·숙련도를 한 트랜잭션에 바로 저장 (거래처럼).
 * 따로 저장하면 그 사이 서버가 꺼질 때 씨앗이나 작물이 둘이 되거나 사라짐
 */
export function saveHelped(room: RoomCore, sim: Sim, owner: Sim) {
  void queueEconomies(room, [
    [owner, []],
    [sim, []],
  ]);
}

interface Batch {
  items: Map<string, number>;
  timer: ReturnType<typeof setTimeout>;
}
const batches = new WeakMap<Sim, Batch>();

/** 주인에게 모아서 알림 (주인이 그사이 다른 맵으로 가도 받음) */
function tellOwner(room: RoomCore, sim: Sim, owner: Sim, itemId: string, quantity: number) {
  const old = batches.get(sim);
  if (old) clearTimeout(old.timer);
  const items = old?.items ?? new Map<string, number>();
  items.set(itemId, (items.get(itemId) ?? 0) + quantity);
  const timer = setTimeout(() => {
    batches.delete(sim);
    const list = [...items].map(([id, n]) => `${itemById(id)?.name ?? id} ${n}개`).join(', ');
    room.ctx.social.notice(owner.characterId, `${sim.name}님이 ${list}를 거둬 가방에 넣어 줬어요.`);
  }, HELP_NOTICE.ms);
  timer.unref?.();
  batches.set(sim, { items, timer });
}
