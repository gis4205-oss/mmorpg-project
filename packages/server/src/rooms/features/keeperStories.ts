// 가게 주인 심부름 이야기 (shared keeperStories.ts, docs/GAME_DATA.md 12장): 가게 창에서 맡기·마치기,
// 주민에게 말을 걸면 대답 (residents.ts talkResident가 deliverErrand를 부름). 진행은 주민 친밀도 errands에 저장
import { type Client } from 'colyseus';
import {
  STORY_POINTS,
  addItem,
  errandOf,
  errandState,
  itemById,
  josa,
  requestDay,
  residentById,
  shopKeeperById,
  storyOfKeeper,
  deliveryFor,
  type ErrandMessage,
  type KeeperStory,
} from '@mmo/shared';
import { type Sim, isReq } from '../roomTypes.ts';
import { queueEconomySave, refreshTitle } from './collection.ts';
import { notice } from './guestbook.ts';
import { addResidentPoints, sendResidents } from './residents.ts';
import { sendUpdate } from './safety.ts';
import { atKeeper } from './shopKeepers.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 이 이야기의 진행을 바꿔 넣음 (주민 친밀도 errands) */
function setErrand(
  sim: Sim,
  story: KeeperStory,
  next: { ch: number; step?: 'deliver' | 'return'; day: number },
) {
  const bonds = (sim.eco.residents ??= {});
  const bond = bonds[story.resident] ?? { points: 0, talkDay: -1, gifted: 0 };
  bonds[story.resident] = {
    ...bond,
    errands: {
      ...bond.errands,
      [story.keeper]: { ch: next.ch, day: next.day, ...(next.step ? { step: next.step } : {}) },
    },
  };
  sim.ecoDirty = true;
}

/** 가게 창에서: 심부름 맡기(take)·주민의 대답을 전하고 마치기(finish) — 그 가게 주인 곁에서만 */
export function handleErrand(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const m = (msg ?? {}) as Partial<ErrandMessage>;
  if (!isReq(m.req) || (m.op !== 'take' && m.op !== 'finish')) return;
  const story = storyOfKeeper(m.keeper);
  if (!story) return;
  if (room.seen(sim, m.req)) return;
  if (!atKeeper(room, client, story.keeper, '심부름을 맡거나 전할 수 있어요')) return;
  const resident = residentById(story.resident);
  if (!resident) return;
  const day = requestDay(Date.now());
  const state = errandState(story, sim.eco.residents, day);
  const e = errandOf(sim.eco.residents?.[story.resident], story.keeper);
  if (m.op === 'take') {
    if (state.kind !== 'offer') return sendResidents(room, sim);
    const ch = story.chapters[state.ch]!;
    setErrand(sim, story, { ch: e.ch, step: 'deliver', day: e.day });
    notice(room, client, `심부름: ${ch.carry}`, 'town');
  } else {
    if (state.kind !== 'return') return sendResidents(room, sim);
    const last = state.ch + 1 >= story.chapters.length;
    if (last) {
      // 마지막 장: 작은 선물 (가방이 가득하면 마치지 않음 — 비우고 다시)
      const added = addItem(sim.eco.inventory, story.gift.itemId, story.gift.quantity);
      const name = itemById(story.gift.itemId)?.name ?? story.gift.itemId;
      if (!added.ok)
        return notice(
          room,
          client,
          `${name}${josa(name, '을')} 받을 자리가 없어요. 가방을 비우고 다시 전해 주세요.`,
          'error',
        );
      sim.eco.inventory = added.inventory;
      sendUpdate(room, sim, { slots: added.changed });
      notice(
        room,
        client,
        `"${story.title}" 이야기를 마쳤어요! 받은 것: ${name} ×${story.gift.quantity}`,
        'harvest',
      );
    } else
      notice(
        room,
        client,
        `"${story.title}" ${state.ch + 1}장을 마쳤어요. 다음 이야기는 내일 아침 6시부터`,
        'town',
      );
    setErrand(sim, story, { ch: state.ch + 1, day });
    // 여섯 이야기를 다 마쳤으면 칭호 (keeperStories.ts STORY_TITLE)
    if (last) refreshTitle(room, sim);
    // 친밀도는 마지막에 (하트가 오르면 알림과 함께 residents를 보냄)
    addResidentPoints(room, sim, story.resident, STORY_POINTS);
  }
  void queueEconomySave(room, sim, []);
  sendResidents(room, sim);
}

/**
 * 주민에게 말을 걸 때: 이 주민에게 전할 심부름이 있으면 그 대답(한 장에 한 번)을 돌려줌 — 가게로 돌아가 전하면 그 장이 끝남.
 * 없으면 null (평소 말)
 */
export function deliverErrand(room: RoomCore, sim: Sim, residentId: string): string | null {
  const story = deliveryFor(residentId, sim.eco.residents);
  if (!story) return null;
  const e = errandOf(sim.eco.residents?.[residentId], story.keeper);
  const ch = story.chapters[e.ch];
  if (!ch) return null;
  setErrand(sim, story, { ch: e.ch, step: 'return', day: e.day });
  void queueEconomySave(room, sim, []);
  notice(
    room,
    sim.client,
    `심부름: 마을 상점 ${shopKeeperById(story.keeper)?.shop ?? ''}에 돌아가 ${residentById(residentId)?.name ?? ''}의 대답을 전해요.`,
    'town',
  );
  return ch.reply;
}
