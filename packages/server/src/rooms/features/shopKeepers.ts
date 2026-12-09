// MapRoom 기능: 마을 상점 가게 주인 가까이인지 (shared shops.ts) — 사기·팔기·업그레이드·옷·가방·집은 그 가게 주인 곁에서만
import { type Client } from 'colyseus';
import { buyerOf, josa, shopKeeperById, type ItemDef, type ShopKeeperId } from '@mmo/shared';
import { notice } from './guestbook.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 마을 상점에서 이 가게 주인 가까이인지. 아니면 어느 가게로 가면 되는지 알림 */
export function atKeeper(
  room: RoomCore,
  client: Client,
  id: ShopKeeperId,
  what = '할 수 있어요',
): boolean {
  const k = shopKeeperById(id)!;
  if (room.near(client, k.point)) return true;
  notice(room, client, `마을 상점 ${k.shop}의 ${k.name} 가까이에서 ${what}.`, 'error');
  return false;
}

/** 팔 물건을 사 주는 가게 주인 가까이인지 (다른 가게 앞이면 어디서 사 주는지 알림) */
export function atBuyerOf(room: RoomCore, client: Client, item: ItemDef): boolean {
  const id = buyerOf(item);
  const k = id ? shopKeeperById(id) : undefined;
  if (!k) {
    notice(room, client, '팔 수 없는 물건이에요.', 'error');
    return false;
  }
  if (room.near(client, k.point)) return true;
  notice(
    room,
    client,
    `${item.name}${josa(item.name, '은')} 마을 상점 ${k.shop}에서 사 줘요.`,
    'error',
  );
  return false;
}
