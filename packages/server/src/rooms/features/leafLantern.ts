// MapRoom 기능: 등불나무 밤마실·잎등 띄우기 (shared/src/leafLantern.ts) — 마을 룸만.
// 잎등 밤·21시부터·나무 2칸 안(서버가 아는 내 칸)·오늘 아직 → 기력 +15, 나무 6칸 안 주민 친밀도 +5, 도감 기록을 한 저장(경제 + vitals)으로.
// 띄운 수 4면 너울 편지로 잎등 줄 (claimServerState 키를 처음 넣은 트랜잭션에서만), 12면 벽지(grantBookStyles), 28이면 칭호
import { type Client } from 'colyseus';
import {
  LANTERN_TREE_SPOT,
  LEAF_ENERGY,
  LEAF_GARLAND,
  LEAF_GARLAND_AT,
  LEAF_GARLAND_FROM,
  LEAF_GARLAND_LETTER,
  LEAF_HOUR,
  LEAF_POINTS,
  LEAF_RESIDENT_NEAR,
  LEAF_STYLE_AT,
  LEAF_TITLE_AT,
  MESSAGE,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  emptyCollection,
  isLeafNight,
  lanternTreeLit,
  leafHour,
  leafNightNotice,
  leafProblem,
  nearLeafTree,
  residentById,
  type LeafLanternMessage,
  type TreeNight,
  type Weather,
} from '@mmo/shared';
import { isLive, type Sim } from '../roomTypes.ts';
import type { RoomCore } from '../MapRoom.ts';
import { notice } from './guestbook.ts';
import { grantBookStyles, queueEconomySave, refreshTitle, sendCollection } from './collection.ts';
import { addResidentPoints, sendResidents } from './residents.ts';
import { vitalsOf } from './smelting.ts';
import { picnicDayOf } from './picnic.ts';

/** 오늘 밤 광장 나무 (켜진 등불 수·잎등 밤) — 주민 밤마실 자리 (모든 주민 맵이 같은 값) */
export function treeNightOf(room: RoomCore): TreeNight {
  const day = room.worldClock.today();
  return {
    lit: lanternTreeLit(room.ctx.lanterns.count),
    leaf: isLeafNight(day, (d) => room.worldClock.weather(d)),
    picnic: picnicDayOf(room),
    day,
  };
}

/** 1초마다 (마을): 잎등 밤·소풍 날 표시와 날이 바뀌면 그날 밤 수 0 */
export function syncLeafNight(room: RoomCore) {
  const day = room.worldClock.today();
  if (room.leafDay !== day) {
    room.leafDay = day;
    room.state.leafTonight = 0;
    room.state.picnicSpread = 0;
  }
  const leaf = treeNightOf(room).leaf;
  if (room.state.leafNight !== leaf) room.state.leafNight = leaf;
  // 계절 소풍 날 (picnic.ts) — 돗자리 그림
  const picnic = picnicDayOf(room);
  if (room.state.picnicDay !== picnic) room.state.picnicDay = picnic;
}

/** 그 사람에게 지금 알릴 잎등 밤 소식 (shared leafNightNotice) */
export function leafNoticeFor(room: RoomCore, sim: Sim, login: boolean): string | null {
  const night = treeNightOf(room);
  return leafNightNotice({
    hour: room.worldClock.time().hour,
    leafNight: night.leaf,
    lit: night.lit,
    doneToday: sim.eco.collection?.leaf?.day === room.worldClock.today(),
    login,
  });
}

/** 1초마다 (모든 맵): 게임 시각이 21시를 넘어가는 순간 그 맵 사람들에게 잎등 밤 알림 */
export function checkLeafNotice(room: RoomCore) {
  const hour = room.worldClock.time().hour;
  const prev = room.leafHourSeen;
  room.leafHourSeen = hour;
  if (prev < 0 || prev >= LEAF_HOUR || !leafHour(hour)) return;
  for (const [id, sim] of room.sims) {
    if (!isLive(room.ctx, sim, id)) continue;
    const msg = leafNoticeFor(room, sim, false);
    if (msg) notice(room, sim.client, msg, 'town');
  }
}

export const LEAF_GARLAND_KEY = (characterId: string) => `leaf-garland:${characterId}`;

