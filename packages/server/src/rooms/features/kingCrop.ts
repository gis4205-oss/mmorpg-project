// MapRoom 기능: 왕 작물 거두기 (shared/src/kingCrop.ts). 어느 칸에서 거둬도 세 칸이 한꺼번에 — 여러 개와 도감 기록
import {
  KING_CROPS,
  KING_XP_TIMES,
  MESSAGE,
  addItem,
  cropById,
  emptyCollection,
  harvestKing,
  josa,
  tileKey,
  type FarmTileRecord,
  type NoticeMessage,
} from '@mmo/shared';
import type { Sim } from '../roomTypes.ts';
import type { RoomCore } from '../MapRoom.ts';
import { refreshTitle, sendCollection } from './collection.ts';
import { helpedHarvest } from './farmHelp.ts';
import { notice } from './guestbook.ts';
import { gainXp } from './residents.ts';

/**
 * keeper(밭 주인) 가방에 n개 (자리가 있는지는 applyTool이 먼저 봄).
 * 도감 기록·가방·밭은 주인의 다음 저장 하나에 같이 실림 (collection.ts takeFarm)
 */
export function harvestKingRow(
  room: RoomCore,
  sim: Sim,
  keeper: Sim,
  row: readonly FarmTileRecord[],
  n: number,
  changed: number[],
) {
  const crop = cropById(row[0]!.crop)!;
  const name = KING_CROPS[crop.id]!;
  for (const t of harvestKing(row)) {
    room.farm.set(tileKey(t.x, t.y), t);
    room.syncTile(t);
  }
  room.farmDirty = true;

  const c = (keeper.eco.collection ??= emptyCollection());
  const before = c.kings?.[crop.id] ?? 0;
  c.kings = { ...c.kings, [crop.id]: before + 1 };
  keeper.ecoDirty = true;

  const r = addItem(keeper.eco.inventory, crop.id, n);
  keeper.eco.inventory = r.inventory;
  if (keeper === sim) changed.push(...r.changed);
  else helpedHarvest(room, sim, keeper, crop, n, r.changed);
  notice(
    room,
    keeper.client,
    `${name}${josa(name, '을')} 거뒀어요! ${crop.name} ${n}개가 나왔어요.`,
    'harvest',
  );
  gainXp(room, keeper, 'farming', crop.xp * KING_XP_TIMES);
  sendCollection(room, keeper);
  refreshTitle(room, keeper);
  // 그 왕 작물이 처음이면 마을 모두에게
  if (!before)
    room.ctx.social.broadcast(MESSAGE.notice, {
      text: `${keeper.name}님의 밭에서 ${name}${josa(name, '이')} 나왔어요!`,
      kind: 'town',
    } satisfies NoticeMessage);
}
