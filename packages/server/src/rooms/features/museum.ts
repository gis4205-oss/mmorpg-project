// MapRoom 기능: 마을 전시실 (shared/src/museum.ts) — 마을회관 앞에서 찾은 것을 종류마다 하나씩 맡김.
// 가방에서 하나 빼기와 내 기록(도감 JSON)을 한 저장으로. 마을 전시는 ctx.museum (메모리)
import { type Client } from 'colyseus';
import {
  EXHIBITS,
  MESSAGE,
  emptyCollection,
  exhibitProblem,
  isSlotIndex,
  itemById,
  josa,
  museumCount,
  removeAt,
  wingOf,
  type ExhibitMessage,
  type MuseumMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { isReq } from '../roomTypes.ts';
import { grantBookStyles, queueEconomySave, refreshTitle, sendCollection } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

export const museumMessage = (room: RoomCore): MuseumMessage => ({ shown: room.ctx.museum.view() });

/** 맡기기 (MESSAGE.exhibit) */
export function handleExhibit(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<ExhibitMessage>;
  if (!sim || !isReq(m.req) || !isSlotIndex(m.slot)) return;
  if (room.seen(sim, m.req)) return;
  if (!room.near(client, 'museum'))
    return notice(room, client, '마을회관 앞 전시실에서 맡길 수 있어요.', 'error');
  const board = room.ctx.museum;
  if (!board.loaded)
    return notice(room, client, '전시실 문을 여는 중이에요. 잠시 뒤에 다시 해 주세요.', 'error');
  const slot = sim.eco.inventory[m.slot];
  const item = itemById(slot?.itemId);
  if (!slot || !item) return notice(room, client, '맡길 물건을 골라 주세요.', 'error');
  // 화면이 고른 물건과 다르면 (그사이 칸이 바뀜) 엉뚱한 것을 맡기지 않음
  if (m.itemId !== item.id)
    return notice(room, client, '가방이 바뀌었어요. 다시 골라 주세요.', 'error');
  const c = (sim.eco.collection ??= emptyCollection());
  const why = exhibitProblem(c.museum, item.id);
  if (why) return notice(room, client, why, 'error');

  const now = board.timeFor(item.id, Date.now());
  sim.eco.inventory = removeAt(sim.eco.inventory, m.slot, 1).inventory;
  c.museum = { ...c.museum, [item.id]: now };
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: [m.slot] });
  sendCollection(room, sim);

  const n = museumCount(c.museum);
  notice(
    room,
    client,
    `${item.name}${josa(item.name, '을')} 전시실에 맡겼어요. 내가 맡긴 것 ${n}/${EXHIBITS.length}`,
    'harvest',
  );
  if (board.add(item.id, sim.name, now)) {
    const wing = wingOf(item.id)!;
    const shown = board.view();
    const full = wing.items.every((id) => shown[id]);
    room.ctx.social.broadcast(MESSAGE.notice, {
      text:
        `${sim.name}님이 마을 전시실에 ${item.name}${josa(item.name, '을')} 처음 맡겼어요! ` +
        (full
          ? `'${wing.name}' 칸이 모두 찼어요.`
          : `(${Object.keys(shown).length}/${EXHIBITS.length})`),
      kind: 'town',
    } satisfies NoticeMessage);
  }
  grantBookStyles(room, sim);
  refreshTitle(room, sim);
}