/** 잎등 띄우기 (MESSAGE.leafLantern, 내용 없음) */
export function handleLeafLantern(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player || room.mapId !== 'town') return;
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  const tile = { x: Math.floor(player.x / TILE_SIZE), y: Math.floor(player.y / TILE_SIZE) };
  if (!nearLeafTree(tile))
    return notice(room, client, '잎등은 광장 등불나무 가까이에서 띄워요.', 'error');
  const t = room.worldClock.time();
  const day = room.worldClock.today();
  const night = treeNightOf(room);
  const c = (sim.eco.collection ??= emptyCollection());
  const why = leafProblem(
    t.hour,
    room.state.weather as Weather,
    night.leaf,
    night.lit,
    c.leaf?.day === day,
  );
  if (why) return notice(room, client, why, 'error');
  // 기록·기력·친밀도를 한 저장으로
  const n = (c.leaf?.n ?? 0) + 1;
  c.leaf = { n, first: c.leaf?.first ?? day, day };
  const before = player.energy;
  // 아침·잠 덤으로 최대보다 많은 기력은 그대로 (깎지 않음)
  if (player.energy < player.energyMax)
    player.energy = Math.min(player.energyMax, player.energy + LEAF_ENERGY);
  const near: string[] = [];
  room.state.spawns.forEach((s) => {
    if (s.kind !== 'resident') return;
    if (
      Math.max(Math.abs(s.x - LANTERN_TREE_SPOT.tileX), Math.abs(s.y - LANTERN_TREE_SPOT.tileY)) <=
      LEAF_RESIDENT_NEAR
    )
      near.push(s.item);
  });
  for (const id of near) addResidentPoints(room, sim, id, LEAF_POINTS);
  sim.ecoDirty = true;
  const saved = queueEconomySave(room, sim, [], { vitals: vitalsOf(sim, player) });
  room.state.leafTonight = Math.min(65535, room.state.leafTonight + 1);
  room.broadcast(MESSAGE.leafLantern, {
    sessionId: client.sessionId,
    x: player.x,
    y: player.y,
    season: t.season,
    tonight: room.state.leafTonight,
  } satisfies LeafLanternMessage);
  const who = near.map((id) => residentById(id)?.name).filter(Boolean);
  notice(
    room,
    client,
    `잎등이 하늘로 올라가요. (오늘 밤 ${room.state.leafTonight}번째) 기력 +${player.energy - before}` +
      (who.length ? ` · 함께 본 주민 친밀도 +${LEAF_POINTS}` : ''),
    'harvest',
  );
  if (near.length) sendResidents(room, sim);
  sendCollection(room, sim);
  if (n === LEAF_STYLE_AT) grantBookStyles(room, sim);
  if (n === LEAF_TITLE_AT) refreshTitle(room, sim);
  // 잎등 줄 편지는 이 기록이 저장된 뒤에 (저장된 기록으로 다시 확인 — sendLeafGarland)
  if (n >= LEAF_GARLAND_AT) void saved.then(() => sendLeafGarland(room, sim, client.sessionId));
}

const garlanding = new WeakSet<Sim>();

/** 잎등 넷째: 너울의 편지로 잎등 줄 (키를 처음 넣은 트랜잭션에서만 — 한 번). 보내지 못했으면 다음 접속(hello)에 다시 */
export async function sendLeafGarland(room: RoomCore, sim: Sim, sessionId: string) {
  const leaf0 = sim.eco.collection?.leaf;
  if (garlanding.has(sim) || !leaf0 || leaf0.n < LEAF_GARLAND_AT || leaf0.garland) return;
  garlanding.add(sim);
  try {
    // 저장된 기록으로 다시 확인: 넷째 잎등 기록의 저장이 실패했으면 보내지 않음 (다음 접속·다음 잎등에 다시)
    const stored = await room.ctx.store.loadEconomy(sim.characterId);
    if ((stored.collection?.leaf?.n ?? 0) < LEAF_GARLAND_AT) return;
    if (!isLive(room.ctx, sim, sessionId)) return;
    const from = residentById(LEAF_GARLAND_FROM);
    const fresh = await room.ctx.store.claimServerState(LEAF_GARLAND_KEY(sim.characterId), true, [
      {
        toCharacterId: sim.characterId,
        fromCharacterId: 'system',
        fromName: from?.name ?? '등대지기 너울',
        text: LEAF_GARLAND_LETTER,
        itemId: LEAF_GARLAND,
        quantity: 1,
        gold: 0,
      },
    ]);
    if (!isLive(room.ctx, sim, sessionId)) return;
    const leaf = sim.eco.collection?.leaf;
    if (leaf) sim.eco.collection!.leaf = { ...leaf, garland: true };
    sim.ecoDirty = true;
    if (fresh) notice(room, sim.client, '너울에게서 편지가 왔어요. 우편함을 열어 봐요.', 'info');
  } catch (err) {
    console.error('[leafLantern] 잎등 줄 편지 실패', err);
  } finally {
    garlanding.delete(sim);
  }
}
