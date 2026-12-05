// MapRoom 기능: 겨울 밤 별자리 보기 (shared/src/stars.ts) — 등대언덕 등대 옆, 겨울 맑은 밤
import { type Client } from 'colyseus';
import {
  CONSTELLATIONS,
  MESSAGE,
  STARGAZE_MAP,
  STAR_REWARD,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  addItem,
  emptyCollection,
  itemById,
  josa,
  mapInfo,
  nearStargazeSpot,
  recordStar,
  stargazeProblem,
  starCount,
  starRewardDue,
  tonightConstellation,
  type StargazeMessage,
  type Weather,
} from '@mmo/shared';
import { queueEconomySave, sendCollection } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 별 보기 (MESSAGE.stargaze, 내용 없음): 오늘 밤의 별자리를 보여 주고, 처음 보면 도감에. 다 보면 망원경 */
export function handleStargaze(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player) return;
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  const tile = { x: Math.floor(player.x / TILE_SIZE), y: Math.floor(player.y / TILE_SIZE) };
  if (
    room.mapId !== STARGAZE_MAP ||
    !nearStargazeSpot(tile, mapInfo(STARGAZE_MAP).points.lighthouse)
  )
    return notice(room, client, '별은 등대언덕 등대 옆에서 잘 보여요.', 'error');
  const t = room.ctx.clock.time();
  const why = stargazeProblem(t, room.state.weather as Weather);
  if (why) return notice(room, client, why, 'error');

  const c = (sim.eco.collection ??= emptyCollection());
  const con = tonightConstellation(t.absoluteDay, room.ctx.clock.weather);
  const isNew = recordStar(c, con.id, now);
  const changed: number[] = [];
  let rewarded = false;
  if (starRewardDue(c)) {
    const r = addItem(sim.eco.inventory, STAR_REWARD, 1);
    if (r.ok) {
      // 가방과 "받았음"을 같은 경제 저장에 (한 번만)
      sim.eco.inventory = r.inventory;
      c.starsRewarded = true;
      changed.push(...r.changed);
      rewarded = true;
    } else {
      notice(
        room,
        client,
        '별자리를 다 봤어요! 가방에 한 칸을 비우고 다시 별을 보면 선물을 받아요.',
        'error',
      );
    }
  }
  if (isNew || rewarded) {
    sim.ecoDirty = true;
    void queueEconomySave(room, sim, []);
    sendCollection(room, sim);
  }
  if (rewarded) sendUpdate(room, sim, { slots: changed });
  const count = starCount(c);
  client.send(MESSAGE.stargaze, { id: con.id, isNew, count } satisfies StargazeMessage);
  notice(
    room,
    client,
    isNew
      ? `별자리를 찾았어요: ${con.name} (${count}/${CONSTELLATIONS.length})`
      : `오늘 밤은 ${con.name}${josa(con.name, '이')} 떠 있어요. (${count}/${CONSTELLATIONS.length})`,
    'info',
  );
  if (rewarded) {
    const name = itemById(STAR_REWARD)?.name ?? STAR_REWARD;
    notice(
      room,
      client,
      `별자리를 모두 봤어요! 선물로 ${name}${josa(name, '을')} 받았어요.`,
      'info',
    );
  }
}
