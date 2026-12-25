// MapRoom 기능: 왕 작물 거두기 (shared/src/kingCrop.ts). 어느 칸에서 거둬도 세 칸이 한꺼번에 — 여러 개와 도감 기록
import {
  KING_CROPS,
  KING_XP_TIMES,
  MESSAGE,
  addItems,
  cropById,
  emptyCollection,
  harvestKing,
  josa,
  kingItems,
  kingStars,
  kingYield,
  tileKey,
  type FarmTileRecord,
  type NoticeMessage,
} from '@mmo/shared';
import type { Sim } from '../roomTypes.ts';
import type { RoomCore } from '../MapRoom.ts';
import { noteShiny, refreshTitle, sendCollection, noteDid } from './collection.ts';
import { harvestTogether, helpedHarvest } from './farmHelp.ts';
import { notice } from './guestbook.ts';
import { gainXp } from './residents.ts';

/**
 * keeper(밭 주인) 가방에 kingItems만큼 (자리가 있는지는 applyTool이 먼저 봄).
 * 도감 기록·가방·밭은 주인의 다음 저장 하나에 같이 실림 (collection.ts takeFarm)
 */
export function harvestKingRow(
  room: RoomCore,
  sim: Sim,
  keeper: Sim,
  row: readonly FarmTileRecord[],
  promised: (tile: FarmTileRecord) => boolean,
  changed: number[],
) {
  // 왕 작물은 늘 정해진 수 — 함께 거두는 중이라는 것만 이어 줌
  harvestTogether(room, sim);
  const crop = cropById(row[0]!.crop)!;
  const name = KING_CROPS[crop.id]!;
  const xp = crop.xp * KING_XP_TIMES;
  const n = kingYield(row);
  const items = kingItems(row, promised);
  const stars = kingStars(row, promised);
  const tail = stars ? ` (그중 반짝 ${stars}개)` : '';
  for (const t of harvestKing(row)) {
    room.farm.set(tileKey(t.x, t.y), t);
    room.syncTile(t);
  }
  room.farmDirty = true;

  const c = (keeper.eco.collection ??= emptyCollection());
  const before = c.kings?.[crop.id] ?? 0;
  c.kings = { ...c.kings, [crop.id]: before + 1 };
  keeper.ecoDirty = true;

  const r = addItems(keeper.eco.inventory, items);
  keeper.eco.inventory = r.inventory;
  noteDid(
    room,
    keeper,
    items.map((i) => [i.itemId, i.quantity] as const),
  );
  if (keeper === sim) changed.push(...r.changed);
  else helpedHarvest(room, sim, keeper, crop, n, r.changed, xp, tail);
  if (stars) noteShiny(room, sim, keeper, crop.id);
  // 도운 친구가 거뒀으면 주인에게는 소식으로 (주인 화면이 자기 요청의 답으로 세지 않게)
  if (keeper === sim)
    notice(
      room,
      sim.client,
      `${name}${josa(name, '을')} 거뒀어요! ${crop.name} ${n}개가 나왔어요.${tail}`,
      'harvest',
    );
  else
    room.ctx.social.notice(
      keeper.characterId,
      `${sim.name}님이 밭의 ${name}${josa(name, '을')} 거둬 줬어요!`,
    );
  gainXp(room, keeper, 'farming', xp);
  sendCollection(room, keeper);
  refreshTitle(room, keeper);
  // 그 왕 작물이 처음이면 마을 모두에게
  if (!before)
    room.ctx.social.broadcast(MESSAGE.notice, {
      text: `${keeper.name}님의 밭에서 ${name}${josa(name, '이')} 나왔어요!`,
      kind: 'town',
    } satisfies NoticeMessage);
}
