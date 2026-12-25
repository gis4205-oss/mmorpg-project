// MapRoom 기능: 숨은 길 (shared/src/secrets.ts) — 덤불 안쪽 빈터에서 살펴보면 처음 한 번 작은 선물.
// 선물(가방)과 찾은 기록(도감 JSON)을 한 저장으로. 쪽지 글은 화면이 가진 데이터로 보여 줌
import { type Client } from 'colyseus';
import {
  MESSAGE,
  SECRETS,
  SECRET_PRIZE,
  TILE_SIZE,
  addItems,
  emptyCollection,
  inSecret,
  itemById,
  josa,
  secretCount,
  secretOf,
  type SecretFoundMessage,
  type SecretMessage,
} from '@mmo/shared';
import { isReq } from '../roomTypes.ts';
import { noteDid, queueEconomySave, refreshTitle, sendCollection } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 살펴보기 (MESSAGE.secret) */
export function handleSecret(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<SecretMessage>;
  if (!sim || !player || !isReq(m.req) || room.seen(sim, m.req)) return;
  const spot = secretOf(room.mapId);
  const at = [Math.floor(player.x / TILE_SIZE), Math.floor(player.y / TILE_SIZE)] as const;
  if (!spot || !inSecret(spot, ...at) || !room.near(client, 'secret'))
    return notice(room, client, '조금 더 가까이에서 살펴봐요.', 'error');
  const c = (sim.eco.collection ??= emptyCollection());
  if (c.secrets?.[spot.id] !== undefined) return;

  const found = secretCount(c.secrets) + 1;
  const last = found >= SECRETS.length;
  // 넷째면 꾸미기까지 — 다 들어갈 자리가 있어야 찾은 것으로 (한 번뿐인 선물을 잃지 않게)
  const gifts = [spot.gift, ...(last ? [{ itemId: SECRET_PRIZE, quantity: 1 }] : [])];
  const added = addItems(sim.eco.inventory, gifts);
  if (!added.ok)
    return notice(
      room,
      client,
      `${spot.thing} 옆에 무언가 놓여 있어요. 가방을 ${gifts.length === 1 ? '한' : '두'} 칸 비우고 다시 살펴봐요.`,
      'error',
    );
  sim.eco.inventory = added.inventory;
  c.secrets = { ...c.secrets, [spot.id]: Date.now() };
  noteDid(room, sim, [[spot.gift.itemId, spot.gift.quantity]]);
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: added.changed });
  sendCollection(room, sim);
  client.send(MESSAGE.secretFound, { id: spot.id } satisfies SecretFoundMessage);
  const what = gifts
    .map((g) => `${itemById(g.itemId)?.name ?? g.itemId} ${g.quantity}개`)
    .join(', ');
  notice(
    room,
    client,
    last
      ? `숨은 길 네 곳을 모두 찾았어요! ${what}를 얻었어요.`
      : `숨은 자리 "${spot.name}"${josa(spot.name, '을')} 찾았어요! (${found}/${SECRETS.length}) ${what}를 얻었어요.`,
    'harvest',
  );
  refreshTitle(room, sim);
}
